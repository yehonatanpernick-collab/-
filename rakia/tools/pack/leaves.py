# Leaf and needle detail for trees seen from close by. usage: python3 leaves.py <out.webp>
# out: 2048 x 1024 grey, two kinds side by side (broad leaves, needles), each in four cells of 512: normal x, normal y / brightness, depth
import sys, numpy as np
from PIL import Image
n = 512; S = 2; N = n * S; rng = np.random.default_rng(5)
def layer(kind):
    nx = np.zeros((N, N), np.float32); ny = nx.copy(); lum = np.full((N, N), .10, np.float32); z = nx.copy(); cnt = 5200 if kind == 0 else 2600
    for i in range(cnt):
        d = (i / cnt) ** .9; cx, cy = rng.random(2) * N; th = rng.random() * 6.2832; L = (rng.uniform(20, 38) if kind == 0 else rng.uniform(46, 84)) * S / 2 * (1 if kind else 1.15); W = L * (rng.uniform(.38, .55) if kind == 0 else .30); R = int(L * 1.15) + 2
        g = np.arange(-R, R + 1); X, Y = np.meshgrid(g, g); c, s = np.cos(th), np.sin(th); u = (X * c + Y * s) / L; v = (-X * s + Y * c) / W; ix = np.ix_((int(cy) + g) % N, (int(cx) + g) % N); tx, ty = rng.normal(0, .34, 2); b = (.20 + .80 * d) * rng.uniform(.80, 1.2)
        if kind == 0:
            prof = np.clip(1 - np.abs(u) ** 2.2, 0, 1) ** .8 * (1 - .25 * u); m = (np.abs(v) < prof) & (np.abs(u) < 1); q = v / np.maximum(prof, .05); vein = .88 + .12 * np.clip(np.abs(v) * 9, 0, 1); side = .93 + .07 * np.sign(v); rib = 1 - .10 * (np.abs(((u * 5 + np.abs(v) * 1.6) % 1) - .5) < .10); a = tx - s * q * .38; e = ty + c * q * .38; lb = b * vein * side * rib * (1 - .15 * np.abs(q) ** 3)
        else: # a twig with needles on both sides
            k = (u * 15 - np.abs(v) * 1.5); saw = np.abs((k % 1) - .5) * 2; m = (np.abs(u) < 1) & (np.abs(v) < np.clip(1 - u * u * .8, 0, 1) * (.75 + .25 * np.sin(u * 40 + i))) & ((saw > .36) | (np.abs(v) < .10)); a = tx - s * v * .55; e = ty + c * v * .55; lb = b * (.72 + .40 * saw) * (1 - .2 * (np.abs(v) < .07))
        sh = (np.roll(np.roll(m, 3 * S, 0), 2 * S, 1)) & ~m; t = lum[ix]; t[sh] *= .80; t[m] = lb[m]; lum[ix] = t
        for A, B in ((nx, a), (ny, e)): t = A[ix]; t[m] = B[m]; A[ix] = t
        t = z[ix]; t[m] = d; z[ix] = t
    dn = lambda a: a.reshape(n, S, n, S).mean((1, 3)); nx, ny, lum, z = map(dn, (nx, ny, lum, z)); lum = lum / lum.mean(); r = np.argsort(np.argsort(z.ravel())).reshape(n, n) / (n * n - 1)
    return np.block([[np.clip(.5 + nx * .5, 0, 1), np.clip(.5 + ny * .5, 0, 1)], [np.clip(lum * .5, 0, 1), r]])
o = np.concatenate([layer(0), layer(1)], 1); Image.fromarray((o * 255 + .5).astype(np.uint8)).save(sys.argv[1], quality=74, method=6)
