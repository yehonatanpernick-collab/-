// Trees: scans and photographed fronds. Near the player they are real branch geometry, further away view-dependent pictures of the same trees, out to the horizon haze.
// Positions come from mapped trees and tree rows (OpenStreetMap), from street sides, and from the satellite tree cover.
import * as T from 'three';
import { KERB, PLACE } from './ground.js';
import { ATM } from './sky.js';
const { clamp } = T.MathUtils;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const CS = 128, pick = (x, z, a, b, n = 60) => hash(x, z + 5) < .68 ? hash(Math.floor(x / n) + a, Math.floor(z / n) + b) : hash(z + 9, x);
// height range in metres, leaf colour, light through the leaves, sway
const SP = {
  jac: { h: [8, 13], c: [.92, 1.02, .8], tr: .6, w: 1 }, sml: { h: [6, 9.5], c: [1, .98, .95], tr: .8, w: 1.2 }, isl: { h: [5, 8], c: [.95, 1, 1], tr: .5, w: .8 },
  fira: { h: [11, 21], c: [.78, .92, .8], tr: .25, w: .6 }, firb: { h: [7, 15], c: [.78, .92, .8], tr: .25, w: .7 }, pina: { h: [9, 17], c: [1.15, 1.25, 1], tr: .25, w: .7 }, bush: { h: [1.1, 2.6], c: [.9, .95, .8], tr: .5, w: .5 },
  date: { h: [7, 11], c: [.8, .9, .72], tr: .5, w: 1.2 }, wash: { h: [10, 17], c: [.95, 1, .85], tr: .5, w: 1.2 }, coco: { h: [9, 15], c: [.95, 1, .8], tr: .7, w: 1.6 }, cyp: { h: [7, 13], c: [.8, .9, .85], tr: .15, w: .5 },
};
// what grows where: s streets, p parks and gardens, w open country; st share of street sides with planted rows, den forest density, dry scattered bushes, top tree line
const MIX = {
  telaviv: { s: { jac: 3, isl: 2.4, sml: 2, wash: 1.1, date: .8 }, p: { jac: 3, isl: 2, sml: 1.4, date: .6, wash: .5 }, w: { isl: 2, jac: 1, sml: .5 }, st: .42, den: .7, c: [.95, .95, .9] },
  jerusalem: { s: { isl: 2, pina: 1.6, cyp: 1.4, sml: 1.5 }, p: { pina: 3, cyp: 1.6, isl: 1.6, sml: .6 }, w: { pina: 3, isl: 1.3, cyp: .9 }, st: .26, den: .6, c: [1, .98, .9], dry: .05 },
  nyc: { s: { jac: 2, sml: 3, isl: .6 }, p: { jac: 4, sml: 2, isl: .8 }, w: { jac: 4, sml: 2, isl: .5 }, st: .4, den: .9, c: [.95, 1, .9] },
  paris: { s: { jac: 3, sml: 3, isl: .5 }, p: { jac: 4, sml: 2, isl: .6 }, w: { jac: 4, sml: 1.5, isl: .5 }, st: .22, den: .9, c: [.9, 1, .85] },
  london: { s: { jac: 3, sml: 2.5, isl: .7 }, p: { jac: 4, sml: 1.6, isl: .8 }, w: { jac: 4, sml: 1.5, isl: .5 }, st: .2, den: .85, c: [.88, 1, .85] },
  dubai: { s: { date: 5, wash: 1, isl: .9 }, p: { date: 4, isl: 2, wash: .7 }, w: { isl: 1, date: 1 }, st: .34, den: .5, c: [1, .98, .88] },
  tokyo: { s: { sml: 3, jac: 1.6, pina: .5 }, p: { jac: 3, sml: 2, pina: 1.4 }, w: { jac: 3, pina: 1.4, sml: 1 }, st: .24, den: .9, c: [.92, 1, .9] },
  rio: { s: { jac: 2, isl: 1.8, coco: 1.5, wash: .7 }, p: { jac: 3, coco: 1.8, isl: 2, wash: .5 }, w: { jac: 5, isl: 2, coco: .4 }, st: .32, den: 1, c: [.85, 1.05, .8] },
  alps: { s: { firb: 1, fira: 1 }, p: { fira: 1.2, firb: 1 }, w: { fira: 1.3, firb: 1 }, st: 0, den: .95, c: [1, 1, 1], top: 2250 },
  canyon: { s: { pina: 1 }, p: { pina: 1 }, w: { pina: 1, bush: 1.7 }, st: 0, den: .5, c: [1, .98, .92], dry: .1 },
};

const COM = `attribute vec4 ia,ib;uniform float tm,H0;uniform vec3 cp;uniform vec4 nr;
  mat3 yaw(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}`;
