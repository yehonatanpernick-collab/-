// Everyday vehicles for traffic and parking: a set per city, drawn as instances with a near and a far version, repaintable bodies and turning wheels.
import * as T from 'three';
import { gltf } from './world.js';
const PAINT = [0xf2f2f0, 0xe4e4e0, 0xf0f0ee, 0x15161a, 0x26282b, 0x8d9297, 0xb4b8bb, 0x5d6368, 0x6d1216, 0x1f3a63, 0xd8d6cf, 0x3c4146, 0x23402f, 0x8a6b45];
const SP = { lbus: { bus: 1 }, erga: { bus: 1 }, truck: { van: 1, col: [0xf2f2f0, 0xe8e6df, 0xd9dde0] }, van: { van: 1, col: [0xf2f2f0, 0xe4e4e0, 0x1f3a63, 0x4a4d50] }, sprinter: { van: 1, col: [0xf2f2f0, 0xf2f2f0, 0xe4e4e0, 0xc9a227, 0x1f3a63] }, kei: { van: 1 }, crown: { col: [0x0b0c0e, 0x0b0c0e, 0x10182c, 0x2c4a34] }, tx4: { col: [0x08090a, 0x08090a, 0x08090a, 0x5a1016, 0x14243f] }, cab: {} };
// model: share of moving traffic (parked ones leave out buses and trucks)
const SETS = {
  telaviv: { golf: 3, ceed: 4, mazda3: 4, mazda2: 3, mazda6: 2, prius: 2, suv: 1, sprinter: 2, truck: 1 }, jerusalem: { ceed: 4, mazda3: 3, mazda2: 3, golf: 2, mazda6: 2, prius: 2, sprinter: 2, truck: 1, suv: 1 },
  nyc: { cab: 7, suv: 4, pickup: 2, mazda6: 2, prius: 2, minivan: 1, van: 2, truck: 2, bmw4: 1 }, paris: { golf: 4, mazda2: 3, ceed: 3, bmw4: 2, prius: 2, mazda3: 2, wagon: 1, sprinter: 3 },
  london: { tx4: 6, lbus: 3, golf: 4, ceed: 3, mazda2: 2, bmw4: 2, prius: 2, sprinter: 2 }, dubai: { suv: 6, bmw4: 3, jeep: 2, mazda6: 3, pickup: 2, minivan: 1, mazda3: 2, truck: 1 },
  tokyo: { crown: 5, kei: 2, erga: 2, prius: 4, mazda2: 3, mazda3: 2, minivan: 2, truck: 1 }, rio: { golf: 4, mazda2: 4, ceed: 3, mazda3: 2, pickup: 1, sprinter: 2, truck: 1 },
  alps: { wagon: 4, golf: 4, suv: 2, bmw4: 2, ceed: 2, sprinter: 1, jeep: 1 }, canyon: { pickup: 5, suv: 4, jeep: 3, mazda6: 2, van: 2, truck: 2, minivan: 1 },
};
function material(map, wheels) {
  map.anisotropy = 4; const m = new T.MeshStandardMaterial({ map, roughness: .2, metalness: 1, side: T.DoubleSide }), wc = Array.from({ length: 4 }, (_, i) => wheels[i] ? new T.Vector3(wheels[i][1], wheels[i][2], wheels[i][3]) : new T.Vector3(0, 0, 1));
  m.onBeforeCompile = s => {
    s.uniforms.wc = { value: wc };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _at;attribute float aRun;uniform vec3 wc[4];varying float vAt;varying float vY;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec2 rcs=vec2(1.,0.);vec3 rc=vec3(0.);if(_at.y>.5){rc=wc[int(_at.y+.5)-1];float ra=-aRun/rc.z;rcs=vec2(cos(ra),sin(ra));objectNormal.yz=vec2(objectNormal.y*rcs.x-objectNormal.z*rcs.y,objectNormal.y*rcs.y+objectNormal.z*rcs.x);}')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif(_at.y>.5){vec2 q=transformed.yz-rc.xy;transformed.yz=rc.xy+vec2(q.x*rcs.x-q.y*rcs.y,q.x*rcs.y+q.y*rcs.x);}vAt=_at.x;vY=position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAt;varying float vY;').replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv);float pm=clamp(tx.a*2.01-1.01,0.,1.),K=floor(vAt+.5),lm=dot(tx.rgb,vec3(.3,.59,.11)),hi=max(max(tx.r,tx.g),tx.b),st=(hi-min(min(tx.r,tx.g),tx.b))/max(.01,hi);
