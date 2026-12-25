// Shooting, explosions, thrown weapons, fire, and the shared fighting behaviour of every armed character.
import * as T from 'three';
import { G, U, clamp, lerp, damp, swing, angDiff, TAU } from './core.js';
import * as L from './layout.js';
import { raycast, resolveCircle, inside, near } from './world.js';
import { cars, V } from './vehicles.js';
import { people, Pp } from './people.js';
import { W, weaponMesh, tipOf } from './weapons.js';
import { MOVES, PUNCH, KICK } from './body.js';
import { sparks, dust, muzzle, tracer, boom, puff, knock, fx } from './fx.js';
export const CB = { onSwing: null, onLand: null, onDriver: null, onVeh: null, onNoise: null }; let scene; export const initCombat = s => { scene = s; Pp.onStrike = strike; };
const snd = (n, p, v) => Pp.sound?.(n, p, v);
const _o = new T.Vector3(), _d = new T.Vector3(), _e = new T.Vector3();
export function los(a, b, ha = 1.45, hb = 1) { _o.set(a.x, a.y + ha, a.z); _d.set(b.x - a.x, b.y + hb - a.y - ha, b.z - a.z); const l = _d.length(); if (l < 1) return true; _d.multiplyScalar(1 / l); return !raycast(_o, _d, l - .8, .8, 0, false); }
// gunfire frightens everyone nearby
export function noise(x, z, r, src) { for (const q of people) if (q.scare && q !== src && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r) q.scare(x, z, 12); for (const c of cars) if (c.driver === 'ai' && Math.hypot(c.x - x, c.z - z) < r * .8) c.panic = 12; CB.onNoise?.(x, z, r, src); }

export function hurtCar(c, d, from) { if (c.blown) return; c.asleep = false; c.age = 0; c.hp -= d * (c.armor ? .45 : 1); c.by = from; if (c.driver === 'ai') c.panic = 14; if (c.hp <= 0) { c.hp = 1; c.fuse = Math.min(c.fuse ?? 9, .5); } }
export function puncture(c, i, from) { if (c.ty[i] || c.proof || c.blown) return false; c.ty[i] = 1; c.flat++; c.asleep = false; c.age = 0; c.by = from; if (Math.abs(c.speed) > 6) { c.yr += (i % 2 ? -1 : 1) * (.7 + Math.random() * .7) * Math.min(1, c.speed / 16); c.skid = 1.3; } const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = (i % 2 ? -1 : 1) * c.s.tr / 2, b = (i < 2 ? 1 : -1) * c.s.wb / 2, p = { x: c.x + k * a + s * b, y: c.y + .3, z: c.z - s * a + k * b }; for (let n = 0; n < 5; n++) puff({ ...p, vx: (Math.random() - .5) * 2, vy: .8, vz: (Math.random() - .5) * 2, s0: .15, s1: .9, life: .8, r: .4, g: .4, b: .4, a: .4 }); snd('flat', p); return true; }

