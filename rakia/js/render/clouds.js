// Clouds. A plan of the cloud field (where each cloud stands, how high it reaches, how far it is to the next one) is drawn once per weather.
// Rays cross the clear air in long strides with it, then walk along the cloud surface in short ones. Each picture marches one pixel out of every
// n by n block and takes the rest from the pictures before it, so the clouds end up as sharp as the world around them.
import * as THREE from 'three';
import { Pass, rt, U, u, pick, bitmap, imageTexture } from '../core.js';
import { CONST, ATM, ATM_LUT, IRR, SKYVIEW, SKY, SHADOW } from './glsl.js';
import { loadPuffs } from './puffs.js';

export const CLOUD = `
uniform sampler3D tBase,tDetl; uniform sampler2D tWx; uniform vec4 uCl; uniform vec4 uClW; // coverage, base m, thickness m, extinction | wind xz, storm, carving
const float WXS=49152.;
// plan: r top height here, g height of the cloud it belongs to (both of the thickness), b distance to the edge (packed), a slow variation
vec4 wxAt(vec2 p,float lod){ return textureLod(tWx,(p+uClW.xy)/WXS,lod); }
float wxD(vec4 w){ return w.b*w.b*4800.-800.; }
// p: world position with curvature removed (y = altitude). How deep a point lies under the soft surface of its cloud, metres, negative outside
float body(vec3 p,vec4 w,float lod,out float y,out float H){ H=max(w.g*uCl.z,130.); y=p.y-uCl.y; float h=w.r*uCl.z; float s=min((h*h-y*abs(y))/(2.*H),-wxD(w)); vec3 q=vec3(p.x+uClW.x,p.y*1.2,p.z+uClW.y)/4700.; float n=textureLod(tBase,q,lod).r; s+=(n-.52)*min(H*.95,460.)*mix(.30,1.,sat(y/260.)); return min(s,(y+(n-.5)*64.+(w.a-.5)*46.)*1.35); }
// creases between the billows: round heads on top, ragged underneath
float carve(vec3 p,float y,float H,float lod,float near){ vec3 q=vec3(p.x+uClW.x,p.y,p.z+uClW.y); float up=smoothstep(0.,210.,y),e=textureLod(tDetl,q/1170.,lod).r; float c=mix(e*.8,1.-e,up)*min(H*mix(.60,.40,smoothstep(160.,520.,H)),165.); if(near>0.){ float f=textureLod(tDetl,q.yzx/231.+.37,0.).r; c+=mix(f,1.-f,up)*26.*near; } return c*uClW.w; }
// some clouds are hard as cauliflower, others fray; small ones never get really solid
float dens(float s,float y,float H,float soft){ return sat(s/mix(18.,62.,soft))*mix(.45,1.,sat(y/(H*.55)+.1))*mix(.07,1.,smoothstep(190.,620.,H)); } // scraps stay thin, never a white sticker
float softOf(vec4 w){ return smoothstep(.48,.80,w.a); }
float cloudAt(vec3 p,float lod){ vec4 w=wxAt(p.xz,lod); if(wxD(w)>235.)return 0.; float y,H,s=body(p,w,lod,y,H); if(s<=0.)return 0.; s-=carve(p,y,H,lod,0.); return s<=0.?0.:dens(s,y,H,softOf(w)); }
float cloudLo(vec3 p,float lod){ vec4 w=wxAt(p.xz,lod); if(wxD(w)>235.)return 0.; float y,H,s=body(p,w,lod,y,H)-min(H*.40,165.)*.46; return s<=0.?0.:dens(s,y,H,softOf(w)); }
float altOf(float y0,float dy,float t){ return y0+t*dy+t*t*(1.-dy*dy)*(.5/EARTH); }
`;
// The plan itself: three sizes of clouds, each a mother dome with smaller domes around it
const PLAN = CONST + `uniform vec4 uCl; uniform float uSt; in vec2 vUv; out vec4 o; const float WXS=49152.; float h2,Hs,Ws,D;
float vn(vec2 p,float n){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(hash12(mod(i,n)+n),hash12(mod(i+vec2(1.,0.),n)+n),f.x),mix(hash12(mod(i+vec2(0.,1.),n)+n),hash12(mod(i+1.,n)+n),f.x),f.y); }
float region(vec2 p){ vec2 q=p/WXS; return vn(q*5.,5.)*.5+vn(q*11.+3.3,11.)*.32+vn(q*23.+7.1,23.)*.18; }
void lobe(vec2 p,vec2 c,float R,float H){ float r=length(p-c); D=min(D,r-R); float f=1.-r*r/(R*R); if(f>0.){ float q=H*H*f; h2=max(h2,q); q*=q; Hs+=H*q; Ws+=q; } }
void main(){ vec2 p=vUv*WXS; h2=0.; Hs=0.; Ws=1e-3; D=4000.; float T=uCl.z*.985,cov=uCl.x;
  for(int L=0;L<3;L++){ float n=L==0?6.:L==1?15.:36.,c=WXS/n; vec2 b=floor(p/c); int K=L==0?8:L==1?5:3;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 q=b+vec2(i,j),k=mod(q,n)+float(L)*71.; vec3 r=hash32(k),s=hash32(k+31.7); vec2 cc=(q+.5+(r.xy-.5)*.66)*c; float reg=smoothstep(.30,.66,region(cc+WXS)); float pr=cov*(L==0?1.5:L==1?1.75:1.25)*mix(.25,1.45,reg); float z=sat((pr-r.z*.93)/.30); if(z<=0.)continue; z=sqrt(z);
      float R=c*(L==0?.15+.13*s.x:L==1?.15+.14*s.x:.13+.16*s.x)*mix(.40,1.,z),H=min(T,R*(L==0?.62:.85)*(.62+1.0*s.y*s.y)*mix(.6,1.,z)); lobe(p,cc,R,H*.80);
      for(int m=0;m<8;m++){ if(m>=K)break; vec3 v=hash32(k*3.1+float(m)*7.7+5.); float an=v.x*6.2831853; float Rk=R*(.30+.34*v.z); lobe(p,cc+vec2(cos(an),sin(an))*R*(.28+.55*v.y),Rk,min(T,max(H*(.55+.62*fract(v.x*7.31)),Rk*.6))); } } }
  float H=Ws>1e-2?Hs/Ws:280.,h=sqrt(h2); float dk=smoothstep(.66,.93,cov); if(dk>0.){ float a=region(p+9000.),e=vn(p/WXS*48.,48.); h=max(h,T*dk*(.34+.42*a+.10*e)); H=max(H,T*dk*.6); D=min(D,mix(3000.,-900.,dk*smoothstep(.16,.42,a+.1*e))); }
  o=vec4(h/uCl.z,H/uCl.z,sqrt(sat((D+800.)/4800.)),region(p+21000.)); }`;
