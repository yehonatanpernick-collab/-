// Terrain: quadtree level of detail drawn as instanced grids, photo-based ground layers, rivers, roads, towns.
import * as THREE from 'three';
import { Pass, rt, U, u, pick, HEAD, WORLD, H_STEP, H_BASE } from '../core.js';
import { CONST, ATM, ATM_LUT, HEIGHT, NENC, SHADOW, IRR } from './glsl.js';
import { URBAN } from './urban.js';
import { AIRF } from '../world/airfields.js';
import { PAINT } from '../world/deck.js';

export const GROUND = `
uniform sampler2D tNrm; uniform highp sampler2DArray tCtl; uniform sampler2D tSdf; uniform highp sampler2DArray tMeso; uniform highp sampler2DArray tMicro; uniform highp sampler2DArray tScan; uniform sampler2D tFarm; uniform sampler2D tNoise; uniform vec2 uCamM;
vec2 fields(vec2 q,vec2 dx,vec2 dy){ return (vec2(textureGrad(tCtl,vec3(q,0.),dx,dy).a,textureGrad(tCtl,vec3(q,1.),dx,dy).a)*255.-128.)*.125; } // metres to the two families of field borders
float hash11(float p){ return hash12(vec2(p,p*.37+4.1)); }
vec2 quart(vec2 p,float k){ return k<.25?p:k<.5?vec2(-p.y,p.x):k<.75?-p:vec2(p.y,-p.x); }
vec3 tap2(float l,vec2 p,float k){ // two offset taps so the 2 km photo tile never visibly repeats
  float i=k*7.; float f=fract(i); float a=floor(i); vec2 oa=sin(vec2(3.,7.)*a),ob=sin(vec2(3.,7.)*(a+1.)); vec2 dx=dFdx(p),dy=dFdy(p); vec3 A=textureGrad(tMeso,vec3(p+oa,l),dx,dy).rgb,B=textureGrad(tMeso,vec3(p+ob,l),dx,dy).rgb; float w=smoothstep(.2,.8,f-.12*dot(A-B,vec3(1.))); return mix(A,B,w); }
`;
const VERT = HEAD + CONST + ATM + ATM_LUT + HEIGHT + `
in vec3 position; in vec4 aNode; uniform mat4 uVP; uniform float uLodR; uniform vec3 uSun,uSunE,uMoon,uMoonE; out vec3 vRp; out vec3 vWp; out vec3 vSunC; out vec3 vMoonC;
void main(){ vec2 g=position.xz; float sz=aNode.z,lod=aNode.w; vec2 xz=aNode.xy+g*sz; float h=hTex(ivec2((xz+32768.)/16.)); vec3 dd=vec3(xz.x,h,xz.y)-uCam; float d=length(dd); float r=uLodR*exp2(lod); float m=sat((d-r*.78)/(r*.2)); vec2 fr=fract(g*GRID*.5)*2./GRID; xz-=fr*sz*m;
  h=lod<1.5?hCub(xz):hBil(xz); vec2 rel=(aNode.xy-uCam.xz)+(g-fr*m)*sz; vWp=vec3(xz.x,h,xz.y); vRp=vec3(rel.x,h-uCam.y-curve(rel),rel.y); gl_Position=uVP*vec4(vRp,1.); float km=max(h,0.)*1e-3; vSunC=uSunE*sunT(km,uSun.y); vMoonC=uMoonE*sunT(km,uMoon.y); }
`;
const FRAG = HEAD + CONST + NENC + HEIGHT + GROUND + SHADOW + IRR + `
uniform vec4 uDet; // uDet: x fine ground detail on, y distance at which small buildings stop being drawn
uniform vec3 uSun,uMoon; in vec3 vRp;
` + PAINT + URBAN + AIRF + `
uniform sampler2D tFarmT; uniform float uTime,uLights,uWet,uSnowL; 
in vec3 vWp; in vec3 vSunC; in vec3 vMoonC; layout(location=0) out vec4 o;
uniform vec3 uSkyW; 
vec3 strata(float h,float n,float red){ float b=h+n*34.; float k=b/96.; vec4 s=texture(tNoise,vec2(k*.37,.23)),t=texture(tNoise,vec2(k*1.9+.4,.61)); float m=.62*s.r+.38*t.g; vec3 a=vec3(.47,.20,.105),c=vec3(.60,.36,.215),d=vec3(.34,.135,.075),e=vec3(.66,.49,.335); vec3 q=mix(d,a,smoothstep(.30,.46,m)); q=mix(q,c,smoothstep(.50,.58,m)); q=mix(q,e,smoothstep(.63,.70,m)*(1.-.5*red)); return q; }
void main(){
  vec2 xz=vWp.xz, lx=vRp.xz+uCamM; float dist=length(vRp); vec2 gx=dFdx(vRp.xz),gy=dFdy(vRp.xz); vec3 V=-vRp/dist; if(vWp.y<-2.5) discard;
  vec4 nz=texture(tNoise,lx/1024.),nf=texture(tNoise,lx/128.),nl=texture(tNoise,xz/13000.);
  vec2 muv=(xz+32768.)/65536.; vec2 wuv=muv+((nz.rg-.5)*46.+(nf.ba-.5)*14.)/65536.;
  vec3 A=texture(tCtl,vec3(wuv,0.)).rgb,B=texture(tCtl,vec3(wuv,1.)).rgb,C=texture(tCtl,vec3(wuv,2.)).rgb;
  vec2 ne=nDec(texture(tNrm,muv).rg); vec3 N=normalize(vec3(ne.x,sqrt(max(.02,1.-dot(ne,ne))),ne.y)); vec3 N0=N; float slope=length(N.xz)/N.y; float ao=B.r; float h=vWp.y;
  float det=nz.b*.6+nf.r*.4; float tone=nl.r*.65+nz.a*.35;
  float ds=smoothstep(.35,.62,A.b+(nz.g-.5)*.5); float warm=sat((tone-.5)*2.4+.5);
  vec2 mp=lx/2048.; 
  // --- base cover
  vec3 alb=tap2(2.,mp*1.0,nl.g)*mix(vec3(.72,.88,.56),vec3(1.05,.98,.62),warm)*mix(1.06,.86,B.b); float rough=.95; float mic=0.; float micA=1.; float canopy=0.; // sc: which ground scan lies here, scK its strength, scB how much bare stone or soil shows, bare its colour
  float sc=step(.5,warm+(nf.g-.5)*.5),scK=1.,scB=.8; vec3 bare=mix(vec3(.230,.190,.135),vec3(.245,.226,.188),nz.r); vec4 rot=vec4(0.); float fh=0.,paved=0.; // rot: rows of a field, along and across in metres; fh: height of its furrows
  float alt=smoothstep(1250.,1950.,h+420.*(nz.r-.5)); if(ds<.99){ float rk=sat(alt*.9+smoothstep(.52,.86,slope+(nf.g-.5)*.35+(nz.b-.5)*.25)); rk=max(rk,smoothstep(.62,.9,C.g*0.+(nz.b-.35)*alt*2.)); if(rk>.01){ vec3 r=tap2(3.,mp*1.,nl.b)*vec3(.92,.89,.84); alb=mix(alb,r,smoothstep(.25,.75,rk+(luma(alb)-.12)*.8)); mic=mix(mic,2.,step(.5,rk)); sc=rk>.30+(nf.g-.5)*.3?2.:sc; scB=mix(scB,1.,rk); bare=mix(bare,vec3(.285,.272,.252)*(.85+.3*nl.b),rk); } }
  // --- farmland from the photo mosaic
  if(A.g>.3&&ds<.9){ float fm=smoothstep(.42,.58,A.g+(nz.r-.5)*.18); vec2 dx=gx/8192.,dy=gy/8192.,fq=fract(lx/8192.); float px=max(length(gx),length(gy)); vec2 e=fields(fq,dx,dy); bool e0=abs(e.x)<abs(e.y); float a=e0?abs(e.x):abs(e.y); vec2 ps=vec2(0.);
    if(a<6.5&&px<9.){ float t=1.5/2048.; vec2 x1=fields(fq+vec2(t,0.),dx,dy)-fields(fq-vec2(t,0.),dx,dy),y1=fields(fq+vec2(0.,t),dx,dy)-fields(fq-vec2(0.,t),dx,dy),g=e0?vec2(x1.x,y1.x):vec2(x1.y,y1.y); ps=g/max(length(g),1e-3)*sign(e0?e.x:e.y)*(6.5-a)*smoothstep(9.,4.,px); } // the photo is read a little inside the field, so its soft borders never show
    vec2 fi=fract(fq+ps/8192.); vec3 f=textureGrad(tFarm,fi,dx,dy).rgb; float re=textureGrad(tFarm,fq,dx,dy).a*31.875-5.; /* metres outside the edge of a lane */ float dr=floor(texelFetch(tCtl,ivec3(ivec2(fi*2048.),2),0).a*255.+.5),lf=luma(f),gr=(f.g-f.r)/(f.g+f.r+.01); f*=mix(vec3(.80,.80,.74),vec3(.92,.84,.70),warm);
    if(fm>.5)sc=step(.5,nz.b);
    if(dr>.5){ vec2 pm=fq*8192.; float k=hash11(dr+.5),k2=hash11(dr+31.),k3=hash11(dr+77.),th=(dr-1.)/255.*PI; vec2 al=vec2(cos(th),sin(th)),ac=vec2(-al.y,al.x); float u=dot(pm,ac),v=dot(pm,al),wu=abs(dot(gx,ac))+abs(dot(gy,ac))+.01,hw=mix(7.,13.,k); bool hd=a<hw; if(hd){ u=a; wu=px+.01; } f*=.86+.28*k2; // rows along the field, and around it at its ends
      float crop=smoothstep(.0,.07,gr),soil=(1.-crop)*smoothstep(.34,.25,lf),sw=mix(6.,12.,k); f*=1.+(.16-.06*soil)*(dsh(u,sw*2.,sw,wu)-.5)*sat(1.5-wu/sw); // bands of work
      if(crop>.5&&k3<.11)f=mix(f,vec3(.40,.335,.038)*(.88+.24*nf.g),.88); else if(crop>.5&&k3>.935){ float r=dsh(u,2.,1.15,wu); f=mix(vec3(.17,.135,.085),vec3(.155,.088,.30)*(.75+.5*nf.g),r); fh=r*.35; crop=0.; } // rape in flower, lavender
      float tr=(dsh(u-hw,18.+6.*floor(k2*2.5),.42,wu)+dsh(u-hw-1.9,18.+6.*floor(k2*2.5),.42,wu))*(hd?0.:1.); f=mix(f,mix(vec3(.17,.13,.085),f*.6,.45),tr*.75*(1.-soil)); // wheel tracks
      f*=1.-.34*(1.-dsh(u,.76,.44,wu))*crop*sat(1.-wu/.7); fh+=crop*.10*sat(1.-wu/.5); if(fm>.5){ sc=crop>.5?step(.5,k):7.; rot=vec4(v,u,1.,0.); scK=mix(.62,1.,soil); scB*=.15; } if(hd)rot.z=0.; }
    else if(px<5.){ float sy=1.-f.b/max(max(f.r,f.g),.01),nr=smoothstep(5.,2.,px),dk=smoothstep(.40,.60,(.085-lf)*12.+.5+(nf.r-.5)*.6),yd=smoothstep(.42,.58,(.17-sy)*4.5+.5+(nf.g-.5)*.4)*smoothstep(.10,.16,lf)*smoothstep(1.5,8.,re); vec3 q=mix(alb*mix(.8,1.15,sat(lf*2.5)),lf*vec3(.70,.655,.575)*(.85+.3*nf.b),yd); q=mix(q,vec3(.040,.054,.020),dk*.9); f=mix(f,q,nr*.92); if(fm>.5&&nr>.5){ sc=yd>.5?4.:dk>.5?5.:sc; if(yd>.5){ sc=3.; scB=0.; } } } // yards and wood edges: the soft photo only says what lies here
    float vw=.45+1.5*nf.r*nz.b,ve=bx(a,vw,px),lane=hash12(floor(pow(nz.b,1.)*9.)+vec2(e0?3.:8.,floor(nz.r*5.)))>.55?1.:0.; f=mix(f,mix(vec3(.060,.082,.026),vec3(.175,.155,.070),nf.g),ve*.9); f=mix(f,vec3(.33,.285,.21)*(.75+.5*nf.b),(bx(abs(a)-.82,.34,px)*.8+bx(a,1.5,px)*.25)*lane);
    bool on=false; if(re<3.+px){ float w=max(px,.04),rd=ins(re,w); f=mix(f,vec3(.27,.235,.18)*(.7+.6*nf.b),ins(re-.5-1.1*nf.r,w)*.75); vec3 as=vec3(.118,.116,.112)*(.84+.32*nf.g)*(1.-.10*bx(abs(re+1.9)-.55,.35,w)); as=mix(as,vec3(.52),bx(re+.30,.07,w)*.75); f=mix(f,as,rd); on=rd*fm>.5; if(on){ sc=6.; scB=0.; scK=.7; rot.z=0.; fh=0.; } paved=max(paved,rd*fm); }
    alb=mix(alb,f,fm); mic=on?6.:fm>.5?7.:mic; micA=mix(1.,.55,fm); }
  // --- desert: red sand, pale slickrock on the plateau, scrub flats
  if(ds>.01){ float hi=smoothstep(860.,1020.,h+180.*(nz.r-.5)); vec3 r=tap2(4.,mp*1.,nl.b)*vec3(.98,.86,.74); vec3 s=tap2(7.,mp*1.,nl.g)*vec3(.98,.80,.63); vec3 g=tap2(5.,mp*1.,nl.r)*vec3(.94,.84,.70); vec3 q=mix(r,s,smoothstep(.3,.7,hi*(.35+.9*nl.a)+(nf.g-.5)*.3)); q=mix(q,g,smoothstep(.55,.75,nl.g+(nz.a-.5)*.4)*.7); float st=smoothstep(.16,.5,slope+(nf.r-.5)*.1); vec3 sr=strata(h,(nz.r-.5)*.8+(nl.r-.5)*2.5,hi); q=mix(q,sr*(.55+.9*det),st*.85); alb=mix(alb,q,ds); mic=ds>.5?4.:mic; if(ds>.5){ sc=3.; scB=.35; bare=alb*1.12; } }
  // --- forest canopy
  float fd=A.r*(1.-ds*.0); float fm=smoothstep(.34,.62,fd+(nf.r-.5)*.5+(nz.g-.5)*.35); if(fm>.01){ float br=smoothstep(.35,.65,C.g+(nz.a-.5)*.6); vec3 c=vec3(0.); if(br<.99)c+=(1.-br)*tap2(0.,mp*1.15,nl.b)*vec3(1.02,1.12,.55); if(br>.01)c+=br*tap2(1.,mp*1.15,nl.r)*mix(vec3(.50,.66,.36),vec3(.62,.74,.36),warm); alb=mix(alb,c,fm*(1.-ds*.55)); canopy=fm*(1.-ds); mic=fm>.5?1.:mic; if(fm>.5&&ds<.5){ sc=5.; scB=.35; bare=vec3(.115,.088,.060); } }
  // --- cliffs: side-projected rock
  float cl=smoothstep(.78,1.15,slope+(nf.b-.5)*.45); if(ds<.5)cl*=1.; else cl=smoothstep(.62,1.0,slope+(nf.b-.5)*.3);
  vec3 dN=vec3(0.); if(cl>.01){ float lay=ds>.5?3.:2.; vec2 ax=abs(N0.xz); bool zx=ax.x>ax.y; vec2 s1=vec2(zx?lx.y:lx.x,h); vec2 q1=s1/vec2(150.,110.),q2=s1/31.; vec3 m1=texture(tMicro,vec3(q1.x,-q1.y,lay)).rgb,m2=texture(tMicro,vec3(q2.x,-q2.y,lay)).rgb; vec2 t=(m1.rg*2.-1.)*1.25+(m2.rg*2.-1.)*.9*smoothstep(7000.,1500.,dist); dN=zx?vec3(0.,t.y,t.x):vec3(t.x,t.y,0.); float l=m1.b*2.*mix(1.,m2.b*2.,smoothstep(6000.,1200.,dist)*.8); float kn=smoothstep(900.,120.,dist); if(kn>.01){ vec2 q3=s1/7.3; vec3 m3=texture(tMicro,vec3(q3.x,-q3.y,lay)).rgb; l*=mix(1.,m3.b*2.,kn*.75); t+=(m3.rg*2.-1.)*.7*kn; dN=zx?vec3(0.,t.y,t.x):vec3(t.x,t.y,0.); } vec2 q0=s1/vec2(560.,420.); vec3 m0=texture(tMicro,vec3(q0.x,-q0.y,lay)).rgb; t=(m0.rg*2.-1.)*1.5+t; l*=mix(.72,1.28,smoothstep(.25,.8,m0.b)); dN=zx?vec3(0.,t.y,t.x):vec3(t.x,t.y,0.); float run=texture(tNoise,vec2((s1.x+150.*nz.r+40.*nf.r)/1300.,h/3100.)).g*.72+nz.b*.28; vec3 rc=mix(mix(vec3(.205,.188,.168),vec3(.27,.255,.235),sat(alt+nz.a-.5)),strata(h,(nz.r-.5)*.5+(nl.r-.5)*2.5,smoothstep(860.,1020.,h)),ds); rc*=mix(vec3(.70,.68,.66),vec3(1.14,1.10,1.03),smoothstep(.34,.64,run)); rc*=mix(.35,1.,smoothstep(.25,1.1,l))*mix(.75,1.25,sat(l-.4)); if(ds<.5){ float gr=smoothstep(.10,.34,dN.y*.7+(nf.g-.5)*.5-slope*.10+.12)*smoothstep(1750.,1350.,h)*smoothstep(2.6,1.5,slope); rc=mix(rc,mix(vec3(.060,.082,.028),vec3(.135,.130,.055),nf.r)*(.6+.8*m2.b),gr*.85); } alb=mix(alb,rc,cl); canopy*=1.-cl; micA*=1.-cl; scK*=1.-cl; rough=mix(rough,.85,cl); }
  // --- beaches
  float sand=smoothstep(4.6,2.2,h+(nf.r-.5)*2.6+slope*5.)*(1.-C.r*.8)*(1.-ds*.4); float trop=smoothstep(13000.,20000.,vWp.z); alb=mix(alb,mix(mix(vec3(.50,.425,.30),vec3(.62,.56,.43),nl.b),mix(vec3(.72,.63,.49),vec3(.86,.79,.67),nl.b*.6+nf.b*.4),trop),sand); alb*=mix(1.,mix(.5,.74,trop),smoothstep(mix(1.1,.55,trop),.1,h+(nf.g-.5)*.6)*sand); canopy*=1.-sand; if(sand>.5){ mic=4.; sc=4.; scK=1.; }
  // --- snow
  float sn=B.g+uSnowL+(nz.r-.5)*.16+(nf.g-.5)*.10-smoothstep(.75,1.7,slope)*.42-smoothstep(.25,.65,C.b)*2.; /* runways are kept clear of snow */ float sm=smoothstep(.47,.56,sn); if(sm>.01){ vec3 s=mix(vec3(.80,.84,.90),tap2(6.,mp*1.,nl.b)*1.05,.5); alb=mix(alb,s,sm); canopy*=1.-sm; rough=mix(rough,.55,sm); if(sm>.5){mic=5.;micA=1.;} scK*=1.-sm; dN*=1.-.6*sm; }
  // --- towns
  float em=0.; vec3 emc=vec3(0.); if(C.r>.25){ float t=smoothstep(.45,.55,C.r+(nz.r-.5)*.1); if(t>.01){ vec4 e; vec3 c=urbanGround(xz,lx,dist,nf,e); alb=mix(alb,c,t); emc=e.rgb*c*t; paved=e.a*t; canopy*=1.-t; if(t>.5){mic=e.a>.5?6.:0.; sc=e.a>.5?6.:0.; scB=0.; scK=.6;} rough=mix(rough,.8,t*e.a);} }
  // --- airfield grass
  if(C.b>.3){ float t=smoothstep(.4,.6,C.b+(nf.r-.5)*.15)*(1.-sm); vec3 g=mix(vec3(.105,.135,.045),vec3(.16,.155,.065),nz.g)*(.75+.5*nf.b); g*=1.+.07*sin(dot(lx,vec2(.97,.23))*.13); g=mix(g,vec3(.36,.23,.14)*(.7+.6*nf.b),ds); alb=mix(alb,g,t); mic=0.; canopy*=1.-t; if(t>.5){ float pv=airfield(vRp.xz,gx,gy,nf,nz,alb,rough); paved=max(paved,pv); sc=ds>.5?3.:step(.5,nz.g+(nf.g-.5)*.3); scK=.8; scB=.35; if(pv>.5){mic=6.;micA=.45;sc=6.;scB=0.;scK=.5;} } }
  // --- roads and rivers
  vec3 sd=texture(tSdf,muv).rgb; float gate=sd.b*63.75,fp=(length(dFdx(xz))+length(dFdy(xz)))*.5; if(gate<min(16.+.3*fp,54.)&&(C.r<.5||distance(xz,uDist[0].xy)>4700.)&&C.b<.35){ float s=(sd.g*255.-128.)*.5,a=abs(s),sx=dFdx(s),sy=dFdy(s),w=max(length(vec2(sx,sy)),.012); float e=w+.02,rd=ins(a-4.7,w)*sat(14./(w+9.)),sh=ins(a-5.6-1.5*nf.r,w+.6); alb=mix(alb,vec3(.235,.205,.155)*(.65+.6*nf.b),sh*.72);
    vec2 wa=dFdx(xz),wb=dFdy(xz),g=vec2(sx*wb.y-sy*wa.y,sy*wa.x-sx*wb.x)/max(abs(wa.x*wb.y-wa.y*wb.x),1e-6); float ok=smoothstep(.72,.9,length(g))*sat(1.5-w*.5); bool ew=abs(g.y)>abs(g.x); float u=ew?lx.x:lx.y,wu=ew?abs(gx.x)+abs(gy.x)+.01:abs(gx.y)+abs(gy.y)+.01;
    vec3 as=vec3(.080,.079,.078)*(.80+.4*nf.g)*(1.-.16*bx(abs(a-2.35)-.85,.32,w))*(1.+.10*bx(a-2.35,.35,w)); as*=1.-.35*ins(hash12(vec2(floor(u/23.),s>0.?1.:2.))-.16,.01)*ins(abs(a-2.35)-1.9,w); as=mix(as,vec3(.60,.60,.57),sat(bx(a-4.18,.085,w)+bx(s,.085,w)*dsh(u,11.,4.,wu))*ok*.9); alb=mix(alb,as,rd); canopy*=1.-sh; if(rd>.5){ mic=6.; sc=6.; scB=0.; scK=.7; } paved=max(paved,rd); }
  float riv=(abs(sd.r*255.-128.)*.063-1.)*13.+(nf.r-.5)*3.; float water=0.; if(riv<9.&&gate<min(12.+.3*fp,54.)){ float e=max(fwidth(riv),.6); water=smoothstep(e,-e,riv); alb=mix(alb,mix(alb*.6,vec3(.34,.31,.26)*(.6+.8*nf.b),.7),smoothstep(9.,2.,riv)*(1.-water)); canopy*=1.-water; }
  // --- small-scale detail near the viewer
  vec3 bump=vec3(0.); float hh=0.,reg=floor((nz.b+(nf.g-.5)*.10)*12.); scK*=smoothstep(6500.,3000.,dist)*(1.-water);
  if(scK>.01){ float k=hash11(reg+.5),sz=sc>5.5&&sc<6.5?1./15.876:1./47.628; vec2 of=vec2(hash11(reg+7.3),hash11(reg+3.1)); vec4 q1=textureGrad(tScan,vec3(lx.yx/341.3333,rot.z>.5?1.:sc),gx.yx/341.3333,gy.yx/341.3333),q2; if(rot.z>.5)q2=texture(tScan,vec3(rot.xy/47.628,sc)); else q2=textureGrad(tScan,vec3(quart(lx,k)*sz+of,sc),quart(gx,k)*sz,quart(gy,k)*sz);
    float l=mix(1.,4.*q1.r*q1.r,.65*scK)*mix(1.,4.*q2.r*q2.r,scK),b=sat(q2.g*(.45+1.1*q1.g)+q1.g*.30)*scB*scK,hu=(q2.b-.5+(q1.b-.5)*.7)*scK*(1.-ds)*step(sc,5.4); alb*=1.+hu*vec3(1.15,-.10,-.45); alb=mix(alb,bare,b)*l; hh=(q1.a*2.6+q2.a*(sc>5.5&&sc<6.5?.12:.62))*scK+fh; }
  float nearK=uDet.x*smoothstep(260.,30.,dist)*(1.-water); if(nearK>.01){ vec3 m1=texture(tMicro,vec3(lx/4.,mic)).rgb; alb*=mix(1.,m1.b*2.,nearK*.85); bump=vec3(m1.r*2.-1.,0.,1.-m1.g*2.)*nearK*.8; }
  { float a=dFdx(hh),b=dFdy(hh),dt=gx.x*gy.y-gx.y*gy.x; vec2 g=vec2(a*gy.y-b*gx.y,b*gx.x-a*gy.x)/(abs(dt)<1e-9?1e-9:dt); g*=step(fwidth(reg)+fwidth(sc),.01); g/=max(1.,length(g)/1.1); bump-=vec3(g.x,0.,g.y); }
  N=normalize(N0+dN*cl*.8+bump*(1.-canopy*.5));
  // --- light
  float ndl=dot(N,uSun); vec3 sp=vec3(vWp.x,h,vWp.z); float sh=0.; if(vSunC.r+vSunC.b>1e-5){ sh=terrShadow(sp); if(sh>.0)sh*=cloudShadow(sp); if(sh>.01&&dist<uShP.z)sh*=csm(vRp+N0*(.05+dist*.0012),sat(ndl)); }
  float d=sat(ndl); float wrap=sat((dot(N0,uSun)+.25)/1.25); d=mix(d,wrap*wrap*.9+.02,canopy*.75); float c=dot(-V,uSun); d*=1.+canopy*(.5*pow(sat(dot(V,uSun)),6.)-.12);
  vec3 L=alb*(vSunC*d*sh/PI); L+=alb*vMoonC*(sat(dot(N,uMoon))/PI)*1.;
  float cav=mix(1.,.62,canopy); vec3 amb=skyIrr(N)*ao*cav; vec3 bounce=(vSunC*sh*max(uSun.y,0.)/PI+skyIrr(vec3(0.,1.,0.)))*alb*(1.-ao)*.55; L+=alb*(amb+bounce);
  // wet or icy gloss
  float gl=max(uWet*(1.-canopy)*.5*(1.-cl),max(sm*.18,paved*.10)); if(gl>.01){ vec3 H=normalize(V+uSun); float a=mix(.35,.16,uWet); float a2=a*a; float nh=sat(dot(N,H)); float q=nh*nh*(a2-1.)+1.; float D=a2/(PI*q*q); float F=.04+.96*pow5(1.-sat(dot(V,H))); L+=vSunC*sh*sat(ndl)*D*F*.25*gl/max(.15,sat(dot(N,V)))*.8; L+=skyIrr(reflect(-V,N))*gl*(.04+.6*pow5(1.-sat(dot(N,V)))); }
  if(water>.01){ vec3 wn=normalize(vec3((texture(tNoise,lx/23.+uTime*vec2(.021,.013)).rg+texture(tNoise,lx/61.-uTime*vec2(.011,.017)).ba-1.)*.16,1.).xzy); vec3 R=reflect(-V,wn); R.y=abs(R.y); float F=.02+.98*pow5(1.-sat(dot(wn,V))); vec3 H=normalize(V+uSun); float nh=sat(dot(wn,H)); float a2=.0036; float q=nh*nh*(a2-1.)+1.; vec3 w=vec3(.012,.035,.034)*(vSunC*sh*max(uSun.y,0.)/PI+amb)*2.2+skyIrr(R)*F*ao+vSunC*sh*a2/(PI*q*q)*F*.3; L=mix(L,w,water); }
  L+=emc*uLights;
  o=vec4(L,1.); }
`;
const LEAF = 128, LEVELS = 10;
export class Terrain {
  constructor(r, world, q) {
    this.r = r; this.w = world; this.q = q; const G = q.grid;
    const tH = new THREE.DataTexture(world.q, 4096, 4096, THREE.RedIntegerFormat, THREE.UnsignedShortType); tH.internalFormat = 'R16UI'; tH.minFilter = tH.magFilter = THREE.NearestFilter; tH.unpackAlignment = 2; tH.needsUpdate = true; u('tHeight', tH); r.initTexture(tH);
    u('uCam', new THREE.Vector3()); u('uVP', new THREE.Matrix4()); u('uLodR', q.lodRange); u('uCamM', new THREE.Vector2()); u('uTime', 0); u('uLights', 0); u('uWet', 0); u('uSnowL', 0); u('uDet', new THREE.Vector4(q.micro ? 1 : 0, 9000 * (q.bld < 1 ? 0.6 : 1), 0, 0)); u('uSkyW', new THREE.Vector3());
    // normals + low-resolution heights, computed once on the GPU
    this.nrm = rt(4096, 4096, { type: THREE.UnsignedByteType, format: THREE.RGFormat, mips: true, min: THREE.LinearMipmapLinearFilter, aniso: q.aniso });
    new Pass(HEAD.slice(0, 0) + CONST + HEIGHT + NENC + `in vec2 vUv; out vec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float a=hTex(p+ivec2(-1,-1)),b=hTex(p+ivec2(0,-1)),c=hTex(p+ivec2(1,-1)),d=hTex(p+ivec2(-1,0)),e=hTex(p+ivec2(1,0)),f=hTex(p+ivec2(-1,1)),g=hTex(p+ivec2(0,1)),h=hTex(p+ivec2(1,1)); float gx=((c+2.*e+h)-(a+2.*d+f))/128.,gz=((f+2.*g+h)-(a+2.*b+c))/128.; vec3 n=normalize(vec3(-gx,1.,-gz)); o=vec4(nEnc(n.xz),0.,1.); }`, pick('tHeight', 'uCam')).render(r, this.nrm);
    u('tNrm', this.nrm.texture);
    this.lo = rt(2048, 2048, { format: THREE.RedFormat, mips: true, min: THREE.LinearMipmapLinearFilter });
    new Pass(CONST + HEIGHT + `in vec2 vUv; out vec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*2; o=vec4(.25*(hTex(p)+hTex(p+ivec2(1,0))+hTex(p+ivec2(0,1))+hTex(p+ivec2(1,1)))); }`, pick('tHeight', 'uCam')).render(r, this.lo);
    u('tHLo', this.lo.texture);
    // terrain shadow: height of the shadow plane above every spot for the current sun
    this.tsh = rt(q.terrShadow, q.terrShadow, { format: THREE.RGFormat }); u('tTSh', this.tsh.texture); u('uShDir', new THREE.Vector3(0, 1, 0));
    this.pSh = new Pass(CONST + `uniform sampler2D tHLo; uniform vec3 uShDir; in vec2 vUv; out vec4 o; void main(){ vec2 p=vUv*65536.; vec3 s=uShDir; float l=length(s.xz); float te=s.y/max(l,1e-4); vec2 d=s.xz/max(l,1e-4); float h0=textureLod(tHLo,vUv,0.).r; float mx=-2000.,w=20.; if(te<12.){ float tm=min(4200./max(te,.03),46000.); float t=40.; for(int i=0;i<72;i++){ float hh=textureLod(tHLo,(p+d*t)/65536.,clamp(log2(t/900.),0.,3.)).r; float c=max(hh,0.)-t*te; if(c>mx){mx=c;w=12.+t*.006*(1.+te*te);} t=t*1.075+14.; if(t>tm)break; } } o=vec4(mx,w,0.,1.); }`, pick('tHLo', 'uShDir'));
    // grid
    const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let z = 0; z <= G; z++) for (let x = 0; x <= G; x++) p.push(x / G, 0, z / G);
    for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { const a = z * (G + 1) + x, b = a + 1, c = a + G + 1, d = c + 1; if ((x + z) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); this.cap = 1600; this.inst = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', this.inst); g.instanceCount = 0; this.geo = g;
    const names = ['uAtm', 'tTrans', 'tMulti', 'tHeight', 'uCam', 'uVP', 'uLodR', 'uSun', 'uSunE', 'uMoon', 'uMoonE', 'tNrm', 'tCtl', 'tSdf', 'tMeso', 'tMicro', 'tScan', 'tFarm', 'tNoise', 'uCamM', 'tTSh', 'tCSh', 'uCShO', 'uShSlant', 'uClH', 'tShad', 'uShM', 'uShP', 'uShB', 'uShS', 'tIrr', 'uTime', 'uLights', 'uWet', 'uSnowL', 'uDet', 'uSkyW', 'uDist', 'uDistN', 'uAp', 'uAr', 'uPv', 'uPk', 'tDig', 'uRwN'];
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT.replace(/GRID/g, G.toFixed(1)), fragmentShader: FRAG, uniforms: pick(...names) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.shRow = 1e9; this.buildTree();
  }
  buildTree() { // min/max pyramid over 128 m leaves
    let n = 512, mn = this.w.mn, mx = this.w.mx; this.py = [[n, mn, mx]];
    while (n > 1) { const m = n >> 1, a = new Uint16Array(m * m), b = new Uint16Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = (y * 2) * n + x * 2; a[y * m + x] = Math.min(mn[i], mn[i + 1], mn[i + n], mn[i + n + 1]); b[y * m + x] = Math.max(mx[i], mx[i + 1], mx[i + n], mx[i + n + 1]); } this.py.push([m, a, b]); n = m; mn = a; mx = b; }
  }
  // camera in world metres, planes: frustum planes in camera-relative space
  select(cam, planes) {
    const a = this.inst.array, R = U.uLodR.value, py = this.py; let n = 0; const cap = this.cap;
    const rec = (l, x, z) => {
      const [m, mn, mx] = py[l], s = LEAF << l, hi = mx[z * m + x] * H_STEP + H_BASE; if (hi < -2) return true;
      const lo = Math.max(-3, mn[z * m + x] * H_STEP + H_BASE), x0 = x * s - WORLD / 2 + 8, z0 = z * s - WORLD / 2 + 8;
      const dx = Math.max(x0 - cam.x, 0, cam.x - x0 - s), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - s), dy = Math.max(lo - cam.y, 0, cam.y - hi), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > R * (1 << l)) return false;
      const fx = x0 + s / 2 - cam.x, fz = z0 + s / 2 - cam.z, drop = (fx * fx + fz * fz) / 12720000, cy = (lo + hi) / 2 - cam.y - drop, ey = (hi - lo) / 2 + 20 + (l > 5 ? s * 0.02 : 0);
      for (const p of planes) if (p.x * fx + p.y * cy + p.z * fz + p.w < -(Math.abs(p.x) * s / 2 + Math.abs(p.y) * ey + Math.abs(p.z) * s / 2)) return true;
      if (l === 0 || d > R * (1 << (l - 1))) { if (n < cap) { const i = n++ * 4; a[i] = x0; a[i + 1] = z0; a[i + 2] = s; a[i + 3] = l; } return true; }
      const ox = cam.x > x0 + s / 2 ? 1 : 0, oz = cam.z > z0 + s / 2 ? 1 : 0;
      for (const [i, j] of [[ox, oz], [1 - ox, oz], [ox, 1 - oz], [1 - ox, 1 - oz]]) { const cx = x * 2 + i, cz = z * 2 + j; if (!rec(l - 1, cx, cz)) { const [k, a0, b0] = py[l - 1]; if (b0[cz * k + cx] * H_STEP + H_BASE > -2 && n < cap) { const q = n++ * 4; a[q] = cx * s / 2 - WORLD / 2 + 8; a[q + 1] = cz * s / 2 - WORLD / 2 + 8; a[q + 2] = s / 2; a[q + 3] = l - 1; } } }
      return true;
    };
    rec(LEVELS - 1, 0, 0); this.geo.instanceCount = this.count = n; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 4); this.inst.needsUpdate = true;
  }
  updateShadow(force) { // refreshed in strips as the sun moves
    const s = U.uShDir.value, cur = U.uSun.value.y > -0.06 ? U.uSun.value : U.uMoon.value, r = this.r, T = this.tsh, S = T.height;
    if (force || (this.shRow >= S && s.distanceToSquared(cur) > 4e-6)) { s.copy(cur); this.shRow = 0; }
    if (this.shRow >= S) return; const k = force ? S : Math.ceil(S / 12);
    T.scissorTest = true; T.scissor.set(0, this.shRow, S, k); this.pSh.render(r, T); T.scissorTest = false; this.shRow += k;
  }
}
