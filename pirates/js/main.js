// דם ומלח – game logic: loading, input, camera, combat, foes, story, HUD.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Ocean } from './ocean.js';
import { Sky } from './sky.js';
import { World, ISLANDS, SIZE, RADIUS } from './world.js';
import { FX } from './fx.js';
import { Shipyard, damp, wrap } from './ships.js';
import { Gfx, QUALITY } from './gfx.js';
import { Audio } from './audio.js';
import { CFG, ACTS } from './config.js';

const $ = s => document.querySelector(s), KEY = 'dam-vamelach', PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rand = (a, b) => a + Math.random() * (b - a);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const touch = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches; if (touch) document.body.classList.add('t');
const QN = { low: 'נמוכה', medium: 'בינונית', high: 'קיצונית' };
const gpu = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } })();
let qName = store.get('-q') || (touch ? 'low' : /RTX|RX [5-9]\d{3}|Apple M\d|Radeon Pro|Arc/i.test(gpu) ? 'high' : 'medium'), q = { ...(QUALITY[qName] || QUALITY.medium) }, MAXQ = touch ? { terrain: 120, palms: 95, ferns: 190 } : { terrain: 240, palms: 130, ferns: 320 };
if (touch) q.skyW = 2048;

/* ---------- loading ---------- */
const FILES = { pinnace: ['pinnace.glb', 13.1], fleet: ['fleet.glb', 11], props: ['props.glb', 3.4], palm: ['palm.glb', 1], shark: ['shark.glb', .6], gull: ['gull.glb', .2] };
const TEX = ['sand', 'rock', 'jungle', 'stone', 'planks'], SKY = ['day', 'sunset', 'storm', 'night'];
async function grab(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); if (!r.body) { const b = await r.arrayBuffer(); onBytes(b.byteLength); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out.buffer;
}
// decode embedded textures straight from memory: hosts with a strict CSP refuse fetch() on blob: URLs
const directTextures = parser => { const bmp = {}; return { name: 'EXT_texture_webp', loadTexture(i) {
  const t = parser.json.textures[i], src = t.extensions?.EXT_texture_webp?.source ?? t.source, im = parser.json.images[src], sm = parser.json.samplers?.[t.sampler] || {}; if (im?.bufferView === undefined) return null; const W = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping };
  bmp[src] ||= parser.getDependency('bufferView', im.bufferView).then(b => createImageBitmap(new Blob([b], { type: im.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  return bmp[src].then(b => { const x = new THREE.Texture(b); x.flipY = false; x.name = im.name || ''; x.wrapS = W[sm.wrapS] || THREE.RepeatWrapping; x.wrapT = W[sm.wrapT] || THREE.RepeatWrapping; x.needsUpdate = true; parser.associations.set(x, { textures: i }); return x; }); } }; };
async function load() {
  let got = 0; const total = 34.15e6, prog = b => { got += b; $('#bar i').style.width = Math.min(96, got / total * 96) + '%'; $('#lt').textContent = `מעמיסים אבק שריפה… ${(got / 1e6).toFixed(0)} מתוך 34 מ״ב`; };
  const L = new GLTFLoader().register(directTextures), out = { tex: {}, sky: {}, anim: {} }, img = async (u, opt) => createImageBitmap(new Blob([await grab(u, prog)]), opt);
  await Promise.all([
    ...Object.entries(FILES).map(async ([k, [f]]) => { const g = await L.parseAsync(await grab('assets/' + f, prog), ''); out[k] = g.scene; out.anim[k] = g.animations; }),
    ...TEX.flatMap(t => ['d', 'n'].map(async s => { const x = new THREE.Texture(await img(`assets/${t}_${s}.webp`)); x.flipY = false; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (s === 'd') x.colorSpace = THREE.SRGBColorSpace; x.needsUpdate = true; out.tex[t + '_' + s] = x; })),
    ...SKY.map(async s => { const x = new THREE.Texture(await img(`assets/sky_${s}.jpg`, touch ? { resizeWidth: 2048, resizeHeight: 1024, resizeQuality: 'high' } : undefined)); x.flipY = false; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; x.wrapS = THREE.RepeatWrapping; x.needsUpdate = true; out.sky[s] = x; }),
  ]); return out;
}

/* ---------- state ---------- */
let G, gfx, ocean, sky, world, fx, yard, snd = new Audio(), P, foes = [], loot = [], cam, boss = null, spawnT = 0, clock = 0, shake = 0, hurt = 0, mode = 'title', camMode = 0, hold = 0, invul = 0, battleT = 0, moodT = 0, boltT = 8, lastSave = 0, mixers = [], shark, gulls;
const fresh = () => ({ gold: CFG.startGold, up: { hull: 0, guns: 0, sails: 0, reload: 0 }, ammo: { chain: 5, fire: 2 }, act: 0, n: 0, dug: {}, sunk: 0, hp: null, x: 0, z: 0, h: -.55, mood: 'sunset' });
const view = { yaw: -.55, pitch: .17, dist: 47, zoom: 0, fov: 55 }, keys = {}, look = { x: 0, y: 0 };
const maxHp = () => CFG.startHp + G.up.hull * CFG.hpStep, guns = () => CFG.startGuns + G.up.guns * CFG.gunStep, reload = () => CFG.reload * Math.pow(CFG.reloadStep, G.up.reload);
const AM = [['round', 'כדורי ברזל'], ['chain', 'שרשרת'], ['fire', 'תבערה']]; let ammo = 0;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), isl = id => ISLANDS.find(i => i.id === id);

function build(A) {
  gfx = new Gfx($('#c'), q); cam = gfx.cam; ocean = new Ocean(gfx.r, q); gfx.scene.add(ocean.mesh); sky = new Sky(gfx.r, gfx.scene, q, A.sky);
  const props = {}; for (const n of ['treasure_chest', 'wine_barrel_01', 'cannon_01', 'coast_rocks_05', 'namaqualand_cliff_02', 'rock_moss_set_01', 'fern_02', 'coast_rocks_05_lod', 'namaqualand_cliff_02_lod', 'rock_moss_set_01_lod']) { props[n] = A.props.getObjectByName(n); if (!props[n]) throw new Error('missing prop ' + n); }
  world = new World(gfx.scene, q, MAXQ, A.tex, props, A.palm); fx = new FX(gfx.r, gfx.scene, q, ocean, A.tex); const u = ocean.u; u.sky.value = sky.big.texture; u.skyLod.value = sky.lod; u.hmap.value = world.hmap; u.hmapS.value = SIZE; u.sunDir.value = sky.sunDir; u.amb.value = sky.amb;
  yard = new Shipyard(gfx.scene, q, A.pinnace, A.fleet, u.sunDir, u.sunCol); world.propsSrc = props;
  P = yard.create({ model: 'pinnace', flag: 'pirate', player: true }); P.me = true; P.rl = P.rr = 0;
  const f = yard.flag('navy', 7); f.position.copy(isl('port').flagPos); isl('port').fortG.add(f); f.rotation.y = 1;
  // wildlife
  const center = o => { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), g = new THREE.Group(); o.position.sub(c); g.add(o); g.userData.size = b.getSize(new THREE.Vector3()); return g; };
  gulls = new THREE.Group(); const g1 = center(A.gull); g1.scale.setScalar(.95); gulls.add(g1); gfx.scene.add(gulls); shark = center(A.shark); gfx.scene.add(shark); const k = 5.4 / Math.max(shark.userData.size.x, shark.userData.size.z); shark.scale.setScalar(k);
  for (const [o, a, i] of [[A.gull, A.anim.gull, 0], [A.shark, A.anim.shark, 0]]) if (a[i]) { const m = new THREE.AnimationMixer(o); m.clipAction(a[i]).play(); mixers.push(m); o.traverse(x => { if (x.isMesh) { x.frustumCulled = false; if (x.isSkinnedMesh) x.normalizeSkinWeights(); } }); }
  // aim helpers
  const ring = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), new THREE.MeshBasicMaterial({ color: 0xf1e8d6, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false })); ring.rotation.x = -PI / 2; ring.renderOrder = 11; const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf1e8d6, transparent: true, opacity: .75, fog: false, depthWrite: false }), 26); dots.frustumCulled = false; dots.renderOrder = 11; gfx.scene.add(ring, dots); aimer.ring = ring; aimer.dots = dots;
  // two moving lights for guns & fires, always present so shaders never recompile mid-battle
  for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 70, 1.6); gfx.scene.add(l); flash.push(l); }
}
const aimer = {}, flash = [];

