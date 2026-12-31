"""Where the numbers in model.js (FIT, VIVID, PATH) and the reliability table in the app come from.
Usage: python3 calibrate.py   (numpy, scipy; about ten seconds)

calibration.npz holds 15,017 evenings at 38 USGS river cameras in the USA, March 2025 to December 2026:
  clouds  percent of sky forecast a day ahead by GFS, AIFS and UKMO [evening, model, place, layer]:
          place = at the camera and 120, 250, 500 km toward the sunset; layer = low, mid, high
  aod     100 x CAMS aerosol optical depth, 255 = missing
  seen    200 x the probability that this camera's photos show [clear sky, no colour, gold, orange, pink, red], from a classifier
          trained on 560 evenings read by eye; 255 = no photos on both sides of sunset
  red     200 x the probability of vivid colour of any hue, from a classifier trained on 840 evenings read by eye
  area    cameras that watch the same sky share an area code
  sky     200 x the probability of each of the eight KINDS for the whole sky of one area and evening (sky_area, sky_day), from all
          its cameras together. 384 of them were read by eye; a classifier trained on those filled in the rest.
  sky_read  0, or how many evenings one evening read by eye stands for (some were picked because they were colourful)
"""
import os
import numpy as np
from scipy.optimize import minimize

KINDS = ["red", "orange-pink", "orange-gold", "pink-gold", "pink", "gold", "clear", "grey"]
FAMILY = dict(red=[0], orange=[1, 2], pink=[1, 3, 4], gold=[2, 3, 5], clear=[6], grey=[7])        # every kind whose name has the word
HERE = os.path.dirname(os.path.abspath(__file__))
D = np.load(os.path.join(HERE, "calibration.npz"))
cam, day, C, W, N = D["cam"], D["day"].astype(int), D["clouds"] / 100, np.array([1, 3, 1]) / 5, len(D["cams"])
KNOTS = [0, .1, .25, .5, .75, 1]

def features(c):                                              # c = [evening, place, layer] of one model
    steps = lambda x: [np.clip((x - a) / (b - a), 0, 1) for a, b in zip(KNOTS, KNOTS[1:])]
    high, mid = (.6 * c[:, 0, k] + .4 * c[:, 1, k] for k in (2, 1)); low = c[:, 0, 0]
    path = [c[:, 1, 0], c[:, 1, 1]] + [c[:, p, k] for p in (2, 3) for k in range(3)]
    aloft = np.maximum(high, mid)
    return np.stack(steps(high) + steps(mid) + steps(low) + path + [np.exp(-aloft / .06), np.exp(-np.maximum(aloft, low) / .1)], 1)
def dust(aod):
    h = np.log(np.clip(aod, .03, 1.5) / .15); h = np.where(np.isnan(h), np.nanmean(h), h); return np.c_[h, np.maximum(h, 0) ** 2]
def softmax(E): E = np.exp(E - E.max(-1, keepdims=True)); return E / E.sum(-1, keepdims=True)

X = np.c_[sum(w * features(C[:, m]) for m, w in enumerate(W)), dust(np.where(D["aod"] == 255, np.nan, D["aod"] / 100))]
ok = D["seen"][:, 0] < 255
Y = np.c_[np.where(ok[:, None], D["seen"], 0) / 200, D["red"] / 200]

def reading(X, y, cam):                                       # logistic, one level per camera because each sees a different slice of sky
    m, s = X.mean(0), X.std(0) + 1e-6; Q = (X - m) / s; b0 = np.log(y.mean() / (1 - y.mean()))
    def f(w):
        a, b = w[:N], w[N:]; e = a[cam] + Q @ b; r = 1 / (1 + np.exp(-e)) - y
        return (np.logaddexp(0, e) - y * e).sum() + 3 * b @ b + .15 * ((a - b0) ** 2).sum(), np.r_[np.bincount(cam, r, N) + .3 * (a - b0), Q.T @ r + 6 * b]
    return minimize(f, np.r_[np.full(N, b0), np.zeros(X.shape[1])], jac=True, method="L-BFGS-B", options=dict(maxiter=300)).x[N:] / s

where = {}
for i in range(len(cam)):
    a = str(D["area"][cam[i]])
    if a: where.setdefault((a, day[i]), []).append(i)
keys = [(str(a), int(d)) for a, d in zip(D["sky_area"], D["sky_day"])]
use = [i for i, k in enumerate(keys) if k in where]; keys = [keys[i] for i in use]
T = D["sky"][use] / 200.; T /= T.sum(1, keepdims=True); eye = D["sky_read"][use]; XA = np.stack([X[where[k]].mean(0) for k in keys])

def fit(cams_ok, areas_ok):                                   # seven readings from the cameras, then the eight kinds from the areas
    B = np.stack([reading(X[cams_ok], Y[cams_ok, k], cam[cams_ok]) for k in range(7)], 1)
    Z, t = XA[areas_ok] @ B, T[areas_ok]; m, s = Z.mean(0), Z.std(0); U = np.c_[np.ones(len(Z)), (Z - m) / s]
    def f(w):
        V = np.c_[w.reshape(8, 7), np.zeros(8)]; R = softmax(U @ V); P = V.copy(); P[0] = 0
        return -(t * np.log(R + 1e-12)).sum() + 2 * (P ** 2).sum(), (U.T @ (R - t) + 4 * P)[:, :7].ravel()
    V = np.c_[minimize(f, np.zeros(56), jac=True, method="L-BFGS-B", options=dict(maxiter=500)).x.reshape(8, 7), np.zeros(8)]
    V[1:] /= s[:, None]; V[0] -= m @ V[1:]; return np.round(V[0], 3), np.round(B @ V[1:], 3), B            # base and coefficients per kind
