#!/usr/bin/env python3
"""Clean the horizon of finished sky pictures (assets/sky_*.jpg, see sky.py).

  python3 tools/skyfix.py <in.jpg> <out.jpg> [r,g,b] [from,to,height ...]

The last two degrees of a photograph are stretched over many lines: whatever stood there becomes an upright streak. They are
made smooth sideways. r,g,b shifts the colour of the whole sky. from,to,height (azimuth from the sun, degrees) takes something
off the horizon, the sky on both sides closes the gap.
"""
import sys
import cv2, numpy as np
from PIL import Image

K = 1.6
def main(src, out, *a):
    c = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255; H, W, _ = c.shape; c = c * c; c = np.log(np.maximum(K * c / (1 - np.minimum(c, .985)), 1.5e-3)); e = ((np.arange(H)[::-1] + .5) / H) ** 2 * 90; d = W / 360
    if a: c = c + np.log(np.array([float(x) for x in a[0].split(',')], np.float32))
    for g in a[1:]:
        l, r, top = map(float, g.split(',')); x0, x1 = int((l + 180) * d), int((r + 180) * d); m = 5 * d; f = c.copy()
        L, R = c[:, x0 - int(4 * d):x0].mean(1), c[:, x1:x1 + int(4 * d)].mean(1); t = np.linspace(0, 1, x1 - x0)[None, :, None]; f[:, x0:x1] = L[:, None] * (1 - t) + R[:, None] * t
        x = np.arange(W); k = np.clip(np.minimum(x - x0, x1 - x) / m, 0, 1)[None] * np.clip((top + 1.5 - e) / 1.5, 0, 1)[:, None]; k = (k * k * (3 - 2 * k))[..., None]; c = c * (1 - k) + f * k
    low = e < 4; p = W // 8; part = np.concatenate([c[low][:, -p:], c[low], c[low][:, :p]], 1); soft = cv2.GaussianBlur(part, (0, 0), sigmaX=7 * d, sigmaY=.01)[:, p:-p]
    k = np.clip((2.4 - e[low]) / 1.5, 0, 1); k = (k * k * (3 - 2 * k))[:, None, None]; c[low] = c[low] * (1 - k) + soft * k
    c = np.exp(c); c = np.sqrt(c / (c + K)) * 255 + (np.random.default_rng(1).random(c.shape) - .5) * .7
    Image.fromarray(np.clip(np.round(c), 0, 255).astype(np.uint8)).save(out, quality=91, subsampling=0, optimize=True, progressive=True)
if __name__ == '__main__': main(*sys.argv[1:])
