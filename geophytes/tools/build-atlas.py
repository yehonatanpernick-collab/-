"""מאחד את תמונות הרשימה הקטנות (img/t/*.jpg) לשני קבצי אטלס – אחד לכל אוסף – כדי לחסוך מאות קבצים.
פלט: img/atlas-geo.jpg, img/atlas-mam.jpg, js/atlas.js { geo: {cols, rows, idx:{code:n}}, mam: {...} }"""
import json, os, re
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TW, TH, COLS = 240, 180, 16
codes = {
  'geo': re.findall(r'"c":"([^"]+)"', open(os.path.join(ROOT, 'data', 'species.js'), encoding='utf-8').read()),
  'mam': [m['c'] for m in json.load(open(os.path.join(ROOT, 'data', 'raw', 'mammals.json')))],
}
out = {}
for kind, cs in codes.items():
    have = [c for c in cs if os.path.exists(os.path.join(ROOT, 'img', 't', f'{c.lower()}.jpg'))]
    rows = (len(have) + COLS - 1) // COLS
    sheet = Image.new('RGB', (COLS * TW, rows * TH), (236, 231, 214))
    idx = {}
    for n, c in enumerate(have):
        im = Image.open(os.path.join(ROOT, 'img', 't', f'{c.lower()}.jpg')).convert('RGB').resize((TW, TH), Image.LANCZOS)
        sheet.paste(im, ((n % COLS) * TW, (n // COLS) * TH)); idx[c] = n
    sheet.save(os.path.join(ROOT, 'img', f'atlas-{kind}.jpg'), 'JPEG', quality=74, optimize=True, progressive=True)
    out[kind] = dict(cols=COLS, rows=rows, idx=idx)
    print(kind, len(have), 'thumbs', os.path.getsize(os.path.join(ROOT, 'img', f'atlas-{kind}.jpg')) // 1024, 'KB')
open(os.path.join(ROOT, 'js', 'atlas.js'), 'w', encoding='utf-8').write('// נוצר ע"י tools/build-atlas.py\nexport const ATLAS = ' + json.dumps(out) + ';\n')
