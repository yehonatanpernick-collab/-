// Body mechanics: limb IK, pose blending, ragdolls and the hand-to-hand moves (motion-captured clips).
import * as T from 'three';
import { clamp, lerp, damp } from './core.js';
import * as L from './layout.js';
import { resolveCircle } from './world.js';
const v3 = () => new T.Vector3(), q4 = () => new T.Quaternion();
const a = v3(), b = v3(), c = v3(), d = v3(), e = v3(), f = v3(), m = new T.Matrix4(), q = q4(), p = q4(), r = q4(), UP = new T.Vector3(0, 1, 0);
// d = damage, s = how much balance the victim loses, r = reach, hit = moment of contact inside the clip (seconds)
export const MOVES = {
  jab: { d: 7, s: 13, r: 1.2, hit: .167, sp: 1.12, side: .35 }, cross: { d: 10, s: 20, r: 1.25, hit: .183, sp: 1.1, side: -.5 }, hook: { d: 11, s: 24, r: 1.2, hit: .2, sp: 1.12, side: 1 }, upper: { d: 14, s: 36, r: 1.2, hit: .217, sp: 1.1, side: -.8, up: 1 },
  kick: { d: 14, s: 38, r: 1.5, hit: .333, sp: 1.12, kick: 1, low: 1 }, kick2: { d: 11, s: 30, r: 1.45, hit: .348, sp: 1.15, kick: 1, low: 1, side: -1 }, kick3: { d: 19, s: 62, r: 1.5, hit: .344, sp: 1.1, kick: 1, up: 1 }, stomp: { d: 15, s: 20, r: 1.3, hit: .258, sp: 1.1, kick: 1, low: 1, floor: 1 } };
export const PUNCH = ['jab', 'cross', 'hook', 'upper'], KICK = ['kick', 'kick2', 'kick3'];

const setWorld = (o, w) => { o.parent.getWorldQuaternion(r).invert(); o.quaternion.copy(r.multiply(w)); o.updateMatrixWorld(true); };
export const turn = (o, axis, ang) => { if (!o || Math.abs(ang) < 1e-4) return; o.updateWorldMatrix(true, false); o.getWorldQuaternion(q); p.setFromAxisAngle(axis, ang); setWorld(o, p.multiply(q)); };
const basis = (x, y, z, out) => out.setFromRotationMatrix(m.makeBasis(x, y, z));
export { basis };
// two-bone limb: its end to `t`, the middle joint bending towards `pole` (a direction)
const A2 = v3(), B2 = v3();
export function limb(R, un, fn, hn, t, pole, k = 1) {
  if (k < .01) return; const U = R.b[un], F = R.b[fn], H = R.b[hn]; U.updateWorldMatrix(true, false); U.getWorldPosition(a); F.getWorldPosition(b); H.getWorldPosition(c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  if (k < 1) e.copy(c).lerp(t, k); else e.copy(t); f.copy(pole); d.copy(e).sub(a); let D = d.length(); const LL = l1 + l2, so = LL * .968; if (D > so) D = so + LL * .03 * (1 - Math.exp(-(D - so) / (LL * .03))); D = Math.max(D, Math.abs(l1 - l2) + .02); d.normalize();
  if (k < 1) { A2.copy(a).add(c).multiplyScalar(.5); A2.subVectors(b, A2); const n = A2.length(); f.normalize().multiplyScalar(k); if (n > .004) f.addScaledVector(A2, (1 - k) / n); }
  f.addScaledVector(d, -f.dot(d)).normalize(); const co = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), si = Math.sqrt(1 - co * co), el = b.copy(a).addScaledVector(d, l1 * co).addScaledVector(f, l1 * si); c.copy(a).addScaledVector(d, D);
  A2.copy(el).sub(a).normalize(); B2.copy(c).sub(el).normalize(); R.aim(un, A2, 1); R.aim(fn, B2, 1);
}
export const reach = (R, s, t, pole, k = 1) => limb(R, s + '_UpperArm', s + '_Forearm', s + '_Hand', t, pole, k);
export function handTo(R, s, x, y, k = 1) { // x: along the fingers, y: palm direction
  const H = R.b[s + '_Hand']; a.copy(x).normalize(); b.copy(y).addScaledVector(a, -y.dot(a)).normalize(); c.crossVectors(a, b); basis(a, b, c, q); H.updateWorldMatrix(true, false); H.getWorldQuaternion(p); p.slerp(q, k); setWorld(H, p); }
