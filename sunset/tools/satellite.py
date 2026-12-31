"""Do the cloud forecasts hold over Israel? The numbers under "ובישראל?" on the page.
Usage: python3 satellite.py   (numpy)

satellite.npz, 666 evenings from March 2025 to December 2026 at 135 points, 29.5 to 33.5 N and 29 to 36 E (Israel and the sea to its west):
  clouds  percent of middle and high cloud forecast for sunset by GFS, AIFS and UKMO, run of 00 UTC on the same date [model, evening, point, layer]
  seen    brightness of the hourly infrared satellite mosaic (NOAA GMGSI) in the hour of sunset, 3 x 3 pixels: higher = colder
  clear   its level without high cloud in that month at that point (the warmest fifth)
A satellite sees whether there is high, cold cloud, not what colour it turns.
"""
import os
import numpy as np

z = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), "satellite.npz"))
F = z["clouds"] / 100; cold = z["seen"].astype(float) - z["clear"]; up = lambda c: c.max(-1)

def auc(x, y):                                                # chance that a cloudy point had the higher forecast of a cloudy and a clear one
    r = np.empty(len(x)); o = np.argsort(x, kind="stable"); _, at, n = np.unique(x[o], return_index=True, return_counts=True); r[o] = np.repeat(at + (n + 1) / 2, n)
    return (r[y].sum() - y.sum() * (y.sum() + 1) / 2) / y.sum() / (~y).sum()

mix = up(np.tensordot([1, 3, 1], F, 1) / 5)                   # the weights of model.js
for more in (12, 20):
    y = cold > more; print("satellite sees cloud (more than %d counts above clear) on %.0f%%" % (more, 100 * y.mean()))
    for a, b in ((0, .05), (.05, .2), (.2, .5), (.5, .8), (.8, 1.01)):
        k = (mix >= a) & (mix < b); print("  forecast %3d to %3d%%: %3.0f%% of %d" % (100 * a, min(100, 100 * b), 100 * y[k].mean(), k.sum()))
    print("  telling cloud from none:", ", ".join("%s %.3f" % (n, auc(x.ravel(), y.ravel())) for n, x in (("GFS", up(F[0])), ("AIFS", up(F[1])), ("UKMO", up(F[2])), ("together", mix))))
