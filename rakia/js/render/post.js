// Composite, temporal anti-aliasing with upscaling, bloom, exposure, tone mapping.
import * as THREE from 'three';
import { Pass, rt, U, u, pick } from '../core.js';
import { CONST, SKYVIEW, SKY, ATM, ATM_LUT, IRR } from './glsl.js';
import { AP_GLSL } from './atmosphere.js';
import { SAMEZ } from './clouds.js';

export const DEPTH = `
uniform sampler2D tDepth; uniform vec2 uNF; uniform vec3 uCamR[3]; uniform vec2 uJit;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 rayDir(vec2 uv){ vec2 n=uv*2.-1.-uJit; return uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y; }
`;
const COMPOSITE = CONST + ATM + ATM_LUT + IRR + SKYVIEW + SKY + AP_GLSL + DEPTH + SAMEZ + `
uniform sampler2D tScene,tCloud,tCloudD,tNoise,tHigh; uniform vec4 uCirr,uClW; uniform vec3 uSunE,uMoon,uMoonE,uCam; uniform vec4 uFog; uniform vec3 uFogC; uniform float uTime,uStars,uAur; uniform mat3 uStarR; uniform sampler2D tMoon; in vec2 vUv; out vec4 o;
float hash13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float pxA; // angle of one pixel
vec3 stars(vec3 d){ vec3 s=uStarR*d; vec3 a=abs(s); vec2 q; float face; if(a.x>a.y&&a.x>a.z){q=s.yz/s.x;face=s.x>0.?1.:2.;} else if(a.y>a.z){q=s.xz/s.y;face=s.y>0.?3.:4.;} else {q=s.xy/s.z;face=s.z>0.?5.:6.;} vec3 c=vec3(0.);
  float bd=s.y*2.6+.25*sin(s.x*3.),mw=exp(-bd*bd*2.2); vec2 mu=vec2(atan(s.z,s.x)*1.3,s.y*2.2); float n1=texture(tNoise,mu*.35).r,n2=texture(tNoise,mu*1.1).g,n3=texture(tNoise,mu*.62+.37).b; float dust=smoothstep(.42,.66,n3)*exp(-bd*bd*9.); mw*=1.-.72*dust;
  float sz=max(pxA*.50,.00036),cs=1./(1.+dot(q,q));
  for(int l=0;l<2;l++){ float n=l==0?64.:230.; vec2 g=q*n; vec2 i=floor(g); vec3 h=hash32(i+face*37.+float(l)*91.); float k=h.z/(l==0?.020:.030+.11*mw); if(k>1.) continue; float b=min(pow(max(k,1e-4),-.72),34.)*(l==0?.105:.021); /* few bright ones, many faint */ vec2 e=(g-i-.2-h.xy*.6)/n*cs; float r2=dot(e,e)/(sz*sz); float m=exp(-r2*.5)+(b>.7?.05/(1.+r2*.35):0.); float tw=1.-.35*exp(-max(d.y,0.)*5.)*(.5+.5*sin(uTime*(5.+h.x*7.)+h.y*40.)); vec3 t=h.x<.72?mix(vec3(.72,.84,1.18),vec3(1.02,1.,.97),h.x/.72):mix(vec3(1.02,.97,.88),vec3(1.12,.86,.66),(h.x-.72)/.28); c+=t*b*m*tw; }
  c+=mix(vec3(.50,.56,.78),vec3(.80,.66,.56),smoothstep(.3,.8,mw*n1*1.6))*.062*mw*smoothstep(.22,.95,n1*.65+n2*.5); return c; }
float hgp(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(1.+g2-2.*g*c,1.5); }
// the two thin sheets high above: ice feathers at 10 km and mackerel cloud at 5.4 km, drawn for every pixel from photographs of the real thing
void sheets(vec3 rd,vec2 ruv,inout vec3 col){ float c=dot(rd,uSun); vec3 up=skyIrr(vec3(0.,1.,0.)); for(int k=0;k<2;k++){ float amt=k==0?uCirr.x:uCirr.y,H=k==0?10200.:5400.; if(amt<.01||uCam.y>H-60.) continue; float b=(uCam.y+EARTH)*rd.y,cc=(uCam.y-H)*(uCam.y+H+2.*EARTH),q=-b-sqrt(b*b-cc)*(b>0.?1.:-1.),t=b>0.?cc/q:q; if(t<=0.||t>240000.) continue; vec2 p=uCam.xz+rd.xz*t+uClW.xy*(k==0?1.7:1.2); float mu=max(sqrt(1.-(1.-rd.y*rd.y)*pow((EARTH+uCam.y)/(EARTH+H),2.)),.02),dn; vec3 S=uSunE*sunT(H*1e-3,uSun.y);
    if(k==0){ vec2 a=vec2(p.x*.80+p.y*.60,p.y*.80-p.x*.60); float m=texture(tNoise,p/121000.+.13).r*.62+texture(tNoise,p/47000.+.4).g*.38; float i1=texture(tHigh,a/43000.).r,i2=texture(tHigh,a/15700.+vec2(.31,.17)).r; float w=smoothstep(.74-.55*amt,1.02-.45*amt,m); dn=w*(i1*.95+i2*(.18+.75*i1))*1.25+w*.035; S*=mix(hgp(c,.72),hgp(c,-.15),.42)*2.3+.085; }
    else { float m=texture(tNoise,p/38000.+.71).g*.6+texture(tNoise,p/15000.+.2).r*.4,w=smoothstep(.80-.62*amt,1.06-.50*amt,m); vec2 uv=p/8200.; float f=texture(tHigh,uv).g; dn=sat(f*1.35-(1.-w)*1.2)*w; vec2 sd=uSun.xz/max(length(uSun.xz),.05)*mix(.016,.006,sat(uSun.y*2.)); float f2=texture(tHigh,uv+sd).g; dn=dn*dn*(3.-2.*dn)*1.9; S*=(mix(hgp(c,.60),hgp(c,-.20),.45)*2.1+.085)*clamp(.95+1.7*(f-f2),.35,1.65); }
    float al=(1.-exp(-dn*.62/max(mu,.10)*.62))*smoothstep(240000.,110000.,t); if(al<.002) continue; vec3 L,T; aerial(ruv,min(t*1e-3,160.),L,T); vec3 ci=(S+up*.80+uMoonE*.10)*al; col=col*(1.-al)+ci*T+L*al; } }
void main(){
  float d=textureLod(tDepth,vUv,0.).r; vec3 dir=rayDir(vUv); pxA=2.*length(uCamR[1])*abs(dFdx(vUv.x))/length(dir); vec3 rd=normalize(dir); vec3 col; float km; vec2 ruv=vUv-uJit*.5; vec4 cl=vec4(0.); float cdist=0.,vis=0.;
  float hk=max(uCam.y*1e-3,.001); float zz=d>=1.?400.:min(linZ(d)*length(dir)*1e-3,400.);
  { ivec2 fp=ivec2(gl_FragCoord.xy); cl=texelFetch(tCloud,fp,0); vec4 cd=texelFetch(tCloudD,fp,0); float e=zGap(cd.g,zz,cd.r,cl.a); if(e>.25){ ivec2 hi=textureSize(tCloud,0)-1; for(int i=0;i<9;i++){ ivec2 q=clamp(fp+ivec2(i%3,i/3)-1,ivec2(0),hi); vec4 c=texelFetch(tCloud,q,0),f=texelFetch(tCloudD,q,0); float g=zGap(f.g,zz,f.r,c.a); if(g<e){ e=g; cl=c; cd=f; } } } cdist=cd.r; vis=mix(1.,cd.b,.78); } // at an outline: the neighbour that had the same thing behind it
  if(d>=1.){ col=skyCol(rd)*mix(1.,vis,smoothstep(.35,.0,rd.y)); km=400.; float hz=horizonCos(hk); vec3 st=vec3(0.);
    float cs=dot(rd,uSun); if(rd.y>hz-.01){ vec3 tr=sunT(hk,rd.y); float ang=sqrt(max(0.,2.-2.*cs)); float r=ang/.00675; if(r<1.35){ float e=smoothstep(1.06,.94,r); float ld=pow(max(1.-min(r*r,.999),.0),.25); col+=uSunE*tr*e*(.35+.65*ld)*2600./PI*.25; } col+=uSunE*tr*(.55*exp(-ang*42.)+.05*exp(-ang*9.))*.10;
      if(uStars>.001) st=stars(rd)*uStars*tr;
      float cm=dot(rd,uMoon); if(cm>.9996&&uMoonE.x>0.){ vec3 mx=normalize(cross(uMoon,vec3(0.,1.,.01))),my=cross(mx,uMoon); vec2 q=vec2(dot(rd,mx),dot(rd,my))/.0115; float r2=dot(q,q); if(r2<1.){ vec3 n=vec3(q,sqrt(1.-r2)); float mr=texture(tNoise,q*.21+.3).r*.6+texture(tNoise,q*.5+.1).g*.4; float maria=smoothstep(.35,.62,mr); float lit=sat(dot(n,normalize(vec3(-.55,.25,.8)))*1.5); st*=0.; col+=vec3(1.,.96,.88)*mix(.32,.8,maria)*lit*.55*smoothstep(1.,.9,r2)*tr*min(1.,uStars*4.6+.15); } } col+=vec3(.5,.6,.8)*uMoonE*exp(-sqrt(max(0.,2.-2.*cm))*30.)*2.2*tr; }
    if(uAur>.001&&rd.y>.02){ vec2 p=rd.xz/rd.y; for(int i=0;i<10;i++){ float t=1.+float(i)*.09; vec2 q=p*t*.28; float w=texture(tNoise,vec2(q.x*.35+uTime*.0012,q.y*.06+.2)).r; float b=exp(-pow((q.y*.55+.9+(w-.5)*2.6),2.)*9.); float ray=.55+.9*texture(tNoise,vec2(q.x*1.9+w*.8+uTime*.004,.3)).g; col+=mix(vec3(.10,1.,.42),vec3(.55,.18,.9),float(i)/9.)*b*ray*ray*uAur*.0065*smoothstep(.02,.22,rd.y)*exp(-float(i)*.16); } }
    col+=st; sheets(rd,ruv,col); }
  else { float z=linZ(d); km=z*length(dir)*1e-3; col=textureLod(tScene,vUv,0.).rgb; vec3 L,T; aerial(ruv,km,L,T); col=col*T+L*vis; }
  // ground fog: closed-form optical depth of an exponential layer
  if(uFog.x>0.){ float m=min(km*1000.,60000.); float H=uFog.y; float a=(uCam.y-uFog.z)/H,b=rd.y/H*m; float e0=exp(-clamp(a,-4.,40.)); float od=uFog.x*e0*(abs(b)>1e-3?(1.-exp(-clamp(b,-30.,60.)))/b:1.)*m;
    if(uFog.w>0.){ float ty=uFog.z+H*.6,t=uCam.y>ty?(rd.y<-1e-4?min((ty-uCam.y)/rd.y,m):m):min(m,1800.); vec2 fp=(uCam.xz+rd.xz*t)+vec2(uTime*2.2,uTime*1.1); float nz=texture(tNoise,fp/9000.).r*.62+texture(tNoise,fp/2300.).g*.38; od*=mix(1.,.08+2.3*smoothstep(.34,.72,nz),uFog.w*exp(-t/26000.)); } // banks that drift, from a noise read where the ray meets the layer
    float f=1.-exp(-max(od,0.)); float cs=dot(rd,uSun); col=mix(col,uFogC*(.75+1.6*pow(sat(cs*.5+.5),8.)),f); }
  if(cl.a<.999){ vec3 L,T; aerial(ruv,min(cdist,160.),L,T); cl.rgb=cl.rgb*T+L*vis*(1.-cl.a); }
  col=col*cl.a+cl.rgb;
  o=vec4(min(col,vec3(9000.)),km); }`;
