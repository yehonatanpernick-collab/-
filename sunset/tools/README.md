Needs numpy and Pillow. Tiles are cached in ./dem. `python3 horizon.py` writes horizon.json and ../sites.js; `python3 relief.py ../relief.webp` draws the basemap (copy the printed bounds to BOUNDS in app.js).

`python3 calibrate.py` (numpy, scipy) refits the chance of every kind of sunset on `calibration.npz` and prints the numbers used in `../model.js` (`FIT`, `PATH`), the four rows checked in `../test.js` and the app's reliability table.

`python3 climate.py` runs the same formula on `israel.npz`, 669 evenings of archived day-ahead forecasts for the 68 places, writes `../climate.js` and prints `USUAL` for `../model.js`. Run it again after every refit.
