"""תמונות ליונקים: בחירה מתוך cand/m-*/ (מועמדות מ-iNaturalist, CC בלבד) לפי חדות, צבעוניות ומיקום במיון;
בלי ציון "פריחה". פלט: img/m-<code>.jpg (פס מסגרות), img/t/m-<code>.jpg, data/mphotos.js. לא נוגע בתמונות הצמחים."""
import importlib.util, json, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
spec = importlib.util.spec_from_file_location('pb', os.path.join(os.path.dirname(__file__), 'photos-build.py'))
pb = importlib.util.module_from_spec(spec); spec.loader.exec_module(pb)
ROOT, CAND, IMG = pb.ROOT, pb.CAND, pb.IMG

def choose(code):
    d = os.path.join(CAND, code); mp = os.path.join(d, 'meta.json')
    if not os.path.exists(mp): return []
    meta = json.load(open(mp)); rows = []
    for i, m in enumerate(meta):
        p = os.path.join(d, f'{i:02d}.jpg')
        if not os.path.exists(p): continue
        try: sharp, lum, sat, dh, _ = pb.feats(p)
        except Exception: continue
        if sharp < 30 or lum < 30 or lum > 230: continue
        rows.append(dict(m=m, sharp=sharp, sat=sat, dh=dh, pos=i))
    if not rows: return []
    sh = np.array([np.log1p(r['sharp']) for r in rows]); sa = np.array([r['sat'] for r in rows])
    z = lambda v: (v - v.mean()) / (v.std() + 1e-6) if len(v) > 1 else np.zeros_like(v)
    for k, r in enumerate(rows):
        r['score'] = (2.0 if r['m'].get('prior', 0) < 0 else 0) + 0.5 * (1 - r['pos'] / max(len(meta), 1)) + 0.35 * z(sh)[k] + 0.15 * z(sa)[k]
    rows.sort(key=lambda r: -r['score'])
    picked = []
    for r in rows:
        if all(int((r['dh'] != q['dh']).sum()) > 9 for q in picked): picked.append(r)
    want = 3 if len(picked) < 4 else 4 if len(picked) < 7 else 5
    return picked[:want]

M = json.load(open(os.path.join(ROOT, 'data', 'raw', 'mammals.json')))
for f in os.listdir(IMG):
    if f.startswith('m-'): os.remove(os.path.join(IMG, f))
for f in os.listdir(os.path.join(IMG, 't')):
    if f.startswith('m-'): os.remove(os.path.join(IMG, 't', f))
used, sels = {}, []
for sp in M:
    keep = []
    for r in choose(sp['c']):
        pid = r['m']['id']
        if pid in used and not (sp['c'].startswith('m-sp') and used[pid].startswith('m-sp')): continue  # חולדים: אותן תמונות לכל ארבעת המינים (נראים זהים)  # אותה תמונה לא תופיע אצל שני טקסונים (מין ותת-מין)
        used[pid] = sp['c']; keep.append(r)
    sels.append((sp['c'], keep))
with ThreadPoolExecutor(4) as ex:
    res = list(ex.map(pb.build_one, sels))
out = {}
for code, frames, credits in res:
    if not frames: continue
    strip = Image.new('RGB', (pb.W * len(frames), pb.H))
    for i, fr in enumerate(frames): strip.paste(fr, (i * pb.W, 0))
    strip.save(os.path.join(IMG, f'{code}.jpg'), 'JPEG', quality=78, optimize=True, progressive=True)
    frames[0].resize((pb.TW, pb.TH), Image.LANCZOS).save(os.path.join(IMG, 't', f'{code}.jpg'), 'JPEG', quality=76, optimize=True)
    out[code] = credits
open(os.path.join(ROOT, 'data', 'mphotos.js'), 'w', encoding='utf-8').write('// נוצר ע"י tools/mphotos-build.py\nexport const MPHOTOS = ' + json.dumps(out, ensure_ascii=False) + ';\n')
from collections import Counter
print(len(out), 'taxa with photos of', len(M), dict(Counter(len(v) for v in out.values())), 'none:', [s['c'] for s in M if s['c'] not in out])
