// Fair weather clouds as in most games: cut-outs of photographed cumulus, set out in the sky and turned to the camera. Sharp at any resolution, and light on the phone.
import * as THREE from 'three';
import { Pass, U, u, pick, bitmap, imageTexture, HEAD } from '../core.js';
import { CONST, ATM, ATM_LUT, IRR } from './glsl.js';

// where each cloud lies in the picture: x, y, width, height of a 2048 square
const RECT = [[2,780,758,309],[2,427,629,349],[635,427,937,336],[764,780,553,282],[531,2,1042,365],[1109,1344,253,172],[784,1344,321,186],[1091,1093,236,204],[1617,1093,279,192],[1616,1344,362,112],[1331,1093,282,197],[830,1093,257,206],[1366,1344,246,156],[2,1344,365,189],[371,1344,409,189],[2,2,525,421],[1321,780,393,267],[441,1093,385,225],[2,1093,435,247]];
const CS = 2500, FAR = 46000, MAX = 1600;
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return (hash(i, j, 9) * (1 - s) + hash(i + 1, j, 9) * s) * (1 - t) + (hash(i, j + 1, 9) * (1 - s) + hash(i + 1, j + 1, 9) * s) * t; };
const LIGHT = CONST + ATM + ATM_LUT + IRR + `uniform vec3 uSun,uSunE,uMoon,uMoonE,uGround; uniform vec4 uCl;
vec3 sunC(){ vec3 s=uSunE*sunT((uCl.y+400.)*1e-3,uSun.y); float dusk=1.-smoothstep(.02,.34,uSun.y); return mix(s,vec3(luma(s))*vec3(1.16,.96,.84),.45*dusk); }\n`;
const VS = LIGHT + `in vec3 position; in vec4 iP; in vec4 iR; in vec4 iS; uniform vec3 uCam; uniform mat4 uVP; out vec2 vT; out vec3 vR; out vec3 vSun; out vec3 vAmb; out float vA; out float vY;
void main(){ vec3 c=iP.xyz-uCam; c.y-=dot(c.xz,c.xz)*(.5/EARTH); vec3 f=normalize(c); vec3 up=vec3(0.,1.,0.)-f*f.y+vec3(0.,0.,-.02); up=normalize(up-f*dot(up,f)); vec3 rt=normalize(cross(f,up)); vec3 p=c+rt*position.x*iP.w*.5+up*position.y*iS.x*.5; vR=p; vec2 q=position.xy*.5+.5; vT=iR.xy+vec2(iS.y>.5?1.-q.x:q.x,1.-q.y)*iR.zw; vY=q.y; vA=iS.z; vSun=sunC(); vec3 a=skyIrr(vec3(0.,1.,0.)); vAmb=mix(a,vec3(luma(a)),.35)+uGround*.25; gl_Position=uVP*vec4(p,1.); }`;
const FS = CONST + `uniform sampler2D tPuff,tDepth; uniform vec2 uNF; uniform vec3 uCamR[3]; uniform vec2 uFull; uniform vec3 uSun,uMoon,uMoonE; in vec2 vT; in vec3 vR; in vec3 vSun; in vec3 vAmb; in float vA; in float vY; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ vec4 t=texture(tPuff,vT,-.35); float a=t.a*vA; if(a<.006) discard; float d=length(vR); vec3 rd=vR/d;
  float z=texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r; if(z<1.){ float zn=z*2.-1.; float lin=2.*uNF.x*uNF.y/(uNF.y+uNF.x-zn*(uNF.y-uNF.x)); vec2 n=gl_FragCoord.xy/uFull*2.-1.; float ts=lin*length(uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y); a*=smoothstep(0.,160.,ts-d); if(a<.006) discard; }
  float L=t.r,mu=dot(rd,uSun); float back=smoothstep(.55,1.,mu); // against the sun the body darkens and the thin rim lights up
  vec3 col=vAmb*(.62+.42*L)+vSun*(.03+.44*L*L)*(1.-.45*back)*mix(.78,1.,smoothstep(0.,.55,vY));
  col+=vSun*pow(sat(mu),12.)*(1.-t.a)*.35; col+=uMoonE*(.08+.35*L)*sat(uMoon.y*3.);
  o0=vec4(col*a,a); o1=vec4(d*1e-3*a,0.,0.,a); }`;
