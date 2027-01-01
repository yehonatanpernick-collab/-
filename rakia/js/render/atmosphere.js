// Physically based sky: transmittance, multiple scattering, sky-view and aerial-perspective tables (after Hillaire 2020).
import * as THREE from 'three';
import { Pass, rt, U, u, pick } from '../core.js';
import { CONST, ATM, ATM_LUT, SKYVIEW, SKY } from './glsl.js';

const MARCH = `
uniform vec3 uSunE, uMoonE, uMoon;
// single + multiple scattering along a ray; p0 height km, d direction (y up), up to tmax km
void scatter(float h0,vec3 d,float tmax,int N,float jit,out vec3 L,out vec3 T){
  float r0=RG+h0; L=vec3(0.); T=vec3(1.); float c=dot(d,uSun),cm=dot(d,uMoon); float pR=phR(c),pM=phM(c),pRm=phR(cm),pMm=phM(cm); float prev=0.;
  for(int i=0;i<N;i++){ float t1=(float(i)+1.)/float(N); t1=t1*t1*tmax; float dt=t1-prev; float t=prev+dt*jit; prev=t1;
    float h=h0+t*d.y+(t*t*(1.-d.y*d.y))/(2.*r0); h=max(h,0.); // local up changes little over the range
    float r=RG+h; float cx=(r0*uSun.y+t*c)/r, cmx=(r0*uMoon.y+t*cm)/r;
    vec3 sR,ext; float sM; medium(h,sR,sM,ext); vec3 sT=exp(-ext*dt);
    vec3 S=uSunE*(sunT(h,cx)*(sR*pR+sM*pM)+multiS(h,cx)*(sR+sM));
    if(uMoonE.x>0.) S+=uMoonE*(sunT(h,cmx)*(sR*pRm+sM*pMm)+multiS(h,cmx)*(sR+sM));
    L+=T*(S-S*sT)/max(ext,vec3(1e-7)); T*=sT; }
}
float rayLen(float h,float mu){ float r=RG+h,rm=r*mu; float g=rm*rm-h*(h+2.*RG); if(mu<0.&&g>=0.) return -rm-sqrt(g); return -rm+sqrt(rm*rm+(RT-r)*(RT+r)); }
`;
export class Atmosphere {
  constructor(r, q) {
    this.r = r;
    u('uAtm', new THREE.Vector4(1, 0.8, 1, 0.3)); u('uSun', new THREE.Vector3(0.3, 0.6, 0.2).normalize()); u('uMoon', new THREE.Vector3(0, 1, 0)); u('uSunE', new THREE.Vector3(3.2, 3.15, 3.05)); u('uMoonE', new THREE.Vector3()); u('uCamKm', 1);
    u('uCamR', [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]); // frustum: forward, right*tan, up*tan
    this.trans = rt(256, 64); this.multi = rt(32, 32); this.sky = rt(192, 108); this.ap = rt(1024, 64, { count: 1 }); this.irr = rt(16, 16);
    u('tTrans', this.trans.texture); u('tMulti', this.multi.texture); u('tSky', this.sky.texture); u('tAP', this.ap.texture); u('tIrr', this.irr.texture); u('uOver', 0); u('uNight', new THREE.Vector3(0.0006, 0.0009, 0.0016));
    this.pTrans = new Pass(CONST + ATM + `in vec2 vUv; out vec4 o; void main(){ vec2 uv=(vUv-vec2(.5/256.,.5/64.))/vec2(255./256.,63./64.); float H=sqrt((RT-RG)*(RT+RG)),rho=H*sat(uv.y); float r=sqrt(rho*rho+RG*RG); float h=rho*rho/(r+RG); float a=RT-r,b=rho+H; float d=a+sat(uv.x)*(b-a); float mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
      vec3 od=vec3(0.); const int N=48; float dt=d/float(N); for(int i=0;i<N;i++){ float t=(float(i)+.5)*dt; float hh=sqrt(r*r+t*t+2.*r*mu*t)-RG; vec3 sR,e; float sM; medium(hh,sR,sM,e); od+=e*dt; } o=vec4(exp(-od),1.); }`, pick('uAtm'));
    this.pMulti = new Pass(CONST + ATM + `uniform sampler2D tTrans; vec3 sunT(float h,float mu){ h=max(h,.0005); float v=smoothstep(-.009,.009,mu-horizonCos(h)); return texture(tTrans,transUV(h,mu)).rgb*v; }
      in vec2 vUv; out vec4 o; void main(){ vec2 uv=sat((vUv-.5/32.)*(32./31.)); float cs=uv.x*2.-1.; vec3 S=vec3(sqrt(max(0.,1.-cs*cs)),cs,0.); float h0=max(.001,uv.y*(RT-RG)); float r0=RG+h0; vec3 L=vec3(0.),F=vec3(0.);
      for(int a=0;a<8;a++)for(int b=0;b<8;b++){ float ph=(float(a)+.5)/8.*2.*PI,ct=1.-2.*(float(b)+.5)/8.,st=sqrt(1.-ct*ct); vec3 d=vec3(st*cos(ph),ct,st*sin(ph)); float rm=r0*d.y; float g=rm*rm-h0*(h0+2.*RG); bool gr=d.y<0.&&g>=0.; float tm=gr?-rm-sqrt(g):-rm+sqrt(rm*rm+(RT-r0)*(RT+r0)); vec3 T=vec3(1.); float dt=tm/20.;
        for(int i=0;i<20;i++){ float t=(float(i)+.5)*dt; vec3 p=vec3(0.,r0,0.)+d*t; float r=length(p); float h=r-RG; vec3 sR,e; float sM; medium(h,sR,sM,e); vec3 sT=exp(-e*dt); vec3 sc=sR+sM; vec3 Ls=sunT(h,dot(p,S)/r)*sc*.0795775; L+=T*(Ls-Ls*sT)/max(e,vec3(1e-7)); F+=T*(sc-sc*sT)/max(e,vec3(1e-7)); T*=sT; }
        if(gr){ vec3 p=vec3(0.,r0,0.)+d*tm; vec3 n=normalize(p); L+=T*sunT(0.,dot(n,S))*max(0.,dot(n,S))*uAtm.w/PI; } }
      L/=64.; F/=64.; o=vec4(L/(1.-F),1.); }`, pick('uAtm', 'tTrans'));
    const common = CONST + ATM + ATM_LUT + SKYVIEW + `uniform vec3 uSun; uniform float uCamKm;` + MARCH;
    const names = ['uAtm', 'tTrans', 'tMulti', 'uSun', 'uCamKm', 'uSunE', 'uMoonE', 'uMoon'];
    this.pSky = new Pass(common + `in vec2 vUv; out vec4 o; uniform vec3 uNight; void main(){ vec2 uv=vec2((vUv.x-.5/192.)/(1.-1./192.),(vUv.y-.5/108.)/(1.-1./108.)); float h=uCamKm,r=RG+h; float b=acos(clamp(sqrt(max(0.,h*(h+2.*RG)))/r,0.,1.)),zh=PI-b; float a; if(uv.y<.5){ float c=1.-2.*uv.y; a=zh*(1.-c*c); } else { float c=uv.y*2.-1.; a=zh+b*c*c; }
      float ca=-(uv.x*uv.x*2.-1.); vec2 sh=normalize(uSun.xz+vec2(1e-5)); vec2 pr=vec2(-sh.y,sh.x); vec2 hz=sh*ca+pr*sqrt(max(0.,1.-ca*ca)); vec3 d=vec3(sin(a)*hz.x,cos(a),sin(a)*hz.y); vec3 L,T; scatter(h,d,rayLen(h,d.y),30,.5,L,T); L+=uNight*(1.-.55*abs(d.y)); o=vec4(L,1.); }`, pick(...names, 'uNight'));
    // aerial perspective atlas: 32x32 screen tiles, 32 depth slices; rgb inscatter (top half) and transmittance (bottom half)
    this.pAP = new Pass(common + `uniform vec3 uCamR[3]; in vec2 vUv; out vec4 o; void main(){ vec2 px=vUv*vec2(1024.,64.); bool tr=px.y<32.; float s=floor(px.x/32.); vec2 uv=vec2((px.x-s*32.-.5)/31.,(mod(px.y,32.)-.5)/31.); vec3 d=normalize(uCamR[0]+uCamR[1]*(uv.x*2.-1.)+uCamR[2]*(uv.y*2.-1.)); float z=(s+1.)/32.; float t=z*z*AP_KM; float g=rayLen(uCamKm,d.y); t=min(t,max(g,.01)*1.02+20.); vec3 L,T; scatter(uCamKm,d,t,int(6.+s*.5),.5,L,T); o=vec4(tr?T:L,1.); }`.replace('AP_KM', '160.'), pick(...names, 'uCamR'));
    this.pIrr = new Pass(CONST + SKYVIEW + SKY + `uniform float uOver; uniform vec3 uGround; in vec2 vUv; out vec4 o; void main(){ vec3 n=octD(sat((vUv-.5/16.)*(16./15.))); vec3 up=abs(n.y)<.99?vec3(0,1,0):vec3(1,0,0); vec3 tx=normalize(cross(up,n)),ty=cross(n,tx); vec3 s=vec3(0.); vec3 zen=skyCol(vec3(0.02,1.,0.02)); for(int i=0;i<12;i++)for(int j=0;j<6;j++){ float ph=(float(i)+.5)/12.*6.2831853,z=sqrt((float(j)+.5)/6.); float r=sqrt(1.-z*z); vec3 d=normalize(tx*cos(ph)*r+ty*sin(ph)*r+n*z); vec3 c; if(d.y>-.02){ c=min(skyCol(normalize(vec3(d.x,max(d.y,.01),d.z))),vec3(6.)); c=mix(c,vec3(luma(c)*1.15),uOver*.8); } else c=uGround; s+=c; } o=vec4(s/72.,1.); }`, pick('tSky', 'uSun', 'uCamKm', 'uOver', 'uGround'));
    u('uGround', new THREE.Vector3(0.1, 0.1, 0.08)); this.dirty = true;
  }
  update() {
    const r = this.r; const key = U.uAtm.value.x + ',' + U.uAtm.value.y + ',' + U.uAtm.value.z;
    if (this.key !== key) { this.key = key; this.pTrans.render(r, this.trans); this.pMulti.render(r, this.multi); }
    this.pSky.render(r, this.sky); this.pAP.render(r, this.ap); this.pIrr.render(r, this.irr);
  }
}
// Aerial perspective lookup used by the composite pass
export const AP_GLSL = `
uniform sampler2D tAP;
void aerial(vec2 uv,float km,out vec3 L,out vec3 T){ float z=sqrt(km/160.)*32.-1.; float w=sat(z+1.); z=clamp(z,0.,31.); float a=floor(z),b=min(a+1.,31.),f=z-a; vec2 q=(.5+sat(uv)*31.)/vec2(1024.,64.); vec2 ua=q+vec2(a/32.,0.),ub=q+vec2(b/32.,0.); T=mix(texture(tAP,ua).rgb,texture(tAP,ub).rgb,f); ua.y+=.5; ub.y+=.5; L=mix(texture(tAP,ua).rgb,texture(tAP,ub).rgb,f); L*=w; T=mix(vec3(1.),T,w); }
`;
// CPU copy of sun transmittance for lights, UI and audio decisions
export function sunTransCPU(hKm, mu, haze) {
  const RG = 6360, RT = 6460, r = RG + Math.max(hKm, 0.001), rm = r * mu, rho2 = (r - RG) * (r + RG);
  const hc = -Math.sqrt(Math.max(rho2, 0)) / r; let v = (mu - hc + 0.009) / 0.018; v = Math.max(0, Math.min(1, v)); v = v * v * (3 - 2 * v); if (v <= 0) return [0, 0, 0];
  const d = -rm + Math.sqrt(Math.max(rm * rm + (RT - r) * (RT + r), 0)), N = 40, o = [0, 0, 0];
  for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, t = (a * a + b * b) / 2 * d, dt = (b * b - a * a) * d; const h = Math.max(0, Math.sqrt(r * r + t * t + 2 * rm * t) - RG); const dR = Math.exp(-h / 8), dM = Math.exp(-h / 1.2) * haze, dO = Math.max(0, 1 - Math.abs(h - 25) / 15); o[0] += (5.802e-3 * dR + 4.44e-3 * dM + 0.65e-3 * dO) * dt; o[1] += (13.558e-3 * dR + 4.44e-3 * dM + 1.881e-3 * dO) * dt; o[2] += (33.1e-3 * dR + 4.44e-3 * dM + 0.085e-3 * dO) * dt; }
  return o.map(x => Math.exp(-x) * v);
}
