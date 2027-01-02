# Packs real photo scans of ground, seen from above (Poly Haven, CC0), into the detail layers of the terrain.
# usage: python3 -I scans.py <folder with <name>_diff_2k.jpg and <name>_disp_2k.jpg> <out folder> [size]
# scan<i>.webp: r brightness against the average of its kind, sqrt(ratio / 4); g bare stone or soil against plants; b hue, green to straw
# scanh.webp: heights, 4 x 2 cells
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
# name, how much of the broad variation is taken out, contrast, plants in it
L = [('rocky_terrain_02', .8, 1.0, 1), ('aerial_grass_rock', .7, 1.1, 1), ('aerial_rocks_04', .7, .95, 1), ('aerial_ground_rock', .7, 1.0, 2), ('aerial_beach_02', .8, 1.2, 0), ('coast_sand_rocks_02', .7, 1.0, 1), ('aerial_asphalt_01', .9, .9, 0), ('aerial_mud_1', .9, .9, 0)]
def blur(a, s):
    n = a.shape[0]; fy, fx = np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None]; G = np.exp(-2 * (np.pi * s) ** 2 * (fy ** 2 + fx ** 2)); return np.fft.irfft2(np.fft.rfft2(a) * G, s=(n, n))
half = lambda a, n: a.reshape(n, a.shape[0] // n, n, a.shape[1] // n, -1).mean((1, 3))
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
H = np.zeros((1024, 2048), np.uint8); rep = []
for i, (name, flat, con, veg) in enumerate(L):
    a = np.asarray(Image.open(f'{src}/{name}_diff_2k.jpg').convert('RGB')).astype(np.float32) / 255; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); a = half(a, N) + 1e-4; R, G, B = a[..., 0], a[..., 1], a[..., 2]; y = a @ np.array([.2126, .7152, .0722], np.float32)
    if veg == 1: m = np.clip(ss(.30, .62, B / G) + ss(1.45, 2.1, R / G) * .8, 0, 1)
    elif veg == 2: m = 1 - ss(.80, .98, G / np.maximum(R, B * 1.1)) * ss(.9, .55, y / y.mean())
    else: m = np.zeros_like(y)
    mv = (y * (1 - m)).sum() / max((1 - m).sum(), 1); mm = (y * m).sum() / max(m.sum(), 1) if m.sum() > 9 else mv; r = y / (mv * (1 - m) + mm * m); lo = blur(r, N / 9); r = r * (1 / np.maximum(lo, .2)) ** flat; r = np.maximum(1 + (r / r.mean() - 1) * con, .02); r /= r.mean()
    if i == 7: r /= r.mean(0, keepdims=True); r /= r.mean() # furrows only: nothing that runs across them, it would show as a grid
    h = np.log(R / G); w = (1 - m) if veg == 1 else np.ones_like(m); h0 = (h * w).sum() / w.sum(); hue = np.clip(.5 + (h - h0) * .8, 0, 1)
    o = np.stack([np.clip(np.sqrt(r / 4), 0, 1), m, hue], -1); Image.fromarray((o * 255 + .5).astype(np.uint8)).save(f'{out}/scan{i}.webp', quality=82, method=6)
    d = np.asarray(Image.open(f'{src}/{name}_disp_2k.jpg').convert('L')).astype(np.float32)[..., None]; d = half(d, 512)[..., 0]; d = d - blur(d, 64) * .8; d = d - d.mean(0, keepdims=True) if i == 7 else d; lo, hi = np.percentile(d, [.5, 99.5]); d = np.clip((d - lo) / (hi - lo), 0, 1)
    H[(i // 4) * 512:(i // 4) * 512 + 512, (i % 4) * 512:(i % 4) * 512 + 512] = (d * 255 + .5).astype(np.uint8); print(f'{name}: brightness spread {r.std():.2f}, bare {m.mean():.2f}, hue spread {hue.std():.2f}, height mean {d.mean():.2f}')
Image.fromarray(H).save(f'{out}/scanh.webp', quality=72, method=6)
