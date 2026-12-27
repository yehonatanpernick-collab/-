#!/usr/bin/env python3
"""Bakes real Grand Canyon elevation (AWS terrain tiles, terrarium encoding) into game assets:
terrain.png (R,G = 16-bit height, B = river mask), light.png (R = sun shadow, G = ambient occlusion),
far.png (coarse surroundings) and world.json (metadata + river centreline).
Usage: python3 bake_terrain.py   (needs numpy, scipy, Pillow)"""
import io, json, math, os, urllib.request, heapq
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png'

def tiles(z, x0, y0, n):
    a = np.zeros((n * 256, n * 256), np.float32)
    for j in range(n):
        for i in range(n):
            d = urllib.request.urlopen(URL.format(z, x0 + i, y0 + j), timeout=60).read()
            t = np.asarray(Image.open(io.BytesIO(d)).convert('RGB'), np.float32)
            a[j*256:(j+1)*256, i*256:(i+1)*256] = t[..., 0]*256 + t[..., 1] + t[..., 2]/256 - 32768
    return a

Z, X0, Y0, N = 13, 1542, 3210, 6
h = tiles(Z, X0, Y0, N)
size = h.shape[0]
lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (Y0 + N/2) / 2**Z))))
world = 40075016.686 * math.cos(math.radians(lat)) / 2**Z * N
cell = world / size
h = ndimage.gaussian_filter(h, 0.6)
print('size', size, 'world', world, 'h', h.min(), h.max())

# ---- river: cheapest (lowest) path between the two lowest points on the border ----
q = 4
s = ndimage.minimum_filter(h, q)[q//2::q, q//2::q]
m = s.shape[0]
border = [(0, i) for i in range(m)] + [(m-1, i) for i in range(m)] + [(i, 0) for i in range(m)] + [(i, m-1) for i in range(m)]
border.sort(key=lambda p: s[p])
a = border[0]
b = next(p for p in border if math.dist(p, a) > m * 0.7)
cost = np.exp(np.minimum(s - s.min(), 600) / 18.0)
dist = np.full(s.shape, np.inf); prev = {}; dist[a] = 0; pq = [(0, a)]
while pq:
    d, p = heapq.heappop(pq)
    if p == b: break
    if d > dist[p]: continue
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            r, c = p[0]+dy, p[1]+dx
            if (dx or dy) and 0 <= r < m and 0 <= c < m:
                nd = d + cost[r, c] * math.hypot(dx, dy)
                if nd < dist[r, c]:
                    dist[r, c] = nd; prev[(r, c)] = p; heapq.heappush(pq, (nd, (r, c)))
path = [b]
while path[-1] != a: path.append(prev[path[-1]])
path = np.array(path, np.float64) * q + q//2            # (row, col), b -> a
if path[0, 1] < path[-1, 1]: path = path[::-1]          # start in the east
path = ndimage.uniform_filter1d(path, 7, axis=0, mode='nearest')

level = ndimage.map_coordinates(ndimage.minimum_filter(h, 9), path.T, order=1)
level = ndimage.gaussian_filter1d(level, 20, mode='nearest')
line = np.ones((size, size), bool)
lv = np.zeros((size, size), np.float32)
for k in range(len(path) - 1):
    for t in np.linspace(0, 1, 9):
        r, c = (path[k]*(1-t) + path[k+1]*t).round().astype(int).clip(0, size-1)
        line[r, c] = False
        lv[r, c] = level[k]*(1-t) + level[k+1]*t
dpx, (ir, ic) = ndimage.distance_transform_edt(line, return_indices=True)
dm = dpx * cell
lvl = lv[ir, ic]
river = np.clip((62 - dm) / 22, 0, 1)
# carve the channel so water is flat and banks rise gently from it
bank = lvl - 1.5 + np.maximum(dm - 48, 0) * 0.9
h = np.where(dm < 48, lvl - 1.5, np.where(dm < 90, np.minimum(h, np.maximum(bank, lvl - 1.5)), h)).astype(np.float32)

# ---- sun shadow (soft) and ambient occlusion from the height field ----
AZ, EL = math.radians(250), math.radians(24)           # low western sun
sx, sz = math.sin(AZ), -math.cos(AZ)                   # east, south
rows, cols = np.mgrid[0:size, 0:size].astype(np.float32)
def shifted(dx, dz):
    return ndimage.map_coordinates(h, [rows + dz/cell, cols + dx/cell], order=1, mode='nearest')
maxtan = np.full(h.shape, -10, np.float32)
d = cell
while d < 7000:
    maxtan = np.maximum(maxtan, (shifted(sx*d, sz*d) - h - 2) / d)
    d += max(cell, d * 0.035)
shadow = np.clip((math.tan(EL) - maxtan) / 0.035 + 0.5, 0, 1)
occ = np.zeros(h.shape, np.float32); ND = 16
for i in range(ND):
    ang = 2*math.pi*i/ND
    mt = np.zeros(h.shape, np.float32)
    for dd in (20, 45, 85, 150, 260, 450, 750, 1200, 2000):
        mt = np.maximum(mt, (shifted(math.sin(ang)*dd, math.cos(ang)*dd) - h) / dd)
    occ += np.sin(np.arctan(mt))
ao = np.clip(1 - occ / ND, 0, 1)

def pack(height, extra):
    v = np.clip(height * 16, 0, 65535).astype(np.uint32)
    return Image.fromarray(np.dstack([v >> 8, v & 255, extra]).astype(np.uint8), 'RGB')

os.makedirs(OUT, exist_ok=True)
pack(h, (river*255).astype(np.uint8)).save(f'{OUT}/terrain.png', optimize=True)
Image.fromarray(np.dstack([shadow*255, ao*255, np.zeros_like(ao)]).astype(np.uint8), 'RGB').save(f'{OUT}/light.png', optimize=True)

# ---- coarse surroundings so the horizon never ends ----
FZ, FN = 10, 5
cx, cy = (X0 + N/2) / 2**(Z-FZ), (Y0 + N/2) / 2**(Z-FZ)
fx0, fy0 = int(cx) - 2, int(cy) - 2
f = tiles(FZ, fx0, fy0, FN)
fsize = 640
f = ndimage.zoom(ndimage.gaussian_filter(f, 1.0), fsize / f.shape[0], order=1)
fworld = 40075016.686 * math.cos(math.radians(lat)) / 2**FZ * FN
pack(f, np.zeros(f.shape, np.uint8)).save(f'{OUT}/far.png', optimize=True)

half = world/2
pts = []
for k in range(0, len(path), 3):
    r, c = path[k]
    pts.append([round(float(c*cell - half)), round(float(level[k]), 1), round(float(r*cell - half))])
json.dump({
    'size': size, 'world': world, 'heightScale': 1/16,
    'sun': [sx*math.cos(EL), math.sin(EL), sz*math.cos(EL)],
    'far': {'world': fworld, 'x': ((fx0 + FN/2) - cx) * fworld / FN, 'z': ((fy0 + FN/2) - cy) * fworld / FN},
    'river': pts,
}, open(f'{OUT}/world.json', 'w'), separators=(',', ':'))
print('river points', len(pts), 'levels', level.min(), level.max())
