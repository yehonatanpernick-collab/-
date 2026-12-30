// Locomotion: poses are read from baked clips with a separate phase for every leg, and planted feet are locked to the ground.
import * as T from 'three';
import { clamp, lerp, smooth } from './world.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), frac = x => x - Math.floor(x), wrap = x => x - Math.round(x);
const _q = Q(), _q2 = Q(), _q3 = Q(), _cq = Q(), _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _ax = V();
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
// rotate a bone about a world-space axis
export function rotW(b, axis, ang) { b.parent.getWorldQuaternion(_q); _q2.setFromAxisAngle(axis, ang); _q3.copy(_q).invert().multiply(_q2).multiply(_q); b.quaternion.premultiply(_q3); }
export function aimW(b, from, to) { _q2.setFromUnitVectors(from, to); b.parent.getWorldQuaternion(_q); _q3.copy(_q).invert().multiply(_q2).multiply(_q); b.quaternion.premultiply(_q3); }

// Bake clips into tables. defs: name -> { clip, n, stride?, repeats?, still? }
// Root motion in a gait clip is removed: the game moves the body, the clip only moves the limbs.
export function bake(scene, defs, legs) {
  const names = [], idx = {}, rest = []; scene.traverse(o => { if (o.isBone && !(o.name in idx)) { idx[o.name] = names.length; names.push(o.name); rest.push([...o.quaternion.toArray(), ...o.position.toArray()]); } });
  const nb = names.length, leg = new Int8Array(nb).fill(-1); legs.forEach((l, i) => { const top = scene.getObjectByName(l.top || l.b[0]); top.traverse(o => { if (o.isBone) leg[idx[o.name]] = i; }); });
  const T_ = {};
  for (const k in defs) {
    const { clip, n, stride, repeats = 1, still } = defs[k], D = clip.duration / repeats, loop = !!stride, N = still ? 1 : n, d = new Float32Array((N + 1) * nb * 7);
    for (let i = 0; i <= N; i++) for (let j = 0; j < nb; j++) d.set(rest[j], (i * nb + j) * 7);
    for (const t of clip.tracks) { const m = /^(.*)\.(quaternion|position)$/.exec(t.name); if (!m || !(m[1] in idx)) continue; const j = idx[m[1]], q = m[2] === 'quaternion', ip = t.createInterpolant(), L = t.values.length, dr = [0, 1, 2].map(a => q ? 0 : t.values[L - 3 + a] - t.values[a]), drift = loop && !q && Math.hypot(...dr) > 20;
      for (let i = 0; i <= N; i++) { const f = still ? 0 : i / N, v = ip.evaluate(Math.min(f * D, clip.duration)), o = (i * nb + j) * 7 + (q ? 0 : 4); for (let a = 0; a < (q ? 4 : 3); a++) d[o + a] = v[a] - (drift ? dr[a] * f / repeats : 0); } }
    if (loop) d.copyWithin(N * nb * 7, 0, nb * 7);
    T_[k] = { n: N, D, loop, d, stride: defs[k].stride, still };
  }
  return { names, idx, leg, legs, nb, T: T_, rest: names.map((_, j) => rest[j].slice(4)) };
}

