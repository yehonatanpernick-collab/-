// Turns a scanned tree of millions of triangles into a light one (runs in a browser page, driven by tree.mjs):
// the wood is simplified, the leaves are gathered into clusters, and every cluster becomes crossing cards that carry
// pictures of the tree's own foliage.
import * as T from 'three';
import { MeshoptSimplifier as MS } from '/mo/meshopt_simplifier.js';

const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const COMP = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export async function open(url) {
  const g = await (await fetch(url)).json(), dir = url.slice(0, url.lastIndexOf('/') + 1), bin = await (await fetch(dir + g.buffers[0].uri)).arrayBuffer();
  const acc = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], C = COMP[a.componentType], n = NUM[a.type], off = (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || 0; if (!st || st === n * C.BYTES_PER_ELEMENT) return new C(bin.slice(off, off + a.count * n * C.BYTES_PER_ELEMENT)); const o = new C(a.count * n), dv = new C(bin); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = dv[(off + i * st) / C.BYTES_PER_ELEMENT + k]; return o; };
  return { g, dir, acc };
}
// one named object (or all), its parts grouped by a filter on the material name
export function gather(f, node, filt, keep = false) {
  const P = [], N = [], U = [], I = []; let base = 0;
  for (const nd of f.g.nodes) {
    if (nd.mesh === undefined || node && !new RegExp(node).test(nd.name)) continue; const m = new T.Matrix4().compose(new T.Vector3(...(keep && nd.translation || [0, 0, 0])), new T.Quaternion(...(nd.rotation || [0, 0, 0, 1])), new T.Vector3(...(nd.scale || [1, 1, 1]))), nm = new T.Matrix3().getNormalMatrix(m), v = new T.Vector3();
    for (const p of f.g.meshes[nd.mesh].primitives) {
      if (!filt(f.g.materials[p.material].name)) continue; const a = f.acc(p.attributes.POSITION), n = f.acc(p.attributes.NORMAL), u = f.acc(p.attributes.TEXCOORD_0), i = f.acc(p.indices), c = a.length / 3;
      for (let k = 0; k < c; k++) { v.fromArray(a, k * 3).applyMatrix4(m).toArray(a, k * 3); v.fromArray(n, k * 3).applyMatrix3(nm).normalize().toArray(n, k * 3); }
      P.push(a); N.push(n); U.push(u); const j = new Uint32Array(i.length); for (let k = 0; k < i.length; k++) j[k] = i[k] + base; I.push(j); base += c;
    }
  }
  const cat = (L, C) => { const o = new C(L.reduce((s, a) => s + a.length, 0)); let k = 0; for (const a of L) { o.set(a, k); k += a.length; } return o; };
  return { p: cat(P, Float32Array), n: cat(N, Float32Array), u: cat(U, Float32Array), i: cat(I, Uint32Array) };
}
// connected pieces: single leaves or sprays
function pieces(m) {
  const n = m.p.length / 3, par = new Int32Array(n).map((_, i) => i), find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  // corners in the same place belong together: a plain hash table, a big tree has millions of needles
  let M = 1; while (M < n * 2) M *= 2; const tab = new Int32Array(M).fill(-1), Q = new Int32Array(n * 3); for (let i = 0; i < n * 3; i++) Q[i] = Math.round(m.p[i] * 2e4);
  for (let i = 0; i < n; i++) { const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2]; let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791); h = (h ^ h >>> 15) & M - 1; for (; ;) { const o = tab[h]; if (o < 0) { tab[h] = i; break; } if (Q[o * 3] === x && Q[o * 3 + 1] === y && Q[o * 3 + 2] === z) { par[find(i)] = find(o); break; } h = h + 1 & M - 1; } }
  for (let t = 0; t < m.i.length; t += 3) { const a = find(m.i[t]), b = find(m.i[t + 1]), c = find(m.i[t + 2]); par[b] = a; par[find(c)] = find(a); }
  const id = new Map(), L = []; const tri = new Uint32Array(m.i.length / 3);
  for (let t = 0; t < tri.length; t++) { const r = find(m.i[t * 3]); let k = id.get(r); if (k === undefined) { id.set(r, k = L.length); L.push({ x: 0, y: 0, z: 0, a: 0, t: [] }); } tri[t] = k; const [A, B, C] = [0, 1, 2].map(j => m.i[t * 3 + j] * 3), P = m.p, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2], ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 + 1e-12, o = L[k]; o.a += ar; o.x += ar * (P[A] + P[B] + P[C]) / 3; o.y += ar * (P[A + 1] + P[B + 1] + P[C + 1]) / 3; o.z += ar * (P[A + 2] + P[B + 2] + P[C + 2]) / 3; o.t.push(t); }
  for (const o of L) { o.x /= o.a; o.y /= o.a; o.z /= o.a; } return L;
}
function kmeans(L, K, r, flat = 1) { // flat > 1: clusters prefer to be wide and low
  const C = []; const W = L.reduce((s, o) => s + o.a, 0); C.push({ ...L[r() * L.length | 0] }); const D = new Float64Array(L.length).fill(1e9), d2 = (a, b) => (a.x - b.x) ** 2 + ((a.y - b.y) * flat) ** 2 + (a.z - b.z) ** 2;
  while (C.length < K) { let s = 0; const c = C[C.length - 1]; for (let i = 0; i < L.length; i++) { D[i] = Math.min(D[i], d2(L[i], c)); s += D[i] * L[i].a; } let q = r() * s, i = 0; for (; i < L.length - 1; i++) { q -= D[i] * L[i].a; if (q <= 0) break; } C.push({ x: L[i].x, y: L[i].y, z: L[i].z }); }
  const own = new Int32Array(L.length);
  for (let it = 0; it < 9; it++) {
    const S = C.map(() => [0, 0, 0, 0]); let mx = -1e9, mn = 1e9; for (const c of C) { mx = Math.max(mx, c.y); mn = Math.min(mn, c.y); } const nb = 48, H = Array.from({ length: nb }, () => []), hb = y => Math.min(nb - 1, Math.max(0, (y - mn) / (mx - mn + 1e-9) * nb | 0)); C.forEach((c, j) => H[hb(c.y)].push(j)); const bw = (mx - mn) / nb * flat;
    for (let i = 0; i < L.length; i++) { const o = L[i], b0 = hb(o.y); let b = 1e9, w = 0; for (let e = 0; e < nb; e++) { if (e && (e - 1) * bw * ((e - 1) * bw) > b) break; for (const k of e ? [b0 - e, b0 + e] : [b0]) if (H[k]) for (const j of H[k]) { const d = d2(o, C[j]); if (d < b) { b = d; w = j; } } } own[i] = w; const s = S[w]; s[0] += o.x * o.a; s[1] += o.y * o.a; s[2] += o.z * o.a; s[3] += o.a; }
    C.forEach((c, j) => { const s = S[j]; if (s[3] > 0) { c.x = s[0] / s[3]; c.y = s[1] / s[3]; c.z = s[2] / s[3]; } });
  }
  C.forEach(c => { c.l = []; }); own.forEach((w, i) => C[w].l.push(i)); return C.filter(c => c.l.length);
}
// principal axes of a cloud of points (Jacobi)
function axes(P, W) {
  const m = [0, 0, 0]; let s = 0; for (let i = 0; i < W.length; i++) { for (let k = 0; k < 3; k++) m[k] += P[i * 3 + k] * W[i]; s += W[i]; } for (let k = 0; k < 3; k++) m[k] /= s; const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let i = 0; i < W.length; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) A[a][b] += (P[i * 3 + a] - m[a]) * (P[i * 3 + b] - m[b]) * W[i] / s;
  for (let it = 0; it < 24; it++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) { if (Math.abs(A[p][q]) < 1e-14) continue; const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.hypot(th, 1)), c = 1 / Math.hypot(t, 1), n = t * c; for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - n * y; A[k][q] = n * x + c * y; } for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - n * y; A[q][k] = n * x + c * y; } for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - n * y; V[k][q] = n * x + c * y; } }
  const o = [0, 1, 2].sort((a, b) => A[b][b] - A[a][a]); return { m: new T.Vector3(...m), e: o.map(j => new T.Vector3(V[0][j], V[1][j], V[2][j]).normalize()), s: o.map(j => Math.sqrt(Math.max(A[j][j], 1e-12))) };
}
// joins corners that sit in the same place on the same spot of the picture
function weld(m) {
  const map = new Map(), id = new Uint32Array(m.p.length / 3), P = [], N = [], U = []; for (let i = 0; i < id.length; i++) { const k = `${Math.round(m.p[i * 3] * 5e3)},${Math.round(m.p[i * 3 + 1] * 5e3)},${Math.round(m.p[i * 3 + 2] * 5e3)},${Math.round(m.u[i * 2] * 1e3)},${Math.round(m.u[i * 2 + 1] * 1e3)}`; let j = map.get(k); if (j === undefined) { map.set(k, j = P.length / 3); P.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); N.push(0, 0, 0); U.push(m.u[i * 2], m.u[i * 2 + 1]); } id[i] = j; for (let c = 0; c < 3; c++) N[j * 3 + c] += m.n[i * 3 + c]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } const I = []; for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [id[m.i[t]], id[m.i[t + 1]], id[m.i[t + 2]]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  return { p: new Float32Array(P), n: new Float32Array(N), u: new Float32Array(U), i: new Uint32Array(I) };
}
const toTex = async (url, srgb) => { const t = await new T.TextureLoader().loadAsync(url); t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
const geoOf = (m, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.p, 3)); g.setAttribute('normal', new T.BufferAttribute(m.n, 3)); g.setAttribute('uv', new T.BufferAttribute(m.u, 2)); g.setIndex(new T.BufferAttribute(idx, 1)); return g; };