diffuseColor.rgb=mix(tx.rgb,tx.rgb*vColor,pm);float rg=.14,mt=0.;
if(K<.5){mt=(1.-pm)*.7*smoothstep(.2,.5,lm)*(1.-smoothstep(.12,.35,st));}else if(K<1.5)rg=.05;else if(K<2.5){rg=.12;mt=1.;}else if(K<3.5)rg=.6;else if(K<4.5){float q=smoothstep(.03,.16,lm);mt=q*.85;rg=mix(.85,.3,q);}else if(K<7.5)rg=.1;else rg=.5;
float du=smoothstep(.75,.15,vY)*.28;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.145,.125),du);rg=mix(rg,.8,du);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rg;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mt;')
      .replace('#include <emissivemap_fragment>', 'if(K>4.5&&K<6.5)totalEmissiveRadiance+=tx.rgb*atmNight.x*2.5;');
  };
  m.customProgramCacheKey = () => 'fleet1'; return m;
}
function bake(q, mat, n, parent) { // positions are stored as scaled integers: turn them back into metres
  q.updateWorldMatrix(true, false); const a = q.geometry.attributes, N = a.position.count, P = new Float32Array(N * 3), v = new T.Vector3(), g = new T.BufferGeometry();
  for (let i = 0; i < N; i++) v.fromBufferAttribute(a.position, i).applyMatrix4(q.matrixWorld).toArray(P, i * 3);
  g.setAttribute('position', new T.BufferAttribute(P, 3)); for (const k of ['normal', 'uv', '_at']) g.setAttribute(k, a[k]); g.setIndex(q.geometry.index); g.setAttribute('aRun', new T.InstancedBufferAttribute(new Float32Array(n), 1));
  const m = new T.InstancedMesh(g, mat, n); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; parent.add(m); return m;
}
export class Fleet {
  constructor(id, parent, n) { this.g = new T.Group(); parent.add(this.g); this.n = n; this.m = []; this.ready = this.load(SETS[id] || SETS.telaviv); }
  async load(set) {
    const L = await Promise.all(Object.entries(set).map(async ([k, w]) => { try { return [k, w, (await gltf.loadAsync(`vehicles/t/${k}.glb`)).scene]; } catch { return null; } }));
    for (const e of L) { if (!e) continue; const [k, w, sc] = e, u = sc.userData, sp = SP[k] || {}, get = n => { let r; sc.getObjectByName(n)?.traverse(o => { if (o.isMesh) r ??= o; }); return r; }, a = get('near'); if (!a) continue; const mat = material(a.material.map, u.wheels), f = get('far');
      const near = bake(a, mat, this.n, this.g); this.m.push({ k, w, park: sp.bus || k === 'truck' ? 0 : sp.van ? w * .6 : w, near, far: f ? bake(f, mat, this.n, this.g) : near, size: u.size, lf: u.lf, lr: u.lr, kind: sp.bus ? 2 : sp.van ? 1 : 0, col: (sp.col || PAINT).map(c => new T.Color(c)) }); }
    return this.ok = this.m.length > 0;
  }
  // h in 0..1 picks a model by its share
  pick(h, key = 'w', narrow = 0) { const ok = o => !(narrow && o.kind === 2); let s = 0; for (const o of this.m) if (ok(o)) s += o[key]; h *= s; for (const o of this.m) if (ok(o) && (h -= o[key]) < 0) return o; return this.m[0]; }
  begin(x, z) { this.x = x; this.z = z; for (const o of this.m) o.near.count = o.far.count = 0; }
  add(o, mx, col, run) { const e = mx.elements, M = Math.hypot(e[12] - this.x, e[14] - this.z) < 42 ? o.near : o.far; if (M.count >= this.n) return; const i = M.count++; M.setMatrixAt(i, mx); col.toArray(M.instanceColor.array, i * 3); M.geometry.attributes.aRun.array[i] = run; }
  end() { for (const o of this.m) for (const M of new Set([o.near, o.far])) { M.visible = M.count > 0; if (M.visible) M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = M.geometry.attributes.aRun.needsUpdate = true; } }
  dispose() { this.g.removeFromParent(); for (const o of this.m) for (const M of new Set([o.near, o.far])) { M.geometry.dispose(); M.material.map?.dispose(); M.material.dispose(); M.dispose(); } this.m = []; }
}
