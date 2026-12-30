// Animals: shell fur, cat rig (blending, leg IK, look, blink), prey behaviour.
import * as T from 'three';
import { clone } from '../lib/addons/SkeletonUtils.js';
import { U, patch, clamp, lerp, smooth, rng } from './world.js';
import { Rig, bake, rotW, aimW, damp } from './rig.js';
export { damp };

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
const _a = V(), _b = V(), _c = V(), _c2 = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), _q3 = Q();
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// ---------- species ----------
// size: metres per model unit. Every shape stands 1.235 units at the shoulder, so the cats have the shoulder height of the real animal:
// snow 60, tiger 100, lynx 65, puma 68, caracal 45, sand 27, leopard 55, cheetah 78, jaguar 70, ocelot 45, clouded 45 cm
export const SPECIES = {
  snow: { size: 0.486, fur: 1.38, ruff: .15, tuft: 0, iris: [.62, .70, .50], shut: 0.08, walk: 1.15, trot: 2.6, run: 11.6, accel: 6.2, stamina: 1.0, stealth: 1.35, leap: 1.45, power: .8, prey: ['ibex', 'woolly'], coat: 'snow', tint: [.665, .655, .64] },
  tiger: { size: 0.810, fur: 1.0, ruff: .45, tuft: 0, iris: [1.0, .72, .26], shut: 0.1, walk: 1.45, trot: 3.2, run: 12.3, accel: 5.3, stamina: .85, stealth: .95, leap: 1.15, power: 1.5, prey: ['elk', 'sika'], coat: 'tiger', tint: [1.0, 1.08, 1.2] },
  lynx: { size: 0.526, fur: 1.22, ruff: .55, tuft: 1, iris: [1.0, .74, .30], shut: 0.07, walk: 1.05, trot: 2.5, run: 11.4, accel: 7.4, stamina: .95, stealth: 1.3, leap: 1.25, power: .6, prey: ['hare', 'roe'], coat: 'lynx' },
  puma: { size: 0.551, fur: 0.6, ruff: 0, tuft: 0, iris: [.92, .78, .40], walk: 1.25, trot: 2.8, run: 13.4, accel: 6.8, stamina: 1.1, stealth: 1.1, leap: 1.4, power: 1.0, prey: ['doe', 'bighorn'], coat: 'puma', deep: 1.2, tint: [.98, .92, .84] },
  caracal: { size: 0.364, fur: 0.5, ruff: 0, tuft: .9, iris: [.80, .84, .46], walk: 1.0, trot: 2.4, run: 12.0, accel: 8.1, stamina: .9, stealth: 1.25, leap: 1.6, power: .58, prey: ['gazelle', 'sandhare'], coat: 'caracal', deep: 1.36, tint: [.93, .88, .82] },
  sand: { size: 0.219, fur: 0.9, ruff: .35, tuft: 0, iris: [.86, .92, .42], walk: 0.7, trot: 1.7, run: 9.9, accel: 8.1, stamina: 1.05, stealth: 1.5, leap: 1.2, power: .4, prey: ['jird', 'sandhare'], coat: 'sand', deep: 1.25, tint: [.86, .83, .78] },
  leopard: { size: 0.445, fur: 0.65, ruff: 0, tuft: 0, iris: [.84, .84, .42], shut: 0.07, walk: 1.15, trot: 2.6, run: 12.0, accel: 6.8, stamina: 1.0, stealth: 1.3, leap: 1.5, power: .85, prey: ['nubian', 'hyrax'], coat: 'leopard' },
  cheetah: { size: 0.632, fur: 0.55, ruff: 0, tuft: 0, iris: [1.0, .66, .22], walk: 1.3, trot: 3.1, run: 15.5, accel: 8.7, stamina: .72, stealth: 1.0, leap: 1.15, power: .72, prey: ['dama', 'sandhare'], coat: 'cheetah', deep: 1.15, tint: [.98, .94, .88] },
  jaguar: { size: 0.567, fur: 0.6, ruff: 0, tuft: 0, iris: [.96, .72, .28], walk: 1.2, trot: 2.7, run: 11.6, accel: 6.2, stamina: .95, stealth: 1.2, leap: 1.25, power: 1.35, prey: ['capybara', 'peccary'], coat: 'jaguar', deep: 1.12 },
  ocelot: { size: 0.364, fur: 0.55, ruff: 0, tuft: 0, iris: [.80, .54, .28], walk: 0.9, trot: 2.1, run: 10.7, accel: 8.1, stamina: .95, stealth: 1.35, leap: 1.35, power: .5, prey: ['agouti', 'spinyrat'], coat: 'ocelot', deep: 1.36, tint: [.98, .92, .70] },
  clouded: { size: 0.364, fur: 0.8, ruff: 0, tuft: 0, iris: [.84, .74, .40], walk: 1.0, trot: 2.3, run: 11.1, accel: 6.8, stamina: .95, stealth: 1.35, leap: 1.6, power: .7, prey: ['muntjac', 'mousedeer'], coat: 'clouded', deep: 1.35, tint: [1.0, .93, .80] },
};

