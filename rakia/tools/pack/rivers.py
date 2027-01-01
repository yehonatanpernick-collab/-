# Writes the river and road distance map, data/map/sdf.webp (4096 x 4096, lossless).
#   python3 rivers.py <worldgen output folder> <sdf.ppm from pack> <output .webp> <world.json, gets the list of bridges>
# red    side of the river: 128 + 127 * clamp(s / (8 * half width)), s = signed distance to the middle line; the banks are at 1/8.
#        A signed value crosses the river in a straight line, so it survives halving and mipmaps. An unsigned distance breaks into dots.
# green  side of the road: 128 + 2 * s, in metres
# blue   4 * distance to the nearest road middle or river bank, whichever is closer: says where the two sides above may be trusted
import sys, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
world, ppm, out = sys.argv[1:4]; N = 4096; PX = 16.0; HALF = 32768.0; REACH = 300.0
seg = np.fromfile(world + '/rivers.bin', dtype='<f4').reshape(-1, 7).astype(np.float64); cut = (np.fromfile(world + '/rsdf4096.f32', dtype='<f4') >= 399.0).reshape(N, N) & (np.fromfile(world + '/lake4096.f32', dtype='<f4') <= -9000).reshape(N, N) # runways, and land far from any river
old = np.array(Image.open(ppm).convert('RGB')); best = np.full((N, N), 1e9); side = np.ones((N, N)); hw = np.full((N, N), 10.0)
for ax, az, bx, bz, ha, hb, A in seg:
    w = 0.5 * (5.5 + 3.9 * np.sqrt(A * 1e-6)); i0 = max(0, int((min(ax, bx) - REACH + HALF) / PX)); i1 = min(N, int((max(ax, bx) + REACH + HALF) / PX) + 2); j0 = max(0, int((min(az, bz) - REACH + HALF) / PX)); j1 = min(N, int((max(az, bz) + REACH + HALF) / PX) + 2)
    if i0 >= i1 or j0 >= j1: continue
    x = (np.arange(i0, i1) + 0.5) * PX - HALF - ax; z = ((np.arange(j0, j1) + 0.5) * PX - HALF - az)[:, None]; dx, dz = bx - ax, bz - az; L = dx * dx + dz * dz
    if L < 1e-6: continue
    t = np.clip((x * dx + z * dz) / L, 0, 1); d = np.hypot(x - t * dx, z - t * dz); s = np.sign(x * dz - z * dx); s[s == 0] = 1
    m = d < best[j0:j1, i0:i1] - 1e-6; best[j0:j1, i0:i1][m] = d[m]; side[j0:j1, i0:i1][m] = s[m]; hw[j0:j1, i0:i1][m] = w
v = np.where(best < 1e8, side * np.clip(best / (8 * hw), 0, 1), 1.0); bank = np.maximum(0, best - hw)
gate = np.minimum(old[..., 2].astype(np.float64), np.where(cut, 255, np.clip(bank * 4, 0, 255)))
img = np.stack([np.rint(128 + 127 * v), old[..., 1], np.rint(gate)], -1).clip(0, 255).astype(np.uint8)
Image.fromarray(img).save(out, lossless=True, quality=100, method=6, exact=True); print('river pixels', int((bank <= 0).sum()), 'share of map with a river near', float((best < 60).mean()))

# ---- small bridges: every place where a road crosses a river at a fair angle. world.json gets
#      "bridges": [x, z, ux, uz, [[along, height] * 4]]  the road surface from ground to ground, along the unit vector (ux, uz)
import json
path = sys.argv[4]; text = open(path).read(); W = json.loads(text); H = np.fromfile(world + '/h4096.f32', dtype='<f4').reshape(N, N)
def ground(x, z):
    f, g = (x + HALF) / PX - 0.5, (z + HALF) / PX - 0.5; i, j = int(f), int(g); u, v = f - i, g - j
    return float((H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v)
found = []
for r in W['roads']:
    p = np.array(r, float).reshape(-1, 2); run = np.concatenate([[0], np.cumsum(np.hypot(*(p[1:] - p[:-1]).T))]); at = lambda s: np.array([np.interp(s, run, p[:, 0]), np.interp(s, run, p[:, 1])])
    for k in range(len(p) - 1):
        a, d = p[k], p[k + 1] - p[k]; lo, hi = np.minimum(a, a + d) - 5, np.maximum(a, a + d) + 5
        for s in seg[(np.minimum(seg[:, 0], seg[:, 2]) < hi[0]) & (np.maximum(seg[:, 0], seg[:, 2]) > lo[0]) & (np.minimum(seg[:, 1], seg[:, 3]) < hi[1]) & (np.maximum(seg[:, 1], seg[:, 3]) > lo[1])]:
            e = s[2:4] - s[0:2]; D = d[0] * e[1] - d[1] * e[0]
            if abs(D) < 1e-9: continue
            t = ((s[0] - a[0]) * e[1] - (s[1] - a[1]) * e[0]) / D; q = ((s[0] - a[0]) * d[1] - (s[1] - a[1]) * d[0]) / D
            if not (0 <= t < 1 and 0 <= q < 1): continue
            c = a + d * t; m = run[k] + t * np.hypot(*d); w = 0.5 * (5.5 + 3.9 * np.sqrt(s[6] * 1e-6)); u = at(m + 30) - at(m - 30); u /= np.hypot(*u); sn = abs(u[0] * e[1] - u[1] * e[0]) / np.hypot(*e)
            if sn < 0.35 or any(np.hypot(*(c - f[0])) < 60 for f in found): continue
            if cut[int((c[1] + HALF) / PX), int((c[0] + HALF) / PX)]: continue
            L = np.clip(2 * w / sn + 22, 42, 96) / 2; g = lambda o: ground(*(c + u * o)); y0, y1 = g(-L) + 0.3, g(L) + 0.3; line = lambda o: y0 + (y1 - y0) * (o + L) / (2 * L)
            if abs(y1 - y0) > 0.1 * 2 * L: continue
            up = max(0.0, g(0) + 2.4 - line(0), max(g(o) + 0.3 - line(o) for o in np.linspace(-L, L, 13))); y0 += up; y1 += up; prof = [[-L, y0], [L, y1]]
            for sgn, y in ((-1, y0), (1, y1)): # a short ramp down to the road
                o = L
                while o < L + 60 and g(sgn * o) + 0.05 < y - (o - L) * 0.075: o += 2
                prof.insert(0, [-o, g(-o) + 0.05]) if sgn < 0 else prof.append([o, g(o) + 0.05])
            found.append((c, [round(c[0], 1), round(c[1], 1), round(u[0], 4), round(u[1], 4), [[round(float(o), 1), round(float(y), 2)] for o, y in prof]]))
W['bridges'] = [f[1] for f in found]; open(path, 'w').write(json.dumps(W, separators=(',', ':') if ': ' not in text[:200] else None, ensure_ascii=False)); print('bridges', len(found)); [print(f[1]) for f in found]
