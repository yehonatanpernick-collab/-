// Materials: the facade shader (parallax windows with rooms behind them), ground, terrain and foliage.
import * as T from 'three';
import { U, G, tex } from './core.js';

export function arrayTex(names, size, srgb) {
  const data = new Uint8Array(size * size * 4 * names.length), t = new T.DataArrayTexture(data, size, size, names.length);
  t.format = T.RGBAFormat; if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.ready = Promise.all(names.map((n, k) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, size); g.scale(1, -1); g.drawImage(im, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, k * size * size * 4); ok(); }; im.onerror = no; im.src = 'assets/' + n + '.webp'; }))).then(() => { t.needsUpdate = true; });
  return t;
}
const HASH = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h23(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
export const GLSL_HASH = HASH;
export const SHOP_GLSL = `
      // shop interiors, one fitting-out for each kind of sign: goods on the walls, a counter, staff and customers on planes in between
      const vec3 SW[16]=vec3[16](vec3(.16,.25,.23),vec3(.66,.50,.33),vec3(.50,.60,.42),vec3(.30,.19,.11),vec3(.80,.82,.84),vec3(.62,.30,.20),vec3(.86,.60,.64),vec3(.30,.32,.34),vec3(.46,.55,.44),vec3(.60,.62,.62),vec3(.15,.12,.11),vec3(.58,.50,.32),vec3(.78,.74,.68),vec3(.58,.72,.78),vec3(.22,.13,.28),vec3(.50,.34,.20));
      float bx(vec2 p,vec2 a,vec2 b){vec2 e=step(a,p)*step(p,b);return e.x*e.y;}
      vec3 garb(vec2 u,vec3 h,vec3 wc){vec2 gq=vec2(u.x*5.2+(u.y>1.25?.37:0.),fract(u.y/1.25));vec3 cg=h23(vec2(floor(gq.x),floor(u.y/1.25))+h.xy*53.);float gx=abs(fract(gq.x)-.5),lng=.16+.22*cg.y,yy=gq.y;vec3 c=wc*.62*(.8+.2*smoothstep(0.,.5,gx));vec3 gc=mix(mix(vec3(.05,.055,.07),vec3(.62,.57,.48),step(.42,cg.x)),mix(vec3(.34,.08,.06),mix(vec3(.08,.16,.30),vec3(.20,.22,.12),step(.7,cg.x)),step(.35,cg.z)),step(.5,cg.y));float hw=.47-.33*smoothstep(.72,.86,yy)+.03*smoothstep(.5,.2,yy);float gm=smoothstep(hw,hw-.03,gx)*smoothstep(lng-.02,lng,yy)*step(yy,.86)*step(u.y,2.5);c=mix(c,gc*(.72+.28*cos(gx*9.+sin(yy*7.+cg.x*6.)*.8))*(.7+.4*yy),gm);return mix(c,vec3(.45),step(.885,yy)*step(yy,.905)*step(u.y,2.5));}
      vec3 goods(vec2 u,int K,vec3 h,vec3 wc){
        vec3 c=wc;if(K==12)return garb(u,h,wc);
        if(K==13){vec2 g=vec2(u.x/.78,u.y/.95);vec2 i=floor(g),q=(fract(g)-.5)*vec2(.78,.95);if(g.y<2.){vec3 r=h23(i+h.xy*9.);float d=length(q-vec2(0.,-.05));c=vec3(.84,.86,.88)*(1.-.5*step(.36,abs(q.x))-.4*step(.445,abs(q.y)));c=mix(c,vec3(.55),smoothstep(.27,.26,d));float a=atan(q.y+.05,q.x)+uTm*(r.x>.4?4.:0.);c=mix(c,mix(vec3(.06,.08,.1),mix(r,vec3(.7),.3),smoothstep(.2,.9,sin(a*2.+d*14.))*.8),smoothstep(.22,.21,d));c=mix(c,vec3(.12,.4,.6),bx(q,vec2(-.3,.33),vec2(-.02,.4)));}return c;}
        if(K==7){vec2 q=vec2(mod(u.x,1.7)-.85,u.y);float fr=bx(q,vec2(-.52,1.),vec2(.52,2.3)),mi=bx(q,vec2(-.46,1.06),vec2(.46,2.24));c=mix(mix(vec3(.72),vec3(.1),step(.5,fract(u.y*2.5+floor(u.x*5.)*.5))),wc,step(.95,u.y));c=mix(c,vec3(1.7,1.55,1.3),fr);c=mix(c,vec3(.46,.5,.53)+.22*smoothstep(-.4,.5,q.x+q.y*.4-.7),mi);return mix(c,vec3(.12,.07,.04),bx(q,vec2(-.62,.86),vec2(.62,.95)));}
        if(K==9){vec2 q=vec2(mod(u.x,2.2)-1.1,mod(u.y,1.5)-.62);float w=min(abs(length(q-vec2(-.5,0.))-.33),abs(length(q-vec2(.5,0.))-.33));vec3 fc=mix(vec3(.75,.12,.08),vec3(.08,.35,.6),step(.5,fract(floor(u.x/2.2)*.37+h.x)));float fl=min(abs(q.y-.36+abs(q.x)*.0)+step(.38,abs(q.x)),min(abs(q.y-.02-(q.x+.08)*1.1)+step(.4,abs(q.x-.1)),abs(q.y+(q.x+.1)*1.25-.05)+step(.27,abs(q.x+.3))));c=mix(c,vec3(.03),smoothstep(.035,.02,w));c=mix(c,fc,smoothstep(.035,.02,fl)*step(u.y,2.9));return c;}
        if(K==15){c=wc*(.55+.45*step(.12,fract(u.x*4.)));vec2 q=vec2(u.x-2.2,u.y-2.4);c=mix(c,vec3(1.1,1.,.85),smoothstep(.31,.29,length(q)));c=mix(c,vec3(.05),step(length(q-vec2(.05,.06)),.12)*step(abs(q.x-q.y*.8),.02)+smoothstep(.02,.01,abs(length(q)-.3)));float k=bx(u,vec2(.5,1.2),vec2(1.6,2.1));vec2 g=fract(u*vec2(5.,5.));return mix(c,vec3(.14,.08,.05)+vec3(.8,.6,.2)*step(length(g-.5),.16),k);}
        if(K==0||K==1||K==5||K==6||K==10){vec2 t=fract(u*vec2(5.,10.)+vec2(.5*floor(mod(u.y*10.,2.)),0.));float gr=step(.05,t.x)*step(.1,t.y);if(u.y<1.75)c=mix(wc*.5,K==10?vec3(.10,.12,.13):K==5?vec3(.75,.7,.62):vec3(.82,.84,.82),gr);
          vec2 m=vec2(mod(u.x,1.5)-.75,u.y);float bo=bx(m,vec2(-.62,2.05),vec2(.62,2.95));float ln=step(.45,fract(u.y*9.))*step(h11(floor(u.y*9.)*3.1+floor(u.x*22.)*.7+h.x*9.),.72)*step(abs(m.x+.05),.48);c=mix(c,mix(vec3(.025,.03,.03),K==5?vec3(1.3,.95,.5):vec3(1.15,1.1,1.),ln*step(m.y,2.85)),bo);
          float sy=u.y-1.3;if(sy>0.&&sy<.42){vec2 g=vec2(fract(u.x*(K==1?4.5:7.)),sy/.42);vec3 r=h23(vec2(floor(u.x*(K==1?4.5:7.)),2.)+h.yz*31.);float it=K==1?smoothstep(.45,.4,length((g-vec2(.5,.28))*vec2(1.,1.5))):step(abs(g.x-.5),.22-.14*smoothstep(.55,.7,g.y))*step(g.y,.62+.3*r.x);c=mix(c,K==1?mix(vec3(.72,.40,.15),vec3(.42,.2,.07),r.x)*(.6+.6*g.y):K==6?mix(vec3(.95,.6,.7),vec3(.6,.85,.75),r.y):mix(vec3(.1,.22,.1),vec3(.5,.18,.05),r.y)*1.3,it);}
          return mix(c,vec3(.34,.21,.12),step(abs(u.y-1.28),.025));}
        // shelves
        float rh=K==2?.72:K==14?.62:K==4?.55:.46,row=floor(u.y/rh),y=u.y-row*rh,top=2.75;if(u.y>top)return K==4?vec3(1.):wc*(.75+.25*smoothstep(top,top+.5,u.y));
        vec3 wd=K==4?vec3(.95):K==14?vec3(.10,.07,.06):vec3(.42,.27,.15);if(y<.035)return wd;c=wc*(K==4?1.15:.42)*(.6+.5*y/rh);
        float dn=K==3?15.:K==2?7.:K==14?2.8:K==4?3.2:K==8?3.4:8.,ix=floor(u.x*dn+row*.37),ux=fract(u.x*dn+row*.37);y=(y-.035)/(rh-.035);vec3 r=h23(vec2(ix,row)+h.xy*37.);
        if(K==3){float ht=.55+.38*r.x;c=mix(c,mix(vec3(dot(r,vec3(.33))),r,.6)*(.25+.55*sin(ux*3.14))*mix(1.,1.6,step(abs(y-ht*.75),.03)),step(y,ht)*step(.08,ux)*step(.1,r.z));}
        else if(K==2){vec3 g=h23(vec2(floor(u.x*1.3),row)+h.yz*17.);vec3 fc=g.x<.2?vec3(.9,.38,.04):g.x<.4?vec3(.65,.06,.04):g.x<.6?vec3(.25,.45,.08):g.x<.8?vec3(.9,.72,.1):vec3(.28,.08,.25);float d=length(vec2(ux-.5,fract(y*3.6)-.5));c=y<.26?vec3(.5,.34,.18)*(.7+.3*step(.2,fract(y*12.))):mix(c,fc*(1.15-d*1.5),step(y,.68+.1*r.x)*step(d,.52));}
        else if(K==14){vec2 e=vec2(ux,y);vec3 p2=h23(vec2(ix,row)*3.1+h.zx*11.);float in_=bx(e,vec2(.06,.0),vec2(.92,.9));r=mix(vec3(dot(r,vec3(.33))),r,.45);p2=mix(vec3(dot(p2,vec3(.33))),p2,.4);c=mix(c,mix(r,p2,smoothstep(.22,.2,abs(length(e-vec2(.5,.45))-.12*p2.x-.1)))*.7,in_);}
        else if(K==4){float gl=min(abs(length(vec2(ux-.33,y-.35)*vec2(1.,1.4))-.11),abs(length(vec2(ux-.67,y-.35)*vec2(1.,1.4))-.11));c=mix(vec3(1.25),mix(vec3(.03),r*.6,step(.6,r.y)),smoothstep(.05,.02,min(gl,abs(y-.38)+step(.09,abs(ux-.5)))));}
        else if(K==8){float lf=vn(u*vec2(16.,14.)+r.x*9.),b=smoothstep(.62,.2,length(vec2(ux-.5,(y-.62)*.8)));vec3 fc=r.x<.25?vec3(.9,.15,.25):r.x<.5?vec3(.95,.75,.2):r.x<.75?vec3(.9,.88,.92):vec3(.6,.3,.8);c=mix(c,mix(vec3(.07,.2,.05),fc,step(.52,lf)*step(.42,y))*(.6+.7*lf),step(.28,b*lf*2.2));c=mix(c,mix(vec3(.6,.3,.18),vec3(.7),r.z),step(abs(ux-.5),.2+.08*y)*step(y,.34));}
        else{c=mix(c,mix(vec3(dot(r,vec3(.4))),r,.45)*(.4+.6*sin(ux*3.14)),step(.12,ux)*step(y,.35+.5*r.y)*step(.15,r.z));}
        return c;}
      vec4 man(vec2 u,vec3 r,float ap){u.x+=.02*sin(uTm*(.6+r.x)+r.y*20.)*u.y;float ax=abs(u.x);vec3 sk=mix(vec3(.72,.46,.33),vec3(.32,.18,.11),r.x*r.x),sh=mix(mix(r.zxy,vec3(dot(r,vec3(.33))),.5),vec3(.8),step(.75,r.y)*.7),c=vec3(0.);float a=0.;
        float lg=step(abs(ax-.085),.075)*step(u.y,.92);if(lg>.5){c=mix(vec3(.05,.07,.13),vec3(.16,.13,.1),step(.5,r.z));a=1.;}
        float hw=.13+.085*smoothstep(.85,1.4,u.y)-.12*smoothstep(1.4,1.5,u.y);if(u.y>.85&&u.y<1.5&&ax<hw){c=sh*(.65+.35*cos(ax*7.));a=1.;if(ap>.5&&ax<.12&&u.y<1.34)c=vec3(.75,.73,.68);}
        if(abs(ax-.235)<.04&&u.y>.9&&u.y<1.42){c=u.y>1.15?sh*.7:sk;a=1.;}
        float hd=length((u-vec2(0.,1.62))*vec2(1.2,1.));if(hd<.125||ax<.045&&u.y>1.45&&u.y<1.6){c=sk*(1.-.4*ax*6.);if(u.y>1.655+.05*r.y||r.z>.55&&hd>.09&&u.y>1.5)c=mix(vec3(.04,.025,.015),vec3(.42,.27,.12),step(.8,r.y));a=1.;}
        return vec4(c,a);}
      vec3 pic(vec2 u,vec3 h){vec3 r=h23(vec2(floor(u.x),3.)+h.zy*7.);vec3 a=mix(vec3(.62,.58,.5),mix(vec3(dot(r,vec3(.33))),r,.35),.55),b=mix(vec3(.2,.26,.3),r.zxy,.25);float y=u.y+.12*sin(u.x*19.+r.x*9.);return mix(a,b,smoothstep(.02,-.02,y-1.75-r.y*.2))*.8+.35*smoothstep(.1,.08,length(vec2((fract(u.x)-.6)*2.4,u.y-2.05)))*vec3(1.,.8,.5);}
      vec3 shopRoom(vec2 p,vec2 sz,vec3 v,vec3 h,int K){
        const float D=6.5;vec3 d=vec3(v.xy,max(-v.z,.02)),inv=1./(d+vec3(equal(d,vec3(0.)))*1e-4),b=vec3(sz,D),o=vec3(p,0.);vec3 t=max((b-o)*inv,-o*inv);float k=min(min(t.x,t.y),t.z);vec3 q=o+d*k,wc=SW[K],c;vec3 g1=h23(h.xy*61.+3.),g2=h23(h.yz*47.+9.),g3=h23(h.zx*53.+5.);bool food=K==0||K==1||K==5||K==6||K==10;
        if(k==t.y){if(d.y>0.){c=vec3(.7)+wc*.12;vec2 l=vec2(fract(q.x/1.45)-.5,fract(q.z/2.1)-.5);if(K==4||K==13||K==9||K==11)c=mix(c,vec3(3.2),step(abs(l.x),.32)*step(abs(l.y),.07));else c=mix(c,vec3(3.4,2.9,2.2),step(length(l*vec2(1.45,2.1)),.13));}
          else{vec2 e=floor(q.xz*1.9);float ck=mod(e.x+e.y,2.);c=(food||K==7||K==13)?mix(vec3(.62,.6,.56),K==7?vec3(.06):vec3(.36,.35,.34),ck):vec3(.40,.26,.15)*(.75+.35*h11(floor(q.x*6.)+floor(q.z*.7+floor(q.x*6.)*.37)*7.));}}
        else if(k==t.z)c=goods(q.xy,K,h,wc);else c=(food||K==7||K==15)?(q.y<1.1?wc*.55:mix(wc,mix(vec3(.12,.1,.08),pic(vec2(q.z*.42,q.y),h),bx(vec2(fract(q.z*.42),q.y),vec2(.3,1.5),vec2(.7,2.2))),bx(vec2(fract(q.z*.42),q.y),vec2(.27,1.43),vec2(.73,2.27)))*.9):goods(vec2(q.z,q.y),K,h.zxy,wc)*.85;
        float zz=q.z;
        // staff behind the counter, the counter itself, then customers
        float z1=4.75,tt=z1*inv.z;if(tt<k&&h.x>.25){vec2 u=o.xy+d.xy*tt;vec4 m=vec4(0.);}
        z1=4.1;tt=z1*inv.z;if(tt<k&&K!=9&&K!=13){vec2 u=o.xy+d.xy*tt;float x0=sz.x*.14,x1=sz.x*(.7+.2*h.z);if(u.x>x0&&u.x<x1&&u.y<1.08&&u.y>0.){zz=z1;if(food&&u.y>.5&&u.y<1.02){vec2 g=vec2(fract(u.x*4.2),fract((u.y-.5)/.26));vec3 r=h23(vec2(floor(u.x*4.2),floor((u.y-.5)/.26))+h.xz*23.);float bl=smoothstep(.48,.4,length((g-vec2(.5,.3))*vec2(1.,1.25)));c=mix(vec3(1.05,.95,.78),K==6?mix(r,vec3(.9,.7,.75),.5):mix(vec3(.75,.42,.16),mix(vec3(.45,.1,.06),vec3(.25,.4,.12),r.y),step(.55,r.x)),bl);}else c=(K==4||K==12)?vec3(.85):K==15?vec3(.26,.14,.07)*(.7+.3*step(.1,fract(u.x*3.))):mix(vec3(.30,.18,.10),wc*.7,.4)*(.75+.25*step(.06,fract(u.x*1.7)));if(u.y>1.03)c=vec3(.8,.78,.74);}
          vec2 rg=u-vec2(x1-.45,1.08);if(bx(rg,vec2(-.17,0.),vec2(.17,.27))>.5){c=mix(vec3(.05),vec3(.3,.7,.9),bx(rg,vec2(-.13,.05),vec2(.13,.23)));zz=z1;}}
        z1=2.7;tt=z1*inv.z;if(tt<k){vec2 u=o.xy+d.xy*tt;
          if(K==7){vec2 g=vec2(mod(u.x,1.7)-.85,u.y);if(bx(g,vec2(-.28,.45),vec2(.28,.62))+bx(g,vec2(-.24,.6),vec2(.24,1.25))+bx(g,vec2(-.04,0.),vec2(.04,.5))>.5){c=vec3(.28,.05,.04)*(.7+.5*cos(g.x*5.));zz=z1;}}}
        if(food){z1=1.35;tt=z1*inv.z;if(tt<k){vec2 u=o.xy+d.xy*tt;vec2 g=vec2(mod(u.x,2.2)-1.1,u.y);float tb=bx(g,vec2(-.36,.71),vec2(.36,.76))+bx(g,vec2(-.03,0.),vec2(.03,.72)),ch=bx(vec2(abs(g.x),g.y),vec2(.5,.42),vec2(.86,.47))+bx(vec2(abs(g.x),g.y),vec2(.82,.0),vec2(.86,.9))+bx(vec2(abs(g.x),g.y),vec2(.5,0.),vec2(.53,.44));if(tb+ch>.5&&u.x>0.&&u.x<sz.x){c=tb>.5?vec3(.55,.36,.2):vec3(.12,.1,.09);zz=z1;}
          vec2 l=vec2(g.x,u.y-2.55);if(length(l)<.15&&l.y>-.05){c=K==10?vec3(3.2,.7,.4):vec3(3.4,2.5,1.4);zz=0.;}else if(abs(l.x)<.008&&l.y>0.){c=vec3(.03);}}}
        c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.72);return c*(1.-.34*zz/D)*(.72+.28*smoothstep(0.,1.2,min(min(q.x,sz.x-q.x),q.y)+.25));
      }`;
export function makeFacade() {
  const WS = { low: 512, medium: 768 }[G.quality] || 1024;
  const m = new T.MeshStandardMaterial({ vertexColors: true });
  const wall = arrayTex(['plaster', 'concrete', 'brick', 'stone', 'roof'], WS, true), wn = arrayTex(['plaster_n', 'concrete_n', 'brick_n', 'stone_n', 'roof_n'], WS, false);
  m.ready = Promise.all([wall.ready, wn.ready]);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tWall: { value: wall }, tWallN: { value: wn }, uNight: U.uNight, uWet: U.uWet, uTm: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 fac;attribute vec2 bay;flat varying vec3 vFac;flat varying vec2 vBay;varying vec2 vF;varying vec3 vWP;flat varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vF=uv;vFac=fac;vBay=bay;vWP=(modelMatrix*vec4(position,1.)).xyz;vWN=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;uniform sampler2DArray tWall,tWallN;uniform float uNight,uWet;
      flat varying vec3 vFac;flat varying vec2 vBay;varying vec2 vF;varying vec3 vWP;flat varying vec3 vWN;float gR,gM,gRef;vec3 gN,gE;vec3 sunV();vec3 skyC();uniform float uTm;${HASH}${SHOP_GLSL}
      vec3 room(vec2 p,vec2 sz,vec3 v,vec3 h){
        float D=4.2;vec3 d=vec3(v.xy,max(-v.z,.02));vec3 o=vec3(p,0.);vec3 b=vec3(sz,D);vec3 inv=1./(d+vec3(equal(d,vec3(0.)))*1e-4);
        vec3 t1=(b-o)*inv,t0=-o*inv;vec3 t=max(t0,t1);float k=min(min(t.x,t.y),t.z);vec3 q=o+d*k;vec3 c;
        vec3 wc=mix(vec3(.72,.68,.6),mix(vec3(.55,.62,.66),vec3(.75,.6,.48),h.y),h.x*.7);
        if(k==t.y){c=d.y>0.?vec3(.8):mix(vec3(.33,.22,.13),vec3(.45),step(.6,h.z));if(d.y>0.&&length(q.xz-vec2(sz.x*.5,D*.45))<.32)c=vec3(2.8);}
        else if(k==t.z){c=wc;vec2 w=q.xy/sz;{if(abs(w.x-.3-.4*h.z)<.17&&abs(w.y-.6)<.13)c=mix(vec3(.1,.12,.2),vec3(.7,.35,.2),h.y);if(w.y<.3&&abs(w.x-.5)<.34)c=mix(vec3(.28,.18,.12),vec3(.2,.25,.33),h.x);}}
        else{c=wc*.8;}
        return c*(1.-.38*q.z/D)*(.72+.28*smoothstep(0.,1.2,min(min(q.x,sz.x-q.x),q.y)+.25));
      }`)
      .replace('#include <map_fragment>', `
      vec3 fN=normalize(vWN);bool up=abs(fN.y)>.6;vec3 fT=up?vec3(1,0,0):normalize(cross(vec3(0,1,0),fN));vec3 fB=up?vec3(0,0,-1):vec3(0,1,0);
      vec3 vw=normalize(vWP-cameraPosition);vec3 vt=vec3(dot(vw,fT),dot(vw,fB),dot(vw,fN));
      float layer=floor(vFac.x+.5),wt=floor(vFac.y+.5),seed=vFac.z;vec2 tuv=up?vec2(vWP.x,-vWP.z)/3.:vF/3.+seed*7.;
      vec3 wcol=vec3(1.);vec3 wnor=vec3(0,0,1);if(layer<3.5){wcol=texture(tWall,vec3(tuv,layer)).rgb;wnor=texture(tWallN,vec3(tuv,layer)).xyz*2.-1.;}
      if(!up){float gr=vn(vec2(vF.x*.35+seed*50.,vF.y*.12))*.22+vn(vec2(vF.x*2.2,vF.y*.25+seed*9.))*.12;wcol*=1.08-gr;}
      if(!up){float dw=length(vWP-cameraPosition);if(dw<14.&&layer<3.5){vec3 dt=texture(tWall,vec3(tuv*3.7+.31,min(layer,1.))).rgb;wcol*=mix(1.,clamp(dot(dt,vec3(.333))/(layer<.5?.68:.29),.55,1.5),.5*(1.-smoothstep(3.,14.,dw)));}}vec3 col=wcol*vColor.rgb;gR=.86;gM=0.;gRef=1.;gE=vec3(0.);vec2 nxy=wnor.xy*.9;
      if(wt>.5&&wt<4.5&&!up){
        vec2 cell=floor(vF/vBay);vec2 f=vF-cell*vBay;vec3 h=h23(cell+seed*113.);vec2 fw=fwidth(vF);float px=max(fw.x/vBay.x,fw.y/vBay.y);float fade=smoothstep(.10,.42,px);
        vec4 r;float dep=.2;if(wt<1.5){float w=vBay.x*(seed>.5?.27:.2);r=vec4(w,.95,vBay.x-w,vBay.y-.42);if(seed>.72)r.y=.3;}
        else if(wt<2.5){r=vec4(.045,.05,vBay.x-.045,vBay.y-.045);dep=.05;}
        else if(wt<3.5){r=vec4(-.01,.98,vBay.x+.01,vBay.y-.6);dep=.24;}
        else{r=vec4(.14,.38,vBay.x-.14,vBay.y-1.05);dep=.32;}
        vec2 aa=fw*.75+1e-4;vec2 e=smoothstep(r.xy-aa,r.xy+aa,f)*(1.-smoothstep(r.zw-aa,r.zw+aa,f));float open=mix(e.x*e.y,clamp((r.z-r.x)*(r.w-r.y)/(vBay.x*vBay.y),0.,1.),fade);
        vec2 f2=f+vt.xy/max(-vt.z,.05)*dep;f2=mix(f2,f,fade);vec2 in2=step(r.xy,f2)*step(f2,r.zw);float gl=mix(in2.x*in2.y,.9,fade);
        vec3 fr=seed*7.-floor(seed*7.)>.5?vec3(.78):vec3(.08,.085,.09);float fwid=wt<2.5&&wt>1.5?.035:.06;
        vec2 ed=min(f2-r.xy,r.zw-f2);float bar=min(ed.x,ed.y);if(wt>2.5&&wt<3.5)bar=min(ed.y,abs(f2.x));if(wt<1.5)bar=min(bar,abs(f2.x-(r.x+r.z)*.5)+.012);if(wt>3.5)bar=min(bar,abs(f2.y-(r.w-.55))+.01);
        float isF=mix(1.-smoothstep(fwid,fwid+max(aa.x,aa.y),bar),.12,fade);
        float sp=9.+(vFac.y-wt)*20.,sq=floor((cell.x+.5)*vBay.x/sp);vec2 hs=h23(vec2(sq*3.+7.,floor(seed*997.))).xy;float lit=step(1.-uNight*(wt>3.5?.95:wt>1.5?.46:.5),(wt>3.5?hs.x:h.x)*.999);vec3 warm=mix(vec3(1.,.72,.42),vec3(.82,.9,1.),wt>1.5?step(.35,h.z):step(.8,h.z));if(wt>3.5)warm=mix(vec3(1.,.86,.66),vec3(.95,.97,1.),step(.5,hs.y));
        vec3 rm;if(wt<3.5)rm=room(f2,vBay,vt,h);else rm=shopRoom(f2,vBay,vt,h,int(mod(floor(seed*16.)+sq*5.,16.)));float cov=0.;if(wt<3.5){float bl=h.y<.55?h.y*1.5:0.;cov=step(r.w-(r.w-r.y)*bl,f2.y);if(h.z>.7)cov=max(cov,step(abs(f2.x-(r.x+r.z)*.5),(r.z-r.x)*.5)*step((r.z-r.x)*.24,abs(f2.x-(r.x+r.z)*.5)));}
        vec3 cur=mix(vec3(.62,.6,.55),vec3(.5,.42,.36),h.z)*(.8+.2*step(.35,fract(f2.y*13.)));
        rm=mix(rm,cur,cov*.92);
        vec3 inside=rm*(wt>3.5?.05+.13*(1.-uNight):.05+.07*(1.-uNight));gE=rm*warm*lit*(cov>.5?.36:.72)*(wt>3.5?.62:1.);if(wt>3.5)gE+=rm*.10*(1.-uNight);
        vec3 gcol=inside;float gm=.0;if(wt>1.5&&wt<3.5){gm=.72;gcol=mix(vec3(.30,.38,.42),mix(vec3(.42,.40,.36),vec3(.26,.34,.46),step(.5,fract(seed*13.))),step(.33,fract(seed*5.)));if(wt<2.5&&f.y<.95){gcol*=.62;gE*=.12;}}
        
        vec3 gc=mix(gcol,fr,isF);float gr=mix(.045,.45,isF);float gmm=mix(gm,wt<2.5&&wt>1.5?.6:.1,isF);
        vec3 rev=col*.62;vec3 op=mix(rev,gc,gl);float ro=mix(.9,gr,gl);gE*=gl*(1.-isF)*open;
        {vec3 L=(vec4(sunV(),0.)*viewMatrix).xyz;vec3 lt=vec3(dot(L,fT),dot(L,fB),dot(L,fN));if(lt.z>.02&&fade<.9){vec2 fs=f+lt.xy/max(lt.z,.12)*dep;vec2 si=smoothstep(r.xy-.03,r.xy+.03,fs)*(1.-smoothstep(r.zw-.03,r.zw+.03,fs));op*=mix(mix(.42,1.,si.x*si.y),1.,max(fade,gl*(1.-isF)*.75));}
          float g2=gl*(1.-isF);vec3 rf=reflect(vw,fN);float az=atan(rf.x,rf.z);float sk=.10+.34*h11(floor(az*9.)+floor(seed*31.))*step(.25,h11(floor(az*9.)*3.7+floor(seed*31.)));float bd=smoothstep(sk+.012,sk-.012,rf.y);vec2 wq=vec2(az*34.,rf.y*30.);vec2 wa=max(fwidth(wq),vec2(.02));vec2 wt2=smoothstep(vec2(.45)-wa,vec2(.45)+wa,fract(wq))*(1.-smoothstep(vec2(1.)-wa,vec2(1.),fract(wq)));vec3 bc=mix(vec3(.31,.30,.28),vec3(.17,.19,.22),mix(wt2.x*wt2.y,.3,max(smoothstep(.15,.5,max(wa.x,wa.y)),wt>3.5?.82:.45)))*(.8+.4*vn(vec2(az*5.,rf.y*4.)+seed*9.));float fre=(wt>3.5?.16:.07)+.93*pow(1.-clamp(-dot(vw,fN),0.,1.),5.);gE+=bc*skyC()*g2*bd*mix(fre,.55,gm)*(1.-uNight)*.9;gRef=1.-g2*bd*open*.85;}
        if(wt<1.5||wt>2.5&&wt<3.5){float st=vn(vec2(vF.x*5.,floor(vF.y/vBay.y)*3.+seed*40.));col*=1.-.20*st*smoothstep(r.y,.0,f.y)*step(f.y,r.y)*(1.-fade);}
        col=mix(col,op,open);gR=mix(gR,ro,open);gM=gmm*gl*open;nxy*=1.-open;nxy+=(h.yz-.5)*.016*open*gl*(1.-isF);
        if(wt<1.5){float sl=smoothstep(.0,.02,f.y-(r.y-.1))*(1.-smoothstep(.0,.02,f.y-r.y))*step(r.x-.08,f.x)*step(f.x,r.z+.08);col=mix(col,vec3(.62,.6,.57),sl*(1.-fade));}
        col*=mix(1.,.82+.18*smoothstep(0.,.5,abs(f.y-r.w)),(1.-open)*step(r.w,f.y)*0.);
      }else if(wt>4.5&&wt<5.5){vec2 ru=vF/3.2+seed*3.;col=texture(tWall,vec3(ru,4.)).rgb*mix(vec3(1.),vColor.rgb/max(dot(vColor.rgb,vec3(.333)),.02),.3)*(.75+.5*vn(vF*.6+seed*20.));vec3 rn=texture(tWallN,vec3(ru,4.)).xyz*2.-1.;nxy=rn.xy*1.2;gR=.82;}
      else if(wt>5.5&&wt<6.5){col=vec3(.16,.2,.22);gM=.7;gR=.06;}
      else if(wt>6.5){col=vColor.rgb;gR=.42;gM=.55;nxy=vec2(0.);if(wt>7.5){gE=vColor.rgb*uNight*3.;gM=0.;}}
      if(up&&wt<.5){gR=mix(gR,.25,uWet*.8);col*=1.-.35*uWet;}
      diffuseColor.rgb=col;gN=normalize(fT*nxy.x+fB*nxy.y+fN*wnor.z);`)
      .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('void main() {', `vec3 sunV(){
#if NUM_DIR_LIGHTS>0
return directionalLights[0].direction;
#
return vec3(0.,1.,0.);
#endif
}vec3 skyC(){
#if NUM_DIR_LIGHTS>0
return directionalLights[0].color*.09+vec3(.05,.07,.1);
#
return vec3(.3);
#endif
}
void main() {`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=gRef;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gE;');
  };
  m.customProgramCacheKey = () => 'facade'; return lampHook(m);
}
// Street-lamp and shop-window light is baked into a map of the city and added to every hooked material, so hundreds of lamps cost two texture reads.
export const lampTex = { value: new T.DataTexture(new Uint8Array(4), 1, 1, T.RGFormat) }; lampTex.value.needsUpdate = true;
export const LAMP = { x: 0, z: 30, size: 1400 };
export function bakeLamps(pts, shops = []) {
  const n = 1024, k = n / LAMP.size, f = new Float32Array(n * n), s = new Float32Array(n * n); const splat = (F, x, z, R, h, p, amp, dx = 0, dz = 0) => { const cx = (x - LAMP.x) * k + n / 2, cz = (z - LAMP.z) * k + n / 2, r = R * k; for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(n - 1, cz + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(n - 1, cx + r); i++) { const ex = (i + .5 - cx) / k, ez = (j + .5 - cz) / k, d = Math.hypot(ex, ez); if (d > R || (dx || dz) && ex * dx + ez * dz < -.6) continue; F[j * n + i] += amp * Math.pow(h / Math.sqrt(d * d + h * h), p) * (1 - d / R); } };
  for (const [x, , z] of pts) splat(f, x, z, 30, 7.4, 3.3, 1.15); for (const [x, z, dx, dz] of shops) splat(s, x, z, 11, 3.2, 2, .85, dx, dz);
  const o = new Uint8Array(n * n * 2); for (let i = 0; i < n * n; i++) { o[i * 2] = Math.min(255, f[i] * 140); o[i * 2 + 1] = Math.min(255, s[i] * 150); } const t = new T.DataTexture(o, n, n, T.RGFormat); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; lampTex.value = t;
}
// A second, city-wide sun shadow map (buildings only, refreshed now and then) carries on where the detailed one ends.
export const FAR = { t: { value: null }, m: { value: new T.Matrix4() }, on: { value: 0 } };
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
#ifdef FARSH
{float inN=0.;
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
vec3 nc=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;vec2 ne=abs(nc.xy-.5);inN=1.-smoothstep(.43,.49,max(ne.x,ne.y));
#endif
if(inN<1.)directLight.color*=mix(farS(vLW,normal),1.,inN);}
#endif`);
// The room the camera is in or next to: ceiling strips light everything inside its box (walls, people, cars, weapons), daylight fades in from the glass front.
export const ROOM = { a: { value: new T.Vector4() }, b: { value: new T.Vector4() }, c: { value: new T.Vector4(1, 1, 1, 1) } };
// flood lights of the prison yard: x, y, z, on
export const FLOOD = { value: Array.from({ length: 5 }, () => new T.Vector4()) };
const ROOM_FN = `uniform vec4 uRa,uRb,uRc;uniform vec4 uFl[5];
vec2 roomSpec(vec3 p,vec3 r,float ro){if(r.y<.02)return vec2(0.);vec2 h=p.xz+r.xz*((uRb.w-p.y)/r.y);float w=.09+ro*ro*2.6+ro*.25,s=0.;for(int k=-1;k<=1;k++){float d=abs(h.y-float(k)*uRb.y*.6);s+=1.-smoothstep(w*.55,w*1.35+.02,d);}s*=1.-smoothstep(uRb.x*.86-w*.4,uRb.x*.86+w+.05,abs(h.x));return vec2(s*.16/(w+.06),1.);}`;
export function lampHook(m) {
  if (m.userData.lh) return m; m.userData.lh = true; const prev = m.onBeforeCompile, own = Object.hasOwn(m, 'onBeforeCompile'), k = own ? m.customProgramCacheKey() : 'std', skin = !!m.userData.skin;
  m.onBeforeCompile = (s, r) => {
    if (own) prev.call(m, s, r); s.uniforms.tLamp = lampTex; s.uniforms.uNt = U.uNight; s.uniforms.tFar = FAR.t; s.uniforms.uFar = FAR.m; s.uniforms.uFarOn = FAR.on; s.uniforms.uRa = ROOM.a; s.uniforms.uRb = ROOM.b; s.uniforms.uRc = ROOM.c; s.uniforms.uFl = FLOOD;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW;').replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 lw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nlw=instanceMatrix*lw;\n#endif\nvLW=(modelMatrix*lw).xyz;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
#define FARSH
varying vec3 vLW;${ROOM_FN}
uniform sampler2D tLamp;uniform float uNt,uFarOn;uniform highp sampler2D tFar;uniform mat4 uFar;
float farS(vec3 w,vec3 n){if(uFarOn<.5)return 1.;vec3 p=(uFar*vec4(w+inverseTransformDirection(n,viewMatrix)*.55,1.)).xyz;if(p.x<.01||p.x>.99||p.y<.01||p.y>.99||p.z>1.)return 1.;p.z-=.0011;ivec2 z=textureSize(tFar,0);vec2 q=p.xy*vec2(z)-.5,f=fract(q);ivec2 i=ivec2(q);
vec4 d=vec4(texelFetch(tFar,i,0).x,texelFetch(tFar,i+ivec2(1,0),0).x,texelFetch(tFar,i+ivec2(0,1),0).x,texelFetch(tFar,i+ivec2(1,1),0).x);vec4 v=step(vec4(p.z),d);f=smoothstep(0.,1.,f);return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      ${skin ? `#if NUM_DIR_LIGHTS>0
      {vec3 sd=directionalLights[0].direction;float nl=dot(normal,sd),wr=max((nl+.38)/1.38,0.)-max(nl,0.);float sh=1.;
      #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
      sh=.35+.65*step(.001,dot(reflectedLight.directDiffuse,vec3(1.)));
      #endif
      reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*wr*sh*vec3(.30,.15,.11);
      float fr=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.5);reflectedLight.indirectDiffuse*=1.+fr*1.1;}
      #endif` : ''}
      float inR=0.;if(uRb.x>0.){vec2 rd=vLW.xz-uRa.xy;vec3 rp=vec3(rd.x*uRa.z-rd.y*uRa.w,vLW.y-uRb.z,rd.x*uRa.w+rd.y*uRa.z);
        if(abs(rp.x)<uRb.x&&abs(rp.z)<uRb.y&&rp.y>-.3&&rp.y<uRb.w+.12){inR=1.;vec3 wn=inverseTransformDirection(normal,viewMatrix),wv=inverseTransformDirection(geometryViewDir,viewMatrix);vec3 rn=vec3(wn.x*uRa.z-wn.z*uRa.w,wn.y,wn.x*uRa.w+wn.z*uRa.z),rv=vec3(wv.x*uRa.z-wv.z*uRa.w,wv.y,wv.x*uRa.w+wv.z*uRa.z);
        float wi=exp(-(uRb.y-rp.z)/3.4)*uRc.w;reflectedLight.indirectDiffuse*=.07+.6*wi;reflectedLight.indirectSpecular*=.07+.55*wi;
        float e=.30+.10*abs(rn.y);for(int k=-1;k<=1;k++){vec3 l=vec3(clamp(rp.x,-uRb.x*.84,uRb.x*.84)-rp.x,uRb.w-rp.y+.12,float(k)*uRb.y*.6-rp.z);float d=length(l);e+=max(dot(rn,l)/d*${skin ? '.8+.2' : '.94+.06'},0.)*.72/(.45+d*.62);}
        vec2 cn=vec2(uRb.x,uRb.y)-abs(rp.xz);e*=.72+.28*smoothstep(0.,.9,min(cn.x,cn.y));e*=.86+.14*smoothstep(0.,.5,rp.y);
        reflectedLight.directDiffuse+=diffuseColor.rgb*uRc.rgb*e*(1.-metalnessFactor*.9);
        float nv=clamp(dot(normal,geometryViewDir),0.,1.),fr=pow(1.-nv,5.);vec3 rr=reflect(-rv,rn);vec3 F=material.specularColor+(1.-material.specularColor)*fr*(1.-material.roughness);reflectedLight.directSpecular+=F*uRc.rgb*(roomSpec(rp,rr,material.roughness).x*2.6+.26*(.7+.3*rr.y));
        #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect+=uRc.rgb*(.04+.96*fr)*(roomSpec(rp,rr,.05).x*2.6+.22);clearcoatSpecularIndirect*=.1+.5*wi;
        #endif
        }}
      if(uFl[0].w>.02&&inR<.5){vec3 wn=inverseTransformDirection(normal,viewMatrix);float fl=0.;for(int i=0;i<5;i++){vec3 d=uFl[i].xyz-vLW;float q=dot(d,d);fl+=(.25+.75*max(dot(wn,d)/sqrt(q),0.))*uFl[i].w*exp(-q*.0011)/(1.+q*.012);}reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.93,.78)*fl*4.6;}
      if(uNt>.02&&inR<.5){vec2 lu=(vLW.xz-vec2(${LAMP.x.toFixed(1)},${LAMP.z.toFixed(1)}))/${LAMP.size.toFixed(1)}+.5;if(lu.x>0.&&lu.x<1.&&lu.y>0.&&lu.y<1.){float lg=4.4+12.*smoothstep(430.,-470.,vLW.z);float lh=vLW.y-lg;vec3 wn=inverseTransformDirection(normal,viewMatrix);vec2 lm=texture2D(tLamp,lu).rg;float gl=textureLod(tLamp,lu,4.6).r+textureLod(tLamp,lu,6.).r;
        float li=lm.r*exp(-max(lh-6.,0.)*.34)*(.55+.45*max(wn.y,0.));float sp=lm.g*exp(-max(lh-2.6,0.)*.9)*(.75+.25*wn.y);float cg=gl*exp(-max(lh-10.,0.)*.045)*(.62+.38*abs(wn.y));
        reflectedLight.directDiffuse+=diffuseColor.rgb*uNt*${skin ? '.62' : '1.'}*(vec3(1.,.72,.45)*li*2.7+vec3(1.,.84,.62)*sp*1.9+vec3(.80,.72,.70)*cg*.42);}}`);
  }; m.customProgramCacheKey = () => (skin ? 'LS|' : 'L|') + k; return m;
}
// ground surfaces share a "wet" response: darker, glossier, with puddles
export function groundMat(name, scale, o = {}) {
  const m = new T.MeshStandardMaterial({ map: tex(name, { srgb: true }), normalMap: tex(name + '_n'), roughness: o.rough ?? .92, color: o.color ?? 0xffffff }); m.normalScale.set(o.n ?? 1, o.n ?? 1);
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset; }
  m.onBeforeCompile = s => {
    s.uniforms.uWet = U.uWet; s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;uniform float uWet,uTime;float pud;${HASH}`)
      .replace('#include <map_fragment>', `vec2 guv=vec2(vWP.x,-vWP.z)*${(1 / scale).toFixed(5)};vec3 gc=texture2D(map,guv).rgb;vec3 gc2=texture2D(map,guv*.23+.37).rgb;gc=gc*mix(vec3(1.),gc2/(dot(gc2,vec3(.333))+.02),.25)*mix(.82,1.16,vn(vWP.xz*.07));
        ${o.lawn ? `gc=mix(vec3(dot(gc,vec3(.3,.6,.1))),gc,.48)*mix(vec3(1.22,1.05,.80),vec3(.86,.98,.88),smoothstep(.25,.75,vn(vWP.xz*.05)*.65+vn(vWP.xz*.22)*.35));gc*=.86+.3*vn(vWP.xz*3.1);` : ''}${o.track ? `gc*=mix(1.,.86,smoothstep(.35,.75,vn(vWP.xz*.9))*.6);{vec2 pc=vWP.xz/vec2(6.3,4.1);vec2 pi=floor(pc),pf=fract(pc);float ph=h21(pi);if(ph>.9){vec2 e=min(pf,1.-pf)*vec2(6.3,4.1);float in1=smoothstep(.35,.45,min(e.x,e.y)-ph*.3);gc*=mix(1.,ph>.95?.72:1.14,in1);gc*=1.-.45*smoothstep(.07,.0,abs(min(e.x,e.y)-.4-ph*.3));}
          float dst=length(vWP-cameraPosition);if(dst<45.){float ck=abs(vn(vWP.xz*.55+vn(vWP.xz*2.1)*.35)-.5);gc*=1.-.5*smoothstep(.012,.002,ck)*smoothstep(.42,.6,vn(vWP.xz*.06+9.))*(1.-dst/45.);}
          float oil=smoothstep(.76,.9,vn(vWP.xz*.42+31.));gc*=1.-.35*oil;
          vec2 mc=vWP.xz/vec2(27.,33.),mi=floor(mc);vec3 mr=h23(mi+3.);if(mr.z>.45){vec2 mp=(fract(mc)-.15-.7*mr.xy)*vec2(27.,33.);float mdd=length(mp);if(mdd<.62){float iron=smoothstep(.335,.325,mdd);vec2 mg=abs(fract(mp*11.)-.5);float pt=step(.2,max(mg.x,mg.y))*step(mdd,.285);gc=mix(gc*mix(.62,1.,smoothstep(.36,.62,mdd)),vec3(.055,.05,.047)*(.65+.75*pt)*(1.-.6*smoothstep(.02,.0,abs(mdd-.3))),iron);}}}` : ''}
        {float dg=length(vWP-cameraPosition);if(dg<16.){float d1=dot(texture2D(map,guv*3.3+.21).rgb,vec3(.333)),d0=dot(textureLod(map,guv*3.3+.21,7.).rgb,vec3(.333));gc*=mix(1.,clamp(d1/(d0+.004),.5,1.6),.42*(1.-smoothstep(3.,16.,dg)));}gc*=1.-.16*smoothstep(.45,.8,vn(vWP.xz*.19+5.)*.6+vn(vWP.xz*1.3)*.4);}
        pud=uWet*smoothstep(.52,.68,vn(vWP.xz*.21)*.75+vn(vWP.xz*.8)*.25)*${(o.puddle ?? 1).toFixed(2)};diffuseColor.rgb*=gc*${(o.gain ?? 1).toFixed(2)}*mix(1.,.55,uWet)*mix(1.,.6,pud);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=mix(1.,.36+.3*pud,uWet);')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(roughness,${(o.wetRough ?? .5).toFixed(2)},uWet),.07,pud);`)
      .replace('#include <normal_fragment_maps>', `vec3 mn=texture2D(normalMap,guv).xyz*2.-1.;mn.xy*=normalScale*(1.-pud)*mix(1.,.6,uWet);vec3 gw=normalize((vec4(normal,0.)*viewMatrix).xyz);
        if(pud>.05){vec2 q=vWP.xz*3.;vec2 c=floor(q);vec3 h=h23(c);float a=fract(uTime*1.3+h.z);float d=length(fract(q)-.2-.6*h.xy);float w=sin((d-a*.5)*42.)*exp(-abs(d-a*.5)*16.)*(1.-a);mn.xy+=normalize(fract(q)-.2-.6*h.xy+1e-3)*w*.25*pud;}
        normal=normalize((viewMatrix*vec4(normalize(vec3(gw.x+mn.x,gw.y*max(mn.z,.2),gw.z-mn.y)),0.)).xyz);`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=1.-clamp(uWet*${(o.puddle ?? 1) > 0 ? .34 : 0}+pud*.66,0.,1.);'.replace('${(o.puddle ?? 1) > 0 ? .34 : 0}', (o.puddle ?? 1) > 0 ? '.34' : '0.'));
  }; m.customProgramCacheKey = () => 'ground' + scale + JSON.stringify(o); return lampHook(m);
}
export function terrainMat(mask, half) {
  const m = new T.MeshStandardMaterial({ roughness: .95, map: tex('grass', { srgb: true }) });
  const u = { tRock: { value: tex('rock', { srgb: true }) }, tSand: { value: tex('sand', { srgb: true }) }, tDirt: { value: tex('dirt', { srgb: true }) }, nGrass: { value: tex('grass_n') }, nRock: { value: tex('rock_n') }, nSand: { value: tex('sand_n') }, tMask: { value: mask }, uWet: U.uWet, uTime: U.uTime };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=position;vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform sampler2D tRock,tSand,tDirt,nGrass,nRock,nSand,tMask;uniform float uWet,uTime;vec3 tnW;float gRo;${HASH}
      vec3 two(sampler2D t,vec2 p){return mix(texture2D(t,p).rgb,texture2D(t,p*.31+.17).rgb,.42);}
      vec3 tri(sampler2D t,vec3 p,vec3 w){return two(t,p.zy)*w.x+two(t,p.xz)*w.y+two(t,p.xy)*w.z;}`)
      .replace('#include <map_fragment>', `vec4 mk=texture2D(tMask,vWP.xz/${(half * 2).toFixed(1)}+.5);vec3 n0=normalize(vWN);float jit=vn(vWP.xz*.35)*.6+vn(vWP.xz*1.7)*.4;
        float rk=smoothstep(.35,.65,mk.b+(jit-.5)*.5),sd=smoothstep(.35,.65,mk.g+(jit-.5)*.35),dt=smoothstep(.35,.7,mk.a+(jit-.5)*.7);
        vec2 p=vWP.xz;vec3 tw=pow(abs(n0),vec3(4.));tw/=tw.x+tw.y+tw.z;
        vec3 g=two(map,p*.28);g=mix(vec3(dot(g,vec3(.3,.6,.1))),g,.56)*vec3(1.46,1.36,1.22);g*=mix(vec3(1.18,1.02,.74),vec3(.80,.94,.86),smoothstep(.25,.75,vn(p*.012)*.7+vn(p*.05)*.3));
        vec3 r=tri(tRock,vWP*.085,tw);r*=mix(vec3(1.),vec3(1.1,.98,.82),vn(p*.02));float nd=rk>.03?1.-smoothstep(12.,55.,length(vWP-cameraPosition)):0.;if(nd>.01){vec3 rd=texture2D(tRock,vWP.zy*.43).rgb*tw.x+texture2D(tRock,vWP.xz*.43).rgb*tw.y+texture2D(tRock,vWP.xy*.43).rgb*tw.z;float l0=dot(rd,vec3(.333));r=mix(r,mix(vec3(dot(r,vec3(.333))),r,.6)*(.45+l0*2.6),nd*.85);}
        vec3 c=mix(g,two(tDirt,p*.22),dt);vec3 sc=two(tSand,p*.2);c=mix(c,sc,sd);c=mix(c,r,rk);
        vec3 nm=mix(texture2D(nGrass,p*.28).xyz,texture2D(nSand,p*.2).xyz,sd)*2.-1.;vec3 nr=tri(nRock,vWP*.085,tw)*2.-1.;if(nd>.01){vec3 n2=(texture2D(nRock,vWP.zy*.43).xyz*tw.x+texture2D(nRock,vWP.xz*.43).xyz*tw.y+texture2D(nRock,vWP.xy*.43).xyz*tw.z)*2.-1.;nr.xy+=n2.xy*nd*1.1;}nm=mix(nm,nr*vec3(1.7,1.7,1.),rk);
        float shore=smoothstep(.75,.1,vWP.y+.18*sin(uTime*.55+vWP.x*.04));c*=mix(1.,.55,max(uWet*.7,shore));gRo=mix(.95,mix(.35,.55,rk),max(uWet*.6,shore));
        tnW=normalize(vec3(n0.x+nm.x*.9,n0.y,n0.z-nm.y*.9));diffuseColor.rgb*=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRo;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tnW,0.)).xyz);');
  }; m.customProgramCacheKey = () => 'terrain'; return lampHook(m);
}
export function leafMat(m) {
  m.side = T.DoubleSide; m.alphaTest = .32; m.transparent = false; m.roughness = .78; m.metalness = 0; m.alphaToCoverage = true; m.envMapIntensity = .8;
  m.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;').replace('#include <begin_vertex>', `vec3 transformed=position;
      #ifdef USE_INSTANCING
      float ph=instanceMatrix[3][0]*.13+instanceMatrix[3][2]*.17;float am=.012*uWind*max(position.y,0.);transformed.x+=am*sin(uTime*1.1+ph)+.02*uWind*sin(uTime*3.7+position.y*1.7+position.x*2.+ph);transformed.z+=am*.7*sin(uTime*.9+ph*1.7)+.02*uWind*cos(uTime*3.1+position.x*2.3+ph);
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n{vec2 tx=vMapUv*vec2(textureSize(map,0));vec2 a=dFdx(tx),b=dFdy(tx);diffuseColor.a*=1.+max(0.,.5*log2(max(dot(a,a),dot(b,b))))*.34;}\n#endif').replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS>0
      {vec3 ld=directionalLights[0].direction;float bk=pow(clamp(dot(-ld,normalize(vViewPosition))*.5+.5,0.,1.),3.);outgoingLight+=diffuseColor.rgb*directionalLights[0].color*bk*.13*vec3(.95,1.1,.45);}
      #endif
      #include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'leaf'; return lampHook(m);
}
