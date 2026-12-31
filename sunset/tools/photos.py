"""Builds the photographs of real sunsets that the page shows: photos/<n>.webp and photos.js.
Usage: python3 photos.py   (Pillow; downloads about 15 MB from the USGS image archive, half a minute)

photos.json has a row for each evening:
  file      a photo of the USGS National Imagery Management System (public domain), from about the moment the sky was at its best
  kind      which of the eight KINDS of model.js it is, read by eye from this very photo
  drawn     1 = drawn by lot among the evenings of calibration.npz whose forecast looks like a forecast in Israel, without looking at
            the photo. Only these are shown as "sunsets that had a forecast like this one", so they fail as often as the forecast does.
            0 = picked by eye as an example of a rare kind, and shown only as an example
  forecast  chance of every kind in per mille, a day ahead, by the formula of model.js

Checked on the 136 drawn evenings whose first photo had true colours: the headline name was right in 62% of them, one of the first two
in 82%. calibrate.py finds 61% and 79% on all 2,386 evenings.
"""
import glob, io, json, os, re, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "photos")
# The part of the picture to show (left, top, right, bottom): the west, without the banner and the time stamp.
BOX = {"CA_Dutch_Slough": (144, 52, 660, 396), "NE_Platte_River": (0, 0, 546, 364), "NJ_Inside_Thorofare": (110, 44, 650, 404), "NJ_Shark_River": (130, 42, 652, 390)}
HOURS = {"CA": -8, "NE": -6, "NJ": -5}

def picture(key):
    url = "https://usgs-nims-images.s3.amazonaws.com/720/" + urllib.parse.quote(key)
    for n in range(4):
        try: return Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "sunset-map/1.0"}), timeout=30).read())).convert("RGB")
        except OSError as e: err = e
    raise err

def main():
    rows = json.load(open(os.path.join(HERE, "photos.json")))
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, "*.webp")): os.remove(f)
    with ThreadPoolExecutor(12) as ex: pics = list(ex.map(lambda r: picture(r[0]), rows))
    js = []
    for n, ((key, kind, drawn, p), im) in enumerate(zip(rows, pics)):
        im.crop(next(b for k, b in BOX.items() if key.startswith(k))).resize((540, 360), Image.LANCZOS).save(os.path.join(OUT, f"{n}.webp"), "WEBP", quality=74, method=6)
        utc = datetime.strptime(re.search(r"___(\d{4}-\d\d-\d\dT\d\d-\d\d)", key)[1], "%Y-%m-%dT%H-%M")
        js.append([kind, key[:2], (utc + timedelta(hours=HOURS[key[:2]])).strftime("%Y-%m-%d"), drawn, p])
    with open(os.path.join(HERE, "..", "photos.js"), "w") as f:
        f.write("// Real sunsets, made by tools/photos.py: [kind, state, date, drawn by lot, forecast in per mille] of photos/<row>.webp. Photos: USGS.\nwindow.PHOTOS = [\n")
        f.write(",\n".join(json.dumps(r, separators=(",", ":")) for r in js) + "\n];\n")
    print(len(js), "photos,", sum(os.path.getsize(f) for f in glob.glob(os.path.join(OUT, "*.webp"))) // 1000, "kB")

if __name__ == "__main__": main()