// how much sky a point inside the crown sees
function skyMap(L, box, cells) {
  const s = Math.max(box[1].x - box[0].x, box[1].y - box[0].y, box[1].z - box[0].z) / cells, n = ['x', 'y', 'z'].map(k => Math.ceil((box[1][k] - box[0][k]) / s) + 1), G = new Float32Array(n[0] * n[1] * n[2]);
  for (const o of L) { const i = (o.x - box[0].x) / s | 0, j = (o.y - box[0].y) / s | 0, k = (o.z - box[0].z) / s | 0; G[(k * n[1] + j) * n[0] + i] += o.a / (s * s); }
  const dirs = []; for (let i = 0; i < 40; i++) { const y = -.25 + 1.25 * (i + .5) / 40, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)); dirs.push([Math.cos(a) * r, y, Math.sin(a) * r, .35 + Math.max(y, 0)]); } const W = dirs.reduce((a, d) => a + d[3], 0);
  return p => { let v = 0; for (const d of dirs) { let t = s * 1.2, o = 0; for (let k = 0; k < cells * 1.8; k++, t += s) { const i = (p.x + d[0] * t - box[0].x) / s | 0, j = (p.y + d[1] * t - box[0].y) / s | 0, q = (p.z + d[2] * t - box[0].z) / s | 0; if (i < 0 || j < 0 || q < 0 || i >= n[0] || j >= n[1] || q >= n[2]) { if (p.y + d[1] * t > box[1].y || t > s * cells) break; continue; } o += G[(q * n[1] + j) * n[0] + i]; } v += d[3] * Math.exp(-o * .55); } return v / W; };
}
function simplify(m, tris, err = .05, prune = true) {
  const at = new Float32Array(m.p.length / 3 * 3); at.set(m.n); // weld first: scans repeat vertices along texture seams, which would hold the mesh together
  const map = new Map(), id = new Uint32Array(m.p.length / 3), P = [], N = []; for (let i = 0; i < id.length; i++) { const k = `${Math.round(m.p[i * 3] * 1e4)},${Math.round(m.p[i * 3 + 1] * 1e4)},${Math.round(m.p[i * 3 + 2] * 1e4)}`; let j = map.get(k); if (j === undefined) { map.set(k, j = P.length / 3); P.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); N.push(0, 0, 0); } id[i] = j; for (let c = 0; c < 3; c++) N[j * 3 + c] += m.n[i * 3 + c]; }
  let I = []; for (let t = 0; t < m.i.length; t += 3) { const a = id[m.i[t]], b = id[m.i[t + 1]], c = id[m.i[t + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } I = new Uint32Array(I); const p = new Float32Array(P), n = new Float32Array(N); for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  let [j, e] = MS.simplifyWithAttributes(I, p, 3, n, 3, [.3, .3, .3], null, tris * 3, err, prune ? ['Prune'] : []); if (j.length > tris * 3 * 1.3) { [j, e] = MS.simplifySloppy(j, p, 3, null, tris * 3, .5); }
  const [re, cnt] = MS.compactMesh(j), q = new Float32Array(cnt * 3), w = new Float32Array(cnt * 3); for (let i = 0; i < re.length; i++) if (re[i] !== 0xffffffff) for (let c = 0; c < 3; c++) { q[re[i] * 3 + c] = p[i * 3 + c]; w[re[i] * 3 + c] = n[i * 3 + c]; }
  return { p: q, n: w, i: j, err: e };
}

let R; const renderer = () => R ||= new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true, canvas: document.getElementById('c') });
/* o: { url, node, leaf, wood (material name filters), diff, alpha, wdiff, K clusters, T tiles, px, flat, size (cards bigger than the cluster), wood tris [near, far], seed, lift } */
export async function tree(o) {
  await MS.ready; const f = await open(o.url), re = s => { const r = new RegExp(s); return n => r.test(n); }, leaf = gather(f, o.node, re(o.leaf)), wood = o.wood ? gather(f, o.node, re(o.wood)) : null, r = rng(o.seed || 7), t0 = performance.now(), log = [];
  const L = pieces(leaf), Ks = [o.Kp || o.K[0], ...o.K], Cs = Ks.map(K => kmeans(L, K, r, o.flat || 1)), C = Cs[0]; log.push(`leaves ${L.length} tris ${leaf.i.length / 3} clusters ${Cs.map(c => c.length)} ${(performance.now() - t0 | 0)}ms`);
  const lo = new T.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(), v = new T.Vector3(); for (const l of L) { v.set(l.x, l.y, l.z); lo.min(v); hi.max(v); } const mid = lo.clone().add(hi).multiplyScalar(.5), sky = skyMap(L, [lo, hi], 26);
  for (const c of Cs.flat()) {
    const P = [], W = []; for (const k of c.l) for (const t of L[k].t) for (let j = 0; j < 3; j++) { const q = leaf.i[t * 3 + j]; P.push(leaf.p[q * 3], leaf.p[q * 3 + 1], leaf.p[q * 3 + 2]); W.push(L[k].a / L[k].t.length / 3); }
    const A = axes(P, W); c.m = A.m; const [a, b, n] = A.e, out = c.m.clone().sub(new T.Vector3(0, o.up ? c.m.y : mid.y - (hi.y - lo.y) * .15, 0)); if (a.dot(out) < 0) a.negate(); if (n.y < 0) n.negate(); b.crossVectors(n, a); // a points outwards, n up
    const pr = [a, b, n].map(e => { const q = []; for (let i = 0; i < W.length; i += 3) q.push((P[i * 3] - A.m.x) * e.x + (P[i * 3 + 1] - A.m.y) * e.y + (P[i * 3 + 2] - A.m.z) * e.z); q.sort((x, y) => x - y); return [q[q.length * .015 | 0], q[q.length * .985 | 0]]; });
    c.e = [a, b, n]; c.x = pr; c.c = c.m.clone(); [a, b, n].forEach((e, k) => c.c.addScaledVector(e, (pr[k][0] + pr[k][1]) / 2)); c.h = pr.map(q => (q[1] - q[0]) / 2); c.area = c.l.reduce((s, k) => s + L[k].a, 0); c.fill = c.area / (4 * c.h[0] * c.h[1]); c.sky = sky(c.c);
  }
  // pictures: well filled clusters of typical shape
  const med = a => a.sort((x, y) => x - y)[a.length >> 1], ma = med(C.map(c => c.area)), asp = med(C.map(c => c.h[1] / c.h[0])), rank = [...C].filter(c => c.area > ma * .8).sort((x, y) => (y.fill - x.fill) + 1.2 * (Math.abs(x.h[1] / x.h[0] - asp) - Math.abs(y.h[1] / y.h[0] - asp))), tiles = []; for (const c of rank) { if (tiles.length >= o.T) break; if (tiles.every(t => t.c.distanceTo(c.c) > c.h[0])) tiles.push(c); }
  const g = renderer(), S = 4, px = o.px, cols = o.cols || 4, rows = Math.ceil(o.T / cols); g.setPixelRatio(1); g.setSize(cols * px, rows * px); g.outputColorSpace = T.LinearSRGBColorSpace; const tx = { d: await toTex(f.dir + o.diff, 1), a: await toTex(f.dir + (o.alpha || o.diff), 0), w: o.wdiff ? await toTex(f.dir + o.wdiff, 1) : null };
  const mat = (d, a, cut) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { d: { value: d }, a: { value: a }, N: { value: new T.Vector3() }, D: { value: new T.Vector2() } }, vertexShader: 'varying vec2 u;varying vec3 n;varying float z;uniform vec3 N;void main(){u=uv;n=normal;vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: `uniform sampler2D d,a;uniform vec3 N;uniform vec2 D;varying vec2 u;varying vec3 n;varying float z;void main(){${cut ? 'if(texture2D(a,u).r<.42)discard;' : ''}vec3 c=texture2D(d,u).rgb;float k=(z-D.x)/D.y;c*=mix(1.12,.50,clamp(k,0.,1.))*mix(.70,1.10,abs(dot(normalize(n),N)));gl_FragColor=vec4(c,1.);}` });
  const mL = mat(tx.d, tx.a, !!o.alpha), mW = tx.w && mat(tx.w, tx.w, 0), rt = new T.WebGLRenderTarget(px * S, px * S), sc = new T.Scene(), cv = document.createElement('canvas'); cv.width = cols * px; cv.height = rows * px; const cx = cv.getContext('2d', { willReadFrequently: true }), buf = new Uint8Array(px * S * px * S * 4), enc = x => 255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055);
  const wt = wood && new Float32Array(wood.i.length / 3 * 3); if (wood) for (let t = 0; t < wt.length / 3; t++) for (let k = 0; k < 3; k++) wt[t * 3 + k] = (wood.p[wood.i[t * 3] * 3 + k] + wood.p[wood.i[t * 3 + 1] * 3 + k] + wood.p[wood.i[t * 3 + 2] * 3 + k]) / 3;
  const gm = o.grow || 1.0;
  tiles.forEach((c, k) => {
    sc.clear(); const [a, b, n] = c.e, H = [c.h[0] * 1.04, c.h[1] * 1.04]; // neighbours that reach into the picture belong to it too
    // only whole leaves, and a ragged round outline: a picture must never end in a straight cut
    const idx = [], D = new T.Vector3(), ph = [r() * 6.3, r() * 6.3, r() * 6.3], lim = (x, y) => { const t = Math.atan2(y, x); return Math.hypot(x, y) / (.72 + .13 * Math.sin(t * 2 + ph[0]) + .10 * Math.sin(t * 3 + ph[1]) + .07 * Math.sin(t * 5 + ph[2])); };
    for (let j = 0; j < L.length; j++) {
      D.set(L[j].x, L[j].y, L[j].z).sub(c.c); const x = D.dot(a) / H[0], y = D.dot(b) / H[1], e = lim(x, y); if (e > 1 || Math.abs(D.dot(n)) > c.h[2] * (o.deep || 1.1) || r() > (o.keep || 1) * (1.25 - .75 * e)) continue;
      let ok = true; const st = Math.max(1, L[j].t.length >> 6); for (let q = 0; q < L[j].t.length && ok; q += st) { D.fromArray(leaf.p, leaf.i[L[j].t[q] * 3] * 3).sub(c.c); if (Math.abs(D.dot(a)) > H[0] * .985 || Math.abs(D.dot(b)) > H[1] * .985) ok = false; } if (ok) for (const t of L[j].t) idx.push(leaf.i[t * 3], leaf.i[t * 3 + 1], leaf.i[t * 3 + 2]);
    }
    sc.add(new T.Mesh(geoOf(leaf, new Uint32Array(idx)), mL)); if (wood && mW) { const w = []; for (let t = 0; t < wt.length / 3; t++) { D.fromArray(wt, t * 3).sub(c.c); if (lim(D.dot(a) / H[0], D.dot(b) / H[1]) < .9 && Math.abs(D.dot(n)) < c.h[2]) w.push(wood.i[t * 3], wood.i[t * 3 + 1], wood.i[t * 3 + 2]); } if (w.length) sc.add(new T.Mesh(geoOf(wood, new Uint32Array(w)), mW)); }
    sc.children.forEach(m => m.frustumCulled = false); const cam = new T.OrthographicCamera(-H[0], H[0], H[1], -H[1], .001, 100); cam.matrixAutoUpdate = false; cam.matrix.makeBasis(a, b, n).setPosition(c.c.clone().addScaledVector(n, c.h[2] * 1.6 + .01)); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert();
    for (const m of [mL, mW]) if (m) { m.uniforms.N.value.copy(n); m.uniforms.D.value.set(c.h[2] * .6, c.h[2] * 2); }
    g.setRenderTarget(rt); g.setClearColor(0, 0); g.clear(); g.render(sc, cam); g.readRenderTargetPixels(rt, 0, 0, px * S, px * S, buf); g.setRenderTarget(null);
    const im = cx.createImageData(px, px); for (let y = 0; y < px; y++)for (let x = 0; x < px; x++) { let R = 0, G = 0, B = 0, A = 0; for (let j = 0; j < S; j++)for (let i = 0; i < S; i++) { const q = (((px - 1 - y) * S + j) * px * S + x * S + i) * 4; if (buf[q + 3]) { R += buf[q]; G += buf[q + 1]; B += buf[q + 2]; A++; } } const q = (y * px + x) * 4; if (A) { im.data[q] = enc(R / A / 255); im.data[q + 1] = enc(G / A / 255); im.data[q + 2] = enc(B / A / 255); im.data[q + 3] = 255 * A / S / S; } } cx.putImageData(im, k % cols * px, (k / cols | 0) * px);
  });
  // the cards
  const all = Cs.flat(), smx = Math.max(...all.map(c => c.sky)), smn = Math.min(...all.map(c => c.sky)), sets = Cs.slice(1).map((C, lv) => {
    const cp = [], cn = [], cu = [], ca = [], ci = [], card = (c, a, b, ha, hb, t, nrm, sky) => { const k = cp.length / 3, tu = t % cols, tv = t / cols | 0, e = .004, fl = r() < .5; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(a, x * ha).addScaledVector(b, y * hb); cp.push(p.x, p.y, p.z); const q = nrm.clone().addScaledVector(p.clone().sub(c).normalize(), .42).normalize(); cn.push(q.x, q.y, q.z); cu.push((tu + (x > 0 ? 1 - e : e)) / cols, (tv + ((y > 0) !== fl ? e : 1 - e)) / rows); ca.push(sky); } ci.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const c of C) {
      const w = (o.size || 1.12) * (lv ? 1.12 : 1), as = c.h[1] / c.h[0], pick = () => { let b = 0, s = 9; for (let k = 0; k < 3; k++) { const i = r() * tiles.length | 0, d = Math.abs(tiles[i].h[1] / tiles[i].h[0] - as); if (d < s) { s = d; b = i; } } return b; }, sk = (c.sky - smn) / (smx - smn), n = c.c.clone().sub(mid); n.x /= hi.x - lo.x; n.y = (n.y / (hi.y - lo.y)) * .9 + .22; n.z /= hi.z - lo.z; n.normalize();
      const [a, b, e] = c.e, k = Math.max(c.h[1], c.h[0] * .62), h2 = Math.max(c.h[2], c.h[0] * .58); card(c.c, a, b, c.h[0] * w, k * w, pick(), n.clone().addScaledVector(e, .30).normalize(), sk); card(c.c, a, e, c.h[0] * w, h2 * w, pick(), n, sk); if (o.three && !lv) card(c.c, b, e, k * w, h2 * w, pick(), n, sk);
    } return { p: cp, n: cn, u: cu, a: ca, i: ci };
  });
  const res = { log, cards: sets, png: cv.toDataURL('image/png'), box: [lo.toArray(), hi.toArray()] };
  if (wood && o.tris) { res.wood = o.tris.map(n => { const w = simplify(wood, n, o.err || .02); const a = []; for (let i = 0; i < w.p.length; i += 3) a.push(Math.min(1, (sky(v.fromArray(w.p, i)) - smn) / (smx - smn))); log.push(`wood ${wood.i.length / 3} -> ${w.i.length / 3} err ${w.err?.toFixed(4)}`); return { p: [...w.p], n: [...w.n], a, i: [...w.i] }; }); }
  log.push(`cards ${sets.map(s => s.i.length / 6)} sky ${smn.toFixed(2)}..${smx.toFixed(2)} ${(performance.now() - t0 | 0)}ms`); return res;
}

