"""How good is the forecast of a locality that is not one of the 68 places? It is blended from the 10 places around it, each weighted by
(square of the distance in km + 10) ^ -1.5 (`closest` in ../app.js). Here every one of the 68 is left out in turn and guessed that way.
Usage: python3 between.py   (numpy, scipy; israel.npz, see climate.py)
"""
import json, os, re
import numpy as np
from calibrate import W, dust, features, final, softmax, vivid

HERE = os.path.dirname(os.path.abspath(__file__)); Z = np.load(os.path.join(HERE, "israel.npz"))
C = Z["clouds"].transpose(2, 3, 4, 0, 1) / 100.; nd, _, ns = C.shape[:3]; c, B, _ = final()
P = softmax((c + np.c_[sum(w * features(C[:, m].reshape(-1, 4, 3)) for m, w in enumerate(W)), dust(Z["aod"].ravel() / 100.)] @ B).reshape(nd, ns, 8)) * 100; V = vivid(P / 100) * 100
S = json.loads("[" + re.search(r"g\.SITES = \[(.*?)\n\]; if", open(os.path.join(HERE, "../sites.js")).read(), re.S).group(1) + "]"); assert [s["id"] for s in S] == [str(x) for x in Z["site"]]
la, lo = (np.array([s[k] for s in S]) for k in ("lat", "lon")); d2 = ((la[:, None] - la) * 111) ** 2 + ((lo[:, None] - lo) * 111 * np.cos(np.radians(la))[:, None]) ** 2
NAMES = [0], [1, 2], [1, 3, 4], [2, 3, 5], [6], [7]; named = lambda K: np.stack([K[..., g].sum(-1) for g in NAMES], -1)   # as in model.js
N = named(P); head = N.argmax(-1)

def guess(s, beyond):                                         # the headline, its name and vivid colour at place s from places farther than `beyond` km
    o = np.argsort(d2[s]); o = o[d2[s][o] > beyond ** 2][:10]; w = (d2[s][o] + 10) ** -1.5; w /= w.sum(); G = named(np.tensordot(P[:, o], w, (1, 0)))
    return np.abs(G - N[:, s])[np.arange(nd), head[:, s]], G.argmax(-1) == head[:, s], np.abs(V[:, o] @ w - V[:, s]), d2[s][o[0]] ** .5
e, same, v, _ = (np.array(x) for x in zip(*(guess(s, 2) for s in range(ns))))
print("%d places, %d evenings: the headline moves by %.1f points on average (9 of 10 within %.1f, more than 10 on %.1f%%), vivid colour by %.1f; same name on %.0f%%" % (ns, nd, e.mean(), np.quantile(e, .9), 100 * (e > 10).mean(), v.mean(), 100 * same.mean()))
for a, b in ((2, 8), (8, 15), (15, 22), (22, 40)):
    g = [x[0].mean() for x in (guess(s, a) for s in range(ns)) if x[3] <= b]; print("  nearest place %d to %d km away: %.1f points (%d places)" % (a, b, np.mean(g), len(g)))
