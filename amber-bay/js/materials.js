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
export function makeFacade() {
  const m = new T.MeshStandardMaterial({ vertexColors: true });
  const wall = arrayTex(['plaster', 'concrete', 'brick', 'stone'], 512, true), wn = arrayTex(['plaster_n', 'concrete_n', 'brick_n', 'stone_n'], 512, false);
  m.ready = Promise.all([wall.ready, wn.ready]);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tWall: { value: wall }, tWallN: { value: wn }, uNight: U.uNight, uWet: U.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 fac;attribute vec2 bay;flat varying vec3 vFac;flat varying vec2 vBay;varying vec2 vF;varying vec3 vWP;flat varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vF=uv;vFac=fac;vBay=bay;vWP=(modelMatrix*vec4(position,1.)).xyz;vWN=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;uniform sampler2DArray tWall,tWallN;uniform float uNight,uWet;
      flat varying vec3 vFac;flat varying vec2 vBay;varying vec2 vF;varying vec3 vWP;flat varying vec3 vWN;float gR,gM,gRef;vec3 gN,gE;vec3 sunV();vec3 skyC();${HASH}
      vec3 room(vec2 p,vec2 sz,vec3 v,vec3 h,float shop){
        float D=shop>.5?6.5:4.2;vec3 d=vec3(v.xy,max(-v.z,.02));vec3 o=vec3(p,0.);vec3 b=vec3(sz,D);vec3 inv=1./(d+vec3(equal(d,vec3(0.)))*1e-4);
        vec3 t1=(b-o)*inv,t0=-o*inv;vec3 t=max(t0,t1);float k=min(min(t.x,t.y),t.z);vec3 q=o+d*k;vec3 c;
        vec3 wc=mix(vec3(.72,.68,.6),mix(vec3(.55,.62,.66),vec3(.75,.6,.48),h.y),h.x*.7);
        if(k==t.y){c=d.y>0.?vec3(.8):mix(vec3(.33,.22,.13),vec3(.45),step(.6,h.z));if(d.y>0.&&(shop>.5?length(fract(q.xz*vec2(.8,.6))-.5)<.13:length(q.xz-vec2(sz.x*.5,D*.45))<.32))c=vec3(2.8);}
        else if(k==t.z){c=wc;vec2 w=q.xy/sz;if(shop>.5){float s=step(.12,fract(w.y*4.5));vec3 g=h23(floor(vec2(q.x*4.6,w.y*4.5))+h.xy*37.);float gy=dot(g,vec3(.33));vec3 bg=wc*.38;float cl=step(.62,h.x);float ux=fract(q.x*4.6),uy=fract(w.y*4.5);float ht=.42+.45*g.x;float on=s*step(.1,ux)*step(uy,ht)*step(w.y,.72)*step(.12,g.z);vec3 pr=mix(vec3(gy),g,.62)*(.35+.75*sin((ux-.1)/.9*3.1416));pr=mix(pr,vec3(.86,.84,.78),step(.3,uy/ht)*step(uy/ht,.62)*.75*step(.3,g.y));pr*=.55+.45*smoothstep(0.,.35,1.-uy/ht+.2);
            c=mix(bg*(.45+.55*smoothstep(1.,.2,uy)),pr*.62,on);c=mix(c,vec3(.72,.66,.56),(1.-s)*step(w.y,.76));if(cl>.5){vec2 gq=vec2(q.x*5.2+(q.y>1.25?.37:0.),fract(q.y/1.25));vec3 cg=h23(vec2(floor(gq.x),floor(q.y/1.25))+h.xy*53.);float gx=abs(fract(gq.x)-.5),lng=.16+.22*cg.y,yy=gq.y;c=wc*.42*(.75+.25*smoothstep(0.,.5,gx));vec3 gc=mix(mix(vec3(.05,.055,.07),vec3(.50,.45,.37),step(.42,cg.x)),mix(vec3(.24,.07,.05),mix(vec3(.07,.12,.2),vec3(.16,.17,.10),step(.7,cg.x)),step(.35,cg.z)),step(.5,cg.y));
float hw=.485-.38*smoothstep(.80,.865,yy)+.03*smoothstep(.5,.2,yy);float gm=smoothstep(hw,hw-.03,gx)*smoothstep(lng-.02,lng,yy)*step(yy,.86)*step(q.y,2.5);float fold=.72+.28*cos(gx*9.+sin(yy*7.+cg.x*6.)*.8);c=mix(c,gc*fold*(.7+.4*yy),gm);c=mix(c,vec3(.45),step(.885,yy)*step(yy,.905)*step(q.y,2.5));c=mix(c,vec3(.4),step(gx,.012)*step(.85,yy)*step(yy,.89)*step(q.y,2.5));}if(w.y>.76)c=wc*(.62+.3*smoothstep(1.,.76,w.y));}
          else{if(abs(w.x-.3-.4*h.z)<.17&&abs(w.y-.6)<.13)c=mix(vec3(.1,.12,.2),vec3(.7,.35,.2),h.y);if(w.y<.3&&abs(w.x-.5)<.34)c=mix(vec3(.28,.18,.12),vec3(.2,.25,.33),h.x);}}
        else{c=wc*.8;if(shop>.5){float s2=step(.1,fract(q.y*1.9))*step(.5,q.y)*step(q.y,2.4);vec3 v=h23(floor(vec2(q.z*5.,q.y*1.9))+h.yz*19.);float uz=fract(q.z*5.);if(h.x>.62){vec2 gq=vec2(q.z*5.2,fract(q.y/1.25));vec3 cg=h23(vec2(floor(gq.x),floor(q.y/1.25))+h.yx*31.);float gx=abs(fract(gq.x)-.5),yy=gq.y;vec3 gc=mix(mix(vec3(.05,.055,.07),vec3(.50,.45,.37),step(.42,cg.x)),mix(vec3(.24,.07,.05),mix(vec3(.07,.12,.2),vec3(.16,.17,.10),step(.7,cg.x)),step(.35,cg.z)),step(.5,cg.y));float hw=.485-.38*smoothstep(.80,.865,yy);c=mix(wc*.42,gc*(.72+.28*cos(gx*9.))*(.7+.4*yy),smoothstep(hw,hw-.03,gx)*step(.16+.22*cg.y,yy)*step(yy,.86)*step(q.y,2.5));}else c=mix(mix(c*.55,vec3(.7,.64,.54),step(.5,q.y)*step(q.y,2.45)),mix(vec3(v.x),v,.55)*.6*(.3+.7*sin(uz*3.1416))*step(fract(q.y*1.9),.4+.5*v.y),s2);}}
        if(shop>.5){float ct=step(abs(q.x-sz.x*.5),sz.x*.28)*step(q.y,1.05)*step(D*.42,q.z);if(ct>.5&&k!=t.y)c=mix(vec3(.34,.2,.12),vec3(.8,.78,.74),step(.98,q.y));}return c*(1.-.38*q.z/D)*(.72+.28*smoothstep(0.,1.2,min(min(q.x,sz.x-q.x),q.y)+.25));
      }`)
      .replace('#include <map_fragment>', `
      vec3 fN=normalize(vWN);bool up=abs(fN.y)>.6;vec3 fT=up?vec3(1,0,0):normalize(cross(vec3(0,1,0),fN));vec3 fB=up?vec3(0,0,-1):vec3(0,1,0);
      vec3 vw=normalize(vWP-cameraPosition);vec3 vt=vec3(dot(vw,fT),dot(vw,fB),dot(vw,fN));
      float layer=floor(vFac.x+.5),wt=floor(vFac.y+.5),seed=vFac.z;vec2 tuv=up?vec2(vWP.x,-vWP.z)/3.:vF/3.+seed*7.;
      vec3 wcol=vec3(1.);vec3 wnor=vec3(0,0,1);if(layer<3.5){wcol=texture(tWall,vec3(tuv,layer)).rgb;wnor=texture(tWallN,vec3(tuv,layer)).xyz*2.-1.;}
      if(!up){float gr=vn(vec2(vF.x*.35+seed*50.,vF.y*.12))*.22+vn(vec2(vF.x*2.2,vF.y*.25+seed*9.))*.12;wcol*=1.08-gr;}
      vec3 col=wcol*vColor.rgb;gR=.86;gM=0.;gRef=1.;gE=vec3(0.);vec2 nxy=wnor.xy*.9;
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
        float lit=step(1.-uNight*(wt>3.5?.93:wt>1.5?.46:.5),h.x*.999);vec3 warm=mix(vec3(1.,.72,.42),vec3(.82,.9,1.),wt>1.5?step(.35,h.z):step(.8,h.z));
        vec3 rm=room(f2,vBay,vt,h,step(3.5,wt));float cov=0.;if(wt<3.5){float bl=h.y<.55?h.y*1.5:0.;cov=step(r.w-(r.w-r.y)*bl,f2.y);if(h.z>.7)cov=max(cov,step(abs(f2.x-(r.x+r.z)*.5),(r.z-r.x)*.5)*step((r.z-r.x)*.24,abs(f2.x-(r.x+r.z)*.5)));}
        vec3 cur=mix(vec3(.62,.6,.55),vec3(.5,.42,.36),h.z)*(.8+.2*step(.35,fract(f2.y*13.)));
        rm=mix(rm,cur,cov*.92);
        vec3 inside=rm*(wt>3.5?.05+.24*(1.-uNight):.05+.07*(1.-uNight));gE=rm*warm*lit*(cov>.5?.36:.72)*(wt>3.5?.62:1.);if(wt>3.5)gE+=rm*.05*(1.-uNight);
        vec3 gcol=inside;float gm=.0;if(wt>1.5&&wt<3.5){gm=.72;gcol=mix(vec3(.30,.38,.42),mix(vec3(.42,.40,.36),vec3(.26,.34,.46),step(.5,fract(seed*13.))),step(.33,fract(seed*5.)));if(wt<2.5&&f.y<.95){gcol*=.62;gE*=.12;}}
        
        vec3 gc=mix(gcol,fr,isF);float gr=mix(.045,.45,isF);float gmm=mix(gm,wt<2.5&&wt>1.5?.6:.1,isF);
        vec3 rev=col*.62;vec3 op=mix(rev,gc,gl);float ro=mix(.9,gr,gl);gE*=gl*(1.-isF)*open;
        {vec3 L=(vec4(sunV(),0.)*viewMatrix).xyz;vec3 lt=vec3(dot(L,fT),dot(L,fB),dot(L,fN));if(lt.z>.02&&fade<.9){vec2 fs=f+lt.xy/max(lt.z,.12)*dep;vec2 si=smoothstep(r.xy-.03,r.xy+.03,fs)*(1.-smoothstep(r.zw-.03,r.zw+.03,fs));op*=mix(mix(.42,1.,si.x*si.y),1.,max(fade,gl*(1.-isF)*.75));}
          float g2=gl*(1.-isF);vec3 rf=reflect(vw,fN);float az=atan(rf.x,rf.z);float sk=.10+.34*h11(floor(az*9.)+floor(seed*31.))*step(.25,h11(floor(az*9.)*3.7+floor(seed*31.)));float bd=smoothstep(sk+.012,sk-.012,rf.y);vec2 wq=vec2(az*34.,rf.y*30.);vec2 wa=max(fwidth(wq),vec2(.02));vec2 wt2=smoothstep(vec2(.45)-wa,vec2(.45)+wa,fract(wq))*(1.-smoothstep(vec2(1.)-wa,vec2(1.),fract(wq)));vec3 bc=mix(vec3(.31,.30,.28),vec3(.17,.19,.22),mix(wt2.x*wt2.y,.3,smoothstep(.15,.5,max(wa.x,wa.y))));float fre=.05+.95*pow(1.-clamp(-dot(vw,fN),0.,1.),5.);gE+=bc*skyC()*g2*bd*mix(fre,.55,gm)*(1.-uNight)*.9;gRef=1.-g2*bd*open*.85;}
        if(wt<1.5||wt>2.5&&wt<3.5){float st=vn(vec2(vF.x*5.,floor(vF.y/vBay.y)*3.+seed*40.));col*=1.-.20*st*smoothstep(r.y,.0,f.y)*step(f.y,r.y)*(1.-fade);}
        col=mix(col,op,open);gR=mix(gR,ro,open);gM=gmm*gl*open;nxy*=1.-open;nxy+=(h.yz-.5)*.016*open*gl*(1.-isF);
        if(wt<1.5){float sl=smoothstep(.0,.02,f.y-(r.y-.1))*(1.-smoothstep(.0,.02,f.y-r.y))*step(r.x-.08,f.x)*step(f.x,r.z+.08);col=mix(col,vec3(.62,.6,.57),sl*(1.-fade));}
        col*=mix(1.,.82+.18*smoothstep(0.,.5,abs(f.y-r.w)),(1.-open)*step(r.w,f.y)*0.);
      }else if(wt>4.5&&wt<5.5){float s=fract(vF.y*3.1);float t=fract(vF.x*4.6);float k=.62+.38*sin(t*3.1416);col=vColor.rgb*k*(.72+.28*s)*(.82+.3*h21(floor(vec2(vF.x*4.6,vF.y*3.1))));nxy=vec2(cos(t*3.1416)*.55,.18);gR=.8;}
      else if(wt>5.5&&wt<6.5){col=vec3(.16,.2,.22);gM=.7;gR=.06;}
      else if(wt>6.5){col=vColor.rgb;gR=.42;gM=.55;nxy=vec2(0.);if(wt>7.5){gE=vColor.rgb*uNight*3.;gM=0.;}}
      if(up&&wt<.5){gR=mix(gR,.25,uWet*.8);col*=1.-.35*uWet;}
      diffuseColor.rgb=col;gN=normalize(fT*nxy.x+fB*nxy.y+fN*wnor.z);`)
      .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('void main() {', `vec3 sunV(){
#if NUM_DIR_LIGHTS>0
return directionalLights[0].direction;
#else
return vec3(0.,1.,0.);
#endif
}vec3 skyC(){
#if NUM_DIR_LIGHTS>0
return directionalLights[0].color*.09+vec3(.05,.07,.1);
#else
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
  for (const [x, , z] of pts) splat(f, x, z, 34, 8.5, 2.3, 1); for (const [x, z, dx, dz] of shops) splat(s, x, z, 11, 3.2, 2, .85, dx, dz);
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
export function lampHook(m) {
  if (m.userData.lh) return m; m.userData.lh = true; const prev = m.onBeforeCompile, own = Object.hasOwn(m, 'onBeforeCompile'), k = own ? m.customProgramCacheKey() : 'std', skin = !!m.userData.skin;
  m.onBeforeCompile = (s, r) => {
    if (own) prev.call(m, s, r); s.uniforms.tLamp = lampTex; s.uniforms.uNt = U.uNight; s.uniforms.tFar = FAR.t; s.uniforms.uFar = FAR.m; s.uniforms.uFarOn = FAR.on;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW;').replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 lw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nlw=instanceMatrix*lw;\n#endif\nvLW=(modelMatrix*lw).xyz;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
#define FARSH
varying vec3 vLW;uniform sampler2D tLamp;uniform float uNt,uFarOn;uniform highp sampler2D tFar;uniform mat4 uFar;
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
      if(uNt>.02){vec2 lu=(vLW.xz-vec2(${LAMP.x.toFixed(1)},${LAMP.z.toFixed(1)}))/${LAMP.size.toFixed(1)}+.5;if(lu.x>0.&&lu.x<1.&&lu.y>0.&&lu.y<1.){float lg=4.4+12.*smoothstep(430.,-470.,vLW.z);float lh=vLW.y-lg;vec3 wn=inverseTransformDirection(normal,viewMatrix);vec2 lm=texture2D(tLamp,lu).rg;float gl=textureLod(tLamp,lu,4.6).r+textureLod(tLamp,lu,6.).r;
        float li=lm.r*exp(-max(lh-6.,0.)*.34)*(.55+.45*max(wn.y,0.));float sp=lm.g*exp(-max(lh-2.6,0.)*.9)*(.75+.25*wn.y);float cg=gl*exp(-max(lh-10.,0.)*.045)*(.62+.38*abs(wn.y));
        reflectedLight.directDiffuse+=diffuseColor.rgb*uNt*${skin ? '.62' : '1.'}*(vec3(1.,.70,.42)*li*3.6+vec3(1.,.84,.62)*sp*2.6+vec3(.92,.70,.56)*cg*.42);}}`);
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
        ${o.track ? `gc*=mix(1.,.86,smoothstep(.35,.75,vn(vWP.xz*.9))*.6);{vec2 pc=vWP.xz/vec2(6.3,4.1);vec2 pi=floor(pc),pf=fract(pc);float ph=h21(pi);if(ph>.9){vec2 e=min(pf,1.-pf)*vec2(6.3,4.1);float in1=smoothstep(.35,.45,min(e.x,e.y)-ph*.3);gc*=mix(1.,ph>.95?.72:1.14,in1);gc*=1.-.45*smoothstep(.07,.0,abs(min(e.x,e.y)-.4-ph*.3));}
          float dst=length(vWP-cameraPosition);if(dst<45.){float ck=abs(vn(vWP.xz*.55+vn(vWP.xz*2.1)*.35)-.5);gc*=1.-.5*smoothstep(.012,.002,ck)*smoothstep(.42,.6,vn(vWP.xz*.06+9.))*(1.-dst/45.);}
          float oil=smoothstep(.76,.9,vn(vWP.xz*.42+31.));gc*=1.-.35*oil;}` : ''}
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
        vec3 g=two(map,p*.28);g=mix(vec3(dot(g,vec3(.3,.6,.1))),g,.72)*vec3(1.62,1.42,1.25);g*=mix(vec3(1.18,1.02,.74),vec3(.80,.94,.86),smoothstep(.25,.75,vn(p*.012)*.7+vn(p*.05)*.3));
        vec3 r=tri(tRock,vWP*.085,tw);r*=mix(vec3(1.),vec3(1.1,.98,.82),vn(p*.02));
        vec3 c=mix(g,two(tDirt,p*.22),dt);vec3 sc=two(tSand,p*.2);c=mix(c,sc,sd);c=mix(c,r,rk);
        vec3 nm=mix(texture2D(nGrass,p*.28).xyz,texture2D(nSand,p*.2).xyz,sd)*2.-1.;vec3 nr=tri(nRock,vWP*.085,tw)*2.-1.;nm=mix(nm,nr*vec3(1.7,1.7,1.),rk);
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