/* ---------- ships, combat ---------- */
function place(s, x, z, h) { Object.assign(s, { x, z, h, v: 0, y: ocean.height(x, z), vy: 0 }); }
function spawnFoe(kind, x, z, h = rand(0, 6.28)) {
  const d = CFG.foes[kind], s = yard.create({ model: d.model, flag: d.flag, scale: d.scale }); Object.assign(s, { kind, d, hp: d.hp, max: d.hp, sail: 3, rl: rand(1, 4), rr: rand(1, 4), wp: null, angry: false, side: Math.random() < .5 ? 1 : -1, seen: 0 }); place(s, x, z, h); s.v = d.speed * .7; s.furl.value = 0; s.sailS = 3;
  s.el = document.createElement('div'); s.el.className = 'mk hide'; s.el.innerHTML = '<span></span><div class="hp"><i></i></div>'; s.el.firstChild.textContent = d.name; $('#marks').append(s.el); foes.push(s); return s;
}
function openWater(cx, cz, r0, r1, dir) { for (let i = 0; i < 60; i++) { const a = dir === undefined ? rand(0, 6.28) : dir + rand(-1, 1) * (.4 + i * .05), r = rand(r0, r1), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (Math.hypot(x, z) < RADIUS - 120 && world.depthAt(x, z) > 18 && foes.every(f => Math.hypot(f.x - x, f.z - z) > 90)) return [x, z]; } return null; }
const local = (s, x, y, z, out = new THREE.Vector3()) => out.set(x, y, z).applyMatrix4(s.root.matrixWorld);

function ballistic(from, tx, tz, sp, side) { // low arc that lands on the target point
  const dx = tx - from.x, dz = tz - from.z, R = Math.max(12, Math.hypot(dx, dz)), v = CFG.ballV, g = CFG.ballG, th = .5 * Math.asin(Math.min(.98, g * R / (v * v))) - Math.atan2(from.y - 1.4, R) * .85, a = Math.atan2(dx, dz) + rand(-1, 1) * sp, e = th + rand(-1, 1) * sp * .55; return { vx: Math.sin(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.cos(a) * Math.cos(e) * v };
}
function broadside(s, side, tx, tz, n, sp, dmg, type = 'round') {
  const len = s.L * .56; for (let i = 0; i < n; i++) { const z = s.mid + ((i + .5) / n - .5) * len; shots.push({ t: i * .075 + Math.random() * .06, s, side, z, tx, tz, sp, dmg, type }); }
}
const shots = [];
function runShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const k = shots[i]; k.t -= dt; if (k.t > 0) continue; shots.splice(i, 1); const s = k.s; if (s.gone || s.sink >= 0) continue; const p = local(s, k.side * s.W * .5, 2.35 * s.scale, k.z);
    const f = (k.z - s.mid) * .75, fx0 = Math.sin(s.h), fz0 = Math.cos(s.h), v = ballistic(p, k.tx + fx0 * f, k.tz + fz0 * f, k.sp); const d = { x: Math.cos(s.h) * k.side, z: -Math.sin(s.h) * k.side };
    fx.ball({ x: p.x + d.x, y: p.y, z: p.z + d.z, ...v, o: s, dmg: k.dmg, type: k.type, t: 0, s: k.type === 'chain' ? 1.35 : 1 }); fx.muzzle(p, d); snd.cannon(dist(cam.position, p)); s.vr += k.side * .035; if (s.me) shake = Math.max(shake, .42); lightAt(p, 260);
  }
}
let fl = 0; function lightAt(p, i) { const l = flash[fl ^= 1]; l.position.copy(p); l.intensity = Math.max(l.intensity, i); }
const inv = new THREE.Matrix4(), vp = new THREE.Vector3();
function runBalls(dt) {
  const B = fx.balls; for (let i = B.length - 1; i >= 0; i--) {
    const b = B[i]; let dead = false; for (let k = 0; k < 2 && !dead; k++) {
      const h = dt / 2; b.t += h; b.vy -= CFG.ballG * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      for (const s of [P, ...foes]) { if (s === b.o || s.sink >= 0 || (b.o !== P && s !== P) || Math.abs(s.x - b.x) > 45 || Math.abs(s.z - b.z) > 45) continue; vp.set(b.x, b.y, b.z).applyMatrix4(inv.copy(s.root.matrixWorld).invert()); const lz = Math.abs(vp.z - s.mid);
        if (Math.abs(vp.x) < s.W * .5 && lz < s.L * .5 && vp.y > -1.6 && vp.y < s.H) { hit(s, b); dead = true; break; }
        if (b.sl !== s && Math.abs(vp.x) < s.W * .8 && lz < s.L * .42 && vp.y >= s.H && vp.y < s.top * .8) { b.sl = s; if (b.type === 'chain' || Math.random() < .3) { s.slow = Math.min(.72, s.slow + (b.type === 'chain' ? .24 : .05)); hurtShip(s, b.dmg * .3, b.o); for (let j = 0; j < 4; j++) fx.debris(b); if (b.type === 'chain') { dead = true; break; } } } }
      if (dead) break; if (b.y < 22 && b.y < world.heightAt(b.x, b.z)) { fx.impact(b, .8); dead = true; } else if (b.y < 2.5 && b.y < ocean.height(b.x, b.z)) { fx.splash(b.x, b.z, rand(.75, 1.15)); snd.splash(dist(cam.position, b)); dead = true; }
    } if (b.t > 9) dead = true; else if (Math.random() < dt * 22 && b.type === 'fire') fx.add({ x: b.x, y: b.y, z: b.z, s0: .7, s1: .3, a: 1, life: .3, k: 1, r: 2, gC: 1.4, b: 1 }); if (dead) B.splice(i, 1);
  }
}
function hit(s, b) {
  fx.impact(b, b.type === 'fire' ? 1.5 : 1); snd.hit(dist(cam.position, b)); lightAt(b, 120); if (s.me) { shake = Math.max(shake, .5); if (invul <= 0) hurt = Math.min(1, hurt + .28); }
  if (b.type === 'fire' && s.fires.length < 5) { s.fires.push({ p: new THREE.Vector3(vp.x * .7, 3.6, vp.z), s: 1.1, t: 9 }); s.burn = 7; } hurtShip(s, b.dmg * (b.type === 'fire' ? 1.3 : b.type === 'chain' ? .5 : 1), b.o);
}
function hurtShip(s, d, by) {
  if (s.sink >= 0 || (s.me && (invul > 0 || mode !== 'play'))) return; const o = s.hp; s.hp -= d; if (by === P) { s.angry = true; battleT = 14; } if (s.me) battleT = 14;
  for (const th of [.6, .35, .18]) if (o / s.max > th && s.hp / s.max <= th) s.fires.push({ p: new THREE.Vector3(rand(-1.5, 1.5), 3.4, s.mid + rand(-.35, .35) * s.L), s: rand(.8, 1.3), t: s.me ? 14 : 60 });
  if (s.hp <= 0) { s.hp = 0; s.me ? die() : sinkFoe(s); }
}
function sinkFoe(s, boarded) {
  s.sink = 0; s.sinkP = Math.random() < .5 ? 1 : -1; s.sinkR = Math.random() < .5 ? 1 : -1; s.sail = 3; for (let i = 0; i < 3; i++) setTimeout(() => { if (!s.gone) { const p = local(s, rand(-1, 1), 3, s.mid + rand(-.35, .35) * s.L); fx.explode(p); lightAt(p, 700); snd.boom(dist(cam.position, p)); shake = Math.max(shake, 30 / (30 + dist(P, s)) * 1.2); } }, i * 420);
  const g = Math.round(rand(...s.d.gold)); G.sunk++; if (boarded) addGold(Math.round(g * 1.7)); else { const n = s.d.boss ? 6 : 3; for (let i = 0; i < n; i++) dropLoot(s.x + rand(-11, 11), s.z + rand(-11, 11), Math.round(g / n), i === 0); }
  const a = ACTS[G.act].id; if (a === 'sink' && s.kind === 'merchant') advance(); else if (a === 'hunt' && s.d.flag === 'navy') { if (++G.n >= 2) advance(); } if (s.d.boss) { boss = null; $('#boss').classList.add('hide'); winT = 7.5; } else say(boarded ? 'הספינה שלנו!' : 'הוטבעה!', s.d.name + (boarded ? ' נבזזה עד הקרש האחרון' : ' יורדת למצולות'));
}
function die() { P.hp = 0; P.sink = 0; P.sinkP = 1; P.sinkR = 1; mode = 'dead'; fx.explode(local(P, 0, 3, 0)); snd.boom(0); unlock(); const lost = Math.round(G.gold * .25); setTimeout(() => { if (mode !== 'dead') return; G.gold -= lost; panel('end', 'הים לקח אותך', `איבדת ${lost} מטבעות. דייגים משו אותך מהמים וגררו את מה שנשאר מהספינה לנמל המלח.`, 'לקום ולהפליג שוב', respawn); }, 5200); }
function respawn() { const d = isl('port').dock; P.sink = -1; P.fires.length = 0; P.slow = P.burn = 0; G.hp = P.hp = maxHp(); place(P, d.x + Math.cos(isl('port').pierA) * 45, d.z + Math.sin(isl('port').pierA) * 45, Math.atan2(Math.cos(isl('port').pierA), Math.sin(isl('port').pierA))); view.yaw = P.h; P.sail = 0; P.furl.value = .93; P.pitch = P.roll = 0; invul = 6; for (const f of [...foes]) if (f.d.boss || dist(f, P) < 500) removeFoe(f); boss = null; bossT = 0; $('#boss').classList.add('hide'); mode = 'play'; hideAll(); save(); }
function removeFoe(s) { yard.remove(s); s.el.remove(); foes = foes.filter(f => f !== s); }
let bossT = 0, winT = 0;