export const LAYERS = 38;
const layers = (m, k) => { const g = m.geometry, a = g.attributes.aShell, n = a.count; k = Math.min(k, n); for (let i = 0; i < k; i++) a.array[i] = (i + 1) * n / k - 1; a.needsUpdate = true; g.instanceCount = m.userData.k = k; };
// ---------- fur ----------
// sunlight thrown back by the snow keeps the shaded side readable
const BOUNCE = `{vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);reflectedLight.indirectDiffuse+=diffuseColor.rgb*(uSunCol*.30+uHor*.10)*mix(vec3(1.),uSandC*1.25,min(uSand,1.))*(.75-.45*wn.y)*mix(.35,1.,gLM.r);}`;
export function strandTexture() {
  const S = 512, C = 104, r = rng(3), d = new Uint8Array(S * S * 4), pts = []; for (let i = 0; i < C * C; i++)pts.push([r(), r(), .35 + .65 * r(), r()]);
  for (let y = 0; y < S; y++)for (let x = 0; x < S; x++) { const u = x / S * C, v = y / S * C, i = u | 0, j = v | 0; let best = 0, tone = 0; for (let a = -1; a < 2; a++)for (let b = -1; b < 2; b++) { const I = (i + a + C) % C, J = (j + b + C) % C, p = pts[J * C + I], dx = i + a + p[0] - u, dy = j + b + p[1] - v, h = p[2] * (1 - (dx * dx + dy * dy) * 2.2); if (h > best) { best = h; tone = p[3]; } } const k = (y * S + x) * 4; d[k] = best * 255; d[k + 1] = tone * 255; d[k + 3] = 255; }
  const t = new T.DataTexture(d, S, S); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const FUR_V = `attribute vec4 _fur;attribute vec3 _groom;varying float vFur;varying vec2 vTone;uniform vec4 uF;uniform vec4 uF2;uniform float uSway;
#ifdef SHELL
attribute float aShell;varying float vH;
#endif
`;
// uF: length scale, bind units per metre, body fat, tail fat   uF2: ruff, tuft, -, fade
const FUR_B = `float un=UNITS;transformed+=normal*un*(uF.z*.012*(1.-_fur.w)*smoothstep(.012,.03,_fur.x)+uF.w*.012*_fur.w);float fl=_fur.x*uF.x+uF2.x*_fur.CHEEK*.055+uF2.y*pow(_fur.TUFT,2.5)*.075;fl*=step(.0012,_fur.x);vFur=fl;vTone=vec2(_fur.CHEEK*uF2.x,_fur.TUFT*uF2.y);
#ifdef SHELL
vH=(aShell+1.)/SHELLS;float hh=vH*uF2.w;vec3 gd=_groom*(1.-.75*vTone.y)+normal*0.;vec3 dir=normalize(normal)*hh*(.62+.6*vTone.y)+gd*hh*hh*.85;dir+=_groom.yzx*sin(uTime*2.3+position.z*.05/un*100.)*.05*hh*hh*(1.+uSway);transformed+=dir*fl*un;
#endif
`;
export function furMaterials(map, strand, o) {
  const uF = { value: new T.Vector4(o.len, 1, o.fat || 0, o.tailFat || 0) }, uF2 = { value: new T.Vector4(o.ruff || 0, o.tuft || 0, 0, 1) }, uSway = { value: 0 }, uWet = { value: 0 }, uIris = { value: new T.Vector3(...(o.iris || [1, 1, 1])) };
  const uni = { uF, uF2, uSway, uIris, tStr: { value: strand }, uRep: { value: o.rep }, uDeep: { value: o.deep || 1 } }, sub = s => s.replaceAll('UNITS', o.cat ? '1.' : 'max(_fur.y,.0001)').replaceAll('_fur.CHEEK', o.cat ? '_fur.y' : '0.').replaceAll('_fur.TUFT', o.cat ? '_fur.z' : '0.');
  const fp = 'varying float vFur;varying vec2 vTone;uniform vec4 uF2;uniform sampler2D tStr;uniform float uRep,uDeep;uniform vec3 uIris;\n#ifdef SHELL\nvarying float vH;\n#endif\n';
  const EYE = 'vMapUv.y>.92&&vMapUv.x>.47&&vMapUv.x<.6';  // the eyeballs' place in the picture of a coat
  // deep: photographs of coats taken in bright light come out pale; this gives the colour back and leaves white fur white
  const tint = (o.cat ? `if(!(${EYE}))diffuseColor.rgb=pow(diffuseColor.rgb,vec3(uDeep));` : '') + (o.mott ? 'float mo=smoothstep(.44,.70,texture2D(tNoise,vMapUv*2.3).r*.7+texture2D(tNoise,vMapUv*9.).g*.3);diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.50,.41),mo*.75);' : '') + 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.025,.022),clamp(vTone.y,0.,1.)*.9);';
  const skin = patch(new T.MeshStandardMaterial({ map, normalMap: o.normal || null, roughness: .78, side: T.DoubleSide, shadowSide: T.FrontSide }), { key: 'skin' + (o.mott ? 'm' : '') + (o.cat ? 1 : 0) + (o.normal ? 'n' : ''), uniforms: uni, vPars: FUR_V, vBegin: sub(FUR_B), fPars: fp, fColor: tint + `float fz=smoothstep(.001,.006,vFur);diffuseColor.rgb*=mix(${o.cat ? `(${EYE})?1.:.84` : '1.'},.55,fz*uF2.w*(1.-smoothstep(26.,37.,distance(cameraPosition,vWP))));${o.cat ? `if(${EYE})diffuseColor.rgb=mix(diffuseColor.rgb*uIris,diffuseColor.r*uIris*1.7,smoothstep(.05,.25,diffuseColor.r-diffuseColor.b));` : ''}`, fRough: `roughnessFactor=mix(${o.cat ? '.32' : '.6'},.9,smoothstep(.0,.003,vFur));${o.cat ? `if(${EYE})roughnessFactor=.07;` : ''}`, fLit: BOUNCE });
  const shell = patch(new T.MeshStandardMaterial({ map, roughness: 1, alphaToCoverage: true }), {
    key: 'shell' + (o.mott ? 'm' : '') + (o.cat ? 1 : 0) + o.shells, uniforms: uni, vPars: FUR_V, vBegin: sub(FUR_B), fPars: fp,
    fColor: tint + `if(vFur<.0015)discard;vec2 su=vMapUv*uRep;vec4 st=texture2D(tStr,su);float clump=texture2D(tNoise,vMapUv*uRep*.55).g;float hh=vH*(1.22-.45*clump);float lod=qlod(tStr,su);
 float w=max(fwidth(st.r),.03);float a=smoothstep(hh-w,hh+w,st.r*1.06);a=mix(a,smoothstep(.88,.2,hh)*.85,smoothstep(1.6,3.6,lod));a*=1.-smoothstep(28.,38.,distance(cameraPosition,vWP));if(a<.12)discard;diffuseColor.a=a;
 diffuseColor.rgb*=mix(.34,1.12,pow(vH,.75))*(.86+.28*st.g);`,
    fNormal: 'vec3 fnv=normalize((viewMatrix*vec4(normalize(cameraPosition-vWP),0.)).xyz);normal=normalize(normal+fnv*.12);',
    fLit: BOUNCE + `{vec3 Vv=normalize(cameraPosition-vWP);float nv=clamp(dot(normal,fnv),0.,1.);float rim=pow(1.-nv,2.6);float bk=pow(max(dot(-Vv,uSun),0.),1.6);reflectedLight.directDiffuse+=(diffuseColor.rgb*.75+.10)*uSunCol*gLM.r*rim*(bk*1.9+.07)*vH;reflectedLight.indirectDiffuse+=diffuseColor.rgb*uHor*rim*.24*vH;reflectedLight.directSpecular*=.25;}`,
  });
  if (o.tint) { skin.color.setRGB(...o.tint); shell.color.setRGB(...o.tint); }
  skin.defines = { ...skin.defines, SHELLS: o.shells.toFixed(1) }; shell.defines = { ...shell.defines, SHELL: 1, SHELLS: o.shells.toFixed(1) };
  return { skin, shell, uF, uF2, uSway };
}
export function addShells(mesh, mat, n) {
  const g = new T.InstancedBufferGeometry(), b = mesh.geometry; g.index = b.index; for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setAttribute('aShell', new T.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); g.instanceCount = n;
  const m = new T.SkinnedMesh(g, mat); m.bind(mesh.skeleton, mesh.bindMatrix); m.bindMode = mesh.bindMode; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 2; mesh.parent.add(m); m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); return m;
}
// ---------- the cat ----------
const leg4 = (p, front, L) => ({ top: p + (front ? L + 'Clavicle' : L + 'Thigh'), front, b: (front ? ['UpperArm', 'Forearm', 'Hand', 'Finger0'] : ['Thigh', 'Calf', 'HorseLink', 'Toe0']).map(n => p + L + n) });
// legs in order: left front, right front, left hind, right hind. c: touchdown in the clip, s: share of the clip on the ground
const CAT_GAITS = {
  walk: { stride: 1.62, nat: 1.9, calm: 1, duty: .63, off: [.22, .72, 0, .5], c: [.583, .083, .458, .958], s: [.667, .667, .56, .56] },
  trot: { stride: 2.45, nat: 4.6, calm: 1, duty: .46, off: [.52, .02, 0, .5], c: [.583, .083, .458, .958], s: [.667, .667, .56, .56] },
  run: { stride: 6.3, nat: 15, duty: .18, off: [.66, .55, 0, .13], c: [.77, .675, .104, .25], s: [.26, .26, .28, .31] },
};
let CAT_BK = null;
// <species>_body.json: the body of one species on the shared topology: box, joints, whisker roots, positions, normals, fur direction
const NJ = 49, NW = 22;
function readShape(buf, g) {
  const f = new Float32Array(buf, 0, 6 + NJ * 3 + NW * 3), n = g.attributes.position.count, o = f.byteLength, q = new Uint16Array(buf, o, n * 3), a = new Int8Array(buf, o + n * 6, n * 3), b = new Int8Array(buf, o + n * 9, n * 3), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = f[i % 3] + q[i] / 65535 * f[3 + i % 3];
  
  const out = g.clone(); out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(a, 3, true)); out.setAttribute('_groom', new T.BufferAttribute(b, 3, true)); return { geo: out, joints: f.slice(6, 6 + NJ * 3), wh: f.slice(6 + NJ * 3) };
}
export class Cat {
  constructor(gltf, coats, strand, q, shapes) { this.shapes = shapes; this.gltf = gltf; this.coats = coats; this.strand = strand; this.q = q; this.group = new T.Group(); this.pitch = new T.Group(); this.group.add(this.pitch); this.pos = V(); this.vel = V(); this.yaw = 0; this.kind = null; }
  set(kind) {
    this.kind = kind; const S = this.S = SPECIES[kind]; if (this.root) { this.pitch.remove(this.root); this.root.traverse(o => o.skeleton?.dispose()); this.mats.skin.dispose(); this.mats.shell.dispose(); this.wh.geometry.dispose(); this.shell.geometry.dispose(); }
    const root = this.root = new T.Group(), m = clone(this.gltf.scene); root.add(m); root.rotation.y = Math.PI / 2; root.scale.setScalar(S.size); this.pitch.add(root);
    const B = this.B = {}; let mesh; m.traverse(o => { if (o.isSkinnedMesh) mesh = o; if (o.isBone) B[o.name.replace('Bip01', '')] = o; });
    this.head = B.Head; const sh = this.shape(kind, mesh, m); m.position.x = -sh.mid;
    this.mats = furMaterials(this.coats[S.coat], this.strand, { cat: 1, len: S.fur, ruff: S.ruff, tuft: S.tuft, iris: S.iris, tint: S.tint, deep: S.deep, rep: 7.5, shells: LAYERS });
    mesh.material = this.mats.skin; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; this.mesh = mesh; this.shell = addShells(mesh, this.mats.shell, LAYERS); this.shells(1);
    this.neck = B.Neck; this.head = B.Head; this.jaw = B.Bone01; this.tail = ['Tail', 'Tail1', 'Tail2', 'Tail3'].map(k => B[k]); this.tailTo = this.tail.slice(1); this.lids = [B.Bone02, B['Bone02mirrored']].filter(Boolean); this.spine = [B.Spine1, B.Spine2];
    const get = n => this.gltf.animations.find(c => c.name === n), pre = B.LThigh.name.replace('LThigh', '');
    CAT_BK ||= bake(this.gltf.scene, { idle: { clip: get('Howl'), still: 1 }, walk: { clip: get('Walk'), n: 48, stride: 1 }, trot: { clip: get('Walk'), n: 48, stride: 1 }, run: { clip: get('Run'), n: 48, stride: 1 }, attack: { clip: get('Attack'), n: 119 }, eat: { clip: get('Eat'), n: 199 }, roar: { clip: get('Howl'), n: 79 } }, [leg4(pre, 1, 'L'), leg4(pre, 1, 'R'), leg4(pre, 0, 'L'), leg4(pre, 0, 'R')]);
    this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0); this.pitch.position.set(0, 0, 0); this.pitch.rotation.set(0, 0, 0); m.position.y = 0;
    this.rig = new Rig(CAT_BK, m, this.pitch, CAT_GAITS, S.size, 'idle', sh); this.legs = this.rig.legs; this.w = this.rig.w;
    this.crouch = 0; this.jawOpen = 0; this.lookYaw = 0; this.lookPitch = 0; this.tgtLook = null; this.blink = 0; this.nextBlink = 2; this.t = 0; this.over = null; this.lean = 0; this.sp = 0; this.sink = 0; this.nP = 0; this.nR = 0; this.dip = 0; this.dipV = 0; this.osp = 0; this.acc = 0; this.oyaw = this.yaw; this.yr = 0; this.rear = 0; this.wasAir = false; this.airT = 0; this.tph = 0;
    this.rig.compose(); this.group.updateMatrixWorld(true); this.soles(mesh); this.rig.measure(['walk', 'trot']);
    this.group.updateMatrixWorld(true); this.whiskers(sh);
    const w = this.tail.map(b => b.getWorldPosition(V())), l = [0, 1, 2].map(i => w[i].distanceTo(w[i + 1])); this.tailL = [...l, sh.tipL * l[2] / this.tailTo[2].position.length()]; this.group.position.copy(this.pos);
  }
  // puts the species' own body on the skeleton: joints at the places they have in this animal, every bone keeping the direction it has in the clips
  shape(kind, mesh, m) {
    const c = this.made ||= {}, sk = mesh.skeleton, B = sk.bones, S = c[kind] ||= readShape(this.shapes[kind], mesh.geometry), J = S.joints, M = new T.Matrix4(), R0 = this.rest ||= (m.updateMatrixWorld(true), M.copy(m.matrixWorld).invert(), this.top = M.clone().multiply(B[0].parent.matrixWorld), B.map(b => M.clone().multiply(b.matrixWorld)));
    S.inv ||= R0.map((w, j) => w.clone().setPosition(J[j * 3], J[j * 3 + 1], J[j * 3 + 2])); if (!S.off) { S.off = {}; B.forEach((b, j) => { const p = B.indexOf(b.parent); S.off[b.name] = _a.fromArray(J, j * 3).applyMatrix4(M.copy(p < 0 ? this.top : S.inv[p]).invert()).toArray(); });
      S.inv = S.inv.map(w => w.invert()); const x = n => J[B.findIndex(b => b.name.endsWith(n)) * 3]; const f = x('LFinger0'), h = x('LToe0'); S.mid = (f + h) / 2; S.half = (h - f) / 2;
      // the way the end of the tail points, measured on the skin: the last bone has no true end of its own
      const e = B.findIndex(b => b.name.endsWith('Tail3')), P = S.geo.attributes.position, I = S.geo.attributes.skinIndex, W = S.geo.attributes.skinWeight, far = []; for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === e) w += W.getComponent(i, k); if (w > .5) { _a.fromBufferAttribute(P, i).applyMatrix4(S.inv[e]); far.push([_a.lengthSq(), _a.clone()]); } }
      S.tip = V(); far.sort((a, b) => b[0] - a[0]).slice(0, 20).forEach(v => S.tip.add(v[1])); S.tipL = S.tip.length() / 20; S.tip.normalize(); }
    mesh.geometry = S.geo; sk.boneInverses = S.inv.map(i => i.clone()); mesh.bind(sk, new T.Matrix4()); this.half = S.half; this.tip = S.tip; return S;
  }
  // height of every paw joint above its own sole, measured on the skin itself
  soles(mesh) {
    mesh.skeleton.update(); const g = mesh.geometry, I = g.attributes.skinIndex, W = g.attributes.skinWeight, B = mesh.skeleton.bones;
    for (const l of this.legs) { const set = new Set(); l.b[3].traverse(b => set.add(B.indexOf(b))); set.add(B.indexOf(l.b[2])); let lo = 1e9; for (let i = 0; i < I.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (set.has(I.getComponent(i, c))) w += W.getComponent(i, c); if (w < .6) continue; mesh.getVertexPosition(i, _a).applyMatrix4(mesh.matrixWorld); if (_a.y < lo) lo = _a.y; } if (lo < 1e8) l.h0 = l.b[3].getWorldPosition(_b).y - lo - .008 * this.S.size; }
  }
  whiskers(sh) {
    const p = [], ix = [], r = rng(8), W = sh.wh; let n = 0, wide = 0; for (let i = 0; i < 22; i++) wide += Math.abs(W[i * 3 + 2]) / 22;
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++, n++) { const x = W[n * 3], y = W[n * 3 + 1], z = W[n * 3 + 2], L = (.13 + r() * .10) * clamp(wide / .055, .7, 1.3), up = (r() - .35) * .35, bk = .35 + r() * .5, k = p.length / 3; for (let j = 0; j <= 5; j++) { const t = j / 5, w = .0011 * (1 - t * .9), X = x + bk * L * t * t, Y = y + up * L * t - .25 * L * t * t, Z = z + s * L * t * .92; p.push(X, Y - w, Z, X, Y + w, Z); } for (let j = 0; j < 5; j++)ix.push(k + j * 2, k + j * 2 + 1, k + j * 2 + 2, k + j * 2 + 1, k + j * 2 + 3, k + j * 2 + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
    this.wh = new T.Mesh(g, this.wm ||= patch(new T.MeshStandardMaterial({ color: 0xe8e6e0, side: T.DoubleSide, roughness: .5 }), { key: 'wh', fNormal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);' })); this.wh.frustumCulled = false;
    // whiskers are authored in rest-pose space: attach to the head keeping that placement
    const m = this.root.children[0]; m.add(this.wh); this.wh.updateMatrixWorld(true); this.head.updateMatrixWorld(true); this.head.attach(this.wh);
  }
  // fewer fur layers, spread over the same length
  shells(f) { layers(this.shell, Math.max(6, Math.round(this.q.shells * f))); }
  // place the cat somewhere else: forget where its feet were
  settle() { this.rig.reset(); this.osp = this.sp; this.oyaw = this.yaw; this.yr = this.acc = this.dip = this.dipV = 0; }
  // sp: ground speed. o: air (off the ground), leap (0..1 through a jump), vy, neck, head, loose
  update(dt, ter, o = {}) {
    if (dt <= 0) return; const S = this.S, R = this.rig, W = this.w, z = S.size, swim = !!o.swim, air = !!o.air, fl = (x, z1) => swim ? this.pos.y : ter.height(x, z1), a = this.over, v = this.sp, vu = v / z; this.t += dt;
    this.acc = damp(this.acc, clamp((v - this.osp) / dt, -20, 20), 7, dt); this.osp = v; this.yr = damp(this.yr, clamp(angDiff(this.yaw, this.oyaw) / dt, -6, 6), 9, dt); this.oyaw = this.yaw;
    // which movement
    const t = { idle: 0, walk: 0, trot: 0, run: 0, attack: 0, eat: 0, roar: 0 };
    if (a) t[a.k] = 1; else if (v < .12) t.idle = 1; else if (this.crouch > .45) { t.walk = smooth(0, S.walk * .5, v); t.idle = 1 - t.walk; }
    else { const w1 = S.walk * 1.3, t0 = lerp(w1, S.trot, .45), r1 = S.trot * 1.2, r2 = S.trot * 1.7; if (v < w1) { t.walk = smooth(0, S.walk * .5, v); t.idle = 1 - t.walk; } else if (v < r1) { t.trot = smooth(w1, t0, v); t.walk = 1 - t.trot; } else { t.run = smooth(r1, r2, v); t.trot = 1 - t.run; } }
    const k = a ? (a.f || 9) : air ? 12 : 9; for (const n in W) W[n] = damp(W[n], t[n], k, dt);
    if (a) { a.t += dt * a.s; let q = a.from + a.t; if (a.k === 'eat' && a.loop) q = 2.4 - .8 * Math.cos(a.t * 2.1) + 1.0 * smooth(.72, .98, Math.sin(a.t * .8 - .6)); else if (a.to !== undefined && q > a.to) { q = a.to; a.done = true; } if (o.leap !== undefined && a.k === 'attack') q = .26 * smooth(.45, 1, o.leap); R.tm[a.k] = q; }
    R.gait(dt, a || air ? 0 : v, 1 + this.crouch * .22); R.compose();
    // the trunk follows the ground, and rides the gait
    const g = this.group, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), L = this.half * z, x0 = this.pos.x, z0 = this.pos.z, hf = fl(x0 + sy * L, z0 + cy * L), hb = fl(x0 - sy * L, z0 - cy * L), hr = fl(x0 + cy * .16, z0 - sy * .16), hl = fl(x0 - cy * .16, z0 + sy * .16);
    g.position.copy(this.pos); g.rotation.set(0, this.yaw, 0); const c2 = (p, n) => Math.cos(6.28319 * n * (R.M - p)), on = R.moving ? 1 : 0;
    const bob = on * -(W.walk * .008 * c2(.1, 2) + W.trot * .020 * c2(.21, 2) + W.run * .036 * c2(.17, 2)) * z, rock = on * -(W.run * .062 * c2(.17, 1) + W.walk * .008 * c2(.3, 2)), roll = on * W.walk * .022 * c2(.3, 1);
    const tp = air ? clamp(-(o.vy || 0) * .045, -.22, .30) : clamp(-Math.atan2(hf - hb + R.tip * .7, 2 * L), -.8, .8) - clamp(this.acc * .007, -.09, .07), tr = air ? 0 : clamp(Math.atan2(hr - hl, .32) * .45, -.3, .3); this.nP = damp(this.nP, tp, air ? 9 : 12, dt); this.nR = damp(this.nR, tr, 8, dt); this.pitch.rotation.set(this.nP + rock - this.rear, 0, this.nR - this.lean + roll);
    // a soft spring takes the weight on landing
    if (this.wasAir && !air) this.dipV -= clamp(-(o.vy || 0) * .32 + .5, .4, 1.6) * z; this.wasAir = air; const h = Math.min(dt, .03); this.dipV += (-190 * this.dip - 21 * this.dipV) * h; this.dip = clamp(this.dip + this.dipV * h, -.2 * z, .05 * z);
    this.sink = damp(this.sink, air ? 0 : clamp((hf + hb) / 2 - this.pos.y, -.12, .06) * .8, 10, dt); const br = Math.sin(this.t * (1.7 + v * .25)) * .0035 * z;
    this.pitch.position.set(!on && !a ? Math.sin(this.t * .43) * .010 * z : 0, -this.crouch * .185 * z + this.sink + R.rise * .8 + br + bob + this.dip - R.reach - W.run * .05 * z + this.rear * .30 * z, this.rear * -.12 * z); g.updateMatrixWorld(true);
    const lat = _d.set(cy, 0, -sy).clone(), up = V(0, 1, 0);
    // look, spine, jaw
    let ty = 0, tpz = 0; if (this.tgtLook && !(a && a.k !== 'roar')) { this.head.getWorldPosition(_a); _b.copy(this.tgtLook).sub(_a); const d = angDiff(Math.atan2(_b.x, _b.z), this.yaw); if (Math.abs(d) < 2.2) { ty = clamp(d, -.8, .8); tpz = clamp(-Math.atan2(_b.y, Math.hypot(_b.x, _b.z)), -.5, .5); } } else if (!a && v < .1) ty = Math.sin(this.t * .35) * Math.sin(this.t * .13 + 1) * .5; else if (!a) ty = clamp(this.yr * .22, -.4, .4);
    this.lookYaw = damp(this.lookYaw, ty, 4, dt); this.lookPitch = damp(this.lookPitch, tpz - this.crouch * .10, 4, dt); const bend = clamp(this.yr * .07, -.16, .16);
    for (const b of this.spine) { rotW(b, up, this.lookYaw * .10 + bend); b.updateMatrixWorld(true); } rotW(this.neck, up, this.lookYaw * .42); const steady = -(rock + this.nP * .35); const lp = this.lookPitch * (1 - this.airT * .7), up2 = this.airT; rotW(this.neck, lat, this.crouch * .06 - up2 * .34 + lp * .3 + (o.neck || 0) - (this.swm = damp(this.swm || 0, swim ? 1 : 0, 5, dt)) * .27 + steady * .5); this.neck.updateMatrixWorld(true); rotW(this.head, up, this.lookYaw * .34); rotW(this.head, lat, lp * .6 - this.crouch * .05 - up2 * .22 + (o.head || 0) + steady * .5);
    rotW(this.jaw, lat, this.jawOpen * .62 - (a ? 0 : (S.shut ?? .015) * (1 - Math.min(1, this.jawOpen * 5))));
    // tail: follows the body with a delay, balances turns
    const quick = smooth(S.trot, S.run * .6, v), ts = lerp(1.25, 3.2, quick), tw = lerp(.20, .08, quick), hunt = smooth(.4, .9, this.crouch), rn = smooth(S.walk, S.run * .7, v), eat = W.eat, base = S.coat === 'lynx' ? [-.75, -.7, -.6, -.5] : [-1.12, -.92, -.42, .22], fast = [-.30, -.16, .02, .16]; this.airT = damp(this.airT, air ? .8 : 0, 8, dt); this.tph += dt * ts;
    this.tail.forEach((b, i) => {
      b.parent.updateMatrixWorld(true); const sw = Math.sin(this.tph - i * .8) * tw * (.3 + i * .5) - this.yr * (.05 + .04 * i) + hunt * (i > 1 ? Math.sin(this.t * 6.5) * .3 * smooth(.2, .9, Math.sin(this.t * .8)) : 0), q = lerp(base[i], fast[i], clamp(rn + this.airT, 0, 1)) - this.nP * .8 + on * W.run * .10 * c2(.35 + i * .09, 1) + Math.sin(this.tph * .8 - i) * .05 + hunt * .12 * (3 - i) + eat * .15;
      // and lies on the ground instead of going through it
      const l = this.tailL[i], hd = this.yaw + Math.PI + sw, o1 = b.getWorldPosition(_a), lo = (ter.height(o1.x + Math.sin(hd) * l * Math.cos(q), o1.z + Math.cos(hd) * l * Math.cos(q)) + (.055 + .02 * S.fur) * z - o1.y) / l, p = Math.max(q, Math.asin(clamp(lo, -1, .8)));
      const ax = _c.copy(i < 3 ? this.tailTo[i].position : this.tip).normalize(); b.getWorldQuaternion(_q); ax.applyQuaternion(_q); const h = this.yaw + Math.PI + sw; _e.set(Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)); aimW(b, ax, _e);
    });
    if ((this.nextBlink -= dt) < 0) { this.blink = 1; this.nextBlink = 1.5 + Math.random() * 4; } this.blink = Math.max(0, this.blink - dt * 7); if (this.blink > 0) for (const b of this.lids) rotW(b, lat, Math.sin(this.blink * Math.PI) * .55);
    // the hips and the shoulders swing against each other, and every shoulder blade rises over its standing paw
    const q = on * (W.walk + W.trot * .7) * (a || air || swim ? 0 : 1), fwd = _c2.set(sy, 0, cy); this.sway = damp(this.sway || 0, q, 6, dt); if (this.sway > .02) {
      const k = this.sway, u = R.M * 6.28319, B = this.B, tw = Math.sin(u + 1.1), rl = Math.sin(u + .3); rotW(B.Pelvis, up, tw * .055 * k); rotW(B.Pelvis, fwd, rl * .035 * k); rotW(this.spine[0], up, -tw * .075 * k); rotW(this.spine[0], fwd, -rl * .035 * k); rotW(this.neck, up, tw * .03 * k); this.group.updateMatrixWorld(true);
      for (const l of this.legs) if (l.front) { const r = l.u < R.duty ? Math.sin(Math.PI * l.u / R.duty) : -.35 * Math.sin(Math.PI * (l.u - R.duty) / (1 - R.duty)), t = l.b[0].parent, w = t.getWorldPosition(_a); w.y += r * .030 * z * k; t.parent.worldToLocal(w); t.position.copy(w); t.updateWorldMatrix(false, true); }
    }
    R.swing(lat, fwd);
    R.feet(dt, ter, { air: air || swim, loose: a ? .15 : .10 });
    this.mats.uSway.value = v * .12;
  }
  play(k, from = 0, to, s = 1, loop = false, f = 9) { this.over = { k, from, to, s, t: 0, loop, f, done: false }; }
  stop() { this.over = null; }
  mouth(v = V()) { return this.jaw.getWorldPosition(v); }
}

