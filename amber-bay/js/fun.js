// Things to do for the joy of it: stunt ramps, skill bonuses, slow time, amber stones, the cash van, a thief on the run. Nothing here is a mission.
import * as T from 'three';
import { G, U, clamp, lerp, damp, TAU, sstep, angDiff, tex } from './core.js';
import * as L from './layout.js';
import { world, addBox, resolveCircle, inside, raycast } from './world.js';
import { lampHook } from './materials.js';
import { cars, SPEC } from './vehicles.js';
import { people, Ped } from './people.js';
import { spawnOn, T_ } from './traffic.js';
import { nearEdges, police, crime } from './police.js';
import { inv, drop } from './loot.js';
import { W } from './weapons.js';
import { fx, puff } from './fx.js';
import { sfx } from './audio.js';
import { jail } from './prison.js';
import { deliver } from './shops.js';
export const fun = { ts: 1, slow: false, focus: 1, combo: 0, ct: 0, jump: null, van: null, thief: null, ramps: [], stones: [], got: new Set(), done: new Set(), feed: null, say: null, onBonus: null, onStone: null };
export const funDump = () => ({ st: [...fun.got], rp: [...fun.done] });
export function funLoad(v) { fun.got = new Set((Array.isArray(v?.st) ? v.st : []).filter(i => i >= 0 && i < fun.stones.length)); fun.done = new Set((Array.isArray(v?.rp) ? v.rp : []).filter(i => i >= 0 && i < fun.ramps.length)); fun.focus = 1; fun.slow = false; fun.ts = 1; fun.combo = 0; dirty = true; }
let scene, gem, dirty = true; const _o = new T.Object3D(), RL = 9, RW = 4.6, RH = 2;
const rise = t => RH * Math.pow(clamp(t, 0, 1), 1.3);
// ---------- ramps: wooden kickers on a steel frame, wherever there is room to run up and to land
function site(x, z, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw), q = {}; let last = null; const y0 = L.ground(x - s * RL / 2, z - c * RL / 2).y; if (y0 < .5) return null;
  for (let k = -34; k <= 58; k += 2) { const px = x + s * k, pz = z + c * k, g = L.ground(px, pz); if (g.y < .25 || g.type === 'water' || g.type === 'wood' || g.type === 'floor') return null; if (last !== null && Math.abs(g.y - last) > (k < 6 ? .34 : .8)) return null; last = g.y; if (Math.abs(k) < 6 && Math.abs(g.y - y0) > .3) return null; q.x = px; q.z = pz; if (resolveCircle(q, k < 8 ? 2.7 : 2.1, g.y + .35)) return null; }
  return { x, z, yaw, y: y0 };
}
function rampGeo() {
  const P = [], N = [], UV = [], I = [], n = 12, grp = []; const quad = (a, b, c, d, u, v) => { const i = P.length / 3, e = new T.Vector3().subVectors(b, a), f = new T.Vector3().subVectors(d, a), m = e.cross(f).normalize(); for (const [p, x, y] of [[a, 0, 0], [b, u, 0], [c, u, v], [d, 0, v]]) { P.push(p.x, p.y, p.z); N.push(m.x, m.y, m.z); UV.push(x, y); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }, V = (x, y, z) => new T.Vector3(x, y, z), hw = RW / 2;
  const slab = (x0, x1, y0, y1, z0, z1, k = 1) => { const a = [V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), V(x0, y1, z0), V(x1, y1, z0), V(x1, y1, z1), V(x0, y1, z1)]; for (const f of [[4, 7, 6, 5], [0, 1, 2, 3], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]]) quad(...f.map(i => a[i]), k, k); };
  // boards: one plank every 28 cm, each a little proud of the next
  for (let k = 0, m = 32; k < m; k++) { const t0 = k / m, t1 = (k + .93) / m, z0 = -RL / 2 + t0 * RL, z1 = -RL / 2 + t1 * RL, y0 = rise(t0) + .012 * (k % 3), y1 = rise(t1) + .012 * (k % 3), u0 = k * .37 % 1; const a = V(-hw, y0, z0), b = V(-hw, y1, z1), c = V(hw, y1, z1), d = V(hw, y0, z0), i = P.length / 3; quad(a, b, c, d, 1, 1); for (let j = 0; j < 4; j++) { UV[(i + j) * 2] = u0 + (j === 1 || j === 2 ? .16 : 0); UV[(i + j) * 2 + 1] = j > 1 ? 2.2 : 0; } const lo = V(0, -.05, 0); quad(b, b.clone().add(lo), c.clone().add(lo), c, .1, 1); quad(a.clone().add(lo), b.clone().add(lo), b, a, .1, .1); quad(d, c, c.clone().add(lo), d.clone().add(lo), .1, .1); }
  grp.push(I.length); // steel: posts, cross braces, side rails
  for (let k = 1; k <= 4; k++) { const t = k / 4, z = -RL / 2 + t * RL - .12, h = rise(t) - .06; for (const s of [-1, 1]) slab(s * (hw - .12) - .05, s * (hw - .12) + .05, -1.2, h, z - .05, z + .05); slab(-hw + .1, hw - .1, h - .12, h - .02, z - .04, z + .04); slab(-hw + .1, hw - .1, h * .35, h * .35 + .07, z - .03, z + .03); }
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, z0 = -RL / 2 + t0 * RL, z1 = -RL / 2 + t1 * RL, x = s * (hw + .03), y0 = rise(t0), y1 = rise(t1), a = V(x, y0 - .16, z0), b = V(x, y1 - .16, z1), c = V(x, y1 + .05, z1), d = V(x, y0 + .05, z0); s > 0 ? quad(b, a, d, c, 1, 1) : quad(a, b, c, d, 1, 1); }
  grp.push(I.length); // striped board across the lip
  { const y = RH, z = RL / 2 + .02; quad(V(hw, y - .42, z), V(hw, y - .02, z), V(-hw, y - .02, z), V(-hw, y - .42, z), 1, 1); const i = UV.length - 8; [0, 0, 0, 1, 4, 1, 4, 0].forEach((v, k) => UV[i + k] = v); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); let a = 0; [...grp, I.length].forEach((e, k) => { g.addGroup(a, e - a, k); a = e; }); return g;
}
function initRamps() {
  const cand = []; for (let x = -470; x < 520; x += 46) for (const [d, a] of [[-26, Math.PI / 2], [-34, -Math.PI / 2]]) cand.push(['b', x, L.coastS(x) + d, a]);
  for (const id of L.parks) { const [i, j] = id.split(',').map(Number), q = L.blockRect(i, j); for (const [u, v] of [[.5, .5], [.35, .3], [.65, .7]]) { const [x, z] = L.warp(lerp(q[0], q[1], u), lerp(q[2], q[3], v)); for (let k = 0; k < 8; k++) cand.push(['p', x, z, k * TAU / 8]); } }
  for (const r of L.roads) for (let q = r.from + 12; q < r.to - 12; q += 9) for (const s of [-1, 1]) for (const d of [13, 20]) { const x = r.pts[q][0] + r.nx[q] * d * s, z = r.pts[q][1] + r.nz[q] * d * s, a = Math.atan2(r.nz[q], -r.nx[q]); cand.push(['r', x, z, a], ['r', x, z, a + Math.PI]); }
  { const P = L.PORT; for (let x = P.x0 + 12; x < P.x1; x += 14) for (let z = P.z0 + 10; z < P.z1; z += 12) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) cand.push(['q', x, z, a]); } for (let k = 0; k < 90; k++) { const a = k * 2.4, d = 560 + k * 5; cand.push(['f', Math.sin(a) * d, Math.cos(a) * d * .8, a * 3.1]); }
  const most = { b: 3, p: 3, r: 5, q: 2, f: 3 }, n = {}; for (const [k, x, z, a] of cand) { if ((n[k] || 0) >= most[k] || fun.ramps.some(q => Math.hypot(q.x - x, q.z - z) < 150)) continue; const s = site(x, z, a); if (!s) continue; n[k] = (n[k] || 0) + 1; fun.ramps.push(s); }
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#e9b321'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#17181a'; for (let i = -1; i < 5; i++) { g.beginPath(); g.moveTo(i * 32, 32); g.lineTo(i * 32 + 16, 32); g.lineTo(i * 32 + 48, 0); g.lineTo(i * 32 + 32, 0); g.fill(); } const st = new T.CanvasTexture(c); st.colorSpace = T.SRGBColorSpace; st.wrapS = T.RepeatWrapping;
  const geo = rampGeo(), M = [lampHook(new T.MeshStandardMaterial({ map: tex('planks', { srgb: true }), normalMap: tex('planks_n'), roughness: .82, side: T.DoubleSide })), lampHook(new T.MeshStandardMaterial({ color: 0x8b2f1c, roughness: .5, metalness: .55, side: T.DoubleSide })), lampHook(new T.MeshStandardMaterial({ map: st, roughness: .6, side: T.DoubleSide }))];
  fun.ramps.forEach((r, i) => { const m = new T.Mesh(geo, M); m.position.set(r.x, r.y - .02, r.z); m.rotation.y = r.yaw; m.castShadow = m.receiveShadow = true; scene.add(m); r.i = i; const s = Math.sin(r.yaw), k = Math.cos(r.yaw); r.p = { x: r.x, z: r.z, c: k, s, hx: RW / 2, hz: RL / 2, top: r.y, type: 'walk', rise: b => r.y + rise((b + RL / 2) / RL) }; L.platforms.push(r.p);
    for (const [t, w] of [[.82, .14], [.96, .06]]) { const b = (t - .5) * RL; addBox(r.x + s * b, r.z + k * b, RW / 2 - .1, w * RL / 2, r.yaw, r.y + rise(t - w / 2) - 1.02, r.y - 2, { ramp: 1, s, c: k }); } });
}
// ---------- amber stones, hidden all over the island
function initStones() {
  const C = [], add = (x, z, y) => C.push([x, z, y]); for (const [x, y, z] of world.pads) add(x + 3, z - 3, y + 1); for (const r of L.roads) for (const f of [.12, .32, .52, .72, .9]) { const q = Math.round(lerp(r.from, r.to, f)); if (r.pts[q]) add(r.pts[q][0] + r.nx[q] * 22 * (f > .5 ? -1 : 1), r.pts[q][1] + r.nz[q] * 22 * (f > .5 ? -1 : 1)); }
  for (const id of L.parks) { const [i, j] = id.split(',').map(Number), q = L.blockRect(i, j); add(...L.warp(lerp(q[0], q[1], .28), lerp(q[2], q[3], .7))); } for (const x of [-455, -300, -120, 75, 210, 390, 500]) add(x, L.coastS(x) - 12); add(-20, L.coastS(-20) + 80); add(300, L.coastS(300) + 40); { const P = L.PORT; add(P.x0 + 20, P.z0 + 20); add(P.x1 - 18, P.z1 - 18); add((P.x0 + P.x1) / 2, P.z1 - 6); } add(L.PRISON.x + L.PRISON.hx + 14, L.PRISON.z - 20);
  const H = world.hang.filter(h => h.k !== 'stall'); for (let i = 7; i < H.length; i += Math.max(1, H.length / 15 | 0)) add(H[i].x + 1.6, H[i].z + 1.2);
  for (const [x, z, y] of C) { if (fun.stones.length >= 40) break; const q = { x, z }, g0 = L.ground(x, z, y); if (g0.y < .4) continue; resolveCircle(q, .8, g0.y + .4); const g = L.ground(q.x, q.z, y ?? g0.y + 1.5); if (g.y < .4 || inside(q.x, g.y + .5, q.z, .35) || fun.stones.some(s => Math.hypot(s.x - q.x, s.z - q.z) < 40)) continue; fun.stones.push({ x: q.x, z: q.z, y: g.y + .75 }); }
  const g = new T.IcosahedronGeometry(.23, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .16 * Math.sin(x * 31 + y * 17) * Math.cos(z * 23); p.setXYZ(i, x * k * .86, y * k * 1.35, z * k * .78); } g.computeVertexNormals();
  gem = new T.InstancedMesh(g, new T.MeshPhysicalMaterial({ color: 0xff8a14, emissive: 0xc24a00, emissiveIntensity: .9, roughness: .12, clearcoat: 1, flatShading: true }), Math.max(1, fun.stones.length)); gem.frustumCulled = false; gem.castShadow = true; scene.add(gem);
}
export function initFun(sc) { scene = sc; initRamps(); initStones(); }
// ---------- skill bonuses
const NAMES = { drift: 'דריפט', near: 'כמעט תאונה', air: 'קפיצה', ramp: 'קפיצת פעלולים', kill: 'רצף', head: 'פגיעה בראש', win: 'ניצחון בקרב' };
export function bonus(k, n, note = '') {
  fun.combo = fun.ct > 0 ? Math.min(9, fun.combo + 1) : 1; fun.ct = 7; const m = 1 + Math.min(4, fun.combo - 1) * .5, c = Math.round(n * m); inv.cash += c; inv.stats.earned += c; fun.focus = Math.min(1, fun.focus + .1); if (nit) nit.nt = Math.min(1, (nit.nt ?? 1) + .2); sfx('pick'); fun.onBonus?.(NAMES[k] + note, c, m); return c;
}
let nit = null, dr = 0, dg = 0, air = 0, a0 = null, crash = 0, kills = 0, kt = 0; const pend = [];
export function onCrash(v) { if (v > 3) { crash = .5; dr = 0; pend.length = 0; fun.combo = 0; } }
export function onKill(head) { kills = kt > 0 ? kills + 1 : 1; kt = 5; fun.focus = Math.min(1, fun.focus + .08); if (head) bonus('head', 15); if (kills > 1) bonus('kill', 10 * kills, ` של ${kills}`); }
function skills(dt, P, veh) {
  fun.ct -= dt; kt -= dt; crash -= dt; if (fun.ct <= 0) fun.combo = 0; const c = veh?.kind === 'car' && !veh.blown && !veh.sunk ? veh : null; nit = c?.nitro ? c : null; fun.drift = 0;
  if (!c) { dr = 0; air = 0; a0 = null; fun.jump = null; pend.length = 0; return; }
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), vf = c.vx * s + c.vz * k, vl = c.vx * k - c.vz * s, v = Math.hypot(vf, vl);
  if (!c.air && v > 7 && vf > 3 && Math.abs(vl) > 1.9 && !c.fell) { dr += Math.min(8, Math.abs(vl)) * dt * 7; dg = .55; } else if (dr && (dg -= dt) < 0) { if (dr > 16) bonus('drift', Math.min(150, dr)); dr = 0; } if (dr > 8) fun.drift = Math.round(dr);
  for (const o of cars) { if (o === c || !o.driver || o.blown || o.nmT > U.uTime.value) continue; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 64 || Math.abs(o.y - c.y) > 1.5) continue; const l = Math.abs(dx * k - dz * s) - (o.s.w + c.s.w) / 2, f = Math.abs(dx * s + dz * k) - (o.s.l + c.s.l) / 2; if (v > 16 && f < 0 && l > 0 && l < .95 && Math.hypot(c.vx - o.vx, c.vz - o.vz) > 9) { o.nmT = U.uTime.value + 8; pend.push([.45, 10 + v * .4]); } }
  for (let i = pend.length - 1; i >= 0; i--) if ((pend[i][0] -= dt) < 0) { const [, n] = pend.splice(i, 1)[0]; if (crash <= 0) bonus('near', n); }
  if (c.air) { if (!a0) { const r = fun.ramps.find(q => Math.hypot(q.x - c.x, q.z - c.z) < 9 && Math.cos(q.yaw - Math.atan2(c.vx, c.vz)) > .75); a0 = { x: c.x, z: c.z, r, v, top: c.y, b: c.y }; air = 0; } air += dt; a0.top = Math.max(a0.top, c.y); if (a0.r && air > .12 && a0.v > 13 && !fun.jump) fun.jump = { t: 0, c, r: a0.r }; }
  else if (a0) { const D = Math.hypot(c.x - a0.x, c.z - a0.z); if (air > .62 && D > 8 && c.hp > 0 && !c.fell) { const n = Math.min(260, air * 22 + D * 1.6), first = a0.r && !fun.done.has(a0.r.i); if (first) fun.done.add(a0.r.i); bonus(a0.r ? 'ramp' : 'air', n + (first ? 250 : 0), ` · ${Math.round(D)} מ׳`); if (first) fun.feed?.(`רמפה חדשה: ${fun.done.size} מתוך ${fun.ramps.length}`, 'auto'); } a0 = null; air = 0; fun.jump = null; }
  if (fun.jump && (fun.jump.t += dt) > 2.6) fun.jump = null;
}
// ---------- the cash van: armoured, guarded, and full
let vt = 100 + Math.random() * 60, tt = 70 + Math.random() * 60;
function spill(v, n) { const c = v.c, s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = -c.s.l / 2 - .9; for (; n > 0 && v.bags > 0; n--) { v.bags--; drop('cash', c.x + s * f, c.z + k * f, c.y, { n: 220 + Math.random() * 260, ttl: 90 }); } }
function guardOut(v, P) { const c = v.c, s = Math.sin(c.yaw), k = Math.cos(c.yaw), q = { x: c.x - s * (c.s.l / 2 + 1) + k * .8, z: c.z - k * (c.s.l / 2 + 1) - s * .8 }; resolveCircle(q, .4, c.y + .3); const p = new Ped('m2', [0, 0], 0, 0, 1); Object.assign(p, { x: q.x, z: q.z, y: L.ground(q.x, q.z, c.y + 1).y, yaw: c.yaw, hp: 135, cash: 120, tint: [.1, .13, .2, .95], ft: 60, brave: true }); p.arm(Math.random() < .5 ? 'smg' : 'p50'); p.foe = P; fun.say?.('מאבטח', 'יש שודדים! לפתוח באש!'); }
function crack(v, P) { if (v.open) return; v.open = 1; v.t = 0; crime(9, 2, true); sfx('crash', 0, .6); fun.feed?.('דלתות משאית הכספים נפרצו!', 'cash'); }
export function spawnVan(P, near) { const E = nearEdges(P.x, P.z, near ? 90 : 230); for (let i = 0; i < 40 && E.length; i++) { const e = E[Math.random() * E.length | 0]; if (e.road && !near) continue; const c = spawnOn(e, P.x, P.z, near ? 12 : 85, near ? 80 : 210, 'cashvan', !near, 0x39443c); if (c) { fun.van = { c, bags: 7, t: 0, hp: c.hp, out: 0 }; c.keep = true; fun.feed?.('משאית כספים עוברת באזור', 'cash'); return fun.van; } } return null; }
function vanTick(dt, P, veh, on) {
  const v = fun.van; if (!v) { if (on && !jail.in && police.level < 3 && L.inCity(P.x, P.z, 60) && (vt -= dt) < 0) { vt = 25; if (spawnVan(P)) vt = 280 + Math.random() * 200; } return; }
  const c = v.c, d = Math.hypot(c.x - P.x, c.z - P.z), end = () => { if (cars.includes(c) && !c.player) c.keep = false; fun.van = null; }; if (!cars.includes(c)) { fun.van = null; return; } if (d > 420) { end(); return; } v.age = (v.age || 0) + dt; if (v.age > 260 && !v.open && !v.out && d > 120) { end(); return; }
  if (c.player) { if (!v.out) { v.out = 1; guardOut(v, P); crime(6, 2, true); } crack(v, P); }
  if (c.blown) { crack(v, P); spill(v, 9); end(); return; } if (c.by === P && c.hp < v.hp - 4 && !v.hit) { v.hit = 1; crime(4, 1); fun.say?.('מאבטח', 'תוקפים אותנו! סע, סע!'); } if (c.hp < 62 || c.flat > 1 && Math.abs(c.speed) < 3) crack(v, P);
  if ((!c.driver || v.open && Math.abs(c.speed) < 3) && !v.out) { v.out = 1; guardOut(v, P); crack(v, P); } if (v.open && (v.t -= dt) < 0 && v.bags > 0) { v.t = Math.abs(c.speed) > 3 ? .9 : .25; spill(v, 1); } if (v.open && !v.bags && !c.player) end();
}
// ---------- a bag snatcher running from the crowd
export function spawnThief(P, near) { for (let i = 0; i < 24; i++) { const a = Math.random() * TAU, d = near ? 9 : 26 + Math.random() * 22, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, g = L.ground(x, z, P.y + 2); if (g.type !== 'walk' || Math.abs(g.y - P.y) > 2 || !near && T_.seen(x, z) && d < 34 || inside(x, g.y + .5, z, .5)) continue; const p = new Ped(['m1', 'm3', 'm5'][Math.random() * 3 | 0], [0, 0], 0, 0, 1); Object.assign(p, { x, z, y: g.y, yaw: Math.random() * TAU, cash: 60, hp: 80, thief: 1, tint: [.14, .14, .15, .9], brave: false }); p.arm('fists'); p.rejoin(); p.scr = 1; p.scare(x - Math.sin(a + 1.4) * 4, z - Math.cos(a + 1.4) * 4, 50); fun.thief = { p, t: 55, n: 260 + Math.round(Math.random() * 380) }; fun.say?.('עוברת אורח', 'גנב! הוא לקח לי את התיק!'); return fun.thief; } return null; }
export function thiefHit(p) { const t = fun.thief; if (!t || t.p !== p) return; fun.thief = null; p.thief = 0; drop('cash', p.x, p.z, p.y, { n: t.n }); fun.feed?.('הגנב הפיל את התיק', 'cash'); }
function thiefTick(dt, P, veh, on) { const t = fun.thief; if (!t) { if (on && !veh && !jail.in && !police.level && (tt -= dt) < 0) { tt = 20; if (spawnThief(P)) tt = 170 + Math.random() * 160; } return; } const p = t.p; if (p.gone || (t.t -= dt) < 0 || Math.hypot(p.x - P.x, p.z - P.z) > 130) { fun.thief = null; return; } if (p.dead || p.down) { thiefHit(p); return; } if (p.state !== 'flee') p.scare(P.x, P.z, 20); p.t = Math.max(p.t, 5); if (Math.hypot(p.x - P.x, p.z - P.z) < 22) { p.dx = P.x; p.dz = P.z; } fx.glow.put(p.x, p.y + 2.15, p.z, .3, 1.3, .8, .2, .35 + .2 * Math.sin(U.uTime.value * 6)); }
// ---------- stones
function stoneTick(P, on) {
  const t = U.uTime.value; let n = 0; for (let i = 0; i < fun.stones.length; i++) { const s = fun.stones[i], d = Math.hypot(s.x - P.x, s.z - P.z), h = fun.got.has(i) || d > 160; _o.position.set(s.x, s.y + Math.sin(t * 1.7 + i) * .07, s.z); _o.rotation.set(.2, t * .9 + i, .12); _o.scale.setScalar(h ? 0 : 1); _o.updateMatrix(); if (!h) gem.setMatrixAt(n++, _o.matrix); if (h) continue; if (d < 60) fx.glow.put(s.x, _o.position.y, s.z, .85, 1.5, .62, .1, .3 + .1 * Math.sin(t * 3 + i)); if (on && d < 1.9 && Math.abs(P.y + .9 - s.y) < 1.9) take(i); } gem.count = n; gem.instanceMatrix.needsUpdate = true;
}
function take(i) { fun.got.add(i); const n = fun.got.size, N = fun.stones.length; inv.cash += 250; inv.stats.earned += 250; sfx('cash'); let m = `אבן ענבר ${n} מתוך ${N}`, x = '+$250'; if (n === 10) x = 'זמן איטי ארוך יותר'; else if (n === 20) { inv.cash += 10000; inv.stats.earned += 10000; x = '+$10,000'; } else if (n === 30) x = 'הניטרו מתמלא פי שניים מהר'; else if (n === N) { const s = L.warp(-22, L.GV[9] - 6); deliver(s, 'sport', 0xe08a12); x = 'שחף GT בצבע ענבר מחכה לך ליד הדירה'; } fun.onStone?.(m, x); }
// ---------- nitro
export function nitro(c, on, dt) { c.nt ??= 1; const go = on && c.nt > .02 && !c.air && c.hp > 0 && (c.nt > .12 || c.nz); c.nz = go ? 1 : 0; if (!go) { if (!on) c.nt = Math.min(1, c.nt + dt / (fun.got.size >= 30 ? 7 : 14)); return false; } c.nt = Math.max(0, c.nt - dt / 3.2); const s = Math.sin(c.yaw), k = Math.cos(c.yaw), v = c.vx * s + c.vz * k; if (v < c.s.vm * 1.28) { const a = (9 + c.s.ac * .7) * dt; c.vx += s * a; c.vz += k * a; }
  const b = -c.s.l / 2 - .1, ps = c.s.bike ? [.12] : [-.5, .5]; for (const w of ps) puff({ x: c.x + s * b + k * w, y: c.y + .34, z: c.z + k * b - s * w, vx: c.vx - s * 7, vy: .2, vz: c.vz - k * 7, s0: .2, s1: .05, life: .13, r: 2, g: 5, b: 12, a: 1, add: 1, drag: .2 }); return true; }