const OUT = LIGHT + `uniform sampler2D tA,tB,tDepth; uniform vec2 uNF; uniform vec3 uCamR[3]; uniform float uIn; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ ivec2 fp=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(tA,fp,0),b=texelFetch(tB,fp,0); vec2 n=vUv*2.-1.; float z=texelFetch(tDepth,fp,0).r,zz=400.; if(z<1.){ float zn=z*2.-1.; zz=min(2.*uNF.x*uNF.y/(uNF.y+uNF.x-zn*(uNF.y-uNF.x))*length(uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y)*1e-3,400.); }
  float T=a.a,km=T<.999?b.r/max(1.-T,1e-3):min(zz,60.); vec3 c=a.rgb;
  if(uIn>.002){ vec3 w=skyIrr(vec3(0.,1.,0.))*1.35+sunC()*.24; float k=uIn*.92; c=c*(1.-k)+w*k; T*=1.-k; km=mix(km,.05,k); } // inside a cloud all turns white
  o0=vec4(c,T); o1=vec4(km,zz,1.,T); }`;
// soft round shadows on the ground, away from the sun
const SVS = `precision highp float; in vec3 position; in vec4 iP; in vec4 iS; uniform vec4 uCShO; uniform vec3 uShSlant; out vec2 q; out float vA;
void main(){ vec2 c=iP.xz+uShSlant.xy*iP.y; vec2 p=c+position.xy*iP.w*vec2(.55,.45); q=position.xy; vA=iS.w; gl_Position=vec4((p-uCShO.xy)*uCShO.z*2.,0.,1.); }`;
const SFS = `precision highp float; in vec2 q; in float vA; out vec4 o; void main(){ float s=1.-.66*vA*smoothstep(1.,.35,length(q)); o=vec4(s); }`;