// one bullet; returns the end point and what it struck
const AB = [0, 0];
function box(lo, ld, mn, mx, t) { let a = 0, b = t; for (let i = 0; i < 3; i++) { if (Math.abs(ld[i]) < 1e-6) { if (lo[i] < mn[i] || lo[i] > mx[i]) return -1; continue; } let p = (mn[i] - lo[i]) / ld[i], q = (mx[i] - lo[i]) / ld[i]; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); b = Math.min(b, q); } return a <= b && a > 0 ? a : -1; }
export function bullet(from, o, d, w, mul = 1, range = w.range) {
  const wl = raycast(o, d, range, range > 150 ? .4 : .25, .02); let t = wl ? wl.t : range, hit = wl ? { world: 1 } : null; const dh = Math.hypot(d.x, d.z);
  for (const p of people) { if (p === from || p.inCar || p.gone || from?.cop && p.cop || from?.gang !== undefined && from.gang === p.gang) continue; const r = p.down ? .6 : .34, cx = p.x - o.x, cz = p.z - o.z; if (dh > .15 && Math.abs(cx * d.z - cz * d.x) / dh > r) continue; const h = p.down ? .5 : 1.82 * p.size; for (let y = .2; y < h; y += .26) { const cy = p.y + y - o.y, a = cx * d.x + cy * d.y + cz * d.z; if (a < 0 || a > t) continue; if (cx * cx + cy * cy + cz * cz - a * a < r * r * (y > 1.45 ? .5 : 1)) { t = a; hit = { person: p, head: y > 1.45 }; } } }
  for (const c of cars) { const dx = c.x - o.x, dz = c.z - o.z; if (c === from?.veh || Math.abs(dx) > range + 8 || dh > .15 && Math.abs(dx * d.z - dz * d.x) / dh > c.s.l) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), lo = [-(dx * k - dz * s), o.y - c.y, -(dx * s + dz * k)], ld = [d.x * k - d.z * s, d.y, d.x * s + d.z * k], a = box(lo, ld, [-c.s.w / 2, .08, -c.s.l / 2], [c.s.w / 2, c.s.h, c.s.l / 2], t); if (a > 0) { t = a; hit = { car: c, l: lo.map((v, i) => v + ld[i] * a) }; } }
  for (const v of [...V.helis, ...V.boats]) { if (v === from?.veh || v.blown || v.gone) continue; const cx = v.x - o.x, cy = v.y + (v.kind === 'heli' ? 1.7 : .7) - o.y, cz = v.z - o.z, a = cx * d.x + cy * d.y + cz * d.z, r = v.kind === 'heli' ? 2.3 : 1.9; if (a > 0 && a < t && cx * cx + cy * cy + cz * cz - a * a < r * r) { t = a - 1; hit = { veh: v }; } }
  CB.onRay?.(o, d, t); const e = new T.Vector3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); if (!hit) return { end: e, hit };
  if (hit.person) { const p = hit.person; p.damage(w.dmg * mul * (hit.head ? 3.6 : 1) * (w.pel ? clamp(1.25 - t / w.range, .2, 1) : 1), from, { head: hit.head, dx: d.x, dz: d.z, w }); for (let i = 0; i < 2; i++) puff({ x: e.x, y: e.y, z: e.z, vx: (Math.random() - .5) * 1.6, vy: .5, vz: (Math.random() - .5) * 1.6, s0: .05, s1: .22, life: .35, r: .22, g: .015, b: .012, a: .6, grav: 3 }); }
  else if (hit.car) {
    const c = hit.car, [lx, ly, lz] = hit.l, S = c.s; sparks(e.x, e.y, e.z, 5, 5); const wz = Math.abs(Math.abs(lz) - S.wb / 2); if (!(from?.cop && c.siren && !c.player) && ly < S.R * 2 + .12 && wz < S.R + .14 && Math.abs(lx) > S.w * .3) { hit.tyre = puncture(c, (lz > 0 ? 0 : 2) + (lx > 0 ? 0 : 1), from); }
    if (from?.cop && c.siren && !c.player) return { end: e, hit: null }; hurtCar(c, w.car * mul * (mul < 1 ? 1.5 : 1), from); if (ly > S.h * .56 && Math.random() < .5) { if (c.driver === 'player') Pp.onHurt?.(w.dmg * mul * .55, from, { car: 1 }); else if (c.driver) { c.dhp = (c.dhp ?? 70) - w.dmg * .7; if (c.dhp <= 0) { const k = c.driver; c.driver = null; c.thr = 0; c.keep = false; c.dhp = 70; hit.driver = 1; CB.onDriver?.(c, from, k); } } } snd('tink', e);
  } else if (hit.veh) { sparks(e.x, e.y, e.z, 6, 6); hit.veh.hp -= w.car * mul * .9; hit.veh.by = from; if (hit.veh.driver === 'player' && Math.random() < .35) Pp.onHurt?.(w.dmg * mul * .5, from, { car: 1 }); wreck(hit.veh); }
  else { sparks(e.x, e.y, e.z, 3, 3); dust(e.x, e.y - .1, e.z, .25, [.55, .52, .48]); } return { end: e, hit };
}
function wreck(v) { if (v.hp > 0 || v.blown) return; if (v.kind === 'boat' || v.y - (v.gy ?? 0) < 4) { v.blown = true; v.dark?.(true); boom(v.x, v.y + 1, v.z); V.onBoom?.(v); } }

