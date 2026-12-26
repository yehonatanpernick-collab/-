// The director: picks camera positions like a film crew would, keeps the subject in sight, and cuts when it is lost.
import * as T from 'three';
import { clamp, lerp, damp, TAU } from './core.js';
import * as L from './layout.js';
import { inside, raycast } from './world.js';
const _d = new T.Vector3(), _t = new T.Vector3(), _p = new T.Vector3(), sm = new T.Vector3(); let shot = null, last = '';
export const cutCine = () => { shot = null; };
const clear = (a, b) => { _d.subVectors(b, a); const l = _d.length(); if (l < .5) return true; _d.multiplyScalar(1 / l); return !raycast(a, _d, l - .7, .5, .1, false); };
const okAt = p => p.y > Math.max(L.ground(p.x, p.z, p.y + .5).y, 0) + .2 && !inside(p.x, p.y, p.z, .35);
function pick(o, mode) {
  const s = Math.sin(o.yaw), c = Math.cos(o.yaw), v = Math.hypot(o.vx, o.vz), R = Math.random; for (let i = 0; i < 14; i++) {
    const k = mode === 'idle' ? 'orbit' : mode === 'dead' ? 'crane' : mode === 'jump' ? 'side' : v < 4 ? ['orbit', 'low'][R() * 2 | 0] : ['road', 'road', 'road', 'wheel', 'rear', 'high', 'side'][R() * 7 | 0]; if (k === last && i < 8 && k !== 'road' && mode === 'drive') continue; const e = R() < .5 ? -1 : 1, S = { k, e, t: 0, d: 4.5 + R() * 3, a: R() * TAU, bad: 0, p: new T.Vector3() };
    if (k === 'road') { const ah = clamp(v * (1.5 + R() * .8), 14, 60), w = 4 + R() * 6, h = R() < .3 ? 5 + R() * 5 : .7 + R() * 1.2; S.p.set(o.x + o.vx / v * ah + o.vz / v * w * e, 0, o.z + o.vz / v * ah - o.vx / v * w * e); S.p.y = L.ground(S.p.x, S.p.z).y + h; S.d = 6; } else place(S, o, S.p);
    if (!okAt(S.p)) continue; _t.set(o.x, o.y + o.h * .6, o.z); if (!clear(S.p, _t)) continue; last = k; sm.copy(_t); return S;
  } return null;
}
function place(S, o, p) {
  const s = Math.sin(o.yaw), c = Math.cos(o.yaw), q = (l, y, f) => p.set(o.x + c * l + s * f, o.y + y, o.z - s * l + c * f), w = o.w / 2, l = o.l / 2;
  if (S.k === 'wheel') q(S.e * (w + 1.5), .55, l + 2.4); else if (S.k === 'rear') q(S.e * (w + .9), .75, -l - 2.6); else if (S.k === 'side') q(S.e * (w + 6.5 + o.l * .4), .9 + S.t * .2, 1.5 - S.t * .8); else if (S.k === 'high') q(S.e * 7, 9 + S.t * .5, -10 + S.t * 2.5); else if (S.k === 'low') q(S.e * (w + 2.2), .5, l + 2 - S.t * .3); else if (S.k === 'crane') { const a = S.a + S.t * .22, r = 2.6 + S.t * .55; p.set(o.x + Math.sin(a) * r, o.y + 1.2 + S.t * .75, o.z + Math.cos(a) * r); } else { const a = S.a + S.t * .11, r = o.l > 2 ? o.l * .9 + 2.2 : 2.9; p.set(o.x + Math.sin(a) * r, o.y + (o.l > 2 ? 1.3 : 1.45) + Math.sin(S.t * .2) * .35, o.z + Math.cos(a) * r); }
}
// o: { x, y, z, vx, vz, yaw, w, l, h }. Returns { fov, dist } or null when no position works
export function cineCam(dt, cam, o, mode) {
  if (shot && shot.mode !== mode) shot = null; let S = shot; if (S) { S.t += dt; if (S.k !== 'road') place(S, o, S.p); _t.set(o.x, o.y + o.h * .6, o.z); const D = S.p.distanceTo(_t); S.bad = !okAt(S.p) || !clear(S.p, _t) ? S.bad + dt : 0; if (S.bad > (S.k === 'road' ? .3 : .12) || S.k === 'road' && D > 48 && (o.x - S.p.x) * o.vx + (o.z - S.p.z) * o.vz > 0 || S.k !== 'road' && mode === 'drive' && S.t > S.d || S.k === 'road' && S.t > 9) S = null; }
  if (!S) { S = shot = pick(o, mode); if (!S) return null; S.mode = mode; }
  _t.set(o.x, o.y + o.h * (o.l > 2 ? .55 : .78), o.z); sm.lerp(_t, 1 - Math.exp(-dt * 40)); if (sm.distanceTo(_t) > 3) sm.copy(_t); const D = S.p.distanceTo(sm); cam.position.copy(S.p); const hh = Math.sin(S.t * 1.9) * .012 + Math.sin(S.t * 3.1) * .006; _p.copy(sm); _p.y += hh * D * .3; _p.x += Math.sin(S.t * 1.3) * .004 * D; cam.lookAt(_p);
  const want = S.k === 'road' ? clamp(Math.atan(o.l * .85 / D) * 114, 13, 58) : S.k === 'wheel' || S.k === 'rear' ? 58 : S.k === 'low' ? 46 : S.k === 'high' ? 42 : S.k === 'side' ? 40 : 40; S.f = S.f ? damp(S.f, want, 4, dt) : want; return { fov: S.f, dist: D };
}
