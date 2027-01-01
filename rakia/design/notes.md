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

## Checks (tools/check, no graphics card needed)
- `node sim.mjs race|land|tour|all`: the autopilot flies every course, landing and tour. Nothing may crash.
- `node takeoff.mjs [assist]`: full-power take-offs from every field with every aircraft that fits.
- `node play.mjs <prefix> WxH 'q=low&touch' "<js>" wait:ms shot:name file:diag.js`: loads the page headless and takes pictures. Needs a server on port 8124: `python3 -m http.server 8124 --directory rakia`.
- `hero.js` poses a still: `file:hero.js "hero({craft,t,w,pos,hdg,az,el,dist,fov})" shot:name`.

