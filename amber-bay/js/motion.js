// Body motion: gait blending on one shared step cycle, inertial transitions between poses,
// feet that stay planted on the ground, weight shifting into turns, and eyes that follow things.
import * as T from 'three';
import { clamp, lerp, damp, angDiff, sstep } from './core.js';
import * as L from './layout.js';
import { turn, limb } from './body.js';
const v3 = () => new T.Vector3(), q4 = () => new T.Quaternion(), UP = new T.Vector3(0, 1, 0);
const a = v3(), b = v3(), c = v3(), d = v3(), q = q4(), p = q4(), r = q4(), W3 = [0, 0, 0];

// ---------- gaits: [ground speed m/s, seconds per cycle, moment the left foot lands]
export const GA = {
  walks: [.69, 1.567, .681], walk: [1.01, 1.2, .639], walkc: [1.05, 1.267, .632], walkn: [1.35, 1.067, .188], walkf: [1.5, 1.067, .688], jog: [2.41, .767, .739], run: [2.88, .733, .773], sprint: [5.84, .6, .722],
  fwalks: [.93, 1.4, .214], fwalk: [1.21, 1.2, .194], fwalkc: [.88, 1.333, .175], fwalkn: [1.32, 1.233, .189], fwalkf: [1.53, 1.033, .161], fjog: [2.27, .833, .24], frun: [2.76, .767, .261]
};
const MEN = ['walk', 'walkn', 'walkc', 'walks', 'walkn'], WOMEN = ['fwalk', 'fwalkn', 'fwalkc', 'fwalks', 'fwalkn'];
export const styleOf = (fem, seed) => (fem ? WOMEN : MEN)[seed * 97 % 5 | 0];
export const natural = h => GA[h.gs][0];
const ladder = h => h.lad ||= h.fem ? [h.gs, 'fwalkf', 'fjog', 'frun', 'sprint'] : [h.gs, 'walkf', 'jog', 'run', 'sprint'];
const KN = [[.15, .85], [.35, .8], [0, 1], [.1, 1]];
// weights of the gaits for a speed, and the step cycle moved on by exactly the distance covered
export function gait(h, v, dt, dir = 1, slow = 1) {
  const l = ladder(h), g = h.gt2 ||= { w: {}, k: 0, ph: h.seed * 7 % 1, top: l[0] }; const w = g.w; for (const n in w) w[n] = 0; let i = 0; while (i < 3 && v > GA[l[i + 1]][0]) i++;
  const s0 = GA[l[i]][0], s1 = GA[l[i + 1]][0], x = clamp((v - s0) / (s1 - s0), 0, 1), k = sstep(KN[i][0], KN[i][1], x); w[l[i]] = 1 - k; w[l[i + 1]] = (w[l[i + 1]] || 0) + k; g.top = k > .5 ? l[i + 1] : l[i];
  g.k = sstep(0, GA[l[0]][0] * .62, v); const st = lerp(GA[l[i]][0] * GA[l[i]][1], s1 * GA[l[i + 1]][1], k) * lerp(.55, 1, g.k) * (h.size || 1); g.rate = v / st * dir * slow; g.ph = (g.ph + g.rate * dt + 1) % 1; return g;
}
export const clipTime = (n, ph, dur) => ((ph + GA[n][2]) % 1 + 1) % 1 * dur;

