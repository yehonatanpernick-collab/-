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
// photographed panoramas of real rooms, projected on the walls, floor and ceiling of a box behind every window
const ROOMS = 20, SHOPK = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 2, 11, 4, 12, 13];
function panoTex(w, h) {
  const data = new Uint8Array(w * h * 4 * ROOMS), t = new T.DataArrayTexture(data, w, h, ROOMS);
  t.format = T.RGBAFormat; t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.wrapT = T.ClampToEdgeWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true;
  t.ready = Promise.all(Array.from({ length: ROOMS }, (_, k) => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(0, h); g.scale(1, -1); g.drawImage(im, 0, 0, w, h); data.set(g.getImageData(0, 0, w, h).data, k * w * h * 4); ok(); }; im.onerror = no; im.src = `assets/room${k}.webp`; }))).then(() => { t.needsUpdate = true; });
  return t;
}
const ROOM_GLSL = `
      const float YAW[20]=float[20](.62,.92,.86,.40,.55,.80,.42,.22,.30,.90,.62,.50,.62,.14,.30,.88,.22,.36,.14,.34);
      const int SHOPK[16]=int[16](${SHOPK.join()});
      vec3 photo(vec2 p,vec3 b,vec3 v,int k,float flip,float lod){
        vec3 d=vec3(v.xy,max(-v.z,.02)),inv=1./(d+vec3(equal(d,vec3(0.)))*1e-4),o=vec3(p,0.);vec3 t=max((b-o)*inv,-o*inv);float q=min(min(t.x,t.y),t.z);
        vec3 e=o+d*q-vec3(b.x*.5,min(1.55,b.y*.45),b.z*.42);e.x*=flip;float u=YAW[k]+atan(e.x,e.z)*.1591549,w=.5+asin(clamp(e.y/length(e),-1.,1.))*.3183099;
        vec3 c=textureLod(tRoom,vec3(u,w,float(k)),lod).rgb;return c*(1.+1.6*smoothstep(.72,1.,dot(c,vec3(.333))));
      }`;
