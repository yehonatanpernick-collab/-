"""Draws the picture of the fir sprays, needle by needle: assets/fir.webp

python3 -I tools/bake/fir.py <assets folder>
Left half: four sprays (512 px each, stem at the left edge, tip to the right). Right half: the same sprays with snow lying on them.
"""
import sys
import cv2, numpy as np
S, K = 512, 4; Z = S * K; SH = 4; F = 1 << SH
rgb = lambda *c: np.array(c, float)

def line(img, al, p, q, c, w):
    a, b = tuple(int(v * F) for v in p), tuple(int(v * F) for v in q)
    cv2.line(img, a, b, tuple(float(v) for v in c), w, cv2.LINE_AA, SH); cv2.line(al, a, b, 1., w, cv2.LINE_AA, SH)

def spray(seed):
    r = np.random.default_rng(seed); img = np.zeros((Z, Z, 3), np.float32); al = np.zeros((Z, Z), np.float32); twigs = []
    # the skeleton: a stem with side twigs, and those with short twigs of their own
    def grow(p, a, ln, lv, sag):
        n = max(6, int(ln / 26)); P = [np.array(p, float)]; c = r.normal(0, .003 if lv == 0 else .010)
        for i in range(n): a += c + r.normal(0, .006 if lv == 0 else .018) + sag * .012; P.append(P[-1] + ln / n * np.array([np.cos(a), np.sin(a)]))
        twigs.append((lv, P, ln)); k = 0
        if lv == 2: return
        step = (188 if lv == 0 else 84); d = ln * (.10 if lv == 0 else .22); side = 1
        while d < ln * .97:
            i = min(int(d / ln * n), n - 1); t = d / ln; v = P[i + 1] - P[i]; b = np.arctan2(v[1], v[0]); q = P[i] + v * (d / ln * n - i)
            env = (1 - t) ** .72 * min(1, .42 + t * 2.2) if lv == 0 else (1 - t) ** .8
            L = (Z * .56 if lv == 0 else ln * .26) * env * r.uniform(.78, 1.12) + 60
            grow(q, b + side * r.uniform(.62, .92) * (1 - .30 * t), L, lv + 1, -side * .5); side = -side; d += step * r.uniform(.42, .72); k += 1
    grow((6, Z * .5), r.normal(0, .02), Z * .955, 0, 0)
    order = sorted(range(len(twigs)), key=lambda i: (-twigs[i][0], r.random())); snow = np.zeros((Z, Z), np.float32)
    dark, mid, tip = rgb(24, 40, 22), rgb(52, 78, 42), rgb(92, 118, 62)
    for ps, share in ((0, .55), (1, 1.)): # a dark layer below, a bright one on top
        for i in order:
            lv, P, ln = twigs[i]; tone = r.uniform(.78, 1.18); cool = r.uniform(-.06, .06)
            w = [17, 11, 7][lv]
            for a, b in zip(P, P[1:]): line(img, al, a, b, rgb(74, 56, 40) * (.55 if ps == 0 else r.uniform(.8, 1.05)), w)
            tot = ln / 5.6
            for j in range(int(tot * share)):
                t = r.random() ** .92; f = t * (len(P) - 1); k = min(int(f), len(P) - 2); v = P[k + 1] - P[k]; q = P[k] + v * (f - k); a = np.arctan2(v[1], v[0])
                s = r.choice((-1, 1)); th = s * abs(r.normal(.95, .28)) * (1 - .35 * t); 
                if r.random() < .22: th = r.normal(0, .45)
                L = r.uniform(46, 66) * (.72 + .28 * np.sin(np.pi * min(1, t * .8 + .2))) * (1 if lv else .85)
                e = q + L * np.array([np.cos(a + th), np.sin(a + th)]); fresh = t ** 3 * (.7 if lv else .5)
                c = (dark if ps == 0 else mid) * (1 - fresh) + tip * fresh; c = c * tone * r.uniform(.66, 1.26) * (.62 + .46 * min(1, max(q[0], 0) / Z * 1.25)) * rgb(1 + cool, 1, 1 - cool)
                line(img, al, q, e, c, 7 if ps == 0 else 6)
                if ps: line(img, al, q + (e - q) * .15 + (0, -2), q + (e - q) * .8 + (0, -2), c * 1.42, 2) # the light line along a needle
    # snow lies in soft pads along the twigs, thick near the stem and torn towards the tips
    for lv, P, ln in twigs:
        if lv == 2 and r.random() < .3: continue
        on = r.random() < .5
        for k, (a, b) in enumerate(zip(P, P[1:])):
            t = k / len(P)
            if r.random() < .22: on = not on or lv == 0
            if t > .90 or not on and lv: continue
            m = (a + b) / 2 + r.normal(0, 5, 2); R = [40, 33, 24][lv] * (1 - .45 * t) * r.uniform(.7, 1.25)
            ang = np.degrees(np.arctan2(*(b - a)[::-1])); cv2.ellipse(snow, (int(m[0]), int(m[1])), (int(R * 1.35), int(R * .85)), ang, 0, 360, 1., -1, cv2.LINE_AA)
    return img, np.clip(al, 0, 1), snow, r

