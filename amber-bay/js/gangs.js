// Gangsters: crews on their own turf that taunt, brawl or shoot, muggers, drive-by crews, and street wars between gangs.
import * as T from 'three';
import { G, U, clamp, damp, angDiff, TAU } from './core.js';
import * as L from './layout.js';
import { resolveCircle } from './world.js';
import { cars } from './vehicles.js';
import { T_, spawnOn, reroute } from './traffic.js';
import { Ped, people, Pp } from './people.js';
import { GANG_ARMS, W, roll } from './weapons.js';
import { Field, chase, gunner, nearEdges, police } from './police.js';
export const GANGS = [{ n: 'הצפעים', t: [.12, .42, .16, .95], car: 0x1d5a2a, at: [430, 40, 210] }, { n: 'כרישי הנמל', t: [.09, .2, .55, .95], car: 0x14306e, at: [690, 330, 240] }, { n: 'הארגמן', t: [.42, .06, .12, .95], car: 0x6a0f1e, at: [-470, 110, 220] }];
export const gangs = { groups: [], rides: [], say: null, calm: 35, turf: -1 }; const KIND = ['m1', 'm3', 'm5', 'm2', 'm4', 'f4', 'm1', 'm3'];
const TAUNT = ['מה אתה מסתכל?', 'הלכת לאיבוד, חבר?', 'זה הרחוב שלנו.', 'תתחפף מפה.', 'מי נתן לך לעבור פה?', 'נחמד הנעליים. תוריד אותן.'], GO = ['תפסו אותו!', 'עכשיו תלמד!', 'אמרתי לך ללכת!', 'סיימת פה!'], ROB = ['הכסף. עכשיו!', 'תרוקן את הכיסים!'], RIDE = ['זה הוא! תורידו אותו!', 'אתה ברשימה שלנו!'];
const pickOf = a => a[Math.random() * a.length | 0], rn = () => Math.random() - .5;
export const turfAt = (x, z) => { for (let i = 0; i < 3; i++) { const [a, b, r] = GANGS[i].at; if (Math.hypot(x - a, z - b) < r) return i; } return -1; };
function member(g, x, z, yaw, wep) { const p = new Ped(pickOf(KIND), [0, 0], 0, 0, 1); Object.assign(p, { x, z, y: L.ground(x, z).y, yaw, gang: g, tint: GANGS[g].t, keepOn: 1, state: 'idle', t: 1e9, chat: 1, face: yaw, brave: true, hp: 140, cash: 70 + (Math.random() * 190 | 0), size: 1 + Math.random() * .06 }); p.arm(wep || roll(GANG_ARMS)); return p; }
function place(P, g, d0, d1) { for (let k = 0; k < 14; k++) { const a = Math.random() * TAU, d = d0 + Math.random() * (d1 - d0), x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, gr = L.ground(x, z); if (gr.type !== 'walk' || gr.y < .6 || T_.seen(x, z) && d < 75) continue; const q = { x, z }; if (resolveCircle(q, 1.4, gr.y + .3)) continue; return [x, z]; } return null; }
export function spawnGroup(P, g, at) { const s = at || place(P, g, 42, 88); if (!s) return null; const n = 3 + (Math.random() * 2.4 | 0), G1 = { g, x: s[0], z: s[1], m: [], st: 'idle', t: 0, warn: 0, cd: 0 }; for (let i = 0; i < n; i++) { const a = i / n * TAU + rn() * .4; G1.m.push(member(g, s[0] + Math.sin(a) * .85, s[1] + Math.cos(a) * .85, a + Math.PI)); } if (!G1.m.some(p => W[p.wep].ammo)) G1.m[0].arm(Math.random() < .75 ? 'p9' : 'smg'); gangs.groups.push(G1); return G1; }
export function rouse(G1, foe, how) { G1.st = 'fight'; G1.t = 0; for (const p of G1.m) { if (p.dead || p.gone) continue; p.chat = 0; p.pose = null; p.surr = 0; p.foe = foe; p.ft = 45; p.F = null; if (how === 'fists' && W[p.wep].ammo) { p.hid = p.wep; p.arm(Math.random() < .3 ? 'bat' : 'fists'); } else if (how !== 'fists' && p.hid) { p.arm(p.hid); p.hid = null; } } }
export const groupOf = p => gangs.groups.find(q => q.m.includes(p));
export function angerGang(p, src) { const q = groupOf(p); if (q) { if (q.st !== 'fight') gangs.say?.(p, pickOf(GO)); if (q.st !== 'fight' || q.m.some(m => m.hid)) rouse(q, src, 'guns'); } else if (!p.dead) { p.foe = src; p.ft = 45; } }
let st = 5, rt = 100, mt = 60, wt = 130; const F = new Field(); let ft = 0;
export function updateGangs(dt, P, veh, on) {
  const cool = police.level > 1, turf = gangs.turf = turfAt(P.x, P.z), night = U.uNight.value > .4, walking = on && !veh && !P.out && !P.swim && !P.chute; gangs.calm -= dt; st -= dt; rt -= dt; mt -= dt; wt -= dt;
  const max = (G.quality === 'low' ? 1 : 2) + (turf >= 0 ? 1 : 0);
  if (on && st < 0) { st = 4; if (gangs.groups.length < max && L.inCity(P.x, P.z, 30) && Math.random() < (turf >= 0 ? .8 : night ? .4 : .22)) spawnGroup(P, turf >= 0 ? turf : Math.random() * 3 | 0); }
  for (let i = gangs.groups.length - 1; i >= 0; i--) {
    const q = gangs.groups[i], live = q.m.filter(p => !p.dead && !p.gone); if (!live.length) { gangs.groups.splice(i, 1); continue; } q.t += dt; const c = live[0], d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 175) { for (const p of live) if (Math.hypot(p.x - P.x, p.z - P.z) > 120) p.remove(); if (live.every(p => p.gone)) gangs.groups.splice(i, 1); continue; }
    if (q.st === 'fight') { if (live.every(p => !p.foe)) { q.st = 'idle'; q.cd = 50; q.warn = 0; for (const p of live) { p.state = 'idle'; p.t = 1e9; if (p.hid) { p.arm(p.hid); p.hid = null; } } } else if (P.gunOut && live.some(p => p.foe === P && p.hid) && q.t > .5) rouse(q, P, 'guns'); continue; }
    q.cd -= dt; if (!walking || cool) { q.warn = 0; continue; }
    if (d < 12 && q.cd <= 0) { if (!q.warn) { q.warn = .01; q.lim = 2.6 + Math.random() * 3; q.mad = Math.random() < (turf === q.g ? .8 : .55) || P.gunOut; const p = pickOf(live); p.pose = 'talk'; gangs.say?.(p, pickOf(TAUNT)); } q.warn += dt * (d < 5 ? 1.8 : 1); for (const p of live) { p.face = Math.atan2(P.x - p.x, P.z - p.z); p.chat = 1; } if (q.warn > q.lim) { if (q.mad && P.god <= 0) { gangs.say?.(pickOf(live), pickOf(GO)); rouse(q, P, P.gunOut || Math.random() < .35 ? 'guns' : 'fists'); gangs.calm = 60; } else { q.cd = 45; q.warn = 0; } } } else if (d > 17 && q.warn) { q.warn = 0; q.cd = 6; }
  }
  // a lone mugger walks up to someone with money
  if (walking && mt < 0) { mt = 70 + Math.random() * 90; if (!cool && gangs.calm < 0 && P.cash() > 250 && P.god <= 0 && Math.random() < (night ? .8 : .4)) { const s = place(P, 0, 26, 50); if (s) { const p = member(Math.random() * 3 | 0, s[0], s[1], 0, roll([['knife', 5], ['p9', 3], ['bat', 2]])); p.tint = [.12, .12, .13, .9]; p.chat = 0; p.mug = 1; gangs.calm = 45; } } }
  for (const p of people) if (p.mug && !p.dead && !p.foe) { const d = Math.hypot(p.x - P.x, p.z - P.z); if (p.mug === 1) { p.goto = [P.x, P.z, 3.4, 2.2]; if (!walking || (p.mt = (p.mt || 0) + dt) > 25) { p.mug = 0; p.goto = null; } else if (d < 3) { p.goto = null; p.mug = 2; p.mt = 0; p.drawn = true; p.face = p.yaw; p.state = 'idle'; p.t = 1e9; p.chat = 1; gangs.say?.(p, pickOf(ROB)); } } else if (p.mug === 2) { p.face = Math.atan2(P.x - p.x, P.z - p.z); if ((p.mt += dt) > 3.2 || P.gunOut || d > 6) { p.mug = 0; p.chat = 0; p.foe = P; p.ft = 30; p.F = null; } } }
  // two gangs settle a score in the street
  if (on && wt < 0) { wt = 150 + Math.random() * 160; if (gangs.groups.length < 2 && !cool && L.inCity(P.x, P.z, 0)) { const s = place(P, 0, 55, 85); if (s) { const a = Math.random() * 3 | 0, b = (a + 1 + (Math.random() * 2 | 0)) % 3, A = spawnGroup(P, a, s), q = { x: s[0], z: s[1] }; let B = null; for (let k = 0; k < 10 && !B; k++) { const y = Math.random() * TAU, x = q.x + Math.sin(y) * 17, z = q.z + Math.cos(y) * 17; if (L.ground(x, z).type === 'walk' && !resolveCircle({ x, z }, 1.2, L.ground(x, z).y + .3)) B = spawnGroup(P, b, [x, z]); } if (B) { A.war = B; B.war = A; } } } }
  for (const q of gangs.groups) if (q.war) { const o = q.war.m.filter(p => !p.dead && !p.gone); if (!o.length) { q.war = null; continue; } q.st = 'fight'; for (const p of q.m) if (!p.dead && !p.gone && (!p.foe || p.foe.dead || p.foe.gone)) { p.chat = 0; p.foe = pickOf(o); p.ft = 30; } }
  // a carload that comes looking for you
  if (on && rt < 0) { rt = 110 + Math.random() * 150; if (!cool && gangs.calm < 0 && !gangs.rides.length && P.god <= 0 && !(veh && veh.kind !== 'car') && Math.random() < (turf >= 0 || night ? .75 : .4)) ride(P); }
  ft -= dt; if (gangs.rides.length && ft < 0) { ft = .5; F.to(Pp.tgt); }
  for (let i = gangs.rides.length - 1; i >= 0; i--) {
    const u = gangs.rides[i], c = u.car, d = Math.hypot(c.x - P.x, c.z - P.z), tv = veh ? Math.hypot(veh.vx, veh.vz) : 0; u.t += dt; if (c.dead || c.player || c.blown || c.sunk || c.driver !== 'gang') { gangs.rides.splice(i, 1); if (!c.dead && !c.player && !c.blown && c.driver !== 'gang') getOut(u, P); if (!c.dead && !c.player) c.keep = false; continue; }
    if (P.out || d > 330 || u.t > 85) { c.driver = 'ai'; c.keep = false; if (!c.nav || !c.path) c.driver = null; gangs.rides.splice(i, 1); continue; }
    if (d < 14 && tv < 2.6 && !(Math.abs(P.y - c.y) > 5)) { c.thr = c.speed > 1 ? -1 : 0; c.hb = true; c.str = 0; if (Math.abs(c.speed) < 1.3) { getOut(u, P); c.keep = false; gangs.rides.splice(i, 1); } continue; }
    chase(u, c, Pp.tgt, true, tv, F, dt, 28); if (u.n > 0) gunner(u, c, Pp.tgt, dt, 'smg', { acc: .075, mul: .24, range: 38, rest: 1.6 }); if (d < 30 && !u.said) { u.said = 1; gangs.say?.(c, pickOf(RIDE)); }
  }
}
function getOut(u, P) { const c = u.car, s = Math.sin(c.yaw), k = Math.cos(c.yaw), q = { g: u.g, m: [], st: 'fight', t: 0, warn: 0, cd: 0, x: c.x, z: c.z }; for (let i = 0; i < u.n; i++) { const e = i % 2 ? -1 : 1, a = { x: c.x + k * (c.s.w / 2 + .6) * e + s * (i > 1 ? -1 : .4), z: c.z - s * (c.s.w / 2 + .6) * e + k * (i > 1 ? -1 : .4) }; resolveCircle(a, .35, c.y + .3); const p = member(u.g, a.x, a.z, c.yaw, roll([['smg', 4], ['p9', 5], ['sgp', 2], ['bat', 1.5], ['p50', 1]])); p.chat = 0; q.m.push(p); } u.n = 0; c.driver = null; c.thr = 0; c.hb = true; gangs.groups.push(q); rouse(q, P, 'guns'); }
export function ride(P) { const g = gangs.turf >= 0 ? gangs.turf : Math.random() * 3 | 0, cand = nearEdges(P.x, P.z, 220); F.to(Pp.tgt); for (let k = 0; k < 40 && cand.length; k++) { const e = cand[Math.random() * cand.length | 0]; if (!F.towards(e)) continue; const c = spawnOn(e, P.x, P.z, 65, 170, Math.random() < .6 ? 'muscle' : 'suv', true, GANGS[g].car); if (!c) continue; reroute(c, F.best); c.driver = 'gang'; c.keep = true; gangs.rides.push({ car: c, g, n: 3, t: 0 }); gangs.calm = 70; return c; } return null; }
export function resetGangs() { for (const q of gangs.groups) for (const p of q.m) if (!p.gone) p.remove(); gangs.groups.length = 0; for (const u of gangs.rides) if (!u.car.dead && !u.car.player) u.car.remove(); gangs.rides.length = 0; for (let i = people.length - 1; i >= 0; i--) if (people[i].mug || people[i].gang !== undefined) people[i].remove(); gangs.calm = 40; rt = Math.max(rt, 60); mt = Math.max(mt, 40); }