function dropLoot(x, z, gold, chest) { const o = world.propsSrc[chest ? 'treasure_chest' : 'wine_barrel_01'].clone(); o.scale.setScalar(chest ? 2.5 : 2.1); const g = new THREE.Group(); if (!chest) { o.rotation.z = PI / 2; o.position.set(.9, 0, 0); } g.add(o); g.traverse(m => { m.layers.enable(1); if (m.isMesh) m.castShadow = true; }); gfx.scene.add(g); loot.push({ g, x, z, gold, t: 0, ph: rand(0, 6), y: 0 }); }
function runLoot(dt) { for (let i = loot.length - 1; i >= 0; i--) { const l = loot[i]; l.t += dt; const y = ocean.height(l.x, l.z); l.y = damp(l.y, y, 7, dt); l.g.position.set(l.x, l.y - .35, l.z); l.g.rotation.set(Math.sin(clock * 1.1 + l.ph) * .22, l.ph + clock * .07, Math.cos(clock * .9 + l.ph) * .2); const d = dist(l, P); if (d < 60) { const k = dt * (62 - d) * .22; l.x += (P.x - l.x) / d * k; l.z += (P.z - l.z) / d * k; } if (d < 13 && mode === 'play') { addGold(l.gold); P.hp = Math.min(maxHp(), P.hp + 6); gfx.scene.remove(l.g); loot.splice(i, 1); if (Math.random() < .35) { G.ammo.chain += 2; } if (ACTS[G.act].id === 'loot' && ++G.n >= 3) advance(); } else if (l.t > 240 && !l.keep) { gfx.scene.remove(l.g); loot.splice(i, 1); } } }
function addGold(n) { G.gold += n; snd.coin(); $('#gold small').textContent = `+${n} זהב`; clearTimeout(addGold.t); addGold.t = setTimeout(() => $('#gold small').textContent = 'מטבעות זהב', 2200); }

function steer(s, want, dt, k = 1) { const e = wrap(want - s.h); s.rudder = damp(s.rudder, clamp(e * 2.2, -1, 1), 2.4, dt); s.yaw = s.rudder * CFG.turn * .82 * k * Math.min(1, .3 + s.v / 8); s.h += s.yaw * dt; }
function avoid(s, want) { // probe ahead, bend away from shallows
  let best = want, sc = -1e9; for (const o of [0, .35, -.35, .75, -.75, 1.2, -1.2, 1.8, -1.8, 2.6]) { const a = want + o; let m = 40; for (const r of [35, 70, 115, 170]) m = Math.min(m, world.depthAt(s.x + Math.sin(a) * r, s.z + Math.cos(a) * r)); const out = Math.hypot(s.x + Math.sin(a) * 150, s.z + Math.cos(a) * 150) > RADIUS ? 25 : 0; const v = Math.min(m, 12) * 3 - Math.abs(o) * 7 - out - Math.abs(wrap(a - s.h)) * 1.5; if (v > sc) { sc = v; best = a; } } return best;
}
function runFoes(dt) {
  for (const s of [...foes]) {
    if (s.sink >= 0) { yard.update(s, dt, ocean, world, fx, cam); if (s.sink > 17) removeFoe(s); continue; }
    const d = dist(s, P), D = s.d, to = Math.atan2(P.x - s.x, P.z - s.z), alive = mode === 'play' && P.sink < 0; if (d > 1500 && !D.boss) { removeFoe(s); continue; }
    if (s.burn > 0) { s.burn -= dt; hurtShip(s, 1.9 * dt, P); if (s.sink >= 0) continue; } s.slow = Math.max(0, s.slow - dt * .012);
    const hostile = alive && (D.boss || (s.kind !== 'merchant' && (s.angry || d < 340 + G.act * 12)) || (s.kind === 'merchant' && s.angry)) && (D.boss || Math.hypot(P.x - isl('port').dock.x, P.z - isl('port').dock.z) > 130); if (hostile && d < 420) battleT = Math.max(battleT, 5);
    let want, sp = D.speed;
    if (hostile && s.kind === 'merchant') { want = to + PI; sp *= 1.05; } else if (hostile) { const R = D.boss ? 125 : 105; if (d > R * 1.75) want = to; else { if (Math.random() < dt * .025) s.side *= -1; const e = clamp((d - R) / R, -1, 1); want = to + s.side * (PI / 2 - e * .85); sp *= .82; } }
    else { if (!s.wp || dist(s, s.wp) < 90) { const w = openWater(0, 0, 200, RADIUS - 250); s.wp = w ? { x: w[0], z: w[1] } : { x: 0, z: 0 }; } want = Math.atan2(s.wp.x - s.x, s.wp.z - s.z); sp *= .72; }
    for (const o of foes) if (o !== s && o.sink < 0 && dist(o, s) < 75) want += clamp(wrap(want - Math.atan2(o.x - s.x, o.z - s.z)), -1, 1) * .9;
    steer(s, avoid(s, want), dt, D.boss ? .8 : 1); const hurtK = .6 + .4 * s.hp / s.max; s.v = damp(s.v, sp * (1 - s.slow) * hurtK, .4, dt); if (world.depthAt(s.x + Math.sin(s.h) * s.L * .5, s.z + Math.cos(s.h) * s.L * .5) < 3.2) { s.v = Math.min(s.v, -1.5); }
    s.rl -= dt; s.rr -= dt; if (hostile && d < D.range) { const rel = wrap(to - s.h), sd = Math.sin(rel) > 0 ? 1 : -1; if (Math.abs(Math.sin(rel)) > .9) { const k = sd > 0 ? 'rl' : 'rr'; if (s[k] <= 0) { s[k] = rand(6.5, 9.5) * (D.boss ? .85 : 1); const t = d / CFG.ballV; broadside(s, sd, P.x + Math.sin(P.h) * P.v * t, P.z + Math.cos(P.h) * P.v * t, D.guns, D.aim, D.dmg); } } }
    yard.update(s, dt, ocean, world, fx, cam);
  }
}
function collide(dt) { // hull against hull and hull against shore
  const pts = s => [-.36, 0, .36].map(k => ({ x: s.x + Math.sin(s.h) * (s.mid + k * s.L), z: s.z + Math.cos(s.h) * (s.mid + k * s.L), r: s.W * .52 })), all = [P, ...foes].filter(s => s.sink < 0);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (dist(a, b) > 60) continue; for (const p of pts(a)) for (const r of pts(b)) { const dx = r.x - p.x, dz = r.z - p.z, d = Math.hypot(dx, dz) || .1, o = p.r + r.r - d; if (o > 0) { const nx = dx / d, nz = dz / d, rv = Math.hypot(Math.sin(a.h) * a.v - Math.sin(b.h) * b.v, Math.cos(a.h) * a.v - Math.cos(b.h) * b.v); a.x -= nx * o * .5; a.z -= nz * o * .5; b.x += nx * o * .5; b.z += nz * o * .5; if (rv > 4 && clock - (a.ram || -9) > 1.6) { a.ram = clock; const q = { x: (p.x + r.x) / 2, y: 2, z: (p.z + r.z) / 2 }; fx.impact(q, 1.6); snd.hit(0); shake = Math.max(shake, .7); a.v *= .45; b.v *= .6; a.kx -= nx * 2; a.kz -= nz * 2; b.kx += nx * 2; b.kz += nz * 2; hurtShip(b, rv * 1.7, a); hurtShip(a, rv * .7, b); } } } }
}

