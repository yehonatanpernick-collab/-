"""Last touches on the bodies of the cats, assets/<species>_body.json.

Usage: python3 tools/bodies.py <folder with the bodies from the modelling step> assets [species ...]
Every body has the same net of points (it is in assets/cat.json), so a place that is clean in one cat shows how it should look in another.
 1. croup: the line of the back runs in one curve over the rump into the tail, instead of a flat back, a corner and a slope
 2. mend: crumpled places (wrists, hocks, thumbs) take the form of the tiger's clean net, fitted to the healthy skin around them
 3. tail: its joints lie in the middle of the skin that bends there, and its root is as thick as the rest
"""
import base64, json, sys
import numpy as np

SRC, OUT = sys.argv[1:3]
NJ, NW, REF = 49, 22, 'tiger'
SPECIES = ['snow', 'tiger', 'lynx', 'puma', 'caracal', 'sand', 'leopard', 'cheetah', 'jaguar', 'ocelot', 'clouded']
FULL = {'puma': .04, 'lynx': .045}    # fullness added behind the corner of the back
FALL = {'puma': .24, 'sand': .24}     # how far down the slope the curve reaches
AT = {'puma': 1.93, 'sand': 1.52}     # place of the corner where it cannot be measured
HOCKS = ('snow', 'leopard', 'clouded')  # cats with crumpled hind legs
ROOT = {'snow': 1.22, 'clouded': 1.12}  # thicker root of the tail


def net():
    d = json.load(open(OUT + '/cat.json')); g, b = d['gltf'], base64.b64decode(d['bin']); T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(T[a['componentType']]); n = N[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or t.itemsize * n
        x = np.ndarray((a['count'], n), t, b, o, (s, t.itemsize)).copy(); return x / np.iinfo(t).max if a.get('normalized') and t.kind in 'iu' else x
    n = next(n for n in g['nodes'] if 'skin' in n and 'mesh' in n); p = g['meshes'][n['mesh']]['primitives'][0]
    return read(p['indices']).reshape(-1, 3).astype(int), read(p['attributes']['JOINTS_0']).astype(int), read(p['attributes']['WEIGHTS_0']).astype(float), [g['nodes'][j].get('name', '') for j in g['skins'][n['skin']]['joints']]


I, SI, SW, BONES = net(); NV = len(SI)
W = np.zeros((NV, len(BONES))); [np.add.at(W, (np.arange(NV), SI[:, c]), SW[:, c]) for c in range(4)]; W /= W.sum(1, keepdims=True)
part = lambda *w: W[:, [i for i, b in enumerate(BONES) if any(x in b for x in w)]].sum(1)
bone = lambda n: next(i for i, b in enumerate(BONES) if b.split('_')[0].endswith(n))
unit = lambda v: v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-9)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


class Body:
    def __init__(s, k):
        s.k = k; b = base64.b64decode(json.load(open(f'{SRC}/{k}_body.json'))['bin']); h = 6 + NJ * 3 + NW * 3; f = np.frombuffer(b, '<f4', h)
        s.P = f[:3] + np.frombuffer(b, '<u2', NV * 3, h * 4).reshape(-1, 3) / 65535. * f[3:6]; s.N, s.G = (np.frombuffer(b, 'i1', NV * 3, h * 4 + NV * o).reshape(-1, 3) / 127. for o in (6, 9)); s.J = f[6:6 + NJ * 3].reshape(-1, 3).astype(float); s.wh = f[6 + NJ * 3:].copy()

    def save(s):
        lo = s.P.min(0); sz = s.P.max(0) - lo; i8 = lambda v: np.round(v * 127).clip(-127, 127).astype('i1').tobytes()
        b = np.concatenate([lo, sz, s.J.ravel(), s.wh]).astype('<f4').tobytes() + np.round((s.P - lo) / sz * 65535).clip(0, 65535).astype('<u2').tobytes() + i8(s.N) + i8(s.G); json.dump({'bin': base64.b64encode(b).decode()}, open(f'{OUT}/{s.k}_body.json', 'w'), separators=(',', ':'))


