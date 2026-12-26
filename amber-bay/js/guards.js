// Hired bodyguards: up to three people who walk with the player, get in and out with them, and fight whoever attacks them.
import * as L from './layout.js';
import { G, clamp, TAU } from './core.js';
import { resolveCircle, inside } from './world.js';
import { people, Ped } from './people.js';
import { fight } from './combat.js';
import { W } from './weapons.js';
import { police } from './police.js';
export const crew = { list: [], say: null, feed: null }; export const GUARD = { p: 1600, max: 3 };
const KIND = ['m1', 'm3', 'f2'], ARM = ['smg', 'p50', 'ar'];
function body(o, P, i) {
  let x = P.x, z = P.z; for (let k = 0; k < 14; k++) { const a = P.yaw + Math.PI + (i - 1) * .7 + (k % 2 ? 1 : -1) * (k >> 1) * .4, q = { x: P.x + Math.sin(a) * 2, z: P.z + Math.cos(a) * 2 }; resolveCircle(q, .4, P.y + .4); const y = L.ground(q.x, q.z, P.y + 1).y; if (Math.abs(y - P.y) < 1.2 && !inside(q.x, y + .9, q.z, .2)) { x = q.x; z = q.z; break; } }
  const p = new Ped(KIND[o.k], [0, 0], 0, 0, 1); Object.assign(p, { x, z, y: L.ground(x, z, P.y + 1).y, yaw: P.yaw, tint: [.07, .075, .085, .95], keepOn: 1, state: 'idle', t: 1e9, chat: 0, brave: true, hp: o.hp, armor: o.ar, pal: 1, cash: 0, size: 1.03 }); p.arm(ARM[o.k]); p.scare = () => { }; p.onUp = () => { p.guard = 2; }; o.p = p; return p;
}
export function hire(P) { if (crew.list.length >= GUARD.max) return false; const used = crew.list.map(o => o.k), k = [0, 1, 2].find(i => !used.includes(i)); crew.list.push({ k, hp: 220, ar: 80, p: null, t: 0 }); return true; }
export function dismiss() { for (const o of crew.list) o.p?.remove(); crew.list.length = 0; }
// who is a danger to the player right now
function threat(p, P) { let b = null, bd = 42; for (const q of people) { if (q === p || q.isPlayer || q.pal || q.dead || q.gone || q.inCar || q.surr || q.down > 2) continue; const mad = q.foe === P || q.foe?.pal || q.cop && police.level > 1; if (!mad) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && Math.abs(q.y - p.y) < 6) { bd = d; b = q; } } return b; }
export function updateGuards(dt, P, veh, on) {
  for (let i = crew.list.length - 1; i >= 0; i--) {
    const o = crew.list[i], p = o.p; if (p && (p.dead || p.gone && p.hp <= 0)) { crew.list.splice(i, 1); p.keepOn = 0; p.pal = 0; crew.feed?.('איבדת שומר ראש'); continue; }
    if (p?.gone) o.p = null; const away = veh || P.swim || P.chute || P.out || !on; if (away) { if (o.p && !(P.out && !veh)) { const d = Math.hypot(o.p.x - P.x, o.p.z - P.z); if (veh ? d < 5 || d > 45 : d > 60) { o.hp = o.p.hp; o.ar = o.p.armor; o.p.remove(); o.p = null; } else if (veh && !o.p.down) o.p.goto = [P.x, P.z, 5.2, 2.2]; } o.t = .5 + i * .35; continue; }
    if (!o.p) { if ((o.t -= dt) < 0 && !P.air) body(o, P, i); continue; } const d = Math.hypot(p.x - P.x, p.z - P.z); if (d > 55 || Math.abs(p.y - P.y) > 9 && d < 20 && (o.lost = (o.lost || 0) + dt) > 5) { o.hp = p.hp; o.ar = p.armor; p.remove(); o.p = null; o.t = 1; o.lost = 0; continue; }
    if (p.down) continue; if ((o.st = (o.st ?? 0) - dt) < 0) { o.st = .4; const f = d < 30 ? threat(p, P) : null; if (f !== p.foe) { p.F = null; if (f && !p.foe) crew.say?.(p, ['אני מטפל בזה!', 'מאחוריי!', 'יורד עליו!'][Math.random() * 3 | 0]); } p.foe = f; p.ft = f ? 5 : 0; if (!f) p.drawn = false; }
    if (p.foe) { p.goto = null; p.ft = 5; continue; } if (p.hp < 220) p.hp = Math.min(220, p.hp + dt * 3); const a = P.yaw + Math.PI + (i - (crew.list.length - 1) / 2) * .95, r = 1.9 + (P.v > 4 ? .8 : 0), gx = P.x + Math.sin(a) * r, gz = P.z + Math.cos(a) * r, e = Math.hypot(gx - p.x, gz - p.z); if (e > (p.goto ? .7 : 1.6)) { p.goto = [gx, gz, clamp(P.v * .95 + (e - 1) * .75, 1.3, 7.1), .5]; p.face = undefined; } else { p.goto = null; if (p.state !== 'idle') { p.state = 'idle'; p.t = 1e9; } p.t = 1e9; p.face = P.yaw + (i - 1) * .8; }
  }
}
export const crewDump = () => crew.list.map(o => [o.k, Math.round(o.p ? o.p.hp : o.hp)]);
export function crewLoad(v) { dismiss(); for (const q of Array.isArray(v) ? v.slice(0, 3) : []) if (ARM[q?.[0]] && !crew.list.some(o => o.k === q[0])) crew.list.push({ k: q[0], hp: clamp(+q[1] || 220, 40, 220), ar: 80, p: null, t: 1 }); }