/* ---------- player ---------- */
function runPlayer(dt) {
  if (mode === 'play') { const r = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0); P.rudder = damp(P.rudder, r, 2.2, dt); }
  P.slow = Math.max(0, P.slow - dt * .03); if (P.burn > 0) { P.burn -= dt; hurtShip(P, 1.2 * dt, null); }
  const max = CFG.speed[P.sail] * (1 + G.up.sails * CFG.sailStep) * (1 - P.slow * .6) * (invulPort() ? .75 : 1); P.v = damp(P.v, P.sink >= 0 ? 0 : max, max > P.v ? CFG.accel : .3, dt); P.yaw = P.rudder * CFG.turn * Math.min(1, .22 + P.v / 8); P.h += P.yaw * dt;
  const D = Math.hypot(P.x, P.z); if (D > RADIUS) { const k = (D - RADIUS) * .06; P.kx -= P.x / D * k * dt * 6; P.kz -= P.z / D * k * dt * 6; if (clock - (P.edge || -99) > 14) { P.edge = clock; say('קצה המפה', 'הזרמים כאן דוחפים כל ספינה חזרה'); } }
  for (const k of [.46, 0, -.46]) { const x = P.x + Math.sin(P.h) * (P.mid + k * P.L), z = P.z + Math.cos(P.h) * (P.mid + k * P.L); if (world.depthAt(x, z) < 2.4) { const e = 5, gx = world.heightAt(x + e, z) - world.heightAt(x - e, z), gz = world.heightAt(x, z + e) - world.heightAt(x, z - e), g = Math.hypot(gx, gz) || 1; P.x -= gx / g * 7 * dt; P.z -= gz / g * 7 * dt; if (P.v > 3 && clock - (P.gnd || -9) > 2) { P.gnd = clock; hurtShip(P, P.v * .9, null); snd.hit(0); shake = Math.max(shake, .6); P.v *= .2; say('עלינו על שרטון!', 'סובב את ההגה והתרחק מהחוף'); } P.v = Math.min(P.v, 2); } }
  if (mode === 'play' && P.sink < 0 && battleT < -6 && P.hp < maxHp() * .6) P.hp = Math.min(maxHp() * .6, P.hp + 1.1 * dt);
  P.rl = Math.max(0, P.rl - dt); P.rr = Math.max(0, P.rr - dt); yard.update(P, dt, ocean, world, fx, cam); G.x = P.x; G.z = P.z; G.h = P.h; G.hp = P.hp;
}
const invulPort = () => dist(P, isl('port').dock) < 70;
const fwd = new THREE.Vector3(), aimP = { x: 0, z: 0, side: 1, ok: false, r: 0 };
function aim() {
  fwd.set(0, 0, -1).transformDirection(cam.matrixWorld); const a = Math.atan2(fwd.x, fwd.z), rel = wrap(a - P.h), s = Math.sin(rel); aimP.side = s > 0 ? 1 : -1; aimP.ok = Math.abs(s) > .5; let r = fwd.y < -.012 ? Math.min(CFG.maxR, cam.position.y / -fwd.y) : CFG.maxR, x = cam.position.x + fwd.x * r / Math.hypot(fwd.x, fwd.z), z = cam.position.z + fwd.z * r / Math.hypot(fwd.x, fwd.z);
  let best = null, ba = .13; for (const f of foes) { if (f.sink >= 0) continue; const d = dist(f, P); if (d > CFG.maxR + 25) continue; const e = Math.abs(wrap(Math.atan2(f.x - cam.position.x, f.z - cam.position.z) - a)); if (e < ba + 10 / Math.max(40, d)) { ba = e; best = f; } } aimP.t = best; if (best) { const t = dist(best, P) / CFG.ballV; x = best.x + Math.sin(best.h) * (best.v * t + best.mid); z = best.z + Math.cos(best.h) * (best.v * t + best.mid); }
  let dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1; const c = clamp(d, CFG.minR, CFG.maxR); aimP.x = P.x + dx / d * c; aimP.z = P.z + dz / d * c; aimP.r = c;
}
function fire() {
  if (mode !== 'play' || P.sink >= 0) return; aim(); if (!aimP.ok) { if (clock - (fire.t || -9) > 2) { fire.t = clock; say('', 'כוון את המבט לצד הספינה כדי לירות'); } return; } const k = aimP.side > 0 ? 'rl' : 'rr'; if (P[k] > 0) return; let t = AM[ammo][0]; if (t !== 'round') { if (G.ammo[t] <= 0) { t = 'round'; ammo = 0; } else G.ammo[t]--; } P[k] = reload(); broadside(P, aimP.side, aimP.x, aimP.z, guns(), CFG.spread, CFG.dmg, t);
}
const dm = new THREE.Matrix4();
function drawAim() {
  const on = mode === 'play' && camMode === 0 && P.sink < 0; aim(); const show = on && aimP.ok; aimer.ring.visible = aimer.dots.visible = show; if (!show) return; const rdy = P[aimP.side > 0 ? 'rl' : 'rr'] <= 0; const p = local(P, aimP.side * P.W * .5, 2.35, P.mid), R = Math.hypot(aimP.x - p.x, aimP.z - p.z), v = CFG.ballV, g = CFG.ballG, th = .5 * Math.asin(Math.min(.98, g * R / (v * v))) - Math.atan2(p.y - 1.4, R) * .85, T = R / (v * Math.cos(th)); let n = 0; for (let i = 3; i < 26; i++) { const t = T * i / 26, k = i / 26; const ds = gunSide ? .12 + k * .5 : 1 + k * 2; dm.makeScale(ds, ds, ds); dm.setPosition(p.x + (aimP.x - p.x) * k, p.y + Math.sin(th) * v * t - .5 * g * t * t, p.z + (aimP.z - p.z) * k); aimer.dots.setMatrixAt(n++, dm); } aimer.dots.count = n; aimer.dots.instanceMatrix.needsUpdate = true; aimer.dots.material.opacity = rdy ? .7 : .18; aimer.ring.material.opacity = rdy ? .55 : .15; aimer.ring.material.color.set(aimP.t ? 0xff5a48 : 0xf1e8d6); aimer.ring.position.set(aimP.x, ocean.height(aimP.x, aimP.z) + .8, aimP.z); aimer.ring.scale.setScalar(gunSide ? 4 : 9 + R * .025);
}

/* ---------- camera ---------- */
const cPos = new THREE.Vector3(), cTar = new THREE.Vector3(), sFocus = new THREE.Vector3(), HELM = new THREE.Vector3(0, 7.9, -13.2); let camInit = false, gunSide = 0;
function runCamera(dt) {
  shake *= Math.exp(-dt * 4.5); hurt *= Math.exp(-dt * 1.8); const zoom = view.zoom; let fov = 55;
  if (mode === 'title') { const t = clock * .035 + 2.45; const cx = P.x + Math.sin(P.h + t) * 47, cz = P.z + Math.cos(P.h + t) * 47; cPos.set(cx, Math.max(ocean.height(cx, cz) + 2.2, 4.6 + Math.sin(clock * .11) * 1.5), cz); const wide = innerWidth > innerHeight ? 21 : 0, ry = P.h + t; cTar.set(P.x + Math.cos(ry) * wide, wide ? 13.5 : 4, P.z - Math.sin(ry) * wide); cam.position.copy(cPos); cam.lookAt(cTar); fov = 50; }
  else if (camMode === 1 && P.sink < 0) { local(P, HELM.x, HELM.y, HELM.z, cam.position); const a = view.yaw, p = -view.pitch + .16; cTar.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)).add(cam.position); cam.up.set(-Math.cos(P.h) * -P.roll * .55, 1, Math.sin(P.h) * -P.roll * .55).normalize(); cam.lookAt(cTar); cam.up.set(0, 1, 0); fov = zoom ? 18 : 68; }
  else if (zoom && P.sink < 0 && (aimP.ok || gunSide) && Math.abs(Math.sin(view.yaw - P.h)) > (gunSide ? .3 : .5)) { const sd = Math.sin(view.yaw - P.h) > 0 ? 1 : -1; local(P, sd * (P.W * .5 + 1.1), 6.4, P.mid - 1.5, cPos); if (gunSide === sd) cam.position.lerp(cPos, 1 - Math.exp(-dt * 22)); else cam.position.copy(cPos); gunSide = sd; const p = view.pitch * .55 - .045; cTar.set(Math.sin(view.yaw) * Math.cos(p), -Math.sin(p), Math.cos(view.yaw) * Math.cos(p)).multiplyScalar(60).add(cam.position); cam.lookAt(cTar); fov = 23; camInit = false; }
  else { gunSide = 0; const tall = innerHeight > innerWidth ? 1.35 : 1, d = view.dist * tall * (zoom ? .55 : 1), a = view.yaw, p = view.pitch, oy = 9.5 + P.y * .35; const tx = P.x + Math.sin(P.h) * P.mid, tz = P.z + Math.cos(P.h) * P.mid; const sx = zoom ? Math.cos(a) * -7 : 0, sz = zoom ? -Math.sin(a) * -7 : 0; const wx = tx - Math.sin(a) * Math.cos(p) * d + sx, wz = tz - Math.cos(a) * Math.cos(p) * d + sz; let wy = oy + Math.sin(p) * d; wy = Math.max(wy, ocean.height(wx, wz) + 1.6, world.heightAt(wx, wz) + 2.5);
    cPos.set(wx, wy, wz); if (!camInit) { cam.position.copy(cPos); camInit = true; } const k = 1 - Math.exp(-dt * 14); cam.position.x += (cPos.x - cam.position.x) * k; cam.position.z += (cPos.z - cam.position.z) * k; cam.position.y += (cPos.y - cam.position.y) * (1 - Math.exp(-dt * 5)); const pf = p - .13; cTar.set(Math.sin(a) * Math.cos(pf), -Math.sin(pf), Math.cos(a) * Math.cos(pf)).multiplyScalar(60).add(cam.position); cam.lookAt(cTar); fov = zoom ? 24 : 55 + P.v * .35; }
  if (shake > .005) { cam.position.x += (Math.random() - .5) * shake * .7; cam.position.y += (Math.random() - .5) * shake * .7; cam.rotateZ((Math.random() - .5) * shake * .02); }
  view.fov = damp(view.fov, fov, 8, dt); if (Math.abs(cam.fov - view.fov) > .01) { cam.fov = view.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); gfx.fu.scope.value = damp(gfx.fu.scope.value, zoom && mode === 'play' ? 1 : 0, 10, dt); gfx.fu.hurt.value = hurt; sFocus.set(P.x, 0, P.z);
}