# ---------- 1. the rump ----------
def croup(b):
    P, k = b.P, b.k; x0, x1 = P[:, 0].min(), P[:, 0].max(); xs = np.arange(x0, x1, .01); yb = np.median([P[np.abs(P[:, 0] - x) < .03, 1].max() for x in np.arange(1., 1.4, .05)])
    m = (P[:, 1] > .5 * yb) & (np.abs(P[:, 2]) < .075); T = np.array([P[m & (np.abs(P[:, 0] - x) < .03), 1].max() if (m & (np.abs(P[:, 0] - x) < .03)).any() else np.nan for x in xs]); g = np.isfinite(T); T = np.interp(xs, xs[g], T[g])
    ker = lambda s: (lambda k: k / k.sum())(np.exp(-.5 * (np.arange(-60, 61) * .01 / s) ** 2)); blur = lambda y, s: np.convolve(np.pad(y, 60, 'edge'), ker(s), 'valid'); T = blur(T, .018); sl = np.gradient(T, .01)
    mean = lambda u, v: (lambda n: np.interp((u + v) / 2, xs, np.convolve(sl, np.ones(n) / n, 'same')))(int(round((v - u) / .01)))
    c = min((mean(x + .04, x + .22) - mean(x - .24, x - .04), x) for x in np.arange(1.35, x0 + .75 * (x1 - x0), .01))[1]; c = AT.get(k, c); after = xs > c; e = xs[after][np.argmax(T[after] < np.interp(c, xs, T) - FALL.get(k, .26))]
    D = (blur(T, .10) + FULL.get(k, .05) * np.exp(-((xs - c - .17) / .16) ** 2) - T) * sm(c - .42, c - .2, xs) * (1 - sm(e - .10, e + .04, xs)); mid = .62 * yb
    d = lambda x, y: np.interp(x, xs, D) * sm(0, 1, (y - mid) / np.maximum(np.interp(x, xs, T) - mid, .05)); x, y = P[:, 0], P[:, 1]; ok = (y > mid) & (x > c - .45) & (x < e + .08); h = .004
    gx = np.where(ok, (d(x + h, y) - d(x - h, y)) / (2 * h), 0); gy = np.where(ok, (d(x, y + h) - d(x, y - h)) / (2 * h), 0); P[:, 1] += np.where(ok, d(x, y), 0)
    n = b.N.copy(); n[:, 1] /= 1 + gy; n[:, 0] -= gx * n[:, 1]; b.N = np.where(ok[:, None], unit(n), b.N); g = b.G.copy(); l = np.linalg.norm(g, axis=1, keepdims=True); g[:, 1] = g[:, 1] * (1 + gy) + gx * g[:, 0]; b.G = np.where(ok[:, None], unit(g) * l, b.G)


# ---------- 2. crumpled places ----------
def weld():  # points that stand on the same spot in three bodies are one point
    key = np.round(np.hstack([Body(k).P for k in (REF, 'puma', 'lynx')]), 4); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return first, inv.ravel()


FIRST, INV = weld(); n = len(FIRST); F = INV[I]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; NB = [set() for _ in range(n)]
for a, b_, c in F: NB[a] |= {b_, c}; NB[b_] |= {a, c}; NB[c] |= {a, b_}
NB = [sorted(x) for x in NB]
lap = lambda Q: np.array([Q[i] - Q[NB[i]].mean(0) if NB[i] else np.zeros(3) for i in range(n)])
edge = lambda Q: np.array([np.linalg.norm(Q[NB[i]] - Q[i], axis=1).mean() if NB[i] else 1 for i in range(n)])
gather = lambda V: (lambda o: (np.add.at(o, INV, V), o / np.bincount(INV, minlength=n)[:, None])[1])(np.zeros((n, 3)))
HEAD = part('Head', 'Bone', 'Ponytail')[FIRST] > .2; LIMB = part('Forearm', 'Hand', 'Finger', 'Calf', 'HorseLink', 'Foot', 'Toe')[FIRST] > .6


def grow(s, k):
    s = set(s)
    for _ in range(k): s |= {j for i in s for j in NB[i]}
    return s


def pieces(s):
    s, o = set(s), []
    while s:
        q = [s.pop()]; c = set(q)
        while q:
            for j in NB[q.pop()]:
                if j in s: s.remove(j); c.add(j); q.append(j)
        o.append(sorted(c))
    return o


def fit(a, b, w=.02):  # the affine map that takes a to b, drawn a little towards a similarity
    x, y = a - a.mean(0), b - b.mean(0); U, S, V = np.linalg.svd(x.T @ y); D = np.diag([1, 1, np.sign(np.linalg.det(U @ V))]); R = U @ D @ V; s = (S * np.diag(D)).sum() / (x * x).sum(); l = w * np.trace(x.T @ x) / 3; return np.linalg.solve(x.T @ x + l * np.eye(3), x.T @ y + l * s * R), R