const MARCH = CONST + ATM + ATM_LUT + IRR + SKYVIEW + SKY + SHADOW + CLOUD + `
uniform sampler2D tDepth; uniform vec2 uNF,uFull; uniform vec4 uTU; uniform vec3 uCamR[3]; uniform vec3 uCam,uSunE,uMoon,uMoonE,uGround; uniform float uFr,uMaxD,uFlash; uniform vec3 uFlashP; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
float shell(float H,float dy,bool far){ float c=(uCam.y-H)*(uCam.y+H+2.*EARTH); float b=(uCam.y+EARTH)*dy; float D=b*b-c; if(D<0.)return -1.; D=sqrt(D); float t0,t1; if(b>0.){ float q=-b-D; t0=q; t1=c/q; } else { float q=-b+D; t1=q; t0=c/q; } return far?t1:t0; }
float hg(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(1.+g2-2.*g*c,1.5); }
float sunTau(vec3 p,vec3 L,float lod){ float tau=0.,s=SUN0,t=0.; for(int i=0;i<LIGHT;i++){ vec3 q=p+L*(t+s*.5); if(q.y>uCl.y+uCl.z)break; tau+=(i<2?cloudAt(q,lod):cloudLo(q,lod+float(i)*.4))*s; t+=s; s*=2.45; } return tau*uCl.w; }
void main(){ ivec2 fp=min(ivec2(gl_FragCoord.xy)*int(uTU.x)+ivec2(uTU.yz),ivec2(uFull)-1); vec2 n=(vec2(fp)+.5)/uFull*2.-1.; vec3 dir=uCamR[0]+uCamR[1]*n.x+uCamR[2]*n.y; float dl=length(dir); vec3 rd=dir/dl; float z=texelFetch(tDepth,fp,0).r; float ts=z>=1.?1e9:linZ(z)*dl; float y0=uCam.y; float lo=uCl.y-40.,hi=uCl.y+uCl.z+60.; float a=0.,b=0.;
  if(y0<lo){ a=shell(lo,rd.y,true); b=shell(hi,rd.y,true); float g=shell(0.,rd.y,false); if(rd.y<0.&&g>0.)b=-1.; } else if(y0<=hi){ float g=shell(lo,rd.y,false); b=(rd.y<0.&&g>0.)?g:shell(hi,rd.y,true); a=0.; } else { a=shell(hi,rd.y,false); float g=shell(lo,rd.y,false); b=(g>0.)?g:shell(hi,rd.y,true); if(a<0.||rd.y>=0.){ a=0.; b=-1.; } }
  b=min(b,min(ts,uMaxD)); vec3 L=vec3(0.); float T=1.,dist=0.,dw=0.,c=dot(rd,uSun); float jit=fract(52.9829189*fract(dot(vec2(fp)+5.588238*mod(uFr,64.),vec2(.06711056,.00583715))));
  if(b>a&&uCl.x>.001){ vec3 sT=uSunE*sunT((lo+hi)*.5e-3,uSun.y),sB=uSunE*sunT(lo*1e-3,uSun.y); float dusk=1.-smoothstep(.02,.34,uSun.y); sT=mix(sT,vec3(luma(sT))*vec3(1.10,.98,.88),.62*dusk); sB=mix(sB,vec3(luma(sB))*vec3(1.16,.95,.82),.55*dusk); vec3 mT=uMoonE*sunT(lo*1e-3,uMoon.y); bool day=uSun.y>-.12; vec3 LD=day?uSun:uMoon; float cc=day?c:dot(rd,uMoon); vec3 up=skyIrr(vec3(0.,1.,0.)),sd=skyIrr(normalize(vec3(rd.x,.25,rd.z))),dn=uGround*1.25+sd*.34; dn=mix(dn,vec3(luma(dn))*vec3(.98,.97,1.04),.45*dusk); { float q=sat(uClW.z*1.6); up=mix(up,luma(up)*vec3(.50,.55,.60),q); dn=mix(dn,luma(dn)*vec3(.80,.90,1.),q); } // no blue sky gets into a storm
    float ph0=mix(hg(cc,.80),hg(cc,-.20),.30),ph1=mix(hg(cc,.40),hg(cc,-.10),.30); float hx=max(length(rd.xz),.12),t=a,pt=a,ps=-1.; int nf=0; bool in0=false;
    for(int i=0;i<WALK;i++){ if(t>=b)break; vec3 p=uCam+rd*t; p.y=altOf(y0,rd.y,t); float st=clamp(t*.0040,14.,300.); vec4 w=wxAt(p.xz,max(0.,log2(st/24.)));
      float D=wxD(w); if(D>235.){ pt=t; ps=-1.; in0=false; t+=max((D-215.)/hx,st*2.); continue; }
      float lod=max(0.,log2(st/30.)),y,H,s=body(p,w,lod,y,H); if(s<=0.){ pt=t; ps=s; in0=false; t+=clamp(-s*.80,st,500.); continue; }
      float cr=carve(p,y,H,lod,smoothstep(5200.,1900.,t)),s2=s-cr; if(s2<=0.){ pt=t; ps=s2; in0=false; t+=clamp(-s2*.70,st*.75,200.); continue; }
      if(!in0){ in0=true; if(ps<0.&&t-pt>st*.5){ t=mix(t,pt,min(s2/(s2-ps),.92))+st*.12; pt=t; continue; } } // go back to where the surface was crossed
      float d=dens(s2,y,H,softOf(w)),sg=d*uCl.w,dt=st*(.72+.56*jit)*(1.+.20*float(nf)); nf++;
      float tau=sunTau(p,LD,lod),e0=exp(-tau),e1=exp(-tau*.5),yy=sat(y/max(H,200.)); vec3 sc=day?mix(sB,sT,sat(y/uCl.z)):mT;
      // light that has bounced many times falls off slowly (about one over the depth); creases between billows keep less of it
      float ms=ph0*e0+.5*ph1*e1+.0795775*(2./(1.+.83*pow(tau+1e-4,1.17))-e0-.5*e1); float cv=sat(cr/min(H*.40,165.)); float ao=mix(mix(1.10,.62,cv*smoothstep(0.,160.,y)),.94,.65*dusk);
      // light from the sky: billows are lit from above, so the side they turn to us has relief even away from the sun
      float rl; { vec3 v=vec3(p.x+uClW.x,p.y,p.z+uClW.y)/1170.; float u0=textureLod(tDetl,v,lod).r,u1=textureLod(tDetl,v+vec3(0.,.062,0.),lod).r; rl=clamp((u0-u1)*mix(-1.,1.,smoothstep(0.,210.,y))*2.6,-.50,.62)*(1.-.75*dusk); }
      vec3 S=sc*ms*GAIN*ao*(1.+rl*.22)*(1.-.18*dusk); S+=mix(dn,up,smoothstep(0.,.85,yy))*(.50+.55*yy)*(1.+rl)*mix(1.06,.66,cv)*mix(1.,.30+.70*yy*yy,uClW.z); if(uFlash>0.){ vec3 q=p-uFlashP; S+=vec3(.75,.85,1.25)*uFlash*exp(-dot(q,q)/2.2e6); }
      { float nr=smoothstep(760.,90.,t); if(nr>0.){ vec3 v=vec3(p.x+uClW.x,p.y,p.z+uClW.y); float q=textureLod(tDetl,v/560.+.19,0.).r*.62+textureLod(tDetl,v.zxy/190.+.4,0.).r*.38; S*=mix(1.,(.56+.94*q)*mix(1.30,1.08,sat(uClW.z*2.)),nr*(1.-.6*dusk)); } } // close by, billows slide past instead of an even grey
      float e=exp(-sg*dt); L+=T*S*(1.-e); dist+=t*T*(1.-e); dw+=T*(1.-e); T*=e; if(T<.012){ T=0.; break; } pt=t; ps=s2; t+=dt; }
  }
  if(dw>0.)dist/=dw; float far=dw>0.?smoothstep(uMaxD,uMaxD*.72,dist):1.; L*=far; T=mix(1.,T,far); if(dw<=0.)dist=min(ts,60000.);
  float vis=1.; if(uSun.y>-.05){ float tm=min(min(ts,dw>0.?dist:1e9),38000.); if(ts>1e8&&dw<=0.)tm=rd.y>0.?min(38000.,(uCl.y+uCl.z*.5)/max(rd.y,.02)):tm; float s=0.,w=0.; for(int i=0;i<SHAFT;i++){ float f=(float(i)+fract(jit*1.7+.31))/float(SHAFT); float t=tm*f*f; vec3 p=uCam+rd*t; p.y=altOf(y0,rd.y,t); float k=(f+.04)*exp(-max(p.y,0.)/1500.-t/30000.); s+=k*terrShadow(p)*cloudShadow(p); w+=k; } vis=s/max(w,1e-6); }
  o0=vec4(min(L,vec3(200.)),T); o1=vec4(dist*1e-3,min(ts*1e-3,400.),vis,T); }`;
