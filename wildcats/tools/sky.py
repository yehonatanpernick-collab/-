#!/usr/bin/env python3
"""Turn an equirectangular .hdr sky into a small picture for the game.

  python3 tools/sky.py <in.hdr> <assets/sky_name.jpg> [brightness of the middle of the sky, default .27] [name in HIDE] [clouds.hdr]

HIDE lists what stood on the horizon in some photographs (azimuth from the sun, height in degrees): clouds from another sky are painted over it.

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
    'rose': dict(sun=(.62622, 4.2), mid=.62622, gain=.55, lines=[[(0, 6), (60, 5.5), (250, 7), (430, 9), (505, 10), (560, 9), (620, 8), (650, 8.5), (700, 6), (800, 6), (830, 6.8), (870, 6.3), (900, 5), (1000, 6.5), (1080, 8), (1130, 7), (1190, 9), (1285, 11), (1320, 9), (1410, 11.5), (1480, 10), (1600, 8.5), (1706, 6)]]),
    'pearl': dict(sun=None, mid=.5, low=2.9, gain=.45, lines=[]),
    'shore': dict(sun=(.59985, 2), mid=.59985, gain=1.15, lines=[[(0, 11), (100, 9.5), (300, 9.5), (400, 9), (404, 11.5), (458, 11.5), (464, 7.5), (535, 7.5), (565, 4), (640, 1)], [(1370, 1), (1450, 3.2), (1530, 5.8), (1600, 7.2), (1706, 11)]]),
}
def repaint(h, o, clouds):
    """sky over everything below the outlines: the colours above run on smoothly, and the clouds of another photograph (one with a free horizon) give it life"""
    n, w, _ = h.shape; a = ((np.arange(w) + .5) / w - o['mid'] + .5) % 1 * 1706; d = n / 180; e = 90 - (np.arange(n) + .5) / n * 180
    wrap = lambda c, p: np.concatenate([c[:, -p:], c, c[:, :p]], 1)
    def blur(c, sx, sy): p = int(3 * sx * d); return cv2.GaussianBlur(wrap(c, p), (0, 0), sigmaX=sx * d, sigmaY=sy * d)[:, p:-p]
    top = np.full(w, o.get('low', .6))
    for line in o['lines']: top = np.maximum(top, np.interp(a, [p[0] for p in line], [p[1] for p in line], left=-99, right=-99))
    k = int(5 * d); top = cv2.dilate(wrap(top[None].astype(np.float32), 2 * k), np.ones((1, 2 * k + 1), np.uint8))[:, 2 * k:-2 * k]; top = blur(top, 2.6, .01)[0] + .5
    lo, hi = int((90 - 60) * d), int(94 * d); E = e[lo:hi, None]; L = h[lo:hi] @ np.array([.2126, .7152, .0722], np.float32); part = np.log(np.clip(h[lo:hi] * np.minimum(1, 30 / np.maximum(L, 1e-4))[..., None], 2e-3, None))
    S = 8; small = (w // S, (hi - lo) // S); dn = lambda c: cv2.resize(c, small, interpolation=cv2.INTER_AREA); up = lambda c: cv2.resize(c, (w, hi - lo), interpolation=cv2.INTER_CUBIC)
    def soft(c, sx, sy): p = min(int(3 * sx * d / S), small[0]); return cv2.GaussianBlur(wrap(c, p), (0, 0), sigmaX=sx * d / S, sigmaY=sy * d / S)[:, p:-p]
    ok = (E >= top[None]).astype(np.float32); pk = dn(part * ok[..., None]); ok = dn(ok); f = np.zeros_like(pk); left = np.ones_like(ok)[..., None]
    for sx, sy in ((3.5, 1), (7, 2.2), (12, 4.5), (20, 9), (34, 20)):  # nearest colours first, wider and wider where there are none
        g = soft(ok, sx, sy)[..., None]; c = soft(pk, sx, sy) / np.maximum(g, 1e-6); u = np.clip((g - .06) / .34, 0, 1); u = u * u * (3 - 2 * u) * left; f += c * u; left = left - u
    f += c * left; f = up(soft(f, 2.5, .6))
    q = cv2.resize(clouds, (w, n), interpolation=cv2.INTER_AREA if clouds.shape[1] > w else cv2.INTER_CUBIC)[lo:hi]; q = np.log(np.clip(q, 2e-3, 60)); q -= up(soft(dn(q), 15, 5)); q = np.tanh(q * 1.1) / 1.1 * o.get('gain', .8)
    z = np.clip(top * .45, .5, 5.5)[None]; m = np.clip((top[None] + z - E) / z, 0, 1)[..., None]; m = m * m * (3 - 2 * m); out = h.copy(); out[lo:hi] = np.where(m > 0, np.exp(part * (1 - m) + (f + q) * m), h[lo:hi]); return out
def load(src, x=None):
    h = cv2.imread(src, cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
    if x is None: return h
    n, w, _ = h.shape; B = cv2.GaussianBlur(h[:n // 2] @ np.array([.2126, .7152, .0722], np.float32), (0, 0), n / 256); return np.roll(h, int(x * w) - np.unravel_index(np.argmax(B), B.shape)[1], 1)  # its sun stands where ours does
def main(src, out, mid=.27, hide=None, clouds=None, W=6144, H=1024):
    h = load(src); n, w, _ = h.shape
    L = h @ np.array([.2126, .7152, .0722], np.float32); lo = int(n * .42) if hide else 0; B = cv2.GaussianBlur(L[lo:n // 2], (0, 0), n / 512)
    y, x = np.unravel_index(np.argmax(B), B.shape); el = 90 - (y + lo + .5) / n * 180
    if hide in HIDE:
        o = HIDE[hide]; h = repaint(h, o, load(clouds, o['sun'][0] if o['sun'] else x / w))
        if o['sun']: x = int(o['sun'][0] * w); el = o['sun'][1]
        L = (h @ np.array([.2126, .7152, .0722], np.float32))[..., None]; k = np.clip((L - 1.5) / 20, 0, 1) * .5; h = h * (1 - k) + L * k  # the core of a sun is nearly white
    h = np.roll(h, w // 2 - x, 1)
    L = h @ np.array([.2126, .7152, .0722], np.float32)
    rows = np.cos(np.linspace(np.pi / 2, 0, n // 2))[:, None]  # solid angle
    order = np.argsort(L[:n // 2].ravel()); cw = np.cumsum(np.broadcast_to(rows, (n // 2, w)).ravel()[order]); med = L[:n // 2].ravel()[order][np.searchsorted(cw, cw[-1] / 2)]
    h *= mid / med
    v = (np.arange(H) + .5) / H; e = v[::-1] ** 2 * 90; my = (90 - e) / 180 * n - .5; mx = (np.arange(W) + .5) / W * w - .5
    img = cv2.remap(np.concatenate([h, h[:, :4]], 1), np.tile(mx[None].astype(np.float32), (H, 1)), np.tile(my[:, None].astype(np.float32), (1, W)), cv2.INTER_AREA if w > W else cv2.INTER_LINEAR)
    k = np.clip((1.9 - e) / 1.3, 0, 1); k = (k * k * (3 - 2 * k))[:, None, None]; at = int(np.argmax(e < 2)); part = np.log(np.maximum(img[at:], 2e-3)); p = W // 8; soft = cv2.GaussianBlur(np.concatenate([part[:, -p:], part, part[:, :p]], 1), (0, 0), sigmaX=W / 360 * 7, sigmaY=.01)[:, p:-p]
    if hide: img[at:] = np.exp(part * (1 - k[at:]) + soft * k[at:])  # the last two degrees are stretched over many lines: no upright streaks in them
    enc = np.sqrt(np.clip(img, 0, None) / (np.clip(img, 0, None) + K)); r = np.random.default_rng(1); enc = np.clip(enc * 255 + r.random(enc.shape) * .9 - .45, 0, 255)
    im = Image.fromarray(np.round(enc).astype(np.uint8)); im.save(out, quality=88, method=6) if out.endswith('webp') else im.save(out, quality=90, subsampling=0, optimize=True, progressive=True)
    # haze: horizon ring c(m) = A + G*(.70*m^6+.30*m^2), m = cosine to the sun
    ring = img[(e > 2.5) & (e < 9)].mean(0); a = (np.arange(W) + .5) / W * 2 * np.pi - np.pi; m = np.clip(np.cos(a) * np.cos(np.radians(el)) * np.cos(np.radians(5)) + np.sin(np.radians(el)) * np.sin(np.radians(5)), 0, 1); f = .70 * m ** 6 + .30 * m ** 2
    ring = np.minimum(ring, 1.6); M = np.stack([np.ones_like(f), f], 1); s = np.linalg.lstsq(M, ring, rcond=None)[0]
    zen = img[(e > 35)].reshape(-1, 3); zen = np.minimum(zen, 1).mean(0)
    print(json.dumps({'el': round(float(el), 1), 'hor': s[0].round(3).tolist(), 'glow': s[1].round(3).tolist(), 'zen': zen.round(3).tolist(), 'kb': os.path.getsize(out) // 1024}))
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], *map(float, sys.argv[3:4]), *sys.argv[4:6])
