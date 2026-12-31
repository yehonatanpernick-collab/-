"""Where the numbers in model.js (FIT) and the reliability table in the app come from.
Usage: python3 calibrate.py   (numpy, scipy)

calibration.npz holds 15,017 evenings at 38 USGS river cameras in the USA, March 2025 to December 2026:
  red     200 x the probability that a person would call the sky in that evening's dusk photos clearly red. The photos were
          sorted by a classifier trained on 560 frames judged by eye and corrected with 280 more evenings judged blind.
  clouds  percent of sky forecast a day ahead by GFS, AIFS and UKMO [evening, model, place, layer]:
          place = at the camera and 120, 250, 500 km toward the sunset; layer = low, mid, high
  aod     100 x CAMS aerosol optical depth, 255 = missing
  area    cameras that watch the same sky share an area code; together they see most of it, so they set the absolute level
"""
import os
import numpy as np
from scipy.optimize import minimize

D = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "calibration.npz"))
cam, day, red, C, W = D["cam"], D["day"].astype(int), D["red"] / 200, D["clouds"] / 100, np.array([1, 3, 1]) / 5
aod = np.where(D["aod"] == 255, np.nan, D["aod"] / 100)
haze = np.log(np.clip(aod, .03, 1.5) / .15); haze[np.isnan(haze)] = np.nanmean(haze)
y, KNOTS, N = (red > .35).astype(float), [0, .1, .25, .5, .75, 1], len(D["cams"])

def features(c):                                              # c = [evening, place, layer] of one model
    high, mid = (.6 * c[:, 0, k] + .4 * c[:, 1, k] for k in (2, 1))
    steps = lambda x: [np.clip((x - a) / (b - a), 0, 1) for a, b in zip(KNOTS, KNOTS[1:])]
    path = [c[:, 1, 0], c[:, 1, 1]] + [c[:, p, k] for p in (2, 3) for k in range(3)]
    return np.stack(steps(high) + steps(mid) + [c[:, 0, 0]] + path + [np.exp(-np.maximum(high, mid) / .06)], 1)
X = np.c_[sum(w * features(C[:, m]) for m, w in enumerate(W)), haze]
BOUNDS = [(0, None)] * 10 + [(None, 0)] * 11                   # more cloud to light can only help, anything in the way can only hurt

def fit(X, y, cam):                                           # logistic, one level per camera because each sees a different slice of sky
    s, m = X.std(0) + 1e-6, X.mean(0); Q = (X - m) / s
    def f(w):
        a, b = w[:N], w[N:]; e = a[cam] + Q @ b; r = 1 / (1 + np.exp(-e)) - y
        return (np.logaddexp(0, e) - y * e).sum() + 1.5 * b @ b + .15 * ((a + 2.7) ** 2).sum(), np.r_[np.bincount(cam, r, N) + .3 * (a + 2.7), Q.T @ r + 3 * b]
    w = minimize(f, np.r_[np.full(N, -2.7), np.zeros(X.shape[1])], jac=True, method="L-BFGS-B", bounds=[(None, None)] * N + BOUNDS, options=dict(maxiter=400)).x
    return w[N:] / s, m

def auc(v):                                                   # evenings are only compared with others of the same camera
    a = n = 0
    for c in range(N):
        q = cam == c; p, o = v[q & (y > 0)], v[q & (y < 1)]; w = len(p) * len(o) / max(1, len(p) + len(o))
        if len(p) >= 3: a += w * (np.searchsorted(np.sort(o), p).sum() + np.searchsorted(np.sort(o), p, "right").sum()) / 2 / len(p) / len(o); n += w
    return a / n

fold, z = day // 10 % 5, np.zeros(len(y))                     # every evening is scored by a formula fitted on other weeks
for k in range(5): b, m = fit(X[fold != k], y[fold != k], cam[fold != k]); z[fold == k] = (X[fold == k] - m) @ b
print("%d evenings, AUC within a camera %.3f" % (len(y), auc(z)))
seen = {}
for i in range(len(y)):
    if D["area"][cam[i]]: seen.setdefault((D["area"][cam[i]], day[i]), []).append(i)
za, ya = np.array([z[i].mean() for i in seen.values()]), np.array([y[i].max() for i in seen.values()])
print("%d evenings over areas; log-odds = %.2f + %.2f z from the photos alone, -2.18 + 0.98 z with the evenings judged by eye" % (len(za), *minimize(lambda w: (np.logaddexp(0, w[0] + w[1] * za) - ya * (w[0] + w[1] * za)).sum(), [-2, 1]).x))
P = 1 / (1 + np.exp(2.18 - .98 * za))
for lo, hi in ((0, .05), (.05, .1), (.1, .2), (.2, .3), (.3, .45), (.45, 1)):
    q = (P >= lo) & (P < hi); print("  said %2d-%d%%: red on %2.0f%% of %d evenings" % (100 * lo, 100 * hi, 100 * ya[q].mean(), q.sum()))
b, m = fit(X, y, cam); k = .98; curve = lambda v: [0] + np.cumsum(v * k).round(3).tolist()
print("FIT base %.3f\n high %s\n mid %s\n low %.3f clear %.3f haze %.3f" % (-2.18 - k * m @ b, curve(b[:5]), curve(b[5:10]), k * b[10], k * b[19], k * b[20]))
print(" path [[%.3f, %.3f, 0], [%.3f, %.3f, %.3f], [%.3f, %.3f, %.3f]]" % tuple(k * b[11:19]))