const IGN = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
const NEARV = `attribute vec4 kd;attribute float a9;varying vec2 vT;varying vec3 vO,vC;flat varying int vK;varying float vA,vF;uniform float sway;`;
const NEARP = `float fl=kd.y/255.,ph=kd.z*.0246+ib.x*5.;vec3 q9=position*ia.w;float sw=sway*ia.w;
  q9.xz+=(vec2(sin(tm*1.15+ph*.3+ia.x*.07),cos(tm*.93+ph*.3+ia.z*.07))*.5*fl+vec2(sin(tm*2.9+ph),cos(tm*3.3+ph*1.7))*.28*(kd.x<.5?fl:0.))*fl*.16*sw;q9.y+=sin(tm*2.3+ph)*fl*fl*(kd.x<.5?.05:0.)*sw;
  vec3 transformed=yaw(ib.x)*q9+ia.xyz;vT=uv;vO=position;vK=int(kd.x+.5);`;
const LEAF = `uniform sampler2D at;uniform float atS,bs;vec4 leaf(vec2 T9,vec3 O9,int K9,vec3 n9){if(K9==0){vec4 c=texture2D(at,T9);float l=log2(max(length(dFdx(T9)),length(dFdy(T9)))*atS+1e-5);c.a*=1.+max(0.,l)*.3;return c;}
  vec2 w=K9==3?(abs(n9.x)>abs(n9.z)?O9.zy:O9.xy)*bs:T9;return vec4(textureGrad(at,(K9==1?vec2(.5,.75):vec2(.75,.75))+(.01+fract(w)*.98)*.25,dFdx(w)*.25,dFdy(w)*.25).rgb,1.);}`;
// 8x8 pictures on a hemisphere of view directions; the three nearest are blended
const FAR = `uniform vec4 qz;varying vec2 v0,v1,v2;flat varying vec2 f0,f1,f2;flat varying vec3 vw9;varying vec3 vC;varying float vF;flat varying vec2 vY;
  vec3 hemi(vec2 f){vec2 g=f/7.*2.-1.;float x=(g.x+g.y)*.5,z=(g.x-g.y)*.5;return normalize(vec3(x,1.-abs(x)-abs(z),z)+vec3(0.,1e-5,0.));}
  void basis(vec3 d,out vec3 r,out vec3 u){r=normalize(cross(abs(d.y)>.999?vec3(0.,0.,-1.):vec3(0.,1.,0.),d));u=cross(d,r);}
  vec2 on(vec2 f,vec3 q){vec3 r,u;basis(hemi(f),r,u);return vec2(dot(q,r),dot(q,u))/qz.w*.5+.5;}
  vec3 pic(vec3 dir,float s,float a){vec3 v=dir*yaw(a);v.y=max(v.y,.0);v=normalize(v+vec3(0.,1e-4,0.));vec3 r,u;basis(v,r,u);vec3 q=r*position.x*qz.x+u*position.y*qz.y;
    vec2 o=v.xz/(abs(v.x)+v.y+abs(v.z)),g=clamp(vec2(o.x+o.y,o.x-o.y)*.5+.5,0.,1.)*7.;vec2 i=min(floor(g),vec2(6.)),e=g-i;f0=i;f1=i+1.;f2=e.x>e.y?i+vec2(1.,0.):i+vec2(0.,1.);vw9=vec3(1.-max(e.x,e.y),min(e.x,e.y),abs(e.x-e.y));v0=on(f0,q);v1=on(f1,q);v2=on(f2,q);return yaw(a)*(q*s);}`;
const PICT = `uniform sampler2D sp;varying vec2 v0,v1,v2;flat varying vec2 f0,f1,f2;flat varying vec3 vw9;vec4 fr9(vec2 u,vec2 f){vec2 e=step(abs(u-.5),vec2(.497));vec4 c=texture2D(sp,(f+clamp(u,.003,.997))*.125);c.a*=e.x*e.y;return c;}`;

