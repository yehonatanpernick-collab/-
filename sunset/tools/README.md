Needs numpy and Pillow. Tiles are cached in ./dem. `python3 horizon.py` writes horizon.json and ../sites.js; `python3 relief.py ../relief.webp` draws the basemap (copy the printed bounds to BOUNDS in app.js).

`python3 calibrate.py` (numpy, scipy) refits the chance of every kind of sunset on `calibration.npz` and prints the numbers used in `../model.js` (`FIT`, `PATH`), the four rows checked in `../test.js` and the app's reliability table.

`python3 climate.py` runs the same formula on `israel.npz`, 669 evenings of archived forecasts (made 15 to 17 hours before sunset) for the 68 places, writes `../climate.js` and prints `USUAL` for `../model.js`. Run it again after every refit.

`python3 photos.py` (Pillow) downloads the photographs listed in `photos.json`, crops them into `../photos/` and writes `../photos.js`. Which evenings they are and how they were chosen is explained at the top of the script.

`python3 towns.py <folder>` writes `../towns.js`, every other locality with its horizon, from four open lists (named at the top of the script, not shipped here). `python3 between.py` (scipy) measures how good a forecast blended from the places around is.

`python3 check.py 2026-12-31T15` (h5py) reads the satellite picture of one sunset hour and prints how much above its clear level (`clear.json`) every place was. `../snapshot.js` runs it on every daily update for the evenings not checked yet; it has a minute, and a failure only means that the check waits for the next day.

`python3 spots.py` writes `../spots.js`, the open viewpoints added next to those that close before sunset (`../hours.js`), with the horizon of each.

`python3 satellite.py` compares the cloud forecasts over Israel with the infrared satellite at sunset (`satellite.npz`) and prints the second table of the app's trust section.