const TAA = CONST + `
uniform sampler2D tCur,tHist,tDepth,tCloud,tCloudD; uniform vec2 uCurR,uOutR,uJit,uNF; uniform vec3 uCamR[3]; uniform vec3 uDCam; uniform mat4 uPrevVP; uniform float uReset,uExp; in vec2 vUv; out vec4 o;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 toY(vec3 c){ c=c*uExp; c=c/(1.+luma(c)); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
vec3 unY(vec3 c){ vec3 r=vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); r=max(r,vec3(0.)); return r/max(1.-luma(r),1e-3)/uExp; }
vec3 hist(vec2 uv){ vec2 p=uv*uOutR; vec2 c=floor(p-.5)+.5; vec2 f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f); vec2 w12=w1+w2; vec2 t0=(c-1.)/uOutR,t3=(c+2.)/uOutR,t12=(c+w2/w12)/uOutR; vec4 s=vec4(texture(tHist,vec2(t12.x,t0.y)).rgb,1.)*w12.x*w0.y+vec4(texture(tHist,vec2(t0.x,t12.y)).rgb,1.)*w0.x*w12.y+vec4(texture(tHist,t12).rgb,1.)*w12.x*w12.y+vec4(texture(tHist,vec2(t3.x,t12.y)).rgb,1.)*w3.x*w12.y+vec4(texture(tHist,vec2(t12.x,t3.y)).rgb,1.)*w12.x*w3.y; return max(s.rgb/s.a,vec3(0.)); }
void main(){ vec2 src=vUv*uCurR; // the jittered image: sample centres shifted by the jitter
  vec2 js=uJit*.5*uCurR; vec2 sp=src+js; vec2 base=floor(sp)+.5; vec3 m1=vec3(0.),m2=vec3(0.),acc=vec3(0.),mn=vec3(1e9),mx=vec3(-1e9); float aw=0.,zmin=1e9,cd=0.; 
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=(base+vec2(x,y))/uCurR; vec4 s=textureLod(tCur,q,0.); vec3 c=toY(s.rgb); m1+=c; m2+=c*c; mn=min(mn,c); mx=max(mx,c); vec2 e=base+vec2(x,y)-sp; float w=exp(-2.9*dot(e,e)); acc+=c*w; aw+=w; if(s.a<zmin)zmin=s.a; }
  vec3 cur=acc/aw; m1/=9.; m2/=9.; vec3 sg=sqrt(max(m2-m1*m1,vec3(0.))); 
  vec2 n=vUv*2.-1.; vec3 dir=uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y; float km=zmin; vec4 cdt=texture(tCloudD,vUv); if(texture(tCloud,vUv).a<.6)km=min(km,max(cdt.r,.05)); vec3 rel=normalize(dir)*min(km*1000.,300000.)+uDCam; vec4 pc=uPrevVP*vec4(rel,1.); vec2 puv=pc.xy/pc.w*.5+.5;
  if(uReset>.5||any(greaterThan(abs(puv-.5),vec2(.5)))||pc.w<=0.){ o=vec4(unY(cur),1.); return; }
  vec3 h=toY(hist(puv)); vec3 lo=max(mn,m1-1.35*sg),hi=min(mx,m1+1.35*sg); lo=min(lo,cur);hi=max(hi,cur); vec3 cn=.5*(lo+hi),ex=.5*(hi-lo)+1e-4; vec3 v=h-cn; vec3 a=abs(v/ex); float mxa=max(a.x,max(a.y,a.z)); if(mxa>1.)h=cn+v/mxa;
  float mot=length((puv-vUv)*uOutR); vec2 ce=(base-sp); float conf=exp(-2.4*dot(ce,ce)); float al=mix(.065,.15,sat(mot*.04))*mix(.30,1.,conf); o=vec4(max(unY(mix(h,cur,al)),vec3(0.)),1.); }`;
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.frame = 0;
    u('uFog', new THREE.Vector4(0, 120, 0, 0)); u('uFogC', new THREE.Vector3(0.5, 0.5, 0.5)); u('uStars', 0); u('uAur', 0); u('uStarR', new THREE.Matrix3()); u('uJit', new THREE.Vector2()); u('uNF', new THREE.Vector2(1, 400000)); u('uPrevVP', new THREE.Matrix4()); u('uDCam', new THREE.Vector3()); u('uExpo', null); u('uBias', 1);
    this.comp = new Pass(COMPOSITE, pick('uAtm', 'tTrans', 'tMulti', 'tSky', 'uSun', 'uCamKm', 'tAP', 'tDepth', 'uNF', 'uCamR', 'uJit', 'tScene', 'tCloud', 'tCloudD', 'tNoise', 'tHigh', 'tIrr', 'uCirr', 'uClW', 'uSunE', 'uMoon', 'uMoonE', 'uCam', 'uFog', 'uFogC', 'uTime', 'uStars', 'uAur', 'uStarR'));
    this.taa = new Pass(TAA, { ...pick('tDepth', 'uNF', 'uCamR', 'uJit', 'uPrevVP', 'uDCam'), tCur: { value: null }, tHist: { value: null }, tCloudD: u('tCloudD', null), tCloud: u('tCloud', null), uCurR: { value: new THREE.Vector2() }, uOutR: { value: new THREE.Vector2() }, uReset: { value: 1 }, uExp: { value: 1 } });
    // aircraft layer over the resolved world
    this.over = new Pass(CONST + `uniform sampler2D tW,tAir; uniform float uAirOn,uTime; uniform vec4 uVeil,uDrop; in vec2 vUv; out vec4 o;
      // drops on the windscreen: fine beads that sit, larger ones that run back with the airflow. Returns the bend and a rim shade
      vec3 drops(vec2 uv,float amt,float run){ vec2 off=vec2(0.); float sh=0.; for(int l=0;l<3;l++){ float n=l==0?34.:l==1?17.:9.; vec2 g=uv*n; float mv=l==2?run:0.; if(l==2){ g.x*=1.5; g.y-=uTime*mv*(.7+.6*hash12(vec2(floor(g.x),7.))); } vec2 i=floor(g); vec3 h=hash32(i+float(l)*57.3); float life=l==2?1.:fract(h.z*7.+uTime*(.10+.16*h.x)); float on=step(1.-amt*(l==2?.34:.62),h.z)*smoothstep(0.,.08,life)*smoothstep(1.,.62,life); if(on<=0.) continue; vec2 e=g-i-.28-h.xy*.44; if(l==2){ e.x/=1.5; e.y*=e.y<0.?1.:.30; } float R=(.08+.16*h.x)*(l==2?1.25:1.); float r=length(e)/R; if(r<1.){ float z=sqrt(1.-r*r); off+=-e/R*(1.-z*.55)*on/n*1.5; sh+=on*(smoothstep(.55,1.,r)*.35); } } return vec3(off,sh); }
      void main(){ vec2 uv=vUv; float rim=0.; if(uDrop.x>.01){ vec2 q=vec2(vUv.x*uDrop.z,vUv.y); vec3 k=drops(q,uDrop.x,uDrop.y); uv=clamp(vUv+k.xy*vec2(1./uDrop.z,1.),vec2(.002),vec2(.998)); rim=k.z; } vec3 w=textureLod(tW,uv,0.).rgb*(1.-rim); if(uAirOn>.5){ vec4 a=textureLod(tAir,vUv,0.); a.rgb=mix(a.rgb,uVeil.rgb*a.a,uVeil.a); w=w*(1.-sat(a.a))+a.rgb; } o=vec4(max(w,vec3(0.)),1.); }`, { tW: { value: null }, tAir: { value: null }, uAirOn: { value: 0 }, uVeil: u('uVeil', new THREE.Vector4(0, 0, 0, 0)), uDrop: u('uDrop', new THREE.Vector4(0, 1, 1.6, 0)), uTime: u('uTime', 0) });
    this.down = new Pass(CONST + `uniform sampler2D tI; uniform vec2 uPx; uniform float uFirst; in vec2 vUv; out vec4 o; vec3 s(vec2 d){ vec3 c=textureLod(tI,vUv+d*uPx,0.).rgb; return c; } float kw(vec3 c){ return 1./(1.+luma(c)*uFirst); } void main(){ vec3 a=s(vec2(-2,-2)),b=s(vec2(0,-2)),c=s(vec2(2,-2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,2)),h=s(vec2(0,2)),i=s(vec2(2,2)),j=s(vec2(-1,-1)),k=s(vec2(1,-1)),l=s(vec2(-1,1)),m=s(vec2(1,1)); vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25; float w0=.5*kw(q0),w1=.125*kw(q1),w2=.125*kw(q2),w3=.125*kw(q3),w4=.125*kw(q4); o=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.); }`, { tI: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = new Pass(CONST + `uniform sampler2D tI,tB; uniform vec2 uPx; uniform float uK; in vec2 vUv; out vec4 o; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=w*textureLod(tI,vUv+vec2(x,y)*uPx,0.).rgb; } o=vec4(textureLod(tB,vUv,0.).rgb+c/16.*uK,1.); }`, { tI: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } });
    this.expo = [rt(1, 1, { min: THREE.NearestFilter, mag: THREE.NearestFilter }), rt(1, 1, { min: THREE.NearestFilter, mag: THREE.NearestFilter })];
    this.adapt = new Pass(CONST + `uniform sampler2D tI,tP; uniform float uDt,uSnap; uniform vec3 uER; in vec2 vUv; out vec4 o; void main(){ float s=0.,w=0.; for(int y=0;y<12;y++)for(int x=0;x<16;x++){ vec2 p=(vec2(x,y)+.5)/vec2(16.,12.); float l=luma(textureLod(tI,p,0.).rgb); float k=exp(-dot(p-vec2(.5,.45),p-vec2(.5,.45))*3.); s+=log2(clamp(l,1e-5,40.))*k; w+=k; } float a=exp2(s/w); float e=clamp(uER.z/pow(max(a,1e-5),.78),uER.x,uER.y); float p=texelFetch(tP,ivec2(0),0).r; if(uSnap>.5||!(p>0.)||p>1e5) p=e; o=vec4(p*pow(e/p,1.-exp(-uDt*(e>p?1.1:2.2))),a,0.,1.); }`, { tI: { value: null }, tP: { value: null }, uDt: { value: 0.016 }, uSnap: { value: 1 }, uER: u('uER', new THREE.Vector3(0.5, 60, 0.30)) });
    this.final = new Pass(CONST + `uniform sampler2D tI,tB,tE,tNoise; uniform vec2 uPx; uniform vec4 uGr; uniform vec4 uSunS; uniform vec3 uSunTint; uniform float uTime,uBias,uFade,uLens; uniform vec4 uG; uniform vec3 uWB; uniform float uDof; in vec2 vUv; out vec4 o;
      vec3 sq(vec3 c){ return sqrt(c/(1.+max(c.r,max(c.g,c.b)))); } vec3 uq(vec3 c){ c*=c; return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
      float gt(float x){ const float P=1.,a=1.05,m=.20,l=.42,c=1.28,b=0.; float l0=((P-m)*l)/a; float S0=m+l0,S1=m+a*l0,C2=(a*P)/(P-S1),CP=-C2/P; float w0=1.-smoothstep(0.,m,x),w2=step(m+l0,x),w1=1.-w0-w2; float T=m*pow(max(x,0.)/m,c)+b,S=P-(P-S1)*exp(CP*(x-S0)),L=m+a*(x-m); return T*w0+L*w1+S*w2; }
      vec3 flare(vec2 uv){ if(uSunS.w<.002) return vec3(0.); vec2 a=vec2(uPx.y/uPx.x,1.); vec2 s=uSunS.xy; vec2 d=(uv-s)*a; float r=length(d); vec3 c=vec3(0.); float an=atan(d.y,d.x); float ray=pow(.5+.5*cos(an*6.+.5),40.)+.5*pow(.5+.5*cos(an*7.-1.2),60.); c+=vec3(1.,.9,.75)*(.020/(r*9.+.10)+ray*.05*exp(-r*7.)); vec2 v=(vec2(.5)-s); for(int i=0;i<6;i++){ float k=float(i)*.36+.45; vec2 p=s+v*k*1.6; float rr=length((uv-p)*a); float R=.018+.03*fract(float(i)*.618); float g=smoothstep(R,R*.82,rr)*(.35+.65*smoothstep(0.,R,rr)); c+=g*mix(vec3(.25,.75,1.),vec3(1.,.55,.25),fract(float(i)*.37))*.030; } float hr=abs(length((uv-.5)*a)-.46); c+=vec3(.6,.5,1.)*exp(-hr*hr*900.)*.010; return c*uSunS.w*uSunTint; }
      void main(){ vec2 uv=vUv; vec2 cc=uv-.5; float ca=dot(cc,cc)*.0012*uLens; vec3 c; vec3 e=textureLod(tI,uv,0.).rgb; c=vec3(textureLod(tI,uv+cc*ca,0.).r,e.g,textureLod(tI,uv-cc*ca,0.).b);
        float ex=texelFetch(tE,ivec2(0),0).r*uBias; c=sq(c*ex); vec3 n=sq(textureLod(tI,uv+vec2(0.,uPx.y),0.).rgb*ex),s=sq(textureLod(tI,uv-vec2(0.,uPx.y),0.).rgb*ex),w=sq(textureLod(tI,uv+vec2(uPx.x,0.),0.).rgb*ex),t=sq(textureLod(tI,uv-vec2(uPx.x,0.),0.).rgb*ex); vec3 mn=min(c,min(min(n,s),min(w,t))),mx=max(c,max(max(n,s),max(w,t))); vec3 am=sqrt(sat(min(mn,1.-mx)/max(mx,1e-4))); vec3 wt=-am*uGr.x; c=clamp((c+(n+s+w+t)*wt)/(1.+4.*wt),vec3(0.),vec3(.998)); c=uq(c); // sharpened on a scale where bright and dark count the same
        vec3 b=textureLod(tB,uv,0.).rgb/5.*ex; c=mix(c,b,uGr.y); c*=uWB; c+=flare(uv)*min(ex,1.6);
        c*=mix(1.,smoothstep(1.05,.25,length(cc*vec2(1.,.85))),uGr.z*uLens); 
        float l=luma(c); c=mix(vec3(l),c,uG.x); vec3 x=vec3(gt(c.r),gt(c.g),gt(c.b)); float lt=gt(l); vec3 hue=c/max(l,1e-4)*lt; x=mix(x,mix(hue,vec3(lt),smoothstep(.65,1.15,max(hue.r,max(hue.g,hue.b)))*.8),.35); x=sat(x); x=mix(x,x*x*(3.-2.*x),uG.z); x+=vec3(-.004,.0,.008)*(1.-smoothstep(0.,.35,l)); x=pow(sat(x),vec3(1./2.2)); float g=hash12(gl_FragCoord.xy+fract(uTime)*917.)-.5; x+=g*(uGr.w*(1.-luma(x)*.6)+1./255.); o=vec4(x*uFade,1.); }`,
      { tI: { value: null }, tB: { value: null }, tE: { value: null }, tNoise: U.tNoise, uPx: { value: new THREE.Vector2() }, uGr: u('uGr', new THREE.Vector4(0.15, 0.045, 0.45, 0.012)), uSunS: u('uSunS', new THREE.Vector4(0, 0, 0, 0)), uSunTint: u('uSunTint', new THREE.Vector3(1, 1, 1)), uTime: U.uTime, uBias: U.uBias, uFade: u('uFade', 1), uLens: u('uLens', 1), uG: u('uG', new THREE.Vector4(1.10, 1, 0.16, 0)), uDof: u('uDof', 0), uWB: u('uWB', new THREE.Vector3(1, 1, 1)) });
  }
  size(W, H, w, h) { // output, render resolution
    for (const k of ['cTex', 'histA', 'histB', 'full']) this[k] && this[k].dispose(); (this.bl || []).forEach(t => t.dispose()); (this.bu || []).forEach(t => t.dispose());
    this.cTex = rt(w, h, { min: THREE.NearestFilter, mag: THREE.NearestFilter }); this.histA = rt(W, H); this.histB = rt(W, H); this.full = rt(W, H); this.bl = []; this.bu = [];
    let a = W, b = H; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(rt(a, b, { type: THREE.HalfFloatType })); if (i < 5) this.bu.push(rt(a, b, { type: THREE.HalfFloatType })); }
    this.W = W; this.H = H; this.w = w; this.h = h; this.reset = 1;
  }
  run(airTex, dt, target = null) {
    const r = this.r; this.comp.render(r, this.cTex);
    const t = this.taa.uniforms; t.tCur.value = this.cTex.texture; t.tHist.value = this.histA.texture; t.uCurR.value.set(this.w, this.h); t.uOutR.value.set(this.W, this.H); t.uReset.value = this.reset; t.uExp.value = this.expGuess || 1; this.taa.render(r, this.histB); [this.histA, this.histB] = [this.histB, this.histA];
    const o = this.over.uniforms; o.tW.value = this.histA.texture; o.tAir.value = airTex; o.uAirOn.value = airTex ? 1 : 0; this.over.render(r, this.full);
    let src = this.full, W = this.W, H = this.H; const d = this.down.uniforms; for (let i = 0; i < 6; i++) { d.tI.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0 ? 1 : 0; this.down.render(r, this.bl[i]); src = this.bl[i]; }
    const p = this.up.uniforms; for (let i = 4; i >= 0; i--) { p.tI.value = (i === 4 ? this.bl[5] : this.bu[i + 1]).texture; p.tB.value = this.bl[i].texture; p.uPx.value.set(1 / p.tI.value.image.width, 1 / p.tI.value.image.height); p.uK.value = 1; this.up.render(r, this.bu[i]); }
    const a = this.adapt.uniforms; a.tI.value = this.bl[4].texture; a.tP.value = this.expo[0].texture; a.uDt.value = dt; a.uSnap.value = this.reset; this.adapt.render(r, this.expo[1]); this.expo.reverse();
    const f = this.final.uniforms; f.tI.value = this.full.texture; f.tB.value = this.bu[0].texture; f.tE.value = this.expo[0].texture; f.uPx.value.set(1 / W, 1 / H); this.final.render(r, target); this.reset = 0; this.frame++;
  }
}
