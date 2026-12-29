// Botany: every species is grown (space colonisation) with its own habit, bark, leaf shape and yearly calendar; near = mesh, far = baked impostors.
import { THREE, U, Q, W, S, HALF, GLSL, hook, vtx, rng, clamp, lerp, smooth, hNear, ground, fsMat } from './core.js';
import { strip, loadImage } from './terrain.js';
import { SP, LAYERS } from './species.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export { SP };
const asp = v => .84 + .36 * (v * .377 % 1), asy = v => .86 + .28 * (v * .619 % 1);   // no two crowns have the same proportions
const V = SP.map(s => s.v), ROCK = 64, GC = 22;                      // rock ids start at 64; the impostor sheet has GC x GC cells

/** photo-leaf sprays -> texture arrays with alpha-coverage-preserving mips, so crowns neither thin out nor clot with distance */
async function sprays() {
  const sz = Q.twig, nz = sz >> 1, files = Math.ceil(LAYERS / 16), C = new Uint8Array(sz * sz * 4 * LAYERS), M = new Uint8Array(nz * nz * 4 * LAYERS);
  const read = async (n, w, cb) => { for (let f = 0; f < files; f++) { const im = await loadImage(`assets/twig_${n}${f}.webp`), k = Math.min(16, LAYERS - f * 16), c = new OffscreenCanvas(w, w), g = c.getContext('2d', { willReadFrequently: true }), q = im.width; g.imageSmoothingQuality = 'high'; for (let i = 0; i < k; i++) { g.drawImage(im, 0, i * q, q, q, 0, 0, w, w); cb(g.getImageData(0, 0, w, w).data, (f * 16 + i) * w * w * 4); } im.close(); } };
  await read('c', sz, (d, o) => C.set(d, o)); await read('a', sz, (d, o) => { for (let i = 0; i < d.length; i += 4) C[o + i + 3] = d[i]; }); await read('n', nz, (d, o) => M.set(d, o));
  const arr = (data, w0, cov) => {
    const mm = [{ data, width: w0, height: w0 }]; let src = data, w = w0; const want = [];
    if (cov) for (let l = 0; l < LAYERS; l++) { let c = 0; for (let i = l * w * w * 4 + 3, e = i + w * w * 4; i < e; i += 4) if (src[i] > 107) c++; want[l] = c / (w * w); }
    while (w > 1) { const h = w >> 1, d = new Uint8Array(h * h * 4 * LAYERS); for (let l = 0; l < LAYERS; l++) { const a = l * w * w * 4, b = l * h * h * 4; for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const i = a + (y * 2 * w + x * 2) * 4, j = i + w * 4, o = b + (y * h + x) * 4; for (let c = 0; c < 4; c++) d[o + c] = src[i + c] + src[i + 4 + c] + src[j + c] + src[j + 4 + c] + 2 >> 2; } }
      const raw = d; let out = d; if (cov && h > 2) { out = d.slice(); for (let l = 0; l < LAYERS; l++) { const a = l * h * h * 4 + 3, e = a + h * h * 4, H = new Uint32Array(256); for (let i = a; i < e; i += 4) H[d[i]]++; let n = want[l] * h * h, t = 255; while (t > 1 && n > 0) n -= H[t--]; const k = 107 / Math.max(12, t); for (let i = a; i < e; i += 4) out[i] = Math.min(255, d[i] * k); } }
      mm.push({ data: out, width: h, height: h }); src = raw; w = h; }
    const t = new THREE.CompressedArrayTexture(mm, w0, w0, LAYERS, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = Q.key === 'low' ? 1 : 4; if (cov) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return [arr(C, sz, true), arr(M, nz, false)];
}

// ------------------------------------------------------------------ growth
function grow(sp, seed) {
  const R = rng(seed), P = [], nodes = [], H = sp.h, Wd = sp.w, base = H * sp.cb, cy = sp.shrub ? 0 : base + (H - base) * .42;
  const lob = Array.from({ length: 6 + (R() * 4 | 0) }, (_, i) => { const a = i * 2.4 + R() * 1.3, q = i / 7, r = Wd * (.62 - .34 * q + R() * .16); return [Math.cos(a) * r, base + (H - base) * (.24 + .56 * q + (R() - .5) * .22), Math.sin(a) * r, Wd * (.27 + R() * .21)]; });
  const NA = sp.shrub ? 190 : sp.form === 'cone' ? 520 : 440, top = sp.form === 'cone' ? H * .93 : sp.form === 'pine' ? base + (H - base) * .55 : 0;
  for (let i = 0; P.length < NA && i < 20000; i++) {
    const a = R() * 6.283, rr = Math.sqrt(R()), y = R(); let x, Y, z;
    if (sp.shrub) { const t = Math.sqrt(R()); const el = Math.acos(R()); x = Math.cos(a) * Math.sin(el) * Wd * t; z = Math.sin(a) * Math.sin(el) * Wd * t; Y = Math.cos(el) * H * t; if (t < .45) continue; }
    else {
      Y = base + (H - base) * y; const e = (Y - cy) / (Y > cy ? H - cy : cy - base * .75), pr = sp.form === 'cone' ? Math.pow(1 - y, .72) * Math.min(1, .55 + y * 5) * (.80 + .20 * Math.sin(Y * 1.9 + a * 2 + seed)) : sp.form === 'pine' ? Math.sqrt(Math.max(0, 1 - e * e)) * (.72 + .28 * Math.sin(Y * 2.1 + a + seed)) : Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(e), 2.3))); x = Math.cos(a) * rr * Wd * pr; z = Math.sin(a) * rr * Wd * pr;
      if (rr < .5 && R() < .75) continue; let ok = sp.form === 'cone' && R() < .8; for (const l of lob) if ((x - l[0]) ** 2 + ((Y - l[1]) * 1.15) ** 2 + (z - l[2]) ** 2 < l[3] * l[3]) { ok = true; break; } if (!ok && R() < .93) continue;
    }
    P.push([x, Y, z]);
  }
  const add = (x, y, z, p) => { nodes.push({ x, y, z, p, c: 0, w: 0, d: 0 }); if (p >= 0) nodes[p].c++; return nodes.length - 1; };
  const st = sp.shrub ? .10 * Math.max(1, H) : .34, tips = [];
  for (let s = 0; s < sp.stems; s++) {
    const a = s / sp.stems * 6.283 + R(), ro = sp.stems > 1 ? (sp.shrub ? .06 : .16) : 0; let k = add(Math.cos(a) * ro, -.35, Math.sin(a) * ro, -1); const lean = sp.stems > 1 ? .20 + R() * .22 : top ? .03 : .08, hh = sp.shrub ? H * .25 : (top || base * (.85 + R() * .3)) + .35; let x = nodes[k].x, z = nodes[k].z, y = -.35, wx = Math.cos(a) * lean, wz = Math.sin(a) * lean;
    while (y < hh) { wx += (R() - .5) * (top ? .12 : .30); wz += (R() - .5) * (top ? .12 : .30); wx *= .93; wz *= .93; x += wx * st; z += wz * st; y += st * .93; k = add(x, y, z, k); }
  }
  const kill = st * 1.7, infl = 1e9; let alive = P.slice();
  for (let it = 0; it < 60 && alive.length && nodes.length < 2600; it++) {
    const acc = new Map(); for (const p of alive) { let b = 1e9, bi = 0; for (let i = 0; i < nodes.length; i++) { const n = nodes[i]; if (n.y < 0) continue; const d = (n.x - p[0]) ** 2 + (n.y - p[1]) ** 2 + (n.z - p[2]) ** 2; if (d < b) { b = d; bi = i; } } const n = nodes[bi], l = Math.sqrt(b) || 1; let q = acc.get(bi); if (!q) acc.set(bi, q = [0, 0, 0]); q[0] += (p[0] - n.x) / l; q[1] += (p[1] - n.y) / l; q[2] += (p[2] - n.z) / l; p.d = l; }
    alive = alive.filter(p => p.d > kill); if (nodes.length > 2600) break;
    for (const [i, q] of acc) { const n = nodes[i], j = .35; let dx = q[0] + (R() - .5) * j, dy = q[1] + (R() - .5) * j + (sp.droop && n.y > H * .5 ? -.25 : .06), dz = q[2] + (R() - .5) * j; const l = Math.hypot(dx, dy, dz) || 1; if (n.c > 3) continue; if (n.p >= 0 && !sp.droop) { const pp = nodes[n.p], qx = n.x - pp.x, qy = n.y - pp.y, qz = n.z - pp.z, ql = Math.hypot(qx, qy, qz) || 1, g = n.c ? .28 : .55; dx = dx / l + qx / ql * g; dy = dy / l + qy / ql * g; dz = dz / l + qz / ql * g; const m = Math.hypot(dx, dy, dz) || 1; add(n.x + dx / m * st, n.y + dy / m * st, n.z + dz / m * st, i); continue; } add(n.x + dx / l * st, n.y + dy / l * st, n.z + dz / l * st, i); }
  }
  // pipe model radii
  const e = 2.35, r0 = sp.shrub ? .0045 : .011; for (const n of nodes) if (!n.c) n.w = r0 ** e; for (let i = nodes.length - 1; i > 0; i--) { const n = nodes[i]; if (n.p >= 0) { nodes[n.p].w += n.w; nodes[n.p].d = Math.max(nodes[n.p].d, n.d + 1); } } for (const n of nodes) n.r = Math.min(n.w ** (1 / e), sp.shrub ? .035 : .34);
  // real trunk girth for the height, tapering into the pipe-model twigs
  if (!sp.shrub) { let mx = 0; for (const n of nodes) mx = Math.max(mx, n.r); const T = sp.tr || H * .026 / Math.sqrt(sp.stems) + .03, k = T / mx; for (const n of nodes) n.r *= lerp(1, k, Math.pow(n.r / mx, .45)); }
  const lead = nodes.map(() => -1); nodes.forEach((n, i) => { if (n.p >= 0 && (lead[n.p] < 0 || nodes[lead[n.p]].r < n.r)) lead[n.p] = i; });
  for (let it = 0; it < 14; it++) nodes.forEach((n, i) => { if (n.p < 0 || lead[i] < 0 || lead[n.p] !== i) return; n.r = n.r * .4 + (nodes[n.p].r + nodes[lead[i]].r) * .3; });   // forks taper, they do not step
  // wood is stiff: relax the kinks that the growth steps leave behind
  const main = nodes.map(() => -1); nodes.forEach((n, i) => { if (n.p >= 0 && (main[n.p] < 0 || nodes[main[n.p]].r < n.r)) main[n.p] = i; });
  for (let it = 0; it < 6; it++) nodes.forEach((n, i) => { if (n.p < 0 || main[i] < 0) return; const a = nodes[n.p], b = nodes[main[i]], q = n.y < .3 ? .15 : .34; n.x += ((a.x + b.x) / 2 - n.x) * q; n.y += ((a.y + b.y) / 2 - n.y) * q; n.z += ((a.z + b.z) / 2 - n.z) * q; });
  return nodes;
}
function buildMesh(sp, nodes, seed, lod) {
  const R = rng(seed + 9), pos = [], nor = [], uv = [], dat = [], idx = [], H = sp.h, cen = sp.shrub ? 0 : H * (sp.cb + (1 - sp.cb) * .38);
  const kids = nodes.map(() => []); nodes.forEach((n, i) => { if (n.p >= 0) kids[n.p].push(i); }); const thr = [sp.shrub ? .006 : .016, sp.shrub ? .02 : .05, sp.shrub ? .03 : .075][lod];
  let fr = null;   // the ring frame is carried along the limb, otherwise tubes twist and pinch where they pass the vertical
  const ring = (n, t, r, sides, v, rep, start) => { const o = pos.length / 3; let ax = !start && fr ? fr : Math.abs(t[1]) < .95 ? [t[2], 0, -t[0]] : [1, 0, 0]; const dt0 = ax[0] * t[0] + ax[1] * t[1] + ax[2] * t[2]; ax = [ax[0] - t[0] * dt0, ax[1] - t[1] * dt0, ax[2] - t[2] * dt0]; let l = Math.hypot(...ax) || 1; ax = ax.map(q => q / l); fr = ax; const b = [t[1] * ax[2] - t[2] * ax[1], t[2] * ax[0] - t[0] * ax[2], t[0] * ax[1] - t[1] * ax[0]]; for (let i = 0; i <= sides; i++) { const a = i / sides * 6.283, c = Math.cos(a), s = Math.sin(a), nx = ax[0] * c + b[0] * s, ny = ax[1] * c + b[1] * s, nz = ax[2] * c + b[2] * s, bulge = n.y < .5 && !sp.shrub ? 1 + .55 * Math.max(0, .5 - n.y) * (1 + .5 * Math.sin(a * 3 + seed)) : 1; pos.push(n.x + nx * r * bulge, n.y + ny * r * bulge, n.z + nz * r * bulge); nor.push(nx, ny, nz); uv.push(i / sides * rep, v); dat.push(0, clamp(n.y / H), 0, clamp(.35 + .65 * Math.hypot(n.x, (n.y - cen), n.z) / (sp.w * 1.2))); } return o; };
  const reps = r => Math.max(1, Math.round(r * 9)), walk = (i, prevRing, sides, v, rp) => { let cur = i, pr = prevRing, own = pr < 0 ? null : fr; while (true) { const n = nodes[cur], ks = kids[cur].filter(k => nodes[k].r >= thr && (nodes[k].d > (lod ? 3 : 2) || nodes[k].r < .02)).sort((a, b) => nodes[b].r - nodes[a].r); const nx = ks.length ? nodes[ks[0]] : null, pv = n.p >= 0 ? nodes[n.p] : null, t = nx ? [nx.x - (pv || n).x, nx.y - (pv || n).y, nx.z - (pv || n).z] : pv ? [n.x - pv.x, n.y - pv.y, n.z - pv.z] : [0, 1, 0], l = Math.hypot(...t) || 1; fr = own; const o = ring(n, t.map(q => q / l), nx ? n.r : n.r * .15, sides, v, rp, !own); own = fr; if (pr >= 0) for (let q = 0; q < sides; q++) idx.push(pr + q, pr + q + 1, o + q, o + q, pr + q + 1, o + q + 1); for (const k of ks.slice(1)) { const c = nodes[k], sd = lod ? 3 : c.r > .06 ? 6 : c.r > .025 ? 4 : 3, dt = [c.x - n.x, c.y - n.y, c.z - n.z], dl = Math.hypot(...dt) || 1; const s = ring(n, dt.map(q => q / dl), c.r, sd, v, reps(c.r), true); walk(k, s, sd, v + dl, reps(c.r)); } if (!nx) break; v += Math.hypot(nx.x - n.x, nx.y - n.y, nx.z - n.z) * .8; pr = o; cur = ks[0]; } };
  nodes.forEach((n, i) => { if (n.p < 0) walk(i, -1, lod > 1 ? 4 : lod ? 5 : sp.shrub ? 4 : 10, 0, reps(n.r)); });
  // foliage sprays
  const twigs = []; nodes.forEach((n, i) => { if (n.p >= 0 && n.d < (sp.form === 'pine' ? 3 : 4) && n.y > .02) twigs.push(i); });
  const cnt = Math.round(sp.n * [1, .34, .11][lod]), sz = sp.card * [1, 1.62, 2.7][lod]; const lastBark = pos.length / 3;
  for (let c = 0; c < cnt && twigs.length; c++) {
    const n = nodes[twigs[(c * 0.6180339 % 1) * twigs.length | 0]], pv = nodes[n.p]; let dx = n.x - pv.x, dy = n.y - pv.y, dz = n.z - pv.z, l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let ox = n.x, oy = (n.y - cen) * .9, oz = n.z, ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
    dx += ox * .8 + (R() - .5) * 1.7; dy += oy * .6 + (R() - .5) * 1.4 + (sp.droop ? -.35 : .12); dz += oz * .8 + (R() - .5) * 1.7; l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    let sx = dy * oz - dz * oy + (R() - .5) * 1.5, sy = dz * ox - dx * oz + (R() - .5) * 1.5, sz2 = dx * oy - dy * ox + (R() - .5) * 1.5; const k = sx * dx + sy * dy + sz2 * dz; sx -= k * dx; sy -= k * dy; sz2 -= k * dz; l = Math.hypot(sx, sy, sz2) || 1; sx /= l; sy /= l; sz2 /= l;
    const jr = sp.shrub ? sp.w * .10 : sp.form === 'pine' ? .34 : sp.form === 'cone' ? .30 : .46, ja = R() * 6.283, jz = R() * 2 - 1, jd = jr * Math.cbrt(R()), jq = Math.sqrt(1 - jz * jz); const nX = n.x + Math.cos(ja) * jq * jd, nY = n.y + jz * jd * .8, nZ = n.z + Math.sin(ja) * jq * jd;
    const s = sz * (.75 + R() * .5), w = s * .5, o = pos.length / 3, hs = R(), bend = s * .12, fx = dy * sz2 - dz * sy, fy = dz * sx - dx * sz2, fz = dx * sy - dy * sx;
    for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      const px = nX + dx * s * (v - .12) + sx * w * u - fx * bend * v, py = Math.max(.015, nY + dy * s * (v - .12) + sy * w * u - fy * bend * v), pz = nZ + dz * s * (v - .12) + sz2 * w * u - fz * bend * v; pos.push(px, py, pz);
      let qx = px, qy = (py - cen) * (sp.shrub ? 1.2 : 1.0) + .25 * sp.w, qz = pz; const ql = Math.hypot(qx, qy, qz) || 1; qx /= ql; qy /= ql; qz /= ql; const sgn = fx * qx + fy * qy + fz * qz < 0 ? -.13 : .13; let ax = qx + fx * sgn, ay = qy + fy * sgn, az = qz + fz * sgn; const al = Math.hypot(ax, ay, az); nor.push(ax / al, ay / al, az / al);
      uv.push(u * .5 + .5, v); const e = Math.hypot(px / (sp.w), (py - cen) / (sp.shrub ? H : (H - cen)), pz / (sp.w)); dat.push(1 + hs * .98, clamp(py / H), v, clamp(.16 + .84 * smooth(.25, .95, e) * (.62 + .38 * clamp(py / H * 1.3))));
    } idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(dat, 4)); g.setIndex(idx); return g;
}

