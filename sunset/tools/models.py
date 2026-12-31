"""Cloud layers straight from the weather services' own open data (no API quota).
Reads {"points": [[lat, lon], ...], "hours": [unix, ...]} on stdin, writes per-model hourly values on stdout.
Only the steps around sunset are downloaded. Needs numpy, eccodes, h5py."""
import io, json, re, sys, time, threading, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import eccodes, h5py, numpy as np

req = json.load(sys.stdin)
P = np.array(req["points"], float); HOURS = req["hours"]
NOW = datetime.now(timezone.utc)
gate = threading.Semaphore(8)
h5lock = threading.Lock()

class Missing(Exception): pass

def get(url, rng=None):
    for n in range(5):
        try:
            with gate:
                r = urllib.request.Request(url, headers={"User-Agent": "sunset-map/1.0", **({"Range": "bytes=%d-%d" % rng} if rng else {})})
                return urllib.request.urlopen(r, timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404): raise Missing(url)
            if e.code not in (429, 500, 502, 503): raise
        except (TimeoutError, urllib.error.URLError, ConnectionError): pass
        time.sleep(1.5 * 2 ** n)          # asked to slow down
    raise RuntimeError("gave up: " + url)

def bilinear(a, y, x):
    y0 = np.clip(np.floor(y).astype(int), 0, a.shape[0] - 2); x0 = np.clip(np.floor(x).astype(int), 0, a.shape[1] - 2)
    fy, fx = y - y0, x - x0
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy

def grib(b):
    h = eccodes.codes_new_from_message(b)
    try:
        g = lambda k: eccodes.codes_get(h, k)
        v = eccodes.codes_get_values(h); valid = "%08d%04d" % (g("validityDate"), g("validityTime"))
        if g("gridType") == "unstructured_grid": return v, None, valid
        a = v.reshape(g("Nj"), g("Ni")); la0, lo0 = g("latitudeOfFirstGridPointInDegrees"), g("longitudeOfFirstGridPointInDegrees")
        dy = g("jDirectionIncrementInDegrees") * (1 if g("jScansPositively") else -1); dx = g("iDirectionIncrementInDegrees")
        return a, ((P[:, 0] - la0) / dy, ((P[:, 1] - lo0) % 360) / dx), valid
    finally: eccodes.codes_release(h)

def sample(b, when, scale=1):
    a, yx, valid = grib(b)
    if valid != when.strftime("%Y%m%d%H%M"): raise RuntimeError("wrong valid time " + valid)
    return bilinear(a, *yx) * scale

def idx_json(url): return [json.loads(l) for l in get(url).decode().splitlines() if l.startswith("{")]

# Each source: runs per day, steps it publishes, and read(run, step) -> {low, mid, high[, rain]} in percent / mm per hour.
class GFS:
    id, runs, last = "gfs_seamless", (0, 6, 12, 18), 384
    steps = staticmethod(lambda s: s <= 120 or s % 3 == 0)
    def read(self, run, s):
        u = f"https://s3.amazonaws.com/noaa-gfs-bdp-pds/gfs.{run:%Y%m%d}/{run:%H}/atmos/gfs.t{run:%H}z.pgrb2.0p25.f{s:03d}"
        L = [l.split(":") for l in get(u + ".idx").decode().splitlines()]
        out = {}
        for i, l in enumerate(L):
            k = {"LCDC": "low", "MCDC": "mid", "HCDC": "high", "PRATE": "rain"}.get(l[3])
            if k and l[5] == f"{s} hour fcst": out[k] = sample(get(u, (int(l[1]), int(L[i + 1][1]) - 1)), run + timedelta(hours=s), 3600 if k == "rain" else 1)
        return out

class ECMWF:
    runs, last = (0, 12), 240
    def __init__(self, id, model, every): self.id, self.model, self.steps = id, model, every
    def read(self, run, s):
        u = f"https://storage.googleapis.com/ecmwf-open-data/{run:%Y%m%d}/{run:%H}z/{self.model}/0p25/oper/{run:%Y%m%d%H}0000-{s}h-oper-fc"
        out = {}
        for r in idx_json(u + ".index"):
            k = {"lcc": "low", "mcc": "mid", "hcc": "high", "tprate": "rain"}.get(r["param"])
            if k and r["levtype"] == "sfc":
                v = sample(get(u + ".grib2", (r["_offset"], r["_offset"] + r["_length"] - 1)), run + timedelta(hours=s))
                out[k] = v * 3600 if k == "rain" else v
        # Cloud is published as a fraction in one model and as percent in the other.
        top = max(out[k].max() for k in ("low", "mid", "high"))
        return out if top > 1.001 or self.model != "ifs" else {k: v * (1 if k == "rain" else 100) for k, v in out.items()}

