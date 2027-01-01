// Volumetric clouds: baked 3D noise, low-resolution ray march with temporal reprojection, cloud shadow map, high cirrus.
import * as THREE from 'three';
import { Pass, rt, U, u, pick, HEAD, clamp, smooth, mix } from '../core.js';
import { CONST, ATM, ATM_LUT, IRR, SKYVIEW, SKY, SHADOW } from './glsl.js';

export const CLOUD = `
uniform sampler3D tBase,tDetl; uniform sampler2D tNoise; uniform vec4 uCl; uniform vec4 uClW; // coverage, base m, thickness m, extinction | wind xz, storm, erosion
float covAt(vec2 p){ vec2 q=p+uClW.xy; float a=textureLod(tNoise,q/46000.,0.).r,b=textureLod(tNoise,q/11500.+.3,0.).g; return sat((a*.56+b*.44-(.86-uCl.x*.74))/.24+uClW.z*1.3); }
// p: world position with curvature removed (y = altitude). q: 0 cheap, 1 with detail
vec3 cloudW(vec3 p){ return vec3(p.x+uClW.x,p.y*1.35,p.z+uClW.y); }
// signed fill of the soft body: how far the noise stands above what this height and coverage let through (0.1 is roughly 100 m deep)
float cloudB(vec3 p,float cov){ float y=(p.y-uCl.y)/uCl.z; if(y<=0.||y>=1.||cov<=.001)return 0.; float st=uClW.z; float tp=mix(.24,1.,pow(cov,mix(1.,.55,st))); float pr=smoothstep(0.,.07,y)*smoothstep(tp,tp*mix(.36,.7,st),y); float k=sat(max(cov*1.25,st*1.75))*pr; if(k<.02)return 0.; float b=textureLod(tBase,cloudW(p)/7600.,0.).r; b=max(b,st*1.15*smoothstep(.03,.26,y)); /* a storm deck has no holes */ return max(b-(1.-k),0.); }
float cloudF(float v){ return sat(v/.055)*(.42+.58*sat(v*2.6)); }
// bulges carved out of the body: round on top, ragged underneath
float cloudE(vec3 p,float v,float near){ if(v<=0.)return 0.; float y=(p.y-uCl.y)/uCl.z; vec3 w=cloudW(p)+vec3(0.,-uClW.x*.2,0.); float e=textureLod(tDetl,w/930.,0.).r; e=mix(e,1.-e,sat(y*7.)); v-=e*uClW.w*.72; if(near>0.&&v>0.){ float g=textureLod(tDetl,w.zxy/241.+.37,0.).r; v-=(1.-g)*.085*min(near,1.); if(near>1.&&v>0.)v-=(1.-textureLod(tDetl,w.yzx/79.+.71,0.).r)*.036*(near-1.); } return v<=0.?0.:cloudF(v); }
float cloudD(vec3 p,float cov,bool fine){ float v=cloudB(p,cov); if(v<=0.)return 0.; if(fine)return cloudE(p,v,0.); v-=uClW.w*.38; return v<=0.?0.:cloudF(v); }
float altOf(float y0,float dy,float t){ return y0+t*dy+t*t*(1.-dy*dy)*(.5/EARTH); }
`;
const MARCH = CONST + ATM + ATM_LUT + IRR + SKYVIEW + SKY + SHADOW + CLOUD + `
uniform sampler2D tDepth; uniform vec2 uNF,uJit; uniform vec3 uCamR[3]; uniform vec3 uCam,uSunE,uMoon,uMoonE,uGround; uniform float uFr,uMaxD,uFlash; uniform vec3 uFlashP; uniform vec2 uCirr; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
float shell(float H,float dy,bool far){ float c=(uCam.y-H)*(uCam.y+H+2.*EARTH); float b=(uCam.y+EARTH)*dy; float D=b*b-c; if(D<0.)return -1.; D=sqrt(D); float t0,t1; if(b>0.){ float q=-b-D; t0=q; t1=c/q; } else { float q=-b+D; t1=q; t0=c/q; } return far?t1:t0; }
float hg(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(1.+g2-2.*g*c,1.5); }
float sunTau(vec3 p,vec3 L){ float tau=0.; float s=uCl.z*.010+24.,t=0.; for(int i=0;i<LIGHT;i++){ vec3 q=p+L*(t+s*.5); if(q.y>uCl.y+uCl.z)break; tau+=cloudD(q,covAt(q.xz),i<2)*s; t+=s; s*=2.5; } return tau*uCl.w; }
void main(){ vec2 n=vUv*2.-1.-uJit; vec3 dir=uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y; float dl=length(dir); vec3 rd=dir/dl; float z=textureLod(tDepth,vUv,0.).r; float ts=z>=1.?1e9:linZ(z)*dl; float y0=uCam.y; float lo=uCl.y,hi=uCl.y+uCl.z; float a=0.,b=0.;
  if(y0<lo){ a=shell(lo,rd.y,true); b=shell(hi,rd.y,true); float g=shell(0.,rd.y,false); if(rd.y<0.&&g>0.)b=-1.; } else if(y0<=hi){ float g=shell(lo,rd.y,false); b=(rd.y<0.&&g>0.)?g:shell(hi,rd.y,true); a=0.; } else { a=shell(hi,rd.y,false); float g=shell(lo,rd.y,false); b=(g>0.)?g:shell(hi,rd.y,true); if(a<0.||rd.y>=0.){ a=0.; b=-1.; } }
  b=min(b,min(ts,uMaxD)); vec3 L=vec3(0.); float T=1.; float dist=0.,dw=0.; float c=dot(rd,uSun); float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFr,64.),vec2(.06711056,.00583715))));
  if(b>a){ float len=b-a; float kk=clamp(log(len/1000.),.02,4.4); float ek=exp(kk)-1.; float hS=max(lo,0.)*1e-3; vec3 sT=uSunE*sunT((lo+hi)*.5e-3,uSun.y),sB=uSunE*sunT(lo*1e-3,uSun.y); vec3 mT=uMoonE*sunT(lo*1e-3,uMoon.y); float cm=dot(rd,uMoon); bool day=uSun.y>-.12; vec3 LD=day?uSun:uMoon; float cc=day?c:cm; vec3 up=skyIrr(vec3(0.,1.,0.)),dn=uGround+skyIrr(vec3(1.,0.,0.))*.35; { float q=sat(uClW.z*1.6); up=mix(up,luma(up)*vec3(.50,.55,.60),q); dn=mix(dn,luma(dn)*vec3(.80,.90,1.),q); } // no blue sky gets into a storm

    float ph0=mix(hg(cc,.78),hg(cc,-.22),.28),ph1=mix(hg(cc,.42),hg(cc,-.12),.3),ph2=.0795775; int N=STEPS,zc=0,nf=0; bool fm=false; float df=1./(float(N)*1.1),f=jit*df;
    // wide steps through clear air; at the first touch of a cloud go back one and walk it in short ones, wider again as the budget runs out
    for(int i=0;i<WALK;i++){ if(f>=1.||nf>=N)break; float ef=exp(kk*f),t=a+len*(ef-1.)/ek; vec3 p=uCam+rd*t; p.y=altOf(y0,rd.y,t); float cv=covAt(p.xz),d=cloudB(p,cv);
      if(!fm){ if(d>0.){ fm=true; zc=0; f=max(f-df*.94,f*.5); } else f+=df; continue; }
      float r=mix(FINE,.9,smoothstep(.5,1.,float(nf)/float(N))),sf=df*mix(.75,r,smoothstep(.01,.07,d)); bool body=d>0.; /* the thin fringe that the carving removes anyway is crossed quickly */ d=cloudE(p,d,smoothstep(12000.,6000.,t)+smoothstep(3600.,1500.,t)); f+=sf; if(d<=.003){ if(!body&&++zc>3)fm=false; continue; } zc=0; nf++; float dt=len*kk*ef/ek*sf;
      float y=sat((p.y-lo)/uCl.z); float sg=d*uCl.w; float tau=sunTau(p,LD); vec3 sc=day?mix(sB,sT,y):mT; float pw=1.-.45*exp(-sg*90.)*sat(.5-.5*cc); float ms=ph0*exp(-tau)+.52*ph1*exp(-tau*.32)+.34*ph2*exp(-tau*.085); vec3 S=sc*ms*3.7*pw; S+=(mix(dn,up,smoothstep(0.,.75,y))*(.42+.58*y)*1.05)*(.50+.50*exp(-sg*60.))*mix(1.,.30+.70*y*y,uClW.z); if(uFlash>0.){ vec3 q=p-uFlashP; S+=vec3(.75,.85,1.25)*uFlash*exp(-dot(q,q)/2.2e6); }
      float e=exp(-sg*dt); L+=T*S*(1.-e); dist+=t*T*(1.-e); dw+=T*(1.-e); T*=e; if(T<.012){T=0.;break;} }
  }
  float far=b>a?smoothstep(uMaxD,uMaxD*.72,dw>0.?dist/dw:0.):1.; L*=far; T=mix(1.,T,far); dist=dw>0.?dist/dw:min(ts,60000.);
  // thin ice clouds on a high shell, seen from below or above
  if(uCirr.x>.001&&ts>1e8){ float t=shell(10500.,rd.y,y0<10500.); if(t>0.&&t<260000.){ vec2 q=(uCam.xz+rd.xz*t)+uClW.xy*1.6; vec4 w=textureLod(tNoise,q/61000.,0.); vec2 s=vec2(dot(q,vec2(.94,.34)),dot(q,vec2(-.34,.94))); s+= (w.ba-.5)*9000.; float f=textureLod(tNoise,s/vec2(90000.,17000.),0.).r*.5+textureLod(tNoise,s/vec2(31000.,7100.),0.).g*.3+textureLod(tNoise,s/vec2(9700.,2900.),0.).a*.2; float d=smoothstep(.60-.25*uCirr.x,.92,f*.62+w.r*.5); d*=d*1.3; d*=uCirr.x*smoothstep(260000.,90000.,t); float al=1.-exp(-d*.75/max(abs(rd.y),.12)*.55); vec3 sc=uSunE*sunT(10.5,uSun.y)*(mix(hg(c,.7),hg(c,-.1),.45)*2.1+.09)+skyIrr(vec3(0.,1.,0.))*.7+uMoonE*.1; vec3 ci=sc*al; if(y0<10500.){ L+=T*ci; T*=1.-al; } else { L=ci+L*(1.-al); T*=1.-al; } if(dw<=0.)dist=min(t,90000.); } }
  float vis=1.; if(uSun.y>-.05){ float tm=min(min(ts,dw>0.?dist:1e9),38000.); if(ts>1e8&&dw<=0.)tm=rd.y>0.?min(38000.,(uCl.y+uCl.z*.5)/max(rd.y,.02)):tm; float s=0.,w=0.; for(int i=0;i<SHAFT;i++){ float f=(float(i)+fract(jit*1.7+.31))/float(SHAFT); float t=tm*f*f; vec3 p=uCam+rd*t; p.y=altOf(y0,rd.y,t); float k=(f+.04)*exp(-max(p.y,0.)/1500.-t/30000.); s+=k*terrShadow(p)*cloudShadow(p); w+=k; } vis=s/max(w,1e-6); }
  o0=vec4(min(L,vec3(200.)),T); o1=vec4(dist*1e-3,min(ts*1e-3,400.),vis,T); }`;