// fires weapon `id` from muzzle m along direction d (o = ray origin used for hit testing)
export function fire(h, id, m, o, d, { spr = 0, mul = 1 } = {}) {
  const w = W[id]; let best = null; if (w.proj) { launch(w.proj, m, d, h); if (id === 'rpg') for (let i = 0; i < 8; i++) puff({ x: m.x - d.x, y: m.y, z: m.z - d.z, vx: -d.x * 9 + Math.random() - .5, vy: Math.random(), vz: -d.z * 9 + Math.random() - .5, s0: .3, s1: 1.6, life: .9, r: .4, g: .4, b: .4, a: .4 }); }
  else { const s = w.spr + spr; for (let i = 0; i < (w.pel || 1); i++) { const dd = new T.Vector3(d.x + (Math.random() - .5) * s * 2, d.y + (Math.random() - .5) * s * 2, d.z + (Math.random() - .5) * s * 2).normalize(), r = bullet(h, o, dd, w, mul); if (i < 4) tracer(m, r.end); if (r.hit && !r.hit.world && (!best?.person || r.hit.person)) best = r.hit; } }
  muzzle(m.x, m.y, m.z, d.x, d.y, d.z); snd('gun', m, w.snd); h.kick = w.auto ? .55 : w.long ? .95 : 1; noise(h.x, h.z, w.snd === 2 || w.snd > 3 ? 65 : 48, h); return best;
}

