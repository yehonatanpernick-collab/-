"""Every other locality in the country, for the place search: writes ../towns.js
Usage: python3 towns.py <folder>     (numpy, Pillow; elevation tiles are cached in ./dem)
The folder holds four open lists, none of them shipped here:
  locations.json  npm israel-geolocation 1.0.1: official names and codes (Central Bureau of Statistics), positions from OpenStreetMap (ODbL)
  cities.json     npm @il-address/data 1.0.9: the same localities with their district (data.gov.il)
  places.json     [[Latin name, [Hebrew names], lat, lon], ...] of GeoNames (CC BY 4.0), from PyPI geonamescache 3.0.2 and npm geodata-kit-localities 0.5.0
  alerts.json, areas.json   npm pikud-haoref-api 5.0.5 (Apache 2.0), its cities.json and polygons.json: the alert areas of the Home Front
                  Command, with the middle and the outline of every place
A position is used only when something else agrees with it. 85 localities of the first list sit on one point in the Negev, where the
geocoder puts a name it does not know, one is in California, and some stand on another place of the same name: the city of Tamra on the
village of Tamra, 30 km away. The outlines tell those.
"""
import collections, difflib, json, math, os, re, sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); src = lambda f: json.load(open(os.path.join(sys.argv[1], f)))
os.chdir(HERE); os.makedirs("dem", exist_ok=True)
from hz import dest, elev, fetch, fx

OSM = {str(x["id"]): x for x in src("locations.json")}; LIST = src("cities.json"); GEO = src("places.json"); AREA = src("areas.json")
ALERT = {c["name"]: c for c in src("alerts.json") if c["id"] and c.get("lat")}
SITES = json.loads("[" + re.search(r"g\.SITES = \[(.*?)\n\]; if", open("../sites.js").read(), re.S).group(1) + "]")
km = lambda a, b: math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 94)
he = lambda s: re.sub(r"\s+", "", re.sub(r"[^א-ת ]", " ", re.sub(r"\(.*?\)", "", s)).replace("יי", "י").replace("וו", "ו"))
def latin(s):
    s = re.sub(r"\(.*?\)", "", (s or "").lower())
    for a, b in zip("ẕẖḥḩṭţšśīāūqw", "zhhhttssiauk" + "v"): s = s.replace(a, b)
    for a, b in (("tz", "z"), ("ts", "z"), ("ch", "h"), ("kh", "h"), ("ph", "f"), ("ou", "u"), ("ee", "i"), ("oo", "u"), ("ay", "ai"), ("ey", "e"), ("ei", "e")): s = s.replace(a, b)
    return re.sub(r"(.)\1", r"\1", re.sub(r"[^a-z]", "", s))
by = collections.defaultdict(list)
for n, hs, la, lo in GEO:
    by[latin(n)].append((la, lo))
    for h in hs: by[he(h)].append((la, lo))
names = [(latin(n), (la, lo)) for n, _, la, lo in GEO]

# By hand, after looking: wrong or missing in the first list, found in GeoNames under another spelling.
AT = {"קרית טבעון": (32.7122, 35.1251), "שער מנשה": (32.4498, 35.0156), "כפר רוזנואלד (זרעית)": (33.0994, 35.2896), "ריחאניה": (33.049, 35.4882), "מאיר שפיה": (32.5904, 34.9717), "בית זיד": (32.7012, 35.1152),
      "אלון מורה": (32.2342, 35.333), "ארגמן": (32.1731, 35.5242), "רמת הנשיא טראמפ": (33.1327, 35.6912), "חברון": (31.5294, 35.0938), "קרית ארבע": (31.5284, 35.119), "עופרה": (31.9563, 35.2601),
      "נווה שלום": (31.8178, 34.9772), "משואה": (32.1118, 35.4903), "מיטל": (32.4375, 35.4158), "משכיות": (32.3167, 35.5),
      "קדומים": (32.2121, 35.1575), "רבבה": (32.1193, 35.129), "כרמי צור": (31.6098, 35.1017)}
