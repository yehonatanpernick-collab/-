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