async function load(u) { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r; }
async function webp(u, srgb, w, A) { const o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; let b = await createImageBitmap(await (await load(u)).blob(), o); if (w && b.width > w) b = await createImageBitmap(b, { ...o, resizeWidth: w, resizeHeight: b.height * w / b.width | 0, resizeQuality: 'high' });
  const t = new T.Texture(b); if (srgb) t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = A; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
async function species(n, Q, A) {
  const [b, a, s, m] = await Promise.all([load(`trees/${n}.bin`).then(r => r.arrayBuffer()), webp(`trees/${n}_a.webp`, true, Q.ta, A), webp(`trees/${n}_s.webp`, true, Q.ta < 1024 ? 768 : 0, 2), webp(`trees/${n}_n.webp`, false, 0, 1)]);
  const l = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))), nv = J.nv; let o = 4 + l; const p = new Uint16Array(b, o, nv * 3); o += nv * 6 + (4 - nv * 6 % 4) % 4; const N = new Int8Array(b, o, nv * 4); o += nv * 4; const u = new Uint16Array(b, o, nv * 2); o += nv * 4; const k = new Uint8Array(b, o, nv * 4); o += nv * 4; const I = new Uint16Array(b, o, J.ni);
  const P = new Float32Array(nv * 3), U = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { for (let q = 0; q < 3; q++) P[i * 3 + q] = J.mn[q] + p[i * 3 + q] / 65535 * J.sz[q]; for (let q = 0; q < 2; q++) U[i * 2 + q] = J.u0[q] + u[i * 2 + q] / 65535 * J.us[q]; }
  return { n, J, a, s, m, P, N, U, k, I, rad: Math.max(J.sz[0], J.sz[2]) * .5, ...SP[n] };
}