/* ---------- story ---------- */
function goal() { const a = ACTS[G.act]; if (a.isl) { const I = isl(a.isl); return { ...I.anchor, n: I.name }; } if (a.id === 'port') return { ...isl('port').dock, n: 'נמל המלח' }; if (a.id === 'loot') { const l = loot.filter(l => l.keep).sort((x, y) => dist(x, P) - dist(y, P))[0]; return l && { x: l.x, z: l.z, n: 'שלל' }; } if (a.id === 'sink' || a.id === 'hunt') { const f = foes.filter(f => f.sink < 0 && (a.id === 'sink' ? f.kind === 'merchant' : f.d.flag === 'navy')).sort((x, y) => dist(x, P) - dist(y, P))[0]; return f && { x: f.x, z: f.z, n: f.d.name, foe: true }; } if (a.id === 'boss' && boss) return { x: boss.x, z: boss.z, n: '', foe: true }; return null; }
function advance() { G.act = Math.min(G.act + 1, ACTS.length - 1); G.n = 0; hud.act = -1; snd.bell(); const a = ACTS[G.act]; const g = G; setTimeout(() => { if (G === g) say(a.t, a.d, 4600); }, 3200); setMood(); if (a.id === 'dig1') guard('skull'); if (a.id === 'dig2') guard('thunder'); save(); }
function guard(id) { const I = isl(id); for (const [k, o] of id === 'skull' ? [['sloop', 0], ['sloop', 1.1]] : [['galleon', 0], ['sloop', 1.2]]) { const w = openWater(I.anchor.x + Math.cos(I.dig + o) * 130, I.anchor.z + Math.sin(I.dig + o) * 130, 0, 90); if (w) { const s = spawnFoe(k, ...w); s.wp = { x: I.anchor.x, z: I.anchor.z }; } } }
function setMood() { const id = ACTS[G.act].id, m = { loot: 'sunset', sink: 'sunset', dig0: 'day', port: 'day', dig1: 'sunset', hunt: 'night', dig2: 'day', boss: 'storm', free: null }[id]; if (m) { sky.set(m); G.mood = m; } moodT = 0; }
function runStory(dt) {
  if (ACTS[G.act].id === 'free') { moodT += dt; if (moodT > 150) { moodT = 0; const o = ['day', 'sunset', 'night', 'day', 'storm']; free.i = (free.i + 1) % o.length; sky.set(o[free.i]); G.mood = o[free.i]; } }
  if (winT > 0) { if (mode === 'play' && (winT -= dt) <= 0) win(); return; }
  if (ACTS[G.act].id === 'boss' && !boss && mode === 'play' && !foes.some(f => f.d.boss)) { bossT += dt; if (bossT > 9) { bossT = 0; const w = openWater(P.x, P.z, 330, 430, P.h) || openWater(P.x, P.z, 300, 600); if (w) { boss = spawnFoe('boss', ...w, Math.atan2(P.x - w[0], P.z - w[1])); $('#boss').classList.remove('hide'); say('האלמנה השחורה', 'יורדת עליך מתוך הסערה', 5000); snd.horn(); fx.strike(cam); sky.strike(); snd.thunder(700); } } }
  spawnT -= dt; if (spawnT <= 0 && mode === 'play' && ACTS[G.act].id !== 'loot') { spawnT = 7; const act = foes.filter(f => f.sink < 0), id = ACTS[G.act].id; if (id !== 'boss') { const m = act.filter(f => f.kind === 'merchant').length, h = act.length - m, near = id === 'sink' || id === 'hunt'; const w = openWater(P.x, P.z, near ? 330 : 480, near ? 520 : 850, near && Math.random() < .7 ? view.yaw : undefined); if (w) { if (m < 2) spawnFoe('merchant', ...w); else if (h < (G.act < 2 ? 0 : G.act < 5 ? 1 : 2)) spawnFoe(G.act >= 5 && Math.random() < .45 ? 'galleon' : 'sloop', ...w); } } }
  const rain = sky.cur.rain; ocean.sea = damp(ocean.sea, .30 + rain * .85 + (sky.name === 'night' ? .05 : 0), .25, dt); if (rain > .6) { boltT -= dt; if (boltT < 0) { boltT = rand(4, 13); const d = fx.strike(cam); sky.strike(); snd.thunder(d); } }
}
const free = { i: 0 };
function win() { if (mode !== 'play') return; advance(); sky.set('sunset', false, 10); G.mood = 'sunset'; mode = 'pause'; unlock(); panel('end', 'הים שלך', `האלמנה השחורה בקרקעית, ואיתה הפחד. ${G.sunk} ספינות הוטבעו, ${G.gold} מטבעות בסיפון. מהיום שרים עליך בכל נמל.`, 'להמשיך להפליג', () => { mode = 'play'; hideAll(); }); }

/* context action (E) */
function action() {
  if (P.sink >= 0) return null; const port = isl('port'); if (dist(P, port.dock) < 62) return { t: 'היכנס לנמל', h: 0, f: openPort };
  for (const I of ISLANDS) if (I.anchor && !G.dug[I.id] && dist(P, I.anchor) < 58) { const need = ACTS.findIndex(a => a.isl === I.id); if (need > G.act) return { t: 'הצוות עוד לא יודע איפה לחפור כאן', h: -1 }; return P.v > 3.4 ? { t: 'הורד מפרשים כדי לעגון', h: -1 } : { t: 'החזק: לשלוח סירה ולחפור', h: 3.2, f: () => dig(I) }; }
  for (const f of foes) if (f.sink < 0 && !f.d.boss && f.hp / f.max < .4 && dist(f, P) < 48) return { t: `החזק: לפשוט על ${f.d.name}`, h: 2.4, f: () => { snd.sword(); setTimeout(() => snd.sword(), 500); sinkFoe(f, true); } }; return null;
}
let digging = null;
function dig(I) { G.dug[I.id] = 1; digging = { I, t: 0, gold: 450 + ISLANDS.indexOf(I) * 60 }; I.xmark.visible = false; I.chest.visible = true; say('נמצא!', 'התיבה עולה מתוך החול'); }
function runDig(dt) { if (!digging) return; const D = digging, I = D.I; D.t += dt; const k = Math.min(1, D.t / 2.6); I.chest.position.y = I.spot.y - 2.4 + 2.3 * k * k * (3 - 2 * k); if (k < 1 && Math.random() < dt * 30) fx.add({ x: I.spot.x + rand(-2, 2), y: I.spot.y + .4, z: I.spot.z + rand(-2, 2), vy: rand(1, 4), vx: rand(-2, 2), vz: rand(-2, 2), s0: .5, s1: 2, a: .6, life: 1.2, g: 5, r: .75, gC: .62, b: .45 }); if (D.t > 2.6 && I.lid) I.lid.rotation.x = -I.lidDir * Math.min(1.7, (D.t - 2.6) * 1.5); if (D.t > 3.4 && !D.paid) { D.paid = 1; addGold(D.gold); G.ammo.fire += 2; if (ACTS[G.act].isl === I.id) advance(); } if (D.t > 5) digging = null; }

