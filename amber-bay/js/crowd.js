// Distant pedestrians: one instanced draw per character part, animated on the GPU from baked bone matrices.
import * as T from 'three';
import { G, U } from './core.js';
import { lampHook } from './materials.js';
const CLIPS = { idle: 32, walk: 28, run: 20, fidle: 32, fwalk: 28, frun: 20, phone: 32, talk: 40 }, CAP = 72;
const DUR = {}; let START = {}, ROWS = 0; const kinds = {};
export const TINT_GLSL = 'vec3 dye(vec3 c,vec4 t){float l=dot(c,vec3(.3,.59,.11));l/=1.+l*.7;float skin=smoothstep(.02,.07,c.r-c.g)*smoothstep(-.01,.03,c.g-c.b)*smoothstep(.03,.12,c.r);return mix(c,(l*1.25+.012)*t.rgb*1.7,t.a*(1.-skin));}';
const head = 'attribute vec4 skinIndex,skinWeight,aT;attribute float aF;varying vec4 vT;uniform highp sampler2D tB;mat4 bone(float i){int x=int(i+.5)*3,y=int(aF+.5);vec4 a=texelFetch(tB,ivec2(x,y),0),b=texelFetch(tB,ivec2(x+1,y),0),c=texelFetch(tB,ivec2(x+2,y),0);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}mat4 skM(){return bone(skinIndex.x)*skinWeight.x+bone(skinIndex.y)*skinWeight.y+bone(skinIndex.z)*skinWeight.z+bone(skinIndex.w)*skinWeight.w;}';
// merge nearby vertices; only the index buffer changes
function simplify(g, cell) {
  const p = g.attributes.position, uv = g.attributes.uv, n = p.count, map = new Map(), rep = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)},${Math.round(uv.getX(i) * 7)},${Math.round(uv.getY(i) * 7)}`; if (!map.has(k)) map.set(k, i); rep[i] = map.get(k); }
  const src = g.index.array, out = []; for (let i = 0; i < src.length; i += 3) { const a = rep[src[i]], b = rep[src[i + 1]], c = rep[src[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const e = new T.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) e.setAttribute(k, g.attributes[k]); e.setIndex(new T.BufferAttribute(new Uint16Array(out), 1)); return e;
}
export function bakeCrowd(scene, names, makeRig, clips) {
  ROWS = 0; START = {}; for (const c in CLIPS) { START[c] = ROWS; ROWS += CLIPS[c]; DUR[c] = clips[c].duration; }
  for (const name of names) {
    const R = makeRig(name), parts = []; scene.add(R.root); R.mesh.traverse(o => { if (o.isSkinnedMesh && !/opacity|glasses|pistol/.test(o.material.name)) parts.push(o); }); const data = parts.map(o => new Float32Array(o.skeleton.bones.length * 3 * 4 * ROWS)), m = new T.Matrix4();
    for (const c in CLIPS) { for (const a in R.act) R.act[a].setEffectiveWeight(0); const act = R.a(c); act.setEffectiveWeight(1); act.time = 0; for (let f = 0; f < CLIPS[c]; f++) { R.mix.setTime(f / CLIPS[c] * DUR[c]); R.root.updateMatrixWorld(true); parts.forEach((o, k) => { const S = o.skeleton, w = S.bones.length * 12, row = (START[c] + f) * w; S.bones.forEach((b, i) => { m.multiplyMatrices(b.matrixWorld, S.boneInverses[i]).multiply(o.bindMatrix); const e = m.elements, q = row + i * 12; for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) data[k][q + r * 4 + j] = e[j * 4 + r]; }); }); } }
    const aF = new T.InstancedBufferAttribute(new Float32Array(CAP), 1), aT = new T.InstancedBufferAttribute(new Float32Array(CAP * 4), 4), M = new T.InstancedBufferAttribute(new Float32Array(CAP * 16), 16); for (const a of [aF, aT, M]) a.setUsage(T.DynamicDrawUsage);
    const list = parts.map((o, k) => {
      const w = o.skeleton.bones.length * 3, tb = new T.DataTexture(data[k], w, ROWS, T.RGBAFormat, T.FloatType); tb.needsUpdate = true; const s0 = new T.Vector3(data[k][0], data[k][4], data[k][8]).length(), g = simplify(o.geometry, .042 / s0); g.setAttribute('aF', aF); g.setAttribute('aT', aT);
      const src = o.material, body = /body/.test(src.name), mt = new T.MeshStandardMaterial({ map: src.map, normalMap: null, color: src.color, roughness: src.roughness, metalness: 0, envMapIntensity: .9, side: src.side, alphaTest: src.alphaTest });
      const patch = (s, col) => { s.uniforms.tB = { value: tb }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <beginnormal_vertex>', 'mat4 kM=skM();vT=aT;vec3 objectNormal=normalize(mat3(kM)*normal);').replace('#include <begin_vertex>', (col ? '' : 'mat4 kM=skM();vT=aT;') + 'vec3 transformed=(kM*vec4(position,1.)).xyz;'); if (col && body) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT;' + TINT_GLSL).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=dye(diffuseColor.rgb,vT);'); };
      mt.onBeforeCompile = s => patch(s, true); mt.customProgramCacheKey = () => 'crowd' + body; lampHook(mt); const im = new T.InstancedMesh(g, mt, CAP); im.instanceMatrix = M; im.frustumCulled = false; im.count = 0; im.castShadow = true; im.receiveShadow = true;
      const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dm.onBeforeCompile = s => patch(s, false); dm.customProgramCacheKey = () => 'crowdD'; im.customDepthMaterial = dm; scene.add(im); return im;
    });
    kinds[name] = { list, aF, aT, M, k: 0 }; scene.remove(R.root);
  }
}
export const crowd = { count: 0 };
export function beginCrowd() { for (const n in kinds) kinds[n].k = 0; crowd.count = 0; }
const _m = new T.Matrix4(), _r = new T.Matrix4(), _e = new T.Euler(0, 0, 0, 'YXZ');
export function putCrowd(h) {
  const K = kinds[h.kind]; if (!K || K.k >= CAP) return false; const i = K.k++, v = h.v, f = h.fem; crowd.count++; let c = h.down || h.swim ? (f ? 'fidle' : 'idle') : h.pose && CLIPS[h.pose] ? h.pose : v < .15 ? (f ? 'fidle' : 'idle') : v < 2.4 ? (f ? 'fwalk' : 'walk') : f ? 'frun' : 'run';
  const sp = c === 'walk' ? v / 1.01 : c === 'fwalk' ? v / 1.21 : c === 'run' ? v / 2.88 : c === 'frun' ? v / 2.76 : 1; h.cph = ((h.cph ?? h.seed) + (U.uTime.value - (h.cpt ?? U.uTime.value)) * sp / DUR[c]) % 1; h.cpt = U.uTime.value; K.aF.array[i] = START[c] + (Math.floor(h.cph * CLIPS[c]) % CLIPS[c] + CLIPS[c]) % CLIPS[c];
  const t = h.tint; K.aT.setXYZW(i, t ? t[0] : 1, t ? t[1] : 1, t ? t[2] : 1, t ? t[3] : 0); _m.makeRotationFromEuler(_e.set(0, h.yaw, 0)); const s = h.size || 1; _m.elements[12] = h.x; _m.elements[13] = h.y; _m.elements[14] = h.z; if (h.down) { _r.makeRotationX(h.ang * 1.52 * h.fdir); _r.elements[13] = h.ang * .13; _m.multiply(_r); } _m.scale({ x: s, y: s, z: s }); _m.toArray(K.M.array, i * 16); return true;
}
export function endCrowd() { for (const n in kinds) { const K = kinds[n]; for (const m of K.list) { m.count = K.k; m.visible = K.k > 0; m.castShadow = G.quality !== 'low'; } if (K.k) K.aF.needsUpdate = K.aT.needsUpdate = K.M.needsUpdate = true; } }