const RESOLVE = CONST + `uniform sampler2D tC,tD,tHC,tHD; uniform vec2 uR; uniform vec3 uCamR[3]; uniform vec3 uDCam; uniform mat4 uPrevVP; uniform float uReset,uAl; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
vec4 lg(vec4 c){ return vec4(c.rgb/(1.+luma(c.rgb)),c.a); } vec4 ul(vec4 c){ return vec4(c.rgb/max(1.-luma(c.rgb),.01),c.a); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 c=lg(texelFetch(tC,p,0)),d=texelFetch(tD,p,0); if(uReset>.5){ o0=ul(c); o1=d; return; } vec4 m=vec4(0.),m2=vec4(0.); ivec2 sz=ivec2(uR)-1; float dm=0.,wm=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(p+ivec2(x,y),ivec2(0),sz); vec4 s=lg(texelFetch(tC,q,0)); m+=s; m2+=s*s; vec4 e=texelFetch(tD,q,0); float w=1.001-e.a; dm+=e.r*w; wm+=w; } m/=9.; m2/=9.; vec4 sg=sqrt(max(m2-m*m,vec4(0.))); float km=dm/wm;
  vec2 n=vUv*2.-1.; vec3 rel=normalize(uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y)*km*1000.+uDCam; vec4 pc=uPrevVP*vec4(rel,1.); vec2 uv=pc.xy/pc.w*.5+.5; if(pc.w<=0.||any(greaterThan(abs(uv-.5),vec2(.5)))){ o0=ul(m); o1=d; return; }
  vec4 h=lg(texture(tHC,uv)),hd=texture(tHD,uv); float dz=abs(hd.g-d.g)/max(min(hd.g,d.g),.05); h=clamp(h,m-1.6*sg-.004,m+1.6*sg+.004); float al=max(dz>.25?.5:.07,uAl); o0=ul(mix(h,c,al)); o1=vec4(mix(hd.r,d.r,max(al,.15)),d.g,mix(hd.b,d.b,max(al,.06)),mix(h.a,c.a,al)); }`;
