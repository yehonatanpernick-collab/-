"""What an ordinary month brings in Israel. Writes ../climate.js and prints USUAL for model.js.
Usage: python3 climate.py   (numpy, scipy)

israel.npz: forecasts from the open archives of the same three models (GFS, AIFS, UKMO), 669 evenings, March 2025 to December 2026, each
from the run of 00 UTC on the same date, 15 to 17 hours before sunset in Israel, at the 68 places of sites.js: clouds = percent [place toward the sunset, layer, evening, model, site], aod = 100 x optical depth.
"""
import os
import numpy as np
from datetime import date, timedelta
from calibrate import W, dust, features, final, softmax, vivid

HERE = os.path.dirname(os.path.abspath(__file__)); Z = np.load(os.path.join(HERE, "israel.npz"))
C = Z["clouds"].transpose(2, 3, 4, 0, 1) / 100.; nd, _, ns = C.shape[:3]
c, B, _ = final()
X = np.c_[sum(w * features(C[:, m].reshape(-1, 4, 3)) for m, w in enumerate(W)), dust(Z["aod"].ravel() / 100.)]
E = (c + X @ B).reshape(nd, ns, 8); P = softmax(E); V = vivid(P)
month = np.array([(date(1970, 1, 1) + timedelta(int(d))).month for d in Z["day"]]); days = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

# USUAL: where a fading forecast goes. Log-odds that keep every month's average the same however much of the signal is left.
print("const USUAL = [")
for m in range(1, 13):
    e = E[month == m].reshape(-1, 8); goal = P[month == m].reshape(-1, 8).mean(0); u = np.log(goal)
    for _ in range(400): u += np.log(goal / softmax(.65 * e + .35 * u).mean(0))
    u -= u[7]; print("  %s," % np.round(u[:7], 2).tolist())
    for keep in (.86, .53, .3):
        now = softmax(keep * e + (1 - keep) * np.round(u, 2)); assert np.abs(now.mean(0) - goal).max() < .035, (m, keep, np.round(now.mean(0) - goal, 3))
print("];")

year = lambda v: sum(v[month == m].mean(0) * days[m - 1] for m in range(1, 13))
print("evenings a year, mean over the places: %s, vivid %.0f" % (np.round(year(P).mean(0), 1).tolist(), year(V).mean()))
f = lambda x: "%g" % round(float(x), 1)
with open(os.path.join(HERE, "../climate.js"), "w") as o:
    o.write("// Evenings to expect of each kind in each month at every place: the formula run on 669 evenings of archived forecasts, 15 to 17 hours ahead\n"
            "// (tools/climate.py), so a season rests on one or two years. January first; the kinds as in model.js, then evenings with vivid colour.\nwindow.CLIMATE = {\n")
    for i, s in enumerate(Z["site"]): o.write("  '%s': [%s],\n" % (s, ", ".join("[" + ",".join(f(x * days[m - 1]) for x in [*P[month == m, i].mean(0), V[month == m, i].mean()]) + "]" for m in range(1, 13))))
    o.write("};\n")
