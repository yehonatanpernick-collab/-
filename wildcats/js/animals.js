// Animals: shell fur, cat rig (blending, leg IK, look, blink), prey behaviour.
import * as T from 'three';
import { clone } from '../lib/addons/SkeletonUtils.js';
import { U, patch, clamp, lerp, smooth, rng } from './world.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), _q3 = Q();
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

// ---------- species ----------
export const SPECIES = {
  snow: { size: .74, head: .93, tail: 1.42, tailFat: 3.4, front: 1.03, hind: .98, ear: .78, fur: 1.45, fat: 1.0, ruff: .2, tuft: 0, iris: [.62, .72, .62], walk: 1.35, trot: 3.4, run: 13.2, accel: 10, stamina: 1.0, stealth: 1.35, leap: 1.45, power: .8, prey: ['bighorn', 'hare'], coat: 'snow' },
  tiger: { size: 1.12, head: 1.06, tail: 1.0, tailFat: .4, front: 1.05, hind: 1.0, ear: .95, fur: 1.12, fat: 1.2, ruff: .55, tuft: 0, iris: [1.05, .85, .45], walk: 1.7, trot: 4.0, run: 14.0, accel: 8.5, stamina: .85, stealth: .95, leap: 1.15, power: 1.5, prey: ['elk', 'doe'], coat: 'tiger' },
  lynx: { size: .58, head: 1.02, tail: .42, tailFat: 3.0, front: 1.13, hind: 1.14, ear: 1.22, fur: 1.25, fat: .2, ruff: 1, tuft: 1, iris: [1.1, .95, .5], walk: 1.25, trot: 3.2, run: 13.0, accel: 12, stamina: .95, stealth: 1.3, leap: 1.25, power: .6, prey: ['hare', 'doe'], coat: 'lynx' },
  puma: { size: .82, head: .86, tail: 1.18, tailFat: 1.1, front: .98, hind: 1.05, ear: .92, fur: .72, fat: -.25, ruff: 0, tuft: 0, iris: [.95, .95, .62], walk: 1.45, trot: 3.6, run: 15.2, accel: 11, stamina: 1.1, stealth: 1.1, leap: 1.4, power: 1.0, prey: ['doe', 'bighorn'], coat: 'puma' },
};

