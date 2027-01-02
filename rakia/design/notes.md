# Rakia - build notes (read first after a break)

Goal: browser flight sim ("רקיע"), MSFS-like feel, fictional archipelago "סולארה", extreme visuals, simple controls, fun.
Stack: three.js r170 (own copy in lib/), WebGL2, plain ES modules, custom GLSL passes. Hebrew RTL UI. Desktop + phone.

## World frame
65536 m square, x east, z south, y up, origin at map centre. Height texel i centre = (i+0.5)*16-32768 (4096 px).
Heading clockwise from north; axis of heading h = (sin h, -cos h).
Airports: nova(-20300,11300 h78 9m, international) desert(13500,1900 h8 1012m) alpine(12700,-10900 h128 1470m slope .045)
coral(9350,25350 h118 3.4m) valley(-4300,7900 h62 130m) fjord(760,-13480 h127 1699m slope .085)
Landmarks (km): peak (7.2,-15.4) 4135m; volcano (-16.5,23.6); city centre (-18.8,1.0); main lake (-.6,-5) 199.8m;
lakes (16.9,-9.6) 891.5m, (-13.4,-4.4) 518.4m; atoll (6.3,27.2); fjord (-4.4,-26)->(-.2,-14.2); canyon (20.5,-4.5)->(8.6,24).

## Pipeline
tools/worldgen -> raw float maps (not in repo) -> tools/pack -> data/ (height.bin etc.)

## Runtime map
- `js/main.js` Game: modes (menu, fly, pause, photo, result), fixed-step update, cameras, quality controller, take-off and scoring.
- `js/core.js` shared uniforms `U`, fullscreen passes, render targets, loading with retries. `js/quality.js` presets (picture budget in megapixels).
- `js/render/` engine, atmosphere, terrain, ocean (FFT), clouds, env map, shadows, post (TAA, bloom, lens, grading), urban, solid materials.
- `js/world/` heights, airfields, city, trees, props, lights, traffic, landmarks. `js/air/` airframes, liveries, GLB loading.
- `js/sim/flight.js` six degrees of freedom at 120 Hz; no rendering, so it also runs in node.
- `js/game/` camera, HUD, UI, touch and turned screen (`screen.js`), missions, pilot (autopilot), weather, effects, audio, cockpit, map.

## Rules that are easy to break
- Camera-relative rendering: everything is drawn at (world - camera). Large constants in shaders go through `uCamM` (camera modulo 8192).
- Earth curvature is applied in every vertex shader (`curve(rel)`), also for new objects.
- At most 16 texture units in one shader (phones). Float targets are half float; the cloud probe is 8 bit.
- Sizes in CSS are container units of `#stage`, never vw or vh: the page can be turned a quarter for sideways play on a phone.
- Obstacles are registered in `air.solids` (set in `main.js`: city blocks, carrier island, structures); landable decks in `air.decks`. An object is one or the other, never both.

## Rivers, roads, bridges
- `data/map/sdf.webp` (4096): red = signed side of the river (bank at 1/8), green = 128 + 2 x signed distance to the road middle, blue = 4 x distance to the nearest road middle or river bank. `data/sizes.json` must carry its exact size.
- `tools/pack/rivers.py <worldgen folder> <sdf.ppm> <out.webp> <world.json>` writes that map and the list `bridges` in `world.json`: `[road, distance along, half length]`, or in the city `[x, z, ux, uz, half length, half street width, pavement]`.
- `world/span.js` holds only numbers (the great bridge `BAY`, `lay(wd)` for the small ones, and the contact tests `hitBay`, `hitSpan`), so it also runs in node. Heights always come from `wd.height`, never from the raw maps. `world/bridges.js` draws them.
- Houses, trees and lamps ask `City.clear(x,z,r)`: nothing may stand in a river, on a main road or in front of a bridge.
- The great bridge is a place to discover (`PLACES`, 'bridge'): found by flying under it, `store.under` keeps the fastest pass.

## Sky and weather
- Clouds (`render/clouds.js`): `cloudB` fills the layer, `cloudE` carves it with the detail volume at three scales; the march takes wide steps in clear air and short ones inside. `uClW.z` (storm, set in `Weather.set`) closes the deck. The layer above the camera must end at the horizon, or a phantom ring appears. What lies behind a cloud must not count in its blending over time or in its enlarging, or a noisy row appears along the horizon.
- Inside a cloud (`clouds.inS`, eased) the aircraft gets no sun and less light (`uAirDim`).
- Ground fog follows the valley floor around the aircraft (`uFog.z`), `uFog.w` is its patchiness.
- `uDrop` puts rain on the windscreen; it bends only the outside world, never the cockpit.
- Street lamps: brightness comes from two sizes of noise in `world/life.js`; weak lamps fade with distance in `lights.js`, runway lights do not.