// what lies behind a cloud does not matter to it: scene depths only count up to a little past the cloud
export const SAMEZ = `float zGap(float a,float b,float km,float T){ float lim=T<.85?km*1.35+.05:1e4; a=min(a,lim); b=min(b,lim); return abs(a-b)/max(min(a,b),.05); }`;
const RESOLVE = CONST + SAMEZ + `uniform sampler2D tC,tD,tHC,tHD,tDepth; uniform vec2 uLow,uFull,uNF; uniform vec4 uTU; uniform vec3 uCamR[3]; uniform vec3 uDCam; uniform mat4 uPrevVP; uniform float uReset; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec4 lg(vec4 c){ return vec4(c.rgb/(1.+luma(c.rgb)),c.a); } vec4 ul(vec4 c){ return vec4(c.rgb/max(1.-luma(c.rgb),.01),c.a); }
vec4 hist(vec2 uv){ vec2 p=uv*uFull; vec2 c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2; vec2 a=(c-1.)/uFull,d=(c+2.)/uFull,m=(c+w2/w12)/uFull; vec4 s=texture(tHC,vec2(m.x,a.y))*w12.x*w0.y+texture(tHC,vec2(a.x,m.y))*w0.x*w12.y+texture(tHC,m)*w12.x*w12.y+texture(tHC,vec2(d.x,m.y))*w3.x*w12.y+texture(tHC,vec2(m.x,d.y))*w12.x*w3.y; return max(s/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),vec4(0.)); }
void main(){ ivec2 fp=ivec2(gl_FragCoord.xy),k=int(uTU.x)*ivec2(1),hiQ=ivec2(uLow)-1; ivec2 q=min(fp/k,hiQ); bool fresh=all(equal(fp-q*k,ivec2(uTU.yz))); vec2 nd=(vec2(fp)+.5)/uFull*2.-1.; vec3 dir=uCamR[0]+uCamR[1]*nd.x+uCamR[2]*nd.y; float dl=length(dir),z=texelFetch(tDepth,fp,0).r,zz=z>=1.?400.:min(linZ(z)*dl*1e-3,400.);
  vec2 g=(vec2(fp)-uTU.yz)/uTU.x; ivec2 b=ivec2(floor(g+.5)); vec4 sp=vec4(0.),sb=vec4(0.),m=vec4(0.),m2=vec4(0.),mn=vec4(1e9),mx=vec4(-1e9); float sw=0.,sv=0.,vis=0.,dm=0.,wm=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 i=clamp(b+ivec2(x,y),ivec2(0),hiQ); vec4 s=lg(texelFetch(tC,i,0)),e=texelFetch(tD,i,0); vec2 d=vec2(i)-g; float w=(exp(-dot(d,d)*2.2)+.001)/(.02+zGap(e.g,zz,e.r,s.a)); sp+=s*w; sw+=w; vis+=e.b*w; w=(exp(-dot(d,d)*1.05)+.001)/(.02+zGap(e.g,zz,e.r,s.a)); sb+=s*w; sv+=w; m+=s; m2+=s*s; mn=min(mn,s); mx=max(mx,s); w=1.001-s.a; dm+=e.r*w; wm+=w; }
  sp/=sw; sb/=sv; vis/=sw; m/=9.; m2/=9.; float km=dm/wm; vec4 cu=fresh?lg(texelFetch(tC,q,0)):sp;
  vec3 rel=dir/dl*km*1000.+uDCam; vec4 pc=uPrevVP*vec4(rel,1.); vec2 uv=pc.xy/pc.w*.5+.5,px=uv*uFull;
  // no past for this pixel: a soft guess, leaning on what its neighbours already knew, until its own sample comes
  if(uReset>.5||pc.w<=0.||any(greaterThan(abs(uv-.5),vec2(.5)))){ if(uReset<.5&&pc.w>0.){ vec2 e=clamp(px,vec2(1.5),uFull-1.5); sb=mix(sb,lg(texture(tHC,e/uFull)),.75*exp(-length(px-e)*.3)); } o0=ul(fresh?mix(sb,cu,.5):sb); o1=vec4(km,zz,vis,fresh?1.:0.); return; }
  vec4 hd=texelFetch(tHD,ivec2(px),0); float age=hd.a; bool un=zGap(hd.g,zz,km,m.a)>.25; if(un)age=0.;
  if(age<.5){ if(un){ vec4 a=vec4(0.); float aw=0.; for(int i=0;i<8;i++){ float an=float(i)*.7854+.39; ivec2 e=ivec2(px+vec2(cos(an),sin(an))*((i&1)==0?5.:11.)); if(any(lessThan(e,ivec2(0)))||any(greaterThanEqual(e,ivec2(uFull)))) continue; if(zGap(texelFetch(tHD,e,0).g,zz,km,m.a)<.25){ a+=lg(texelFetch(tHC,e,0)); aw+=1.; } } if(aw>0.) sb=mix(sb,a/aw,.75); } else sb=mix(sb,lg(texture(tHC,uv)),.6); o0=ul(fresh?mix(sb,cu,.5):sb); o1=vec4(km,zz,vis,fresh?1.:0.); return; }
  float mv=length(uDCam)/(km*1000.*uTU.w); // how many pixels the clouds slide because the camera moved
  vec4 sg=sqrt(max(m2-m*m,vec4(0.)))*mix(3.2,1.5,sat(mv*.2)),h=clamp(lg(hist(uv)),min(mn,m-sg)-.006,max(mx,m+sg)+.006);
  if(fresh){ age=min(age+1.,12.); h=mix(h,cu,max(1./age,mix(.16,.45,sat(mv*.12)))); } else h=mix(h,sb,age<1.5?.05:.05*sat(mv*.10)); o0=ul(h); o1=vec4(mix(hd.r,km,.25),zz,mix(hd.b,vis,.10),age); }`;