class ICON:
    id, runs, last = "icon_seamless", (0, 12), 180
    steps = staticmethod(lambda s: s <= 78 or s % 3 == 0)
    root, near, lock = "https://opendata.dwd.de/weather/nwp/v1/m/", {}, threading.Lock()
    def url(self, m, var, run, s): return f"{self.root}{m}/p/{var}/r/{urllib.parse.quote(f'{run:%Y-%m-%dT%H:%M}')}/s/PT{s:03d}H00M.grib2"
    def read(self, run, s):
        when, out = run + timedelta(hours=s), {}
        m = "icon-eu" if s <= 120 else "icon"          # 6.5 km Europe nest, then the 13 km global model
        for var, k in (("CLCL", "low"), ("CLCM", "mid"), ("CLCH", "high")):
            a, _, valid = grib(get(self.url(m, var, run, s)))
            if valid != when.strftime("%Y%m%d%H%M"): raise RuntimeError("wrong valid time " + valid)
            out[k] = a[self.cells(m, run)]
        return out
    def cells(self, m, run):                           # native triangles: nearest cell centre to each point
        with self.lock:
            if m not in self.near:
                la, lo = (grib(get(self.url(m, v, run, 0)))[0] for v in ("CLAT", "CLON"))
                d = [(la - p[0]) ** 2 + ((lo - p[1]) * np.cos(np.radians(p[0]))) ** 2 for p in P]
                if max(x.min() for x in d) > 0.2 ** 2: raise RuntimeError("point outside " + m)
                self.near[m] = np.array([x.argmin() for x in d])
            return self.near[m]

class UKMO:
    id, runs, last = "ukmo_seamless", (0, 12), 168
    steps = staticmethod(lambda s: s <= 54 or s % (3 if s <= 144 else 6) == 0)
    def read(self, run, s):
        out, when = {}, run + timedelta(hours=s)
        for name, k in (("low", "low"), ("medium", "mid"), ("high", "high")):
            b = get(f"https://met-office-atmospheric-model-data.s3.eu-west-2.amazonaws.com/global-deterministic-10km/{run:%Y%m%dT%H%MZ}/{when:%Y%m%dT%H%MZ}-PT{s:04d}H00M-cloud_amount_of_{name}_cloud.nc")
            with h5lock, h5py.File(io.BytesIO(b)) as f:
                v = next(x for x in f.values() if x.ndim == 2 and x.shape[0] > 1000 and x.shape[1] > 1000)
                la, lo = f["latitude"][:], f["longitude"][:]; y0, y1 = np.searchsorted(la, [P[:, 0].min() - 1, P[:, 0].max() + 1]); x0, x1 = np.searchsorted(lo, [P[:, 1].min() - 1, P[:, 1].max() + 1])
                a = v[y0:y1, x0:x1]
            out[k] = bilinear(a, (P[:, 0] - la[y0]) / (la[1] - la[0]), (P[:, 1] - lo[x0]) / (lo[1] - lo[0])) * 100
        return out

def collect(src):
    """Newest run that already covers the last needed hour (or the model's own limit)."""
    err = None
    for back in range(0, 8):
        base = NOW.replace(minute=0, second=0, microsecond=0) - timedelta(hours=NOW.hour % 6 + 6 * back)
        if base.hour not in src.runs: continue
        lead = lambda t: (datetime.fromtimestamp(t, timezone.utc) - base) / timedelta(hours=1)
        def around(t):
            s = int(lead(t)); a = s
            while a > 0 and not src.steps(a): a -= 1
            b = a if a == s else s + 1
            while not src.steps(b): b += 1
            return a, b
        need = [(t, *around(t)) for t in HOURS if lead(t) >= 0 and around(t)[1] <= src.last]
        if not need: continue
        steps = sorted({s for _, a, b in need for s in (a, b)})
        try:
            src.read(base, steps[-1])                      # is the run complete yet?
            with ThreadPoolExecutor(4) as ex: got = dict(zip(steps, ex.map(lambda s: src.read(base, s), steps)))
        except Missing as e: err = str(e); continue
        rows = {}
        for t, a, b in need:
            f = 0 if a == b else (lead(t) - a) / (b - a)
            rows[t] = {k: np.round(np.clip(got[a][k] * (1 - f) + got[b][k] * f, 0, 100), 2).tolist() for k in got[a] if k in got[b]}
        return {"run": base.strftime("%Y-%m-%dT%H:%MZ"), "rows": rows}
    raise RuntimeError(f"no complete run ({err})")

SRC = [GFS(), ECMWF("ecmwf_ifs025", "ifs", lambda s: s % (3 if s <= 144 else 6) == 0), ECMWF("ecmwf_aifs", "aifs-single", lambda s: s % 6 == 0), ICON(), UKMO()]
def safe(s):
    t = time.time()
    try: r = collect(s); print(f"{s.id}: run {r['run']}, {len(r['rows'])} hours, {time.time() - t:.0f}s", file=sys.stderr); return s.id, r
    except Exception as e: print(f"{s.id}: FAILED {type(e).__name__} {e}", file=sys.stderr); return s.id, None
with ThreadPoolExecutor(5) as ex: res = {k: v for k, v in ex.map(safe, SRC) if v}
json.dump(res, sys.stdout)