def faces(Q):  # normals of the points, and how far every triangle turns away from them
    N = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); v = np.zeros((n, 3)); [np.add.at(v, F[:, c], N) for c in range(3)]; v = unit(v); return v, (unit(N) * v[F[:, 0]]).sum(1)


_r = Body(REF); QT = _r.P[FIRST]; LT = lap(QT); RT = np.linalg.norm(LT, axis=1); ET = np.maximum(edge(QT), 1e-6); GT = gather(_r.G); DT = faces(QT)[1]


def mend(b):
    Q = b.P[FIRST].copy(); G = gather(b.G); done = set(); count = 0
    for it in range(5):
        R = np.linalg.norm(lap(Q), axis=1); sc = np.clip(edge(Q) / ET, .6, 1.6); fold = (faces(Q)[1] < .05) & (DT > .5) & ~HEAD[F].any(1); hind = Q[:, 0] > Q[:, 0].min() + 1.15
        can = LIMB & np.where(hind, (Q[:, 1] < .50) & (b.k in HOCKS), Q[:, 1] < .40); bad = R > RT * 1.6 * sc + .0065; bad[F[fold].ravel()] = True; bad &= can & ~HEAD; far = (R > RT * 2.5 * sc + .014) & ~HEAD & ~LIMB
        if not (bad | far).any(): break
        count += int((bad | far).sum())
        for c in pieces([i for i in grow(np.where(bad)[0], 2 + min(it, 2)) if can[i]] + list(grow(np.where(far)[0], 1))):
            c = [i for i in c if not HEAD[i]]; cs = set(c); ring = sorted(grow(c, 2) - cs)
            if len({j for i in c for j in NB[i]} - cs) < 4: continue
            A, R1 = fit(QT[ring], Q[ring]); ix = {v: i for i, v in enumerate(c)}; M = np.eye(len(c)); rhs = LT[c] @ A
            for i, v in enumerate(c):
                for j in NB[v]:
                    if j in ix: M[i, ix[j]] -= 1 / len(NB[v])
                    else: rhs[i] += Q[j] / len(NB[v])
            Q[c] = np.linalg.solve(M, rhs); G[c] = GT[c] @ R1 * min(1.6, np.linalg.norm(G[ring], axis=1).mean() / (np.linalg.norm(GT[ring], axis=1).mean() + 1e-9)); done |= cs
    if done:
        a, c = (np.isin(INV, sorted(s)) for s in (done, grow(done, 1))); b.P[a] = Q[INV][a]; b.G[a] = G[INV][a]; b.N[c] = faces(Q)[0][INV][c]
    return count, len(done)


# ---------- 3. the tail ----------
TAIL = [bone(x) for x in ('Tail', 'Tail1', 'Tail2', 'Tail3')]
def tail(b):
    for i, j in enumerate(TAIL): w = W[:, TAIL[i:]].sum(1); q = b.P[(w > .3) & (w < .7)]; b.J[j] = [q[:, 0].mean(), q[:, 1].mean(), 0]
    f = ROOT.get(b.k, 1)
    if f > 1:
        C = b.J[TAIL]; m = W[:, TAIL].sum(1) > .15; P = b.P[m]; best = np.full(len(P), 9.); s = np.zeros(len(P)); near = np.zeros((len(P), 3)); acc = 0; a0 = C[0] - (C[1] - C[0]) * .8; C = np.vstack([a0, C])
        for a, c in zip(C[:-1], C[1:]): L = np.linalg.norm(c - a); u = np.clip((P - a) @ (c - a) / L ** 2, 0, 1); q = a + u[:, None] * (c - a); d = np.linalg.norm(P - q, axis=1); t = d < best; best[t] = d[t]; s[t] = acc + u[t] * L; near[t] = q[t]; acc += L
        g = 1 + (f - 1) * sm(.1, .55, W[m][:, TAIL].sum(1)) * (1 - sm(.35 * acc, .62 * acc, s)); b.P[m] = near + (P - near) * g[:, None]


if __name__ == '__main__':
    for k in sys.argv[3:] or SPECIES:
        b = Body(k); r = (0, 0)
        if k != REF: croup(b); r = mend(b)
        tail(b); b.save(); print(k, 'crumpled points', r[0], 'mended', r[1], 'tail joints', np.round(b.J[TAIL][:, :2], 2).tolist())