// ---------- every frame; real = seconds on the wall, dt = seconds in the game
export function focusTick(real, play, key) { const cap = fun.got.size >= 10 ? 9 : 6; if (play && key) { if (fun.slow) fun.slow = false; else if (fun.focus > .15) { fun.slow = true; sfx('whoosh', 0, .8); } } if (!play) fun.slow = false; if (fun.slow) { fun.focus -= real / cap; if (fun.focus <= 0) { fun.focus = 0; fun.slow = false; } } else fun.focus = Math.min(1, fun.focus + real / 45); const w = fun.slow ? .34 : play && fun.jump && fun.jump.t > .05 ? .42 : 1; fun.ts = damp(fun.ts, w, w < fun.ts ? 9 : 5, real); if (Math.abs(fun.ts - 1) < .01 && w === 1) fun.ts = 1; }
export function updateFun(dt, P, veh, on) { if (dt > 0 && on) skills(dt, P, veh); vanTick(dt, P, veh, on); thiefTick(dt, P, veh, on); stoneTick(P, on); }
export function funMarks(P) { const r = []; if (fun.van) r.push(['van', fun.van.c.x, fun.van.c.z, 1]); if (fun.thief) r.push(['bag', fun.thief.p.x, fun.thief.p.z, 1]); for (const q of fun.ramps) if (Math.hypot(q.x - P.x, q.z - P.z) < 300) r.push(['ramp', q.x, q.z]); fun.stones.forEach((s, i) => { if (!fun.got.has(i) && Math.hypot(s.x - P.x, s.z - P.z) < 75) r.push(['stone', s.x, s.z]); }); return r; }
