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
# ---- roads that end in a river, in the middle of a village, go on to the other bank
import json
path = sys.argv[4]; text = open(path).read(); W = json.loads(text); width = lambda A: 0.5 * (5.5 + 3.9 * np.sqrt(A * 1e-6)); added = []
def bank(x, z): # distance to the nearest river bank, negative in the water
    dx, dz = seg[:, 2] - seg[:, 0], seg[:, 3] - seg[:, 1]; t = np.clip(((x - seg[:, 0]) * dx + (z - seg[:, 1]) * dz) / np.maximum(dx * dx + dz * dz, 1e-6), 0, 1); return float((np.hypot(x - seg[:, 0] - t * dx, z - seg[:, 1] - t * dz) - width(seg[:, 6])).min())
ends = [(r[0], r[1]) for r in W['roads']] + [(r[-2], r[-1]) for r in W['roads']]
for r in W['roads']:
    for tail in (0, 1):
        x, z, x1, z1 = (r[-2], r[-1], r[-4], r[-3]) if tail else (r[0], r[1], r[2], r[3])
        if bank(x, z) > 22 or sum(np.hypot(x - a, z - b) < 30 for a, b in ends) > 1: continue
        u = np.array([x - x1, z - z1], float); u /= np.hypot(*u); o = 10
        while o < 160 and (bank(x + u[0] * o, z + u[1] * o) < 50): o += 5
        if o >= 160: continue # it runs along the river, not over it
        q = [round(float(x + u[0] * o)), round(float(z + u[1] * o))]; added.append((x, z, *q)); print('road goes on', added[-1], 'length', o); r[:] = r + q if tail else q + r
v = np.where(best < 1e8, side * np.clip(best / (8 * hw), 0, 1), 1.0); bank = np.maximum(0, best - hw)
road, green = old[..., 2].astype(np.float64), old[..., 1].copy()
for ax, az, bx, bz in added:
    i0, i1 = (int((f(ax, bx) + g + HALF) / PX) for f, g in ((min, -70), (max, 86))); j0, j1 = (int((f(az, bz) + g + HALF) / PX) for f, g in ((min, -70), (max, 86))); x = (np.arange(i0, i1) + 0.5) * PX - HALF - ax; z = ((np.arange(j0, j1) + 0.5) * PX - HALF - az)[:, None]; dx, dz = bx - ax, bz - az; L = np.hypot(dx, dz)
    d = np.hypot(x - np.clip((x * dx + z * dz) / L ** 2, 0, 1) * dx, z - np.clip((x * dx + z * dz) / L ** 2, 0, 1) * dz); side2 = np.sign(x * dz - z * dx); box = np.s_[j0:j1, i0:i1]; near = d * 4 < road[box]; f = 1 # the sign has to go on from the road that is already there
    px, pz = (int((v + HALF) / PX) for v in (ax - dx / L * 24 - dz / L * 9, az - dz / L * 24 + dx / L * 9)); f = np.sign((int(green[pz, px]) - 128) or 1) * (np.sign((ax - dx / L * 24 - dz / L * 9 - ax) * dz - (az - dz / L * 24 + dx / L * 9 - az) * dx) or 1)
    green[box][near] = np.clip(128 + 2 * d * side2 * f, 0, 255)[near]; road[box] = np.minimum(road[box], d * 4)
gate = np.minimum(road, np.where(cut, 255, np.clip(bank * 4, 0, 255)))
img = np.stack([np.rint(128 + 127 * v), np.rint(green), np.rint(gate)], -1).clip(0, 255).astype(np.uint8)
Image.fromarray(img).save(out, lossless=True, quality=100, method=6, exact=True); print('river pixels', int((bank <= 0).sum()), 'share of map with a river near', float((best < 60).mean()))