## When the phone gives up (`game/safe.js`)
- `rakia.alive` in localStorage exists only while the page is alive and in view. Found at the start, it means the last run died: one preset lighter.
- `webglcontextlost`: the flight is saved, the page reloads and returns to the same place, paused. More than three times in four minutes: a button instead of a loop.
- `Game.snap()` saves the flight every four seconds (`store.keep`); `Game.cont()` goes back into it. Leaving to the menu or finishing clears it.
- Binary files (.glb, .bin) have text twins (`node tools/text-twins.mjs <folder>`), uploaded beside them: visitors of a shared page may be refused binary files, and `fetchBytes` then takes the twin.

## Checks (tools/check, no graphics card needed)
- `node sim.mjs race|land|tour|all`: the autopilot flies every course, landing and tour. Nothing may crash.
- `node takeoff.mjs [assist]`: full-power take-offs from every field with every aircraft that fits.
- `node play.mjs <prefix> WxH 'q=low&touch' "<js>" wait:ms shot:name file:diag.js`: loads the page headless and takes pictures. Every check opens its own small server (`serve.mjs`); `MODE=strict` adds the rules of a hosted page, `MODE=text TWINS=<folder>` refuses binary files.
- `hero.js` poses a still: `file:hero.js "hero({craft,t,w,pos,hdg,az,el,dist,fov})" shot:name`.
- `node touch.mjs <prefix> [turn]`: real touch events on an emulated phone, upright or turned.
- `node safe.mjs <prefix>`: graphics taken away in flight, a page that died in view, the way back.
- `node sound.mjs <folder> [phone]`: renders the engines without speakers, measures loudness and clipping, writes wav files.
- `node pace.mjs`: the quality controller (`Pace` in `js/quality.js`) against model phones: sharpness, late pictures, changes of mind. First aim 60 a second, else a steady 30.
- `node rivals.mjs`: writes `data/rivals.json` again; needed after changing a course or the flight model.

## The visual overhaul
- Painted surfaces are drawn by formula in the shader, filtered to the pixel, so they stay sharp at any distance: `js/world/deck.js` (flight deck, hull, the shared helpers `ins`, `bx`, `abox`, `car3`), `airfields.js` (runways, stands), `js/render/urban.js` (streets, lots, yards). `urban.js` and `city.js` share `hash22`: change the numbers in both.
- Ground close up: photo scans (`tScan`, Poly Haven). Ice and mackerel clouds: `tHigh` (ambientCG), drawn per pixel in `post.js`.
- Cumulus: one pixel of each n by n block per picture, the rest from history. A pixel without a past starts from a soft guess (`sb`) and leans on its neighbours. `softOf` decides which clouds fray, `rl` gives relief on the shaded side.
- Large halls are split into steps on slopes (`hall` in `city.js`); `add` lifts big floors above the uphill ground.
- Graphics memory on `med` with a 2207 x 1020 canvas: about 657 MB.

## Runways and terrain
- `js/world/grade.js` edits the decoded heights at load: a level bed under each runway and nothing above a 2 degree approach surface at either end. The height file itself is unchanged.
- `alpine` and `fjord` were moved (`data/map/world.json`) to sites open at both ends. `markFlats` moves the baked paved/treeless mark with them.
- After moving a field, render it from above: the physics can be right while the paint is missing.

## Clouds now, graphics switching, choosing screen
- Fair and broken cumulus are sprites of photographed cumulus (`js/render/puffs.js`, atlas `data/tex/clouds.webp`, cut from CC0 Poly Haven skies). Only storm weather still uses the volumetric march above.
- `Game.gfx` builds everything that lives on the graphics chip; `applyGraphics` empties the one WebGL context (`tracked` in `core.js`) and builds again in it, while the world, the flight and the sound stay. Never make a second context for this: an iPhone closes the page. A module-level object drawn by the renderer must be disposed there too.
- A hand-picked preset is never changed by `Pace`, `heavy()` or `Safe`.
- Choosing is two steps: the aircraft with nothing over it (`free`), then the map (`where`).