/* ---------- panels ---------- */
const SC = ['title', 'port', 'chart', 'menu', 'end']; function hideAll() { SC.forEach(i => $('#' + i).classList.add('hide')); $('#hud').classList.toggle('hide', mode === 'title'); snd.suspend(false); }
function panel(id, h, p, b, f) { hideAll(); const e = $('#' + id); e.querySelector('h2').textContent = h; e.querySelector('p').textContent = p; $('#bEnd').textContent = b; $('#bEnd').onclick = f; e.classList.remove('hide'); $('#bEnd').focus(); }
// a tap that opens a panel must not also press what appears under the finger
function shield() { document.body.classList.add('gx'); clearTimeout(shield.t); shield.t = setTimeout(() => document.body.classList.remove('gx'), 380); }
function openPort() { shield(); mode = 'port'; P.sail = 0; unlock(); if (ACTS[G.act].id === 'port') advance(); $('#port').classList.remove('hide'); shop(); snd.bell(); }
function shop() {
  $('#pg').textContent = G.gold; const it = [], rep = Math.ceil((maxHp() - P.hp) * CFG.repair); it.push(['תיקון הגוף', rep > 0 ? `${Math.ceil(P.hp)} מתוך ${maxHp()} נקודות` : 'הספינה במצב מושלם', rep, () => { P.hp = maxHp(); P.fires.length = 0; }, rep <= 0]);
  for (const [k, n, d] of [['hull', 'גוף מאלון', `+${CFG.hpStep} נקודות עמידות`], ['guns', 'סיפון תותחים', `+${CFG.gunStep} תותחים בכל צד`], ['sails', 'מפרשי קנבס', '+12% מהירות'], ['reload', 'צוות תותחנים', 'טעינה מהירה ב־15%']]) { const l = G.up[k], c = CFG.price[k][l]; it.push([`${n} – דרגה ${l + 1}`, c ? d : 'שודרג עד הסוף', c, () => { const m = maxHp(); G.up[k]++; if (k === 'hull') P.hp += maxHp() - m; }, !c]); }
  for (const [k, n, d] of [['chain', 'כדורי שרשרת', 'קורעים מפרשים ומאטים. יש לך '], ['fire', 'כדורי תבערה', 'מציתים את הסיפון. יש לך ']]) it.push([`${n} ×${CFG.ammo[k].n}`, d + G.ammo[k], CFG.ammo[k].cost, () => G.ammo[k] += CFG.ammo[k].n, false]);
  $('#shop').replaceChildren(...it.map(([n, d, c, f, off]) => { const e = document.createElement('div'); e.className = 'it'; const b = document.createElement('b'), s = document.createElement('span'), t = document.createElement('button'); b.textContent = n; s.textContent = d; t.textContent = off ? 'אין צורך' : `${c} זהב`; t.disabled = off || G.gold < c; t.onclick = () => { G.gold -= c; f(); snd.coin(); shop(); save(); }; e.append(b, s, t); return e; }));
}
function leavePort() { mode = 'play'; hideAll(); save(); lock(); }
function togglePause(force) { if (mode === 'chart') { mode = 'play'; hideAll(); lock(); return; } if (mode === 'play' || force) { back = mode === 'title' ? 'title' : 'play'; mode = back === 'title' ? 'title' : 'pause'; shield(); unlock(); hideAll(); $('#menu').classList.remove('hide'); $('#menu h2').textContent = back === 'title' ? 'הגדרות' : 'הספינה עוגנת'; if (back !== 'title') snd.suspend(true); save(); } else if (mode === 'pause' && !$('#menu').classList.contains('hide')) resume(); }
let back = 'play'; function resume() { if (back === 'title') { mode = 'title'; hideAll(); $('#title').classList.remove('hide'); return; } mode = 'play'; hideAll(); lock(); }
function save() { if (mode === 'title' || !G) return; store.set('', G); }

let mapBase; const W2M = (x, z, S) => [S / 2 - x / (RADIUS * 2.24) * S, S / 2 - z / (RADIUS * 2.24) * S];
function chartBase() { if (mapBase) return mapBase; const S = 1100, c = mapBase = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (S / 2 - i) / S * RADIUS * 2.24, z = (S / 2 - j) / S * RADIUS * 2.24, h = Math.abs(x) < SIZE / 2 && Math.abs(z) < SIZE / 2 ? world.heightAt(x, z) : -30, hx = world.heightAt(x - 7, z - 7), n = Math.random() * 9 + Math.sin(i * .021 + Math.sin(j * .013) * 3) * 4 + Math.sin(j * .031) * 3; let r = 214, a = 189, b = 143; if (h > 0) { const sh = clamp((h - hx) * 5, -46, 46); r = 172 + sh; a = 140 + sh; b = 92 + sh; if (h < 3) { r = 226; a = 200; b = 150; } } else if (h > -9) { r = 168; a = 168; b = 138; } if (Math.abs(h) < .5) r = a = b = 58; const e = Math.max(Math.abs(i - S / 2), Math.abs(j - S / 2)) / S * 2, v = 1 - Math.pow(e, 7) * .55; const k = (j * S + i) * 4; d[k] = (r - n) * v; d[k + 1] = (a - n) * v; d[k + 2] = (b - n) * v; d[k + 3] = 255; } g.putImageData(im, 0, 0); g.strokeStyle = 'rgba(70,40,20,.22)'; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.beginPath(); g.moveTo(S * .5, S * .5); g.lineTo(S * .5 + Math.cos(a) * 900, S * .5 + Math.sin(a) * 900); g.stroke(); } g.fillStyle = '#3a2113'; g.textAlign = 'center'; g.font = '30px "Suez One",serif'; for (const I of ISLANDS) { const [x, y] = W2M(I.x, I.z, S); g.lineWidth = 5; g.strokeStyle = 'rgba(222,198,152,.85)'; const t = y + I.R / (RADIUS * 2.24) * S + 34; g.strokeText(I.name, x, t); g.fillText(I.name, x, t); } return c; }
function boat(g, x, y, h, s, c) { g.save(); g.translate(x, y); g.rotate(-h); g.fillStyle = c; g.strokeStyle = '#fff3dc'; g.lineWidth = s * .16; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * .7, 0, s * .45, s * .8); g.lineTo(-s * .45, s * .8); g.quadraticCurveTo(-s * .7, 0, 0, -s); g.fill(); g.stroke(); g.restore(); }
function drawChart() { const c = $('#chart canvas'), g = c.getContext('2d'), S = c.width; g.drawImage(chartBase(), 0, 0); const o = goal(); for (const I of ISLANDS) if (I.spot && (G.dug[I.id] || ACTS.findIndex(a => a.isl === I.id) <= G.act)) { const [x, y] = W2M(I.spot.x, I.spot.z, S); g.strokeStyle = G.dug[I.id] ? '#7d6a50' : '#9c1f16'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 11, y - 11); g.lineTo(x + 11, y + 11); g.moveTo(x + 11, y - 11); g.lineTo(x - 11, y + 11); g.stroke(); } for (const f of foes) if (f.sink < 0) { const [x, y] = W2M(f.x, f.z, S); boat(g, x, y, f.h, 11, f.kind === 'merchant' ? '#6b5a3c' : '#8c1b14'); } if (o) { const [x, y] = W2M(o.x, o.z, S); g.strokeStyle = '#9c1f16'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 24, 0, 7); g.stroke(); } const [x, y] = W2M(P.x, P.z, S); boat(g, x, y, P.h, 19, '#17110d'); }