/* small plants and stones: the scan itself with fewer triangles.
   o: { url, parts: [[name filter, [triangles near, far]]...], mat (material filter), drop (remove pieces smaller than this share), ao } */
export async function mesh(o) {
  await MS.ready; const f = await open(o.url), log = [], out = [];
  for (const [node, tris] of o.parts) {
    let m = gather(f, node, n => !o.mat || new RegExp(o.mat).test(n)); if (o.weld) m = weld(m); const n = m.p.length / 3, lo = new T.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(), v = new T.Vector3(); for (let i = 0; i < n; i++) { v.fromArray(m.p, i * 3); lo.min(v); hi.max(v); }
    let sky = () => 1; if (o.ao) { const L = []; for (let t = 0; t < m.i.length; t += 3) { const [A, B, C] = [0, 1, 2].map(j => m.i[t + j] * 3), P = m.p, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2]; L.push({ x: (P[A] + P[B] + P[C]) / 3, y: (P[A + 1] + P[B + 1] + P[C + 1]) / 3, z: (P[A + 2] + P[B + 2] + P[C + 2]) / 3, a: Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 * o.ao }); } sky = skyMap(L, [lo, hi], 16); }
    const at = new Float32Array(n * 5); for (let i = 0; i < n; i++) at.set([m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2], m.u[i * 2], m.u[i * 2 + 1]], i * 5); const lods = [];
    for (const t of tris) {
      let j = m.i, e = 0; if (t * 3 < j.length) { [j, e] = MS.simplifyWithAttributes(m.i, m.p, 3, at, 5, [.4, .4, .4, 2.5, 2.5], null, t * 3, o.err || .08, [...(o.prune ? ['Prune'] : []), ...(o.free ? ['Permissive'] : [])]); if (j.length > t * 3 * 1.35 && o.sloppy) [j, e] = MS.simplifySloppy(j, m.p, 3, null, t * 3, .3); }
      j = new Uint32Array(j); const [re, cnt] = MS.compactMesh(j), P = [], N = [], U = [], A = []; const inv = new Uint32Array(cnt); for (let i = 0; i < re.length; i++) if (re[i] !== 0xffffffff) inv[re[i]] = i; for (const i of inv) { P.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); N.push(m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2]); U.push(m.u[i * 2], m.u[i * 2 + 1]); A.push(sky(v.fromArray(m.p, i * 3))); }
      let mn = [9, 9], mx = [-9, -9]; for (let i = 0; i < U.length; i++) { mn[i & 1] = Math.min(mn[i & 1], U[i]); mx[i & 1] = Math.max(mx[i & 1], U[i]); } lods.push({ p: P, n: N, u: U, a: A, i: [...j] }); log.push(`${node} ${m.i.length / 3}->${j.length / 3} v${cnt} e${(+e).toFixed(3)} uv ${mn.map(x => x.toFixed(2))}..${mx.map(x => x.toFixed(2))}`);
    } out.push({ name: node, box: [lo.toArray(), hi.toArray()], lods });
  } return { log, parts: out };
}

