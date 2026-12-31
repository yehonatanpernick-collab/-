"""Shaded relief basemap from AWS Terrain Tiles. python3 relief.py OUT.webp  (prints the Leaflet bounds)"""
import sys
from hz import *
N, S_, W, E = 33.95, 28.9, 30.4, 38.6
x0, y0 = map(int, fx(N, W, 9)); x1, y1 = map(int, fx(S_, E, 9)); n = 512 * 256
need = [(9, x, y) for x in range(x0 // 256, (x1 - 1) // 256 + 1) for y in range(y0 // 256, (y1 - 1) // 256 + 1)]
list(ThreadPoolExecutor(10).map(fetch, need))
H = np.zeros((y1 - y0, x1 - x0))
for t in need:
    ax, ay = t[1] * 256, t[2] * 256
    a, b, c, d = max(ax, x0), min(ax + 256, x1), max(ay, y0), min(ay + 256, y1)
    H[c - y0:d - y0, a - x0:b - x0] = tile(t)[c - ay:d - ay, a - ax:b - ax]
lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
LO, LA = np.meshgrid((np.arange(H.shape[1]) + x0) / n * 360 - 180, [lat(y + y0) for y in range(H.shape[0])])
sea = (H <= 0) & ((LO < 35.12) | (LA < 29.56) | ((LA > 33) & (LO < 35.6)))
kin = (H < -207) & (LA > 32.68) & (LA < 32.92) & (LO > 35.5) & (LO < 35.66)
dead = (H < -405) & (LA < 31.8) & (LA > 30.95) & (LO > 35.3) & (LO < 35.62)
gy, gx = np.gradient(H); gx, gy = gx * 7 / 260, gy * 7 / 260
az, al = math.radians(290), math.radians(38)
sh = (-gx * math.sin(az) * math.cos(al) + gy * math.cos(az) * math.cos(al) + math.sin(al)) / np.sqrt(1 + gx**2 + gy**2)
sh = np.clip(sh / math.sin(al), .35, 1.6)
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
cols = np.array([rgb(q) for q in ('#6d5348', '#8a6d55', '#9a7a5c', '#ab8765', '#bd9a78', '#d8c3a8')])
land = np.stack([np.interp(H, [-430, 0, 250, 600, 1000, 2000], cols[:, k]) for k in range(3)], -1) * (.35 + .6 * sh[..., None])
d = np.clip(-H, 0, 1600)[..., None] / 1600
water = rgb('#1d5563') * (1 - d) + rgb('#0e323e') * d
water[kin | dead] = rgb('#23606e')
img = Image.fromarray(np.clip(np.where((sea | kin | dead)[..., None], water, land), 0, 255).astype('u1'))
img.save(sys.argv[1], quality=74, method=6)
print(img.size, [[lat(y1), x0 / n * 360 - 180], [lat(y0), x1 / n * 360 - 180]])