// ---------- inertial transitions: when the animation switches, the difference fades out as a spring that keeps the speed the limbs already had
const lg = (Q, o, i) => { let { x, y, z, w } = Q; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = Math.hypot(x, y, z), k = s < 1e-5 ? 2 : 2 * Math.atan2(s, w) / s; o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k; };
const ex = (x, y, z, Q) => { const t = Math.hypot(x, y, z), k = t < 1e-5 ? .5 : Math.sin(t / 2) / t; return Q.set(x * k, y * k, z * k, Math.cos(t / 2)); };
const io = R => R.io ||= { n: R.all.length, raw: new Float32Array(R.all.length * 4), q1: new Float32Array(R.all.length * 4), q0: new Float32Array(R.all.length * 4), x: new Float32Array(R.all.length * 3), v: new Float32Array(R.all.length * 3), P1: v3(), P0: v3(), px: v3(), pv: v3(), rp: v3(), w: new Float32Array(R.all.length * 3), wok: false, hl: .1, on: false, ok: 0, go: 0, dt: 1 / 60 };
export function resetPose(R) { const I = io(R); I.ok = 0; I.go = 0; I.on = false; I.rawOk = false; }
// blend from whatever the body looks like right now (used after ragdolls)
export function remember(R, dur = .3) { const I = io(R); R.all.forEach((o, i) => { o.quaternion.toArray(I.q1, i * 4); o.quaternion.toArray(I.q0, i * 4); }); I.P1.copy(R.hip.position); I.P0.copy(I.P1); I.ok = 1; I.go = dur * .32; I.keep = true; I.rawOk = false; }
export const shiftHip = (R, x, z) => { const I = io(R); I.P1.x += x; I.P1.z += z; I.P0.x += x; I.P0.z += z; };
export function shift(R, hl) { const I = io(R); if (I.ok && !I.keep) I.go = I.go ? Math.min(I.go, hl) : hl; }
export function before(R) { const I = io(R); if (!I.rawOk) return; R.all.forEach((o, i) => o.quaternion.fromArray(I.raw, i * 4)); R.hip.position.copy(I.rp); }
export function settle(R, dt, jerk = 9) {
  const I = io(R); // a joint that suddenly takes another way round (blending far-apart poses) is caught here and eased too
  { const it = 1 / Math.max(dt, .004), ok = I.rawOk && I.wok && I.ok && !I.go; let hit = 0; if (I.rawOk) for (let i = 0; i < I.n; i++) { const j = i * 3; q.copy(R.all[i].quaternion); p.fromArray(I.raw, i * 4).invert().premultiply(q); lg(p, W3, 0); let e = 0; for (let k = 0; k < 3; k++) { W3[k] *= it; e += Math.abs(W3[k] - I.w[j + k]); } if (ok && e > jerk) { if (!hit) { hit = 1; if (!I.on) { I.x.fill(0); I.v.fill(0); I.px.set(0, 0, 0); I.pv.set(0, 0, 0); I.hl = .1; I.on = true; } } const Q = p.fromArray(I.q1, i * 4); r.copy(q).invert().premultiply(Q); lg(r, I.x, j); r.fromArray(I.q0, i * 4).invert().premultiply(Q); lg(r, I.v, j); const iv = 1 / Math.max(I.dt, .004); for (let k = 0; k < 3; k++) { I.v[j + k] = clamp(I.v[j + k] * iv, -9, 9) - W3[k] * 0; I.w[j + k] = 0; } } else for (let k = 0; k < 3; k++) I.w[j + k] = W3[k]; } I.wok = I.rawOk; }
  R.all.forEach((o, i) => o.quaternion.toArray(I.raw, i * 4)); I.rp.copy(R.hip.position); I.rawOk = true;
  if (I.go) { I.wok = false;
    I.hl = I.go; I.go = 0; I.on = true; const it = I.keep ? 0 : 1 / Math.max(I.dt, .004); I.keep = false; for (let i = 0; i < I.n; i++) { q.fromArray(I.q1, i * 4); p.copy(R.all[i].quaternion).invert(); p.premultiply(q); lg(p, I.x, i * 3); p.fromArray(I.q0, i * 4).invert().premultiply(q); lg(p, I.v, i * 3); for (let k = 0; k < 3; k++) I.v[i * 3 + k] = clamp(I.v[i * 3 + k] * it, -9, 9); }
    I.px.subVectors(I.P1, R.hip.position); I.pv.subVectors(I.P1, I.P0).multiplyScalar(it).clampLength(0, 150);
  }
  if (I.on) {
    const y = .6931 * 2 / I.hl, e = Math.exp(-y * dt); let mx = 0; for (let i = 0; i < I.n; i++) { const j = i * 3; for (let k = j; k < j + 3; k++) { const x = I.x[k], m = I.v[k] + x * y; I.x[k] = e * (x + m * dt); I.v[k] = e * (I.v[k] - m * y * dt); } const s = Math.abs(I.x[j]) + Math.abs(I.x[j + 1]) + Math.abs(I.x[j + 2]); if (s > mx) mx = s; if (s > 1e-4) R.all[i].quaternion.premultiply(ex(I.x[j], I.x[j + 1], I.x[j + 2], q)); }
    a.copy(I.pv).addScaledVector(I.px, y); I.px.addScaledVector(a, dt).multiplyScalar(e); I.pv.addScaledVector(a, -y * dt).multiplyScalar(e); R.hip.position.add(I.px); if (mx < .004 && I.px.lengthSq() < .01) I.on = false;
  }
  const t = I.q0; I.q0 = I.q1; I.q1 = t; R.all.forEach((o, i) => o.quaternion.toArray(I.q1, i * 4)); I.P0.copy(I.P1); I.P1.copy(R.hip.position); I.dt = dt; if (!I.ok) { I.q0.set(I.q1); I.P0.copy(I.P1); I.ok = 1; }
}