# Right in the first list, but with no neighbour close enough to confirm it: read on a map.
FINE = "אשכולות באר_מילכה בית_יתיר גיתית טנא כמהין מחולה מעון מצפה_שלם ניצני_סיני סנסנה ענב פני_חבר צוקים רותם שדמות_מחולה שיטים שילה תלם".split(); FINE = {n.replace("_", " ") for n in FINE}
LEAVE = {"קרית יערים(מוסד)", "תראבין א-צאנע (שבט)", "תל אביב - יפו", "מודיעין-מכבים-רעות", "משמר יהודה", "קרית שלמה", "חוג'ייראת (ד'הרה)", "ח'ואלד (שבט)", "סואעד (כמאנה) (שבט)"}
SHORT = {"ניר דוד (תל עמל)": "ניר דוד", "כרם ביבנה (ישיבה)": "כרם ביבנה", "פקיעין (בוקייעה)": "פקיעין", "תראבין א-צאנע(ישוב)": "תראבין א־צאנע", "ערערה-בנגב": "ערערה בנגב", "כפר רוזנואלד (זרעית)": "זרעית (כפר רוזנואלד)",
         "אבו קרינאת (יישוב)": "אבו קרינאת", "ברכה": "הר ברכה", "אספר": "מיצד (אספר)", "אובנת": "אבנת", "סעוה": "סעווה", "שער שומרון": "שערי תקווה"}
# The same place under another name in the alert areas, and places that only they have.
ALIAS = {"טייבה (בעמק)": "טייבה בגלבוע", "טמרה (יזרעאל)": "טמרה בגלבוע", "רומאנה": "עוזייר, רומאנה", "עוזייר": "עוזייר, רומאנה", "סואעד (חמירה)": "סואעד חמירה", "בית חוגלה": "בית חגלה",
         "פקיעין חדשה": "פקיעין החדשה", "בן שמן (כפר נוער)": "כפר נוער בן שמן", "ברכה": "הר ברכה", "לשם": "עלי זהב - לשם", "אספר": "מיצד", "אובנת": "אבנת", "גבעות הרואה": "גבעת הרואה", "צופיה": "מעון צופיה", "שחרית": "חוות שחרית", "שער שומרון": "שערי תקווה"}
ONLY = "אביתר,אל פורעה,אש קודש,ברטעה,גבעת אסף,גבעת הראל,חוות גלעד,חירן,חמדת ימים,חמת גדר,כפר אלדד,כרמית,מעלה רחבעם,נופי נחמיה,עופרים,עין אל סהלה,עין בוקק,עץ אפרים,צמח,קידה,שדה בועז,שדה בר,תל חי".split(",")

shared = collections.Counter((round(x["lat"], 4), round(x["lon"], 4)) for x in OSM.values())
good, wait = [], []
for c in LIST:
    n, d, x = c["nameHe"], c["regionName"], OSM.get(str(c["code"]))
    if n in LEAVE or n.startswith("מחנה "): continue
    p = x and shared[(round(x["lat"], 4), round(x["lon"], 4))] < 3 and (x["lat"], x["lon"]) or None
    same = by.get(he(n), []) + by.get(latin(c["nameEn"]) or "-", [])
    if n in AT: good.append((c, AT[n])); continue
    if p and (n in FINE or any(km(p, q) <= 3 for q in same) or any(km(p, q) <= 2.5 and difflib.SequenceMatcher(None, latin(c["nameEn"]), m).ratio() >= .6 for m, q in names)): good.append((c, p)); continue
    wait.append((c, p, same))
near = lambda p, d: min((km(p, q) for c, q in good if c["regionName"] == d), default=99)
REACH = {"באר שבע": 22, "ירדן (יריחו)": 15, "גולן": 12}; more, out = [], []
for c, p, same in wait:
    d = c["regionName"]; ok = [q for q in ([p] if p else []) + same if near(q, d) <= REACH.get(d, 8)]
    (more if ok else out).append((c, ok[0]) if ok else c["nameHe"])
good += more

def outside(p, c):                                            # km from the outline of an alert area, 0 inside it
    l = AREA.get(str(c["id"])); odd = False
    if not l: return max(0, km(p, (c["lat"], c["lng"])) - 1)
    for (a, b), (d, e) in zip(l, l[-1:] + l[:-1]):
        if (b > p[1]) != (e > p[1]) and p[0] < (d - a) * (p[1] - b) / (e - b) + a: odd = not odd
    return 0 if odd else min(km(p, q) for q in l)
loose = {he(n): c for n, c in ALERT.items()}
def area(n): return ALERT.get(ALIAS.get(n)) or ALERT.get(n) or ALERT.get(re.sub(r"\s*\(.*?\)", "", n)) or loose.get(he(n))
for i, (c, p) in enumerate(good):
    a = area(c["nameHe"])
    if a and outside(p, a) > (.2 if shared[(round(p[0], 4), round(p[1], 4))] > 1 else 1): print("moved %.1f km: %s" % (km(p, (a["lat"], a["lng"])), c["nameHe"])); good[i] = (c, (a["lat"], a["lng"]))
