// Ground: terrain, roads, kerbs and paving. Street detail near the player comes from a distance field drawn from the real road network.
import * as T from 'three';
// photographed materials (Poly Haven, CC0): tile size in metres, mean colour in linear light
export const SURF = {'grass':[2.2,0.2828,0.2092,0.0944],'rock':[3.0,0.3857,0.3267,0.263],'sand':[6,0.2507,0.1867,0.1588],'asphalt':[2.0,0.0476,0.0463,0.0434],'concrete':[3.0,0.3551,0.3175,0.2633],'paver':[2.0,0.16,0.1385,0.1128],'slab':[2.0,0.2181,0.1993,0.1635],'granite':[1.5,0.1284,0.1047,0.0855],'york':[2.6,0.198,0.1636,0.1241],'brickpave':[2.0,0.2065,0.1533,0.1122],'mosaic':[1.7,0.1539,0.1363,0.1137],'cobble':[1.6,0.1864,0.1658,0.1221],'beige':[2.4,0.2071,0.1457,0.0894],'plaster':[3.0,0.4288,0.3862,0.3318],'stucco':[2.6,0.3993,0.3588,0.3447],'ashlar':[2.2,0.3722,0.2848,0.1743],'rough':[2.4,0.4272,0.3324,0.2356],'stone':[2.4,0.4208,0.3362,0.2279],'clad':[3.6,0.4004,0.3744,0.3517],'brick':[2.9,0.1507,0.1028,0.0632],'redbrick':[2.1,0.4027,0.1772,0.0929],'tile':[2.0,0.093,0.0877,0.0742],'form':[3.0,0.2063,0.1944,0.1755],'timber':[2.4,0.2013,0.1268,0.0776],'oldwood':[2.0,0.0789,0.0558,0.0422],'rooftile':[1.9,0.26,0.0899,0.0389],'slate':[2.2,0.1603,0.1664,0.1654],'shingle':[3.0,0.1573,0.1515,0.133],'tarmac':[13,0.1177,0.1153,0.1209]};
export const KERB = .13;
// what the streets of each place are made of: paving, tint, pattern (1 concrete flags, 2 mosaic waves, 3 tactile strip), kerb (1 blue/red and white paint, 2 black and white), kerb width, pavement width, asphalt tone, yellow centre lines, walls, roof
export const PLACE = {
  telaviv: { wa: [.006,.034,.05], wb: [.02,.12,.125], pave: 'paver', tint: [1.75, 1.7, 1.62], pat: 0, kerb: 1, kw: .15, sw: 3.2, asp: .125, walls: ['plaster', 'clad', 'concrete'], roof: 'concrete' },
  jerusalem: { wa: [.01,.03,.04], wb: [.03,.06,.06], pave: 'slab', tint: [1.9, 1.72, 1.4], pat: 0, kerb: 1, kw: .15, sw: 2.8, asp: .125, walls: ['stone', 'rough', 'ashlar'], roof: 'concrete' },
  nyc: { wa: [.008,.026,.032], wb: [.02,.045,.045], pave: 'concrete', tint: [.86, .88, .92], pat: 1, kerb: 0, kw: .15, sw: 4.6, asp: .1, yc: 1, walls: ['brick', 'redbrick', 'ashlar'], roof: 'concrete' },
  paris: { wa: [.022,.034,.022], wb: [.035,.045,.028], pave: 'granite', tint: [1.9, 1.95, 2.05], pat: 0, kerb: 0, kw: .3, sw: 4.2, asp: .1, walls: ['ashlar', 'plaster', 'redbrick'], roof: 'shingle' },
  london: { wa: [.034,.034,.022], wb: [.05,.047,.03], pave: 'york', tint: [1.35, 1.38, 1.4], pat: 0, kerb: 0, kw: .25, sw: 3.4, asp: .095, yk: 1, walls: ['brick', 'redbrick', 'stucco'], roof: 'slate' },
  dubai: { wa: [.006,.05,.066], wb: [.03,.19,.19], pave: 'beige', tint: [1.7, 1.75, 1.85], pat: 0, kerb: 2, kw: .15, sw: 3.4, asp: .12, walls: ['plaster', 'clad', 'ashlar'], roof: 'concrete' },
  tokyo: { wa: [.01,.026,.03], wb: [.02,.045,.045], pave: 'brickpave', tint: [1.25, 1.45, 1.6], pat: 3, kerb: 0, kw: .18, sw: 3, asp: .085, walls: ['tile', 'form', 'stucco'], roof: 'concrete' },
  rio: { wa: [.006,.036,.045], wb: [.02,.11,.105], pave: 'mosaic', tint: [2.2, 2.3, 2.4], pat: 2, kerb: 0, kw: .15, sw: 4, asp: .11, yc: 1, walls: ['stucco', 'plaster', 'clad'], roof: 'rooftile' },
  alps: { wa: [.006,.04,.05], wb: [.03,.11,.11], pave: 'cobble', tint: [1.3, 1.3, 1.35], pat: 0, kerb: 0, kw: .15, sw: 1.8, asp: .11, walls: ['timber', 'oldwood', 'plaster'], roof: 'shingle' },
  canyon: { wa: [.05,.045,.022], wb: [.08,.06,.03], pave: 'concrete', tint: [.95, .9, .82], pat: 1, kerb: 0, kw: .15, sw: 1.8, asp: .12, yc: 1, walls: ['timber', 'rough', 'plaster'], roof: 'shingle' },
};
export const layersOf = id => { const p = PLACE[id]; return ['grass', 'rock', 'sand', 'asphalt', 'tarmac', 'concrete', p.pave, ...p.walls, p.roof]; }; // indices 0..10
export const layerInfo = id => layersOf(id).map(k => new T.Vector4(...SURF[k]));
// Materials live in two texture arrays (colour; normal and roughness): WebGL only guarantees 16 samplers per shader, and real GPUs enforce it.
export const DETAIL = `uniform highp sampler2DArray dtD,dtN;uniform vec4 lm[11];
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);}
vec3 dG(int l,vec2 p,vec2 x,vec2 y){float s=1./lm[l].x;return textureGrad(dtD,vec3(p*s,float(l)),x*s,y*s).rgb/lm[l].yzw;}
vec3 nG(int l,vec2 p,vec2 x,vec2 y){float s=1./lm[l].x;return textureGrad(dtN,vec3(p*s,float(l)),x*s,y*s).rgb;}
// two looks at the same photo from different spots, so its tiles never line up
vec3 dR(int l,vec2 p,vec2 x,vec2 y,vec4 o,float w){return mix(dG(l,p+o.xy,x,y),dG(l,p+o.zw,x,y),w);}
vec3 nR(int l,vec2 p,vec2 x,vec2 y,vec4 o,float w){return mix(nG(l,p+o.xy,x,y),nG(l,p+o.zw,x,y),w);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`;
// water surface: slopes of a few crossing wave trains, fading out where they get smaller than a pixel
export const WAVES = `vec2 wv(vec2 p,float t){return vec2(sin(p.x*.9+p.y*.35+t*1.3)+.6*sin(p.x*2.3-p.y*1.7+t*2.1)+.35*sin(p.y*5.1+p.x*3.3+t*3.),sin(p.y*.8-p.x*.5+t*1.1)+.6*sin(p.y*2.1+p.x*1.9-t*1.9)+.35*sin(p.x*4.7-p.y*3.9+t*2.7));}
vec2 wslope(vec2 P,float pf,float tm){return wv(P*.55,tm)*.03*(1.-smoothstep(.12,.7,pf))+wv(P*.07+wv(P*.013,tm*.2),tm*.7)*.018*(1.-smoothstep(1.,6.,pf));}`;
export const GRASS = '\n#define GRASS(c) (mix(vec3(.085,.125,.036),vec3(.14,.14,.052),smoothstep(.0,.06,c.r-c.g+.03))*clamp(.5+dot(c,vec3(.3,.59,.11))*2.6,.65,1.45))\n';
export const GROUND_PARS = `${DETAIL}${GRASS}uniform sampler2D nI,nO,satI,satO,mk,rA,rB,rC;uniform vec2 ext;uniform vec3 rAc,rBc,rCc;uniform float tm;uniform vec4 hole,pvP,pvQ;uniform vec3 pvT,sunW,wcA,wcB;varying vec3 vW;
vec3 gN,gEm;float gWater,gRough,gSun=1.,gPud=0.;
${WAVES}
float sdr(vec2 p){return textureLod(rC,(p-rCc.xy)/rCc.z*.5+.5,0.).r-20.;}
`;
export const GROUND_MAIN = `
if(hole.z>0.&&all(lessThan(abs(vW.xz-hole.xy),vec2(hole.z))))discard;
vec2 P=vW.xz,gx=dFdx(P),gy=dFdy(P);float mxd=max(abs(P.x),abs(P.y));float oB=smoothstep(ext.x-1200.,ext.x-20.,mxd);vec3 rel=vW-cameraPosition;float dist=length(rel);
float px=max(length(gx),length(gy));
vec2 uI=(P+ext.x)/(2.*ext.x),uO=(P+ext.y)/(2.*ext.y);vec2 hp=uI;float hn=float(textureSize(nI,0).x);hp=(hp*(hn-1.)+.5)/hn;
vec4 nIv=texture2D(nI,hp),nOv=texture2D(nO,uO);gSun=mix(nIv.a,nOv.a,oB);vec2 nn=mix(nIv.xy,nOv.xy,oB)*2.-1.;gN=normalize(vec3(nn.x,sqrt(max(.02,1.-dot(nn,nn))),nn.y));vec3 gN0=gN;
vec3 mI=texture2D(mk,uI).rgb;mI*=1.-oB;
vec3 sc=mix(texture2D(satI,uI).rgb,texture2D(satO,uO).rgb,oB);{float L=lum(sc);sc=max(vec3(0.),mix(vec3(L),sc,1.16))*(1.-.64*smoothstep(.02,.75,L));}
float wr=mix(mI.r,nOv.b,oB);float fw=max(fwidth(wr),.02);gWater=smoothstep(.5-fw,.5+fw,wr);
float slope=1.-gN.y;float gs=sc.g-max(sc.r,sc.b)*.94;float green=smoothstep(-.012,.03,gs)+mI.g*.6;green=clamp(green,0.,1.)*(1.-smoothstep(.25,.5,slope));
float rock=smoothstep(.16,.34,slope);float urb=mI.b*(1.-green)*(1.-rock);
float snow=smoothstep(.5,.75,min(sc.r,min(sc.g,sc.b)))*step(900.,vW.y);
float kn=1.-smoothstep(60.,420.,dist),kf=1.-smoothstep(500.,4200.,dist);
// ---- streets: coverage maps far away, a distance field near the player
vec2 qA=(P-rAc.xy)/rAc.z,qB=(P-rBc.xy)/rBc.z,qC=(P-rCc.xy)/max(rCc.z,1.);vec4 rd=vec4(0.),nr=vec4(0.);float eB=max(abs(qB.x),abs(qB.y)),eA=max(abs(qA.x),abs(qA.y)),eC=max(abs(qC.x),abs(qC.y)),kC=0.;
if(eB<1.)rd=texture2D(rB,qB*.5+.5)*(1.-smoothstep(.85,1.,eB));if(eA<1.)rd=mix(rd,texture2D(rA,qA*.5+.5),1.-smoothstep(.85,1.,eA));
if(rCc.z>0.&&eC<1.){kC=1.-smoothstep(.84,.98,eC);nr=texture2D(rC,qC*.5+.5);}
float asp=smoothstep(.06,.19,rd.r),side=clamp(rd.a*4.,0.,1.),sd=nr.r-20.,fs=fwidth(nr.r),fa=.01,cor=smoothstep(.3,.4,rd.a);if(kC>.5&&sd>-9.5)side=smoothstep(-pvQ.x-clamp(fs,.004,.3),-pvQ.x+clamp(fs,.004,.3),sd);float pave=side*(1.-asp),face=0.,fh=0.;
float wht=rd.g*(1.-smoothstep(.3,.42,rd.r))*1.5,yel=0.;vec2 Q=P;
if(kC>0.){
  float hk=${KERB}*(1.-smoothstep(45.,80.,dist))*step(.5,side);vec2 up=rel.xz/max(-rel.y,.25);
  fa=clamp(fs*.75,.004,.6);float a0=smoothstep(-fa,fa,sd);
  if(hk>.01){ // the pavement stands above the road: follow the view ray down from the kerb's height
    vec2 T=P-up*hk;float st=sdr(T),cT=smoothstep(fa*.7,-fa*.7,st),cR=(1.-cT)*smoothstep(-fa*.7,fa*.7,sd);
    if(cT<1.&&sunW.y>.02){float s1=sdr(P+sunW.xz/sunW.y*hk);gSun*=mix(1.,smoothstep(-.012-fa,.02+fa,s1),cR);}
    a0=cR;face=clamp((1.-cT-cR)/max(1.-cR,.001),0.,1.);
    if(st<=0.){Q=T;sd=st;}else if(sd<0.||face>.01){float lo=0.,hi=1.;for(int i=0;i<5;i++){float m=(lo+hi)*.5;if(sdr(mix(T,P,m))>0.)lo=m;else hi=m;}fh=1.-hi;Q=mix(T,P,hi);if(sd<0.)sd=0.;}
  }
  asp=mix(asp,a0,kC);pave=mix(pave,side*(1.-a0),kC);float one=1.-smoothstep(.28,.4,nr.a);wht=mix(wht,nr.g*one,kC);yel=nr.b*one*kC;
}
float nat=1.-clamp(asp+pave,0.,1.);
float k9=vn(P*.13)*7.,ki=floor(k9),kw=smoothstep(.25,.75,k9-ki);vec4 ko=vec4(sin(vec2(3.1,7.3)*ki),sin(vec2(3.1,7.3)*(ki+1.)))*9.;
vec3 g=sc,tN=vec3(.5,.5,.9);float tA=0.;gRough=mix(.97,.55,snow);gEm=vec3(0.);
if(nat>.003){ // open ground: photographed detail, the satellite's colour
  bool st=rock>.5&&slope>.3;vec2 tp=st?vec2(P.x+P.y,vW.y):P,tx=st?vec2(gx.x+gx.y,dFdx(vW.y)):gx,ty=st?vec2(gy.x+gy.y,dFdy(vW.y)):gy;
  vec3 d1=vec3(1.),d2=vec3(1.);
  if(kn>0.){if(green<.995)d1=dR(2,tp*1.4,tx*1.4,ty*1.4,ko,kw);if(green>.005)d1=mix(d1,dR(0,tp,tx,ty,ko,kw),green);if(rock>.005)d1=mix(d1,dR(1,tp*.45,tx*.45,ty*.45,ko,kw),rock);if(urb>.005)d1=mix(d1,dR(5,P,gx,gy,ko,kw),urb*.9);}
  if(kf>0.){d2=dG(2,tp*.14,tx*.14,ty*.14);d2=mix(d2,dG(0,tp*.09,tx*.09,ty*.09),green);if(rock>.005)d2=mix(d2,dG(1,tp*.06,tx*.06,ty*.06),rock);d2=mix(d2,vec3(1.),urb*.5);}
  vec3 near=mix(sc,sc*.45+lum(sc)*1.05*vec3(.78,1.,.44)*.62,green*.75);near=mix(near,GRASS(sc),green*.88);{float l9=max(lum(sc),.02);near=mix(near,mix(vec3(l9),sc,.45)/l9*mix(l9,.2,.65),urb);}
  g=mix(g,near,kn*.9)*mix(vec3(1.),clamp(d1,.2,2.2),kn*(1.-snow*.8))*mix(1.,clamp(lum(d2),.5,1.6),kf*.55*(1.-snow));
  if(dist<260.){tN=nR(2,tp*1.4,tx*1.4,ty*1.4,ko,kw);tN=mix(tN,nR(0,tp,tx,ty,ko,kw),green);if(rock>.005)tN=mix(tN,nR(1,tp*.45,tx*.45,ty*.45,ko,kw),rock);if(urb>.005)tN=mix(tN,nR(5,P,gx,gy,ko,kw),urb);tA=1.;}
}
vec3 tT=vec3(1.,0.,0.),tB=vec3(0.,0.,-1.);float cm=0.; // tangent frame of the detail normal
if(asp+pave>.003){
  float wet=atmNight.y,da=1.-smoothstep(60.,260.,dist);
  // direction of the kerb, in 48 steps so that stone courses stay straight along straight streets
  vec2 nq=vec2(0.,1.);float al=P.x;if(kC>0.&&dist<130.){vec2 e=vec2(.35,0.);vec2 G=vec2(sdr(Q+e)-sdr(Q-e),sdr(Q+e.yx)-sdr(Q-e.yx));if(dot(G,G)>1e-3){float an=floor(atan(G.y,G.x)*7.639437+.5)/7.639437;nq=vec2(cos(an),sin(an));}}
  vec2 tq=vec2(-nq.y,nq.x);al=dot(Q,tq);
  if(asp>.003){
    vec3 a1=mix(vec3(1.),dR(3,P,gx,gy,ko,kw),da),a2=dR(4,P,gx,gy,ko*3.,kw);float L2=lum(a2),big=vn(P*.021)*.6+vn(P*.09+7.)*.4;
    float tone=pvP.w*(.78+.44*big)*mix(1.,L2,.8);
    if(kC>0.){ // wear that follows the lanes, gutters, repairs
      float ln=mod(sd-.3,3.25),tr=exp(-pow((ln-.85)*2.6,2.))+exp(-pow((ln-2.45)*2.6,2.)),oil=exp(-pow((ln-1.65)*2.2,2.))*smoothstep(.35,.8,vn(vec2(al*.11,sd)));
      tone*=1.-kC*(.07*tr+.13*oil);tone*=1.-kC*.3*(1.-smoothstep(.05,.5,sd))*(.5+.5*vn(P*3.1));
      vec2 pc=vec2(al/5.2,sd/1.7),pi=floor(pc),pf=pc-pi;float ph=h1(pi+71.);vec2 lo=vec2(.08+.3*h1(pi+3.),.12),hi=vec2(.95-.3*h1(pi+5.),.9);float pe=max(fa*.25,.004);
      float pt=step(.93,ph)*step(.2,sd)*kC*(1.-smoothstep(.28,.4,nr.a));vec2 in0=smoothstep(lo-pe,lo+pe,pf)*(1.-smoothstep(hi-pe,hi+pe,pf));float ins=in0.x*in0.y*pt;vec2 i2=smoothstep(lo+vec2(.008,.03)-pe,lo+vec2(.008,.03)+pe,pf)*(1.-smoothstep(hi-vec2(.008,.03)-pe,hi-vec2(.008,.03)+pe,pf));
      tone=mix(tone,mix(pvP.w*.34,pvP.w*.66*mix(1.,L2,.5),i2.x*i2.y),ins);
    }
    vec3 as=tone*vec3(1.02,1.,.97)*mix(vec3(1.),a1,.85);
    float wear=smoothstep(.16,.5,.62*vn(P*6.)+.5*L2*lum(a1)*.5+.18);vec3 mw=vec3(.62,.62,.59)*mix(.8,1.1,lum(a1));
    as=mix(as,mw,clamp(wht,0.,1.)*wear*.94);as=mix(as,vec3(.66,.4,.045)*mix(.8,1.1,lum(a1)),clamp(yel,0.,1.)*wear*.94);
    vec3 n3=nR(3,P,gx,gy,ko,kw),n4=nG(4,P,gx,gy);float ro=mix(.9,mix(n3.b,n4.b,.5),.5);ro=mix(ro,.55,clamp(wht+yel,0.,1.)*.5);
    float pud=wet*smoothstep(.5,.62,vn(P*.33)*.7+vn(P*1.1+3.)*.3+.14*(1.-L2));ro=mix(ro,mix(.34,.03,pud),wet);gPud=wet*mix(.22,.85,pud)*asp;as*=mix(1.,mix(.62,.5,pud),wet);
    g=mix(g,as,asp);gRough=mix(gRough,ro,asp);tN=mix(tN,mix(n3,vec3(n4.xy,1.),.3),asp);tA=mix(tA,da*.75*(1.-pud*.95),asp);
  }
  if(pave>.003){
    vec2 pv=vec2(al,-sd),ax=vec2(dot(gx,tq),-dot(gx,nq)),ay=vec2(dot(gy,tq),-dot(gy,nq));if(kC<=0.||cor>.5){pv=P;ax=gx;ay=gy;}
    vec3 pc=mix(vec3(1.),dG(6,pv,ax,ay),da),pn=nG(6,pv,ax,ay);vec3 base=lm[6].yzw*pvT*(.8+.34*vn(P*.045)+.12*vn(P*.7));vec3 pa=base*pc;
    float pr=max(px*.7,.004);
    if(pvP.x>.5&&pvP.x<1.5){vec2 j=abs(fract(pv/1.52)-.5)*1.52;float jl=smoothstep(.76-.012-pr,.76-.006,max(j.x,j.y));pa*=(1.-.45*jl*da)*(.9+.2*h1(floor(pv/1.52)));}
    else if(pvP.x>1.5&&pvP.x<2.5&&kC>0.){float w=sin(al*1.745),q=fract((-sd+.5*w)/1.7),z=step(.4,h1(floor(P/150.)));float wb=smoothstep(.5-pr,.5+pr,abs(q-.5)*2.);pa=mix(pa,mix(vec3(.05),vec3(.5,.49,.46),max(wb,cor))*pc,z*kC);}
    else if(pvP.x>2.5&&kC>0.){float b=1.-smoothstep(.15-pr,.15+pr,abs(-sd-1.5));vec2 dt=fract(vec2(al,sd)/.06)-.5;pa=mix(pa,vec3(.6,.37,.03)*(1.-.25*smoothstep(.2,.35,length(dt))*(1.-smoothstep(.01,.03,px))),b*kC*.92);}
    float dirt=vn(P*1.7)*vn(P*.31);pa*=1.-.35*dirt;
    float ke=kC*step(.5,side)*max(face,smoothstep(-pvP.z-fa,-pvP.z+fa,sd));
    if(ke>0.){ // kerb stones, painted where the city paints them
      float u=al,jn=1.-smoothstep(.006,.01+pr,abs(fract(u+.5)-.5));
      vec3 kc=vec3(.33,.325,.31)*(.8+.35*h1(vec2(floor(u),3.)))*mix(vec3(1.),dG(5,pv*2.3,ax*2.3,ay*2.3),.8*da);
      float cell=h1(vec2(floor(u/46.),floor(dot(Q,nq)/60.)));float alt=step(.5,fract(u*.5));vec3 paint=vec3(-1.);
      if(pvP.y>.5&&pvP.y<1.5){if(cell<.38)paint=mix(vec3(.6,.6,.58),vec3(.035,.13,.38),alt);else if(cell<.66)paint=mix(vec3(.6,.6,.58),vec3(.5,.045,.03),alt);}
      else if(pvP.y>1.5){if(cell<.75)paint=mix(vec3(.62,.6,.55),vec3(.03),alt);}
      if(paint.x>=0.)kc=mix(kc,paint*(.85+.3*vn(Q*9.)),.92*smoothstep(.12,.4,vn(Q*5.)+.25));
      kc*=1.-.5*jn*da;kc*=mix(1.,.55+.45*fh,face);pa=mix(pa,kc,ke);pn=mix(pn,vec3(.5,.5,.75),ke);
      vec3 N3=vec3(nq.x,0.,nq.y);gN=normalize(mix(gN,N3+gN0*.12,face*ke));gN=normalize(gN+N3*.55*smoothstep(-.035,0.,sd)*(1.-face)*ke);
    }
    g=mix(g,pa*(1.-.35*wet),pave);gRough=mix(gRough,mix(pn.b,.35,wet*.7),pave);tN=mix(tN,pn,pave);tA=mix(tA,da*(1.-face),pave);tT=normalize(mix(tT,vec3(tq.x,0.,tq.y),pave));tB=normalize(mix(tB,vec3(nq.x,0.,nq.y),pave));
  }
}
else if(atmNight.y>.5)g*=.72;
// street lights and distant city glow
gEm=vec3(1.,.72,.42)*atmNight.x*(rd.b*rd.b*(asp*.5+side*.3+.08)*1.5);
{vec2 c=floor(P/38.);float r=fract(sin(dot(c,vec2(12.98,78.23)))*43758.5);vec2 f=fract(P/38.)-.5;float far=smoothstep(900.,3500.,dist);
 float b=exp(-dot(f,f)*26.)*step(.45,r);b=mix(b,.11,smoothstep(3500.,11000.,dist));float u2=mix(mI.b,smoothstep(.1,.3,lum(sc))*(1.-nOv.b)*.12,oB);gEm+=mix(vec3(1.,.66,.33),vec3(.8,.9,1.),step(.86,r))*b*u2*far*atmNight.x*1.6;}
vec3 wc=wcA;{float sh=clamp(mI.r<.9?1.-(wr-.5)*2.5:0.,0.,1.);wc=mix(wc,wcB,sh);}
g=mix(g,wc,gWater);gRough=mix(gRough,mix(.07,.24,smoothstep(300.,9000.,dist)),gWater);gEm*=1.-gWater;
diffuseColor.rgb=g;`;
export const GROUND_NORMAL = `{vec3 N=gN;float kk=1.-smoothstep(30.,260.,dist);vec2 t=tN.xy*2.-1.;N=normalize(N+(tT*t.x+tB*t.y)*tA*kk);
if(rock*nat>.01&&kf>0.){vec3 b=nG(1,P*.06,gx*.06,gy*.06)*2.-1.;N=normalize(N+vec3(b.x,0.,-b.y)*rock*nat*.7*kf);}
if(gWater>0.){vec2 fw2=fwidth(P);vec2 w=wslope(P,max(fw2.x,fw2.y),tm);vec3 Vt=normalize(cameraPosition-vW);N=normalize(mix(N,vec3(-w.x,1.,-w.y)+vec3(Vt.x,0.,Vt.z)*.17*(1.-smoothstep(0.,.45,Vt.y)),gWater));} // at a flat angle only the near faces of the waves show
normal=normalize((viewMatrix*vec4(N,0.)).xyz);}`;

