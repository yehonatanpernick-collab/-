#!/usr/bin/env python3
"""Turn an equirectangular .hdr sky into a small picture for the game.

  python3 tools/sky.py <in.hdr> <assets/sky_name.webp> [brightness of the middle of the sky, default .27]

The picture covers the upper half only, elevation v*v*90 degrees (more pixels near the horizon), the sun always in the
middle column. Colours are stored as (c/(c+K))^(1/2), so clouds beside the sun keep their detail. Prints the numbers
the game needs: elevation of the sun, haze colours around the horizon and the colour overhead.
"""
import os, sys, json
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2, numpy as np
from PIL import Image

K = 1.6
def main(src, out, mid=.27, W=4096, H=896):
    h = cv2.imread(src, cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32); n, w, _ = h.shape
    L = h @ np.array([.2126, .7152, .0722], np.float32); B = cv2.GaussianBlur(L[:n // 2], (0, 0), n / 512)
    y, x = np.unravel_index(np.argmax(B), B.shape); el = 90 - (y + .5) / n * 180
    h = np.roll(h, w // 2 - x, 1); L = np.roll(L, w // 2 - x, 1)
    rows = np.cos(np.linspace(np.pi / 2, 0, n // 2))[:, None]  # solid angle
    order = np.argsort(L[:n // 2].ravel()); cw = np.cumsum(np.broadcast_to(rows, (n // 2, w)).ravel()[order]); med = L[:n // 2].ravel()[order][np.searchsorted(cw, cw[-1] / 2)]
    h *= mid / med
    v = (np.arange(H) + .5) / H; e = v[::-1] ** 2 * 90; my = (90 - e) / 180 * n - .5; mx = (np.arange(W) + .5) / W * w - .5
    img = cv2.remap(np.concatenate([h, h[:, :4]], 1), np.tile(mx[None].astype(np.float32), (H, 1)), np.tile(my[:, None].astype(np.float32), (1, W)), cv2.INTER_AREA if w > W else cv2.INTER_LINEAR)
    enc = np.sqrt(np.clip(img, 0, None) / (np.clip(img, 0, None) + K)); r = np.random.default_rng(1); enc = np.clip(enc * 255 + r.random(enc.shape) * .9 - .45, 0, 255)
    im = Image.fromarray(np.round(enc).astype(np.uint8)); im.save(out, quality=88, method=6) if out.endswith('webp') else im.save(out, quality=90, subsampling=0, optimize=True, progressive=True)
    # haze: horizon ring c(m) = A + G*(.70*m^6+.30*m^2), m = cosine to the sun
    ring = img[(e > 2.5) & (e < 9)].mean(0); a = (np.arange(W) + .5) / W * 2 * np.pi - np.pi; m = np.clip(np.cos(a) * np.cos(np.radians(el)) * np.cos(np.radians(5)) + np.sin(np.radians(el)) * np.sin(np.radians(5)), 0, 1); f = .70 * m ** 6 + .30 * m ** 2
    ring = np.minimum(ring, 1.6); M = np.stack([np.ones_like(f), f], 1); s = np.linalg.lstsq(M, ring, rcond=None)[0]
    zen = img[(e > 35)].reshape(-1, 3); zen = np.minimum(zen, 1).mean(0)
    print(json.dumps({'el': round(float(el), 1), 'hor': s[0].round(3).tolist(), 'glow': s[1].round(3).tolist(), 'zen': zen.round(3).tolist(), 'kb': os.path.getsize(out) // 1024}))
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], *map(float, sys.argv[3:4]))