// ---------- explosions
export function blastPeople(x, y, z, R, D, src) { for (const p of [...people]) { if (p.inCar || p.gone) continue; const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, p.y + .8 - y, dz); if (d > R) { if (d < 60) p.scare?.(x, z, 14); continue; } const k = 1 - d / R, l = Math.hypot(dx, dz) || 1, f = 4 + k * 9; p.fall(dx / l * f, dz / l * f, false); p.vy = Math.max(p.vy, 2 + k * 4); p.damage(D * (.35 + k * .8), src, { blast: 1, dx: dx / l, dz: dz / l }); } }
export function blast(x, y, z, R, D, src, big = 1) {
  boom(x, y, z); snd('boom', { x, y, z }); noise(x, z, 75, src); blastPeople(x, y, z, R, D, src);
  for (const c of cars) { const dx = c.x - x, dz = c.z - z, d = Math.max(0, Math.hypot(dx, dz, (c.y - y) * .7) - c.s.l * .3); if (d > R) continue; const k = 1 - d / R, l = Math.hypot(dx, dz) || 1; c.asleep = false; c.age = 0; c.vx += dx / l * k * 9 * 1500 / c.s.m; c.vz += dz / l * k * 9 * 1500 / c.s.m; c.vy = 3 * k; c.y += .06; c.yr += (Math.random() - .5) * 3 * k; hurtCar(c, D * (.25 + k * .75), src); if (c.driver === 'player') Pp.onHurt?.(D * k * .22, src, { blast: 1 }); }
  for (const v of [...V.helis, ...V.boats]) { const d = Math.hypot(v.x - x, v.y + 1.5 - y, v.z - z); if (d < R + 2) { v.hp -= D * (1 - d / (R + 2)) * 1.1 + 10; v.by = src; wreck(v); } }
  for (const b of [...near(x, z)]) if (b.ref?.breaks && !b.ref.down && Math.hypot(b.x - x, b.z - z) < R) knock(b.ref, (b.x - x) * 2, (b.z - z) * 2); CB.onBlast?.(x, y, z);
}
// ---------- things in flight
const fly = [], fires = []; export const zones = fires;
export function launch(k, m, d, src) { const mesh = weaponMesh(k === 'nade' ? 'nade' : k === 'molo' ? 'molo' : 'nade'); if (k === 'rocket') mesh.scale.set(1.3, 1.3, 4); scene.add(mesh); const sp = { rocket: 56, gl: 34, nade: 15.5, molo: 14.5 }[k], up = { rocket: 0, gl: 2.4, nade: 3.6, molo: 3.4 }[k]; fly.push({ k, x: m.x, y: m.y, z: m.z, vx: d.x * sp, vy: d.y * sp + up, vz: d.z * sp, t: 0, src, mesh, r: Math.random() * 6 }); }
const bump = (p, src) => { for (const q of people) if (q !== src && !q.inCar && !q.down && Math.hypot(q.x - p.x, q.z - p.z) < .6 && p.y > q.y && p.y < q.y + 1.9) return q; for (const c of cars) if (c !== src?.veh && Math.abs(c.y + 1 - p.y) < 1.6 && Math.hypot(c.x - p.x, c.z - p.z) < c.s.w * .75 + (c.type === 'bus' ? 3 : 0)) return c; for (const v of [...V.helis, ...V.boats]) if (v !== src?.veh && !v.gone && !v.blown && Math.hypot(v.x - p.x, v.y + 1.5 - p.y, v.z - p.z) < 3) return v; return null; };
export function ignite(x, z, y, src) { fires.push({ x, y, z, t: 9, src }); snd('whoomp', { x, y, z }); }
export function updateCombat(dt) {
  for (let i = fly.length - 1; i >= 0; i--) {
    const p = fly[i]; p.t += dt; const n = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy, p.vz) * dt / .5)), h = dt / n; let boomed = false; for (let q = 0; q < n && !boomed; q++) {
      if (p.k !== 'rocket') p.vy -= 12 * h; const ox = p.x, oz = p.z; p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h; const g = Math.max(L.ground(p.x, p.z, p.y + .5).y, p.k === 'nade' ? -9 : -.1), w = inside(p.x, p.y, p.z, .05), b = p.t > .06 && p.k !== 'nade' ? bump(p, p.src) : null;
      if (p.k === 'nade') { if (w) { const c = { x: p.x, z: p.z }, r = resolveCircle(c, .12, p.y); p.x = c.x; p.z = c.z; if (r) { const v = p.vx * r.nx + p.vz * r.nz; if (v < 0) { p.vx -= r.nx * v * 1.45; p.vz -= r.nz * v * 1.45; } } } if (p.y < g + .05) { p.y = g + .05; if (p.vy < -1.5) snd('tink', p); p.vy = Math.abs(p.vy) * .36; p.vx *= .66; p.vz *= .66; } if (p.t > 2.3) { blast(p.x, p.y + .2, p.z, 8, 170, p.src); boomed = true; } }
      else if (w || b || p.y < g || p.t > 6) { if (w) { p.x = ox; p.z = oz; } if (p.k === 'molo') { ignite(p.x, p.z, Math.max(g, p.y < g ? g : L.ground(p.x, p.z, p.y).y), p.src); if (b?.damage) b.damage(35, p.src, {}); if (b?.kind === 'car') hurtCar(b, 14, p.src); } else blast(p.x, Math.max(p.y, g + .2), p.z, p.k === 'rocket' ? 8.5 : 6.2, p.k === 'rocket' ? 270 : 150, p.src); boomed = true; }
    }
    p.mesh.position.set(p.x, p.y, p.z); if (p.k === 'rocket') { p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); puff({ x: p.x, y: p.y, z: p.z, s0: .2, s1: 1.1, life: 1.3, r: .5, g: .5, b: .5, a: .4 }); fx.glow.put(p.x, p.y, p.z, .7, 8, 4, 1.4, .9); } else p.mesh.rotation.set(p.t * 9 + p.r, p.r, 0); if (p.k === 'molo') puff({ x: p.x, y: p.y, z: p.z, s0: .12, s1: .04, life: .25, r: 8, g: 3, b: .6, a: .8, add: 1 }); if (boomed) { scene.remove(p.mesh); fly.splice(i, 1); }
  }
  for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i]; f.t -= dt; if (f.t < 0) { fires.splice(i, 1); continue; } const k = Math.min(1, f.t / 2); for (let q = 0; q < 2; q++) if (Math.random() < dt * 40 * k) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 2.4; puff({ x: f.x + Math.cos(a) * r, y: f.y + .15, z: f.z + Math.sin(a) * r, vy: 1.8 + Math.random(), s0: .55, s1: .1, life: .55, r: 7, g: 2.6, b: .5, a: .75, add: 1 }); } if (Math.random() < dt * 9) puff({ x: f.x, y: f.y + 1.4, z: f.z, vy: 1.8, s0: .5, s1: 2.2, life: 2, r: .04, g: .04, b: .04, a: .45 }); if (!(fx.flash?.[3] > .3)) fx.flash = [f.x, f.y + 1, f.z, .09 * k + Math.random() * .02]; for (const p of people) if (!p.inCar && !p.dead && Math.hypot(p.x - f.x, p.z - f.z) < 2.7 && Math.abs(p.y - f.y) < 2) { p.damage(24 * dt, f.src, { fire: 1 }); p.scare?.(f.x, f.z, 5); } for (const c of cars) if (Math.hypot(c.x - f.x, c.z - f.z) < 3.2) hurtCar(c, 7 * dt, f.src); }
}
// ---------- walking and fighting
export function pushCar(o, q, r) { const s = Math.sin(q.yaw), k = Math.cos(q.yaw), ex = o.x - q.x, ez = o.z - q.z, l = ex * k - ez * s, f = ex * s + ez * k, hw = q.s.w / 2 + r, hl = q.s.l / 2 + r; if (Math.abs(l) >= hw || Math.abs(f) >= hl || o.y > q.y + q.s.h - .1) return false; const a = hw - Math.abs(l), b = hl - Math.abs(f); if (a < b) { const m = a * (Math.sign(l) || 1); o.x += k * m; o.z -= s * m; } else { const m = b * (Math.sign(f) || 1); o.x += s * m; o.z += k * m; } return true; }
export function move(o, gx, gz, sp, dt, face) { // run towards a point, sliding around obstacles; face = yaw to keep while sidestepping
  let y = Math.atan2(gx - o.x, gz - o.z); if (o.sideT > 0) { o.sideT -= dt; y += 1.25 * o.sideS; } const fresh = !(o.mT > U.uTime.value - .25); o.mT = U.uTime.value; if (fresh) { o.wx = Math.sin(o.yaw) * o.v; o.wz = Math.cos(o.yaw) * o.v; } if (face === undefined && sp > 1) sp *= clamp(1.25 - Math.abs(angDiff(o.yaw, y)) * .5, .35, 1);
  const k = sp > o.v ? 4.2 : 6.5; o.wx = damp(o.wx, Math.sin(y) * sp, k, dt); o.wz = damp(o.wz, Math.cos(y) * sp, k, dt); o.v = Math.hypot(o.wx, o.wz); if (o.v > .05) o.my = Math.atan2(o.wx, o.wz); else o.my ??= y; o.strafe = face !== undefined; o.x += o.wx * dt; o.z += o.wz * dt; swing(o, face ?? (o.v > .3 ? o.my : y), 9, dt, 7); const p = { x: o.x, z: o.z }, h = resolveCircle(p, .32, o.y + .3); let bl = h && Math.hypot(p.x - o.x, p.z - o.z) > .008; o.x = p.x; o.z = p.z; for (const q of cars) { const ex = o.x - q.x, ez = o.z - q.z; if (ex * ex + ez * ez < 45 && pushCar(o, q, .32)) bl = true; } if (bl && sp > 1 && !(o.sideT > 0)) { o.sideT = .8; o.sideS = Math.random() < .5 ? 1 : -1; }
}
const KEEP = [0, 13, 12, 7, 20, 45, 24, 14];
// a fist, foot, knife or bat arriving where it was aimed
const ARMED = { knife: [2.5, 1.1], bat: [2.4, 1.5] };
function strike(h, m, M) {
  const wp = M.kick ? null : ARMED[h.wep], R = (wp ? wp[1] - 1 : 0) + M.r + .22, sn = Math.sin(h.yaw), cs = Math.cos(h.yaw); let q = null, best = 1e9;
  for (const p of people) { if (p === h || p.inCar || p.gone || p.dead && !M.floor || p.up || (p.down && !M.kick) || Math.abs(p.y - h.y) > 1.1 || h.cop && p.cop || h.gang !== undefined && h.gang === p.gang) continue; const dx = p.x - h.x, dz = p.z - h.z, l = Math.hypot(dx, dz); if (l > R + (p.down ? .35 : 0) || l > .3 && (dx * sn + dz * cs) / l < .45) continue; const k = l - (p === m.tgt ? .8 : 0); if (k < best) { best = k; q = p; } }
  if (!q) { snd('whoosh', h); if (h.isPlayer) CB.onSwing?.(h, M, wp); return; } const block = q.isPlayer ? q.block : q.guard > 0 && !q.mv && !q.stun && !q.down && !wp && Math.random() < .2;
  let dm = M.d * (wp ? wp[0] : 1) * (.85 + Math.random() * .3) * (h.isPlayer ? 1.05 : q.isPlayer ? .5 : .8) * (h.fem ? .8 : 1) * (block ? .2 : 1); const o = { melee: 1, dx: sn, dz: cs, pow: block ? .15 : Math.min(1.1, .3 + M.s * .014), head: !M.low, side: (M.side || 0) * (block ? .2 : 1) };
  snd(block ? 'step' : h.wep === 'knife' && wp ? 'stab' : 'punch', q); if (wp && h.wep === 'bat') snd('thud', q, 5); if (q.down) q.rd?.push(sn * 1.6, .7, cs * 1.6, 0); else { q.bal -= M.s * (wp ? 1.4 : 1) * (block ? .25 : 1); if (!block) { q.x += sn * .05; q.z += cs * .05; q.shove = [sn * M.s * .035, cs * M.s * .035]; } }
  if (!block && !q.dead) for (let i = 0; i < (wp ? 6 : 3); i++) puff({ x: q.x - sn * .15, y: q.y + (q.down ? .2 : M.low ? 1.1 : 1.58), z: q.z - cs * .15, vx: sn * 1.4 + (Math.random() - .5) * 1.8, vy: .6 + Math.random(), vz: cs * 1.4 + (Math.random() - .5) * 1.8, s0: .02, s1: .07, life: .3, r: .2, g: .02, b: .015, a: .5, grav: 5 });
  q.guard = Math.max(q.guard, 3); m.hold = .045; CB.onLand?.(h, q, M, block); if (!q.dead) q.damage(dm, h, o);
  if (!q.isPlayer && q.foe === h && !q.dead && !q.down && (q.tk = (q.tk || 0) + 1) > 1) { q.tk = 0; q.fury = U.uTime.value + 1.4; q.stun = Math.min(q.stun, .12); if (q.F) { q.F.cd = -1; q.F.rush = 0; } } // two in a row and they swing back through the pain
  if (!q.dead && !q.down && q.bal <= 0) { q.bal = 100; q.fall(sn * (1.6 + M.s * .02), cs * (1.6 + M.s * .02), false); q.wake = q.isPlayer ? 1.1 : 2 + Math.random() * 1.6; snd('thud', q, 6); }
}
export function updateMoves(dt) { for (const p of people) { if (p.gone) continue; if (p.mv || p.guard > 0 || p.stun > 0 || p.bal < 100) p.moveTick(dt); if (p.shove) { const s = p.shove, k = Math.exp(-8 * dt); if (!p.down) { const c = { x: p.x + s[0] * dt * 8, z: p.z + s[1] * dt * 8 }; resolveCircle(c, .3, p.y + .3); p.x = c.x; p.z = c.z; } s[0] *= k; s[1] *= k; if (Math.abs(s[0]) + Math.abs(s[1]) < .02) p.shove = null; } } }
function brawl(h, t, dt, F, d, yaw, w) { // hand to hand: close in, circle, pick a moment, strike
  h.aiming = false; const q = t.person, R = (h.wep === 'bat' ? 1.45 : 1.12); if (h.stun > 0 && !h.mv) { h.v = damp(h.v, 0, 10, dt); swing(h, yaw, 5, dt); h.physics(dt); return; }
  if (h.mv) { h.v = 0; h.mT = 0; swing(h, yaw, 9, dt); if (d > .95 && !h.mv.done) { h.x += Math.sin(yaw) * 1.8 * dt; h.z += Math.cos(yaw) * 1.8 * dt; } h.physics(dt); return; }
  if (d < 3.4) h.guard = Math.max(h.guard, .6); if (d > (t.veh ? 2.4 : 2.3)) { move(h, t.x, t.z, d > 6 ? 5.4 : d > 3.2 ? 4.2 : 2.3, dt, d < 3.2 ? yaw : undefined); h.physics(dt); return; }
  const free = !t.veh && q && !q.inCar && (q.atk || 0) < U.uTime.value; if (F.cd < 0 && free && (F.rush = (F.rush || 0) + dt) < 1.4) { if (d > R) move(h, t.x, t.z, 2.6, dt, yaw); else { const low = q.down; if (low && !(h.gang !== undefined || h.seed > .7)) { F.cd = 1; } else { const l = low ? ['stomp'] : w.id === 'fists' ? (Math.random() < .72 ? PUNCH : KICK) : PUNCH.slice(1); h.hitAt(l[Math.random() * l.length | 0], { tgt: q }); h.v = 0; F.combo = (F.combo ?? 0) + 1; F.cd = F.combo % 3 && Math.random() < .6 ? .12 : .8 + Math.random() * 1.1; F.rush = 0; q.atk = U.uTime.value + .5; } } }
  else { if (F.cd >= 0) F.rush = 0; else F.cd = .5; if ((F.sw -= dt) < 0) { F.sw = .8 + Math.random() * 1.4; F.sd = Math.random() < .35 ? 0 : Math.random() < .5 ? 1 : -1; } const c = Math.cos(yaw), s = Math.sin(yaw), b = d < 1.25 ? -1 : d > 1.8 ? .6 : 0; move(h, h.x + c * F.sd * 2 + s * b * 2, h.z - s * F.sd * 2 + c * b * 2, F.sd || b ? 1.1 : 0, dt, yaw); } h.physics(dt);
}
export function fight(h, t, dt, o = {}) { // t: {x,y,z,v,person,veh}
  const w = W[h.wep], F = h.F ||= { cd: .5 + Math.random() * .7, st: 0, see: false, n: 0, sd: 1, sw: 0 }, dx = t.x - h.x, dz = t.z - h.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz); h.drawn = true; h.pose = null; h.eye = t.person || t; F.cd -= dt; if ((F.st -= dt) < 0) { F.st = .35 + Math.random() * .2; F.see = los(h, t, 1.45, t.veh ? .9 : 1.1); }
  if (!w.ammo && !w.thrown && !w.proj) { brawl(h, t, dt, F, d, yaw, w); return; } if (h.stun > .12) { h.v = damp(h.v, 0, 8, dt); h.physics(dt); return; }
  const keep = o.keep ?? KEEP[w.cls], rg = Math.min((w.range || 40) * .8, 95); h.aiming = F.see && d < rg; (h.aimDir ||= new T.Vector3()).set(dx, t.y + (t.veh ? .9 : t.person?.down ? .3 : 1.15) - (h.y + 1.42), dz).normalize();
  if (!F.see || d > keep) move(h, t.x, t.z, d > keep * 1.6 || !F.see ? 5.1 : 2.4, dt, h.aiming ? yaw : undefined); else { if ((F.sw -= dt) < 0) { F.sw = 1.2 + Math.random() * 2; F.sd = Math.random() < .3 ? 0 : Math.random() < .5 ? 1 : -1; } const c = Math.cos(yaw), s = Math.sin(yaw), b = d < keep * .45 ? -1 : 0; move(h, h.x + c * F.sd * 3 + s * b * 3, h.z - s * F.sd * 3 + c * b * 3, F.sd || b ? 1.7 : 0, dt, yaw); }
  h.physics(dt); if (h.aiming && F.cd < 0 && (h.aimK > .8 || !h._r)) {
    const m = h.muzzlePos(new T.Vector3()); if (w.thrown) { h.toss = 1; F.cd = 4 + Math.random() * 3; const k = clamp(d / 24, .3, 1.1), a = h.aimDir.clone().multiplyScalar(k); launch(w.thrown, m, a, h); return; }
    fire(h, h.wep, m, m, h.aimDir, { spr: (o.acc ?? .05) + Math.min(.05, (t.v || 0) * .0028) + (h.v > 2.5 ? .02 : 0), mul: o.mul ?? 1 }); if (w.auto) { if (F.n <= 0) F.n = 3 + Math.random() * 5 | 0; F.n--; F.cd = F.n > 0 ? w.rate * 1.15 : (o.rest ?? .9) * (.6 + Math.random() * .8); } else F.cd = Math.max(w.rate, w.cls > 4 ? 2 : .42) * (1 + Math.random() * .8) * (o.slow ?? 1); if (w.proj) F.cd = 5 + Math.random() * 4;
  }
}
