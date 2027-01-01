"""What the satellite saw at sunset, so that the cloud forecast of every evening is checked the next day without anyone asking.
Usage: python3 check.py 2026-12-31T15 ...   ->   {"2026-12-31": {"rosh-hanikra": 12, ...}}   (numpy, h5py)   Run by ../snapshot.js.
For each evening (date and UTC hour of sunset) the hourly infrared mosaic of NOAA (GMGSI, a public bucket; only the part over Israel is
read), and at each place how much brighter, which is colder, 3 x 3 pixels are than the usual level without high cloud in that month.
clear.json holds, for each place, its pixel and that level for the twelve months: the warmest fifth of 666 evenings, 2025-2026.
Above 20 there is high cloud; low cloud is warm and does not show.
"""
import io, json, os, re, sys, time, urllib.error, urllib.request
import h5py, numpy as np
BUCKET = "https://noaa-gmgsi-pds.s3.amazonaws.com/"; BLOCK = 262144

def get(url, span=None):
    for n in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "sunset-map/1.0", **({"Range": "bytes=%d-%d" % span} if span else {})}), timeout=20).read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404, 416): raise
        except OSError: pass
        time.sleep(1.5 ** n)
    raise OSError("no answer from " + url)

class Remote(io.RawIOBase):                                   # a file on the web, read by pieces
    def __init__(s, url, size): s.url, s.size, s.at, s.have = url, size, 0, {}
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.at
    def seek(s, o, w=0): s.at = (0, s.at, s.size)[w] + o; return s.at
    def readinto(s, buf):
        n = min(len(buf), s.size - s.at)
        if n <= 0: return 0
        a, b = s.at // BLOCK, (s.at + n - 1) // BLOCK; miss = [i for i in range(a, b + 1) if i not in s.have]
        if miss:
            d = get(s.url, (miss[0] * BLOCK, min(s.size, (miss[-1] + 1) * BLOCK) - 1))
            for i in range(miss[0], miss[-1] + 1): s.have[i] = d[(i - miss[0]) * BLOCK:(i - miss[0] + 1) * BLOCK]
        d = b"".join(s.have[i] for i in range(a, b + 1)); o = s.at - a * BLOCK; buf[:n] = d[o:o + n]; s.at += n; return n

def evening(when, places):
    y, m, d, h = re.fullmatch(r"(\d{4})-(\d\d)-(\d\d)T(\d\d)", when).groups()
    hit = re.search(r"<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>", get(f"{BUCKET}?list-type=2&prefix=GMGSI_LW/{y}/{m}/{d}/{h}/").decode(), re.S)
    if not hit: return None
    rows, cols = zip(*[p[:2] for p in places.values()]); r0, c0 = min(rows) - 1, min(cols) - 1
    with h5py.File(Remote(BUCKET + hit[1], int(hit[2]))) as f:
        if f["data"].shape not in ((1, 3000, 4999), (1, 3000, 5000)): return None   # another grid: the pixels in clear.json would be wrong
        v = f["data"][0, r0:max(rows) + 2, c0:max(cols) + 2].astype(float)
    out = {}
    for name, (r, c, level) in places.items():
        px = v[r - r0 - 1:r - r0 + 2, c - c0 - 1:c - c0 + 2]
        if px.min() > 0: out[name] = round(float(np.clip(px, 1, 255).mean() - level[int(m) - 1]))
    return out

if __name__ == "__main__":
    places = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "clear.json"))); out = {}
    for when in sys.argv[1:]:
        try: seen = evening(when, places)
        except Exception as e: seen = None; print(when, type(e).__name__, str(e)[:100], file=sys.stderr)
        if seen: out[when[:10]] = seen
    print(json.dumps(out))