// ---------------------------------------------------------------- road maps
const VS = 'attribute vec4 a;attribute vec2 e;varying vec4 v;varying vec2 vE;void main(){v=a;vE=e;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}';
// markings in road coordinates: x across from the centre, u along, c class, hw half width, h a dice per road
const MARK = `varying vec4 v;varying vec2 vE;
float ln(float x,float c,float w){float f=fwidth(x);return (1.-smoothstep(w-f*.3,w+f,abs(x-c)))*min(1.,w*2./max(f,1e-4)+.15);}
void marks(float x,float u,float c,float hw,float h,out float mk,out float yl,out float lp){float ax=abs(x);mk=0.;yl=0.;lp=0.;
 if(c<1.5){mk=ln(ax,hw-.7,.09)+ln(ax,hw/3.,.08)*step(fract(u/12.),.35);}
 else if(c<4.5){
  #ifdef YC
   yl=max(ln(ax,.14,.055),0.);
  #else
   mk=ln(x,0.,.075)*step(fract(u/9.),.45);
  #endif
  if(c<3.5)mk+=ln(ax,hw*.52,.07)*step(fract(u/9.+.5),.35);mk+=ln(ax,hw-.35,.06)*.7;}
 else if(c<6.5){mk=c<5.5?ln(x,0.,.06)*step(fract(u/7.),.4)*.8:0.;}
 else if(c<7.5){}
 else if(c<8.5){yl=ln(x,0.,.18)*.9;}
 else{float L=hw;mk=ln(x,0.,.45)*step(fract(u/60.),.6)+ln(ax,hw-1.2,.45);}
 #ifdef YK
  if(c>2.5&&c<5.5&&h<.55)yl=max(yl,max(ln(ax,hw-.28,.05),ln(ax,hw-.48,.05)));
 #endif
 if(c>1.5&&c<6.5){float de=min(vE.x,vE.y);if(de>=0.&&de<11.2){mk*=step(10.6,de);yl*=step(10.6,de);float zb=step(6.4,de)*step(de,9.6);float sf=fwidth(x)/.95,sx=abs(fract(x/.95)-.5);float s=mix(1.-smoothstep(.26-sf,.26+sf,sx),.5,smoothstep(.3,.9,sf));if(c<5.5){mk=max(mk,zb*s*step(ax,hw-.35));mk=max(mk,step(10.6,de)*step(de,11.1)*step(ax,hw-.3)*(vE.x<vE.y?step(x*SD,0.):step(0.,x*SD)));yl*=1.-zb;}}}
 if(c<7.5&&c>.5){float pu=fract(u/34.)-.5;lp=exp(-(pu*pu*34.*34.)/70.-(ax-hw*.5)*(ax-hw*.5)/40.);}}
`;
export function roadMaterials(id, left) {
  const p = PLACE[id], defines = { SD: left ? '-1.' : '1.', SW: p.sw.toFixed(2) }; if (p.yc) defines.YC = 1; if (p.yk) defines.YK = 1; const o = { side: T.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor, vertexShader: VS, defines };
  return [new T.ShaderMaterial({ ...o, fragmentShader: MARK + `void main(){float c=floor(v.z+.5);if(c>15.){float r=length(v.xy),f=fwidth(r);gl_FragColor=vec4(.25*smoothstep(-f*.5,f*.5,r-v.w),0.,0.,0.);return;}
      float x=v.x,u=v.y,hw=v.w,ax=abs(x),f=fwidth(x),mk,yl,lp;marks(x,u,c,hw,(v.z-c)*2.5,mk,yl,lp);float as=1.-smoothstep(hw-f*.5,hw+f*.5,ax),sd=c>1.5&&c<7.5?1.:0.;if(c>6.5&&c<7.5)as=0.;
      gl_FragColor=vec4(as*.25,max(mk,yl)*as*.8,lp,sd*.25*(1.-smoothstep(hw+SW,hw+SW+.4,ax)));}` }),
    new T.ShaderMaterial({ ...o, blendEquation: T.MaxEquation, blendEquationAlpha: T.AddEquation, fragmentShader: MARK + `void main(){float c=floor(v.z+.5);if(c>15.){gl_FragColor=vec4(20.+length(v.xy)-v.w,0.,0.,0.);return;}
      float x=v.x,u=v.y,hw=v.w,ax=abs(x),mk,yl,lp;marks(x,u,c,hw,(v.z-c)*2.5,mk,yl,lp);float as=step(ax,hw);if(c>6.5&&c<7.5){gl_FragColor=vec4(10.-ax,0.,0.,0.);return;}
      gl_FragColor=vec4(20.+hw-ax,mk*as,yl*as,as*.25);}` })];
}
// rounded kerbs where two streets meet: returns [cornerX, cornerZ, t1x, t1z, cx, cz, t2x, t2z, radius]
export function fillets(w) {
  const out = [], seen = new Set(); for (const r of w.roads) { if (r.c < 2 || r.c > 6) continue; for (const e of [0, 1]) { const x = r.p[e ? r.n * 2 - 2 : 0], z = r.p[e ? r.n * 2 - 1 : 1], k = w.nkey(x, z); if (seen.has(k)) continue; seen.add(k);
    const A = []; for (const [q, s] of w.nodeRoads(x, z)) { if (q.c < 2 || q.c > 6) continue; let j = s ? 1 : q.n - 2, dx = q.p[j * 2] - x, dz = q.p[j * 2 + 1] - z; while (Math.hypot(dx, dz) < 9 && (s ? j < q.n - 1 : j > 0)) { j += s ? 1 : -1; dx = q.p[j * 2] - x; dz = q.p[j * 2 + 1] - z; } const l = Math.hypot(dx, dz); if (l < 6) continue; A.push([Math.atan2(dz, dx), dx / l, dz / l, q.w / 2, l]); }
    if (A.length < 2) continue; A.sort((a, b) => a[0] - b[0]); for (let i = 0; i < A.length; i++) { const a = A[i], b = A[(i + 1) % A.length]; if (a === b) continue; let th = b[0] - a[0]; if (th <= 0) th += Math.PI * 2; if (th < .45 || th > 2.75) continue;
      const R = Math.min(4.5, 1.2 + .75 * Math.min(a[3], b[3])), n1x = -a[2], n1z = a[1], n2x = b[2], n2z = -b[1], det = a[1] * -b[2] + b[1] * a[2]; if (Math.abs(det) < .05) continue;
      const solve = (h1, h2) => { const ex = n2x * h2 - n1x * h1, ez = n2z * h2 - n1z * h1, t = (ex * -b[2] + b[1] * ez) / det; return [n1x * h1 + a[1] * t, n1z * h1 + a[2] * t, t]; };
      const I = solve(a[3], b[3]), C = solve(a[3] + R, b[3] + R); if (C[2] < 0 || C[2] > a[4] * .9) continue; const g = 1 + .8 / R; out.push([x + C[0] + (I[0] - C[0]) * g, z + C[1] + (I[1] - C[1]) * g, x + C[0] - n1x * R * g, z + C[1] - n1z * R * g, x + C[0], z + C[1], x + C[0] - n2x * R * g, z + C[1] - n2z * R * g, R]); } } }
  return out;
}