def final(): return fit(ok, np.ones(len(T), bool))            # the formula the app uses, fitted on everything; grey is the reference, 0

VIVID = [.95, .55, .24, .23, .25, 0, 0, 0]                    # share of vivid colour inside each kind, printed below
def vivid(p, base=.99, slope=1.53): s = np.clip(p @ np.array(VIVID), 1e-4, .999); return 1 / (1 + np.exp(-base - slope * np.log(s / (1 - s))))

def table(r, t, cuts=(0, .05, .1, .2, .3, .5, .7, 1.01)):
    return "  ".join("%d-%d%%: %.0f%% of %d" % (100 * a, 100 * min(b, 1), 100 * t[q].mean(), q.sum()) for a, b in zip(cuts, cuts[1:]) for q in [(r >= a) & (r < b)] if q.sum() > 24)

if __name__ == "__main__":
    week, awk = day // 10 % 5, np.array([d // 10 % 5 for _, d in keys]); R = np.zeros_like(T)          # scored by a formula fitted on other weeks
    for k in range(5): c, B, _ = fit(ok & (week != k), awk != k); R[awk == k] = softmax(c + XA[awk == k] @ B)
    region, cr = np.array([a for a, _ in keys]), np.array([str(D["area"][c]) for c in cam]); O = np.zeros_like(T)
    for g in set(region): c, B, _ = fit(ok & (cr != g), region != g); O[region == g] = softmax(c + XA[region == g] @ B)
    loss = lambda R: -(T * np.log(R + 1e-9)).sum(1).mean()
    print("%d evenings over four areas. Log loss %.3f; on an area the formula never saw %.3f; always saying the average %.3f" % (len(T), loss(R), loss(O), loss(np.tile(T.mean(0), (len(T), 1)))))
    print("said -> happened, all kinds together:  " + table(R.ravel(), T.ravel()))
    for k, n in enumerate(KINDS): print("  %-12s %4.1f%% of evenings | %s" % (n, 100 * T[:, k].mean(), table(R[:, k], T[:, k])))
    F, TF = (np.stack([v[:, k].sum(1) for k in FAMILY.values()], 1) for v in (R, T))
    print("said -> happened, all names together:  " + table(F.ravel(), TF.ravel()))
    for k, n in enumerate(FAMILY): print("  any %-8s %4.1f%% of evenings | %s" % (n, 100 * TF[:, k].mean(), table(F[:, k], TF[:, k])))
    o, i, fk = np.argsort(-F, 1), np.arange(len(T)), list(FAMILY.values()); usual = TF.mean(0).argmax()
    two = np.array([T[j, sorted(set(fk[o[j, 0]]) | set(fk[o[j, 1]]))].sum() for j in i])
    for n, w in (("all evenings", np.ones(len(T))), ("only the %d read by eye" % (eye > 0).sum(), eye)):
        print("name with the highest chance right on %.0f%% of evenings, one of the first two on %.0f%%, always saying '%s' %.0f%% (%s)" % (100 * np.average(TF[i, o[:, 0]], weights=w), 100 * np.average(two, weights=w), list(FAMILY)[usual], 100 * np.average(TF[:, usual], weights=w), n))
    strong = np.array([D["red"][where[k]].max() / 200 > .35 for k in keys]).astype(float); s = np.clip(R @ np.array(VIVID), 1e-4, 1); L = np.log(s / (1 - s))
    w = minimize(lambda w: (np.logaddexp(0, w[0] + w[1] * L) - strong * (w[0] + w[1] * L)).sum(), [0, 1]).x
    print("vivid colour: share inside each kind %s, log-odds = %.2f + %.2f logit | %s" % (((T * strong[:, None]).sum(0) / T.sum(0)).round(2).tolist(), *w, table(vivid(R), strong)))

    bare, a = ok & (D["seen"][:, 0] > 150), np.where(D["aod"] == 255, np.nan, D["aod"] / 100); g = lambda k, q: 100 * D["seen"][q, k].mean() / 200
    print("clear evenings: golden glow by haze (AOD) " + "  ".join("%.2f-%.2f: %.0f%% of %d" % (x, y, g(2, q), q.sum()) for x, y in ((0, .08), (.08, .15), (.15, .4), (.4, .7), (.7, 9)) for q in [bare & (a >= x) & (a < y)]) + " | pink %.0f%% of %d" % (g(4, bare), bare.sum()))

    c, B, first = final(); r = lambda v: [round(float(x), 3) for x in v]; run = lambda k, a: [0] + r(np.cumsum(B[a:a + 5, k]))
    print("const FIT = [")
    for k in range(7): print("  { base: %s, high: %s, mid: %s, low: %s,\n    path: [%s, %s, %s], bare: %s, haze: %s },   // %s" % (round(float(c[k]), 3), run(k, 0), run(k, 5), run(k, 10), r(B[15:17, k]) + [0], r(B[17:20, k]), r(B[20:23, k]), r(B[23:25, k]), r(B[25:27, k]), KINDS[k]))
    v = np.minimum(first[15:23, 6], 0); print("];\nconst PATH = [%s, %s, %s];" % (r(v[:2]) + [0], r(v[2:5]), r(v[5:8])))
    print("test.js:")                                         # four evenings, clouds of the AIFS alone, for the check that model.js agrees
    for i in (120, 5000, 9004, 13000): print("  [%s, %.2f, %s]," % (str(np.round(C[i, 1], 2).tolist()).replace(" ", "").replace("0.", "."), D["aod"][i] / 100, r(c[:7] + np.r_[features(C[i:i + 1, 1])[0], dust(np.array([D["aod"][i] / 100]))[0]] @ B[:, :7])))