const ORDER = { 1: [0], 2: [0, 3, 1, 2], 3: [4, 0, 8, 2, 6, 1, 7, 3, 5], 4: [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12] }; // which pixel of a block is next
export class Clouds {
  constructor(eng) {
    this.e = eng; const r = eng.r, q = eng.q.cloud, gl = eng.gl; const mk = (n, frag) => { const t = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, format: THREE.RedFormat, type: THREE.UnsignedByteType }); const x = t.texture; x.format = THREE.RedFormat; x.type = THREE.UnsignedByteType; x.minFilter = x.magFilter = THREE.LinearFilter; x.wrapS = x.wrapT = x.wrapR = THREE.RepeatWrapping; x.generateMipmaps = false; const p = new Pass(CONST + `uniform float uZ; in vec2 vUv; out vec4 o;
      vec3 h33(vec3 p,float n){ p=mod(p,n); vec3 q=fract(p*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yxx)*q.zyx); }
      float wor(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; float d=1.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z); vec3 r=g+h33(i+g,n)*.95-f; d=min(d,dot(r,r)); } return 1.-sqrt(d); }
      float gn(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; vec3 w=f*f*f*(f*(f*6.-15.)+10.); float s=0.; for(int k=0;k<8;k++){ vec3 g=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 v=normalize(h33(i+g+17.,n)*2.-1.); vec3 a=mix(1.-w,w,g); s+=dot(v,f-g)*a.x*a.y*a.z; } return s; }
      ${frag}`, { uZ: { value: 0 } }); for (let z = 0; z < n; z++) { p.uniforms.uZ.value = (z + 0.5) / n; r.setRenderTarget(t, z); r.render(p.scene, new THREE.Camera()); } r.setRenderTarget(null); p.material.dispose();
      gl.bindTexture(gl.TEXTURE_3D, r.properties.get(x).__webglTexture); gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); r.resetState(); return x; };
    u('tBase', mk(128, `void main(){ vec3 p=vec3(vUv,uZ); float per=0.,a=1.,n=4.,s=0.; for(int i=0;i<5;i++){ per+=a*gn(p,n); s+=a; a*=.55; n*=2.; } per=sat(per/s*1.9+.5); float w1=wor(p,4.)*.62+wor(p,8.)*.26+wor(p,16.)*.12; float w2=wor(p,9.)*.6+wor(p,18.)*.27+wor(p,34.)*.13; float pw=sat(remap(per,(1.-w1)*.72,1.,0.,1.)); pw=mix(per*.6,1.,w1)*.55+pw*.45; float v=sat(remap(pw,(1.-w2)*.42,1.,0.,1.)); o=vec4(smoothstep(.14,.86,v)); }`));
    u('tDetl', mk(q.detail || 128, `void main(){ vec3 p=vec3(vUv,uZ); float w=wor(p,4.)*.47+wor(p,8.)*.27+wor(p,16.)*.16+wor(p,30.)*.10; o=vec4(smoothstep(.20,.84,w)); }`));
    u('uCl', new THREE.Vector4(0.42, 1500, 1900, 0.040)); u('uClW', new THREE.Vector4(0, 0, 0, 1)); u('uCirr', new THREE.Vector4(0.55, 0, 0, 0)); u('uFr', 0); u('uMaxD', 90000); u('uFlash', 0); u('uFlashP', new THREE.Vector3()); u('uClH', new THREE.Vector2()); u('uTU', new THREE.Vector4(3, 0, 0, 1e-3)); u('uFull', new THREE.Vector2(1, 1));
    // the plan of the field, drawn again only when the weather changes
    this.plan = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); this.pPlan = new Pass(PLAN, pick('uCl')); u('tWx', this.plan.texture); U.tWx.value = this.plan.texture;
    const n = ['uAtm', 'tTrans', 'tMulti', 'tIrr', 'tSky', 'uSun', 'uCamKm', 'tBase', 'tDetl', 'tWx', 'uCl', 'uClW', 'tDepth', 'uNF', 'uFull', 'uTU', 'uCamR', 'uCam', 'uSunE', 'uMoon', 'uMoonE', 'uGround', 'uFr', 'uMaxD', 'uFlash', 'uFlashP', 'tTSh', 'tCSh', 'uCShO', 'uShSlant', 'uClH', 'tShad', 'uShM', 'uShP', 'uShB', 'uShS'];
    this.march = new Pass(MARCH.replace(/GAIN/g, '3.3').replace(/LIGHT/g, q.light).replace(/SUN0/g, q.light > 4 ? '32.' : '44.').replace(/SHAFT/g, q.shaft || 10).replace(/WALK/g, Math.round(q.steps * 2)), pick(...n));
    this.res = new Pass(RESOLVE, { tC: { value: null }, tD: { value: null }, tHC: { value: null }, tHD: { value: null }, uLow: { value: new THREE.Vector2() }, uReset: { value: 1 }, ...pick('uCamR', 'uDCam', 'uPrevVP', 'uFull', 'uTU', 'tDepth', 'uNF') });
    // shadow map: optical depth towards the light over a 52 km square that follows the camera
    this.sh = rt(1024, 1024, { format: THREE.RedFormat }); this.pSh = new Pass(CONST + CLOUD + `uniform vec4 uCShO; uniform vec3 uShSlant; in vec2 vUv; out vec4 o; void main(){ vec2 p=(vUv-.5)/uCShO.z+uCShO.xy; float tau=0.; const int N=9; float dy=uCl.z/float(N); float l=sqrt(1.+dot(uShSlant.xy,uShSlant.xy)); for(int i=0;i<N;i++){ float y=uCl.y+(float(i)+.5)*dy; vec3 q=vec3(p.x-uShSlant.x*(y-uShSlant.z),y,p.y-uShSlant.y*(y-uShSlant.z)); tau+=cloudLo(q,0.)*dy; } tau*=uCl.w*min(l,4.); o=vec4(.16+.84*exp(-tau*.40)); }`, pick('tBase', 'tDetl', 'tWx', 'uCl', 'uClW', 'uCShO', 'uShSlant'));
    U.tCSh.value = this.sh.texture; this.div = q.div; this.wind = new THREE.Vector2(6, 3); this.off = new THREE.Vector2(0, 0); this.k = 0;
    // density at the camera for turbulence, white-out and rain
    this.probe = rt(1, 1, { type: THREE.UnsignedByteType, min: THREE.NearestFilter, mag: THREE.NearestFilter }); this.pPr = new Pass(CONST + CLOUD + `uniform vec3 uCam; out vec4 o; void main(){ float s=0.; for(int i=0;i<5;i++){ vec3 p=uCam+vec3(sin(float(i)*2.4),.2*float(i)-.4,cos(float(i)*2.4))*18.; s+=cloudAt(p,0.); } o=vec4(s/5.,sat(-wxD(wxAt(uCam.xz,0.))/300.),0.,1.); }`, pick('tBase', 'tDetl', 'tWx', 'uCl', 'uClW', 'uCam')); this.pb = new Uint8Array(4); this.inCloud = 0; this.inS = 0; this.cover = 0; // inS: how deep in a cloud the camera is, eased
  }
  // real photographs of ice clouds and of mackerel cloud, laid flat: one channel each
  async high(base, sizes) { const r = this.e.r, a = await Promise.all(['ice', 'flakes'].map(n => bitmap(`${base}tex/${n}.webp`, sizes[n], this.e.q.tex < 1024 && this.e.q.casc < 2 ? 1024 : 0))), t = a.map(b => imageTexture(r, b, { mips: false })), S = a[0].width; const o = this.hi = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, format: THREE.RGFormat, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.max(4, this.e.q.aniso) }); const p = new Pass(`uniform sampler2D tA,tB; in vec2 vUv; out vec4 o; void main(){ o=vec4(textureLod(tA,vUv,0.).r,textureLod(tB,vUv,0.).r,0.,1.); }`, { tA: { value: t[0] }, tB: { value: t[1] } }); p.render(r, o); r.setRenderTarget(null); u('tHigh', null).value = o.texture; p.material.dispose(); t.forEach(x => x.dispose()); a.forEach(b => b.close && b.close()); }
  resize(w, h) { this.W = w; this.H = h; const n = this.div, a = Math.ceil(w / n), b = Math.ceil(h / n); for (const k of ['a', 'b', 'c']) { this[k] && this[k].dispose(); this[k] = k === 'a' ? rt(a, b, { count: 2, min: THREE.NearestFilter, mag: THREE.NearestFilter }) : rt(w, h, { count: 2 }); } this.res.uniforms.uLow.value.set(a, b); U.uFull.value.set(w, h); this.reset = 1; }
  before(eng, dt) {
    const O = this.off, c = U.uCl.value, key = c.x + ',' + c.y + ',' + c.z; O.x = (O.x - this.wind.x * dt) % 1e6; O.y = (O.y - this.wind.y * dt) % 1e6; U.uClW.value.x = O.x; U.uClW.value.y = O.y; U.uClH.value.set(c.y, c.z);
    const heap = c.x > 0.75 || !this.puffs; if (heap !== this.heap) { this.heap = heap; this.reset = 1; this.k = 0; } /* only a storm needs the solid, marched clouds */ if (!heap) this.puffs.update(O, c.x);
    if (key !== this.key) { this.key = key; if (heap) this.pPlan.render(eng.r, this.plan); this.k = 0; } if (this.reset || eng.post.reset) this.k = 0; if (this.k++ % (heap ? 4 : 2)) return; // the shadow map moves slowly: every fourth picture is enough
    const s = U.uSun.value.y > -0.1 ? U.uSun.value : U.uMoon.value, sy = Math.max(s.y, 0.07); U.uShSlant.value.set(-s.x / sy, -s.z / sy, 0); const P = eng.pos, k = 52000 / 1024; U.uCShO.value.set(Math.round(P.x / k) * k, Math.round(P.z / k) * k, 1 / 52000, c.x > 0.01 ? 1 : 0); if (heap) this.pSh.render(eng.r, this.sh); else this.puffs.shadows(eng.r, this.sh);
  }
  after(eng, dt) {
    this.inS += (this.inCloud - this.inS) * (1 - Math.exp(-Math.max(dt, 0) * 2.5)); if (!this.heap) { const p = this.puffs; this.inCloud = p.inCloud; this.cover = p.cover; p.draw(eng.r, this.c, this.b, this.inS); this.reset = 0; return; } const r = eng.r, n = this.div, c = ORDER[n][eng.frame % (n * n)], cr = U.uCamR.value; U.uFr.value = Math.floor(eng.frame / (n * n)) * 7 + eng.frame; U.uTU.value.set(n, c % n, Math.floor(c / n), 2 * cr[2].length() / this.H); this.march.render(r, this.a);
    const f = this.res.uniforms; f.tC.value = this.a.textures[0]; f.tD.value = this.a.textures[1]; f.tHC.value = this.b.textures[0]; f.tHD.value = this.b.textures[1]; f.uReset.value = this.reset || eng.post.reset ? 1 : 0; this.res.render(r, this.c);[this.b, this.c] = [this.c, this.b]; U.tCloud.value = this.b.textures[0]; U.tCloudD.value = this.b.textures[1]; this.reset = 0;
    if (!this.busy && eng.frame % 6 === 0) { this.busy = true; this.pPr.render(r, this.probe); r.readRenderTargetPixelsAsync(this.probe, 0, 0, 1, 1, this.pb).then(() => { this.inCloud = this.pb[0] / 255; this.cover = this.pb[1] / 255; this.busy = false; }, () => { this.busy = false; }); }
  }
}
export async function install(eng, wd, sizes) { const c = new Clouds(eng); await c.high('./data/', sizes); c.puffs = await loadPuffs(eng, './data/', sizes); return eng.clouds = eng.add(c); }