export class Puffs {
  constructor(eng, tex) {
    this.e = eng; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.bP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.bR = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.bS = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); for (const [n, a] of [['iP', this.bP], ['iR', this.bR], ['iS', this.bS]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
    const mk = (vs, fs, uniforms, blend) => { const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: HEAD + fs, uniforms, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, ...blend })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s; };
    const names = ['uAtm', 'tTrans', 'tMulti', 'tIrr', 'uSun', 'uCamKm', 'uSunE', 'uMoon', 'uMoonE', 'uGround', 'uCl', 'uCam', 'uVP', 'tDepth', 'uNF', 'uCamR', 'uFull'];
    this.scene = mk(HEAD + VS, FS, { tPuff: { value: tex }, ...pick(...names) }, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    this.shadow = mk(SVS, SFS, pick('uCShO', 'uShSlant'), { blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
    this.out = new Pass(OUT, { tA: { value: null }, tB: { value: null }, uIn: { value: 0 }, ...pick('uAtm', 'tTrans', 'tMulti', 'tIrr', 'uSun', 'uCamKm', 'uSunE', 'uMoon', 'uMoonE', 'uGround', 'uCl', 'tDepth', 'uNF', 'uCamR') });
    this.cam = new THREE.Camera(); this.list = []; this.inCloud = 0; this.cover = 0;
  }
  // which clouds stand around a point of the drifting field
  field(px, pz, cov) {
    const key = Math.floor(px / CS) + ',' + Math.floor(pz / CS) + ',' + cov; if (key === this.key) return; this.key = key; const L = this.list = [], n = Math.ceil(FAR / CS), ci = Math.floor(px / CS), cj = Math.floor(pz / CS), base = Math.min(0.62, Math.max(0, cov - 0.07) * 0.95);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const r = k => hash(i, j, k), reg = vnoise(i / 5.3, j / 5.3); if (r(1) > base * (0.15 + 1.75 * reg * reg * (3 - 2 * reg))) continue;
      const x = (i + 0.15 + 0.7 * r(2)) * CS, z = (j + 0.15 + 0.7 * r(3)) * CS, s = r(4), W = (520 + 1500 * s * s) * (0.82 + cov * 0.6), pickR = w => { const big = w > 950, a = big ? [0, 1, 2, 3, 4, 15, 16] : [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18]; return a[Math.floor(r(5) * a.length)]; };
      const add = (x, z, w, k, dy, flip) => { const R = RECT[k], h = w * R[3] / R[2]; L.push({ x, z, w, h, dy: dy + h * 0.4, R, flip, a: 0.9 + 0.1 * r(6) }); };
      const k = pickR(W); add(x, z, W, k, r(7) * 160, r(8) > 0.5);
      if (W > 800) { const t = r(9) * 6.283; add(x + Math.cos(t) * W * 0.34, z + Math.sin(t) * W * 0.34, W * 0.55, [5, 6, 7, 8, 10, 11, 14, 17][Math.floor(r(10) * 8)], r(11) * 90, r(12) > 0.5); } // a second body beside the big ones, so they have depth when passed
    }
  }
  update(off, cov) {
    const P = this.e.pos, base = U.uCl.value.y; this.field(P.x + off.x, P.z + off.y, cov); const L = this.list; let inC = 0, near = 0;
    for (const c of L) { const dx = c.x - off.x - P.x, dz = c.z - off.y - P.z, y = base + c.dy; c.d = Math.hypot(dx, y - P.y, dz); if (c.d < c.w) { const e = Math.hypot(dx / (c.w * 0.36), (y - P.y) / (c.h * 0.36), dz / (c.w * 0.36)), k = Math.min(1, Math.max(0, (1.15 - e) / 0.55)); inC = Math.max(inC, k * k * (3 - 2 * k)); } if (Math.hypot(dx, dz) < c.w) near = Math.max(near, 1 - Math.hypot(dx, dz) / c.w); }
    L.sort((a, b) => b.d - a.d); const A = this.bP.array, R = this.bR.array, S = this.bS.array, from = Math.max(0, L.length - MAX); let n = 0;
    for (let i = from; i < L.length; i++) { const c = L[i], o = n * 4, t = Math.min(1, Math.max(0, (c.d - c.w * 0.22) / (c.w * 0.55))), fade = Math.min(1, Math.max(0, (FAR - c.d) / 12000)); if (fade <= 0) continue; A[o] = c.x - off.x; A[o + 1] = base + c.dy; A[o + 2] = c.z - off.y; A[o + 3] = c.w; R[o] = c.R[0] / 2048; R[o + 1] = c.R[1] / 2048; R[o + 2] = c.R[2] / 2048; R[o + 3] = c.R[3] / 2048; S[o] = c.h; S[o + 1] = c.flip ? 1 : 0; S[o + 2] = c.a * fade * t * t * (3 - 2 * t); S[o + 3] = c.a * fade; n++; }
    this.g.instanceCount = n; for (const a of [this.bP, this.bR, this.bS]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    this.inCloud = inC; this.cover = near;
  }
  shadows(r, target) { r.setRenderTarget(target); r.setClearColor(0xffffff, 1); r.clear(true, false, false); r.autoClear = false; r.render(this.shadow, this.cam); r.setClearColor(0x000000, 1); }
  // tmp and out are two targets of the scene's size with two pictures each
  draw(r, tmp, out, inS) { r.setRenderTarget(tmp); r.setClearColor(0x000000, 1); r.clear(true, false, false); r.autoClear = false; r.render(this.scene, this.cam); const f = this.out.uniforms; f.tA.value = tmp.textures[0]; f.tB.value = tmp.textures[1]; f.uIn.value = inS; this.out.render(r, out); U.tCloud.value = out.textures[0]; U.tCloudD.value = out.textures[1]; }
}
export async function loadPuffs(eng, base, sizes) { const b = await bitmap(`${base}tex/clouds.webp`, sizes.clouds), t = imageTexture(eng.r, b, { repeat: false, aniso: 4 }); b.close && b.close(); return new Puffs(eng, t); }
