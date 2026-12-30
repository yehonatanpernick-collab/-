"""Cuts gullies and ridges into the mountains of the cold lands, the way water and ice do: tools/erode.py <folder with the old h_*.png> <assets folder> [names]

Every slope gets furrows that run straight down it and branch: stripes of ever smaller width, each turned by the slope the wider ones left.
Heights: 16 bits in red and green, blue: how much water gathers there (kept as it was).
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, minimum_filter
N, CELL = 1024, 4.
# lowest and highest point, from where to where the raw peaks are softened, how much, how much of the height above stays
LAND = {'snow': (-61.7219, 1272.4508, 60, 200, .80, .80), 'tiger': (-8.686, 571.74, 25, 110, .80, .90), 'lynx': (-.4718, 680.79, 25, 110, .80, .90), 'puma': (-7.398, 1105.3, 35, 150, .80, .80)}
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def h2(i, j, s): x = np.sin(i * 127.1 + j * 311.7 + s) * 43758.5453; y = np.sin(i * 269.5 + j * 183.3 + s) * 43758.5453; return x - np.floor(x) - .5, y - np.floor(y) - .5
def furrows(x, z, dx, dz, s):
    i, j = np.floor(x), np.floor(z); f, g = x - i, z - j; H = np.zeros_like(x); A, B, W = H.copy(), H.copy(), H.copy()
    for b in (-2, -1, 0, 1, 2):
        for a in (-2, -1, 0, 1, 2):
            u, v = h2(i - a, j - b, s); px, pz = f + a - u, g + b - v; w = np.exp(-(px * px + pz * pz) * 2.); m = (px * dx + pz * dz) * 2 * np.pi; c, q = np.cos(m), -np.sin(m); H += c * w; A += q * dx * w; B += q * dz * w; W += w
    return H / W, A / W, B / W
def main(src, out, *names):
    for n in names or LAND:
        lo, hi, a, b, k, tall = LAND[n]; px = np.asarray(Image.open(f'{src}/h_{n}.png').convert('RGB')).astype(np.int64); raw = lo + (px[..., 0] * 256 + px[..., 1]) * (hi - lo) / 65535.
        A = gaussian_filter(raw, 4.2, mode='nearest'); m = sm(a, b, A); h = raw + (A - raw) * m * k; h = h - np.maximum(0, h - b) * (1 - tall) * m
        Y, X = np.mgrid[0:N, 0:N] * CELL; g = gaussian_filter(h, 2.5, mode='nearest'); gz, gx = np.gradient(g, CELL); S = np.hypot(gx, gz); on = sm(.30, .75, S) * sm(a * .25, a * 1.1, h - lo)
        add = np.zeros_like(h); ax, az = gx.copy(), gz.copy(); wx = gaussian_filter(np.random.default_rng(5).normal(size=(N, N)), 9); wx /= wx.std()
        for o, (L, amp) in enumerate(((170, 13.), (82, 8.), (41, 4.4), (20.5, 2.3), (11, 1.05))):
            q = np.hypot(ax, az) + 1e-4; k_ = np.minimum(q / .55, 1.) / q; H, dA, dB = furrows((X + wx * L * .10) / L, (Y + wx.T * L * .10) / L, -az * k_ * 1.05, ax * k_ * 1.05, 11. * o + 3); 
            am = amp * on * np.clip(S / .8, .5, 1.5); add += (H - .15) * am; ax += dA * am / L * 6.28 * .55; az += dB * am / L * 6.28 * .55
        h = h + add
        for _ in range(3): # nothing stands steeper than rock can
            for t in (0, 1):
                d = np.diff(h, axis=t); e = np.sign(d) * np.maximum(np.abs(d) - 2.3 * CELL, 0) * .25; z = [(0, 0), (0, 0)]; z[t] = (0, 1); y = [(0, 0), (0, 0)]; y[t] = (1, 0); h += np.pad(e, z) - np.pad(e, y)
        v = np.clip((h - lo) / (hi - lo) * 65535 + .5, 0, 65535).astype(np.int64); Image.fromarray(np.dstack([v >> 8, v & 255, px[..., 2]]).astype(np.uint8)).save(f'{out}/h_{n}.png', optimize=True); print(n, h.min(), h.max(), raw.min(), raw.max())
main(*sys.argv[1:])
