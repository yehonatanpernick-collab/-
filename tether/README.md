# Tether: New York

An original open-world swinging game that runs in the browser: a procedural Manhattan, a masked acrobat, no missions.

Run it locally with `node tether/tools/serve.mjs` and open http://localhost:8090. There is no build step.

| File | What it does |
| --- | --- |
| `js/city.js` | street grid, buildings, landmarks, bridge, collision world |
| `js/shaders.js` | the shared lighting model and every material |
| `js/player.js` | running, charged leap, swing, wall run, launch, grab and throw, slam, camera |
| `js/hero.js` | skeleton, motion-capture blending, authored air and wall poses |
| `js/traffic.js` | traffic lights, cars, rigid bodies, pedestrians |
| `js/main.js` | loading, shadows, post-processing, input, main loop |
| `tools/` | scripts that baked the files in `assets/` |

## Credits

- Cars: Daniel Zhabotinsky on Sketchfab ("Fairheaven LT '80 Taxi", "Fairheaven LT '80", "Fairheaven SW '84", "Kiri '10"), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Simplified to three levels of detail, re-atlased and recoloured.
- Bodies: MakeHuman / MPFB2, CC0.
- Motion: CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, created with funding from NSF EIA-0196217.
- Engine: three.js, MIT.
- Hero, city, textures, skies, sounds and the brands on the screens were made for this game.
