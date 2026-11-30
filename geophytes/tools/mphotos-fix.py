"""תיקון ידני אחרי mphotos-build.py: סדר/השמטה של מסגרות שנבדקו בעין (עקבות, חיה מתה, תמונה חשוכה)."""
import json, os, re
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = {'m-jacor': [2, 3, 1], 'm-geran': [], 'm-mersa': [], 'm-vuca': [3, 1, 2], 'm-vuru': [2, 3, 1],
       'm-hyahy': [1, 3, 4, 2, 0], 'm-gazdo': [1, 2, 3, 0], 'm-acodi': [4, 3, 1, 2]}
W, H = 720, 540
p = os.path.join(ROOT, 'data', 'mphotos.js')
ph = json.loads(re.search(r'export const MPHOTOS = (\{.*\});', open(p, encoding='utf-8').read(), re.S).group(1))
for code, order in FIX.items():
    f = os.path.join(ROOT, 'img', f'{code}.jpg'); t = os.path.join(ROOT, 'img', 't', f'{code}.jpg')
    if code not in ph or not os.path.exists(f): continue
    if not order:
        os.remove(f); os.path.exists(t) and os.remove(t); ph.pop(code); continue
    im = Image.open(f); frames = [im.crop((i * W, 0, (i + 1) * W, H)) for i in range(im.width // W)]
    order = [i for i in order if i < len(frames)]
    strip = Image.new('RGB', (W * len(order), H))
    for k, i in enumerate(order): strip.paste(frames[i], (k * W, 0))
    strip.save(f, 'JPEG', quality=78, optimize=True, progressive=True)
    frames[order[0]].resize((360, 270), Image.LANCZOS).save(t, 'JPEG', quality=76, optimize=True)
    ph[code] = [ph[code][i] for i in order]
open(p, 'w', encoding='utf-8').write('// נוצר ע"י tools/mphotos-build.py + mphotos-fix.py\nexport const MPHOTOS = ' + json.dumps(ph, ensure_ascii=False) + ';\n')
print(len(ph), 'taxa with photos')
