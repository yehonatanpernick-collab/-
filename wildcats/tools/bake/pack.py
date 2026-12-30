"""Packs the light plants, trees and stones made by tree.mjs into small files for the game.

python3 -I tools/bake/pack.py <folder with the scans> <folder made by tree.mjs> <assets folder> <packs.json> [names...]
Every pack becomes <out>/<name>.json (shapes, base64) and <out>/<name>.webp (one picture for all of them).
"""
import base64, json, os, sys
import cv2, numpy as np
src, raw, out, cfg = sys.argv[1:5]; packs = json.load(open(cfg)); want = sys.argv[5:] or list(packs)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)

def load(p, flag=cv2.IMREAD_COLOR):
    a = cv2.imread(p, flag); assert a is not None, p; return a.astype(np.float32) / 255

def tile(t, name):
    """one picture, colours corrected, leaves without a fringe: linear rgb + alpha at the wanted size"""
    own = t['tex'].endswith(('.png', '.webp')); f = t['tex'] if own else f"{t['tex']}/textures/{t['tex']}_{t.get('part', '')}diff_1k.jpg"
    if own: a = cv2.imread(f if os.path.exists(f) else os.path.join(raw, f), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255; rgb, al = a[..., 2::-1], a[..., 3].copy()
    else:
        rgb = load(f if os.path.exists(f) else os.path.join(src, f))[..., ::-1]; al = np.ones(rgb.shape[:2], np.float32)
        if t.get('alpha'): al = load(os.path.join(src, t['alpha']), cv2.IMREAD_GRAYSCALE); al = cv2.resize(al, rgb.shape[1::-1], interpolation=cv2.INTER_AREA)
    if t.get('crop'): x, y, w, h = t['crop']; H, W = al.shape; s = np.s_[int(y * H):int((y + h) * H), int(x * W):int((x + w) * W)]; rgb, al = rgb[s], al[s]
    rgb = lin(rgb); w, h = t['at'][2:]; m = cv2.resize(rgb * al[..., None], (w, h), interpolation=cv2.INTER_AREA); al = cv2.resize(al, (w, h), interpolation=cv2.INTER_AREA); rgb = m / np.maximum(al, 1e-3)[..., None]
    mean = rgb[al > .5].mean(0); g = np.array(t.get('gain', [1, 1, 1]), np.float32); L = (rgb @ np.array([.2126, .7152, .0722], np.float32))[..., None]; rgb = (L + (rgb - L) * t.get('sat', 1)) * g
    print(f"  {name}: mean {np.round(mean, 3)} -> {np.round(rgb[al > .5].mean(0), 3)}, cover {al.mean():.2f}")
    if al.min() < .5: # bleed the colour of the leaves into the empty space
        _, lab = cv2.distanceTransformWithLabels((al < .5).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(al >= .5); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[ys, xs]] = ys * w + xs; far = al < .5; rgb[far] = rgb.reshape(-1, 3)[idx[lab[far]]]
    return np.clip(rgb, 0, 1), al

def shape(L, at, size, ext, k=1., c=(0, 0, 0), fn=None):
    p = (np.array(L['p'], np.float64).reshape(-1, 3) - c) * k; n = np.array(L['n'], np.float64).reshape(-1, 3); a = np.array(L['a'], np.float64); i = np.array(L['i'], np.uint32); uv = np.array(L['u'], np.float64).reshape(-1, 2) if 'u' in L else np.zeros((len(p), 2))
    if fn: p = fn(p)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    if 'u' in L and at: uv = (np.array(at[:2]) + np.clip(uv, .001, .999) * at[2:]) / size
    assert len(p) < 65536, len(p); lo, hi = p.min(0), p.max(0); mid, h = (lo + hi) / 2, np.maximum((hi - lo) / 2, 1e-6)
    P = np.zeros((len(p), 4), np.int16); P[:, :3] = np.round((p - mid) / h * 32767); N = np.zeros((len(p), 4), np.int8); N[:, :3] = np.round(n * 127); X = np.empty((len(p), 4), np.uint8); X[:, 0] = np.clip(a, 0, 1) * 255; X[:, 1:] = np.clip(np.array(ext), 0, 1) * 255
    b = P.tobytes() + N.tobytes() + np.round(uv * 65535).astype(np.uint16).tobytes() + X.tobytes() + i.astype(np.uint16).tobytes()
    return {'n': len(p), 'i': len(i), 'c': [round(float(x), 5) for x in mid], 'h': [round(float(x), 5) for x in h], 'd': base64.b64encode(b).decode()}

def join(A, B):
    """leaves and stem of one plant, both already on the shared picture"""
    n = len(A['p']) // 3; return {k: A[k] + B[k] for k in 'pnua'} | {'i': A['i'] + [x + n for x in B['i']]}

for name in want:
    P = packs[name]; size = P['size']; W, H = size if isinstance(size, list) else (size, size); print(name); rgb = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32); geo = {}
    if P.get('bump'): nrm = np.zeros((H, W, 3), np.float32) + [.5, .5, 1]
    for t in P['tiles']:
        x, y, w, h = t['at']; c, a = tile(t, t['id']); rgb[y:y + h, x:x + w] = c; al[y:y + h, x:x + w] = a
        if P.get('bump'): m = load(os.path.join(src, t['tex'], 'textures', f"{t['tex']}_nor_gl_1k.jpg"))[..., ::-1]; nrm[y:y + h, x:x + w] = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)
        size_ = np.array([W, H]); ext = [t.get('flex', 0), t.get('trans', 0), t.get('kind', 0)]
        for j, s in enumerate(t.get('shapes', [])):
            d = json.load(open(f"{raw}/{s['raw']}.raw.json"))
            if 'cards' in d: geo[s['as']] = [shape(L, t['at'], size_, ext) for L in d['cards']]; continue
            for q, part in enumerate(d['parts']):
                if 'only' in s and q not in s['only']: continue
                lo, hi = np.array(part['box'][0]), np.array(part['box'][1]); c, k = np.zeros(3), 1.
                if s.get('unit'): c = (lo + hi) / 2; c[1] = lo[1]; k = 1 / max(hi[0] - lo[0], hi[2] - lo[2]) # stones: one metre wide, standing on the ground
                if s.get('centre'): c = (lo + hi) / 2; c[1] = lo[1]
                rot = (lambda p: np.stack([p[:, 2], p[:, 1], -p[:, 0]], 1)) if s.get('turn') else None
                L = [shape(l, t['at'], size_, ext, k, c, rot) for l in part['lods']]; geo[s['as'] + (f'_{q}' if len(d['parts']) > 1 else '')] = L; print('   ', s['as'], q, [(l['i'] // 3, l['n']) for l in L], np.round((hi - lo) * k, 2))
    img = np.concatenate([enc(rgb)[..., ::-1], al[..., None]], 2); img = np.round(np.clip(img, 0, 1) * 255).astype(np.uint8); from_a = al.min() < .99
    from PIL import Image
    im = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGRA2RGBA)); im = im if from_a else im.convert('RGB'); im.save(f'{out}/{name}.webp', quality=P.get('quality', 90), method=6, exact=True, alpha_quality=85)
    if P.get('bump'): Image.fromarray(np.round(np.clip(nrm, 0, 1) * 255).astype(np.uint8)).save(f'{out}/{name}_n.webp', quality=86, method=6)
    for t in P.get('trees', []):
        d = json.load(open(f"{raw}/{t['raw']}.raw.json")); w = d['wood'][0]['p']; top = max(max(d['cards'][0]['p'][1::3]), max(w[1::3])); y0, add = t.get('stretch', [1, 0]); H1 = top + add # a tall trunk: everything above y0 moves up
        def fn(p):
            y = p[:, 1].copy(); u = np.clip(y / y0, 0, 1); q = p.copy(); q[:, 1] = np.where(y < y0, y + add * (u * u * (3 - 2 * u)) , y + add); return q / H1
        A = [0, 0, W, H]; geo[t['as'] + '.leaves'] = [shape(L, A, np.array([W, H]), [0, .8, 0], fn=fn) for L in d['cards']]; geo[t['as'] + '.trunk'] = [shape(L, None, None, [0, 0, 0], fn=fn) for L in d['wood']]
        p = np.array(d['cards'][0]['p']).reshape(-1, 3) / H1; r = np.quantile(np.hypot(p[:, 0], p[:, 2]), .995); geo.setdefault('_', {})[t['as']] = {'wide': round(float(r), 3), 'high': round(float(H1), 2)}; print('   ', t['as'], geo['_'][t['as']], [(l['i'] // 3) for k in ('.leaves', '.trunk') for l in geo[t['as'] + k]])
    json.dump(geo, open(f'{out}/{name}.json', 'w'), separators=(',', ':')); print('  ', name, os.path.getsize(f'{out}/{name}.json') >> 10, 'KB json', os.path.getsize(f'{out}/{name}.webp') >> 10, 'KB picture', os.path.getsize(f'{out}/{name}_n.webp') >> 10 if P.get('bump') else '')