export function makeFacade() {
  const WS = { low: 512, medium: 768 }[G.quality] || 1024;
  const m = new T.MeshStandardMaterial({ vertexColors: true });
  const wall = arrayTex(['plaster', 'concrete', 'brick', 'stone', 'roof'], WS, true), wn = arrayTex(['plaster_n', 'concrete_n', 'brick_n', 'stone_n', 'roof_n'], WS, false);
  const pano = { low: [512, 256], medium: [768, 384] }[G.quality] || [1024, 512], rooms = panoTex(...pano);
  m.ready = Promise.all([wall.ready, wn.ready, rooms.ready]);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tWall: { value: wall }, tWallN: { value: wn }, tRoom: { value: rooms }, uNight: U.uNight, uWet: U.uWet, uTm: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 fac;attribute vec2 bay;flat varying vec3 vFac;flat varying vec2 vBay;varying vec2 vF;varying vec3 vWP;flat varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vF=uv;vFac=fac;vBay=bay;vWP=(modelMatrix*vec4(position,1.)).xyz;vWN=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;uniform sampler2DArray tWall,tWallN,tRoom;uniform float uNight,uWet;
      flat varying vec3 vFac;flat varying vec2 vBay;varying vec2 vF;varying vec3 vWP;flat varying vec3 vWN;float gR,gM,gRef;vec3 gN,gE;vec3 sunV();vec3 skyC();uniform float uTm;${HASH}${WORN}${ROOM_GLSL}`)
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
        float rl=clamp(log2(max(max(fw.x,fw.y),1e-5)*${(pano[0] / 26).toFixed(1)}),0.,7.);vec3 rm;if(wt<3.5)rm=photo(f2+vec2(vBay.x*.35,0.),vec3(vBay.x*1.7,vBay.y,4.4),vt,14+int(h.x*5.99),h.z>.5?1.:-1.,rl);else{float c0=ceil(sq*sp/vBay.x-.5),c1=ceil((sq+1.)*sp/vBay.x-.5);rm=photo(vec2(f2.x+(cell.x-c0)*vBay.x,f2.y),vec3((c1-c0)*vBay.x,vBay.y-.5,7.5),vt,SHOPK[int(mod(floor(seed*16.)+sq*5.,16.))],hs.y>.5?1.:-1.,rl);}float cov=0.;if(wt<3.5){float bl=h.y<.55?h.y*1.5:0.;cov=step(r.w-(r.w-r.y)*bl,f2.y);if(h.z>.7)cov=max(cov,step(abs(f2.x-(r.x+r.z)*.5),(r.z-r.x)*.5)*step((r.z-r.x)*.24,abs(f2.x-(r.x+r.z)*.5)));}
        vec3 cur=mix(vec3(.62,.6,.55),vec3(.5,.42,.36),h.z)*(.8+.2*step(.35,fract(f2.y*13.)));
        rm=mix(rm,cur,cov*.92);
        vec3 inside=rm*(wt>3.5?.05+.13*(1.-uNight):.05+.07*(1.-uNight));gE=rm*warm*lit*(cov>.5?.36:.72)*(wt>3.5?.62:1.);if(wt>3.5)gE+=rm*.10*(1.-uNight);
        vec3 gcol=inside;float gm=.0;if(wt>1.5&&wt<3.5){gm=.72;gcol=mix(vec3(.30,.38,.42),mix(vec3(.42,.40,.36),vec3(.26,.34,.46),step(.5,fract(seed*13.))),step(.33,fract(seed*5.)));if(wt<2.5&&f.y<.95){gcol*=.62;gE*=.12;}}
        
        vec3 gc=mix(gcol,fr,isF);float gr=mix(.045,.45,isF);float gmm=mix(gm,wt<2.5&&wt>1.5?.6:.1,isF);
        vec3 rev=col*.62;vec3 op=mix(rev,gc,gl);float ro=mix(.9,gr,gl);gE*=gl*(1.-isF)*open;
        {vec3 L=(vec4(sunV(),0.)*viewMatrix).xyz;vec3 lt=vec3(dot(L,fT),dot(L,fB),dot(L,fN));if(lt.z>.02&&fade<.9){vec2 fs=f+lt.xy/max(lt.z,.12)*dep;vec2 si=smoothstep(r.xy-.03,r.xy+.03,fs)*(1.-smoothstep(r.zw-.03,r.zw+.03,fs));op*=mix(mix(.42,1.,si.x*si.y),1.,max(fade,gl*(1.-isF)*.75));}
          float g2=gl*(1.-isF);vec3 rf=reflect(vw,fN);float az=atan(rf.x,rf.z);float sk=.10+.34*h11(floor(az*9.)+floor(seed*31.))*step(.25,h11(floor(az*9.)*3.7+floor(seed*31.)));float bd=smoothstep(sk+.05,sk-.05,rf.y);vec2 wq=vec2(az*34.,rf.y*30.);vec2 wa=max(fwidth(wq),vec2(.02));vec2 wt2=smoothstep(vec2(.45)-wa,vec2(.45)+wa,fract(wq))*(1.-smoothstep(vec2(1.)-wa,vec2(1.),fract(wq)));vec3 bc=mix(vec3(.29,.285,.27),vec3(.21,.22,.235),mix(wt2.x*wt2.y,.3,max(smoothstep(.15,.5,max(wa.x,wa.y)),wt>3.5?.82:.45)))*(.8+.4*vn(vec2(az*5.,rf.y*4.)+seed*9.));float fre=(wt>3.5?.16:.07)+.93*pow(1.-clamp(-dot(vw,fN),0.,1.),5.);gE+=bc*skyC()*g2*bd*mix(fre,.55,gm)*(1.-uNight)*.9;gRef=1.-g2*bd*open*.85;}
        if(wt<1.5||wt>2.5&&wt<3.5){float st=vn(vec2(vF.x*5.,floor(vF.y/vBay.y)*3.+seed*40.));col*=1.-.20*st*smoothstep(r.y,.0,f.y)*step(f.y,r.y)*(1.-fade);}
        col=mix(col,op,open);gR=mix(gR,ro,open);gM=gmm*gl*open;nxy*=1.-open;nxy+=(h.yz-.5)*.016*open*gl*(1.-isF);
        if(wt<1.5){float sl=smoothstep(.0,.02,f.y-(r.y-.1))*(1.-smoothstep(.0,.02,f.y-r.y))*step(r.x-.08,f.x)*step(f.x,r.z+.08);col=mix(col,vec3(.62,.6,.57),sl*(1.-fade));}
        col*=mix(1.,.82+.18*smoothstep(0.,.5,abs(f.y-r.w)),(1.-open)*step(r.w,f.y)*0.);
      }else if(wt>4.5&&wt<5.5){vec2 ru=vF/3.2+seed*3.;col=texture(tWall,vec3(ru,4.)).rgb*mix(vec3(1.),vColor.rgb/max(dot(vColor.rgb,vec3(.333)),.02),.3)*(.75+.5*vn(vF*.6+seed*20.));vec3 rn=texture(tWallN,vec3(ru,4.)).xyz*2.-1.;nxy=rn.xy*1.2;gR=.82;}
      else if(wt>5.5&&wt<6.5){col=vec3(.16,.2,.22);gM=.7;gR=.06;}
      else if(vFac.y>8.8){float dw=length(vWP-cameraPosition),nr=1.-smoothstep(1.,3.5,dw);vec2 wv=vF*vec2(330.,330.);float wea=(sin(wv.x)*sin(wv.y))*nr;float fo=vn(vec2(vF.x*3.1,vF.y*.7)+vWP.xz*.21);col=vColor.rgb*(1.+.09*wea)*(1.06-.2*fo-.16*vn(vWP.xz*.9)*smoothstep(.2,1.5,vF.y));nxy=vec2((vn(vec2(vF.x*3.1+.12,vF.y*.7)+vWP.xz*.21)-fo)*1.1,0.);gR=.93;if(vFac.y>9.2)col*=.40*vec3(1.05,1.,.9);}
      else if(wt>6.5){float dw=length(vWP-cameraPosition);vec2 wq=up?vWP.xz:vec2(dot(vWP,fT),vWP.y);col=wt>7.5?vColor.rgb:worn(vColor.rgb,wq,up?1.:0.,dw);gR=.34+.3*vn(wq*4.3+7.);gM=.42;nxy=vec2(0.);if(wt>7.5){gE=vColor.rgb*uNight*3.;gM=0.;}}
      else if(layer>3.5){vec2 wq=up?vWP.xz:vec2(dot(vWP,fT),vWP.y);col=worn(col,wq,up?1.:0.,length(vWP-cameraPosition));gR=.62+.3*vn(wq*4.3+7.);}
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
// paint that has stood outside: uneven tone, rain streaks, scuffs and small chips
const WORN = `vec3 worn(vec3 c,vec2 q,float up,float dw){float fd=1.-smoothstep(9.,38.,dw);float a=vn(q*1.6+3.),b=vn(vec2(q.x*13.,q.y*1.1+a));c*=1.06-(.20*a+.13*b*(1.-up))*mix(.55,1.,fd);float nr=1.-smoothstep(4.,15.,dw),ch=vn(q*31.)*.55+vn(q*83.)*.45;c*=1.-.10*(vn(q*24.)-.5)*fd;return mix(c,c*.5+vec3(.03,.025,.02),smoothstep(.80,.86,ch)*smoothstep(.45,.75,vn(q*2.7+9.))*.6*nr);}`;
export function weather(m) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HASH}${WORN}`).replace('#include <color_fragment>', `#include <color_fragment>\nvec2 wq=vec2(vLW.x*.83+vLW.z*.61,vLW.y);diffuseColor.rgb=worn(diffuseColor.rgb,wq,0.,length(vLW-cameraPosition));`).replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(roughness+.34*(vn(wq*4.3+7.)-.5),.2,1.);`); }; m.customProgramCacheKey = () => 'worn'; return m;
}
export function lampHook(m) {
  if (m.userData.lh) return m; m.userData.lh = true; const prev = m.onBeforeCompile, own = Object.hasOwn(m, 'onBeforeCompile'), k = own ? m.customProgramCacheKey() : 'std', skin = !!m.userData.skin, cloth = skin && !/head/.test(m.name);
  m.onBeforeCompile = (s, r) => {
    if (own) prev.call(m, s, r); s.uniforms.tLamp = lampTex; s.uniforms.uNt = U.uNight; s.uniforms.tFar = FAR.t; s.uniforms.uFar = FAR.m; s.uniforms.uFarOn = FAR.on; s.uniforms.uRa = ROOM.a; s.uniforms.uRb = ROOM.b; s.uniforms.uRc = ROOM.c; s.uniforms.uFl = FLOOD;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW;').replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 lw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nlw=instanceMatrix*lw;\n#endif\nvLW=(modelMatrix*lw).xyz;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
#define FARSH
varying vec3 vLW;${ROOM_FN}
uniform sampler2D tLamp;uniform float uNt,uFarOn;uniform highp sampler2D tFar;uniform mat4 uFar;
float farS(vec3 w,vec3 n){if(uFarOn<.5)return 1.;vec3 p=(uFar*vec4(w+inverseTransformDirection(n,viewMatrix)*.55,1.)).xyz;if(p.x<.01||p.x>.99||p.y<.01||p.y>.99||p.z>1.)return 1.;p.z-=.0011;ivec2 z=textureSize(tFar,0);vec2 q=p.xy*vec2(z)-.5,f=fract(q);ivec2 i=ivec2(q);
vec4 d=vec4(texelFetch(tFar,i,0).x,texelFetch(tFar,i+ivec2(1,0),0).x,texelFetch(tFar,i+ivec2(0,1),0).x,texelFetch(tFar,i+ivec2(1,1),0).x);vec4 v=step(vec4(p.z),d);f=smoothstep(0.,1.,f);return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${cloth ? `
      #ifdef USE_MAP
      {float dv=length(vViewPosition);if(dv<9.){vec2 bx=dFdx(vMapUv),by=dFdy(vMapUv);const vec3 lw=vec3(.3,.59,.11);float h0=dot(texture2D(map,vMapUv).rgb,lw);vec2 dh=vec2(dot(texture2D(map,vMapUv+bx).rgb,lw)-h0,dot(texture2D(map,vMapUv+by).rgb,lw)-h0);dh=clamp(dh,-.12,.12)*.009*(1.-smoothstep(4.,9.,dv));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2);normal=normalize(abs(dt)*normal-gr);}}
      #endif` : ''}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      ${skin ? `#if NUM_DIR_LIGHTS>0
      {vec3 sd=directionalLights[0].direction;float nl=dot(normal,sd),wr=max((nl+.38)/1.38,0.)-max(nl,0.);float sh=1.;
      #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
      sh=.35+.65*step(.001,dot(reflectedLight.directDiffuse,vec3(1.)));
      #endif
      reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*wr*sh*vec3(.30,.15,.11);
      float fr=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.5);reflectedLight.indirectDiffuse*=1.+fr*1.1;}
      #endif` : ''}
      #if NUM_DIR_LIGHTS>0
      if(uNt<.9){vec3 bn=inverseTransformDirection(normal,viewMatrix);if(bn.y<.72){vec3 bd=inverseTransformDirection(directionalLights[0].direction,viewMatrix);vec2 bh=bn.xz/max(length(bn.xz),.25);vec3 bp=vec3(vLW.x+bh.x*3.2,vLW.y-1.,vLW.z+bh.y*3.2);float bv=farS(bp,normal)*.6+farS(bp+vec3(bh.x*5.5,1.,bh.y*5.5),normal)*.4;
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.30,.26,.21)*max(bd.y,0.)*(.5-.5*bn.y)*bv*.42;}}
      #endif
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
        float li=lm.r*exp(-max(lh-6.,0.)*.34);
        // which way the lamp is: uphill on the baked map. Gives faces a lit side, cars a moving highlight and wet roads a streak
        vec3 ll=vec3(0.,1.,0.);if(lm.r>.012){vec2 gd=vec2(texture2D(tLamp,lu+vec2(.00195,0.)).r-texture2D(tLamp,lu-vec2(.00195,0.)).r,texture2D(tLamp,lu+vec2(0.,.00195)).r-texture2D(tLamp,lu-vec2(0.,.00195)).r)/((lm.r+.02)*5.46);float gm=length(gd);ll=normalize(vec3(gd.x,0.,gd.y)/max(gm,1e-4)*min(gm*17.,10.)+vec3(0.,max(7.4-lh,.7),0.));}
        float ln=dot(wn,ll);li*=min(${skin ? 'max(ln*.72+.28,0.)' : 'max(ln*.92+.08,0.)'}/max(ll.y,.5),1.3);
        {vec3 wv=inverseTransformDirection(geometryViewDir,viewMatrix),hv=normalize(wv+ll);float nh=max(dot(wn,hv),0.),a=max(material.roughness*material.roughness,.012),q=nh*nh*(a*a-1.)+1.,D=min(a*a/(3.1416*q*q),34.);vec3 F=material.specularColor+(1.-material.specularColor)*pow(1.-max(dot(wv,hv),0.),5.);reflectedLight.directSpecular+=F*D*.25*li*uNt*vec3(1.,.72,.45)*4.2*step(0.,ln);
        #ifdef USE_CLEARCOAT
        float q2=nh*nh*(.0009-1.)+1.;clearcoatSpecularDirect+=vec3(1.,.76,.5)*(.04+.5*pow(1.-max(dot(wv,wn),0.),5.))*min(.0009/(3.1416*q2*q2),60.)*li*uNt*1.2;
        #endif
        }float sp=lm.g*exp(-max(lh-2.6,0.)*.9)*(.75+.25*wn.y);float cg=gl*exp(-max(lh-10.,0.)*.045)*(.62+.38*abs(wn.y));
        reflectedLight.directDiffuse+=diffuseColor.rgb*uNt*${skin ? '.72' : '1.'}*(vec3(1.,.70,.41)*li*3.7+vec3(1.,.82,.58)*sp*2.5+vec3(.66,.70,.86)*cg*.5);}}`);
  }; m.customProgramCacheKey = () => (cloth ? 'LC|' : skin ? 'LS|' : 'L|') + k; return m;
}
// ground surfaces share a "wet" response: darker, glossier, with puddles
export function groundMat(name, scale, o = {}) {
  const m = new T.MeshStandardMaterial({ map: tex(name, { srgb: true }), normalMap: tex(name + '_n'), roughness: o.rough ?? .92, color: o.color ?? 0xffffff }); m.normalScale.set(o.n ?? 1, o.n ?? 1);
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset; }
  m.onBeforeCompile = s => {
    s.uniforms.uWet = U.uWet; s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;uniform float uWet,uTime;float pud;${HASH}`)
      .replace('#include <map_fragment>', `vec3 fgn=abs(cross(dFdx(vWP),dFdy(vWP)));vec2 guv=(fgn.y<max(fgn.x,fgn.z)?vec2(fgn.x>fgn.z?vWP.z:vWP.x,vWP.y):vec2(vWP.x,-vWP.z))*${(1 / scale).toFixed(5)};vec3 gc=texture2D(map,guv).rgb;vec3 gc2=texture2D(map,guv*.23+.37).rgb;gc=gc*mix(vec3(1.),gc2/(dot(gc2,vec3(.333))+.02),.25)*mix(.82,1.16,vn(vWP.xz*.07));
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