export const FREE = 0, PLANT = 1, SWING = 2, STEP = 3;
export class Rig {
  // frame: the body group in which feet heights are measured. gaits: name -> { c:[contact], s:[stance share], off:[..], duty, stride }
  constructor(bk, root, frame, gaits, size, base, body) {
    this.off = bk.names.map((n, j) => body?.off[n] && !n.endsWith('Nub') ? body.off[n].map((v, a) => v - bk.rest[j][a]) : [0, 0, 0]); // where this body's joints differ from the clips' skeleton
   
    this.bk = bk; this.frame = frame; this.gaits = gaits; this.size = size; const by = {}; root.traverse(o => { if (o.isBone) by[o.name] = o; }); this.by = by; this.bones = bk.names.map(n => by[n]);
    this.w = {}; this.tm = {}; for (const k in bk.T) { this.w[k] = 0; this.tm[k] = 0; } this.w[base] = 1; this.M = 0; this.f = 0; this.duty = .6; this.moving = false; this.calm = 0; this.reach = 0; this.rise = this.tip = 0; this.fr = new Float32Array(5);
    this.legs = bk.legs.map(l => ({ b: l.b.map(n => by[n]), front: l.front, u: 0, st: FREE, lock: V(), cur: V(), o: V(), n: V(), from: V(), w: V(), t: 0, s0: 0, k: 0, ov: 0, dur: .24, h0: 0, sy: 0, step: false }));
    this.compose(); frame.updateWorldMatrix(true, true); for (const l of this.legs) l.h0 = frame.worldToLocal(l.b[3].getWorldPosition(_a)).y;
  }
  reset() { for (const l of this.legs) { l.st = FREE; l.t = 9; l.k = 1; l.sy = 0; } this.rise = this.tip = 0; this.moving = false; this.reach = 0; }
  // how far this body's own paws travel in a clip, measured once: { gait: [per leg: middle, travel] } in metres along z of the frame
  measure(names) {
    this.go = {}; const w0 = { ...this.w }, d0 = this.duty; for (const k in this.w) this.w[k] = 0; this.duty = .6;
    for (const k of names) { this.w[k] = 1; const lo = [9, 9, 9, 9], hi = [-9, -9, -9, -9]; for (let s = 0; s <= 12; s++) { for (const l of this.legs) l.u = s / 12 * .6; this.compose(); this.frame.updateWorldMatrix(true, true); this.legs.forEach((l, i) => { const z = this.frame.worldToLocal(l.b[3].getWorldPosition(_a)).z - this.frame.worldToLocal(l.b[0].getWorldPosition(_b)).z; lo[i] = Math.min(lo[i], z); hi[i] = Math.max(hi[i], z); }); } this.go[k] = lo.map((a, i) => [(a + hi[i]) / 2, hi[i] - a]); this.w[k] = 0; }
    Object.assign(this.w, w0); this.duty = d0; for (const l of this.legs) l.u = 0; this.compose(); this.frame.updateWorldMatrix(true, true);
  }
  // long, calm strides: the whole leg swings further from the shoulder and the hip than it does in the clip, until the paws travel as far as the body does
  swing(lat, fwd) {
    this.calm = 0; if (!this.go || !this.moving) return; let W = 0; for (const k in this.go) W += this.w[k]; this.calm = Math.min(W, 1); if (W < .02) return; const want = this.duty * this.st;
    this.legs.forEach((l, i) => {
      let m = 0, tr = 0; for (const k in this.go) { const g = this.go[k][i], w = this.w[k] / W; m += g[0] * w; tr += g[1] * w; }
      const a = l.b[0].getWorldPosition(_a), n = l.b[3].getWorldPosition(_b), h = Math.max(a.y - n.y, .4 * this.size), x = _c.copy(n).sub(a).dot(fwd), amp = clamp(want / Math.max(tr, .05), .5, 2.1), c = l.front ? clamp(m, 0, .07 * this.size) : clamp(m, -.02 * this.size, .05 * this.size), d = (Math.atan((c + (x - m) * amp) / h) - Math.atan(x / h)) * W; if (Math.abs(d) < 1e-4) return;
      if (l.front) { const t = l.b[0].parent; rotW(t, lat, -d * .3); t.updateWorldMatrix(false, true); } rotW(l.b[0], lat, -d * (l.front ? .7 : 1)); l.b[0].updateWorldMatrix(false, true); rotW(l.b[2], lat, d * .62); l.b[2].updateWorldMatrix(false, true);
    });
  }
  // ground speed v (m/s) -> stride frequency and the phase of each leg
  gait(dt, v, long = 1) {
    let sum = 0, st = 0, du = 0; for (const k in this.gaits) { const w = this.w[k], g = this.gaits[k], e = g.nat ? Math.sqrt(clamp(v / this.size / g.nat, .12, 3.2)) : 1; sum += w; st += w * g.stride * e; du += w * (g.calm ? g.duty : Math.min(.6, g.duty / e)); }
    const go = v > .12 && sum > .01; if (!go) { this.moving = false; this.f = 0; return; }
    const f = this.f = v / this.size / (st / sum * long); this.st = st / sum * long * this.size; this.duty = du / sum; this.M = frac(this.M + f * dt); const start = !this.moving; if (start) this.M = this.duty; this.moving = true;
    this.legs.forEach((l, i) => { let x = 0, y = 0; for (const k in this.gaits) { const a = this.gaits[k].off[i] * 6.28319, w = this.w[k]; x += Math.cos(a) * w; y += Math.sin(a) * w; } const t = frac(this.M - Math.atan2(y, x) / 6.28319); l.pu = l.u; if (start) l.u = l.pu = t; else l.u = frac(l.u + f * dt * (1 + clamp(wrap(t - l.u) * 7, -.7, 1.4))); });
  }
  compose() {
    const { bk, w, bones, legs, gaits } = this, act = []; let tot = 0; for (const k in w) if (w[k] > .003) { act.push(k); tot += w[k]; }
    const F = act.map(k => { const t = bk.T[k], g = gaits[k], r = new Float32Array(5); if (g) { legs.forEach((l, i) => { const u = l.u, du = this.duty; r[i] = frac(g.c[i] + (u < du ? u / du * g.s[i] : g.s[i] + (u - du) / (1 - du) * (1 - g.s[i]))) * t.n; }); r[4] = frac(g.c[2] + this.M) * t.n; } else r.fill(t.still ? 0 : clamp(this.tm[k] / t.D, 0, 1) * t.n); return r; });
    const nb = bk.nb; for (let j = 0; j < nb; j++) {
      let x = 0, y = 0, z = 0, c = 0, px = 0, py = 0, pz = 0; const L = bk.leg[j] < 0 ? 4 : bk.leg[j];
      for (let a = 0; a < act.length; a++) { const t = bk.T[act[a]], f = F[a][L], i = Math.min(f | 0, t.n - 1), m = f - i, W = w[act[a]] / tot, d = t.d, A = (i * nb + j) * 7, B = A + nb * 7;
        const s = d[A] * d[B] + d[A + 1] * d[B + 1] + d[A + 2] * d[B + 2] + d[A + 3] * d[B + 3] < 0 ? -m : m, n = 1 - m; let qx = d[A] * n + d[B] * s, qy = d[A + 1] * n + d[B + 1] * s, qz = d[A + 2] * n + d[B + 2] * s, qw = d[A + 3] * n + d[B + 3] * s;
        const g = (x * qx + y * qy + z * qz + c * qw < 0 ? -W : W) / Math.hypot(qx, qy, qz, qw); x += qx * g; y += qy * g; z += qz * g; c += qw * g; px += (d[A + 4] * n + d[B + 4] * m) * W; py += (d[A + 5] * n + d[B + 5] * m) * W; pz += (d[A + 6] * n + d[B + 6] * m) * W; }
      const l = Math.hypot(x, y, z, c) || 1, b = bones[j]; b.quaternion.set(x / l, y / l, z / l, c / l); const o = this.off[j]; b.position.set(px + o[0], py + o[1], pz + o[2]);
    }
  }
  // Feet: planted feet stay where they landed; a swinging foot carries its offset home; standing animals take small corrective steps.
  feet(dt, ter, o) {
    const S = this.size, air = o.air, thr = (o.loose || .10) * S, lim = .5 * S, st = (x, z) => { const h = ter.step ? ter.step(x, z) : 0; return h < lim ? h : Math.max(0, lim * 3 - h * 2); }; let busy = 0, ex = 0; // st: a stone under the paw
    // busy: paws in the air. low: a paw about to touch the ground
    const low = l => l.cur.y - ter.height(l.cur.x, l.cur.z) - l.sy - l.h0 < .035 * S; for (const l of this.legs) if (l.st === STEP || !this.moving && l.st === SWING && !low(l)) busy++;
    this.frame.updateWorldMatrix(true, true);
    this.legs.forEach((l, i) => {
      if (!isFinite(l.cur.x + l.cur.y + l.lock.x)) { l.st = FREE; l.t = 9; l.k = 1; l.cur.set(0, 0, 0); l.lock.set(0, 0, 0); } const n = l.b[3].getWorldPosition(l.n), fh = this.frame.worldToLocal(_a.copy(n)).y; l.step = false; l.t += dt; const du = this.duty, sw = l.u >= du, s = sw ? (l.u - du) / (1 - du) : 0;
      if (air) { l.st = FREE; l.t = 0; l.sy = 0; l.k = damp(l.k, 0, 18, dt); l.cur.copy(n); l.w.copy(n); if (l.k < .02) return; }
      const plant = p => { l.st = PLANT; l.t = 0; l.lock.copy(p); l.step = true; };
      if (!air) {
        l.k = damp(l.k, 1, 20, dt); const err = Math.hypot(l.lock.x - n.x, l.lock.z - n.z);
        if (l.st === FREE) { const e = st(n.x, n.z); if (n.y - ter.height(n.x, n.z) - e < l.h0 + .10 * S || l.t > (l.front ? .05 : .13)) { l.sy = e; plant(n); if (!l.front && o.landed) l.step = true; } }
        else if (Math.hypot(l.cur.x - n.x, l.cur.z - n.z) > 2 * S) { l.lock.copy(n); l.cur.copy(n); l.st = PLANT; }
        else if (this.moving) {
          if (l.st === PLANT && (sw && (l.pu < du || s < .4) || err > .62 * S || l.ov > .07 * S)) { if (!sw) { l.u = du; } l.st = SWING; l.t = 0; l.s0 = sw ? s : 0; l.o.copy(l.cur).sub(n); l.o.y = 0; }
          else if (l.st === SWING && !sw) plant(l.cur);
          else if (l.st === STEP) { if (sw) { l.st = SWING; l.s0 = s; l.o.copy(l.cur).sub(n); } else plant(l.cur); }
        } else if (l.st === SWING && low(l)) plant(l.cur); // the cat stands still: a paw close to the ground comes down where it is
        else if (l.st === SWING || l.st === PLANT && busy < 2 && (l.ov > .05 * S || err > thr * 2 || err > thr && !busy)) { if (l.st === PLANT) busy++; l.st = STEP; l.t = 0; l.from.copy(l.cur); l.dur = err > .35 * S ? .17 : .24; } // a standing cat keeps at least two paws on the ground
      }
      const c = l.cur;
      if (l.st === PLANT) { c.copy(l.lock); l.sy = damp(l.sy, st(c.x, c.z), 26, dt); c.y = ter.height(c.x, c.z) + l.sy + l.h0; }
      else if (l.st === SWING) { const q = clamp((s - l.s0) / (.9 - l.s0), 0, 1), r = 1 - smooth(0, 1, q); c.set(n.x + l.o.x * r, 0, n.z + l.o.z * r); l.sy = damp(l.sy, Math.max(st(c.x, c.z), st(n.x, n.z)), 20, dt); c.y = ter.height(c.x, c.z) + l.sy + l.h0 + (Math.min(Math.max(0, fh - l.h0), S * lerp(2, l.front ? .17 : .11, this.calm)) + .035 * S * Math.sin(Math.PI * s)) * Math.min(1, l.t / .07) * (1 - smooth(.78, 1, s)); }
      else if (l.st === STEP) { const q = clamp(l.t / l.dur, 0, 1), e = smooth(0, 1, q); c.set(lerp(l.from.x, n.x, e), 0, lerp(l.from.z, n.z, e)); l.sy = damp(l.sy, Math.max(st(c.x, c.z), st(n.x, n.z)), 20, dt); c.y = ter.height(c.x, c.z) + l.sy + l.h0 + Math.sin(Math.PI * q) * .07 * S; if (q >= 1) { l.st = PLANT; l.lock.copy(c); l.step = true; } }
      if (l.hold) { c.lerp(l.hold, l.hk); }
      _y.copy(c).sub(n).multiplyScalar(l.hold ? 1 : l.k); l.w.copy(c); const e = l.ov = this.ik(l, _y); if (l.st === PLANT && !l.hold) ex = Math.max(ex, e);
    });
    // the body rises with the paws that stand on stones
    let f = 0, b = 0; for (const l of this.legs) if (l.front) f += l.sy / 2; else b += l.sy / 2; this.rise = damp(this.rise, (f + b) / 2, 7, dt); this.tip = damp(this.tip, f - b, 7, dt);
    if (ex > .004 * S) this.reach = Math.min(this.reach + ex * .5, .11 * S); else this.reach = damp(this.reach, 0, 3, dt);
  }
  // two-bone solve that moves the third joint by d and keeps the paw's own orientation; returns how far out of reach it was
  ik(l, d) {
    if (d.lengthSq() < 1e-7) return 0; const [A, B, C] = l.b, a = A.getWorldPosition(_a), b = B.getWorldPosition(_b), c = C.getWorldPosition(_c), t = _d.copy(c).add(d); C.getWorldQuaternion(_cq);
    const L1 = a.distanceTo(b), L2 = b.distanceTo(c), mx = (L1 + L2) * .996, at = _x.copy(t).sub(a); let D = at.length(), over = 0; if (D > mx) { over = D - mx; D = mx; } D = Math.max(D, Math.abs(L1 - L2) * 1.05 + .02 * (L1 + L2)); t.copy(a).add(at.setLength(D));
    const u = b.clone().sub(a), v = c.clone().sub(b); _ax.copy(u).cross(v); if (_ax.lengthSq() < 1e-10) return over; _ax.normalize(); const cur = Math.acos(clamp(u.normalize().dot(v.normalize()), -1, 1)), want = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
    const ay = a.clone(); rotW(B, _ax, want - cur); B.updateWorldMatrix(false, true); C.getWorldPosition(_c); aimW(A, _c.sub(ay).normalize(), t.sub(ay).normalize()); A.updateWorldMatrix(false, true);
    C.parent.getWorldQuaternion(_q).invert(); C.quaternion.copy(_q.multiply(_cq)); C.updateWorldMatrix(false, true); return over;
  }
}
