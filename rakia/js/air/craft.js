// The flown aircraft: loading, materials, moving parts. Drawn in its own multisampled HDR layer over the world.
import * as THREE from 'three';
import { parseGLB } from './glb.js';
import { U, u, pick, HEAD, Pass, rt, clamp, sat, mix, fetchBytes } from '../core.js';
import { CONST, ATM, ATM_LUT, SHADOW, IRR, PBR } from '../render/glsl.js';
import { AP_GLSL } from '../render/atmosphere.js';
import { LIVERY, LIV_LIB, decalTexture, DEC_RECTS } from './livery.js';

const NAMES = ['uAtm', 'tTrans', 'tMulti', 'tAP', 'uSun', 'uMoon', 'uCam', 'tTSh', 'tCSh', 'uCShO', 'uShSlant', 'uClH', 'tShad', 'uShM', 'uShP', 'uShB', 'uShS', 'tIrr', 'tEnv', 'uEnvMip', 'tDepth', 'uNF', 'uCamR', 'tNoise', 'uLights', 'uTime', 'uAirSun', 'uAirMoon', 'uScr', 'uLayer', 'uCabin', 'uAirDim'];
const VERT = HEAD + `in vec3 position; in vec3 normal; in vec2 uv; in vec4 color; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec3 vRp; out vec3 vN; out vec3 vA; out vec3 vAN; out vec2 vUv; out float vAO; out float vZ;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vRp=w.xyz; vN=mat3(modelMatrix)*normal; vA=position; vAN=normal; vUv=uv; vAO=color.r; gl_Position=projectionMatrix*viewMatrix*w; vZ=gl_Position.w; }`;
export const LAYER = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uScr; uniform vec4 uLayer; // uLayer.x: test against the world depth, y: haze, z: cockpit view
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
float worldZ(){ return linZ(textureLod(tDepth,gl_FragCoord.xy*uScr,0.).r); }
`;
const FRAG = HEAD + CONST + ATM + ATM_LUT + AP_GLSL + SHADOW + IRR + PBR + LAYER + `
uniform sampler2D tNoise; uniform vec3 uCam,uSun,uMoon,uAirSun,uAirMoon; uniform float uLights,uTime,uCabin,uAirDim; uniform vec4 uCol; uniform vec4 uM; uniform vec3 uEm; uniform float uSmk;
#ifdef MAP_C
uniform sampler2D tC;
#endif
#ifdef MAP_N
uniform sampler2D tN; uniform float uNs;
#endif
#ifdef MAP_R
uniform sampler2D tR;
#endif
#ifdef MAP_E
uniform sampler2D tE;
#endif
in vec3 vRp; in vec3 vN; in vec3 vA; in vec3 vAN; in vec2 vUv; in float vAO; in float vZ; layout(location=0) out vec4 o;
vec3 gBump;
void grooves(inout Surf s,float k){ s.alb*=1.-.55*k; s.ao*=1.-.5*k; s.rough=mix(s.rough,.7,k*.5); s.coat*=1.-k*.6; }
void rivet(inout Surf s,vec2 p,float pitch){ float f=max(fwidth(p.x),fwidth(p.y)); if(f>.012)return; vec2 q=vec2((fract(p.x/pitch)-.5)*pitch,p.y); float r=length(q); float w=max(f,.0006); float k=smoothstep(.0045+w,.0045-w,r); float e=smoothstep(w,0.,abs(r-.0045)-.0004); s.alb*=1.-.22*e*sat(1.3-f*110.); s.rough+=.05*k; }
#ifdef LIV
${LIV_LIB}
#endif
void main(){
  if(uLayer.x>.5&&vZ>worldZ()*1.0005+.06) discard;
  float dist=length(vRp); vec3 V=-vRp/max(dist,1e-4); vec3 Ng=normalize(vN); if(!gl_FrontFacing) Ng=-Ng; vec3 N=Ng;
  Surf s; s.alb=uCol.rgb; s.metal=uM.x; s.rough=uM.y; s.coat=uM.z; s.ao=vAO; vec3 em=uEm; vec3 tx=vec3(1.); float alpha=uCol.a;
  #ifdef MAP_C
  { vec4 t=texture(tC,vUv); tx=t.rgb; 
  #ifndef LIV
  s.alb*=t.rgb; alpha*=t.a;
  #endif
  }
  #endif
  #ifdef MAP_R
  { vec3 t=texture(tR,vUv).rgb; s.rough*=t.g; s.metal*=t.b; }
  #endif
  #ifdef MAP_E
  em+=texture(tE,vUv).rgb*uM.w;
  #endif
  #ifdef LIV
  { vec3 a=vA,n=normalize(vAN); LIVCODE }
  #endif
  #ifdef MAP_N
  { vec2 t=(texture(tN,vUv).rg*2.-1.)*uNs; vec3 q0=dFdx(vRp),q1=dFdy(vRp); vec2 s0=dFdx(vUv),s1=dFdy(vUv); vec3 a1=cross(q1,Ng),a0=cross(Ng,q0); vec3 T=a1*s0.x+a0*s1.x,B=a1*s0.y+a0*s1.y; float det=max(dot(T,T),dot(B,B)); if(det>0.){ float k=inversesqrt(det); N=normalize(T*(t.x*k)+B*(t.y*k)+Ng); } }
  #endif
  // widen highlights where the normal changes quickly so they do not sparkle
  { vec3 a=dFdx(N),b=dFdy(N); float k=min(.18,.35*(dot(a,a)+dot(b,b))); s.rough=sqrt(sqrt(min(1.,pow(s.rough,4.)+k))); }
  s.N=N; s.Ng=Ng; vec3 wp=vec3(vRp.x,vRp.y+uCam.y,vRp.z)+vec3(uCam.x,0.,uCam.z); float ndl=dot(Ng,uSun); float sh=0.; 
  if(uAirSun.r>1e-5){ sh=uM.y<0.?1.:mix(1.,cloudShadow(wp),.55)*terrShadow(wp); /* some sun always reaches the star of the show */ if(sh>.0) sh*=csm(vRp+Ng*(.012+.0006*dist),sat(ndl)); }
  vec3 c;
  #ifdef GLASS
  { float nv=abs(dot(N,V)); vec3 Nf=dot(N,V)<0.?-N:N; float F=.045+.955*pow5(1.-nv); vec3 R=reflect(-V,Nf); vec3 H=normalize(V+uSun); float nh=sat(dot(Nf,H)); vec3 refl=envSpec(R,.02)*F; refl+=uAirSun*sh*min(ggx(.0025,nh)*.25,2200.)*F; float a=mix(uCol.a,1.,F*.6); vec3 tint=uCol.rgb*(skyIrr(Nf)+uAirSun*sh*.25*abs(ndl)/PI); if(uLayer.z>.5){ refl*=.38; a*=.35; } c=refl+tint*a; alpha=a; }
  #else
  c=pbr(s,V,uSun,uAirSun,sh,uMoon,uAirMoon)*uAirDim; c+=em; 
  
  #ifndef LIV
  c+=s.alb*(1.-s.metal)*uCabin*vec3(1.,.72,.46)*.05*(1.-.5*vAO)*step(.5,uLayer.z);
  #endif

  #ifdef EMGLOW
  c+=EMGLOW;
  #endif
  alpha=1.;
  #endif
  if(uLayer.y>.5&&dist>40.){ vec3 L,T; aerial(gl_FragCoord.xy*uScr,dist*1e-3,L,T); c=c*T+L*alpha; }
  #ifdef FADE
  c*=uSmk; alpha*=uSmk;
  #endif
  o=vec4(c,alpha); }`;
// depth-only material for the shadow maps
export const depthMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: HEAD + `in vec3 position; uniform mat4 modelMatrix,uLVP; void main(){ gl_Position=uLVP*(modelMatrix*vec4(position,1.)); }`, fragmentShader: HEAD + `out vec4 o; void main(){ o=vec4(1.); }`, uniforms: { uLVP: u('uLVP', new THREE.Matrix4()) }, side: THREE.DoubleSide });
export function airMaterial(o) { // o: {col:[r,g,b,a], metal, rough, coat, em:[], tex:{c,n,r,e}, ns, liv, glass, emGain, fade}
  const un = { ...pick(...NAMES), uCol: { value: new THREE.Vector4(...(o.col || [1, 1, 1, 1])) }, uM: { value: new THREE.Vector4(o.metal ?? 0, o.rough ?? 0.5, o.coat ?? 0, o.emGain ?? 1) }, uEm: { value: new THREE.Vector3(...(o.em || [0, 0, 0])) }, uSmk: { value: 1 } }, d = {}, t = o.tex || {};
  for (const [k, n] of [['c', 'C'], ['n', 'N'], ['r', 'R'], ['e', 'E']]) if (t[k]) { d['MAP_' + n] = 1; un['t' + n] = { value: t[k] }; } if (t.n) un.uNs = { value: o.ns ?? 1 };
  let fr = FRAG; if (o.liv) { d.LIV = 1; fr = fr.replace('LIVCODE', LIVERY[o.liv]); un.tDec = { value: o.dec }; un.uDecR = { value: DEC_RECTS }; } if (o.glass) d.GLASS = 1; if (o.fade) d.FADE = 1; if (o.glow) d.EMGLOW = o.glow;
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: fr, uniforms: un, defines: d, side: o.side ?? THREE.DoubleSide, transparent: !!o.glass || !!o.fade, depthWrite: !o.glass, blending: o.glass || o.fade ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  return m;
}
export async function loadCraft(eng, key, spec, base, sizes) {
  const [bytes, info] = await Promise.all([fetchBytes(`${base}air/${key}.glb`, sizes[key] || 0), fetchBytes(`${base}air/${key}.json`, 0)]);
  const g = await parseGLB(bytes); return new Craft(eng, key, spec, g.scene, JSON.parse(new TextDecoder().decode(info)));
}
const V3 = (a) => new THREE.Vector3(...a), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
export class Craft {
  constructor(eng, key, spec, src, info) {
    this.eng = eng; this.key = key; this.spec = spec; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.root = new THREE.Group(); this.scene.add(this.root); this.parts = {}; this.keys = info.keys; this.hinge = {}; this.mats = {}; this.radius = spec.radius; this.gear = 1;
    const dec = decalTexture(eng.r, key); src.updateMatrixWorld(true); const an = Math.min(8, eng.q.aniso);
    src.traverse(o => { if (!o.isMesh) return; let n = o; while (n.parent && n.parent !== src && !info.groups[n.name]) n = n.parent; const gname = info.groups[n.name] ? n.name : 'body'; let p = this.parts[gname]; if (!p) { p = this.parts[gname] = new THREE.Group(); p.name = gname; this.root.add(p); }
      const geo = bake(o.geometry, o.matrixWorld), sm = o.material, mn = sm.name; const gk = /^gear|^k\d/.test(gname) && (spec.mats || {})['gear:' + mn] ? 'gear:' + mn : mn; if (!(gk in this.mats)) this.mats[gk] = this.material(gk, sm, dec, an); const mat = this.mats[gk]; if (!mat) return; const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.name = mn; if (mat.defines.GLASS) m.renderOrder = 10; else m.layers.enable(1); p.add(m); });
    // moving parts rotate about their hinge line
    for (const k in { ...info.cuts, ...spec.hinge }) { const h = (spec.hinge || {})[k] || info.cuts[k]; if (!this.parts[k]) continue; const a = V3(h.a).sub(V3(h.p)).normalize(); this.hinge[k] = { p: V3(h.p), a }; }
    this.prop = 0; this.fx = {}; if (spec.prop) this.addProp(spec.prop); if (spec.burner) this.addBurner(spec.burner); this.set({ ail: 0, elev: 0, rud: 0, flap: 0, gear: 1, brake: 0 });
  }
  material(name, sm, dec, aniso) {
    const o = { col: [sm.color.r, sm.color.g, sm.color.b, sm.opacity], metal: sm.metalness, rough: sm.roughness, coat: 0, tex: { c: sm.map, n: sm.normalMap, r: sm.roughnessMap, e: sm.emissiveMap }, ns: 1 };
    for (const k in o.tex) { const t = o.tex[k]; if (t) { t.anisotropy = aniso; t.colorSpace = k === 'c' || k === 'e' ? THREE.SRGBColorSpace : THREE.NoColorSpace; } }
    const ov = (this.spec.mats || {})[name]; if (ov === null) return null; Object.assign(o, ov || {}); if (ov && ov.tex === 0) o.tex = {}; if (ov && ov.no) for (const c of ov.no) o.tex[c] = null; if (sm.transparent && !(ov && ov.glass === false)) o.glass = true; if (o.liv) o.dec = dec; return airMaterial(o);
  }
  turn(name, ang) { const h = this.hinge[name], g = this.parts[name]; if (!h) return; g.quaternion.setFromAxisAngle(h.a, ang); g.position.copy(h.p).sub(vA.copy(h.p).applyQuaternion(g.quaternion)); }
  // ail/elev/rud: -1..1 (right roll, nose up, nose right), flap 0..1, gear 1 = down
  set(c) {
    const S = this.spec, d = Math.PI / 180, L = S.limits || {}; const ail = (L.ail ?? 20) * d, el = (L.elev ?? 22) * d, rd = (L.rud ?? 24) * d, fl = (L.flap ?? 32) * d, sg = S.sign || {};
    this.turn('ailR', -c.ail * ail * (sg.ail ?? 1)); this.turn('ailL', -c.ail * ail * (sg.ail ?? 1)); // hinge axes point outwards on both sides
    if (this.parts.elev) this.turn('elev', -c.elev * el); this.turn('elevR', c.elev * el * -1); this.turn('elevL', c.elev * el);
    const f0 = (S.flapRest || 0) * d, fa = f0 + c.flap * (fl - f0) - (S.flapRest ? fl * 0 + f0 : 0); const fr = S.flapRest ? -f0 + c.flap * f0 * 1.15 : c.flap * fl; this.turn('flapR', fr); this.turn('flapL', -fr); this.turn('flopR', fr * 0.9); this.turn('flopL', -fr * 0.9);
    if (this.parts.stabR) { const r = (c.ail || 0) * 7 * d, e = c.elev * el; this.turn('stabR', -e - r); this.turn('stabL', e - r); const fp = c.flap * fl, a2 = c.ail * ail; this.turn('flapR', fp - a2); this.turn('flapL', -fp - a2); }
    this.turn('rud', c.rud * rd); this.turn('rudR', c.rud * rd); this.turn('rudL', c.rud * rd);
    this.setGear(c.gear); this.ctl = c;
  }
  setGear(g) { // g: 1 down, 0 up
    this.gear = g; const S = this.spec; if (this.keys.length) { const f = clamp(g, 0, 1) * 12, i = Math.min(11, Math.floor(f)), t = f - i; this.keys.forEach((k, n) => { const p = this.parts['k' + n]; if (!p) return; const a = k[i], b = k[i + 1]; p.position.set(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)); qA.set(a[3], a[4], a[5], a[6]); qB.set(b[3], b[4], b[5], b[6]); p.quaternion.slerpQuaternions(qA, qB, t); }); }
    for (const k in S.gearTurn || {}) { const p = this.parts[k], q = S.gearTurn[k]; if (!p) continue; const s = 1 - g, e = s * s * (3 - 2 * s); vB.set(...q.a).normalize(); p.quaternion.setFromAxisAngle(vB, e * q.ang * Math.PI / 180); vA.set(...q.p); p.position.copy(vA).sub(vB.copy(vA).applyQuaternion(p.quaternion)); p.visible = g > (q.hide ?? 0.03); }
  }
  addProp(o) { const g = new THREE.PlaneGeometry(2, 2); const m = this.disc = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...pick(...NAMES), uB: { value: new THREE.Vector4(o.blades, 0, 0, o.chord / o.r) }, uC: { value: new THREE.Vector3(...o.col) }, uTip: { value: new THREE.Vector3(...(o.tip || [0.8, 0.5, 0.03])) } },
      vertexShader: HEAD + `in vec3 position; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec2 p; out vec3 vRp; out vec3 vN; out float vZ; void main(){ p=position.xy; vec4 w=modelMatrix*vec4(position,1.); vRp=w.xyz; vN=normalize(mat3(modelMatrix)*vec3(0.,0.,1.)); gl_Position=projectionMatrix*viewMatrix*w; vZ=gl_Position.w; }`,
      fragmentShader: HEAD + CONST + IRR + PBR + LAYER + `uniform vec4 uB; uniform vec3 uC,uTip,uSun,uAirSun; in vec2 p; in vec3 vRp; in vec3 vN; in float vZ; out vec4 o; void main(){ float r=length(p); if(r>1.||r<.10) discard; if(uLayer.x>.5&&vZ>worldZ()+.06) discard; float an=atan(p.y,p.x); float n=uB.x; float ch=uB.w*(.55+1.1*r*(1.25-r)); float cov=sat(n*ch/(6.2831853*r)); float g=.5+.5*cos(n*(an-uB.y)+r*.9); g=mix(1.,.35+1.3*pow(g,2.),uB.z); float a=cov*g*smoothstep(1.,.985,r)*1.15; vec3 V=-normalize(vRp); vec3 N=vN; vec3 c=uC*(skyIrr(N)*.5+skyIrr(-N)*.5+uAirSun*.18*(.4+.6*abs(dot(N,uSun)))); float tp=smoothstep(.89,.93,r); c=mix(c,uTip*(skyIrr(vec3(0.,1.,0.))+uAirSun*.22),tp*.8); a*=1.-.55*tp; vec3 T=normalize(cross(N,normalize(vRp-dot(vRp,N)*N+1e-4))); float an2=dot(normalize(V+uSun),normalize(mat3(1.)*N)); c+=uAirSun*.020*pow(sat(1.-abs(an2)),8.)*(.5+.5*g); a=sat(a); if(uLayer.z>.5)a*=.55; o=vec4(c*a,a); }` }); const q = this.discMesh = new THREE.Mesh(g, m); q.position.set(...o.p); q.scale.setScalar(o.r); q.renderOrder = 12; q.frustumCulled = false; q.visible = false; this.root.add(q); this.propO = o; }
  addBurner(o) { // reheat: layered cones with shock diamonds
    const g = new THREE.CylinderGeometry(1, 0.62, 1, 28, 24, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); const m = this.burn = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...pick(...NAMES), uK: { value: 0 } }, vertexShader: HEAD + `in vec3 position; in vec3 normal; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec3 q; out vec3 vRp; out vec3 vN; out float vZ; void main(){ q=position; vec4 w=modelMatrix*vec4(position,1.); vRp=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; vZ=gl_Position.w; }`,
      fragmentShader: HEAD + CONST + LAYER + `uniform sampler2D tNoise; uniform float uK,uTime; in vec3 q; in vec3 vRp; in vec3 vN; in float vZ; out vec4 o; void main(){ if(uLayer.x>.5&&vZ>worldZ()+.06) discard; float z=q.z; float f=abs(dot(normalize(vRp),normalize(vN))); float n=texture(tNoise,vec2(z*.9-uTime*7.,atan(q.y,q.x)*.3)).r; float d=.5+.5*cos(z*26.); d=pow(d,3.)*exp(-z*2.2); float core=pow(f,1.6)*exp(-z*3.2)*(.7+.6*n); vec3 c=mix(vec3(1.,.42,.12),vec3(.45,.5,1.),sat(z*1.6))*core*3.2+vec3(1.,.78,.55)*d*f*3.5; o=vec4(c*uK*smoothstep(1.,.55,z),0.); }` });
    this.burnM = []; for (const s of [1, 0.66]) { const q = new THREE.Mesh(g, m); q.position.set(...o.p); q.scale.set(o.r * s, o.r * s, o.len * (0.7 + 0.5 * (1 - s))); q.renderOrder = 11; q.visible = false; q.frustumCulled = false; this.root.add(q); this.burnM.push(q); } }
  // st: {pos (world), quat, rpm 0..1, prop angle speed, burner 0..1}
  update(st, dt) {
    this.root.position.copy(st.pos).sub(this.eng.pos); this.root.quaternion.copy(st.quat); const p = this.parts.prop, o = this.propO;
    if (p && o) { const rev = st.rpm * o.rps; this.prop = (this.prop + rev * 6.2831853 * dt) % 6.2831853; vA.set(o.p[0], o.p[1], 0); p.quaternion.setFromAxisAngle(vB.set(0, 0, 1), -this.prop); p.position.copy(vA).sub(vB.copy(vA).applyQuaternion(p.quaternion)); const k = sat((rev - 7) / 9); this.disc.uniforms.uB.value.y = -this.prop * 0.21; this.disc.uniforms.uB.value.z = 0.55; this.discMesh.visible = k > 0.01; for (const m of p.children) if (o.fade.includes(m.name)) m.visible = k < 0.5; }
    for (const k of ['fanL', 'fanR']) { const f = this.parts[k], q = (this.spec.fans || {})[k]; if (f && q) { this.prop = (this.prop + (2 + st.rpm * 18) * dt) % 6.2831853; vA.set(q[0], q[1], 0); f.quaternion.setFromAxisAngle(vB.set(0, 0, 1), -this.prop); f.position.copy(vA).sub(vB.copy(vA).applyQuaternion(f.quaternion)); } }
    if (this.burn) { const k = st.burner || 0; this.burn.uniforms.uK.value = k * (0.35 + 0.65 * this.eng.night) * 5; for (const q of this.burnM) { q.visible = k > 0.02; q.scale.z = this.spec.burner.len * (0.5 + 0.5 * k) * (0.96 + 0.08 * Math.random()); } }
    this.root.updateMatrixWorld(true);
  }
  // world position of a point given in the airframe
  point(p, out) { return out.set(...p).applyQuaternion(this.root.quaternion).add(this.root.position); }
  dispose() { this.scene.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const k in this.mats) { const m = this.mats[k]; if (!m) continue; for (const n of ['tC', 'tN', 'tR', 'tE', 'tDec']) m.uniforms[n] && m.uniforms[n].value && m.uniforms[n].value.dispose(); m.dispose(); } }
}
function bake(g, m) { // dequantise into airframe metres
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, A = g.attributes.color, n = P.count, o = new THREE.BufferGeometry(), p = new Float32Array(n * 3), q = new Int8Array(n * 4), t = new Float32Array(n * 2), a = new Uint8Array(n * 4), nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < n; i++) { vA.fromBufferAttribute(P, i).applyMatrix4(m); p[i * 3] = vA.x; p[i * 3 + 1] = vA.y; p[i * 3 + 2] = vA.z; vA.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); q[i * 4] = vA.x * 127; q[i * 4 + 1] = vA.y * 127; q[i * 4 + 2] = vA.z * 127; if (T) { t[i * 2] = T.getX(i); t[i * 2 + 1] = T.getY(i); } a[i * 4] = A ? Math.round(A.getX(i) * 255) : 255; a[i * 4 + 3] = 255; }
  o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.BufferAttribute(q, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(t, 2)); o.setAttribute('color', new THREE.BufferAttribute(a, 4, true)); o.setIndex(g.index.array.length && n < 65536 ? new THREE.BufferAttribute(Uint16Array.from(g.index.array), 1) : g.index.clone()); return o;
}
// The layer itself: everything that must stay crisp in front of the temporally filtered world
export class AirLayer {
  constructor(eng) { this.e = eng; this.craft = null; this.extra = []; u('uAirSun', new THREE.Vector3()); u('uAirMoon', new THREE.Vector3()); u('uScr', new THREE.Vector2(1, 1)); u('uLayer', new THREE.Vector4(1, 1, 0, 0)); u('uCabin', 0); u('uAirDim', 1); this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 40000); this.near = 0.2; this.cockpit = false; }
  resize(w, h, W, H) { this.t && this.t.dispose(); this.t = rt(W, H, { samples: W * H > 1.6e6 && this.e.q.mp < 3 ? 2 : this.e.q.msaa, depth: true }); // so many pixels need fewer samples each
    U.uScr.value.set(1 / W, 1 / H); this.W = W; this.H = H; }
  after(eng, dt, v) {
    const r = eng.r, c = this.cam; if (!this.craft && !this.extra.length) { v.air = null; return; }
    const y = this.craft ? eng.pos.y + this.craft.root.position.y : eng.pos.y, s = eng.sunAt(Math.max(y, 1)); const ic = eng.clouds ? eng.clouds.inS : 0; U.uAirSun.value.set(...s).multiplyScalar(1 - 0.93 * ic); U.uAirMoon.value.copy(U.uMoonE.value).multiplyScalar(1 - 0.9 * ic); U.uAirDim.value = 1 - ic * (0.22 + 0.36 * Math.min(1, U.uClW.value.z * 2)); // inside a cloud no sun reaches the aircraft
    c.fov = v.fov; c.aspect = this.W / this.H; c.near = this.near; c.far = 60000; c.quaternion.copy(v.quat); c.updateProjectionMatrix(); c.updateMatrixWorld(true); U.uLayer.value.set(this.cockpit ? 0 : 1, this.cockpit ? 0 : 1, this.cockpit ? 1 : 0, 0);
    r.setRenderTarget(this.t); r.setClearColor(0x000000, 0); r.clear(true, true, false); if (this.craft) r.render(this.craft.scene, c); for (const x of this.extra) x.draw ? x.draw(r, c, eng, dt) : r.render(x, c); v.air = this.t.texture;
  }
}