// ---------- fur ----------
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
const FUR_B = `float un=UNITS;transformed+=normal*un*(uF.z*.012*(1.-_fur.w)*smoothstep(.012,.03,_fur.x)+uF.w*.012*_fur.w);float fl=_fur.x*uF.x+uF2.x*_fur.CHEEK*.055+uF2.y*_fur.TUFT*.085;fl*=step(.0012,_fur.x);vFur=fl;vTone=vec2(_fur.CHEEK*uF2.x,_fur.TUFT*uF2.y);
#ifdef SHELL
vH=(aShell+1.)/SHELLS;float hh=vH*uF2.w;vec3 gd=_groom*(1.-.75*vTone.y)+normal*0.;vec3 dir=normalize(normal)*hh*(.62+.6*vTone.y)+gd*hh*hh*.85;dir+=_groom.yzx*sin(uTime*2.3+position.z*.05/un*100.)*.05*hh*hh*(1.+uSway);transformed+=dir*fl*un;
#endif
`;
export function furMaterials(map, strand, o) {
  const uF = { value: new T.Vector4(o.len, 1, o.fat || 0, o.tailFat || 0) }, uF2 = { value: new T.Vector4(o.ruff || 0, o.tuft || 0, 0, 1) }, uSway = { value: 0 }, uWet = { value: 0 }, uIris = { value: new T.Vector3(...(o.iris || [1, 1, 1])) };
  const uni = { uF, uF2, uSway, uIris, tStr: { value: strand }, uRep: { value: o.rep } }, sub = s => s.replaceAll('UNITS', o.cat ? '100.' : 'max(_fur.y,.0001)').replaceAll('_fur.CHEEK', o.cat ? '_fur.y' : '0.').replaceAll('_fur.TUFT', o.cat ? '_fur.z' : '0.');
  const fp = 'varying float vFur;varying vec2 vTone;uniform vec4 uF2;uniform sampler2D tStr;uniform float uRep;uniform vec3 uIris;\n#ifdef SHELL\nvarying float vH;\n#endif\n';
  const tint = 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.025,.022),clamp(vTone.y,0.,1.)*.9);';
  const skin = patch(new T.MeshStandardMaterial({ map, normalMap: o.normal || null, roughness: .78, side: T.DoubleSide, shadowSide: T.FrontSide }), { key: 'skin' + (o.cat ? 1 : 0) + (o.normal ? 'n' : ''), uniforms: uni, vPars: FUR_V, vBegin: sub(FUR_B), fPars: fp, fColor: tint + `float fz=smoothstep(.001,.006,vFur);diffuseColor.rgb*=mix(1.,.55,fz*uF2.w);${o.cat ? 'if(vMapUv.y>.92&&vMapUv.x>.47&&vMapUv.x<.6)diffuseColor.rgb*=uIris*1.5;' : ''}`, fRough: `roughnessFactor=mix(${o.cat ? '.32' : '.6'},.9,smoothstep(.0,.003,vFur));${o.cat ? 'if(vMapUv.y>.92)roughnessFactor=.07;' : ''}` });
  const shell = patch(new T.MeshStandardMaterial({ map, roughness: 1, alphaToCoverage: true }), {
    key: 'shell' + (o.cat ? 1 : 0) + o.shells, uniforms: uni, vPars: FUR_V, vBegin: sub(FUR_B), fPars: fp,
    fColor: tint + `if(vFur<.0015)discard;vec2 su=vMapUv*uRep;vec4 st=texture2D(tStr,su);float clump=texture2D(tNoise,vMapUv*uRep*.55).g;float hh=vH*(1.22-.45*clump);float lod=qlod(tStr,su);
 float w=max(fwidth(st.r),.03);float a=smoothstep(hh-w,hh+w,st.r*1.06);a=mix(a,smoothstep(.88,.2,hh)*.85,smoothstep(1.6,3.6,lod));if(a<.12)discard;diffuseColor.a=a;
 diffuseColor.rgb*=mix(.34,1.12,pow(vH,.75))*(.86+.28*st.g);`,
    fNormal: 'vec3 fnv=normalize((viewMatrix*vec4(normalize(cameraPosition-vWP),0.)).xyz);normal=normalize(normal+fnv*.12);',
    fLit: `{vec3 Vv=normalize(cameraPosition-vWP);float nv=clamp(dot(normal,fnv),0.,1.);float rim=pow(1.-nv,2.6);float bk=pow(max(dot(-Vv,uSun),0.),1.6);reflectedLight.directDiffuse+=(diffuseColor.rgb*.75+.10)*uSunCol*gLM.r*rim*(bk*.95+.06)*vH;reflectedLight.indirectDiffuse+=diffuseColor.rgb*uHor*rim*.22*vH;reflectedLight.directSpecular*=.25;}`,
  });
  skin.defines = { ...skin.defines, SHELLS: o.shells.toFixed(1) }; shell.defines = { ...shell.defines, SHELL: 1, SHELLS: o.shells.toFixed(1) };
  return { skin, shell, uF, uF2, uSway };
}
export function addShells(mesh, mat, n) {
  const g = new T.InstancedBufferGeometry(), b = mesh.geometry; g.index = b.index; for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setAttribute('aShell', new T.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); g.instanceCount = n;
  const m = new T.SkinnedMesh(g, mat); m.bind(mesh.skeleton, mesh.bindMatrix); m.bindMode = mesh.bindMode; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 2; mesh.parent.add(m); m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); return m;
}
// rotate a bone about a world-space axis
function rotW(b, axis, ang) { b.parent.getWorldQuaternion(_q); _q2.setFromAxisAngle(axis, ang); _q3.copy(_q).invert().multiply(_q2).multiply(_q); b.quaternion.premultiply(_q3); }