new = [c for c in LIST if c["nameHe"] in set(out) | set(ALIAS) and not any(c is g for g, _ in good) and area(c["nameHe"])]
good += [(c, (area(c["nameHe"])["lat"], area(c["nameHe"])["lng"])) for c in new] + [({"code": 100000 + ALERT[n]["id"], "nameHe": n}, (ALERT[n]["lat"], ALERT[n]["lng"])) for n in ONLY]
out = [n for n in out if n not in {c["nameHe"] for c in new}]; twice = [n for n, k in collections.Counter(he(c["nameHe"]) for c, _ in good if c["code"] > 100000 or he(c["nameHe"]) in map(he, ONLY)).items() if k > 1]; assert not twice, twice
print(len(good), "localities,", len(more), "of them confirmed only by their neighbours,", len(new), "placed only by the alert areas; left out:", len(out), ", ".join(out))

def show(n):
    n = SHORT.get(n, n); n = re.sub(r"\s*[-–]\s*", "־", n); n = re.sub(r"\bקרית\b", "קריית", n)
    return re.sub(r"\s+", " ", n.replace('"', "״").replace("'", "׳")).strip()
bare = collections.Counter(he(c["nameHe"]) for c, _ in good); have = {he(s["name"]) for s in SITES if s["kind"] == "יישוב"}
rows = []
for c, p in good:
    n = show(c["nameHe"])
    if he(n) in have: continue
    if bare[he(c["nameHe"])] == 1: n = re.sub(r"\s*\((שבט|יישוב|ישוב)\)", "", n)
    rows.append([c["code"], n, round(p[0], 4), round(p[1], 4)])
rows.sort(key=lambda r: r[1])

# The terrain to the west of every one, as in horizon.py. One character for each 2 degrees from azimuth 216 (under a high mountain
# the sun is gone two hours early, and then it is still far to the south): the height of the horizon in quarter degrees from -1 to 6 and
# half degrees above, or ~ where it is open sea.
AZ = np.arange(216, 305, 2); Re = 6371000 / (1 - .13); NEAR = np.arange(300, 12000, 60.); FAR = np.arange(12000, 165000, 250.)
ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_"
def horizon(r):
    la, lo = r[2:4]; h = elev(la, lo, 12)[0]; eye = h + 2; s = ""
    for az in AZ:
        e = np.r_[elev(*dest(la, lo, az, NEAR / 1000), 12), elev(*dest(la, lo, az, FAR / 1000), 9)]; d = np.r_[NEAR, FAR]
        a = np.degrees(np.arctan((e - eye) / d - d / (2 * Re))); k = a.argmax(); v = a[k]
        s += "~" if e[k] <= .5 and h > -100 and la > 29.7 else ABC[int(np.clip(round((v + 1) * 4) if v < 6 else 28 + round((v - 6) * 2), 0, 63))]
    return [*r, round(float(h)), s]
if __name__ == "__main__":
    need = set()
    for r in rows:
        for az in AZ:
            for z, d in ((12, NEAR), (9, FAR)):
                x, y = fx(*dest(r[2], r[3], az, d / 1000), z); need |= {(z, int(a), int(b)) for a, b in zip(x // 256, y // 256)}
    print(len(need), "tiles"); list(ThreadPoolExecutor(16).map(fetch, need))
    with ProcessPoolExecutor() as ex: rows = list(ex.map(horizon, rows, chunksize=24))
    open("../towns.js", "w").write("""// Generated by tools/towns.py. Do not edit by hand.
// Official names and codes: Central Bureau of Statistics. Positions (c) OpenStreetMap contributors, ODbL 1.0, GeoNames, CC BY 4.0, and the
// alert areas of the Home Front Command (npm pikud-haoref-api, Apache 2.0), whose codes here are 100000 and more.
// Elevation and horizon: AWS Terrain Tiles. [code, name, lat, lon, elevation in m, horizon: see tools/towns.py]
(function (g) { g.TOWNS = [
""" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + """
]; if (typeof module !== 'undefined') module.exports = g.TOWNS; })(typeof globalThis !== 'undefined' ? globalThis : this);
""")
    print(len(rows), "written,", os.path.getsize("../towns.js"), "bytes")
