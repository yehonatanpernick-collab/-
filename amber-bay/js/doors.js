// Front doors that really open: the door is cut out of the body shell the first time a model needs it.
import * as T from 'three';
// hinge z, rear edge z, sill y, top y, how far the glass leans in
const D = { sedan: [.93, -.27, .27, 1.38, .21], suv: [.82, -.3, .34, 1.45, .2], muscle: [.8, -.95, .27, 1.25, .24], sport: [.74, -.57, .24, 1.14, .2], lux: [2.32, 1.12, .72, 2.06, .1], van: [1.18, .5, .42, 1.8, .16], pickup: [.88, -.32, .42, 1.72, .18], taxi: [.86, -.38, .3, 1.36, .22], police: [.86, -.45, .3, 1.3, .22] };
export const doorSpec = s => s.bike ? null : D[s.key];
const cache = new WeakMap(), live = [], _v = new T.Vector3(), M = new T.Matrix4(), I = new T.Matrix4(), inner = new T.MeshStandardMaterial({ color: 0x15161a, roughness: .8 }); export const doors = { hook: null, snd: null };
// split an indexed geometry by a convex volume; both halves share one vertex buffer
function cut(g, mat, planes) {
  const names = Object.keys(g.attributes), at = {}, sz = {}, n0 = g.attributes.position.count; for (const n of names) { const a = g.attributes[n], k = sz[n] = a.itemSize, o = at[n] = new Array(n0 * k); for (let i = 0; i < n0; i++) for (let j = 0; j < k; j++) o[i * k + j] = a.getComponent(i, j); }
  const P = new Array(n0 * 3); for (let i = 0; i < n0; i++) { _v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mat); P[i * 3] = _v.x; P[i * 3 + 1] = _v.y; P[i * 3 + 2] = _v.z; }
  const dist = (p, i) => p[0] * P[i * 3] + p[1] * P[i * 3 + 1] + p[2] * P[i * 3 + 2] + p[3], memo = new Map(), ix = g.index, inn = [], out = []; let n = n0;
  const mid = (a, b, t, pi) => { const key = a < b ? a + '_' + b + '_' + pi : b + '_' + a + '_' + pi; let r = memo.get(key); if (r !== undefined) return r; r = n++; memo.set(key, r); for (const q of names) { const k = sz[q], o = at[q]; for (let j = 0; j < k; j++) o[r * k + j] = o[a * k + j] + (o[b * k + j] - o[a * k + j]) * t; } for (let j = 0; j < 3; j++) P[r * 3 + j] = P[a * 3 + j] + (P[b * 3 + j] - P[a * 3 + j]) * t; return r; };
  const fan = (l, p) => { for (let i = 2; i < p.length; i++) l.push(p[0], p[i - 1], p[i]); }, count = ix ? ix.count : n0;
  for (let i = 0; i < count; i += 3) { let p = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2]; if (planes.some(q => p.every(v => dist(q, v) <= 0))) { out.push(...p); continue; }
    for (let q = 0; q < planes.length && p.length > 2; q++) { const a = [], b = []; for (let j = 0; j < p.length; j++) { const u = p[j], w = p[(j + 1) % p.length], du = dist(planes[q], u), dw = dist(planes[q], w); (du > 0 ? a : b).push(u); if (du > 0 !== dw > 0) { const m = mid(u, w, du / (du - dw), q); a.push(m); b.push(m); } } if (b.length > 2) fan(out, b); p = a; } if (p.length > 2) fan(inn, p); }
  if (!inn.length) return null; const mk = l => { const r = new T.BufferGeometry(); for (const q of names) r.setAttribute(q, at[q]); r.setIndex(l); r.boundingSphere = g.boundingSphere; r.boundingBox = g.boundingBox; return r; }; for (const q of names) at[q] = new T.Float32BufferAttribute(at[q], sz[q]); return [mk(out), mk(inn)];
}
function parts(car, sd) { const m = car.m, s = car.s, d = doorSpec(s), hw = s.w / 2; m.near.updateWorldMatrix(true, true); I.copy(m.near.matrixWorld).invert(); const l = [];
  for (const o of m.metal) { const g = o.geometry; let c = cache.get(g); if (!c) cache.set(g, c = {}); if (c[sd] === undefined) { const nm = o.material.name, soft = /Interior/.test(nm), x0 = hw * (soft ? .8 : .7), k = soft ? .02 : d[4] / (d[3] - .85); M.multiplyMatrices(I, o.matrixWorld); c[sd] = /BOTTOM/.test(nm) && s.key !== 'lux' ? null : cut(g, M, [[sd, 0, 0, -x0], [sd, k, 0, -(x0 + k * .85)], [0, 0, -1, d[0]], [0, 0, 1, -d[1]], [0, 1, 0, -d[2]], [0, -1, 0, d[3]]]); } if (c[sd]) l.push([o, g, c[sd]]); }
  return l; }