// ---------- the cat ----------
export class Cat {
  constructor(gltf, coats, strand, q) { this.gltf = gltf; this.coats = coats; this.strand = strand; this.q = q; this.group = new T.Group(); this.pitch = new T.Group(); this.group.add(this.pitch); this.pos = V(); this.vel = V(); this.yaw = 0; this.kind = null; }
  set(kind) {
    this.kind = kind; const S = this.S = SPECIES[kind]; if (this.root) { this.pitch.remove(this.root); this.mats.skin.dispose(); this.mats.shell.dispose(); this.wh.geometry.dispose(); }
    const root = this.root = new T.Group(), m = clone(this.gltf.scene); root.add(m); m.position.set(-.28, 0, .06); root.rotation.y = Math.PI / 2; root.scale.setScalar(S.size); this.pitch.add(root);
    const B = this.B = {}; let mesh; m.traverse(o => { if (o.isSkinnedMesh) mesh = o; if (o.isBone) B[o.name.replace('Bip01', '')] = o; });
    this.mats = furMaterials(this.coats[S.coat], this.strand, { cat: 1, len: S.fur, fat: S.fat, tailFat: S.tailFat, ruff: S.ruff, tuft: S.tuft, iris: S.iris, rep: 7.5, shells: this.q.shells });
    mesh.material = this.mats.skin; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; this.mesh = mesh; this.shell = addShells(mesh, this.mats.shell, this.q.shells);
    // body proportions of the species
    const sc = (n, s) => B[n]?.scale.setScalar(s); sc('Head', S.head); sc('Tail', S.tail); for (const s of ['L', 'R']) { sc(s + 'UpperArm', S.front); sc(s + 'Thigh', S.hind); } sc('Ponytail1', S.ear / S.head); sc('Ponytail2', S.ear / S.head);
    this.legs = [['LUpperArm', 'LForearm', 'LHand', 'LFinger0'], ['RUpperArm', 'RForearm', 'RHand', 'RFinger0'], ['LThigh', 'LCalf', 'LHorseLink', 'LToe0'], ['RThigh', 'RCalf', 'RHorseLink', 'RToe0']].map((n, i) => ({ b: n.map(k => B[k]), front: i < 2, side: i % 2 ? 1 : -1, off: 0, down: false, y: 0 }));
    this.neck = B.Neck; this.head = B.Head; this.jaw = B.Bone01; this.tail = ['Tail', 'Tail1', 'Tail2', 'Tail3'].map(k => B[k]); this.lids = [B.Bone02, B['Bone02mirrored']].filter(Boolean); this.spine = [B.Spine1, B.Spine2];
    // animation
    const mx = this.mx = new T.AnimationMixer(m), clips = this.gltf.animations, get = n => clips.find(c => c.name === n), act = this.act = {};
    const inPlace = c => { c = c.clone(); for (const t of c.tracks) if (/position$/.test(t.name) && /(Pelvis|rootJoint)/.test(t.name)) { } return c; };
    for (const [k, n] of Object.entries({ walk: 'Walk', trot: 'Walk Fast', run: 'Run', attack: 'Attack', eat: 'Eat', roar: 'Howl', idle: 'Howl' })) { const c = inPlace(get(n)); c.name = k; const a = act[k] = mx.clipAction(c); a.play(); a.setEffectiveWeight(0); if (k === 'idle') a.timeScale = 0; if (k === 'attack' || k === 'roar' || k === 'eat') { a.timeScale = 0; } }
    this.pure = null; this.w = { idle: 1, walk: 0, trot: 0, run: 0, attack: 0, eat: 0, roar: 0 }; this.phase = 0; this.crouch = 0; this.jawOpen = 0; this.lookYaw = 0; this.lookPitch = 0; this.tgtLook = null; this.blink = 0; this.nextBlink = 2; this.t = 0; this.over = null; this.lean = 0; this.sp = 0; this.sink = 0; this.nP = 0; this.nR = 0;
    this.whiskers(); this.pose(0); this.group.position.set(0, 0, 0); this.group.updateMatrixWorld(true);
    let y = 0; for (const l of this.legs) y += l.b[3].getWorldPosition(_a).y; this.foot = y / 4 - .075 * S.size; m.position.y = -this.foot / S.size;
    this.group.position.copy(this.pos);
  }
  whiskers() {
    const p = [], ix = [], r = rng(8); for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const y = .955 + (i % 4) * .013 + r() * .006, x = -.835 + (i % 3) * .016, L = .13 + r() * .10, up = (r() - .35) * .35, bk = .35 + r() * .5, k = p.length / 3; for (let j = 0; j <= 5; j++) { const t = j / 5, w = .0011 * (1 - t * .9); const X = x + bk * L * t * t, Y = y + up * L * t - .25 * L * t * t, Z = -.06 + s * (.047 + L * t * .92); p.push(X, Y - w, Z, X, Y + w, Z); } for (let j = 0; j < 5; j++)ix.push(k + j * 2, k + j * 2 + 1, k + j * 2 + 2, k + j * 2 + 1, k + j * 2 + 3, k + j * 2 + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
    this.wh = new T.Mesh(g, this.wm ||= patch(new T.MeshStandardMaterial({ color: 0xe8e6e0, side: T.DoubleSide, roughness: .5 }), { key: 'wh' })); this.wh.frustumCulled = false;
    // whiskers are authored in rest-pose space: attach to the head keeping that placement
    this.act.idle.time = 0; this.act.idle.setEffectiveWeight(1); this.mx.update(0); this.group.updateMatrixWorld(true); const m = this.root.children[0]; m.add(this.wh); this.wh.updateMatrixWorld(true); const s = this.head.scale.x; this.head.scale.setScalar(1); this.head.updateMatrixWorld(true); this.head.attach(this.wh); this.head.scale.setScalar(s);
  }
  pose(dt) {
    const { act, w } = this; let s = 0; for (const k in w) s += w[k]; for (const k in w) act[k].setEffectiveWeight(w[k] / s);
    this.phase = (this.phase + dt * this.rate()) % 1; for (const k of ['walk', 'trot', 'run']) act[k].time = this.phase * act[k].getClip().duration; act.idle.time = 0;
    // The mixer skips bones whose animated value did not change, so undo last frame's procedural turns first.
    const P = this.pure ||= Object.values(this.B).map(b => [b, b.quaternion.clone()]); for (const [b, q] of P) b.quaternion.copy(q);
    this.mx.update(0); for (const [b, q] of P) q.copy(b.quaternion);
  }
  rate() { const S = this.S, v = this.sp / S.size, W = this.w, st = 2.0 * W.walk + 2.9 * W.trot + 5.4 * W.run, d = W.walk + W.trot + W.run; return d < .02 ? 0 : v / Math.max(st / d, 1); }
  // sp: ground speed; mode weights eased here
  update(dt, ter, o = {}) {
    const S = this.S, W = this.w; this.t += dt; const v = this.sp, a = this.over; const air = o.air;
    const t = { idle: 0, walk: 0, trot: 0, run: 0, attack: 0, eat: 0, roar: 0 };
    if (a) t[a.k] = 1; else if (v < .12) t.idle = 1; else { const w1 = S.walk * 1.25, t1 = S.trot * 1.5; if (v < w1) { t.walk = smooth(0, S.walk * .55, v); t.idle = 1 - t.walk; } else if (v < S.trot) { t.trot = smooth(w1, S.trot * .9, v); t.walk = 1 - t.trot; } else { t.run = smooth(S.trot, t1, v); t.trot = 1 - t.run; } }
    const k = a ? (a.f || 9) : 7; for (const n in W) W[n] = damp(W[n], t[n], k, dt); if (a) { a.t += dt * (a.s || 1); const c = this.act[a.k], D = c.getClip().duration; let q = a.from + a.t; if (a.to !== undefined && q > a.to) { q = a.loop ? a.from + (a.t % (a.to - a.from)) : a.to; a.done = true; } c.time = clamp(q, 0, D - .001); }
    this.pose(dt);
    // stand on the slope
    const g = this.group; g.position.copy(this.pos); g.rotation.set(0, this.yaw, 0); const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), L = .52 * S.size, hf = ter.height(this.pos.x + sy * L, this.pos.z + cy * L), hb = ter.height(this.pos.x - sy * L, this.pos.z - cy * L), hr = ter.height(this.pos.x + cy * .16, this.pos.z - sy * .16), hl = ter.height(this.pos.x - cy * .16, this.pos.z + sy * .16);
    const tp = air ? clamp(-this.vel.y * .085, -.45, .5) : clamp(-Math.atan2(hf - hb, 2 * L), -.8, .8), tr = air ? 0 : clamp(Math.atan2(hr - hl, .32) * .45, -.3, .3); this.nP = damp(this.nP, tp, air ? 7 : 11, dt); this.nR = damp(this.nR, tr, 8, dt); this.pitch.rotation.set(this.nP, 0, this.nR - this.lean); 
    const mid = (hf + hb) / 2; this.sink = damp(this.sink, air ? 0 : Math.min(mid - this.pos.y, 0) * .7, 10, dt);
    const cr = this.crouch * .19 * S.size, br = Math.sin(this.t * (1.7 + v * .25)) * .0035 * S.size; this.pitch.position.y = -cr + this.sink + br - W.run * .07 * S.size;
    g.updateMatrixWorld(true);
    const lat = _d.set(cy, 0, -sy).clone(), up = V(0, 1, 0);
    // eyes, jaw, head, tail
    let ty = 0, tpz = 0; if (this.tgtLook && !(a && a.k !== 'roar')) { this.head.getWorldPosition(_a); _b.copy(this.tgtLook).sub(_a); ty = clamp(angDiff(Math.atan2(_b.x, _b.z), this.yaw), -.8, .8); tpz = clamp(-Math.atan2(_b.y, Math.hypot(_b.x, _b.z)), -.5, .5); if (Math.abs(angDiff(Math.atan2(_b.x, _b.z), this.yaw)) > 2.2) ty = 0; } else if (!a && v < .1) { ty = Math.sin(this.t * .35) * Math.sin(this.t * .13 + 1) * .5; }
    this.lookYaw = damp(this.lookYaw, ty, 4, dt); this.lookPitch = damp(this.lookPitch, tpz + this.crouch * -.10, 4, dt);
    for (const b of this.spine) { rotW(b, up, this.lookYaw * .12); b.updateMatrixWorld(true); } rotW(this.neck, up, this.lookYaw * .42); rotW(this.neck, lat, this.crouch * .34 + this.lookPitch * .3 + (o.neck || 0)); this.neck.updateMatrixWorld(true); rotW(this.head, up, this.lookYaw * .34); rotW(this.head, lat, this.lookPitch * .6 - this.crouch * .30 + (o.head || 0));
    rotW(this.jaw, lat, this.jawOpen * .62 - (a ? 0 : .10 * (1 - Math.min(1, this.jawOpen * 5))));
    const tw = v > S.trot ? .10 : .20, ts = v > S.trot ? 5 : 1.25, hunt = this.crouch > .5 ? 1 : 0; const rn = smooth(S.walk, S.run * .7, v), eat = W.eat, base = S.tail < .6 ? [-.75, -.7, -.6, -.5] : [-1.12, -.92, -.42, .22], fast = [-.30, -.16, .02, .16];
    this.tail.forEach((b, i) => {
      b.parent.updateMatrixWorld(true); const sw = Math.sin(this.t * ts - i * .8) * tw * (.3 + i * .5) + this.lean * -1.1 + hunt * (i > 1 ? Math.sin(this.t * 6.5) * .3 * smooth(.2, .9, Math.sin(this.t * .8)) : 0), p = lerp(base[i], fast[i], clamp(rn + (air ? .8 : 0), 0, 1)) - this.nP * .8 + Math.sin(this.t * ts * .8 - i) * .05 + hunt * .12 * (3 - i) + eat * .15;
      const ax = _c.copy(this.tail[Math.min(i + 1, 3)].position).normalize(); b.getWorldQuaternion(_q); ax.applyQuaternion(_q); const h = this.yaw + Math.PI + sw; _e.set(Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)); _q2.setFromUnitVectors(ax, _e); b.parent.getWorldQuaternion(_q); _q3.copy(_q).invert().multiply(_q2).multiply(_q); b.quaternion.premultiply(_q3);
    });
    if ((this.nextBlink -= dt) < 0) { this.blink = 1; this.nextBlink = 1.5 + Math.random() * 4; } this.blink = Math.max(0, this.blink - dt * 7); if (this.blink > 0) for (const b of this.lids) rotW(b, lat, Math.sin(this.blink * Math.PI) * .55);
    // plant paws on the ground
    const ik = air || a && (a.k === 'attack' && a.from + a.t < .45) ? 0 : 1; this.ik = damp(this.ik ?? 1, ik, 12, dt); g.updateMatrixWorld(true); const sn = Math.sin(this.nP);
    if (this.ik > .02) for (const l of this.legs) { const e = l.b[3].getWorldPosition(_e), rel = (e.x - this.pos.x) * sy + (e.z - this.pos.z) * cy, plane = this.pos.y + this.pitch.position.y - rel * Math.tan(this.nP), gd = ter.height(e.x, e.z), tgt = lerp(clamp(gd - plane, -.10 * S.size, .30 * S.size), clamp(gd + .075 * S.size - e.y, -.25 * S.size, .34 * S.size), W.idle * W.idle); l.off = damp(l.off, tgt, 22, dt); this.ikLeg(l, l.off * this.ik); }
    // which paws are pressed into the snow
    for (const l of this.legs) { const e = l.b[3].getWorldPosition(l.w ||= V()), h = e.y - ter.height(e.x, e.z); const d = !air && h < .115 * S.size; l.step = d && !l.down; l.down = d || (l.down && h < .15 * S.size); l.h = h; }
    this.mats.uSway.value = v * .12;
  }
  ikLeg(l, dy) {
    if (Math.abs(dy) < .002) return; const [A, B, C] = l.b; const a = A.getWorldPosition(_a), b = B.getWorldPosition(_b), c = C.getWorldPosition(_c), t = _d.copy(c); t.y += dy; C.getWorldQuaternion(this._cq ||= Q());
    const L1 = a.distanceTo(b), L2 = b.distanceTo(c), mx = (L1 + L2) * .998; let at = t.clone().sub(a), D = at.length(); if (D > mx) { D = mx; at.setLength(D); t.copy(a).add(at); } if (D < Math.abs(L1 - L2) * 1.05 + .01) return;
    const axis = b.clone().sub(a).cross(c.clone().sub(b)); if (axis.lengthSq() < 1e-9) return; axis.normalize(); const cur = Math.acos(clamp(b.clone().sub(a).normalize().dot(c.clone().sub(b).normalize()), -1, 1)), want = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
    rotW(B, axis, want - cur); B.updateMatrixWorld(true); C.getWorldPosition(_c); const f = _c.sub(a).normalize(), to = t.sub(a).normalize(); _q2.setFromUnitVectors(f, to); A.parent.getWorldQuaternion(_q); _q3.copy(_q).invert().multiply(_q2).multiply(_q); A.quaternion.premultiply(_q3); A.updateMatrixWorld(true);
    C.parent.getWorldQuaternion(_q).invert(); C.quaternion.copy(_q.multiply(this._cq)); C.updateMatrixWorld(true);
  }
  play(k, from = 0, to, s = 1, loop = false, f = 9) { this.over = { k, from, to, s, t: 0, loop, f, done: false }; }
  stop() { this.over = null; }
  mouth(v = V()) { return this.jaw.getWorldPosition(v); }
}

