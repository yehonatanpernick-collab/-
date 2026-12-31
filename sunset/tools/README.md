Needs numpy and Pillow. Tiles are cached in ./dem. `python3 horizon.py` writes horizon.json and ../sites.js; `python3 relief.py ../relief.webp` draws the basemap (copy the printed bounds to BOUNDS in app.js).

`python3 calibrate.py` (numpy, scipy) refits the chance formula on `calibration.npz` and prints the numbers used in `../model.js` and in the app's reliability table.
