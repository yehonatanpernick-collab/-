// Animals in motion. Quad: procedural quadruped - world-locked footfalls, 3-segment limb solver, gait blending. Clip: authored cycles.
import { THREE, U, Q, hook, vtx, clamp, lerp, smooth, damp, rng, ground, gnormal } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
const V3 = THREE.Vector3, Qt = THREE.Quaternion, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Zz = new V3(0, 0, 1);
const wm = { trunk: ['Pelvis', 'Spine1', 'Spine2', 'Chest'], head: 'Head', jaw: 'Jaw', ears: ['EarL1', 'EarR1'], legs: [['LegBL1', 'LegBL2', 'LegBL3', 'LegBLAnkle'], ['LegFL1', 'LegFL2', 'LegFL3', 'LegFLAnkle'], ['LegBR1', 'LegBR2', 'LegBR3', 'LegBRAnkle'], ['LegFR1', 'LegFR2', 'LegFR3', 'LegFRAnkle']] };
// sizes: shoulder heights follow the Levantine populations
export const SPEC = {
  gazelle: { scale: .84, trunk: ['Pelvis', 'Spine', 'Chest'], neck: ['Neck', 'NeckUpper'], head: 'Head', jaw: 'Jaw', ears: ['Ear_L', 'Ear_R'], tail: ['Tail', 'TailTip'], legs: [['HL_Upper', 'HL_Lower', 'HL_Cannon', 'HL_Hoof'], ['FL_Upper', 'FL_Lower', 'FL_Cannon', 'FL_Hoof'], ['HR_Upper', 'HR_Lower', 'HR_Cannon', 'HR_Hoof'], ['FR_Upper', 'FR_Lower', 'FR_Cannon', 'FR_Hoof']], walk: 1.25, trot: 3.2, gal: 5, graze: 2.2, gHead: -1.12, muz: [0, -.05, .19], run: .30, rough: .78 },
  wolf: { ...wm, scale: .74, neck: ['Neck1', 'Neck2', 'Neck3'], tail: ['Tail1', 'Tail2', 'Tail3', 'Tail4'], walk: 1.5, trot: 3.6, gal: 6, graze: 1.35, gHead: -.5, muz: [0, -.05, .28], run: .35, rough: .85 },
  lion: { ...wm, scale: .92, neck: ['Neck1', 'Neck2', 'Neck3'], tail: ['Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6'], walk: 1.6, trot: 3.8, gal: 6.5, graze: 1.3, gHead: -.5, muz: [0, -.05, .28], run: .30, rough: .8 },
  boar: { ...wm, scale: .80, neck: ['Neck1', 'Neck2'], tail: ['Tail1', 'Tail2', 'Tail3', 'Tail4'], walk: 1.2, trot: 2.9, gal: 5, graze: .55, gHead: .15, muz: [0, -.1, .38], run: .1, rough: .9 },
  leopard: { scale: 1.0, trunk: ['Root_M', 'Spine1_M', 'Spine2_M', 'Spine3_M', 'Chest_M'], neck: ['Neck_M', 'Neck1_M', 'Neck2_M'], head: 'Head_M', jaw: 'Jaw_M', ears: ['Ear1_L', 'Ear1_R'], tail: ['Tail0_M', 'Tail7_M', 'Tail8_M', 'Tail9_M', 'Tail10_M', 'Tail11_M', 'Tail12_M', 'Tail13_M', 'Tail14_M', 'Tail15_M', 'Tail16_M'], legs: [['Hip_L', 'Knee_L', 'Ankle_L', 'Toes1_L'], ['Shoulder_L', 'Elbow_L', 'Wrist_L', 'MiddleFinger1_L'], ['Hip_R', 'Knee_R', 'Ankle_R', 'Toes1_R'], ['Shoulder_R', 'Elbow_R', 'Wrist_R', 'MiddleFinger1_R']], walk: 1.4, trot: 3.4, gal: 6, graze: .75, gHead: .05, muz: [0, -.05, .2], run: .1, rough: .75 },
  fallow: { scale: .96, trunk: ['Body', 'Torso', 'Torso2', 'Torso3'], neck: ['Neck1', 'Neck2', 'Neck3'], head: 'Head', ears: ['Ear1L', 'Ear1R'], tail: ['Tail1', 'Tail2', 'Tail3'], legs: [['BackLegL', 'BackUpperLegL', 'BackLowerLegL', 'BackLowerLegL_end'], ['FrontUpperLegL', 'FrontLowerLegL', 'FrontLowerLegL_end'], ['BackLegR', 'BackUpperLegR', 'BackLowerLegR', 'BackLowerLegR_end'], ['FrontUpperLegR', 'FrontLowerLegR', 'FrontLowerLegR_end']], feet: ['IKBackLegL', 'IKFrontLegL', 'IKBackLegR', 'IKFrontLegR'], walk: 1.35, trot: 3.4, gal: 5.5, graze: 2.0, gHead: -.95, muz: [0, -.06, .22], run: .3, rough: .8 },
  jackal: { clip: 1, scale: 1.0, rough: .85, c: { walk: ['1_Walk', 1.15], trot: ['Trot', 2.6], run: ['Gallop', 8], idle: 'Idle', alert: 'Alert', eat: 'SniffIdle', lie: 'LieIdle', howl: 'Howl' } },
  bear: { clip: 1, scale: .66, rough: .9, c: { walk: ['Walk', 1.1], trot: ['Trot', 3.2], run: ['Run', 8.5], idle: 'Stand_Breathing_01', alert: 'Stand_Idle_01', eat: 'Stand_Eating_01', lie: 'Stand_Idle_01' } },
  elk: { clip: 1, scale: .80, rough: .85, c: { walk: ['Walk', 1.6], trot: ['Trot', 4.2], run: ['Run', 9.5], idle: 'Stand_Breathing_01', alert: 'Stand_Breathing_01', eat: 'Stand_Eating_01', lie: 'Lying_Breathing_01' } },
  eagle: { clip: 1, bird: 1, scale: 1 }, raven: { clip: 1, bird: 1, scale: 1 }, buzzard: { clip: 1, bird: 1, scale: 1 },
};
const lib = {};
const nm = n => n.replace(/_0?\d+$/, '').replace(/\./g, '');
function coat(src, sp, name) {
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughness: src.roughness < .35 && !/coat/i.test(src.name) ? src.roughness : sp.rough || .8, metalness: 0, color: src.color, side: src.side, alphaTest: src.alphaTest || (src.transparent ? .4 : 0), vertexColors: src.vertexColors }); if (m.normalMap) m.normalScale.copy(src.normalScale || new THREE.Vector2(1, 1)); if (m.map) m.map.anisotropy = 8;
  const u = m.userData.u = { uTintA: { value: new V3(1, 1, 1) }, uHorn: { value: 1 }, uGy: { value: 0 }, uHt: { value: 1 }, uDirt: { value: 0 } };
  hook(m, sh => {
    vtx(sh, name === 'gazelle' ? 'attribute float aHorn;varying float vHorn;' : ''); if (name === 'gazelle') sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHorn=aHorn;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', 'uniform vec3 uTintA;uniform float uHorn,uGy,uHt;' + (name === 'gazelle' ? 'varying float vHorn;' : '') + '\n#include <clipping_planes_pars_fragment>')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (name === 'gazelle' ? 'if(vHorn>.5&&uHorn<.5)discard;' : '') + 'diffuseColor.rgb*=uTintA*mix(1.,.62,uWet*.7);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.45,uWet*.7);')
      .replace('#include <aomap_fragment>', /* glsl */`{float hy=clamp((vWPos.y-uGy)/uHt,0.,1.);float up=(inverse(viewMatrix)*vec4(normal,0.)).y;float o=mix(.45,1.,smoothstep(-.9,.5,up+hy*.7));reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=o*.35;reflectedLight.directSpecular*=.45;
        float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);float bk=saturate(dot(-normalize(vViewPosition),(viewMatrix*vec4(uSun,0.)).xyz)*.5+.5);reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*rim*bk*.16;reflectedLight.indirectDiffuse*=1.+rim*.35;}`);
  }, u); return m;
}
export async function loadAnimals(names, onDone) {
  const L = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: "ZVI_img" }; }).setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(names.map(async n => {
    const g = await L.loadAsync(`assets/${n}.glb`), sp = SPEC[n]; g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; const a = o.geometry; if (n === 'gazelle') { const c = a.attributes.position.count, h = new Float32Array(c), v = new V3(); for (let i = 0; i < c; i++) { v.fromBufferAttribute(a.attributes.position, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); h[i] = v.y > 1.098 && v.x > -.182 && v.x < -.070 && v.z > .3 ? 1 : 0; } a.setAttribute('aHorn', new THREE.BufferAttribute(h, 1)); } });
    if (sp.clip) for (const c of g.animations) for (const t of c.tracks) { if (!t.name.endsWith('.position')) continue; const v = t.values, N = t.times.length, e = (N - 1) * 3; if (sp.bird) { const b = g.scene.getObjectByName(t.name.slice(0, -9)); if (b && (!b.parent || !b.parent.isBone)) for (let i = 0; i < N * 3; i++) v[i] = b.position.getComponent(i % 3); continue; } const d = [v[e] - v[0], v[e + 1] - v[1], v[e + 2] - v[2]], b = g.scene.getObjectByName(t.name.slice(0, -9)); if (Math.hypot(...d) * (b ? new V3().setFromMatrixScale(b.parent.matrixWorld).x : 1) < .25) continue; for (let i = 0; i < N; i++) { const f = t.times[i] / t.times[N - 1]; for (let k = 0; k < 3; k++) v[i * 3 + k] -= d[k] * f; } }
    lib[n] = g; onDone && onDone(n);
  }));
}
export function make(name) { return SPEC[name].bird ? new Flyer(name) : SPEC[name].clip ? new Clip(name) : new Quad(name); }
class Base {
  constructor(name) {
    this.name = name; const sp = this.sp = SPEC[name]; this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.inner = new THREE.Group(); this.m = skClone(lib[name].scene); this.inner.add(this.m); this.root.add(this.inner); this.mats = [];
    this.m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.material = coat(o.material, sp, name); this.mats.push(o.material); } });
  }
  tint(r, g, b) { for (const m of this.mats) m.userData.u.uTintA.value.set(r, g, b); }
  gy(y, h) { for (const m of this.mats) { m.userData.u.uGy.value = y; m.userData.u.uHt.value = h; } }
}
// ------------------------------------------------------------------------------------------------ procedural quadruped
const qi = new Qt(), q1 = new Qt(), q2 = new Qt(), v1 = new V3(), v2 = new V3(), v3 = new V3(), OFFW = [0, .24, .5, .74], OFFT = [0, .5, .5, 0], OFFG = [0, .44, .10, .56];
const rx = (q, a) => q.multiply(q2.setFromAxisAngle(X, a)), ry = (q, a) => q.multiply(q2.setFromAxisAngle(Y, a)), rz = (q, a) => q.multiply(q2.setFromAxisAngle(Zz, a));
export class Quad extends Base {
  constructor(name) {
    super(name); const sp = this.sp, B = {}; this.m.traverse(o => { if (o.isBone && !B[nm(o.name)]) B[nm(o.name)] = o; }); const get = n => { if (!B[n]) throw new Error(name + ' bone ' + n); return B[n]; };
    this.inner.scale.setScalar(sp.scale); this.root.updateMatrixWorld(true); const wp = b => new V3().setFromMatrixPosition(b.matrixWorld);
    const L = sp.legs.map(l => l.map(n => B[n] || null)); const hip = wp(L[0][0]).add(wp(L[2][0])).multiplyScalar(.5), sho = wp(L[1][0]).add(wp(L[3][0])).multiplyScalar(.5);
    const yaw = Math.atan2(sho.x - hip.x, sho.z - hip.z); this.inner.rotation.y = -yaw; const mid = hip.clone().add(sho).multiplyScalar(.5).applyAxisAngle(Y, -yaw); this.inner.position.set(-mid.x, 0, -mid.z); this.root.updateMatrixWorld(true);
    // bone records in root space
    this.b = []; const idx = new Map(), rec = (b, det) => { if (!b) return -1; if (idx.has(b)) return idx.get(b); let p = b.parent; while (p && p.isBone && !idx.has(p)) p = p.parent; const r = { b, p: p && idx.has(p) ? idx.get(p) : -1, rp: wp(b), rq: b.getWorldQuaternion(new Qt()), pq: b.parent.getWorldQuaternion(new Qt()), D: new Qt(), P: new V3(), pim: new THREE.Matrix4().copy(b.parent.matrixWorld).invert(), det }; this.b.push(r); idx.set(b, this.b.length - 1); return this.b.length - 1; };
    this.trunk = sp.trunk.map(n => rec(get(n))); this.neck = sp.neck.map(n => rec(get(n))); this.head = rec(get(sp.head)); this.jaw = sp.jaw ? rec(B[sp.jaw]) : -1; this.ears = sp.ears.map(n => rec(B[n])); this.tail = sp.tail.map(n => rec(B[n])).filter(i => i >= 0);
    this.legs = L.map((l, i) => {
      const ids = l.map(b => rec(b)), P = l.map(b => b && wp(b)); if (!P.at(-1)) { const c = P.at(-2); P[P.length - 1] = new V3(c.x, .035 * sp.scale, c.z + .04); } if (P.at(-1).y > .115) P.at(-1).y = Math.min(P.at(-1).y, .12);
      const seg = [], ang = []; for (let k = 0; k < P.length - 1; k++) { const dy = P[k + 1].y - P[k].y, dz = P[k + 1].z - P[k].z; seg.push(Math.hypot(dy, dz)); ang.push(Math.atan2(dz, -dy)); }    // angle from straight down, forward positive
      const hind = i % 2 === 0, foot = sp.feet ? rec(get(sp.feet[i]), 1) : -1; return { ids, P, seg, ang, hind, foot, footOff: foot >= 0 ? this.b[foot].rp.clone().sub(P.at(-1)) : null, x: 0, z: 0, h: P.at(-1).y, w: new V3(), from: new V3(), up: 0, planted: 1, st: 0, u: 0, len: seg.reduce((a, b) => a + b) };
    });
    for (const [a, b] of [[0, 2], [1, 3]]) { const l = this.legs[a], r = this.legs[b], x = (Math.abs(l.P[0].x - r.P[0].x) + Math.abs(l.P.at(-1).x - r.P.at(-1).x)) / 4, s = Math.sign(l.P[0].x - r.P[0].x) || 1, z = (l.P.at(-1).z + r.P.at(-1).z) / 2; l.x = s * x; r.x = -s * x; l.z = r.z = a ? lerp(z, (l.P[0].z + r.P[0].z) / 2, .6) : z; l.h = r.h = (l.h + r.h) / 2; }
    this.H = (this.legs[0].P[0].y + this.legs[1].P[0].y) / 2; this.Lb = this.legs[1].z - this.legs[0].z; this.piv = new V3(0, this.H, 0);
    // straighten a neck that was modelled turned aside
    const n0 = this.b[this.neck[0]].rp, hd = this.b[this.head].rp, d = hd.clone().sub(n0), flat = new V3(0, d.y, Math.hypot(d.x, d.z) * Math.sign(d.z || 1)); this.nfix = new Qt().setFromUnitVectors(d.clone().normalize(), flat.normalize()); this.hfix = this.nfix.clone().invert();
    if (name === 'leopard') { const he = wp(B.HeadEnd_M || B.Head_M).sub(hd); this.hfix.multiply(new Qt()); const f = new V3(0, 0, 1); if (he.length() > .01) { const a = Math.atan2(he.x, he.z); this.hfix.copy(this.nfix.clone().invert()).premultiply(new Qt().setFromAxisAngle(Y, -a * .8)); } }
    this.ph = Math.random(); this.t = Math.random() * 100; this.R = rng(Math.random() * 1e9); this.s = { graze: 0, lie: 0, ly: 0, lp: 0, run: 0, pit: 0, roll: 0, gb: 0, air: 0, bank: 0, by: 0, ear: [0, 0], earT: [0, 0], alert: 0 }; this.off = OFFW.slice(); this.first = true; this.muzzle = new V3(); this.eye = new V3(); this.steps = 0;
  }
  /** male mountain gazelle: ringed, lyrate horns 25-29 cm on a visibly thicker core */
  horns(k = .88) {
    const h = this.m.getObjectByProperty('isBone', true) && this.b[this.head].b, grp = new THREE.Group(), mt = hook(new THREE.MeshStandardMaterial({ color: 0x2a231d, roughness: .5 }), sh => { sh.fragmentShader = sh.fragmentShader; }); 
    for (const s of [-1, 1]) {
      const p0 = new V3(-.1245 + s * .0405, 1.088, .522), c = new THREE.CatmullRomCurve3([[0, 0, 0], [.003, .045, .055], [.009, .088, .10], [.026, .155, .142], [.042, .222, .158], [.040, .275, .142], [.022, .312, .118]].map(([o, u, b]) => new V3(p0.x + s * o * (u > .1 ? k * .4 + .6 : 1), p0.y + u * (u > .1 ? k : 1), p0.z - b * (u > .1 ? k * .5 + .5 : 1))));
      const n = 120, sd = 12, g = new THREE.TubeGeometry(c, n, 1, sd, false), p = g.attributes.position, ce = new V3(), q = new V3(); for (let i = 0; i <= n; i++) { const t = i / n; c.getPointAt(t, ce); const ring = t < .78 ? .5 + .5 * Math.cos(t * 6.283 * 21) : .3, r = (.0150 * Math.pow(1 - t, .62) + .0012) * (.90 + .15 * ring * (1 - smooth(.6, .8, t))); for (let j = 0; j <= sd; j++) { const o = i * (sd + 1) + j; q.fromBufferAttribute(p, o).sub(ce).multiplyScalar(r).add(ce); p.setXYZ(o, q.x, q.y, q.z); } } g.computeVertexNormals(); const me = new THREE.Mesh(g, mt); me.castShadow = true; me.frustumCulled = false; grp.add(me);
    }
    // geometry is authored in the model's own rest space
    this.m.updateMatrixWorld(true); const inv = this.restHead || (this.restHead = lib.gazelle.scene.getObjectByName(h.name).matrixWorld.clone().invert()); grp.applyMatrix4(inv); h.add(grp); this.hornGrp = grp;
  }
  fawn() { for (const m of this.mats) m.userData.u.uHorn.value = 0; }
  /** place feet under the body at once (spawn / teleport) */
  settle(x, z, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw), k = this.root.scale.x; for (const l of this.legs) { l.w.set(x + (l.x * c + l.z * s) * k, 0, z + (-l.x * s + l.z * c) * k); l.w.y = ground(l.w.x, l.w.z); l.planted = 1; l.st = 0; } this.first = false; }
  /** s:{x,z,yaw,speed,strafe?,yawRate,air,airT,airMode,graze,lie,lookYaw,lookPitch,alert,drink,dead} */
  update(dt, s) {
    const sp = this.sp, S = this.s, K = this.root.scale.x, H = this.H * K, v = Math.max(0, s.speed || 0), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), slow = Math.sqrt(H / .62); this.t += dt; if (this.first) this.settle(s.x, s.z, s.yaw);
    const kv = v / Math.sqrt(H / .62), wT = smooth(sp.walk * 1.35, sp.walk * 1.35 + .7, kv), wG = smooth(sp.gal * .86, sp.gal * 1.14, kv), wW = 1 - wT; S.run = damp(S.run, wG, 8, dt);
    const T = lerp(lerp(lerp(1.35, .86, smooth(.1, sp.walk * 1.3, kv)), lerp(.62, .50, smooth(sp.walk, sp.gal, kv)), wT), lerp(.46, .36, smooth(sp.gal, sp.gal * 3, kv)), wG) * slow, duty = lerp(lerp(.64, .44, wT), lerp(.27, .19, smooth(sp.gal, sp.gal * 3, kv)), wG);
    const tgt = wG > .5 ? OFFG : wT > .5 ? OFFT : OFFW; for (let i = 0; i < 4; i++) { let d = tgt[i] - this.off[i]; d -= Math.round(d); this.off[i] += d * Math.min(1, dt * 7); }
    const mov = v > .06, air = (s.air || 0) > .015; if (mov) this.ph = (this.ph + dt / T) % 1;
    S.graze = damp(S.graze, s.graze || 0, s.graze > S.graze ? 3.2 : 5, dt); S.lie = damp(S.lie, s.lie || 0, 1.9, dt); S.air = damp(S.air, air ? 1 : 0, 16, dt); S.alert = damp(S.alert, s.alert || 0, 5, dt); S.bank = damp(S.bank, clamp(-(s.yawRate || 0) * v * .022, -.32, .32), 6, dt);
    // ground plane under the body
    const gx = s.x, gz = s.z, zf = this.legs[1].z * K, zh = this.legs[0].z * K, gf = ground(gx + sy * zf, gz + cy * zf), gh = ground(gx + sy * zh, gz + cy * zh), xl = .16 * K, gl = ground(gx + cy * xl, gz - sy * xl), gr = ground(gx - cy * xl, gz + sy * xl); const slope = Math.atan2(gf - gh, zf - zh), sr = Math.atan2(gl - gr, 2 * xl), g0 = (gf * zh - gh * zf) / (zh - zf); S.pit = this.fresh ? slope : damp(S.pit, slope, 10, dt); S.roll = damp(S.roll, clamp(sr, -.5, .5), 8, dt); S.by = this.fresh === undefined ? g0 : damp(S.by, g0, 18, dt); this.fresh = false;
    const base = air ? Math.max(S.by, g0) + s.air : S.by; this.root.position.set(gx, base, gz); this.root.rotation.set(0, s.yaw, 0); this.gy(base, H * 1.1);
    // ---- body dynamics
    const p = this.ph * 6.28318, amp = mov ? 1 : 0, gal = S.run, tr = wT * (1 - gal), wa = wW * amp, dead = s.dead ? S.lie : 0;
    let bob = gal * .055 * Math.cos(2 * (p - .385 * 6.283)) + tr * amp * .026 * Math.cos(2 * (p - .46 * 6.283)) + wa * .009 * Math.cos(2 * p), pitUp = gal * .085 * Math.cos(p - .2 * 6.283), flex = gal * .30 * Math.cos(p - .93 * 6.283) + .03 * gal; const br = Math.sin(this.t * (1.7 + gal * 6)) * .5 + .5;
    let drop = S.lie * (this.H * (sp.lieK || .60)) + Math.abs(S.roll) * .10 * this.H + gal * .035; if (S.air > .01 && s.airMode === 'jump') { const a = s.airT || 0; pitUp += S.air * lerp(.38, -.34, smooth(.05, .95, a)); flex += S.air * .22 * Math.sin(a * 3.1416 * 1.0); } if (S.air > .01 && s.airMode === 'stot') { flex += S.air * .22; pitUp += S.air * .10 * Math.sin((s.airT || 0) * 6.28); }
    const Bn = this.b, D = i => Bn[i].D, tk = this.trunk, sl = S.pit * .86 * (1 - S.air) - S.graze * .11 * (1 - S.lie), n = tk.length;
    const D0 = D(tk[0]).identity(); rz(D0, S.roll * .55 * (1 - S.air) + S.bank * -1 + dead * 1.35 + wa * .028 * Math.sin(p)); rx(D0, -(sl + pitUp) - flex * .42); ry(D0, wa * .035 * Math.sin(p + .8));
    v1.copy(Bn[tk[0]].rp).sub(this.piv).applyQuaternion(D0).add(this.piv); v1.y += bob * this.H / .62 - drop - dead * .06; Bn[tk[0]].P.copy(v1); const bone0 = Bn[tk[0]];
    for (let i = 1; i < n; i++) { const d = D(tk[i]).copy(D(tk[i - 1])); rx(d, flex * .92 / (n - 1)); ry(d, (-wa * .06 * Math.sin(p + .8) + clamp((s.yawRate || 0) * .05, -.16, .16)) / (n - 1)); }
    const place = i => { const r = Bn[i], q = Bn[r.p]; r.P.copy(r.rp).sub(q.rp).applyQuaternion(q.D).add(q.P); }; for (let i = 1; i < n; i++) place(tk[i]);
    // ---- neck & head: stabilised gaze
    const ch = D(tk[n - 1]), graze = S.graze * (1 - S.air), ly = S.ly = damp(S.ly, clamp(s.lookYaw || 0, -1.7, 1.7) * (1 - graze * .85), 6, dt), lp = S.lp = damp(S.lp, clamp(s.lookPitch || 0, -.7, .7), 6, dt); const nn = this.neck.length;
    const nod = wa * .045 * Math.sin(2 * p + .6) + gal * .10 * Math.sin(p - .4), chew = graze > .8 && !s.drink ? Math.sin(this.t * 9) * .02 : 0; if (graze > .75 && s.graze) { const e = this.muzzle.y - (this.gm || base) - .045 * K; S.gb = clamp(S.gb + e * dt * 5, -.5, .8); } else S.gb = damp(S.gb, 0, 2, dt);
    const stab = (sl + pitUp - flex * .5) * .75 * (1 - graze), nd = sp.run * gal * .9 + tr * .08 + graze * (sp.graze + S.gb) - S.alert * .10 + nod + stab + S.lie * .05 + dead * .7 + S.air * .1, wN = nn === 2 ? [.62, .38] : nn === 3 ? [.45, .32, .23] : [1];
    for (let i = 0; i < nn; i++) { const d = D(this.neck[i]).copy(i ? D(this.neck[i - 1]) : ch); if (!i) d.multiply(this.nfix); ry(d, ly * .62 * wN[i]); rx(d, nd * wN[i]); place(this.neck[i]); }
    const hD = D(this.head).copy(D(this.neck[nn - 1])).multiply(this.hfix); ry(hD, ly * .38); rx(hD, graze * (sp.gHead - S.gb * .4) - sp.run * gal * .75 - lp - S.alert * -.04 - nod * .7 + chew); rz(hD, ly * .10 + Math.sin(this.t * .7) * .02); place(this.head);
    if (this.jaw >= 0) { const d = D(this.jaw).copy(hD); const open = s.mouth || 0; rx(d, open * .5 + (graze > .8 || s.chew ? Math.max(0, Math.sin(this.t * 9)) * .10 : 0)); rz(d, s.chew ? Math.sin(this.t * 4.5) * .06 : 0); place(this.jaw); }
    for (let i = 0; i < 2; i++) { const e = this.ears[i]; if (e < 0) continue; if (this.R() < dt * .5) S.earT[i] = (this.R() - .35) * .9; S.ear[i] = damp(S.ear[i], gal > .5 ? 1.0 : S.alert > .5 ? -.25 : S.earT[i], 11, dt); const d = D(e).copy(hD), sd = i ? -1 : 1, fl = this.R() < .002 ? 1 : 0; ry(d, S.ear[i] * sd * .9); rz(d, -S.ear[i] * sd * .30 * gal + fl); place(e); }
    // tail
    const wag = s.wag ? Math.sin(this.t * 17) * .55 : Math.max(0, Math.sin(this.t * .9)) * Math.sin(this.t * 13) * .30; for (let i = 0; i < this.tail.length; i++) { const r = Bn[this.tail[i]], d = r.D.copy(Bn[r.p].D); const k = 1 / this.tail.length; if (sp === SPEC.gazelle || sp === SPEC.fallow) { rz(d, wag); rx(d, (s.airMode === 'stot' ? S.air * 1.2 : 0) + (i ? 0 : .15 * gal)); } else { rx(d, k * (gal * 1.1 - S.lie * .3 + .10 * Math.sin(this.t * 1.1 + i * .5)) * (i < 4 ? 1.3 : .5)); rz(d, k * .8 * Math.sin(this.t * 1.3 - i * .6) * (s.stalk ? 1.6 : .6) + S.bank * .8 * k); } place(this.tail[i]); }
    // ---- feet
    let swinging = 0; for (const l of this.legs) if (!l.planted) swinging++;
    const fvx = sy * v, fvz = cy * v, inv = qi.setFromAxisAngle(Y, -s.yaw); let steps = 0;
    for (let i = 0; i < 4; i++) {
      const l = this.legs[i], lz = l.z + (graze > .1 && !l.hind ? graze * (i === 1 ? .10 : -.02) : 0) + (l.hind ? 0 : gal * .02), lx = l.x * (1 - gal * .35) * (1 + graze * (l.hind ? 0 : .25)), nx = gx + (lx * cy + lz * sy) * K, nz = gz + (-lx * sy + lz * cy) * K; let pit = 0;
      if (air || S.lie > .04) {
        const a = s.airT || 0; let dz = 0, up = 0; if (air) { if (s.airMode === 'stot') { dz = l.hind ? -.10 : .04; up = -.02; } else if (l.hind) { dz = a < .5 ? lerp(-.27, -.29, a * 2) : lerp(-.29, .16, smooth(.5, 1, a)); up = Math.sin(a * 3.1416) * .30; pit = 1.0 * (1 - a); } else { dz = lerp(.05, .24, smooth(0, .8, a)); up = .36 * (1 - smooth(.50, .95, a)); pit = 1.3 * (1 - smooth(.4, .9, a)); } }
        else { const L = S.lie; dz = l.hind ? .30 * L : -.02 * L; up = Math.sin(L * 3.14) * .02; pit = l.hind ? 0 : 1.2 * L; if (!l.hind) up += .02 * L; }
        v1.set(l.x * (air ? .7 : 1.05), 0, l.z + dz * this.H / .62).applyAxisAngle(Y, s.yaw).multiplyScalar(K); const tx = gx + v1.x, tz = gz + v1.z, ty = air ? base + up * H / .62 : ground(tx, tz) + up * K; const k = air ? 1 - Math.exp(-22 * dt) : 1 - Math.exp(-6 * dt); l.w.x = air ? lerp(l.w.x, tx, Math.max(k, .5)) : lerp(l.w.x, tx, k); l.w.z = air ? lerp(l.w.z, tz, Math.max(k, .5)) : lerp(l.w.z, tz, k); l.w.y = lerp(l.w.y, ty, k); l.planted = 1; l.st = 0; l.from.copy(l.w); l.sw = false;
      } else if (mov) {
        const ph = (this.ph + this.off[i]) % 1; if (ph >= duty) {
          if (!l.sw) { l.sw = true; l.from.copy(l.w); l.planted = 0; } const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u), rem = T * (1 - duty) * (1 - u) + T * duty * .5; const tx = nx + fvx * rem, tz = nz + fvz * rem; l.w.x = lerp(l.from.x, tx, e); l.w.z = lerp(l.from.z, tz, e); const lift = lerp(lerp(.085, .15, wT), l.hind ? .22 : .27, wG) * H / .62, g = ground(l.w.x, l.w.z); l.w.y = lerp(Math.max(g, lerp(l.from.y, g, e)), g, u) + lift * Math.sin(Math.PI * Math.pow(u, .8)); pit = Math.sin(Math.PI * Math.pow(u, .7)) * lerp(.7, 1.35, wT) * (1 - u * .4); l.lf = Math.sin(Math.PI * u);
        } else { if (l.sw || !l.planted) { l.sw = false; l.planted = 1; l.w.y = ground(l.w.x, l.w.z); steps++; } const a = ph / duty; pit = smooth(.62, 1, a) * lerp(.45, .75, wT); l.lf = 0; }
      } else {
        l.sw = false; const d = Math.hypot(l.w.x - nx, l.w.z - nz); if (l.st > 0) { l.st = Math.min(1, l.st + dt / (.34 * slow)); const e = smooth(0, 1, l.st); l.w.x = lerp(l.from.x, nx, e); l.w.z = lerp(l.from.z, nz, e); l.w.y = ground(l.w.x, l.w.z) + Math.sin(l.st * 3.1416) * .06 * K; pit = Math.sin(l.st * 3.1416) * .6; l.lf = pit; if (l.st >= 1) { l.st = 0; l.planted = 1; steps++; } } else { l.lf = 0; const g = ground(l.w.x, l.w.z); l.w.y = damp(l.w.y, g, 20, dt); if (d > (.085 + (S.lie > .02 ? -.05 : 0)) * K && swinging < 1) { l.st = .001; l.from.copy(l.w); l.planted = 0; swinging++; } }
      }
      // keep feet within reach of the body
      const mx = l.len * .72 * K, ddx = l.w.x - nx, ddz = l.w.z - nz, dd = Math.hypot(ddx, ddz); if (dd > mx) { l.w.x = nx + ddx / dd * mx; l.w.z = nz + ddz / dd * mx; l.w.y = Math.max(l.w.y, ground(l.w.x, l.w.z)); }
      // to root space, solve
      v2.copy(l.w); v2.x -= gx; v2.z -= gz; v2.y -= base; v2.applyQuaternion(inv).multiplyScalar(1 / K); v2.y += l.h * (1 - pit * .12) + pit * .035; this.solve(l, v2, pit, air || S.lie > .3 ? 1 : l.lf || 0, slope * (l.planted ? 1 : .4));
    }
    this.steps = steps;
    // ---- write back
    for (const r of Bn) { if (r.det) continue; q1.copy(r.D).multiply(r.rq); const pq = r.p >= 0 ? q2.copy(Bn[r.p].D).multiply(r.pq) : q2.copy(r.pq); r.b.quaternion.copy(pq.invert().multiply(q1)); }
    v1.copy(bone0.P).applyMatrix4(bone0.pim); bone0.b.position.copy(v1);
    const h = Bn[this.head]; this.muzzle.set(...sp.muz).applyQuaternion(h.D).multiplyScalar(sp.scale).add(h.P).multiplyScalar(K).applyAxisAngle(Y, s.yaw).add(this.root.position); this.gm = ground(this.muzzle.x, this.muzzle.z); this.eye.copy(h.P).multiplyScalar(K).applyAxisAngle(Y, s.yaw).add(this.root.position); this.stance = duty;
  }
  solve(l, t, pit, sw, slope) {
    const Bn = this.b, a = Bn[l.ids[0]], par = Bn[a.p]; a.P.copy(a.rp).sub(par.rp).applyQuaternion(par.D).add(par.P);
    const yawQ = v3.set(0, 0, 1).applyQuaternion(par.D), dx = t.x - a.P.x, dy = t.y - a.P.y, dz = t.z - a.P.z, roll = Math.atan2(dx, -dy), pl = Math.hypot(dx, dy) * Math.sign(-dy || 1), R = Math.hypot(pl, dz), dir = Math.atan2(dz, pl); // plane tilted sideways by roll
    const n = l.seg.length, s = l.hind ? [-1, 1] : [1, -1], k0 = l.hind ? [1, 1] : [lerp(1, .85, sw), lerp(.12, 1.7, sw)], sg = n === 3 ? s : [s[1]], ks = n === 3 ? k0 : [1];
    const j0 = []; for (let i = 1; i < n; i++) j0.push(l.ang[i] - l.ang[i - 1]); let f0 = -9; for (let i = 0; i < n - 1; i++) f0 = Math.max(f0, -(sg[i] * j0[i] - .02) / ks[i]); f0 = Math.min(f0, 0);
    const reach = f => { let A = 0, y = l.seg[0], z = 0; for (let i = 0; i < n - 1; i++) { A += j0[i] + sg[i] * ks[i] * f; y += Math.cos(A) * l.seg[i + 1]; z += Math.sin(A) * l.seg[i + 1]; } this._y = y; this._z = z; return Math.hypot(y, z); };
    let lo = f0, hi = n === 2 ? 2.7 : 1.55 / Math.max(...ks); if (reach(lo) < R) hi = lo; else for (let i = 0; i < 13; i++) { const m = (lo + hi) / 2; if (reach(m) > R) lo = m; else hi = m; } const f = (lo + hi) / 2; reach(f); const off = dir - Math.atan2(this._z, this._y); let A = off; const base = q1.setFromAxisAngle(Zz, roll);
    for (let i = 0; i < n; i++) { if (i) A += j0[i - 1] + sg[i - 1] * ks[i - 1] * f; const r = Bn[l.ids[i]]; r.D.copy(base); rx(r.D, -(A - l.ang[i])); if (i) { const p = Bn[l.ids[i - 1]]; r.P.copy(r.rp).sub(p.rp).applyQuaternion(p.D).add(p.P); } }
    const e = l.ids[n]; if (e >= 0) { const r = Bn[e], p = Bn[l.ids[n - 1]]; r.P.copy(r.rp).sub(p.rp).applyQuaternion(p.D).add(p.P); r.D.identity(); rx(r.D, pit - slope * .9); if (l.foot >= 0) { const F = Bn[l.foot]; F.D.copy(r.D); v3.copy(l.footOff).applyQuaternion(F.D).add(r.P); F.b.position.copy(v3.applyMatrix4(F.pim)); F.b.quaternion.copy(q2.copy(F.pq).invert().multiply(q1.copy(F.D).multiply(F.rq))); } }
    else if (l.foot >= 0) { /* no toe joint */ }
  }
}
// ------------------------------------------------------------------------------------------------ authored clips
export class Clip extends Base {
  constructor(name) {
    super(name); this.inner.scale.setScalar(this.sp.scale); this.mx = new THREE.AnimationMixer(this.m); this.a = {}; for (const c of lib[name].animations) { const a = this.mx.clipAction(c); a.play(); a.weight = 0; a.time = Math.random() * c.duration; this.a[c.name] = a; } this.pit = 0; this.roll = 0; this.muzzle = new V3(); this.eye = new V3(); this.steps = 0; this.k = 0;
    const b = new THREE.Box3().setFromObject(lib[name].scene, true); this.H = (b.max.y - b.min.y) * this.sp.scale * .62; this.len = (b.max.z - b.min.z) * this.sp.scale;
  }
  settle() { } fawn() { }
  update(dt, s) {
    const c = this.sp.c, w = {}, K = this.root.scale.x, v = (s.speed || 0) / Math.sqrt(K), add = (n, k) => { if (n && this.a[n]) w[n] = (w[n] || 0) + k; };
    const mv = smooth(.05, .3, v), r = smooth((c.trot[1] + c.run[1]) * .42, (c.trot[1] + c.run[1]) * .56, v), t = smooth((c.walk[1] + c.trot[1]) * .45, (c.walk[1] + c.trot[1]) * .58, v) * (1 - r); add(c.run[0], mv * r); add(c.trot[0], mv * t); add(c.walk[0], mv * (1 - r - t)); const st = 1 - mv, L = clamp(s.lie || 0), G = clamp(s.graze || 0) * (1 - L), HW = (s.howl ? 1 : 0) * (1 - L), A = (s.alert || 0) * (1 - L) * (1 - G) * (1 - HW); add(c.lie, st * L); add(c.eat, st * G); add(c.howl || c.alert, st * HW); add(c.alert, st * A); add(c.idle, st * (1 - L) * (1 - G) * (1 - HW) * (1 - A));
    for (const n in this.a) { const a = this.a[n]; a.weight = damp(a.weight, w[n] || 0, 7, dt); a.enabled = a.weight > .002; } this.a[c.walk[0]].timeScale = clamp(v / c.walk[1], .4, 2); this.a[c.trot[0]].timeScale = clamp(v / c.trot[1], .5, 1.7); this.a[c.run[0]].timeScale = clamp(v / c.run[1], .55, 1.5); this.mx.update(dt);
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), l = this.len * .27 * K, f = ground(s.x + sy * l, s.z + cy * l), h = ground(s.x - sy * l, s.z - cy * l), x = .15 * K; this.pit = damp(this.pit, Math.atan2(f - h, 2 * l), 9, dt); this.roll = damp(this.roll, Math.atan2(ground(s.x + cy * x, s.z - sy * x) - ground(s.x - cy * x, s.z + sy * x), 2 * x) * .6 + (s.dead ? 1.4 : 0), 9, dt);
    this.root.position.set(s.x, (f + h) / 2 + (s.air || 0) - .01, s.z); this.root.rotation.set(0, s.yaw, 0); this.inner.rotation.set(-this.pit, 0, this.roll, 'XZY'); this.gy(this.root.position.y, this.H); this.k += dt * v; this.steps = 0; const st2 = this.H * 1.1 + v * .12; if (this.k > st2) { this.k = 0; this.steps = 1; }
    this.eye.set(s.x + sy * this.len * .4 * K, this.root.position.y + this.H * K * 1.3, s.z + cy * this.len * .4 * K); this.muzzle.copy(this.eye);
  }
}
class Flyer extends Base { constructor(n) { super(n); this.inner.scale.setScalar(this.sp.scale); this.clip = lib[n].animations[0]; } }
