// Distant pedestrians: one instanced draw per character part, animated on the GPU from baked bone matrices.
import * as T from 'three';
import { G, sstep } from './core.js';
import { gait, GA } from './motion.js';
import { lampHook } from './materials.js';
const BOTH = { phone: 24, text: 24, talk: 36, talk2: 36, nod: 22, sprint: 14 }, MEN = { ...BOTH, idle: 32, idle2: 30, waitm: 34, walk: 22, walkn: 22, walkc: 22, walks: 24, walkf: 22, jog: 16, run: 16 }, WOMEN = { ...BOTH, fidle: 32, fwait: 34, ftalk: 36, fwalk: 22, fwalkn: 22, fwalkc: 22, fwalks: 24, fwalkf: 22, fjog: 16, frun: 16 }, CAP = 72;
const DUR = {}, START = [{}, {}], kinds = {};
export const TINT_GLSL = 'vec3 dye(vec3 c,vec4 t){float l=dot(c,vec3(.3,.59,.11));l/=1.+l*.7;if(t.a>1.5)l=mix(l,.27,.72);float skin=smoothstep(.02,.07,c.r-c.g)*smoothstep(-.01,.03,c.g-c.b)*smoothstep(.03,.12,c.r);return mix(c,(l*1.25+.012)*t.rgb*1.7,min(t.a,1.)*(1.-skin));}';
// two rows of the pose table are mixed: neighbouring frames of one clip, or two clips while changing from one to the other
const head = 'attribute vec4 skinIndex,skinWeight,aT;attribute vec3 aF;varying vec4 vT;uniform highp sampler2D tB;vec4 rw(int x){return mix(texelFetch(tB,ivec2(x,int(aF.x+.5)),0),texelFetch(tB,ivec2(x,int(aF.y+.5)),0),aF.z);}mat4 bone(float i){int x=int(i+.5)*3;vec4 a=rw(x),b=rw(x+1),c=rw(x+2);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}mat4 skM(){mat4 m=bone(skinIndex.x)*skinWeight.x+bone(skinIndex.y)*skinWeight.y;if(skinWeight.z>.02)m+=bone(skinIndex.z)*skinWeight.z;if(skinWeight.w>.02)m+=bone(skinIndex.w)*skinWeight.w;return m/m[3][3];}';
// Merge nearby vertices. Every vertex of a cell takes the same place and the same bones, whatever part of the skin texture it belongs to:
// texture seams stay closed, so there are no gaps in faces and collars.
function simplify(g, cell) {
  const p = g.attributes.position, uv = g.attributes.uv, n = p.count, map = new Map(), rep = new Uint32Array(n), at = new Map(), own = new Uint32Array(n);
  // the open edge of a part (neckline, sleeves) keeps its exact outline, so the next part still meets it
  const id = new Uint32Array(n), pts = new Map(), edge = new Map(), rim = new Set(), fine = cell / 60, ix = g.index.array; for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) / fine)},${Math.round(p.getY(i) / fine)},${Math.round(p.getZ(i) / fine)}`; if (!pts.has(k)) pts.set(k, i); id[i] = pts.get(k); }
  for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const a = id[ix[i + e]], b = id[ix[i + (e + 1) % 3]], k = a < b ? a * n + b : b * n + a; edge.set(k, (edge.get(k) || 0) + 1); } for (const [k, c] of edge) if (c === 1) { rim.add(Math.floor(k / n)); rim.add(k % n); }
  for (let i = 0; i < n; i++) { const w = rim.has(id[i]) ? 'r' + id[i] : `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)}`; if (!at.has(w)) at.set(w, i); own[i] = at.get(w); const k = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)},${Math.round(uv.getX(i) * 7)},${Math.round(uv.getY(i) * 7)}`; if (!map.has(k)) map.set(k, i); rep[i] = map.get(k); }
  const src = g.index.array, out = []; for (let i = 0; i < src.length; i += 3) { const a = rep[src[i]], b = rep[src[i + 1]], c = rep[src[i + 2]]; if (own[a] !== own[b] && own[b] !== own[c] && own[a] !== own[c]) out.push(a, b, c); }
  const e = new T.InstancedBufferGeometry(); e.setAttribute('normal', g.attributes.normal); e.setAttribute('uv', g.attributes.uv); for (const k of ['position', 'skinIndex', 'skinWeight']) { const a = g.attributes[k], s = a.itemSize, src = a.array, w = a.isInterleavedBufferAttribute ? a.data.stride : s, f = a.offset || 0, A = new src.constructor(n * s); for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) A[i * s + j] = src[own[i] * w + f + j]; e.setAttribute(k, new T.BufferAttribute(A, s, a.normalized)); } e.setIndex(new T.BufferAttribute(new Uint16Array(out), 1)); return e;
}
export function bakeCrowd(scene, names, makeRig, clips) {
  [MEN, WOMEN].forEach((l, i) => { let r = 0; for (const c in l) { START[i][c] = r; r += l[c]; DUR[c] = clips[c].duration; } });
  for (const name of names) {
    const fem = +(name[0] === 'f'), CLIPS = fem ? WOMEN : MEN, ST = START[fem], ROWS = Object.values(CLIPS).reduce((a, b) => a + b, 0);
    const R = makeRig(name), parts = []; scene.add(R.root); R.mesh.traverse(o => { if (o.isSkinnedMesh && !/opacity|glasses|pistol/.test(o.material.name)) parts.push(o); }); const shared = [], idx = parts.map(o => { const S = o.skeleton; let k = shared.findIndex(q => q.S.bones.length === S.bones.length && q.S.bones.every((b, i) => b === S.bones[i] && q.S.boneInverses[i].equals(S.boneInverses[i])) && q.o.bindMatrix.equals(o.bindMatrix)); if (k < 0) { k = shared.length; shared.push({ S, o, d: new Uint16Array(S.bones.length * 12 * ROWS) }); } return k; }), m = new T.Matrix4(), hf = T.DataUtils.toHalfFloat;
    for (const c in CLIPS) { for (const a in R.act) R.act[a].setEffectiveWeight(0); const act = R.a(c); act.setEffectiveWeight(1); act.time = 0; act.timeScale = 1; for (let f = 0; f < CLIPS[c]; f++) { R.mix.setTime(f / CLIPS[c] * DUR[c]); R.root.updateMatrixWorld(true); shared.forEach(({ S, o, d }) => { const w = S.bones.length * 12, row = (ST[c] + f) * w; S.bones.forEach((b, i) => { m.multiplyMatrices(b.matrixWorld, S.boneInverses[i]).multiply(o.bindMatrix); const e = m.elements, q = row + i * 12; for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) d[q + r * 4 + j] = hf(e[j * 4 + r]); }); }); } }
    const aF = new T.InstancedBufferAttribute(new Float32Array(CAP * 3), 3), aT = new T.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), M = new T.InstancedBufferAttribute(new Float32Array(CAP * 16), 16); for (const a of [aF, aT, M]) a.setUsage(T.DynamicDrawUsage);
    for (const q of shared) { q.t = new T.DataTexture(q.d, q.S.bones.length * 3, ROWS, T.RGBAFormat, T.HalfFloatType); q.t.needsUpdate = true; } const fh = T.DataUtils.fromHalfFloat; const list = parts.map((o, k) => {
      const { d, t: tb } = shared[idx[k]], s0 = new T.Vector3(fh(d[0]), fh(d[4]), fh(d[8])).length(), g = simplify(o.geometry, (/head/.test(o.material.name) ? .0115 : name[0] === 'f' ? .032 : .042) / s0); g.setAttribute('aF', aF); g.setAttribute('aT', aT);
      const src = o.material, body = /body/.test(src.name), mt = new T.MeshStandardMaterial({ map: src.map, normalMap: null, color: src.color, roughness: src.roughness, metalness: 0, envMapIntensity: .9, side: T.DoubleSide /* a merged triangle can end up turned over */, alphaTest: src.alphaTest });
      const patch = (s, col) => { s.uniforms.tB = { value: tb }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <beginnormal_vertex>', 'mat4 kM=skM();vT=aT;vec3 objectNormal=normalize(mat3(kM)*normal);').replace('#include <begin_vertex>', (col ? '' : 'mat4 kM=skM();vT=aT;') + 'vec3 transformed=(kM*vec4(position,1.)).xyz;'); if (col && body) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT;' + TINT_GLSL).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=dye(diffuseColor.rgb,vT);'); };
      mt.onBeforeCompile = s => patch(s, true); mt.customProgramCacheKey = () => 'crowd' + body; lampHook(mt); const im = new T.InstancedMesh(g, mt, CAP); im.instanceMatrix = M; im.frustumCulled = false; im.count = 0; im.castShadow = true; im.receiveShadow = true;
      const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dm.onBeforeCompile = s => patch(s, false); dm.customProgramCacheKey = () => 'crowdD2'; im.customDepthMaterial = dm; scene.add(im); return im;
    });
    kinds[name] = { ST, CLIPS, list, aF, aT, M, k: 0 }; scene.remove(R.root);
  }
}
export const crowd = { count: 0 };
export function beginCrowd() { for (const n in kinds) kinds[n].k = 0; crowd.count = 0; }
const _m = new T.Matrix4(), _r = new T.Matrix4(), _e = new T.Euler(0, 0, 0, 'YXZ');
export function putCrowd(h, dt) {
  const K = kinds[h.kind]; if (!K || K.k >= CAP) return false; const i = K.k++, f = h.fem, C = K.CLIPS, S = K.ST; crowd.count++; const g = gait(h, h.down || h.swim ? 0 : h.v, dt);
  let c = h.pose && C[h.pose] && h.v < .3 && !h.down ? h.pose : g.k < .5 ? (C[h.idle] ? h.idle : f ? 'fidle' : 'idle') : g.top, o = h.cr ||= { c, t: 9, u: h.seed * 5, p: 0 }; if (o.c !== c) { o.p = o.row; o.c = c; o.t = 0; } o.t += dt; o.u += dt;
  const n = C[c], x = (g.w[c] !== undefined && GA[c] ? (g.ph + GA[c][2]) % 1 : o.u / DUR[c] % 1) * n, r = x | 0; o.row = S[c] + r; const A = K.aF.array, j = i * 3; if (o.t < .24) { A[j] = o.p; A[j + 1] = S[c] + r; A[j + 2] = sstep(0, .24, o.t); } else { A[j] = S[c] + r; A[j + 1] = S[c] + (r + 1) % n; A[j + 2] = x - r; }
  const t = h.tint; K.aT.setXYZW(i, t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1, t ? t[3] : 0); _m.makeRotationFromEuler(_e.set(0, h.yaw, 0)); const s = h.size || 1; _m.elements[12] = h.x; _m.elements[13] = h.y; _m.elements[14] = h.z; if (h.down) { _r.makeRotationX(h.ang * 1.52 * h.fdir); _r.elements[13] = h.ang * .13; _m.multiply(_r); } _m.scale({ x: s, y: s, z: s }); _m.toArray(K.M.array, i * 16); return true;
}
export function endCrowd() { for (const n in kinds) { const K = kinds[n]; for (const m of K.list) { m.count = K.k; m.visible = K.k > 0; m.castShadow = G.quality !== 'low'; } if (K.k) K.aF.needsUpdate = K.aT.needsUpdate = K.M.needsUpdate = true; } }