const Zq = q4(), Z = new T.Vector3(0, 0, 1);
export function curl(R, s, k) { for (const g of R.fing[s]) { Zq.setFromAxisAngle(Z, (g.n ? 1.35 : .5) * k); g.o.quaternion.copy(g.q).multiply(Zq); } }

// ---------- ragdoll: fifteen weighted points held together by stiff links
const PT = ['Pelvis', 'Neck', 'Head', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'], RD = [.12, .1, .1, .1, .1, .05, .05, .045, .045, .11, .11, .065, .065, .07, .07], IM = [.5, .6, 1, .7, .7, 1.4, 1.4, 1.8, 1.8, .6, .6, 1, 1, 1.4, 1.4];
const LINK = [[0, 9], [0, 10], [9, 10], [0, 1], [1, 3], [1, 4], [3, 4], [9, 3], [10, 4], [9, 4], [10, 3], [1, 2], [3, 5], [5, 7], [4, 6], [6, 8], [9, 11], [11, 13], [10, 12], [12, 14]], FAR = [[9, 13, .44], [10, 14, .44], [3, 7, .22], [4, 8, .22], [11, 12, .17], [2, 0, .6], [13, 14, .16], [7, 0, .2], [8, 0, .2], [2, 3, .19], [2, 4, .19], [7, 9, .16], [8, 10, .16], [5, 0, .24], [6, 0, .24]];
export class Doll {
  constructor(h, R, vx, vy, vz) {
    R.root.updateMatrixWorld(true); this.p = PT.map(n => R.b[n].getWorldPosition(v3())); R.b.Head.getWorldQuaternion(q); this.p[2].add(a.set(1, 0, 0).applyQuaternion(q).multiplyScalar(.13)); this.len = LINK.map(([i, j]) => this.p[i].distanceTo(this.p[j])); this.loc = R.all.map(o => o.quaternion.clone()); this.sz = h.size || 1; this.acc = 0; this.t = 0; this.still = 0; this.sleep = false; this.hitV = 0; const y0 = h.y; const sd = h.seed * 9, dt = 1 / 60;
    this.o = this.p.map((x, i) => { const k = .55 + .5 * clamp((x.y - y0) / 1.7, 0, 1); return v3().set(x.x - vx * k * dt, x.y - vy * .8 * dt, x.z - vz * k * dt).add(a.set(Math.sin(sd + i * 2.1) * .006, 0, Math.cos(sd * 1.7 + i * 3.3) * .006)); }); if (Math.hypot(vx, vz) < 4.5 && !h.air) { const fs = Math.sin(h.yaw) * dt, fc = Math.cos(h.yaw) * dt, k = .7 + (h.seed * 13 % 1) * .7, e = h.seed * 29 % 1 > .5 ? 1 : 0; for (const [i, f, u] of [[11 + e, 2.1, .2], [12 - e, 1.1, 0], [0, -.25, 1.3], [9, 0, 1.1], [10, 0, 1.1], [2, .5, -.1]]) { this.o[i].x -= fs * f * k; this.o[i].z -= fc * f * k; this.o[i].y += u * k * dt; } } // the knees give way first
    this.g = this.p.map(x => L.ground(x.x, x.z, x.y + .4).y);
  }
  push(x, y, z, i = 1) { const k = 1 / 60; for (const n of i === 2 ? [2, 1] : [i, 0, 1]) { const w = n === i ? 1 : .45; this.o[n].x -= x * k * w; this.o[n].y -= y * k * w; this.o[n].z -= z * k * w; } this.sleep = false; this.still = 0; }
  step(dt) {
    if (this.sleep) return; this.acc = Math.min(.1, this.acc + dt); const P = this.p, O = this.o; P.forEach((x, i) => { this.g[i] = Math.max(L.ground(x.x, x.z, x.y + .4).y, -.32); }); let n = 0;
    while (this.acc >= 1 / 60 && n++ < 5) {
      this.acc -= 1 / 60; this.t += 1 / 60; let mv = 0; for (let i = 0; i < 15; i++) { const x = P[i], o = O[i], dx = (x.x - o.x) * .995, dy = (x.y - o.y) * .995, dz = (x.z - o.z) * .995; o.copy(x); x.x += dx; x.y += dy - 11.5 / 3600; x.z += dz; mv = Math.max(mv, Math.abs(dx) + Math.abs(dz) + Math.abs(dy)); }
      for (let it = 0; it < 7; it++) {
        for (let k = 0; k < LINK.length; k++) { const [i, j] = LINK[k], A = P[i], B = P[j]; a.subVectors(B, A); const l = a.length() || 1e-4, s = (l - this.len[k]) / l / (IM[i] + IM[j]); A.addScaledVector(a, s * IM[i]); B.addScaledVector(a, -s * IM[j]); }
        for (const [i, j, w] of FAR) { const A = P[i], B = P[j]; a.subVectors(B, A); const l = a.length() || 1e-4, W = w * this.sz; if (l < W) { const s = (l - W) / l / (IM[i] + IM[j]) * .6; A.addScaledVector(a, s * IM[i]); B.addScaledVector(a, -s * IM[j]); } }
        b.subVectors(P[9], P[10]).normalize(); c.subVectors(P[1], P[0]).normalize(); d.crossVectors(b, c); // knees bend forward, elbows backward
        for (const [h, k, t, s, w] of [[9, 11, 13, 1, .03], [10, 12, 14, 1, .03], [3, 5, 7, -1, .02], [4, 6, 8, -1, .02]]) { e.copy(P[h]).add(P[t]).multiplyScalar(.5); const g = f.subVectors(P[k], e).dot(d) * s; if (g < w) P[k].addScaledVector(d, (w - g) * s * .4); }
        for (let i = 0; i < 15; i++) { const y = this.g[i] + RD[i]; if (P[i].y < y) { if (it === 0 && O[i].y - P[i].y > .15) this.hitV = Math.max(this.hitV, (O[i].y - P[i].y) * 60); P[i].y = y; } }
      }
      for (let i = 0; i < 15; i++) if (P[i].y < this.g[i] + RD[i] + .012) { const dx = P[i].x - O[i].x, dz = P[i].z - O[i].z, v = Math.hypot(dx, dz) * 60, k = v > 3 ? .06 : .3; O[i].x += dx * k; O[i].z += dz * k; O[i].y = lerp(O[i].y, P[i].y, .6); }
      if (mv < .0035 && this.t > .8) { if (++this.still > 18) this.sleep = true; } else this.still = 0; if (this.t > 9) this.sleep = true;
    }
    for (const i of [0, 2, 13, 14]) { const w = { x: P[i].x, z: P[i].z }; if (resolveCircle(w, .16, P[i].y + .1)) { const dx = w.x - P[i].x, dz = w.z - P[i].z; for (let k = 0; k < 15; k++) { const s = k === i ? 1 : .35; P[k].x += dx * s; P[k].z += dz * s; O[k].x += dx * s * .8; O[k].z += dz * s * .8; } } }
  }
  // which way is the chest facing: > 0 means lying on the back
  up() { b.subVectors(this.p[3], this.p[4]); c.subVectors(this.p[1], this.p[0]); return b.cross(c).normalize().y; }
  pose(R) {
    const P = this.p; R.all.forEach((o, i) => o.quaternion.copy(this.loc[i])); const u = a.subVectors(P[1], P[0]).normalize().clone(); const make = (i, j, out) => { const l = b.subVectors(P[i], P[j]); l.addScaledVector(u, -l.dot(u)).normalize(); c.crossVectors(l, u); return basis(u, c, l, out); };
    const qp = make(9, 10, q4()), qc = make(3, 4, q4()), qm = qp.clone().slerp(qc, .5); R.hip.parent.updateWorldMatrix(true, false); R.hip.position.copy(R.hip.parent.worldToLocal(a.copy(P[0]))); setWorld(R.hip, qp.clone().multiply(R.pelInv)); setWorld(R.b.Spine, qp); setWorld(R.b.Spine1, qm); setWorld(R.b.Spine2, qc);
    const nd = d.subVectors(P[2], P[1]).normalize().clone(); R.aim('Neck', nd, .6); R.aim('Head', nd, .7); for (const s of ['L', 'R']) { const i = s === 'L' ? 0 : 1; R.aim(s + '_UpperArm', d.subVectors(P[5 + i], P[3 + i]).normalize().clone(), 1); R.aim(s + '_Forearm', d.subVectors(P[7 + i], P[5 + i]).normalize().clone(), 1); R.aim(s + '_Thigh', d.subVectors(P[11 + i], P[9 + i]).normalize().clone(), 1); R.aim(s + '_Calf', d.subVectors(P[13 + i], P[11 + i]).normalize().clone(), 1); }
  }
}
