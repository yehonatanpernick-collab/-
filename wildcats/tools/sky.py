#!/usr/bin/env python3
"""Turn an equirectangular .hdr sky into a small picture for the game.

  python3 tools/sky.py <in.hdr> <assets/sky_name.jpg> [brightness of the middle of the sky, default .27] [name in HIDE]

HIDE lists what stood on the horizon in some photographs (azimuth from the sun, height in degrees): the sky above is mirrored over it.

The picture covers the upper half only, elevation v*v*90 degrees (more pixels near the horizon), the sun always in the
middle column. Colours are stored as (c/(c+K))^(1/2), so clouds beside the sun keep their detail. Prints the numbers
the game needs: elevation of the sun, haze colours around the horizon and the colour overhead.
"""
import os, sys, json
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2, numpy as np
from PIL import Image

K = 1.6
# sun: where it stands in the photograph (part of the width, height in degrees). lines: what stood on the horizon, as
# (part of the width * 1706, height in degrees), measured with the point `mid` of the photograph in the middle
HIDE = {
    'fire': dict(sun=(.703, 3.2), mid=.71826, lines=[[(0, 19), (45, 19), (60, 14.5), (118, 15.5), (200, 11.5), (245, 10.5), (262, 13.5), (297, 13.5), (330, 9), (400, 6.5), (440, 4), (480, 1)], [(2, 34), (40, 34)], [(1080, 1), (1140, 7.5), (1165, 7.5), (1212, 8), (1219, 14), (1243, 14), (1250, 12.5), (1384, 12.5), (1385, 18.5), (1521, 18.5), (1526, 14), (1556, 16), (1657, 16), (1658, 19.5), (1706, 19.5)]]),
    'rose': dict(sun=(.62622, 4.2), mid=.62622, lines=[[(0, 6), (60, 5.5), (250, 7), (430, 9), (505, 10), (560, 9), (620, 8), (650, 8.5), (700, 6), (800, 6), (830, 6.8), (870, 6.3), (900, 5), (1000, 6.5), (1080, 8), (1130, 7), (1190, 9), (1285, 11), (1320, 9), (1410, 11.5), (1480, 10), (1600, 8.5), (1706, 6)]]),
    'pearl': dict(sun=None, mid=.5, low=2.6, lines=[]),
    'shore': dict(sun=(.59985, 2), mid=.59985, lines=[[(0, 11), (100, 9.5), (300, 9.5), (400, 9), (404, 11.5), (458, 11.5), (464, 7.5), (535, 7.5), (565, 4), (640, 1)], [(1370, 1), (1450, 3.2), (1530, 5.8), (1600, 7.2), (1706, 11)]]),
}
def repaint(h, o):
    """sky over everything below the outlines: the clouds above them mirrored downwards and a little sideways, softer and softer towards the ground"""
    n, w, _ = h.shape; a = ((np.arange(w) + .5) / w - o['mid'] + .5) % 1 * 1706; d = n / 180; ix = np.arange(w)
    ring = lambda c, s: cv2.GaussianBlur(np.concatenate([c, c, c]).astype(np.float32)[None], (0, 0), s * d)[0, w:2 * w]
    top = np.full(w, o.get('low', .6))
    for line in o['lines']: top = np.maximum(top, np.interp(a, [p[0] for p in line], [p[1] for p in line], left=-99, right=-99))
    k = int(7 * d); T3 = np.concatenate([top, top, top]).astype(np.float32); top = cv2.dilate(T3[None], np.ones((1, 2 * k + 1), np.uint8))[0, w:2 * w]; top = ring(top, 3.4) + .4  # no steps: the outline becomes a gentle line above everything
    e = 90 - (np.arange(n) + .5) / n * 180; q = np.clip(top[None] - e[:, None], 0, None)  # degrees below the line
    my = (90 - (np.maximum(e[:, None], top[None]) + q * .82)) / 180 * n - .5; mx = (ix[None] + q * o.get('slant', .9) * d) % w; f = cv2.remap(np.concatenate([h, h[:, :8]], 1), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR)
    f = np.where(q[..., None] > 0, f, h); lo, hi = int((90 - 45) * d), int(92 * d); part = np.minimum(f[lo:hi], 2.5); pad = int(60 * d); wide = np.concatenate([part[:, -pad:], part, part[:, :pad]], 1)
    for sx, sy, t0, t1 in ((1.2, .5, .02, .35), (5, 1.4, .25, .75), (13, 2.2, .6, 1.05)):  # ever softer
        g = cv2.GaussianBlur(wide, (0, 0), sigmaX=sx * d, sigmaY=sy * d)[:, pad:-pad]; t = np.clip((q / np.maximum(top[None], 2.5) - t0) / (t1 - t0), 0, 1)[lo:hi, :, None]; t = t * t * (3 - 2 * t); f[lo:hi] = f[lo:hi] * (1 - t) + g * t
    return f
def main(src, out, mid=.27, hide=None, W=6144, H=1024):
    h = cv2.imread(src, cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32); n, w, _ = h.shape
    L = h @ np.array([.2126, .7152, .0722], np.float32); lo = int(n * .42) if hide else 0; B = cv2.GaussianBlur(L[lo:n // 2], (0, 0), n / 512)
    y, x = np.unravel_index(np.argmax(B), B.shape); el = 90 - (y + lo + .5) / n * 180
    if hide in HIDE:
        o = HIDE[hide]; h = repaint(h, o)
        if o['sun']: x = int(o['sun'][0] * w); el = o['sun'][1]
        L = (h @ np.array([.2126, .7152, .0722], np.float32))[..., None]; k = np.clip((L - 1.5) / 20, 0, 1) * .5; h = h * (1 - k) + L * k  # the core of a sun is nearly white
    h = np.roll(h, w // 2 - x, 1)
    L = h @ np.array([.2126, .7152, .0722], np.float32)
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
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], *map(float, sys.argv[3:4]), *sys.argv[4:5])