export function openDoor(car, hold = 1, sd = 1, fast) {
  if (!car.s || !doorSpec(car.s) || car.m.lod !== 0 || car.blown) return null; let e = live.find(q => q.m === car.m && q.sd === sd); if (e) { e.hold = Math.max(e.hold, hold); return e; } for (const q of [...live]) if (q.m === car.m) drop(q);
  const d = doorSpec(car.s), hx = sd * (car.s.w / 2 - .05), piv = new T.Group(); piv.position.set(hx, 0, d[0]); const l = parts(car, sd); if (!l.length) return null; M.identity();
  for (const [o, , c] of l) { const q = new T.Mesh(c[1], o.material); q.castShadow = q.receiveShadow = true; q.matrixAutoUpdate = false; q.matrix.multiplyMatrices(I, o.matrixWorld); q.matrix.premultiply(M.makeTranslation(-hx, 0, -d[0])); piv.add(q); o.geometry = c[0]; if (!/glass/.test(o.material.name)) { inner.side = T.BackSide; const b = new T.Mesh(c[1], inner); b.matrixAutoUpdate = false; b.matrix.copy(q.matrix); b.matrix.premultiply(M.makeTranslation(-sd * .035, 0, 0)); piv.add(b); } }
  car.m.near.add(piv); e = { car, m: car.m, sd, piv, l, a: 0, v: 0, hold, d, fast }; live.push(e); doors.snd?.('door', car.x, car.z); return e;
}
function drop(e) { const i = live.indexOf(e); if (i < 0) return; live.splice(i, 1); for (const [o, g, c] of e.l) if (o.geometry === c[0]) o.geometry = g; e.piv.removeFromParent(); }
export const shutDoors = car => { for (const e of [...live]) if (e.car === car) drop(e); };
export const doorAngle = (car, sd) => live.find(e => e.car === car && e.sd === sd)?.a || 0;
// a point on the open door (d = distance from the hinge as a part of the door), in world space
export function doorPoint(car, sd, y, f, out, v) { const d = doorSpec(car.s), a = doorAngle(car, sd), L = (d[0] - d[1]) * f; v.set(sd * (car.s.w / 2 - .05 + Math.sin(a) * L + out * Math.cos(a)), y, d[0] - Math.cos(a) * L + out * Math.sin(a)); return car.m.near.localToWorld(v); }
export function updateDoors(dt) { for (const e of [...live]) { const c = e.car; e.hold -= dt; if (c.m !== e.m || c.dead || c.blown || e.m.lod !== 0) { drop(e); continue; } if (Math.abs(c.speed || 0) > 7) e.hold = 0; const t = e.hold > 0 ? 1.12 : -.05, k = e.hold > 0 ? (e.fast ? 260 : 120) : 90; e.v += ((t - e.a) * k - e.v * (e.hold > 0 ? 17 : 9)) * dt; e.a += e.v * dt; if (e.a > 1.25) { e.a = 1.25; e.v *= -.2; } e.piv.rotation.y = -e.sd * Math.max(0, e.a); if (e.hold <= 0 && e.a <= .01) { doors.snd?.('slam', c.x, c.z); drop(e); } } }