export class Trees {
  constructor(W, scene, Q, r) { Object.assign(this, { W, Q, g: new T.Group(), L: [], cells: new Map(), q: [], M: MIX[W.id], D0: 800, ver: 0 }); scene.add(this.g); W.trees = this; W.trunks = new Map(); this.nr = { value: new T.Vector4(Q.tr, Q.tr * .22, Q.tR, 800) }; this.cp = { value: new T.Vector3() }; this.sun = { value: ATM.atmSun.value }; this.ready = Q.tf ? this.init(r).catch(e => console.warn('trees', e)) : Promise.resolve(); }
  async init(r) {
    const W = this.W, names = [...new Set(['s', 'p', 'w'].flatMap(c => Object.keys(this.M[c])))], A = Math.min(8, r.capabilities.getMaxAnisotropy()); const [pts, ...S] = await Promise.all([load(`worlds/${W.id}/trees.bin`).then(x => x.arrayBuffer()).catch(() => null), ...names.map(n => species(n, this.Q, A))]); if (this.dead) return;
    if (pts) { const c = new Uint32Array(pts, 0, 1600), o = this.po = new Uint32Array(1601); for (let i = 0; i < 1600; i++) o[i + 1] = o[i] + c[i]; this.pd = new Uint8Array(pts, 6400); }
    const quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]; this.Sx = {};
    for (const s of S) { const i = this.L.length; this.Sx[s.n] = i; const mk = (N, f) => { const b = new T.InstancedInterleavedBuffer(new Float32Array(N * 8), 8); b.setUsage(T.DynamicDrawUsage); const g = new T.InstancedBufferGeometry(); f(g); g.setAttribute('ia', new T.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('ib', new T.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; return [g, b]; };
      const [gn, bn] = mk(Math.ceil(this.Q.tn * .75) + 4, g => { g.setAttribute('position', new T.BufferAttribute(s.P, 3)); const nb = new T.InterleavedBuffer(s.N, 4); g.setAttribute('normal', new T.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('a9', new T.InterleavedBufferAttribute(nb, 1, 3, true)); g.setAttribute('uv', new T.BufferAttribute(s.U, 2)); g.setAttribute('kd', new T.BufferAttribute(s.k, 4)); g.setIndex(new T.BufferAttribute(s.I, 1)); });
      const [gf, bf] = mk(Math.ceil(this.Q.tf * (names.length > 3 ? .6 : .75)), g => { g.setAttribute('position', new T.Float32BufferAttribute(quad, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(quad.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); });
      const U = { tm: W.time, cp: this.cp, nr: this.nr, H0: { value: s.J.H }, at: { value: s.a }, atS: { value: s.a.image.width }, bs: { value: 8 / s.J.H }, sway: { value: s.w / (s.J.H / 10) }, sp: { value: s.s }, sn: { value: s.m }, sun9: this.sun, tint: { value: new T.Vector3(...s.c.map((v, i) => v * this.M.c[i])) }, trl: { value: s.tr }, rd9: { value: s.rad }, qz: { value: new T.Vector4(s.J.q[0] * s.J.r * 1.02, s.J.q[1] * s.J.r * 1.02, 0, s.J.r * 1.02) } };
      const near = new T.Mesh(gn, this.nearMat(U)), far = new T.Mesh(gf, this.farMat(U)); near.customDepthMaterial = this.nearDepth(U); far.customDepthMaterial = this.farDepth(U, false); near.castShadow = near.receiveShadow = far.castShadow = far.receiveShadow = true; near.frustumCulled = far.frustumCulled = false; near.matrixAutoUpdate = far.matrixAutoUpdate = false;
      const e = { s, near, far, bn, bf, n: 0, ns: 0, sh: new T.Mesh(gf, this.farDepth(U, true)) }; e.sh.frustumCulled = false; far.onBeforeShadow = () => { e.keep = gf.instanceCount; gf.instanceCount = Math.min(e.ns, e.keep); }; far.onAfterShadow = () => { gf.instanceCount = e.keep; }; this.g.add(near, far); this.L.push(e); }
    const tot = c => { const o = Object.entries(this.M[c]).map(([n, w]) => [this.Sx[n], w]), s = o.reduce((a, b) => a + b[1], 0); let t = 0; return o.map(([i, w]) => [t += w / s, i]); }; this.pickT = { s: tot('s'), p: tot('p'), w: tot('w') }; this.ok = true;
  }
  // ---------------------------------------------------------------- materials
  nearMat(U) {
    const m = new T.MeshStandardMaterial({ roughness: .72, side: T.DoubleSide, alphaToCoverage: true }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COM + NEARV).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=yaw(ib.x)*normal.xyz;').replace('#include <begin_vertex>', NEARP + 'vA=max(a9,0.);vC=vec3(1.+(ib.z-.5)*.5,1.+(ib.z-.5)*.34,1.+(ib.w-.5)*.5)*(.86+.28*ib.w);float d9=distance(ia.xyz+vec3(0.,H0*ia.w*.4,0.),cp);vF=smoothstep(nr.x-nr.y,nr.x,d9);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;varying vec3 vO,vC;flat varying int vK;varying float vA,vF;uniform vec3 tint;uniform float trl;' + IGN + LEAF)
        .replace('#include <map_fragment>', `if(ign(gl_FragCoord.xy)<vF)discard;vec4 c9=leaf(vT,vO,vK,vNormal);if(vK==0){c9.a=clamp((c9.a-.5)/max(fwidth(c9.a),.001)+.5,0.,1.);if(c9.a<.02)discard;}diffuseColor=vec4(c9.rgb*(vK==0?tint*vC:vec3(1.)),c9.a);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <normal_fragment_maps>', '').replace('#include <lights_fragment_end>', this.leafLight('vK==0?trl:0.', 'mix(.45,1.,smoothstep(.02,.45,vA))', 'mix(.38,1.1,vA)'));
      }; m.customProgramCacheKey = () => 'treeN1'; return m;
  }
  // soft light from behind the leaves, and the shade inside the crown
  leafLight(tr, dir, amb) { return `#include <lights_fragment_end>
    {float t9=${tr},a9=${dir},b9=${amb};
    #if NUM_DIR_LIGHTS>0
    float nl=dot(normal,directLight.direction),vl=max(0.,-dot(geometryViewDir,directLight.direction));reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.1,1.05,.45)*t9*(max(0.,.5-.5*nl)*.16+pow(vl,3.)*.2);
    #endif
    reflectedLight.directDiffuse*=a9*mix(1.,.74,step(.01,t9));reflectedLight.directSpecular*=a9*.25;reflectedLight.indirectDiffuse*=b9;reflectedLight.indirectSpecular*=b9*.45;}`; }
  nearDepth(U) { const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN9;' + COM + NEARV).replace('#include <begin_vertex>', NEARP + 'vN9=normal.xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN9;varying vec2 vT;varying vec3 vO;flat varying int vK;' + LEAF).replace('#include <map_fragment>', 'if(vK==0&&leaf(vT,vO,vK,vN9).a<.45)discard;'); }; m.customProgramCacheKey = () => 'treeND1'; return m; }
  vis() { return 'float d9=distance(c9,cp),k9=nr.w<d9?pow(nr.w/d9,1.5):1.,s9=ia.w*smoothstep(0.,.12,k9*1.12-ib.y)*mix(1.,1.3,1.-k9);if(d9>nr.z*.9)s9*=clamp((nr.z-d9)/(nr.z*.1),0.,1.);'; }
  farMat(U) {
    const m = new T.MeshStandardMaterial({ roughness: .8, alphaToCoverage: true }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 sun9;uniform float rd9;varying float vR9;' + COM + FAR)
        .replace('#include <begin_vertex>', `vec3 c9=ia.xyz+vec3(0.,H0*.5*ia.w,0.);${this.vis()}c9=ia.xyz+vec3(0.,H0*.5*s9,0.);vF=smoothstep(nr.x-nr.y,nr.x,distance(ia.xyz+vec3(0.,H0*ia.w*.4,0.),cp));if(vF<=0.)s9=0.;vec3 transformed=c9+pic(cp-c9,s9,ib.x);vC=vec3(1.+(ib.z-.5)*.5,1.+(ib.z-.5)*.34,1.+(ib.w-.5)*.5)*(.86+.28*ib.w);vY=vec2(cos(ib.x),sin(ib.x));vR9=rd9*s9;`)
        .replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\nworldPosition.xyz+=sun9*rd9*s9*1.3;\n#endif\n#include <shadowmap_vertex>');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;varying float vF,vR9;flat varying vec2 vY;uniform vec3 tint;uniform float trl;uniform sampler2D sn;' + IGN + PICT)
        .replace('#include <map_fragment>', `if(ign(gl_FragCoord.xy)>=vF)discard;vec4 a0=fr9(v0,f0),a1=fr9(v1,f1),a2=fr9(v2,f2);vec3 w9=vw9;float al=a0.a*w9.x+a1.a*w9.y+a2.a*w9.z;if(al<.03)discard;vec3 c9=(a0.rgb*a0.a*w9.x+a1.rgb*a1.a*w9.y+a2.rgb*a2.a*w9.z)/al;
          float lo=log2(max(length(dFdx(v0)),length(dFdy(v0)))*192.+1e-5);al*=1.+max(0.,lo)*.34;al=clamp((al-.4)/max(fwidth(al),.05)+.5,0.,1.);if(al<.02)discard;float lf=step(c9.r*.92,c9.g);diffuseColor=vec4(c9*mix(vec3(1.),tint*vC,lf),al);`)
        .replace('#include <normal_fragment_begin>', `vec2 u9=w9.x>w9.y?(w9.x>w9.z?v0:v2):(w9.y>w9.z?v1:v2),g9=w9.x>w9.y?(w9.x>w9.z?f0:f2):(w9.y>w9.z?f1:f2);vec3 nm=texture2D(sn,(g9+clamp(u9,.01,.99))*.125).rgb;vec3 n9=vec3(nm.r*2.-1.,0.,nm.g*2.-1.);n9.y=sqrt(max(0.,1.-dot(n9,n9)));n9=vec3(vY.x*n9.x+vY.y*n9.z,n9.y,-vY.y*n9.x+vY.x*n9.z);
          vec3 normal=normalize((viewMatrix*vec4(n9,0.)).xyz);vec3 nonPerturbedNormal=normal;`).replace('#include <normal_fragment_maps>', '')
        .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('atmShadow((vec4(vFogV,0.)*viewMatrix).xyz', 'atmShadow((vec4(vFogV,0.)*viewMatrix).xyz+atmSun*vR9*1.3')).replace('#include <lights_fragment_end>', this.leafLight('trl*lf', 'mix(.12,1.,smoothstep(.04,.55,nm.b))', 'mix(.38,1.1,nm.b)'));
      }; m.customProgramCacheKey = () => 'treeF1'; return m;
  }
  // the same pictures seen from the sun: near shadow map for trees without geometry, and the wide shadow map
  farDepth(U, wide) {
    const V = `vec3 c9=ia.xyz+vec3(0.,H0*.5*ia.w,0.);${wide ? 'float s9=ia.w;' : 'float s9=distance(ia.xyz+vec3(0.,H0*ia.w*.4,0.),cp)<nr.x-nr.y*.5?0.:ia.w;'}`, FS = 'vec2 u9=vw9.x>vw9.y?(vw9.x>vw9.z?v0:v2):(vw9.y>vw9.z?v1:v2),g9=vw9.x>vw9.y?(vw9.x>vw9.z?f0:f2):(vw9.y>vw9.z?f1:f2);if(fr9(u9,g9).a<.35)discard;';
    if (wide) return new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, colorWrite: false, vertexShader: `uniform vec3 sun9;${COM}${FAR}void main(){${V}vC=vec3(0.);vF=0.;vY=vec2(0.);gl_Position=projectionMatrix*viewMatrix*vec4(c9+pic(sun9,s9,ib.x),1.);}`, fragmentShader: PICT + `void main(){${FS}gl_FragColor=vec4(1.);}` });
    const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 sun9;' + COM + FAR).replace('#include <begin_vertex>', V + 'vC=vec3(0.);vF=0.;vY=vec2(0.);vec3 transformed=c9+pic(sun9,s9,ib.x);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PICT).replace('#include <map_fragment>', FS); }; m.customProgramCacheKey = () => 'treeFD1'; return m;
  }
  // ---------------------------------------------------------------- placement
  mapped(x0, z0, f) { if (!this.po) return; const IN = this.W.IN, C = 2 * IN / 40, a0 = Math.max(0, Math.floor((x0 + IN) / C)), a1 = Math.min(39, Math.floor((x0 + CS + IN) / C)), b0 = Math.max(0, Math.floor((z0 + IN) / C)), b1 = Math.min(39, Math.floor((z0 + CS + IN) / C)), d = this.pd;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const k = b * 40 + a, X = a * C - IN, Z = b * C - IN; for (let i = this.po[k]; i < this.po[k + 1]; i++) { const v = d[i * 3] | d[i * 3 + 1] << 8 | d[i * 3 + 2] << 16, x = X + ((v & 4095) + .5) / 4096 * C, z = Z + ((v >> 12) + .5) / 4096 * C; if (x >= x0 && x < x0 + CS && z >= z0 && z < z0 + CS) f(x, z, i); } } }
  // distance to the nearest wall, up to m
  wall(x, z, m) { const W = this.W; let d = m; const seen = new Set(); for (const [a, b] of [[-m, -m], [m, -m], [-m, m], [m, m]]) for (const o of W.near(x + a, z + b)) { if (seen.has(o) || x < o.x0 - d || x > o.x1 + d || z < o.z0 - d || z > o.z1 + d) continue; seen.add(o); if (W.inside(o, x, z)) return -1; const p = o.p; for (let j = 0, q = o.n - 1; j < o.n; q = j++) { const ax = p[q * 2], az = p[q * 2 + 1], dx = p[j * 2] - ax, dz = p[j * 2 + 1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z)); } } return d; }
  make(i, j) {
    const W = this.W, M = this.M, x0 = i * CS, z0 = j * CS, SW = PLACE[W.id].sw, wild = W.id === 'alps' || W.id === 'canyon', out = this.L.map(() => []), occ = new Uint8Array(1024), grid = new Uint8Array(CS * CS), B = 48, segs = new Set();
    // roads of this cell drawn into a 1 m grid: 1 pavement, 2 roadway
    for (let a = Math.floor((x0 - 24) / B); a <= Math.floor((x0 + CS + 24) / B); a++) for (let b = Math.floor((z0 - 24) / B); b <= Math.floor((z0 + CS + 24) / B); b++) { const L = W.rcell.get(a * 65536 + b); if (L) for (let q = 0; q < L.length; q += 2) segs.add(L[q] * 4096 + L[q + 1]); }
    const rows = []; for (const s of segs) { const r = W.roads[Math.floor(s / 4096)], k = s % 4096, p = r.p, ax = p[k * 2] - x0, az = p[k * 2 + 1] - z0, dx = p[k * 2 + 2] - p[k * 2], dz = p[k * 2 + 3] - p[k * 2 + 1], l2 = dx * dx + dz * dz || 1, hw = r.w / 2 + (r.c > 7 ? 45 : .5), E = hw + (r.c > 7 ? 0 : SW), u0 = clamp(Math.floor(Math.min(ax, ax + dx) - E), 0, CS), u1 = clamp(Math.ceil(Math.max(ax, ax + dx) + E), 0, CS), v0 = clamp(Math.floor(Math.min(az, az + dz) - E), 0, CS), v1 = clamp(Math.ceil(Math.max(az, az + dz) + E), 0, CS);
      for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) { const o = v * CS + u; if (grid[o] === 2) continue; const qx = u + .5 - ax, qz = v + .5 - az, t = clamp((qx * dx + qz * dz) / l2, 0, 1), d = Math.hypot(qx - dx * t, qz - dz * t); if (d < hw) grid[o] = 2; else if (d < E && r.c < 7) grid[o] = 1; }
      if (r.c > 1 && r.c < 7) rows.push([r, k, Math.sqrt(l2)]); }
    const at = (x, z) => grid[clamp(z - z0 | 0, 0, CS - 1) * CS + clamp(x - x0 | 0, 0, CS - 1)], oc = (x, z) => (clamp((z - z0) / 4 | 0, 0, 31) << 5) + clamp((x - x0) / 4 | 0, 0, 31);
    const put = (x, z, ctx, size, h1, h2, gap) => { const T9 = this.pickT[ctx]; let k = T9[0][1]; for (const [t, q] of T9) { k = q; if (h1 <= t) break; } const S = this.L[k].s; let h = (S.h[0] + (S.h[1] - S.h[0]) * h2) * size, s = h / S.J.H; const wd = W.near(x, z).length || gap ? this.wall(x, z, 7) : 7; if (wd < 1 || W.free?.some(f => Math.hypot(x - f[0], z - f[1]) < f[2])) return; const mx = (wd + 1.1) / S.rad; if (wd < 7 && s > mx) { s = mx; if (s * S.J.H < S.h[0] * .55) return; }
      const y = W.height(x, z); if (M.top && y > M.top - 120 * h2) return; occ[oc(x, z)] = 1; const r1 = hash(x * 1.7, z), r2 = hash(z * 1.3, x); out[k].push(hash(x, z * 1.9), x, y - .04 + (at(x, z) === 1 ? KERB : 0), z, s, r1 * 6.2832, r2, hash(r1 * 91, r2 * 37)); };
    const city = (x, z) => W.maskAt(x, z, 2) > .35;
    this.mapped(x0, z0, (x, z) => { if (at(x, z) === 2) { const n = W.nearRoad(x, z, 26, 6); if (!n) return; const d = n.road.w / 2 + .75, f = n.d > .3 ? 1 : 0; if (!f || d - n.d > 3.4) return; x = n.x + (x - n.x) / n.d * d; z = n.z + (z - n.z) / n.d * d; if (x < x0 || x >= x0 + CS || z < z0 || z >= z0 + CS || at(x, z) === 2) return; } if (W.water(x, z)) return; put(x, z, at(x, z) === 1 || city(x, z) && W.maskAt(x, z, 1) < .5 ? 's' : 'p', 1, pick(x, z, 0, 0), hash(z, x), 1); });
    // planted rows along streets that have no mapped trees
    if (M.st) for (const [r, k, l] of rows) { const p = r.p; let u = 0; for (let q = 0; q < k; q++) u += Math.hypot(p[q * 2 + 2] - p[q * 2], p[q * 2 + 3] - p[q * 2 + 1]); const ax = p[k * 2], az = p[k * 2 + 1], dx = (p[k * 2 + 2] - ax) / l, dz = (p[k * 2 + 3] - az) / l;
      for (let n = Math.ceil((u - 4.25) / 8.5); ; n++) { const s = n * 8.5 + 4.25 - u; if (s > l) break; if (s < 0 || u + s < 11 || u + s > r.len - 11) continue; for (const S of [1, -1]) { const o = S * (r.w / 2 + 1.05), x = ax + dx * s - dz * o, z = az + dz * s + dx * o; if (x < x0 || x >= x0 + CS || z < z0 || z >= z0 + CS || at(x, z) === 2) continue; const c = W.maskAt(x, z, 1); if (hash(r.i, S) > M.st * (r.c < 5 ? 1.5 : .8) * (.55 + 1.6 * c) || hash(x, z) > .86 || !city(x, z)) continue;
        if (occ[oc(x, z)] || occ[oc(x + 4, z)] || occ[oc(x - 4, z)] || occ[oc(x, z + 4)] || occ[oc(x, z - 4)] || W.water(x, z)) continue; put(x, z, 's', .92, hash(z + 9, x) < .1 ? hash(x, z + 2) : hash(r.i, S * 5 + 1), .35 + .4 * hash(x, z + 3), 1); } } }
    // the rest of the tree cover seen by the satellite
    const st = 8; for (let a = 0; a < CS / st; a++) for (let b = 0; b < CS / st; b++) { const gx = i * 16 + a, gz = j * 16 + b, r = hash(gx, gz), x = (gx + .05 + hash(gz, gx) * .9) * st, z = (gz + .05 + hash(gx + 7, gz) * .9) * st, c = W.maskAt(x, z, 1), u = W.maskAt(x, z, 2), clump = .55 + .9 * hash(Math.floor(x / 37), Math.floor(z / 37)), p = c > .08 ? c * M.den * (c > .8 ? 1 : clump) : wild ? 0 : u * .07; let dry = 0; if (r > p) { if (!M.dry || c > .5 || u > .5 || hash(gx + 3, gz) > M.dry * clump) continue; dry = 1; }
      if (at(x, z) || occ[oc(x, z)] || W.water(x, z)) continue; const w = wild || u < .3 && c > .55; put(x, z, w ? 'w' : 'p', (w ? 1.05 : .95) * (dry ? .6 : 1), dry && W.id === 'canyon' ? .99 : hash(gz, gx + 5) < .4 ? hash(Math.floor(x / 90), Math.floor(z / 90)) : hash(gz + 3, gx + 1), hash(gx, gz + 9), 0); }
    // most important first, so a prefix of each list is an evenly thinned wood
    return out.map(a => { const n = a.length / 8, o = [...Array(n).keys()].sort((p, q) => a[p * 8] - a[q * 8]), f = new Float32Array(n * 8); o.forEach((q, i) => { f.set([a[q * 8 + 1], a[q * 8 + 2], a[q * 8 + 3], a[q * 8 + 4], a[q * 8 + 5], (i + .5) / n, a[q * 8 + 6], a[q * 8 + 7]], i * 8); }); return f; });
  }
  // ---------------------------------------------------------------- per frame
  update(cam, f, alt, dt) {
    if (!this.ok) return; const R = this.Q.tR, show = alt < R; this.g.visible = show; if (!show) return; this.cp.value.copy(cam); const x = f.x, z = f.z, jump = !this.c || Math.hypot(this.c[0] - x, this.c[1] - z) > 400, a = this.c; let ring = jump;
    if (jump || Math.hypot(a[0] - x, a[1] - z) > 64) { this.c = [x, z]; ring = true; const n = Math.ceil(R / CS), ci = Math.floor(x / CS), cj = Math.floor(z / CS); this.want = []; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const d = Math.hypot((ci + i + .5) * CS - x, (cj + j + .5) * CS - z); if (d < R + 90) this.want.push([d, ci + i, cj + j, (ci + i) * 65536 + cj + j]); } this.want.sort((p, q) => p[0] - q[0]); this.q = this.want.filter(c => !this.cells.has(c[3])); if (this.cells.size > this.want.length * 1.6) { const keep = new Set(this.want.map(c => c[3])); for (const k of this.cells.keys()) if (!keep.has(k)) this.cells.delete(k); } }
    if (this.q.length) { const t = performance.now(), lim = this.rush || (jump ? 160 : 2.2); let n = 0; while (this.q.length && performance.now() - t < lim) { const c = this.q.shift(); this.cells.set(c[3], this.make(c[1], c[2])); n++; } this.dirty = true; }
    { const ok = !this.q.length || this.q[0][0] > Math.min(1300, R * .7); if (ok && !this.full) this.ver++; this.full = ok; }
    this.ft = (this.ft || 0) + dt; if (ring || this.dirty && this.ft > .3) { this.fill(x, z); this.dirty = false; this.ft = 0; this.nc = null; }
    if (!this.nc || Math.hypot(this.nc[0] - x, this.nc[1] - z) > 8) { this.nc = [x, z]; this.close(x, z); }
    const v = this.nr.value; v.x += (this.nt - v.x) * (jump ? 1 : Math.min(1, dt * 1.5)); v.y = v.x * .22;
  }
  // pictures: whole cells, nearest first, thinned with distance so the total stays within budget
  fill(x, z) { const L = this.L, D = this.D0, far = this.Q.tR; let lim = D, tot; for (let k = 0; k < 5; k++) { tot = 0; for (const c of this.want) { const o = this.cells.get(c[3]); if (!o) continue; const d = Math.max(1, c[0] - 155), q = d < lim ? 1 : Math.min(1, Math.pow(lim / d, 1.5) * 1.12); for (const a of o) tot += a.length / 8 * q; } if (tot <= this.Q.tf) break; lim *= .72; } this.nr.value.w = lim; for (const e of L) e.n = e.ns = 0;
    for (const c of this.want) { const o = this.cells.get(c[3]); if (!o || c[0] > far + 90) continue; const d = Math.max(1, c[0] - 155), q = d < lim ? 1 : Math.min(1, Math.pow(lim / d, 1.5) * 1.12); o.forEach((a, i) => { const e = L[i], n = Math.min(Math.ceil(a.length / 8 * q), e.bf.count - e.n); if (n <= 0) return; e.bf.array.set(n * 8 === a.length ? a : a.subarray(0, n * 8), e.n * 8); e.n += n; if (c[0] < 260) e.ns = e.n; }); }
    for (const e of L) { e.bf.clearUpdateRanges(); e.bf.addUpdateRange(0, e.n * 8); e.bf.needsUpdate = true; e.far.geometry.instanceCount = e.n; } }
  // geometry for the closest ones; their trunks are solid
  close(x, z) { const R = this.Q.tr, N = this.Q.tn, c = [], W = this.W; W.trunks.clear(); for (const w of this.want) { if (w[0] > R + 110) break; const o = this.cells.get(w[3]); if (o) o.forEach((a, k) => { for (let i = 0; i < a.length; i += 8) { const d = Math.hypot(a[i] - x, a[i + 2] - z); if (d < R + 12) c.push([d, k, a, i]); } }); } c.sort((p, q) => p[0] - q[0]); this.nt = c.length > N ? Math.max(18, c[N][0] - 10) : R; const n = this.L.map(() => 0);
    for (let q = 0; q < Math.min(N, c.length); q++) { const [d, k, a, i] = c[q], e = this.L[k]; if (n[k] < e.bn.count) e.bn.array.set(a.subarray(i, i + 8), n[k]++ * 8); else this.nt = Math.min(this.nt, Math.max(18, d - 10)); if (d < 70) { const X = a[i], Z = a[i + 2], key = Math.floor(X / 12) * 65536 + Math.floor(Z / 12), t = e.s.n === 'bush' ? 0 : clamp(a[i + 3] * e.s.J.H * .022, .1, .4); let l = W.trunks.get(key); if (!l) W.trunks.set(key, l = []); if (t) l.push([X, Z, t, a[i + 1]]); } }
    this.L.forEach((e, k) => { e.bn.clearUpdateRanges(); e.bn.addUpdateRange(0, n[k] * 8); e.bn.needsUpdate = true; e.near.geometry.instanceCount = n[k]; e.near.visible = n[k] > 0; }); }
  dispose() { this.dead = true; this.g.removeFromParent(); for (const e of this.L) { for (const m of [e.near, e.far, e.sh]) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); } for (const t of [e.s.a, e.s.s, e.s.m]) { t.dispose(); t.image.close?.(); } } this.W.trees = this.W.trunks = null; }
}