/* A conifer the way it grows: pictures of whole branches are laid out from the scanned twigs, and hung in whorls on a scanned trunk.
   o: { url, diff, alpha, node, trunk (material), H height, y0 lowest branch, R reach of the lowest branches, whorls, droop, seed, tris [near, far], px } */
const TWIGS = [[98, 22, 220, 160, 156, 158], [334, 20, 480, 189, 414, 188], [254, 133, 320, 205, 277, 203], [156, 204, 329, 398, 248, 397], [325, 231, 491, 426, 403, 425]]; // x0 y0 x1 y1 and where the stem starts, in 512ths of the picture
function fronds(r, L = 2.2) {
  const K = .0016, make = side => {
    const p = [], u = [], c = [], id = [], quad = (P, U, s) => { const k = p.length / 3; P.forEach((q, i) => { p.push(...q); u.push(...U[i]); c.push(...s); }); id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    let z = 0; const twig = (x, y, an, sc, sh) => { const w = TWIGS[r() * TWIGS.length | 0], ro = (r() < .5 ? -1 : 1) * (.72 + .28 * r()), C = Math.cos(an), S = Math.sin(an), f = (a, b) => { const lx = (a - w[4]) * K * sc * ro, ly = (w[5] - b) * K * sc; return [x + C * ly - S * lx, y + S * ly + C * lx, z]; }, t = .86 + .28 * r(); quad([f(w[0], w[3]), f(w[2], w[3]), f(w[2], w[1]), f(w[0], w[1])], [[w[0], w[3]], [w[2], w[3]], [w[2], w[1]], [w[0], w[1]]].map(q => [q[0] / 512, q[1] / 512]), [sh * t, sh * (t * .5 + .5), sh * t * .9, 0]); };
    const stem = (a, b, w0, w1, sh) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; quad([[a[0] - nx * w0, a[1] - ny * w0, z], [a[0] + nx * w0, a[1] + ny * w0, z], [b[0] + nx * w1, b[1] + ny * w1, z], [b[0] - nx * w1, b[1] - ny * w1, z]], [[0, 0], [1, 0], [1, 1], [0, 1]], [sh, sh, sh, 1]); };
    // a side branch: a bent stem with sprays on both sides and one at the end
    const spray = (x, y, an, l, sc, sh, bend, sub) => { const n = Math.max(1, Math.round(l / .085)); let a = [x, y], d = an; for (let i = 0; i < n; i++) { const t = (i + 1) / n, b = [a[0] + Math.cos(d) * l / n, a[1] + Math.sin(d) * l / n]; stem(a, b, .0035 * (1.3 - t), .003 * (1.2 - t), sh * .8); const s = sc * (1.05 - .4 * t); twig(a[0], a[1], d + (i & 1 ? 1 : -1) * (.55 + .25 * r()), s * (.75 + .35 * r()), sh * (.85 + .2 * t)); if (sub && i > 1 && i < n - 1 && r() < .55) spray(a[0], a[1], d + (r() < .5 ? 1 : -1) * (.5 + .25 * r()), l * (.55 - .3 * t), sc * .85, sh * .92, bend, false); a = b; d += bend / n; } twig(a[0], a[1], d, sc * .95, sh * 1.08); };
    const ax = t => side ? [L * .885 * t, .04 + .05 * Math.sin(t * 3.1) - .10 * t * t] : [L * .885 * t, .05 * Math.sin(t * 2.6)], N = side ? 58 : 46, J = [];
    for (let i = 0; i < N; i++) { const t = .015 + .965 * (i + r() * .7) / N; J.push([t, i & 1 ? 1 : -1, r()]); } J.sort((a, b) => a[2] - b[2]);
    J.forEach(([t, sg], i) => { const lay = i / J.length, sh = .50 + .55 * lay; z = lay * .5; const [x, y] = ax(t); if (side) { const l = .74 * Math.min(1, .35 + t / .30) * Math.min(1, (1.02 - t) / .60) ** .9 * (.50 + .60 * r()); spray(x, y, -1.57 + .30 + .45 * t + (r() - .5) * .45, Math.max(.06, l - .12), .80, sh, .25, l > .4); } else { const l = .56 * Math.min(1, .30 + t / .22) * Math.min(1, (1.01 - t) / .78) ** .85 * (.72 + .42 * r()); spray(x, y, sg * (1.10 - .45 * t + (r() - .5) * .2), Math.max(.05, l - .11), .84, sh, -sg * .35, l > .3); } });
    z = .52; for (let i = 0; i < 24; i++) { stem(ax(i / 24), ax((i + 1) / 24), .011 * (1.15 - i / 24), .011 * (1.1 - i / 24), side ? .8 : .7); if (i > 1) { z += .004; const [x, y] = ax((i + .5) / 24); twig(x, y, side ? (r() < .5 ? .5 : -.5) + (r() - .5) * .6 : (i & 1 ? 1 : -1) * (.35 + .3 * r()), side ? .42 : .62, 1.05); } } const [x, y] = ax(.965); twig(x, y, side ? -.1 : 0, .8, 1.1); return { p, u, c, id };
  }; return [make(0), make(0), make(1), make(1)];
}
export async function spruce(o) {
  await MS.ready; const f = await open(o.url), log = [], fr = rng(o.pics || 11), F = fronds(fr), g = renderer(), S = 3, px = o.px || 512, W = px * 4, H_ = px * 2, L = 2.2, HH = 1.1;
  const d = await toTex(f.dir + o.diff, 1), a = await toTex(f.dir + o.alpha, 0), cv = document.createElement('canvas'); cv.width = W; cv.height = H_; const cx = cv.getContext('2d', { willReadFrequently: true }), rt = new T.WebGLRenderTarget(px * 2 * S, px * S), buf = new Uint8Array(px * 2 * S * px * S * 4), enc = x => 255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055);
  g.setPixelRatio(1); g.outputColorSpace = T.LinearSRGBColorSpace; const M = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { d: { value: d }, a: { value: a } }, vertexShader: 'attribute vec4 c;varying vec2 u;varying vec4 k;void main(){u=uv;k=c;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D d,a;varying vec2 u;varying vec4 k;void main(){if(k.a>.5){float e=abs(u.x-.5)*2.;gl_FragColor=vec4(vec3(.075,.052,.034)*k.rgb*(1.2-e*.7),1.);return;}if(texture2D(a,u).r<.38||u.x>.855&&u.y>.705)discard;gl_FragColor=vec4(texture2D(d,u).rgb*k.rgb,1.);}' });
  F.forEach((q, k) => {
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(q.p, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(q.u, 2)); G.setAttribute('c', new T.Float32BufferAttribute(q.c, 4)); G.setIndex(q.id); const m = new T.Mesh(G, M), sc = new T.Scene(); m.frustumCulled = false; sc.add(m); const top = k < 2 ? HH / 2 : .16, cam = new T.OrthographicCamera(-.03, L + .03, top, top - HH, .1, 10); cam.position.z = 5; g.setRenderTarget(rt); g.setClearColor(0, 0); g.clear(); g.render(sc, cam); g.readRenderTargetPixels(rt, 0, 0, px * 2 * S, px * S, buf); g.setRenderTarget(null);
    const w = px * 2, im = cx.createImageData(w, px); for (let y = 0; y < px; y++) for (let x = 0; x < w; x++) { let R = 0, Gr = 0, B = 0, A = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const t = (((px - 1 - y) * S + j) * w * S + x * S + i) * 4; if (buf[t + 3]) { R += buf[t]; Gr += buf[t + 1]; B += buf[t + 2]; A++; } } const t = (y * w + x) * 4; if (A) { im.data[t] = enc(R / A / 255); im.data[t + 1] = enc(Gr / A / 255); im.data[t + 2] = enc(B / A / 255); im.data[t + 3] = 255 * A / S / S; } } cx.putImageData(im, (k & 1) * w, (k >> 1) * px);
  });
  // the tree
  const r = rng(o.seed || 1), { H, y0, R } = o, E = [0, 1].map(() => ({ p: [], n: [], u: [], a: [], i: [] })), V = (x, y, z) => new T.Vector3(x, y, z), rad = u => R * Math.max(0, 1 - u) ** (o.taper || .82) * (.78 + .22 * Math.min(1, u / .10)) + .20;
  const tr = gather(f, o.node, n => new RegExp(o.trunk).test(n)); let ty = 0; for (let i = 1; i < tr.p.length; i += 3) ty = Math.max(ty, tr.p[i]); const ky = (H - .35) / ty, kx = o.stem || 1; for (let i = 0; i < tr.p.length; i += 3) { tr.p[i] *= kx; tr.p[i + 1] *= ky; tr.p[i + 2] *= kx; }
  const NB = 40, mx = Array.from({ length: NB + 1 }, () => [0, 0, 0]); for (let i = 0; i < tr.p.length; i += 3) { const b = mx[Math.min(NB, Math.max(0, Math.round(tr.p[i + 1] / H * NB)))]; b[0] += tr.p[i]; b[1] += tr.p[i + 2]; b[2]++; } for (let i = NB; i >= 0; i--) if (!mx[i][2]) mx[i] = [...mx[i + 1] || [0, 0, 1]]; const mid = y => { const t = Math.min(NB - .001, Math.max(0, y / H * NB)), i = t | 0, k = t - i; return [0, 1].map(j => mx[i][j] / (mx[i][2] || 1) * (1 - k) + mx[i + 1][j] / (mx[i + 1][2] || 1) * k); };
  const put = (e, P, n, u, a) => { e.p.push(P.x, P.y, P.z); e.n.push(n.x, n.y, n.z); e.u.push(...u); e.a.push(Math.min(1, Math.max(0, a))); return e.p.length / 3 - 1; }, uv = (t, x, y) => [(t & 1 ? .5 : 0) + .5 * (.006 + .988 * x), (t >> 1 ? .5 : 0) + .5 * (.006 + .988 * y)];
  const bough = (az, y, l, u, e0, lv) => {
    const e = E[lv], n = lv ? 2 : 3, out = V(Math.cos(az), 0, Math.sin(az)), sd = V(-Math.sin(az), 0, Math.cos(az)), ro = (r() - .5) * .5, tA = r() * 2 | 0, tB = 2 + (r() * 2 | 0), mir = r() < .5, bend = (.62 * (1 - u) + .10) * o.droop, lift = .60 * (1 - u) * o.droop, w = Math.max(.20, l * .5) * (lv ? 1.34 : 1.12), [mx_, mz_] = mid(y), Q = [V(mx_ + out.x * .03, y, mz_ + out.z * .03)], Tn = []; let q = Q[0].clone();
    for (let i = 0; i < n; i++) { const s = (i + .5) / n, th = e0 - bend * s * 1.6 + lift * s * s * 1.7, t = out.clone().multiplyScalar(Math.cos(th)).add(V(0, Math.sin(th), 0)); Tn.push(t); q = q.clone().addScaledVector(t, l / n); Q.push(q); }
    const shade = (P, k) => { const v = Math.min(1, Math.max(0, (P.y - y0) / (H - y0))), d = Math.min(1.1, Math.hypot(P.x - mx_, P.z - mz_) / rad(v)); return (.08 + .95 * d ** 1.25) * (.70 + .30 * v) * k; }, row = [];
    for (let i = 0; i <= n; i++) { const t = Tn[Math.min(i, n - 1)].clone().add(Tn[Math.max(0, i - 1)]).normalize(), b = sd.clone().multiplyScalar(Math.cos(ro)).add(V(0, Math.sin(ro), 0)), N = b.clone().cross(t).normalize(); if (N.y < 0) N.negate(); const cs = lv ? [-1, 1] : [-1, 0, 1]; row.push(cs.map(c => { const P = Q[i].clone().addScaledVector(b, c * w / 2).addScaledVector(N, -Math.abs(c) * w * .20 * (lv ? .5 : 1)), nr = out.clone().multiplyScalar(.70).add(V(0, .55, 0)).addScaledVector(N, .45).addScaledVector(b, c * .40).normalize(); return put(e, P, nr, uv(tA, i / n, mir ? .5 - c / 2 : .5 + c / 2), shade(P, 1)); })); }
    for (let i = 0; i < n; i++) for (let c = 0; c + 1 < row[0].length; c++) { const [A, B, C, D] = [row[i][c], row[i + 1][c], row[i + 1][c + 1], row[i][c + 1]]; e.i.push(A, B, C, A, C, D); }
    if (l < .5) return; const hh = l * .5 * (lv ? 1.15 : 1.05), tl = (r() - .5) * .7, dn = V(0, -Math.cos(tl), 0).addScaledVector(sd, Math.sin(tl)), up = .145, rw = []; for (let i = 0; i <= n; i++) rw.push([0, 1].map(c => { const P = Q[i].clone().addScaledVector(dn, (c - up) * hh), nr = out.clone().multiplyScalar(.85).add(V(0, .30 - .25 * c, 0)).addScaledVector(sd, tl > 0 ? .3 : -.3).normalize(); return put(e, P, nr, uv(tB, i / n, c), shade(P, c ? .62 : .95)); })); for (let i = 0; i < n; i++) e.i.push(rw[i][0], rw[i + 1][0], rw[i + 1][1], rw[i][0], rw[i + 1][1], rw[i][1]);
  };
  for (let k = 0; k < o.whorls; k++) { const u = 1 - (1 - (k + .3) / o.whorls) ** 1.22, sp = (H - y0) / o.whorls, m = Math.round(o.n?.[0] ?? 6.4 - (o.n?.[1] ?? 2.6) * u), a0 = r() * 6.28, big = .86 + .28 * r(); for (let j = 0; j < m; j++) { const az = a0 + j / m * 6.283 + (r() - .5) * .7, l = rad(u) * big * (.80 + .34 * r()) * (r() < .08 ? .5 : 1), y = y0 + (H - y0) * u + (r() - .5) * sp * .7, e0 = -.12 + .95 * u ** 1.5 + (r() - .5) * .22 - .12 * (o.droop - 1), st = r; bough(az, y, l, u, e0, 0); if ((k + j) % 2 === 0) bough(az, y, l * 1.04, u, e0, 1); } }
  for (const lv of [0, 1]) for (let j = 0; j < (lv ? 2 : 3); j++) { const e = E[lv], az = j * 2.1 + .4, b = V(Math.cos(az), 0, Math.sin(az)), h = .95 * (H / 17), id = [[0, -1], [1, -1], [1, 1], [0, 1]].map(([t, c]) => { const P = V(...(([x, z]) => [x, H - h * .8 + t * h, z])(mid(H * .985))).addScaledVector(b, c * h * .26); return put(e, P, V(b.x * c * .5, .9, b.z * c * .5).normalize(), uv(j & 1, .30 + .70 * t, .5 + c / 2 * .72), .95); }); e.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); }
  const wood = o.tris.map(n => { const w = simplify(tr, n, .03), A = []; for (let i = 0; i < w.p.length; i += 3) A.push(Math.min(1, .30 + .7 * Math.max(0, 1 - (w.p[i + 1] - y0 * .6) / 1.6))); log.push(`trunk ${tr.i.length / 3} -> ${w.i.length / 3}`); return { p: [...w.p], n: [...w.n], a: A, i: [...w.i] }; }); log.push(`leaves ${E.map(e => e.i.length / 3)}`);
  return { log, cards: E, wood, png: cv.toDataURL('image/png'), box: [[-R, 0, -R], [R, H, R]] };
}