// ---------- prey ----------
export const PREY = {
  elk: { file: 'elk', name: 'אייל קורא', size: 1.02, food: 75, run: 12.2, walk: 1.2, big: 1.0, herd: [2, 4], sense: 1.0, r: .55, fur: 1.0, shells: 10, pts: 120, voice: .7 },
  doe: { file: 'doe', name: 'איילה', size: .78, food: 50, run: 13.4, walk: 1.1, big: .35, herd: [3, 5], fall: -1, sense: 1.15, r: .42, fur: .8, shells: 10, pts: 80, voice: 1.2 },
  bighorn: { file: 'bighorn', name: 'כבש הרים', size: .74, food: 55, run: 12.0, walk: 1.0, big: .55, herd: [3, 6], sense: 1.1, r: .42, fur: 1.15, shells: 10, pts: 90, voice: .95 },
  hare: { file: 'hare', name: 'ארנב שלג', size: .24, food: 22, run: 13.0, walk: 1.0, big: 0, herd: [1, 2], sense: 1.0, r: .2, fur: 1.1, shells: 12, pts: 40, voice: 2.4 },
};
export class PreyFactory {
  constructor(gltfs, strand, q) { this.g = gltfs; this.strand = strand; this.q = q; this.m = {}; }
  make(kind) {
    const P = PREY[kind], g = this.g[kind], root = clone(g.scene), o = new T.Group(); root.scale.multiplyScalar(P.size); o.add(root); const M = this.m[kind] ||= {}, shells = [], list = []; root.traverse(x => { if (x.isMesh) list.push(x); });
    const n = Math.max(5, Math.round(P.shells * this.q.preyShells));
    for (const x of list) {
      x.castShadow = x.receiveShadow = true; x.frustumCulled = false; const key = x.material.name;
      if (x.geometry.attributes._fur) { const f = M[key] ||= furMaterials(x.material.map, this.strand, { len: P.fur * P.size ** .3, rep: kind === 'hare' ? 5 : 9, shells: n, normal: x.material.normalMap }); x.material = f.skin; if (this.q.preyShells > 0) shells.push(addShells(x, f.shell, n)); }
      else { if (!M[key]) { M[key] = patch(x.material.clone(), { key: 'prey' }); } x.material = M[key]; }
    }
    return new Prey(kind, P, o, root, g.animations, shells);
  }
}
let UID = 0;
export class Prey {
  constructor(kind, P, group, root, clips, shells) {
    this.id = UID++; this.root = root; this.kind = kind; this.P = P; this.group = group; this.shells = shells; this.pos = V(); this.yaw = Math.random() * 6.28; this.sp = 0; this.state = 'graze'; this.t = Math.random() * 10; this.timer = Math.random() * 4; this.sus = 0; this.fear = 0; this.nP = 0; this.home = V(); this.goal = null; this.dead = false; this.vis = true;
    const mx = this.mx = new T.AnimationMixer(root), f = r => clips.find(c => r.test(c.name)), A = this.A = {}; const hare = kind === 'hare';
    const def = hare ? { idle: /Idle/, eat: /Idle/, walk: /walk/, run: /run/ } : { idle: /^Stand_Breathing/, eat: /^Stand_Eating/, walk: /^Walk$/, trot: /^Trot$/, run: /^Sprint$/, die: /^Death_Stand/, hit: /^Hit_Stand/ };
    for (const k in def) { const c = f(def[k]).clone(); c.name = k; const a = A[k] = mx.clipAction(c); a.play(); a.setEffectiveWeight(k === 'eat' ? 1 : 0); a.time = Math.random() * a.getClip().duration; if (k === 'die') { a.setLoop(T.LoopOnce); a.clampWhenFinished = true; a.paused = true; a.time = 0; } }
    this.w = Object.fromEntries(Object.keys(A).map(k => [k, k === 'eat' ? 1 : 0])); this.cur = 'eat'; this.legsT = 0; this.roll = 0;
  }
  place(x, z, ter) { this.pos.set(x, ter.height(x, z), z); this.home.copy(this.pos); }
  kill() { this.dead = true; this.state = 'dead'; this.sp = 0; this.deadT = 0; if (this.A.die) { this.A.die.reset(); this.A.die.paused = false; this.A.die.play(); this.w.die = 0; } }
  body(v = V()) { if (!this.sb) { this.sb = null; this.root.traverse(b => { if (!this.sb && b.isBone && /RigSpine1_/.test(b.name)) this.sb = b; }); } return this.sb ? this.sb.getWorldPosition(v) : v.copy(this.pos); }
  center(v = V()) { return v.copy(this.pos).setY(this.pos.y + (this.kind === 'hare' ? .2 : 1.0) * (this.kind === 'hare' ? 1 : this.P.size)); }
  update(dt, ter, flora, cam) {
    const P = this.P, d = Math.hypot(this.pos.x - cam.x, this.pos.z - cam.z); this.camD = d; const near = d < 260; this.group.visible = near && this.vis; this.t += dt; for (const s of this.shells) s.visible = d < 38;
    if (!this.dead) {
      if (this.sp > .01) {
        let nx = this.pos.x + Math.sin(this.yaw) * this.sp * dt, nz = this.pos.z + Math.cos(this.yaw) * this.sp * dt; this.pos.x = nx; this.pos.z = nz; if (near) flora.collide(this.pos, P.r);
      }
      const h = ter.height(this.pos.x, this.pos.z); if (this.kind === 'hare') { this.hop = this.sp > .3 ? Math.abs(Math.sin(this.legsT)) * .06 * Math.min(1, this.sp / 5) : 0; } this.pos.y = h;
    } else { this.deadT += dt; if (this.kind === 'hare') this.roll = damp(this.roll, 1.5, 7, dt); }
    if (!near) return;
    const want = this.dead ? (this.A.die ? 'die' : 'idle') : this.state === 'held' ? (this.A.hit ? 'hit' : 'run') : this.sp > (this.A.trot ? 4.2 : 2.2) ? 'run' : this.sp > 2 && this.A.trot ? 'trot' : this.sp > .15 ? 'walk' : this.state === 'graze' && this.sus < .3 ? 'eat' : 'idle';
    let s = 0; for (const k in this.w) { this.w[k] = damp(this.w[k], k === want ? 1 : 0, this.dead ? 14 : 8, dt); s += this.w[k]; } for (const k in this.A) this.A[k].setEffectiveWeight(this.w[k] / s);
    if (this.kind === 'hare') { this.A.run.timeScale = Math.max(1.2, this.sp * .42); this.A.walk.timeScale = 1.5; this.legsT += dt * (6 + this.sp); if (this.dead) this.A.idle.timeScale = 0; } else { this.A.walk.timeScale = this.sp / (1.35 * P.size); this.A.trot.timeScale = this.sp / (3.4 * P.size); this.A.run.timeScale = clamp(this.sp / (13 * P.size), .5, 1.6); }
    this.mx.update(dt); const g = this.group; g.position.copy(this.pos); if (this.hop) g.position.y += this.hop;
    const L = .55 * P.size, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), hf = ter.height(this.pos.x + sy * L, this.pos.z + cy * L), hb = ter.height(this.pos.x - sy * L, this.pos.z - cy * L); this.nP = damp(this.nP, clamp(-Math.atan2(hf - hb, 2 * L), -.6, .6), 9, dt); let lie = 0; if (this.dead && this.A.die) { const F = P.fall || 1, w = 1.3 * P.size, X = this.pos.x + cy * w * F, Z = this.pos.z - sy * w * F; lie = F * Math.atan2(ter.height(X, Z) - this.pos.y, w) * smooth(0, 1, this.deadT); }
    g.rotation.set(this.nP, this.yaw, this.roll + lie, 'YXZ'); g.position.y += Math.min(0, (hf + hb) / 2 - this.pos.y) * .6 - .02 + (this.roll ? .07 * this.roll : 0);
    // sink quietly into the snow long after death
    if (this.dead && this.gone > 0) g.position.y -= this.gone * .8;
  }
}