/* ---------- HUD ---------- */
const hud = { act: -1, el: null };
function say(h, p, ms = 3000) { const t = $('#toast'); t.querySelector('h2').textContent = h; t.querySelector('p').textContent = p; t.style.opacity = 1; clearTimeout(say.t); say.t = setTimeout(() => t.style.opacity = 0, ms); }
const pv = new THREE.Vector3(); function mark(el, x, y, z, keep) { pv.set(x, y, z).project(cam); const beh = pv.z > 1; let sx = (pv.x * .5 + .5) * innerWidth, sy = (-pv.y * .5 + .5) * innerHeight; if (keep) { if (beh) { sx = innerWidth - sx; sy = innerHeight * .6; } sx = clamp(beh ? (sx < innerWidth / 2 ? 0 : innerWidth) : sx, 60, innerWidth - (touch ? 150 : 60)); sy = clamp(sy, 120, innerHeight - 220); } else if (beh || Math.abs(pv.x) > 1.1) { el.classList.add('hide'); return; } el.classList.remove('hide'); el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%)`; }
const setT = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function runHud() {
  if (mode === 'title') return; const o = goal(), a = ACTS[G.act]; if (hud.act !== G.act) { hud.act = G.act; setT($('#obj h3'), a.t); } setT($('#obj p'), a.d + (a.id === 'loot' ? ` (${G.n}/3)` : a.id === 'hunt' ? ` (${G.n}/2)` : '')); setT($('#gold strong'), G.gold.toLocaleString('en-US'));
  setT($('#hpn'), `${Math.ceil(P.hp)}`); $('#hpb').style.width = P.hp / maxHp() * 100 + '%'; setT($('#spd'), `${(P.v * 1.94 * .6).toFixed(0)} קשר`); document.querySelectorAll('#sails i').forEach((e, i) => e.classList.toggle('on', i < P.sail)); const R = reload(); $('#gL i').style.width = (1 - P.rl / R) * 100 + '%'; $('#gR i').style.width = (1 - P.rr / R) * 100 + '%'; $('#gL').classList.toggle('act', aimP.ok && aimP.side > 0); $('#gR').classList.toggle('act', aimP.ok && aimP.side < 0);
  if (!hud.am) { hud.am = AM.map(([k, n]) => { const s = document.createElement('span'); $('#ammo').append(s); return s; }); } AM.forEach(([k, n], i) => { setT(hud.am[i], n + (k === 'round' ? '' : ' ' + G.ammo[k])); hud.am[i].classList.toggle('on', i === ammo); });
  hud.el ||= (() => { const e = document.createElement('div'); e.className = 'mk o'; $('#marks').append(e); return e; })(); if (o && mode === 'play') { setT(hud.el, `${o.n} ${Math.round(dist(o, P) / 10) * 10} מ׳`); mark(hud.el, o.x, o.foe ? 44 : 12, o.z, true); } else hud.el.classList.add('hide');
  for (const f of foes) { const d = dist(f, P); if (f.sink >= 0 || d > 650 || f.d.boss || mode !== 'play' || (o && o.foe && Math.hypot(o.x - f.x, o.z - f.z) < 1 && d > 330)) f.el.classList.add('hide'); else { mark(f.el, f.x, f.top + 5, f.z); f.el.querySelector('i').style.width = f.hp / f.max * 100 + '%'; } } if (boss) $('#boss i').style.width = boss.hp / boss.max * 100 + '%';
  const ac = mode === 'play' ? action() : null, e = $('#act'); e.classList.toggle('hide', !ac); hud.ac = ac; if (ac) setT(e.firstElementChild, ac.t + (ac.h < 0 || touch ? '' : '  [E]')); e.lastElementChild.style.width = ac && ac.h > 0 ? clamp(hold / ac.h, 0, 1) * 100 + '%' : 0;
  // compass
  const c = $('#comp'), g = c.getContext('2d'), dp = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== (w * dp | 0)) { c.width = w * dp | 0; c.height = h * dp | 0; } g.setTransform(dp, 0, 0, dp, 0, 0); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 5; const fw = view.yaw, X = b => w / 2 - wrap(b - fw) / 1.75 * w / 2, al = x => clamp(1.25 - Math.abs(x - w / 2) / (w / 2) * 1.25, 0, 1); for (let i = 0; i < 24; i++) { const b = i / 24 * 2 * PI, x = X(b); if (Math.abs(wrap(b - fw)) > 1.75) continue; g.globalAlpha = al(x); g.fillStyle = '#f1e8d6'; if (i % 6 === 0) { g.font = '20px "Suez One"'; g.fillText(['צ', 'מע', 'ד', 'מז'][i / 6], x, 20); } else g.fillRect(x - .75, i % 3 ? 9 : 6, 1.5, i % 3 ? 6 : 12); } const mk = (p, col, s) => { const b = Math.atan2(p.x - P.x, p.z - P.z); if (Math.abs(wrap(b - fw)) > 1.75) return; const x = X(b); g.globalAlpha = Math.max(.35, al(x)); g.fillStyle = col; g.beginPath(); g.moveTo(x, 28); g.lineTo(x + s, 28 + s); g.lineTo(x, 28 + 2 * s); g.lineTo(x - s, 28 + s); g.fill(); }; for (const f of foes) if (f.sink < 0 && dist(f, P) < 900) mk(f, f.kind === 'merchant' ? '#d8c69a' : '#d2473c', 4); if (o) mk(o, '#ff3b2b', 7); g.globalAlpha = 1;
  // round chart
  const m = $('#mini').getContext('2d'), S = 296, sc = 1.35; m.save(); m.clearRect(0, 0, S, S); m.beginPath(); m.arc(S / 2, S / 2, S / 2, 0, 7); m.clip(); m.translate(S / 2, S / 2); m.rotate(view.yaw); const [bx, by] = W2M(P.x, P.z, 1100); m.scale(sc, sc); m.drawImage(chartBase(), -bx, -by); for (const f of foes) if (f.sink < 0) { const [x, y] = W2M(f.x, f.z, 1100); boat(m, x - bx, y - by, f.h, 7, f.kind === 'merchant' ? '#6b5a3c' : '#a11a12'); } for (const l of loot) { const [x, y] = W2M(l.x, l.z, 1100); m.fillStyle = '#8a5a10'; m.fillRect(x - bx - 2, y - by - 2, 4, 4); } if (o) { const [x, y] = W2M(o.x, o.z, 1100); let ox = x - bx, oy = y - by; const r = Math.hypot(ox, oy), mr = S / 2 / sc - 9; if (r > mr) { ox *= mr / r; oy *= mr / r; } m.fillStyle = '#b4251c'; m.strokeStyle = '#fff3dc'; m.lineWidth = 2; m.beginPath(); m.arc(ox, oy, 6, 0, 7); m.fill(); m.stroke(); } boat(m, 0, 0, P.h, 11, '#17110d'); m.restore();
}

/* ---------- input ---------- */
const cv = $('#c'); let locked = false, drag = null, noLock = false, lockOk = false, lockBad = 0; const lockFail = () => { if (!lockOk && ++lockBad > 2) noLock = true; };
function lock() { if (touch || noLock) return; try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(e => { if (/sandbox/i.test(e.message)) noLock = true; }); } catch { lockFail(); } }
function unlock() { if (document.pointerLockElement) document.exitPointerLock(); for (const k in keys) keys[k] = false; view.zoom = 0; }
document.addEventListener('pointerlockerror', lockFail); document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (locked) lockOk = true; if (was && !locked && mode === 'play') togglePause(); });
function turn(dx, dy, k = 1) { const s = .0021 * k * opt.sens * (view.zoom ? .38 : 1); view.yaw = wrap(view.yaw - dx * s); view.pitch = clamp(view.pitch + dy * s * .8, -.12, 1.15); }
addEventListener('mousemove', e => { if (mode !== 'play') return; if (locked) turn(e.movementX, e.movementY); else if (drag && !touch) { turn(e.clientX - drag.x, e.clientY - drag.y, 1.5); drag.m += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; } });
cv.addEventListener('mousedown', e => { if (touch || mode !== 'play') return; snd.start(); if (e.button === 2) { view.zoom = 1; return; } if (e.button) return; if (locked) fire(); else if (!noLock) lock(); if (!locked) drag = { x: e.clientX, y: e.clientY, m: 0 }; });
addEventListener('mouseup', e => { if (e.button === 2) view.zoom = 0; else if (drag) { if (drag.m < 6 && noLock) fire(); drag = null; } }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (mode === 'play') view.dist = clamp(view.dist * (1 + Math.sign(e.deltaY) * .08), 28, 95); }, { passive: true });
const tl = {}; cv.addEventListener('touchstart', e => { for (const t of e.changedTouches) tl[t.identifier] = { x: t.clientX, y: t.clientY }; }, { passive: true }); cv.addEventListener('touchmove', e => { for (const t of e.changedTouches) { const o = tl[t.identifier]; if (o && mode === 'play') { turn(t.clientX - o.x, t.clientY - o.y, 2.6); o.x = t.clientX; o.y = t.clientY; } } }, { passive: true }); for (const n of ['touchend', 'touchcancel']) cv.addEventListener(n, e => { for (const t of e.changedTouches) delete tl[t.identifier]; });
function press(c) {
  if (c === 'KeyP' || c === 'Escape') { if (mode === 'port') leavePort(); else if (['play', 'pause', 'chart'].includes(mode)) togglePause(); else if (mode === 'title' && !$('#menu').classList.contains('hide')) resume(); return; }
  if (c === 'KeyM') { if (mode === 'play') { shield(); mode = 'chart'; drawChart(); $('#chart').classList.remove('hide'); unlock(); } else if (mode === 'chart') togglePause(); return; } if (mode !== 'play') return;
  if (c === 'KeyW' || c === 'ArrowUp') { P.sail = Math.min(3, P.sail + 1); snd.creak(); } else if (c === 'KeyS' || c === 'ArrowDown') { P.sail = Math.max(0, P.sail - 1); snd.creak(); } else if (c === 'Space') fire(); else if (c === 'KeyC') camMode ^= 1; else if (c === 'KeyF') view.zoom ^= 1; else if (c === 'KeyQ') ammo = (ammo + 1) % 3; else if (/^Digit[123]$/.test(c)) ammo = +c[5] - 1; else if (c === 'KeyE' && hud.ac && hud.ac.h === 0) hud.ac.f();
}
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const btn = document.activeElement && document.activeElement.tagName === 'BUTTON'; if (/^(Arrow|Space)/.test(e.code) && !(btn && mode !== 'play')) e.preventDefault(); if (!e.repeat) { keys[e.code] = true; press(e.code); } }); addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && ready) togglePause(); });
document.querySelectorAll('#touch button').forEach(b => { const k = b.dataset.k, p = b.dataset.p; b.addEventListener('pointerdown', e => { e.preventDefault(); if (k) keys[k] = true; press(k || p); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (k) keys[k] = false; }); }); $('#act').addEventListener('pointerdown', () => { keys.KeyE = true; press('KeyE'); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('#act').addEventListener(n, () => keys.KeyE = false); $('#chart').addEventListener('click', () => mode === 'chart' && togglePause());
function begin(s) { G = s; P.fires.length = 0; P.sink = -1; P.slow = P.burn = P.rl = P.rr = 0; shots.length = 0; winT = bossT = 0; boss = null; digging = null; $('#boss').classList.add('hide'); P.hp = G.hp ?? maxHp(); snd.start(); for (const f of [...foes]) removeFoe(f); for (const l of loot) gfx.scene.remove(l.g); loot = []; fx.balls.length = 0; place(P, G.x, G.z, G.h); P.sail = 1; battleT = 0; view.zoom = 0; view.yaw = P.h; view.pitch = .15; for (const I of ISLANDS) if (I.chest) { I.chest.visible = !!G.dug[I.id]; I.xmark.visible = !G.dug[I.id]; if (I.lid) I.lid.rotation.x = 0; if (G.dug[I.id]) { I.chest.position.y = I.spot.y - .1; if (I.lid) I.lid.rotation.x = -1.7 * I.lidDir; } } sky.set(G.mood || 'sunset'); setMood(); if (ACTS[G.act].id === 'loot') [[95, .1], [165, -.32], [245, .06]].forEach(([r, a], i) => { dropLoot(P.x + Math.sin(P.h + a) * r, P.z + Math.cos(P.h + a) * r, 40, i === 2); loot[i].keep = true; }); if (ACTS[G.act].id === 'dig1') guard('skull'); if (ACTS[G.act].id === 'dig2') guard('thunder'); mode = 'play'; camInit = false; hud.act = -1; hideAll(); invul = 3; spawnT = 2; lock(); say(ACTS[G.act].t, ACTS[G.act].d, 4600); cv.focus(); }
$('#bNew').onclick = () => begin(fresh()); $('#bCont').onclick = () => begin({ ...fresh(), ...store.get('') }); $('#bSet').onclick = () => togglePause(true); $('#bRes').onclick = resume; $('#bLeave').onclick = leavePort; $('#bSnd').onclick = e => e.target.textContent = snd.toggle() ? 'פועל' : 'כבוי'; 
function setQuality(n) { // live: no reload, nothing in the game state is touched
  if (!QUALITY[n] || n === qName) return; qName = n; Object.assign(q, QUALITY[n]); if (touch) q.skyW = 2048; store.set('-q', n);
  gfx.applyQuality(); sky.applyQuality(); ocean.u.skyLod.value = sky.lod; ocean.applyQuality(); fx.applyQuality(); world.applyQuality(); ocean.update(0, cam); fxTick(0); for (const s of [P, ...foes]) yard.detail(s, !q.lowModels && (s.me || dist(s, cam.position) < 95)); markQ();
}
function markQ() { document.querySelectorAll('#bQ button').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === qName)); }
document.querySelectorAll('#bQ button').forEach(b => { b.textContent = QN[b.dataset.q]; b.onclick = () => setQuality(b.dataset.q); }); markQ();
const opt = { vol: .85, sens: 1, ...store.get('-opt') }; for (const [id, k] of [['#oVol', 'vol'], ['#oSens', 'sens']]) { const e = $(id); e.value = opt[k]; e.oninput = () => { opt[k] = +e.value; store.set('-opt', opt); snd.volume(opt.vol); }; } snd.volume(opt.vol);

/* ---------- loop ---------- */
function step(dt) {
  clock += dt; yard.time.value += dt; if (invul > 0) invul -= dt; battleT -= dt; ocean.update(dt, cam); runPlayer(dt); runFoes(dt); if (mode !== 'title') collide(dt); runShots(dt); runBalls(dt); runLoot(dt); runDig(dt); runCamera(dt); if (mode !== 'title') runStory(dt); if (mode === 'play') drawAim(); else aimer.ring.visible = aimer.dots.visible = false;
  if (keys.KeyE && hud.ac && hud.ac.h > 0) { hold += dt; if (hold >= hud.ac.h) { hold = 0; keys.KeyE = false; hud.ac.f(); } } else hold = 0;
  sky.update(dt, sFocus); const u = ocean.u; u.sunCol.value.copy(sky.cur.sun).multiplyScalar(sky.cur.si); u.fogD.value = sky.cur.fog; u.flash.value = sky.flashNow; u.rain.value = sky.cur.rain; world.update(dt, cam, sky.cur.gain < .2 ? 1 : sky.cur.rain * .5); for (const p of world.flames) if (Math.hypot(p.x - cam.position.x, p.z - cam.position.z) < 260) fx.torch(p, dt);
  for (const l of flash) l.intensity *= Math.exp(-dt * 9); u.lights.value.forEach((v, i) => { const l = flash[i]; if (l) v.set(l.position.x, l.position.y, l.position.z, Math.min(5, l.intensity * .02)); else { const f = [P, ...foes].filter(s => s.fires.length)[i - 2]; f ? v.set(f.x, 7, f.z, 1.1 + Math.random() * .5) : v.set(0, 0, 0, 0); } });
  fxTick(dt); gfx.fu.wet.value = sky.cur.rain * (camMode === 1 ? 1 : .7);
  for (const m of mixers) m.update(dt); gulls.position.set(P.x + Math.sin(clock * .11) * 26, 27 + Math.sin(clock * .3) * 3, P.z + Math.cos(clock * .11) * 26); gulls.rotation.y = clock * .11 + 1.57; gulls.visible = sky.cur.rain < .5; const sa = clock * .16, sr = 34 + Math.sin(clock * .07) * 9; shark.position.set(P.x + Math.sin(sa) * sr, 0, P.z + Math.cos(sa) * sr); shark.position.y = ocean.height(shark.position.x, shark.position.z) - .72 - Math.max(0, Math.sin(clock * .19)) * 1.5; shark.rotation.y = sa + PI / 2; shark.visible = world.depthAt(shark.position.x, shark.position.z) > 6 && P.v < 9;
}
const fxTick = dt => fx.update(dt, cam, [P, ...foes].filter(s => s.sink < 3).map(s => yard.hull(s)), sky.cur.rain);
let last = 0, ready = false, manual = false;
function frame(t) { requestAnimationFrame(frame); if (!ready || manual) return; const ms = t - last; last = t; const dt = Math.min(.05, Math.max(.001, ms / 1000)); const go = mode === 'play' || mode === 'title' || mode === 'dead'; if (go) step(dt); else if (document.hidden) return; runHud(); snd.update(dt, { sea: ocean.sea, speed: P.v, rain: sky.cur.rain, battle: battleT > 0 && mode === 'play' }); if (go) gfx.adapt(ms); gfx.render(go ? dt : 0, sky, ocean); if (t - lastSave > 8000 && mode === 'play') { lastSave = t; save(); } }

(async () => {
  try {
    const A = await load(); $('#lt').textContent = 'מותחים חבלים ומרימים עוגן…'; await new Promise(r => setTimeout(r, 40)); build(A); G = fresh(); P.hp = maxHp(); P.sail = 2; P.furl.value = 0; P.sailS = 2; P.v = 6; place(P, 0, 0, -.55); P.v = 7;
    ready = true; for (let i = 0; i < 3; i++) step(.03); fx.explode(new THREE.Vector3(0, -80, 0)); fx.ball({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, o: P, t: 8.9, dmg: 0 }); fx.rain.visible = true; aimer.ring.visible = aimer.dots.visible = true; gfx.render(.016, sky, ocean); $('#bar i').style.width = '100%';
    if (store.get('') && store.get('').act !== undefined) $('#bCont').classList.remove('hide'); $('#title').classList.remove('hide'); $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 950); last = performance.now(); requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('#lt').textContent = /webgl/i.test(e.message) ? 'הדפדפן הזה לא מצליח להפעיל WebGL 2. נסה Chrome, Edge, Firefox או Safari מעודכן, עם האצת חומרה פעילה.' : 'הטעינה נכשלה: ' + e.message + '. רענן את הדף כדי לנסות שוב.'; }
})();

// hook for scripted checks
window.game = { get G() { return G; }, get P() { return P; }, get foes() { return foes; }, get loot() { return loot; }, get mode() { return mode; }, get sky() { return sky; }, get gfx() { return gfx; }, get ocean() { return ocean; }, get world() { return world; }, get cam() { return cam; }, get fx() { return fx; }, get hud() { return hud; }, get boss() { return boss; }, get q() { return qName; }, setQuality, get ready() { return ready; }, view, keys, press, begin, fresh, fire, step, spawnFoe, ISLANDS, HELM, manual(v) { manual = v; }, tick(n, dt = .033) { for (let i = 0; i < n; i++) step(dt); runHud(); gfx.render(dt, sky, ocean); }, cam1(v) { camMode = v; } };