def small(a): return cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)
def finish(img, al, m=6):
    a = small(al); c = small(img * al[..., None]) / np.maximum(a, 1e-3)[..., None]
    f, w = c * (a > .02)[..., None], (a > .02).astype(np.float32) # colours run on under the transparent part
    for _ in range(40):
        k = cv2.blur(f, (5, 5)); kw = cv2.blur(w, (5, 5)); g = (w < .5) & (kw > 0); f[g] = k[g] / kw[g][:, None]; w[g] = 1
    e = np.minimum(np.minimum(np.arange(S), S - 1 - np.arange(S))[None] + 0., np.minimum(np.arange(S), S - 1 - np.arange(S))[:, None]); a = a.copy(); a[:3] = a[-3:] = 0; a[:, -3:] = 0
    return np.dstack([f, a * 255])

out = np.zeros((2 * S, 4 * S, 4), np.float32)
for i in range(4):
    img, al, snow, r = spray(11 + i * 7); y, x = i // 2 * S, i % 2 * S; out[y:y + S, x:x + S] = finish(img, al)
    n = cv2.GaussianBlur(r.random((Z // 16, Z // 16)).astype(np.float32), (0, 0), 1.6); n = cv2.resize((n - n.min()) / np.ptp(n), (Z, Z), interpolation=cv2.INTER_CUBIC); fine = cv2.resize(r.random((Z // 5, Z // 5)).astype(np.float32), (Z, Z), interpolation=cv2.INTER_CUBIC)
    h = cv2.GaussianBlur(snow, (0, 0), 13); t = h + (n - .5) * .55 + (fine - .5) * .42; cov = np.clip((t - .46) / .16, 0, 1); sm = cv2.GaussianBlur(h, (0, 0), 9)
    gy = cv2.Sobel(sm, cv2.CV_32F, 0, 1, ksize=5); gx = cv2.Sobel(sm, cv2.CV_32F, 1, 0, ksize=5); sh = np.clip(.95 + (gy * .55 + gx * .35) * .25, .84, 1.03) * (.96 + .10 * (fine - .5)); white = np.stack([sh * 226, sh * 234, 243 * np.clip(sh * .5 + .5, 0, 1.03)], -1)
    cs = np.clip((cv2.GaussianBlur(cov, (0, 0), 9) - cov) * .8, 0, .35)[..., None]; im2 = (img * (1 - cs)) * (1 - cov[..., None]) + white * cov[..., None]
    out[y:y + S, x + 2 * S:x + 3 * S] = finish(im2, np.maximum(al, cov))
out = np.clip(out, 0, 255).astype(np.uint8); cv2.imwrite(sys.argv[1] + '/fir.webp', out[..., [2, 1, 0, 3]], [cv2.IMWRITE_WEBP_QUALITY, 88])