// ------------------------------------------------------------------ the system
export class Plants {
  constructor(renderer, scene) { this.r = renderer; this.scene = scene; this.last = new THREE.Vector3(1e9, 0, 0); this.sets = []; this.queue = []; }
  async build(progress) {
    const [bD, bN, rN] = await Promise.all([strip('assets/bark_d.webp', 4, true), strip('assets/bark_n.webp', 4, false), strip('assets/rocks_nl.webp', 5, false, Q.key === 'low' ? 512 : 1024)]);
    const [tA, tNn] = await sprays(); await progress(.4);
    this.tw = { tA: { value: tA }, tNn: { value: tNn }, bD: { value: bD }, bN: { value: bN } };
    // records
    const dv = new DataView(W.plants), n = W.plants.byteLength / 8, cnt = W.meta.counts; this.n = n; const X = this.X = new Float32Array(n), Z = this.Z = new Float32Array(n), Y = this.Y = new Float32Array(n), C = this.C = new Float32Array(n), Rr = this.R = new Float32Array(n), Sp = this.S = new Uint8Array(n), Vv = this.V = new Uint8Array(n);
    for (let i = 0, o = 0; i < n; i++, o += 8) { X[i] = dv.getInt16(o, true) / 15.9; Z[i] = dv.getInt16(o + 2, true) / 15.9; Sp[i] = dv.getUint8(o + 4); C[i] = dv.getUint8(o + 5) / 100; Rr[i] = dv.getUint8(o + 6) / 255 * 6.2832; Vv[i] = dv.getUint8(o + 7); Y[i] = hNear(X[i], Z[i]); }
    this.off = [0]; for (const c of cnt) this.off.push(this.off.at(-1) + c);
    // finer lookup grid (16 m) for near queries and collisions
    const G = 256, cs = S / G, cc = new Uint32Array(G * G + 1), cell = i => clamp((Z[i] + HALF) / cs | 0, 0, G - 1) * G + clamp((X[i] + HALF) / cs | 0, 0, G - 1); for (let i = 0; i < n; i++) cc[cell(i) + 1]++; for (let i = 0; i < G * G; i++) cc[i + 1] += cc[i]; const at = cc.slice(), ord = new Uint32Array(n); for (let i = 0; i < n; i++) ord[at[cell(i)]++] = i; this.g = { G, cs, cc, ord };
    // geometry
    this.kinds = []; for (let i = 0; i < SP.length; i++) { for (let v = 0; v < V[i]; v++) { const nd = grow(SP[i], 31 * i + 7 * v + 5), g0 = buildMesh(SP[i], nd, 31 * i + v, 0), g1 = buildMesh(SP[i], nd, 31 * i + v, 1), g2 = buildMesh(SP[i], nd, 31 * i + v, 2); g0.computeBoundingSphere(); this.kinds.push({ sp: i, v, g0, g1, g2 }); } await progress(.45 + (i + 1) / SP.length * .4); }
    this.kindOf = SP.map((s, i) => this.kinds.findIndex(k => k.sp === i));
    this.su = SP.map(() => ({ uTint: { value: new THREE.Vector3() }, uDen: { value: 1 }, uFl: { value: 0 }, uTrans: { value: 1 } }));
    for (const k of this.kinds) this.makeSet(k);
    await this.rocks(rN); this.impostors(); await progress(1);
  }
  mat(k, baking) {
    const s = SP[k.sp], i = k.sp, uni = { ...this.tw, ...this.su[i], uFade: { value: new THREE.Vector4(-1, -1, 1e9, 1e9) } };
    const vdecl = `attribute vec4 aD; varying vec4 vD4; varying vec2 vU; varying float vTn;`;
    const vbeg = /* glsl */`vec3 transformed=position; vD4=aD; vU=uv; vTn=0.; float seed=0.;
      #ifdef USE_INSTANCING
      vec3 ip=instanceMatrix[3].xyz; seed=fract(ip.x*.37+ip.z*.73); vTn=seed;
      { float ph=uTime*(1.1+seed*.5)+ip.x*.13+ip.z*.11; float g=uWind.z*(.55+.45*sin(ph*.7)+.5*(texture2D(tNoise,(ip.xz-uWind.xy*uTime*7.)/160.).r-.5)); float b=aD.y*aD.y; vec3 wd=(transpose(mat3(instanceMatrix))*vec3(uWind.x,0.,uWind.y)); wd/=max(length(wd),1e-3);
        transformed+=wd*b*g*${(s.h * .028).toFixed(3)}*(1.+.6*sin(ph*1.9)); if(aD.x>.5){float q=fract(aD.x)*40.+ph;transformed+=vec3(sin(q*2.1+uTime*3.1),sin(q*3.3+uTime*3.9)*.7,cos(q*1.7+uTime*2.7))*aD.z*.022*(.25+uWind.z*1.5)*${(s.card * 1.6).toFixed(2)};} }
      #endif
`;
    const alpha = /* glsl */`
      float lf=step(.5,vD4.x),hs=fract(vD4.x)/.98; vec4 base; vec3 tn=vec3(0.,0.,1.); float fAO=vD4.w; float isF=0.,aa=1.;
      if(lf>.5){ if(fract(hs*7.13+vTn*.31)>uDen)discard; isF=step(fract(hs*13.7+vTn),uFl); float ly=isF>.5?${s.lfl}.:${s.lf}.; base=texture(tA,vec3(vU,ly)${baking ? '' : ',-1.1'}); ${baking ? '' : '{vec3 vp=normalize(vViewPosition),gn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));base.a*=smoothstep(.10,.50,abs(dot(gn,vp)));}'} ALPHA
        vec3 tx=texture(tNn,vec3(vU,ly)${baking ? '' : ',-1.2'}).rgb; tn=vec3(tx.xy*2.-1.,1.); float flo=smoothstep(.35,.65,tx.b); if(!gl_FrontFacing)tn.x=-tn.x;
        vec3 leaf=uTint*(base.rgb/.22)*(.84+.32*hs)*mix(vec3(1.),vec3(1.14,1.0,.8),fract(vTn*5.3)*.55)*mix(vec3(.94,1.,1.06),vec3(1.10,1.,.86),fract(hs*3.7)); base.rgb=mix(leaf,base.rgb*(isF>.5?.9:.36),flo); }
      else { vec3 b=texture(bD,vec3(vU,${s.bark}.)).rgb; base=vec4(b*vec3(${s.bt.map(x => x.toFixed(2)).join()}),1.); tn=vec3(texture(bN,vec3(vU,${s.bark}.)).rg*2.-1.,.8); ${s.id === 'arbutus' ? 'base.rgb=mix(vec3(.33,.095,.040),vec3(.42,.21,.10),texture(bD,vec3(vU*vec2(1.,.35),3.)).r*2.);' : ''} }`;
    const m = hook(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .62, metalness: 0 }), sh => {
      vtx(sh, vdecl, vbeg);
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', 'uniform highp sampler2DArray tA,tNn,bD,bN;uniform vec3 uTint;uniform float uDen,uFl;uniform vec4 uFade;varying vec4 vD4;varying vec2 vU;varying float vTn;\n#include <clipping_planes_pars_fragment>')
        .replace('#include <map_fragment>', 'float fdA=1.;' + (baking ? '' : `float cd=distance(vWPos.xz,uCam.xz);${Q.msaa ? '{float f0=uFade.x<0.?1.:smoothstep(uFade.x,uFade.y,cd),f1=1.-smoothstep(uFade.z,uFade.w,cd);fdA=clamp(min(f0,f1)*1.3-.15+(ign(gl_FragCoord.xy)-.5)*.3,0.,1.);if(fdA<.04)discard;}' : '{float n=ign(gl_FragCoord.xy);if(cd<uFade.x+n*(uFade.y-uFade.x)||cd>uFade.z+n*(uFade.w-uFade.z))discard;}'}` + (Q.msaa ? 'if(vD4.x>.5){fdA*=clamp(smoothstep(.9,2.4,distance(vWPos,uCam))*1.25-.12+(ign(gl_FragCoord.xy)-.5)*.24,0.,1.);if(fdA<.04)discard;}' : 'if(vD4.x>.5&&distance(vWPos,uCam)<mix(.9,2.4,ign(gl_FragCoord.xy)))discard;')) + alpha.replace('ALPHA', Q.msaa && !baking ? 'aa=clamp((base.a-.42)/max(fwidth(base.a),.08)+.5,0.,1.);if(aa<.02)discard;' : 'if(base.a<.42)discard;') + 'diffuseColor=vec4(base.rgb,(lf>.5?aa:1.)*fdA);')
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=lf>.5?mix(${s.shrub && s.id !== 'mastic' ? '.76' : '.60'},.8,isF):.92;`)
        .replace('#include <normal_fragment_begin>', /* glsl */`vec3 normal=normalize(vNormal); {vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);vec2 du1=dFdx(vU),du2=dFdy(vU);vec3 gN2=normalize(cross(dp1,dp2));vec3 tT=normalize(dp1*du2.y-dp2*du1.y+1e-6),tB=normalize(-dp1*du2.x+dp2*du1.x+1e-6);float o=lf>.5?.95:.9;normal=normalize(normal+(tT*tn.x+tB*tn.y)*o);} vec3 nonPerturbedNormal=normal;`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.25,1.,fAO);reflectedLight.indirectSpecular*=fAO*fAO*.22;reflectedLight.directDiffuse*=mix(.55,1.,fAO);reflectedLight.directSpecular=min(reflectedLight.directSpecular*fAO*.16,vec3(.5));');
      if (baking) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '').replace('#include <fog_fragment>', 'gl_FragColor=uBakeN>.5?vec4(normalize(normal)*.5+.5,fAO):vec4(sqrt(diffuseColor.rgb),1.);').replace('void main() {', 'uniform float uBakeN;\nvoid main() {');
    }, uni);
    if (!baking) { m.defines.FOLIAGE = ''; if (Q.msaa) m.alphaToCoverage = true; } m.userData.u = uni; return m;
  }
  makeSet(k) {
    const cap0 = SP[k.sp].shrub ? 700 : 420, cap1 = 1500, mk = (g, cap, shadow) => { const m = this.mat(k), im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = shadow; this.scene.add(im);
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, m.userData.u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL + 'attribute vec4 aD;varying vec4 vD4;varying vec2 vU;varying float vTn;').replace('#include <begin_vertex>', 'vec3 transformed=position;vD4=aD;vU=uv;{vec3 ip=instanceMatrix[3].xyz;vTn=fract(ip.x*.37+ip.z*.73);float ph=uTime*(1.1+vTn*.5)+ip.x*.13+ip.z*.11;float g=uWind.z*(.55+.45*sin(ph*.7));vec3 wd=transpose(mat3(instanceMatrix))*vec3(uWind.x,0.,uWind.y);transformed+=wd/max(length(wd),1e-3)*aD.y*aD.y*g*' + (SP[k.sp].h * .028).toFixed(3) + '*(1.+.6*sin(ph*1.9));}'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tA;uniform float uDen;varying vec4 vD4;varying vec2 vU;varying float vTn;').replace('#include <alphatest_fragment>', `if(vD4.x>.5){float hs=fract(vD4.x)/.98;if(fract(hs*7.13+vTn*.31)>uDen||texture(tA,vec3(vU,${SP[k.sp].lf}.)).a<.4)discard;}`); }; d.customProgramCacheKey = () => 'pd' + k.sp; im.customDepthMaterial = d; return im; };
    k.m0 = mk(k.g0, cap0, false); k.m1 = mk(k.g1, cap1, false);
    // a light stand-in casts the shadows: it shares the instances and draws nothing in the main pass
    k.m2 = mk(k.g2, 1, true); k.m2.instanceMatrix = k.m1.instanceMatrix; k.m2.receiveShadow = false; k.m2.onBeforeRender = () => k.g2.setDrawRange(0, 0); k.m2.onBeforeShadow = () => k.g2.setDrawRange(0, Infinity); const s = SP[k.sp].shrub, a = s ? Math.min(22, Q.lod0) : Q.lod0, b = s ? Math.min(45, Q.lod1 * .5) : Q.lod1; k.r0 = a; k.r1 = b;
    k.m0.material.userData.u.uFade.value.set(-2, -1, a - 3, a); k.m1.material.userData.u.uFade.value.set(a - 6, a - 3, b - 4, b);   // the next level is solid before this one dissolves
     k.m2.material.userData.u.uFade.value.set(-2, -1, b - 6, b);
  }
  async rocks(nl) {
    const gl = await new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: "ZVI_img" }; }).setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/rocks.glb'); gl.scene.updateMatrixWorld(true); this.rk = []; const g = {}; gl.scene.traverse(o => { if (o.isMesh) { const q = o.geometry.clone(); for (const a of ['position', 'normal', 'uv']) { const s = q.attributes[a], f = new Float32Array(s.count * s.itemSize); for (let i = 0; i < s.count; i++) for (let c = 0; c < s.itemSize; c++) f[i * s.itemSize + c] = s.getComponent(i, c); q.setAttribute(a, new THREE.BufferAttribute(f, s.itemSize)); } q.applyMatrix4(o.matrixWorld); g[o.name || o.parent.name] = q; } });
    const { T } = await import('./terrain.js');
    for (let i = 0; i < 5; i++) for (let l = 0; l < 2; l++) {
      const m = hook(new THREE.MeshStandardMaterial({ roughness: .93, envMapIntensity: 1 }), sh => {
        vtx(sh, 'varying vec2 vU;varying vec3 vOn;varying float vSd;', 'vec3 transformed=position;vU=uv;vOn=normalize(mat3(instanceMatrix)*normal);vSd=fract(instanceMatrix[3].x*.31+instanceMatrix[3].z*.17);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', 'uniform highp sampler2DArray rN,gD;varying vec2 vU;varying vec3 vOn;varying float vSd;vec3 rk;\n#include <clipping_planes_pars_fragment>')
          .replace('#include <map_fragment>', /* glsl */`rk=texture(rN,vec3(vU,${i}.)).rgb;vec3 an=pow(abs(vOn),vec3(4.));an/=an.x+an.y+an.z;vec3 q=vWPos/2.1;vec3 al=texture(gD,vec3(q.zy,0.)).rgb*an.x+texture(gD,vec3(q.xz,0.)).rgb*an.y+texture(gD,vec3(q.xy,0.)).rgb*an.z;
            vec4 n1=texture2D(tNoise,vWPos.xz/1.7+vWPos.y*.21),n2=texture2D(tNoise,vWPos.zy/.55+vWPos.x*.2);float up=smoothstep(.1,.85,vOn.y);
            al*=mix(vec3(.98,.93,.86),vec3(.80,.80,.78),up)*(.35+rk.b*1.5);al=mix(al,al*vec3(.50,.50,.48),smoothstep(.50,.72,n1.b*.6+n2.g*.4)*up*.85);al=mix(al,vec3(.42,.24,.055),smoothstep(.70,.80,n2.b*.55+n1.g*.45)*.6*up);al=mix(al,vec3(.10,.115,.045),smoothstep(.56,.72,n1.r)*smoothstep(-.1,.5,-uSun.z*0.+vOn.z*-1.)*.55*uGreen);
            float gy=vWPos.y-hWorld(vWPos.xz);al=mix(al*vec3(.85,.62,.45),al,smoothstep(-.02,.28,gy+n1.b*.12-.06));diffuseColor.rgb=al*mix(1.,.6,uWet);float rAO=smoothstep(-.15,.45,gy);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.93,.5,uWet*.8);')
          .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);{vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);vec2 du1=dFdx(vU),du2=dFdy(vU);vec3 tT=normalize(dp1*du2.y-dp2*du1.y+1e-7),tB=normalize(-dp1*du2.x+dp2*du1.x+1e-7);vec2 t=(rk.rg*2.-1.)*1.2;normal=normalize(normal+tT*t.x+tB*t.y);}vec3 nonPerturbedNormal=normal;')
          .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.4,1.,rAO);reflectedLight.indirectSpecular*=.4;');
      }, { rN: { value: nl }, gD: T.gD });
      const im = new THREE.InstancedMesh(g[`r${i}_${l}`], m, l ? 3000 : 260); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; this.scene.add(im); this.rk[i * 2 + l] = im;
    }
  }
  impostors() {
    const F = this.F = (Q.atlas / GC / 8 | 0) * 8; const opt = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, anisotropy: 4 }; this.ia = [new THREE.WebGLRenderTarget(Q.atlas, Q.atlas, opt), new THREE.WebGLRenderTarget(Q.atlas, Q.atlas, opt)];
    this.bs = new THREE.Scene(); this.bn = { value: 0 }; for (const k of this.kinds) { const m = this.mat(k, true); m.userData.u.uBakeN = this.bn; k.bm = new THREE.Mesh(k.g0, m); k.bm.visible = false; k.bm.frustumCulled = false; this.bs.add(k.bm); }
    this.bs.add(new THREE.DirectionalLight());
    this.iu = { iA: { value: this.ia[0].texture }, iN: { value: this.ia[1].texture }, uTrans: { value: .55 }, uK: { value: this.kinds.map((k, i) => new THREE.Vector4(SP[k.sp].w * 1.42, SP[k.sp].h * 1.12, SP[k.sp].shrub ? 1 : 0, SP[k.sp].cb)) } };
    const m = hook(new THREE.MeshStandardMaterial({ roughness: .75 }), sh => {
      vtx(sh, /* glsl */`attribute vec4 aI;attribute vec4 aJ;uniform vec4 uK[${this.kinds.length}];varying vec3 vIu;varying vec4 vFr;varying float vMx,vSd,vKn;flat varying vec3 vLs;flat varying vec2 vCr;`, /* glsl */`
        int kn=int(aJ.x+.5);vec4 K=uK[kn];float sc=aJ.y;vec3 ip=aI.xyz;vec2 tc=uCam.xz-ip.xz;float dist=length(tc);tc/=max(dist,.01);vec3 rt=vec3(tc.y,0.,-tc.x);float a=atan(tc.x,tc.y)-aI.w;float fr=mod(a/6.28318*8.,8.);
        float f0=floor(fr);vMx=fr-f0;vFr=vec4(mod(f0,8.),mod(f0+1.,8.),0.,0.);vKn=aJ.x;vSd=fract(ip.x*.37+ip.z*.73);
        float hs=K.x*sc,ht=K.y*aJ.z;float sw=uWind.z*(.55+.45*sin(uTime*(1.1+vSd*.5)*.7+ip.x*.13+ip.z*.11))*position.y*position.y*ht*.02;
        bool cull=K.z>.5?dist>${Q.shrub.toFixed(1)}:dist>${Q.far.toFixed(1)}; float nr=K.z>.5?${(Math.min(45, Q.lod1 * .5) - 9).toFixed(1)}:${(Q.lod1 - 9).toFixed(1)}; if(dist<nr)cull=true; if(K.z>.5)ht*=1.-smoothstep(${(Q.shrub * .8).toFixed(1)},${Q.shrub.toFixed(1)},dist);
        vec3 transformed=ip+rt*position.x*hs+vec3(uWind.x,0.,uWind.y)*sw+vec3(0.,position.y*ht-.02*K.y*aJ.z,0.);vIu=vec3(position.x*.5+.5,position.y,dist); vLs=vec3(dot(uSun,rt),uSun.y,dot(uSun.xz,tc));vCr=vec2((K.w+1.)*.446+.02,(1.-K.w)*.446);vFr.zw=vec2(aI.w,nr);if(cull)transformed=vec3(0.,-1e5,0.);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `uniform sampler2D iA,iN;varying vec3 vIu;varying vec4 vFr;varying float vMx,vSd,vKn;flat varying vec3 vLs;flat varying vec2 vCr;\n#include <clipping_planes_pars_fragment>`)
        .replace('#include <map_fragment>', /* glsl */`float dn=ign(gl_FragCoord.xy),fI=1.; ${Q.msaa ? 'fI=clamp(smoothstep(vFr.w+.5,vFr.w+4.5,vIu.z)*1.3-.15+(dn-.5)*.3,0.,1.);if(fI<.04)discard;' : 'if(vIu.z<vFr.w+dn*4.+.5)discard;'} float mxv=smoothstep(.22,.78,vMx),fr=mxv<.5?vFr.x:vFr.y,id=floor(vKn+.5)*8.;vec2 c0=vec2(mod(id+vFr.x,${GC}.),floor((id+vFr.x)/${GC}.)),c1=vec2(mod(id+vFr.y,${GC}.),floor((id+vFr.y)/${GC}.));const float CS=${(this.F / Q.atlas).toFixed(8)};vec2 iu0=(c0+clamp(vIu.xy,.01,.99))*CS,iu1=(c1+clamp(vIu.xy,.01,.99))*CS;
          vec2 gx=dFdx(vIu.xy)*CS*.55,gy=dFdy(vIu.xy)*CS*.55;vec4 ia=mix(textureGrad(iA,iu0,gx,gy),textureGrad(iA,iu1,gx,gy),mxv);float md=.5*log2(max(1.,max(dot(gx,gx),dot(gy,gy))*${(Q.atlas * Q.atlas).toFixed(1)}));float al=ia.a*(1.+md*.22);${Q.msaa ? 'float aa=clamp((al-.4)/max(fwidth(al)*.5,.12)+.5,0.,1.);if(aa<.03)discard;' : 'float aa=1.;if(al<.4)discard;'}
          vec4 inn=mix(textureGrad(iN,iu0,gx,gy),textureGrad(iN,iu1,gx,gy),mxv);float fAO=inn.a/max(ia.a,.05);vec3 ac=ia.rgb/max(ia.a,.05);diffuseColor=vec4(ac*ac*(.80+.34*vSd)*mix(.62,1.06,smoothstep(.05,.75,vIu.y))*mix(vec3(1.),vec3(1.08,1.0,.86),fract(vSd*5.3)*.6),aa*fI);`)
        .replace('#include <normal_fragment_begin>', /* glsl */`vec3 inm=normalize(inn.rgb/max(ia.a,.05)*2.-1.);float ba=(vFr.x+mxv)/8.*6.28318+vFr.z;vec3 fz=vec3(sin(ba),0.,cos(ba)),fx=vec3(fz.z,0.,-fz.x);vec3 normal=normalize((viewMatrix*vec4(fx*inm.x+vec3(0.,1.,0.)*inm.y+fz*inm.z,0.)).xyz);vec3 nonPerturbedNormal=normal;`)
        .replace('#include <aomap_fragment>', '{vec3 cp=vec3((vIu.x*2.-1.)*1.35,(vIu.y-vCr.x)/vCr.y,0.);float r2=dot(cp.xy,cp.xy);if(r2>.96)cp.xy*=sqrt(.96/r2);cp.z=sqrt(max(0.,1.-dot(cp.xy,cp.xy)))*.95;float bq=dot(cp,vLs),tq=-bq+sqrt(max(0.,bq*bq+1.-dot(cp,cp)));reflectedLight.directDiffuse*=mix(.10,1.,exp(-tq*2.1));}  /* sunlight that crossed the crown to reach this point */reflectedLight.indirectDiffuse*=mix(.25,1.,fAO);reflectedLight.indirectSpecular*=fAO*.2;reflectedLight.directDiffuse*=mix(.14,1.,fAO*fAO);reflectedLight.directSpecular*=.10;');
    }, this.iu); m.defines.FOLIAGE = ''; m.side = THREE.DoubleSide; if (Q.msaa) m.alphaToCoverage = true; this.im = m;
    // one instanced quad batch per 128 m tile
    const quad = new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), nrm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]); this.tiles = [];
    for (let t = 0; t < 1024; t++) {
      const a = this.off[t], b = this.off[t + 1], I = [[], []], J = [[], []]; let y0 = 1e9, y1 = -1e9; for (let i = a; i < b; i++) { const s = this.S[i]; if (s >= ROCK) continue; const w = SP[s].shrub ? 1 : 0; const k = this.kindOf[s] + this.V[i] % V[s]; I[w].push(this.X[i], this.Y[i], this.Z[i], this.R[i]); J[w].push(k, this.C[i] * asp(this.V[i]), this.C[i] * asy(this.V[i]), 0); y0 = Math.min(y0, this.Y[i]); y1 = Math.max(y1, this.Y[i]); }
      const cx = -HALF + (t % 32 + .5) * 128, cz = -HALF + ((t / 32 | 0) + .5) * 128;
      const ms = I.map((d, w) => { if (!d.length) return null; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(quad, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(d), 4)); g.setAttribute('aJ', new THREE.InstancedBufferAttribute(new Float32Array(J[w]), 4)); g.instanceCount = d.length / 4; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (y0 + y1) / 2 + 4, cz), 95 + (y1 - y0) / 2 + 8); const q = new THREE.Mesh(g, m); q.receiveShadow = true; q.visible = false; this.scene.add(q); return q; }); this.tiles.push({ cx, cz, ms });
    }
  }
  bakeKind(k, i) {
    const r = this.r, s = SP[k.sp], F = this.F, w = s.w * 1.42, h = s.h * 1.12, cam = this.bc || (this.bc = new THREE.OrthographicCamera()), ort = r.getRenderTarget(), ac = r.autoClear, env = this.scene.environment; k.bm.visible = true; r.autoClear = false; const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 0);
    for (let p = 0; p < 2; p++) { this.bn.value = p; r.setRenderTarget(this.ia[p]); for (let f = 0; f < 8; f++) { const id = i * 8 + f, x = id % GC * F, y = (id / GC | 0) * F, a = f / 8 * 6.28318; cam.left = -w; cam.right = w; cam.bottom = -.02 * h; cam.top = h * .98; cam.near = .1; cam.far = 60; cam.position.set(Math.sin(a) * 30, 0, Math.cos(a) * 30); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.ia[p].viewport.set(x, y, F, F); this.ia[p].scissor.set(x, y, F, F); this.ia[p].scissorTest = true; r.setRenderTarget(this.ia[p]); r.clear(); r.render(this.bs, cam); } this.ia[p].viewport.set(0, 0, Q.atlas, Q.atlas); this.ia[p].scissorTest = false; }
    k.bm.visible = false; r.setClearColor(cc, ca); r.autoClear = ac; r.setRenderTarget(ort); this.dirty = true;
  }
  mips() { const gl = this.r.getContext(); for (const t of this.ia) { const h = this.r.properties.get(t.texture).__webglTexture; this.r.state.bindTexture(gl.TEXTURE_2D, h); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5); this.r.state.unbindTexture(); } this.dirty = false; }
  /** yearly calendar: m = fractional month 0..12 (0 = 1 January) */
  season(m, dry, force) {
    const at = (a) => { const i = Math.floor(m - .5 + 12) % 12, f = ((m - .5) % 1 + 1) % 1; return lerp(a[i], a[(i + 1) % 12], f); }, win = (a, b) => { b = b < a ? b + 12 : b; let q = m; if (q < a - 1) q += 12; return smooth(a - .35, a + .35, q) * (1 - smooth(b + .7, b + 1.4, q)); };
    SP.forEach((s, i) => { const u = this.su[i]; let c = s.col.slice(); const mixc = (t, k) => { c = c.map((v, j) => lerp(v, t[j], k)); }; if (s.dry) mixc(s.dry, dry); else mixc(c.map((v, j) => v * [1.12, .94, .9][j]), dry); if (s.young) mixc(s.young[2], win(s.young[0], s.young[1]) * .28); if (s.autumn) mixc(s.autumn[2], win(s.autumn[0], s.autumn[1]) * .74); const key = [...c, at(s.den), s.fl ? win(s.fl[0], s.fl[1]) * s.fl[2] : 0]; const old = u.key; u.uTint.value.set(...c); u.uDen.value = key[3]; u.uFl.value = key[4]; if (!old || force || key.some((v, j) => Math.abs(v - old[j]) > (j < 3 ? .012 : .06))) { u.key = key; this.kinds.forEach((k, q) => { if (k.sp === i && !this.queue.includes(q)) this.queue.push(q); }); } });
  }
  flush(n) { while (n-- > 0 && this.queue.length) { const q = this.queue.shift(); this.bakeKind(this.kinds[q], q); } if (this.dirty && !this.queue.length) this.mips(); }
  near(x, z, r, cb) { const { G, cs, cc, ord } = this.g, a = clamp((x - r + HALF) / cs | 0, 0, G - 1), b = clamp((x + r + HALF) / cs | 0, 0, G - 1), c = clamp((z - r + HALF) / cs | 0, 0, G - 1), d = clamp((z + r + HALF) / cs | 0, 0, G - 1), r2 = r * r; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const k = j * G + i; for (let q = cc[k]; q < cc[k + 1]; q++) { const p = ord[q], dx = this.X[p] - x, dz = this.Z[p] - z, e = dx * dx + dz * dz; if (e < r2) cb(p, e); } } }
  /** push a body out of trunks and boulders */
  collide(p, rad) { this.near(p.x, p.z, 4, (i, e) => { const s = this.S[i], sc = this.C[i]; let r = s >= ROCK ? .62 * sc : SP[s].shrub ? (SP[s].h > 1.2 ? .28 : 0) : .26 * sc; if (!r) return; if (s >= ROCK && p.y > this.Y[i] + .75 * sc) return; r += rad; if (e < r * r) { const d = Math.sqrt(e) || .01, k = (r - d) / d; p.x += (p.x - this.X[i]) * k; p.z += (p.z - this.Z[i]) * k; } }); }
  cover(x, z) { let c = 0; this.near(x, z, 5, (i, e) => { const s = this.S[i]; if (s < ROCK) { const w = SP[s].w * this.C[i]; if (e < w * w) c += SP[s].h > .8 ? .5 : .15; } }); return Math.min(1, c); }
  update(cam, force) {
    for (const t of this.tiles) { const d = Math.max(Math.abs(t.cx - cam.x), Math.abs(t.cz - cam.z)) - 64; if (t.ms[0]) t.ms[0].visible = d < Q.far; if (t.ms[1]) t.ms[1].visible = d < Q.shrub; }
    if (!force && this.last.distanceToSquared(cam) < 4) return; this.last.copy(cam);
    for (const k of this.kinds) k.m0.count = k.m1.count = 0; for (const r of this.rk) r.count = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s3 = new THREE.Vector3(), e = new THREE.Euler();
    this.near(cam.x, cam.z, Math.max(Q.lod1 + 2, 150), (i, d2) => {
      const s = this.S[i], d = Math.sqrt(d2), c = this.C[i];
      if (s >= ROCK) { const k = s - ROCK, a = this.rk[k * 2 + (d < 28 ? 0 : 1)]; if (d > 150 || a.count >= a.instanceMatrix.count) return; const w = this.V[i] / 255; e.set((w - .5) * .3, -this.R[i] + (w > .5 ? 3.14 : 0), ((w * 7) % 1 - .5) * .3, 'YXZ'); q.setFromEuler(e); a.setMatrixAt(a.count++, M.compose(v.set(this.X[i], this.Y[i] - .16 * c, this.Z[i]), q, s3.set(c * 1.15, c * (.7 + w * .4), c))); return; }
      const k = this.kinds[this.kindOf[s] + this.V[i] % V[s]]; if (d > k.r1 + 2) return; q.setFromAxisAngle(up, this.R[i]); M.compose(v.set(this.X[i], this.Y[i], this.Z[i]), q, s3.set(c * asp(this.V[i]), c * asy(this.V[i]), c * asp(this.V[i]))); if (d < k.r0 + 2.5 && k.m0.count < k.m0.instanceMatrix.count) k.m0.setMatrixAt(k.m0.count++, M); if (k.m1.count < k.m1.instanceMatrix.count) k.m1.setMatrixAt(k.m1.count++, M);
    });
    for (const k of this.kinds) { k.m2.count = k.m1.count; for (const m of [k.m0, k.m1, k.m2]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } } for (const r of this.rk) { r.visible = r.count > 0; r.instanceMatrix.needsUpdate = true; }
  }
}