export class Clouds {
  constructor(eng) {
    this.e = eng; const r = eng.r, q = eng.q.cloud; const mk = (n, frag) => { const t = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, format: THREE.RedFormat, type: THREE.UnsignedByteType }); const x = t.texture; x.format = THREE.RedFormat; x.type = THREE.UnsignedByteType; x.minFilter = x.magFilter = THREE.LinearFilter; x.wrapS = x.wrapT = x.wrapR = THREE.RepeatWrapping; x.generateMipmaps = false; const p = new Pass(CONST + `uniform float uZ; in vec2 vUv; out vec4 o;
      vec3 h33(vec3 p,float n){ p=mod(p,n); vec3 q=fract(p*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yxx)*q.zyx); }
      float wor(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; float d=1.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z); vec3 r=g+h33(i+g,n)*.95-f; d=min(d,dot(r,r)); } return 1.-sqrt(d); }
      float gn(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; vec3 w=f*f*f*(f*(f*6.-15.)+10.); float s=0.; for(int k=0;k<8;k++){ vec3 g=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 v=normalize(h33(i+g+17.,n)*2.-1.); vec3 a=mix(1.-w,w,g); s+=dot(v,f-g)*a.x*a.y*a.z; } return s; }
      ${frag}`, { uZ: { value: 0 } }); for (let z = 0; z < n; z++) { p.uniforms.uZ.value = (z + 0.5) / n; r.setRenderTarget(t, z); r.render(p.scene, new THREE.Camera()); } r.setRenderTarget(null); p.material.dispose(); return x; };
    u('tBase', mk(128, `void main(){ vec3 p=vec3(vUv,uZ); float per=0.,a=1.,n=4.,s=0.; for(int i=0;i<5;i++){ per+=a*gn(p,n); s+=a; a*=.55; n*=2.; } per=sat(per/s*1.9+.5); float w1=wor(p,4.)*.62+wor(p,8.)*.26+wor(p,16.)*.12; float w2=wor(p,9.)*.6+wor(p,18.)*.27+wor(p,34.)*.13; float pw=sat(remap(per,w1*-.0+(1.-w1)*.72,1.,0.,1.)); pw=mix(per*.6,1.,w1)*.55+pw*.45; float v=sat(remap(pw,(1.-w2)*.42,1.,0.,1.)); o=vec4(smoothstep(.14,.86,v)); }`));
    u('tDetl', mk(32, `void main(){ vec3 p=vec3(vUv,uZ); float w=wor(p,3.)*.55+wor(p,6.)*.30+wor(p,12.)*.15; o=vec4(smoothstep(.22,.88,w)); }`));
    u('uCl', new THREE.Vector4(0.42, 1500, 1900, 0.040)); u('uClW', new THREE.Vector4(0, 0, 0, 0.34)); u('uCirr', new THREE.Vector2(0.55, 0)); u('uFr', 0); u('uMaxD', 75000); u('uFlash', 0); u('uFlashP', new THREE.Vector3()); u('uClH', new THREE.Vector2());
    const n = ['uAtm', 'tTrans', 'tMulti', 'tIrr', 'tSky', 'uSun', 'uCamKm', 'tBase', 'tDetl', 'tNoise', 'uCl', 'uClW', 'tDepth', 'uNF', 'uJit', 'uCamR', 'uCam', 'uSunE', 'uMoon', 'uMoonE', 'uGround', 'uFr', 'uMaxD', 'uFlash', 'uFlashP', 'uCirr', 'tTSh', 'tCSh', 'uCShO', 'uShSlant', 'uClH', 'tShad', 'uShM', 'uShP', 'uShB', 'uShS'];
    this.march = new Pass(MARCH.replace(/STEPS/g, q.steps).replace(/LIGHT/g, q.light).replace(/SHAFT/g, q.shaft || 10).replace(/FINE/g, q.fine || '.24').replace(/WALK/g, Math.round(q.steps * 2.2)), pick(...n));
    this.res = new Pass(RESOLVE, { tC: { value: null }, tD: { value: null }, tHC: { value: null }, tHD: { value: null }, uR: { value: new THREE.Vector2() }, uReset: { value: 1 }, uAl: { value: 1 }, ...pick('uCamR', 'uDCam', 'uPrevVP') });
    // shadow map: optical depth towards the light over a 52 km square that follows the camera
    this.sh = rt(512, 512, { format: THREE.RedFormat }); this.pSh = new Pass(CONST + CLOUD + `uniform vec4 uCShO; uniform vec3 uShSlant; in vec2 vUv; out vec4 o; void main(){ vec2 p=(vUv-.5)/uCShO.z+uCShO.xy; float tau=0.; const int N=10; float dy=uCl.z/float(N); float l=sqrt(1.+dot(uShSlant.xy,uShSlant.xy)); for(int i=0;i<N;i++){ float y=uCl.y+(float(i)+.5)*dy; vec3 q=vec3(p.x-uShSlant.x*(y-uShSlant.z),y,p.y-uShSlant.y*(y-uShSlant.z)); tau+=cloudD(q,covAt(q.xz),false)*dy; } tau*=uCl.w*min(l,4.); o=vec4(.07+.93*exp(-tau*.55)); }`, pick('tBase', 'tDetl', 'tNoise', 'uCl', 'uClW', 'uCShO', 'uShSlant'));
    U.tCSh.value = this.sh.texture; this.div = q.div; this.wind = new THREE.Vector2(6, 3); this.off = new THREE.Vector2(0, 0);
    // density at the camera for turbulence, white-out and rain
    this.probe = rt(1, 1, { type: THREE.UnsignedByteType, min: THREE.NearestFilter, mag: THREE.NearestFilter }); this.pPr = new Pass(CONST + CLOUD + `uniform vec3 uCam; out vec4 o; void main(){ float s=0.; for(int i=0;i<5;i++){ vec3 p=uCam+vec3(sin(float(i)*2.4),.2*float(i)-.4,cos(float(i)*2.4))*18.; s+=cloudD(p,covAt(p.xz),true); } o=vec4(s/5.,covAt(uCam.xz),0.,1.); }`, pick('tBase', 'tDetl', 'tNoise', 'uCl', 'uClW', 'uCam')); this.pb = new Uint8Array(4); this.inCloud = 0; this.cover = 0;
  }
  resize(w, h) { const a = this.w = Math.max(32, Math.round(w / this.div)), b = this.h = Math.max(32, Math.round(h / this.div)); for (const k of ['a', 'b', 'c']) { this[k] && this[k].dispose(); this[k] = rt(a, b, { count: 2 }); this[k].textures[1].minFilter = this[k].textures[1].magFilter = THREE.LinearFilter; } this.res.uniforms.uR.value.set(a, b); this.reset = 1; }
  before(eng, dt) {
    const O = this.off; O.x = (O.x - this.wind.x * dt) % 1e6; O.y = (O.y - this.wind.y * dt) % 1e6; U.uClW.value.x = O.x; U.uClW.value.y = O.y; const s = U.uSun.value.y > -0.1 ? U.uSun.value : U.uMoon.value, sy = Math.max(s.y, 0.07), c = U.uCl.value; U.uClH.value.set(c.y, c.z);
    U.uShSlant.value.set(-s.x / sy, -s.z / sy, 0); const P = eng.pos, k = 52000 / 512, sx = U.uShSlant.value.x * P.y, sz = U.uShSlant.value.y * P.y; U.uCShO.value.set(Math.round((P.x + sx * 0) / k) * k, Math.round(P.z / k) * k, 1 / 52000, c.x > 0.01 ? 1 : 0); this.pSh.render(eng.r, this.sh);
  }
  after(eng, dt) {
    const r = eng.r; U.uFr.value = eng.frame; this.march.render(r, this.a); const f = this.res.uniforms; f.tC.value = this.a.textures[0]; f.tD.value = this.a.textures[1]; f.tHC.value = this.b.textures[0]; f.tHD.value = this.b.textures[1]; f.uReset.value = this.reset || eng.post.reset ? 1 : 0; this.age = f.uReset.value ? 0 : (this.age || 0) + 1; f.uAl.value = 1 / (this.age + 1); this.res.render(r, this.c);[this.b, this.c] = [this.c, this.b]; U.tCloud.value = this.b.textures[0]; U.tCloudD.value = this.b.textures[1]; this.reset = 0;
    if (!this.busy && eng.frame % 6 === 0) { this.busy = true; this.pPr.render(r, this.probe); r.readRenderTargetPixelsAsync(this.probe, 0, 0, 1, 1, this.pb).then(() => { this.inCloud = this.pb[0] / 255; this.cover = this.pb[1] / 255; this.busy = false; }, () => { this.busy = false; }); }
  }
}
export async function install(eng) { return eng.clouds = eng.add(new Clouds(eng)); }