// ---------- weight: the body leans into speed changes and turns
export function weigh(h, dt) {
  const m = h.mo ||= { x: h.x, z: h.z, vx: 0, vz: 0, ax: 0, az: 0, lx: 0, lz: 0, sq: 0, sv: 0, pel: 0, hy: 0, hp: 0, hv: 0, pv: 0, air: 0, tired: 0, yw: h.yaw, yr: 0 }; if (dt <= 0) return m;
  let vx = (h.x - m.x) / dt, vz = (h.z - m.z) / dt; m.x = h.x; m.z = h.z; if (vx * vx + vz * vz > 200) { vx = m.vx; vz = m.vz; } const k = 1 - Math.exp(-14 * dt), ox = m.vx, oz = m.vz; m.vx += (vx - ox) * k; m.vz += (vz - oz) * k; const kk = 1 - Math.exp(-9 * dt); m.ax += (clamp((m.vx - ox) / dt, -14, 14) - m.ax) * kk; m.az += (clamp((m.vz - oz) / dt, -14, 14) - m.az) * kk;
  const s = Math.sin(h.yaw), co = Math.cos(h.yaw), f = m.ax * s + m.az * co, l = m.ax * co - m.az * s, sp = Math.hypot(m.vx, m.vz), run = sstep(2, 6, sp), g = h.air ? 0 : 1; m.lx = damp(m.lx, clamp(f * .017 + run * .075, -.13, .2) * g, 9, dt); m.lz = damp(m.lz, clamp(-l * .024, -.21, .21) * g, 9, dt);
  let r = angDiff(m.yw, h.yaw) / dt; m.yw = h.yaw; if (Math.abs(r) > 14) r = 0; m.yr = damp(m.yr, r, 10, dt);
  if (m.fly && !h.air) m.sv -= Math.min(5.6, Math.abs(m.vy || 0) * .9); m.fly = h.air; /* the landing gives one push, on the frame of touchdown */ m.air = damp(m.air, h.air ? 1 : 0, h.air ? 9 : 16, dt); if (!h.air) { if (m.air < .02) m.air = 0; } else m.vy = h.vy;
  const y = 11, j = m.sv + y * m.sq, e = Math.exp(-y * dt); m.sq = clamp((m.sq + j * dt) * e, -.42, .1); m.sv = (m.sv - y * j * dt) * e; m.tired = clamp(m.tired + (sp > 4.8 || h.mv ? dt * .12 : -dt * .06), 0, 1); return m;
}
// ---------- eyes: head, neck and chest share the turn towards a point or direction
export function gaze(h, R, m, dt, k = 1) {
  let y = 0, x = 0; const e = h.eye; if (e && k > 0) { if (e.look) { y = angDiff(h.yaw, e.y); x = e.x; } else { const dx = e.x - h.x, dz = e.z - h.z, D = Math.hypot(dx, dz) || 1; y = angDiff(h.yaw, Math.atan2(dx, dz)); x = Math.atan2((e.y ?? 0) + (e.h ?? 1.55) - h.y - 1.6 * (h.size || 1), D); } if (Math.abs(y) > 1.9) { y = Math.abs(y) > 2.5 ? 0 : Math.sign(y) * 1.1; x *= .3; } y = clamp(y, -1.15, 1.15) * k; x = clamp(x, -.5, .4) * k; }
  y += clamp(m.yr * .11, -.45, .45) * (e ? .35 : 1); const w = 8, E = Math.exp(-w * dt); let u = m.hy - y, j = m.hv + w * u; m.hy = y + (u + j * dt) * E; m.hv = (m.hv - w * j * dt) * E; u = m.hp - x; j = m.pv + w * u; m.hp = x + (u + j * dt) * E; m.pv = (m.pv - w * j * dt) * E;
  if (m.air > .02 && k === 1 && !h.gunOut && !h.drawn) { const q = m.air * (1 - .55 * sstep(2, 6, Math.hypot(m.vx, m.vz))), up = .45 + clamp(m.vy || 0, -4, 4) * .07; c.set(-Math.cos(h.yaw), 0, Math.sin(h.yaw)); for (const [n, e] of [['L', 1], ['R', .85]]) { turn(R.b[n + '_UpperArm'], c, q * up * e); turn(R.b[n + '_Forearm'], c, q * .75 * e); } } // arms swing up with the jump and open again on the way down
  if (Math.abs(m.hy) > .015) { turn(R.b.Spine2, UP, m.hy * .22); turn(R.b.Neck, UP, m.hy * .3); turn(R.b.Head, UP, m.hy * .42); } if (Math.abs(m.hp) > .02) { const t = h.yaw + m.hy; c.set(-Math.cos(t), 0, Math.sin(t)); turn(R.b.Neck, c, m.hp * .4); turn(R.b.Head, c, m.hp * .5); }
}
// ---------- feet: planted while they carry weight, stepping when the body has moved too far, always at the height of the ground under them
const SIDES = ['L', 'R'];
export function feet(h, R, m, dt, o) {
  const F = R.ft ||= { L: { on: 0, x: 0, z: 0, ox: 0, oz: 0, oy: 0, a: 0, oa: 0, st: 0, gy: 0 }, R: { on: 0, x: 0, z: 0, ox: 0, oz: 0, oy: 0, a: 0, oa: 0, st: 0, gy: 0 }, rx: h.x, rz: h.z }; if (R.ftNew || Math.hypot(h.x - F.rx, h.z - F.rz) > 1.2) { for (const s of SIDES) Object.assign(F[s], { on: 0, ox: 0, oz: 0, oy: 0, oa: 0, st: 0, gy: 0 }); R.ftNew = false; } F.rx = h.x; F.rz = h.z;
  const g = h.gt2, idle = o.idle, ph = g?.ph || 0; let low = 0; for (const s of SIDES) {
    const f = F[s], H = R.b[s + '_Foot']; H.getWorldPosition(f.w ||= v3()); const w = f.w, other = F[s === 'L' ? 'R' : 'L'], x = w.x, z = w.z;
    if (idle) {
      if (f.st > 0) { f.st += dt / (.27 + .1 * f.len); const u = sstep(0, 1, f.st); f.ox = f.sx * (1 - u); f.oz = f.sz * (1 - u); f.oa = f.sa * (1 - u); f.lift = Math.sin(Math.min(1, f.st) * Math.PI) * (.045 + .09 * f.len); if (f.st >= 1) { f.st = 0; f.lift = 0; f.on = 1; f.x = x; f.z = z; f.a = h.yaw; f.ox = f.oz = f.oa = 0; } }
      else { if (!f.on) { f.on = 1; f.x = x + f.ox; f.z = z + f.oz; f.a = h.yaw + f.oa; } f.ox = f.x - x; f.oz = f.z - z; f.oa = angDiff(h.yaw, f.a); const D = Math.hypot(f.ox, f.oz), A = Math.abs(f.oa); f.t = (f.t || 0) + dt; if (!(other.st > 0) && (D > .13 || A > .5 || f.t > .7 && (D > .055 || A > .22))) { f.st = .001; f.sx = f.ox; f.sz = f.oz; f.sa = f.oa; f.len = Math.min(1, D * 2 + A * .5); f.t = 0; } if (D > .5) { f.on = 0; f.ox = f.oz = 0; } }
    } else {
      f.st = 0; f.lift = damp(f.lift || 0, 0, 14, dt); const u = (s === 'L' ? ph : (ph + .5) % 1), hold = o.plant === 2 ? u > .165 && u < .325 : o.plant && u > .05 && u < .5; if (o.plant === 2 && !h.air) f.lift = Math.max(f.lift, .072 - (w.y - h.y)); if (hold) { if (!f.on) { f.on = 1; f.x = x + f.ox; f.z = z + f.oz; f.a = h.yaw + f.oa; } f.ox = f.x - x; f.oz = f.z - z; f.oa = clamp(angDiff(h.yaw, f.a), -.6, .6); const D = Math.hypot(f.ox, f.oz); if (D > .18) { const k = .18 / D; f.ox *= k; f.oz *= k; f.x = x + f.ox; f.z = z + f.oz; } } else { f.on = 0; const k = Math.exp(-10 * dt); f.ox *= k; f.oz *= k; f.oa *= k; }
    }
    const gy = h.air ? 0 : clamp(L.ground(x + f.ox, z + f.oz, h.y + .45).y - h.y, -.42, .42); f.gy = damp(f.gy, gy, 16, dt); if (f.gy < low) low = f.gy;
  }
  m.pel = damp(m.pel, low, 13, dt); return m;
}
export function plant(h, R, m) { // after the hips have moved: legs reach for their feet
  const F = R.ft; for (const s of SIDES) {
    const f = F[s], H = R.b[s + '_Foot'], K = R.b[s + '_Calf'], U = R.b[s + '_Thigh'], up = f.gy + (f.lift || 0) + m.air * (s === 'L' ? .1 : .24) * clamp(1 + Math.min(0, m.vy || 0) * .2, .3, 1); a.copy(f.w); a.x += f.ox; a.z += f.oz; a.y += up; H.getWorldPosition(b); if (a.distanceToSquared(b) < 1e-5 && Math.abs(f.oa) < .01) continue;
    H.getWorldQuaternion(q); if (Math.abs(f.oa) > .005) q.premultiply(p.setFromAxisAngle(UP, f.oa)); const Q = f.q ||= q4(); Q.copy(q); d.copy(a); U.getWorldPosition(a); K.getWorldPosition(c); b.add(a).multiplyScalar(.5); c.sub(b); const fw = b.set(Math.sin(h.yaw + f.oa * .5), 0, Math.cos(h.yaw + f.oa * .5)); c.addScaledVector(fw, .05); limb(R, s + '_Thigh', s + '_Calf', s + '_Foot', d, c); H.parent.getWorldQuaternion(p).invert(); H.quaternion.copy(p.multiply(Q)); H.updateMatrixWorld(true);
  }
}