// ---------- prey ----------
// each cat hunts what really lives beside it. small: no herd leader's weight, no foot locking; hop: moves in leaps; chief: may be the last hunt
export const PREY = {
  ibex: { file: 'ibex', name: 'יעל סיבירי', size: .76, food: 55, run: 10.6, walk: 1.0, big: .52, herd: [3, 6], sense: 1.1, r: .42, fur: 1.1, shells: 10, pts: 95, voice: .9 },
  sika: { file: 'sika', name: 'אייל סיקה', size: .72, food: 48, run: 11.6, walk: 1.1, big: .45, herd: [3, 5], sense: 1.1, r: .42, fur: .9, shells: 10, pts: 85, voice: 1.3 },
  roe: { file: 'roe', name: 'אייל הכרמל', size: .56, food: 40, run: 11.1, walk: 1.0, big: .32, herd: [2, 3], sense: 1.05, r: .34, fur: .9, shells: 10, pts: 80, voice: 1.4 },
  gazelle: { file: 'gazelle', name: 'צבי מדבר', size: .50, food: 40, run: 11.8, walk: 1.0, big: .31, herd: [3, 6], sense: 1.1, r: .32, fur: .7, shells: 9, pts: 85, voice: 1.5 },
  jird: { file: 'jird', name: 'פסמון', size: .135, food: 16, run: 4.9, walk: .55, big: 0, small: 1, herd: [3, 5], sense: .8, r: .1, fur: 1.5, shells: 10, pts: 30, voice: 5 },
  woolly: { file: 'hare', map: 'hare_wool', name: 'ארנבת צמרית', size: .24, food: 22, run: 11.1, walk: 1.0, big: 0, small: 1, hop: 1, herd: [1, 2], sense: 1.0, r: .2, fur: 1.6, shells: 12, pts: 40, voice: 2.4 },
  sandhare: { file: 'hare', map: 'hare_sand', name: 'ארנבת מדבר', size: .215, food: 26, run: 9.7, walk: 1.0, big: 0, small: 1, hop: 1, chief: 1, herd: [1, 2], sense: .95, r: .18, fur: 1.1, shells: 12, pts: 45, voice: 2.6 },
  elk: { file: 'elk', name: 'אייל קורא', tint: [.96, 1.22, 1.44], size: 1.02, food: 75, run: 10.7, walk: 1.2, big: 1.0, herd: [2, 4], sense: 1.0, r: .55, fur: 1.0, shells: 10, pts: 120, voice: .7 },
  doe: { file: 'doe', name: 'אייל פרד', tint: [1.14, 1.40, 1.66], size: .78, food: 50, run: 11.8, walk: 1.1, big: .35, herd: [3, 5], sense: 1.15, r: .42, fur: .8, shells: 10, pts: 80, voice: 1.2 },
  bighorn: { file: 'bighorn', name: 'כבש גדול־קרניים', tint: [1.18, 1.32, 1.42], size: .74, food: 55, run: 10.6, walk: 1.0, big: .55, herd: [3, 6], sense: 1.1, r: .42, fur: 1.15, shells: 10, pts: 90, voice: .95 },
  hare: { file: 'hare', name: 'ארנבת שלג', size: .24, food: 22, run: 11.4, walk: 1.0, big: 0, small: 1, hop: 1, mott: 1, herd: [1, 2], sense: 1.0, r: .2, fur: 1.5, shells: 12, pts: 40, voice: 2.4 },
  // more of the desert
  nubian: { file: 'nubian', name: 'יעל נובי', size: .66, food: 50, run: 10.6, walk: 1.0, big: .46, herd: [3, 6], sense: 1.1, r: .38, fur: .8, shells: 9, pts: 95, voice: 1.0 },
  dama: { file: 'dama', name: 'צבי דמה', size: .72, food: 50, run: 12.8, walk: 1.1, big: .42, herd: [3, 5], sense: 1.15, r: .40, fur: .7, shells: 9, pts: 95, voice: 1.25 },
  hyrax: { file: 'hyrax', name: 'שפן סלע', size: .20, food: 20, run: 5.8, walk: .6, big: 0, small: 1, herd: [3, 5], sense: .95, r: .16, fur: 1.1, shells: 10, pts: 40, voice: 3.4 },
  // the rain forest
  capybara: { file: 'capybara', name: 'קפיברה', size: .47, food: 48, run: 8.3, walk: .8, big: .55, herd: [3, 5], sense: .95, r: .36, fur: .9, shells: 9, pts: 90, voice: 1.7 },
  peccary: { file: 'peccary', name: 'פקארי', size: .43, food: 40, run: 9.2, walk: .9, big: .42, herd: [3, 6], sense: 1.0, r: .30, fur: 1.2, shells: 10, pts: 85, voice: .8 },
  agouti: { file: 'agouti', name: 'אגוטי', size: .235, food: 28, run: 8.1, walk: .7, big: 0, small: 1, chief: 1, herd: [2, 3], sense: 1.0, r: .17, fur: .9, shells: 10, pts: 45, voice: 3.0 },
  spinyrat: { file: 'jird', map: 'spiny', name: 'חולדה קוצנית', size: .155, food: 17, run: 5.3, walk: .55, big: 0, small: 1, herd: [2, 4], sense: .85, r: .1, fur: 1.1, shells: 10, pts: 30, voice: 5 },
  muntjac: { file: 'muntjac', name: 'מונטיאק', size: .46, food: 38, run: 9.2, walk: .9, big: .34, herd: [2, 3], sense: 1.05, r: .30, fur: .7, shells: 9, pts: 85, voice: .9 },
  mousedeer: { file: 'mousedeer', name: 'קנצ׳יל', size: .27, food: 24, run: 7.9, walk: .7, big: .14, herd: [1, 3], sense: 1.1, r: .20, fur: .6, shells: 9, pts: 55, voice: 2.8, sc: { RigNeck1: .80, RigHead: 1.18 } },
};
export class PreyFactory {
  constructor(gltfs, strand, q) { this.g = gltfs; this.strand = strand; this.q = q; this.m = {}; this.pool = {}; }
  // animals that leave are kept and reused: building one mid-game would drop frames
  quality(live) { for (const p of [...live, ...Object.values(this.pool).flat()]) for (const s of p.shells) layers(s, Math.round(p.P.shells * this.q.preyShells)); }
  free(p) { (this.pool[p.kind] ||= []).push(p); }
  make(kind) { const p = this.pool[kind]?.pop(); return p ? p.fresh() : this.build(kind); }
  build(kind) {
    const P = PREY[kind], g = this.g[kind]; plain(g.scene); const root = clone(g.scene), o = new T.Group(); root.scale.multiplyScalar(P.size); o.add(root); if (P.sc) root.traverse(x => { const s = x.isBone && P.sc[x.name.replace(/_\d+$/, '')]; if (s) x.scale.setScalar(s); }); const M = this.m[kind] ||= {}, shells = [], list = []; root.traverse(x => { if (x.isMesh) list.push(x); });
    const n = Math.round(P.shells * 1.5);
    for (const x of list) {
      x.castShadow = x.receiveShadow = true; x.frustumCulled = false; const key = x.material.name;
      if (x.geometry.attributes._fur) { const f = M[key] ||= furMaterials(g.map || x.material.map, this.strand, { mott: P.mott, tint: P.tint, len: P.fur * P.size ** .3, rep: P.small ? 5 : 9, shells: n, normal: x.material.normalMap }); x.material = f.skin; const s = addShells(x, f.shell, n); layers(s, Math.round(P.shells * this.q.preyShells)); shells.push(s); }
      else { if (!M[key]) { M[key] = patch(x.material.clone(), { key: 'prey' }); } x.material = M[key]; }
    }
    return new Prey(kind, P, o, root, g, shells);
  }
}
let UID = 0;
const rigLeg = (F, L) => ({ top: F ? `Rig${L}FLegCollarbone` : `Rig${L}BLeg1`, front: F, b: [1, 2, 3, 'Ankle'].map(n => `Rig${L}${F ? 'F' : 'B'}Leg${n}`) });
const PREY_BK = {};
// Work out from a clip when each foot is on the ground: a planted foot moves back exactly as fast as the body moves forward.
function contacts(bk, scene, k, stride) {
  const t = bk.T[k], N = t.n, by = {}; scene.traverse(o => { if (o.isBone) by[o.name] = o; }); const keep = bk.names.map(n => [by[n].quaternion.clone(), by[n].position.clone()]), Z = bk.legs.map(() => []), Y = bk.legs.map(() => []);
  for (let i = 0; i < N; i++) { bk.names.forEach((n, j) => { const o = (i * bk.nb + j) * 7; by[n].quaternion.fromArray(t.d, o); by[n].position.fromArray(t.d, o + 4); }); scene.updateMatrixWorld(true); bk.legs.forEach((l, j) => { by[l.b[3]].getWorldPosition(_a); Z[j].push(_a.z); Y[j].push(_a.y); }); }
  bk.names.forEach((n, j) => { by[n].quaternion.copy(keep[j][0]); by[n].position.copy(keep[j][1]); }); const c = [], s = [];
  Z.forEach((z, j) => { const lo = Math.min(...Y[j]), hi = Math.max(...Y[j]), ok = z.map((_, i) => { const d = (z[(i + 1) % N] - z[(i - 1 + N) % N]) * N / 2; return d < -stride * .55 && Y[j][i] < lo + (hi - lo) * .4; }); let best = 0, at = 0; for (let i = 0; i < N; i++) { if (!ok[i] || ok[(i - 1 + N) % N]) continue; let n = 0; while (n < N && ok[(i + n) % N]) n++; if (n > best) { best = n; at = i; } } c.push(at / N); s.push(clamp(best / N, .12, .75)); });
  return { stride, c, s, duty: s.reduce((a, b) => a + b) / 4, off: c.map(x => x - c[2]) };
}
// one model is stored mirrored; bone maths needs an ordinary, unmirrored hierarchy
export function plain(scene) { scene.traverse(o => { if (!o.isBone && o.scale.x < 0) { o.scale.setScalar(1); o.quaternion.identity(); } }); }
function preyKit(kind, g) {
  if (PREY_BK[kind]) return PREY_BK[kind]; if (kind === 'jird') return PREY_BK[kind] = jirdKit(g); if (g.animations.some(c => c.name === 'trot')) return PREY_BK[kind] = beastKit(g); plain(g.scene); const f = r => g.animations.find(c => r.test(c.name)), hare = kind === 'hare', scene = g.scene, find = n => { let r; scene.traverse(o => { if (!r && o.isBone && o.name.replace(/_\d+$/, '') === n) r = o.name; }); return r; };
  const legs = hare ? ['L', 'R'].map(L => ({ front: true, b: [1, 2, 3, 5].map(n => `FrontLeg00${n}${L}`) })).concat(['L', 'R'].map(L => ({ front: false, b: [1, 2, 3, 4].map(n => `BackLeg00${n}${L}`) }))) : [rigLeg(true, 'L'), rigLeg(true, 'R'), rigLeg(false, 'L'), rigLeg(false, 'R')];
  for (const l of legs) { l.b = l.b.map(find); if (l.top) l.top = find(l.top); }
  const defs = hare ? { idle: { clip: f(/Idle/), n: 48 }, walk: { clip: f(/walk/), n: 64, stride: 1.9 }, run: { clip: f(/run/), n: 48, stride: 9, repeats: 2 } } : { idle: { clip: f(/^Stand_Breathing/), n: 96 }, eat: { clip: f(/^Stand_Eating/), n: 200 }, walk: { clip: f(/^Walk$/), n: 48, stride: 1.68 }, trot: { clip: f(/^Trot$/), n: 48, stride: 4.704 }, run: { clip: f(/^Sprint$/), n: 48, stride: 5.6 }, die: { clip: f(/^Death_Stand/), n: 60 }, hit: { clip: f(/^Hit_Stand/), n: 60 } };
  const bk = bake(scene, defs, legs), G = {}; if (hare) { const c = [0, 0, 0, 0], s = [.5, .5, .5, .5]; G.walk = { stride: 1.9, duty: .5, off: c, c, s }; G.run = { stride: 9, duty: .5, off: c, c, s }; }
  else { for (const k of ['walk', 'trot', 'run']) G[k] = contacts(bk, scene, k, defs[k].stride); G.trot.nat = 7.8; G.run.nat = 14; }
  return PREY_BK[kind] = { bk, G };
}
// two strides in every clip; the feet are too small and quick to be locked one by one
function jirdKit(g) {
  const f = n => g.animations.find(c => c.name === n), legs = []; for (const F of [1, 0]) for (const L of ['L', 'R']) legs.push(F ? { front: true, b: [`Fore_Clavicle_${L}_004`, `Fore_Arm_${L}_002`, `Fore_Arm_${L}_003`, `Fore_Hand_${L}_001`] } : { front: false, b: [`Leg_Thigh_${L}_002`, `Leg_Calf_${L}_001`, `Leg_Calf_${L}_002`, `Leg_Foot_${L}_003`] });
  const c = [0, 0, 0, 0], s = [.5, .5, .5, .5]; return { bk: bake(g.scene, { idle: { clip: f('Idle'), n: 80 }, walk: { clip: f('walk'), n: 32, stride: 1.1, repeats: 2 }, run: { clip: f('run'), n: 32, stride: 3.1, repeats: 2 } }, legs), G: { walk: { stride: 1.1, duty: .5, off: c, c, s }, run: { stride: 3.1, duty: .5, off: c, c, s } } };
}
// capybaras, hyraxes, agoutis and peccaries: how far a stride carries them is read from the planted feet
function beastKit(g) {
  const f = n => g.animations.find(c => c.name === n), legs = [1, 0].flatMap(F => ['L', 'R'].map(L => F ? { front: true, top: `F${L}1`, b: [2, 3, 4, 5].map(n => `F${L}${n}`) } : { front: false, b: [1, 2, 3, 4].map(n => `B${L}${n}`) }));
  const defs = { idle: { clip: f('idle'), n: 80 }, eat: { clip: f('eat'), n: 120 }, walk: { clip: f('walk'), n: 48, stride: 1 }, trot: { clip: f('trot'), n: 48, stride: 1 }, run: { clip: f('run'), n: 48, stride: 1 }, die: { clip: f('die'), n: 60 }, hit: { clip: f('hit'), n: 60 } }, bk = bake(g.scene, defs, legs), G = {};
  for (const k of ['walk', 'trot', 'run']) { const s = strideOf(bk, g.scene, k); bk.T[k].stride = s; G[k] = contacts(bk, g.scene, k, s); } return { bk, G };
}
function strideOf(bk, scene, k) {
  const t = bk.T[k], N = t.n, by = {}, v = []; scene.traverse(o => { if (o.isBone) by[o.name] = o; }); const keep = bk.names.map(n => [by[n].quaternion.clone(), by[n].position.clone()]), Z = bk.legs.map(() => []), Y = bk.legs.map(() => []);
  for (let i = 0; i < N; i++) { bk.names.forEach((n, j) => { const o = (i * bk.nb + j) * 7; by[n].quaternion.fromArray(t.d, o); by[n].position.fromArray(t.d, o + 4); }); scene.updateMatrixWorld(true); bk.legs.forEach((l, j) => { by[l.b[3]].getWorldPosition(_a); Z[j].push(_a.z); Y[j].push(_a.y); }); }
  bk.names.forEach((n, j) => { by[n].quaternion.copy(keep[j][0]); by[n].position.copy(keep[j][1]); });
  Z.forEach((z, j) => { const lo = Math.min(...Y[j]), hi = Math.max(...Y[j]); z.forEach((_, i) => { const d = (z[(i + 1) % N] - z[(i - 1 + N) % N]) * N / 2; if (d < 0 && Y[j][i] < lo + (hi - lo) * .22) v.push(-d); }); }); v.sort((a, b) => a - b); return v[Math.floor(v.length * .6)] || 1;
}
export class Prey {
  constructor(kind, P, group, root, gltf, shells) {
    this.id = UID++; this.root = root; this.kind = kind; this.P = P; this.group = group; this.shells = shells; this.pos = V(); this.yaw = Math.random() * 6.28; this.oyaw = this.yaw; this.yr = 0; this.sp = 0; this.state = 'graze'; this.t = Math.random() * 10; this.timer = Math.random() * 4; this.sus = 0; this.fear = 0; this.nP = 0; this.home = V(); this.goal = null; this.dead = false; this.vis = true; this.roll = 0; this.look = null; this.ly = 0; this.lp = 0; this.scale = 1;
    const K = preyKit(P.file, gltf); group.updateMatrixWorld(true); this.rig = new Rig(K.bk, root, group, K.G, P.size, 'idle'); this.w = this.rig.w; this.clip = Math.random() * 9;
    const by = r => this.rig.bones.find(b => r.test(b.name)); this.necks = P.file === 'jird' ? [by(/^Head_Head_001/)] : by(/^FL1$/) ? [by(/^Neck1$/), by(/^Neck2$/), by(/^Head$/)] : P.small ? [by(/^neck002/), by(/^Head001/)] : [by(/^RigNeck1/), by(/^RigNeck2/), by(/^RigNeck3/), by(/^RigHead/)]; this.sb = by(/^RigSpine1/) || by(/^Spine2$/) || null; this.soft = !!P.small && !K.bk.T.die;
    this.init = {}; for (const k in this) if (this[k] === null || typeof this[k] !== 'object') this.init[k] = this[k]; this.own = new Set([...Object.keys(this), 'own']);
  }
  fresh() { for (const k of Object.keys(this)) if (!this.own.has(k)) delete this[k]; Object.assign(this, this.init); this.id = UID++; this.yaw = this.oyaw = Math.random() * 6.28; this.timer = Math.random() * 4; this.clip = Math.random() * 9; for (const k in this.w) this.w[k] = k === 'idle' ? 1 : 0; this.rig.tm.die = 0; this.group.scale.setScalar(1); this.group.visible = true; return this; }
  place(x, z, ter) { this.pos.set(x, ter.height(x, z), z); this.home.copy(this.pos); this.rig.reset(); }
  kill() { this.dead = true; this.state = 'dead'; this.sp = 0; this.deadT = 0; }
  body(v = V()) { return this.sb ? this.sb.getWorldPosition(v) : v.copy(this.pos); }
  center(v = V()) { return v.copy(this.pos).setY(this.pos.y + (this.P.small ? .04 + this.P.size * .7 : this.P.size)); }
  // hares cover ground in hops, not at a steady glide
  pace() { if (!this.P.hop || this.w.walk < .3) return 1; const m = this.rig.M; return m < .2 ? .25 : m < .3 ? lerp(.25, 1.75, (m - .2) * 10) : m < .72 ? 1.75 : m < .8 ? lerp(1.75, .25, (m - .72) * 12.5) : .25; }
  update(dt, ter, flora, cam) {
    if (dt <= 0) return; const P = this.P, R = this.rig, W = this.w, hare = this.soft, d = Math.hypot(this.pos.x - cam.x, this.pos.z - cam.z); this.camD = d; const near = d < 260; this.group.visible = near && this.vis; this.t += dt; for (const s of this.shells) s.visible = d < 38 && s.userData.k > 0;
    if (!this.dead) {
      if (this.sp > .01) { const v = this.sp * this.pace() * dt; this.pos.x += Math.sin(this.yaw) * v; this.pos.z += Math.cos(this.yaw) * v; if (near) { if (d < 90 && this.sp < 3) flora.skirt(this.pos, this.yaw, P.size * .55, P.size * .12, P.size * .34, dt * 5); flora.collide(this.pos, P.r); } ter.ford(this.pos, P.size * .45); }
      this.pos.y = ter.float(this.pos.x, this.pos.z, P.size * .6);
    } else { this.deadT += dt; if (hare) this.roll = damp(this.roll, 1.5, 7, dt); }
    this.yr = damp(this.yr, clamp(angDiff(this.yaw, this.oyaw) / dt, -4, 4), 8, dt); this.oyaw = this.yaw; if (!near) { R.reset(); return; }
    // blend: walk, trot and gallop overlap smoothly by speed
    const z = P.size * this.scale, v = this.sp, held = this.state === 'held', t = {}; for (const k in W) t[k] = 0; const rest = !hare && this.state === 'graze' && this.sus < .3 ? 'eat' : 'idle';
    if (this.dead) t[P.hop ? 'idle' : hare ? 'walk' : 'die'] = 1; else if (held) t[hare ? 'idle' : 'hit'] = 1; else if (v < .12) t[rest] = 1; else if (hare) { t.run = P.hop ? smooth(1.6, 3, v) : smooth(.9, 1.8, v); t.walk = 1 - t.run; } else { const w = smooth(0, P.walk * .6, v), a = smooth(1.7 * z + .4, 3 * z, v), b = smooth(5.2 * z, 7.4 * z, v); t[rest] = 1 - w; t.walk = w * (1 - a); t.trot = a * (1 - b); t.run = b; }
    const k = this.dead ? 11 : this.state === 'flee' ? 9 : 5; for (const n in W) W[n] = damp(W[n], t[n], k, dt); R.size = z;
    this.clip += dt; for (const n of ['idle', 'eat', 'hit']) if (R.bk.T[n]) { const D = R.bk.T[n].D, L = D * 2, q = this.clip * (n === 'hit' ? 1.5 : hare && this.dead ? 0 : 1) % L; R.tm[n] = n === 'hit' ? q % D : q < D ? q : L - q; } if (this.dead && !hare) R.tm.die = Math.min(.30 + this.deadT * 1.1, R.bk.T.die.D);
    R.gait(dt, this.dead || held ? 0 : v); R.compose(); const g = this.group; g.position.copy(this.pos);
    const L = .55 * z, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), fd = P.size * .6, hf = ter.float(this.pos.x + sy * L, this.pos.z + cy * L, fd), hb = ter.float(this.pos.x - sy * L, this.pos.z - cy * L, fd), swim = this.pos.y > ter.height(this.pos.x, this.pos.z) + .03; this.nP = damp(this.nP, clamp(-Math.atan2(hf - hb, 2 * L), -.6, .6), 9, dt); let lie = 0; if (this.dead && !hare) { const F = P.fall || 1, w = 1.3 * z, X = this.pos.x + cy * w * F, Z = this.pos.z - sy * w * F; lie = F * Math.atan2(ter.height(X, Z) - this.pos.y, w) * smooth(0, 1, this.deadT); }
    this.lean = damp(this.lean || 0, this.dead ? 0 : clamp(-this.yr * v * .012, -.22, .22), 6, dt);
    g.rotation.set(this.nP, this.yaw, this.roll + lie + this.lean, 'YXZ'); g.position.y += clamp((hf + hb) / 2 - this.pos.y, -.3, .1) * .7 + (this.roll ? .29 * z * this.roll : 0) - (this.dead ? .02 : R.reach - R.rise * .8) + (P.hop && !this.dead ? W.run * .05 * Math.max(0, Math.sin((R.M - .45) * 6.283)) : 0); if (this.dead && this.gone > 0) g.position.y -= this.gone * .8;
    if (d > 90 || hare) { if (!hare) R.reset(); this.turnHead(dt); return; } g.updateMatrixWorld(true); this.turnHead(dt); if (!this.dead) R.feet(dt, ter, { air: swim, loose: held ? .2 : .13 }); else for (const l of R.legs) l.st = 0;
  }
  // an alert animal turns its head to the sound, not its whole body
  turnHead(dt) {
    let y = 0; if (this.look && !this.dead) { const a = angDiff(Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z), this.yaw); y = clamp(a, -1.25, 1.25); } this.ly = damp(this.ly, y, 5, dt); if (Math.abs(this.ly) < .01) return;
    const n = this.necks.length; this.group.updateMatrixWorld(true); for (const b of this.necks) if (b) { rotW(b, UP, this.ly / n); b.updateMatrixWorld(true); }
  }
}
const UP = V(0, 1, 0);