# ---- small bridges. world.json gets "bridges": [road index, distance along the road, half length] where a country road crosses a river,
#      and [x, z, ux, uz, half length, half width of the street, width of its pavements] where a city street does. js/world/span.js lays them over the ground.
def crossings(a, b): # a, b: ends of a piece of road; yields point, share of the piece, river half width, sine of the angle
    d = b - a; lo, hi = np.minimum(a, b) - 5, np.maximum(a, b) + 5
    for s in seg[(np.minimum(seg[:, 0], seg[:, 2]) < hi[0]) & (np.maximum(seg[:, 0], seg[:, 2]) > lo[0]) & (np.minimum(seg[:, 1], seg[:, 3]) < hi[1]) & (np.maximum(seg[:, 1], seg[:, 3]) > lo[1])]:
        e = s[2:4] - s[0:2]; D = d[0] * e[1] - d[1] * e[0]
        if abs(D) < 1e-9: continue
        t = ((s[0] - a[0]) * e[1] - (s[1] - a[1]) * e[0]) / D; q = ((s[0] - a[0]) * d[1] - (s[1] - a[1]) * d[0]) / D
        if 0 <= t < 1 and 0 <= q < 1 and not cut[int((a[1] + d[1] * t + HALF) / PX), int((a[0] + d[0] * t + HALF) / PX)]: yield a + d * t, t, width(s[6]), abs(D) / np.hypot(*d) / np.hypot(*e)
found = []; town = next(t for t in W['towns'] if t['kind'] == 0); city = np.array([town['x'], town['z']])
for n, r in enumerate(W['roads']):
    p = np.array(r, float).reshape(-1, 2); run = np.concatenate([[0], np.cumsum(np.hypot(*(p[1:] - p[:-1]).T))]); here = []
    for k in range(len(p) - 1):
        for c, t, w, sn in crossings(p[k], p[k + 1]):
            if sn < 0.35 or np.hypot(*(c - city)) < 4200: continue
            m = run[k] + t * (run[k + 1] - run[k]); L = np.clip(2 * w / sn + 22, 42, 96) / 2
            if here and m - L < here[-1][1] + 60: here[-1][1] = max(here[-1][1], m + L) # two crossings of one bend: one longer bridge
            else: here.append([m - L, m + L])
    found += [[n, round(float((a + b) / 2), 1), round(float((b - a) / 2), 1)] for a, b in here]
Q = [[0, 0, .18, 0], [900, -500, .18, 0], [-1150, 350, -.25, 1], [450, 1250, .42, 1], [1950, 450, .05, 1], [-350, -1450, .3, 1], [-2150, -900, -.5, 2], [-1550, 1900, .1, 2], [1500, 2300, .6, 2], [2950, -900, .25, 3], [1500, -2100, -.15, 2], [3100, 1500, .35, 2]]; BLOCK = [(132, 96), (124, 88), (112, 70), (190, 140)] # planDistricts() in js/world/city.js
near = np.array([city + q[:2] for q in Q]); streets = []
for q, D in zip(Q, near):
    co, si = np.cos(q[2]), np.sin(q[2]); T = q[3]; B = BLOCK[T]; k = 0.62 if T == 2 else 1; A = 12 if T == 2 else 0
    for h in (0, 1):
        for i in range(-20, 21):
            if i % (5 if h else 4): continue # the wide streets only
            v = np.arange(-2600, 2601, 20.0); l = i * B[h] - A * np.sin(v / (133 if h else 151)); rx, ry = (v, l) if h else (l, v); P = np.stack([D[0] + co * rx - si * ry, D[1] + si * rx + co * ry], -1)
            for a, b in zip(P[:-1], P[1:]):
                for c, t, w, sn in crossings(a, b):
                    d = np.sort(np.hypot(*(near - c).T))
                    if sn < 0.5 or np.hypot(*(c - D)) > d[0] + 1 or d[1] - d[0] < 70 or np.hypot(*(c - city)) > 4000 or any(np.hypot(*(c - f)) < 80 for f in streets): continue
                    u = (b - a) / np.hypot(*(b - a)); streets.append(c); found.append([round(float(c[0]), 1), round(float(c[1]), 1), round(float(u[0]), 4), round(float(u[1]), 4), round(float(w / sn + 9), 1), round(11 * k, 2), 2 if T == 2 else 3.4])
W['bridges'] = found; open(path, 'w').write(json.dumps(W, separators=(',', ':') if ': ' not in text[:200] else None, ensure_ascii=False)); print('bridges', len(found), 'of them in the city', len(streets)); [print(f) for f in found]
