// Rendering core: shadows, sky, post-processing (AO, fog, bloom, light shafts, tone mapping)
import * as THREE from 'three';

/* ---------- Two-cascade sun shadows: light 0 = sharp map near the player, light 1 = static map of the whole city ---------- */
{
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  THREE.ShaderChunk.lights_fragment_begin = src.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  if ( receiveShadow ) {
    vec4 c0 = vDirectionalShadowCoord[ 0 ];
    vec2 e0 = abs( c0.xy / c0.w - .5 ) * 2.;
    float k0 = smoothstep( .82, .97, max( e0.x, e0.y ) );
    float s0 = 1., s1 = 1.;
    if ( k0 < 1. ) s0 = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1., directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, c0 );
    if ( k0 > 0. ) s1 = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1., directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
    directLight.color *= mix( s0, s1, k0 );
  }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + src.slice(b);
}

/* ---------- Time-of-day looks ---------- */
export const TIMES = {
  golden: { label: 'שעת זהב', el: 35, az: 191, vol: .055, sun: [1, .65, .335], sunI: 11, zen: [.055, .19, .52], mid: [.24, .44, .74], hor: [1.05, .64, .34], ground: [.30, .22, .16], fog: [.66, .60, .56], fogSun: [1.15, .74, .42], fogD: .00030, env: 1.65, sky: .95, exp: 1.10, night: .12, cloud: .40, sea: [.010, .080, .115] },
  noon: { label: 'צהריים', el: 58, az: 188, vol: .018, sun: [1, .93, .82], sunI: 5.6, zen: [.07, .24, .62], mid: [.22, .46, .82], hor: [.66, .80, .92], ground: [.42, .38, .32], fog: [.62, .74, .86], fogSun: [.95, .92, .86], fogD: .00036, env: 1.75, sky: 1.05, exp: .98, night: 0, cloud: .42, sea: [.008, .13, .17] },
  rain: { label: 'אחרי הגשם', el: 24, az: 262, vol: .03, wet: 1, sun: [.80, .52, .46], sunI: .7, zen: [.022, .055, .150], mid: [.075, .125, .26], hor: [.62, .36, .28], ground: [.07, .07, .08], fog: [.125, .145, .20], fogSun: [.48, .28, .22], fogD: .00055, env: 1.9, sky: 1.5, exp: 1.42, night: .8, cloud: .56, sea: [.006, .022, .040] },
  night: { label: 'לילה', el: 38, az: 235, vol: .02, sun: [.50, .64, 1], sunI: .55, zen: [.006, .010, .030], mid: [.016, .022, .05], hor: [.085, .062, .072], ground: [.06, .045, .035], fog: [.058, .046, .062], fogSun: [.10, .09, .11], fogD: .00062, env: 2.3, sky: 2.3, exp: 1.55, night: 1, cloud: .38, sea: [.002, .008, .016] }
};
export function sunDir(t) { const e = t.el * Math.PI / 180, a = t.az * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize(); }

/* ---------- Tiling noise: r = fbm, g = grain, b = ridges / cracks, a = broad blotches ---------- */
export function makeNoise(size = 512) {
  const d = new Uint8Array(size * size * 4);
  let s = 1337; const rnd = () => ((s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const layer = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return (x, y) => { x = x * n / size; y = y * n / size; const xi = x | 0, yi = y | 0; let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const a = g[(yi % n) * n + xi % n], b = g[(yi % n) * n + (xi + 1) % n], c = g[((yi + 1) % n) * n + xi % n], e = g[((yi + 1) % n) * n + (xi + 1) % n]; return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy; }; };
  const L = [4, 8, 16, 32, 64, 128, 256].map(layer), M = [6, 12, 24, 48].map(layer), W = [3, 5].map(layer);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    let f = 0, a = .5; for (const l of L) { f += l(x, y) * a; a *= .52; }
    let r = 0; a = .55; for (const l of M) { r += (1 - Math.abs(l(x, y) * 2 - 1)) * a; a *= .5; }
    d[i] = Math.min(255, f * 262); d[i + 1] = rnd() * 255; d[i + 2] = Math.min(255, r * 250); d[i + 3] = (W[0](x, y) * .6 + W[1](x, y) * .4) * 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---------- Sky dome ---------- */
export class Sky {
  constructor(noise) {
    this.u = { uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uCloud: { value: .5 }, uNight: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noise }, uEnv: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true,
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: /* glsl */`
varying vec3 vD; uniform vec3 uSun,uSunC,uZen,uMid,uHor,uGround; uniform float uCloud,uNight,uTime,uEnv; uniform sampler2D uNoise;
float fb(vec2 p){ return texture2D(uNoise,p).r*.62+texture2D(uNoise,p*2.7+.3).r*.26+texture2D(uNoise,p*7.1+.7).r*.12; }
float dens(vec2 p){ float broad=texture2D(uNoise,p*.23+.1).a; return smoothstep(1.02-uCloud,1.45-uCloud,fb(p)+broad*.62-.12); }
void main(){
  vec3 d=normalize(vD); float h=d.y, mu=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uMid,smoothstep(0.,.24,h)); c=mix(c,uZen,smoothstep(.10,.85,h));
  float low=1.-smoothstep(0.,.42,h);
  c+=uSunC*(pow(mu,6.)*.13*(1.+low)+pow(mu,48.)*.42+pow(mu,420.)*1.6)*(1.-uNight*.8);
  if(h>.015){
    vec2 p=d.xz/(h+.14)*.085+uTime*vec2(.00075,.0003);
    float k=dens(p); if(k>.002){
      float s=dens(p+uSun.xz*.018/(.35+uSun.y)); float lit=clamp(1.05-s*.95+.25*(1.-k),0.,1.);
      vec3 shade=mix(uMid,uHor,.45)*.72; vec3 cl=shade+uSunC*lit*(.55+pow(mu,5.)*1.9)*(1.-uNight*.72);
      c=mix(c,cl,k*.90*smoothstep(.015,.16,h));
    }
    float w=texture2D(uNoise,vec2(p.x*.35+p.y*.12,p.y*1.5)).r*texture2D(uNoise,p*.6).r; c+=uSunC*smoothstep(.30,.62,w)*.16*smoothstep(.05,.4,h)*(1.-uNight*.8);
  }
  float disc=smoothstep(.99988,.99995,mu); c+=uSunC*disc*mix(34.,3.,uNight)*(1.-uEnv);
  if(uNight>.5&&h>0.){ vec2 q=d.xz/(h+.4)*9.; float st=texture2D(uNoise,q*.13).g; c+=vec3(.9,.95,1.)*smoothstep(.988,1.,st)*.5*h; }
  if(h<0.) c=mix(c,uGround,smoothstep(0.,-.12,h)*uEnv);
  gl_FragColor=vec4(c,1.);
}` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
  }
  set(t) { const u = this.u; u.uSun.value.copy(sunDir(t)); u.uSunC.value.setRGB(...t.sun); u.uZen.value.setRGB(...t.zen); u.uMid.value.setRGB(...t.mid); u.uHor.value.setRGB(...t.hor); u.uGround.value.setRGB(...t.ground); u.uCloud.value = t.cloud; u.uNight.value = t.night > .5 ? 1 : 0; }
  // The street itself as a light source: a cube photo of the city from the kerb gives bounced light and real reflections
  probe(renderer, scene, at) {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(.3, 4000, rt); cc.position.copy(at); scene.add(cc); cc.update(renderer, scene); scene.remove(cc);
    const pm = new THREE.PMREMGenerator(renderer), o = pm.fromCubemap(rt.texture); pm.dispose(); rt.dispose(); return o.texture;
  }
  env(renderer) {
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), this.mat.clone()); m.material.uniforms = { ...this.u, uEnv: { value: 1 } }; m.frustumCulled = false;
    m.material.vertexShader = `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`; s.add(m);
    const rt = pm.fromScene(s, 0, .1, 100); pm.dispose(); return rt.texture;
  }
}

// where the water stands; the city material and the reflection pass must agree on it
export const PUDDLE = 'float puddle(vec2 p){ return smoothstep(.555,.60,texture2D(uNoise,p*.019+.31).r*.60+texture2D(uNoise,p*.083+.7).r*.40); }';
/* ---------- Post pipeline ---------- */
const FS = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.opt = { ao: true, shafts: true, samples: 4 };
    const M = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FS, fragmentShader: f, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const V = x => ({ value: x });
    this.ao = M(/* glsl */`
#include <packing>
varying vec2 v; uniform sampler2D tD,tS; uniform mat4 uIP,uP,uSM,uCW; uniform vec2 px; uniform float uVol;
float bay(vec2 p){ p=floor(mod(p,4.)); vec2 a=mod(p,2.),b=floor(p*.5); float x=abs(a.x-a.y),y=abs(b.x-b.y); return (4.*(2.*x+a.y)+2.*y+b.y)/16.; }
// how much of the way to this pixel is lit by the sun: beams between trees and houses
float beams(vec2 u,float d,float j){ vec4 q=uIP*vec4(vec3(u,min(d,.99999))*2.-1.,1.); vec3 p=q.xyz/q.w; float L=min(length(p),58.); vec3 dir=mat3(uCW)*normalize(p),o=uCW[3].xyz; float s=0.,w=0.;
  for(int i=0;i<16;i++){ float t=(float(i)+j)/16.; t*=t; vec4 c=uSM*vec4(o+dir*(t*L),1.); vec3 k=c.xyz/c.w; float g=sqrt(t)+.08; float l=.55; if(k.x>.005&&k.x<.995&&k.y>.005&&k.y<.995) l=step(k.z-.0008,unpackRGBAToDepth(texture2D(tS,k.xy))); s+=l*g; w+=g; } return s/w*(1.-exp(-L/34.)); }
vec3 vp(vec2 u){ vec4 q=uIP*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.); return q.xyz/q.w; }
void main(){
  vec2 vv=v; { vec2 v=(floor(vv/px)+.5)*px; float d=texture2D(tD,v).r; float j=bay(gl_FragCoord.xy)+.03; float vl=uVol>0.?beams(v,d,j):0.; if(d>=.99999){ gl_FragColor=vec4(1.,1.,vl,1.); return; }
  vec3 p=vp(v);
  vec3 r=vp(v+vec2(px.x,0.))-p,l=p-vp(v-vec2(px.x,0.)),t=vp(v+vec2(0.,px.y))-p,b=p-vp(v-vec2(0.,px.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
  float a=j*6.2832, o=0.;
  for(int i=0;i<14;i++){
    float k=(float(i)+.5)/14.; float R=i%2==0?mix(.15,1.4,k):mix(.8,7.,k); float ang=a+float(i)*2.39996;
    float sr=clamp(R*uP[1][1]/max(-p.z,.5)*.5,px.y*1.5,.16);
    vec2 u=v+vec2(cos(ang)*uP[0][0]/uP[1][1],sin(ang))*sr;
    vec3 s=vp(u)-p; float L=length(s); o+=max(0.,dot(n,s)/L-.08-.0006*-p.z)*smoothstep(R*2.6,R*.6,L);
  }
  gl_FragColor=vec4(pow(clamp(1.-o/14.*2.5,0.,1.),1.35),clamp(-p.z/600.,0.,1.),vl,1.);
}}`, { tD: V(null), tS: V(null), uSM: V(new THREE.Matrix4()), uCW: V(new THREE.Matrix4()), uVol: V(0), uIP: V(new THREE.Matrix4()), uP: V(new THREE.Matrix4()), px: V(new THREE.Vector2()) });
    this.lit = M(/* glsl */`
varying vec2 v; uniform sampler2D tC,tD,tA; uniform mat4 uIP; uniform mat3 uR; uniform vec3 uCam,uSun,uFog,uFogS,uHor,uSunC; uniform float uFD,uAO,uNight,uVol; uniform vec2 apx;
void main(){
  vec4 col=texture2D(tC,v); vec3 c=col.rgb; if(!(c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<1e6&&c.g<1e6&&c.b<1e6)) c=vec3(0.); c=min(c,vec3(60.)); float d=texture2D(tD,v).r; float vl=0.; // a broken pixel must never reach the bloom
  if(d<.99999){
    vec4 q=uIP*vec4(vec3(v,d)*2.-1.,1.); vec3 p=q.xyz/q.w; float L=length(p); vec3 w=uR*(p/L);
    if(uAO>.5){ float me=clamp(-p.z/600.,0.,1.),s=0.,k=0.,kv=0.; for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){ vec3 a=texture2D(tA,v+(vec2(x,y)-.5)*apx).rgb; float g=abs(a.g-me)<me*.07+.0002?1.:.003; s+=a.r*g;float h=abs(a.g-me)<me*.2+.0015?1.:.02; vl+=a.b*h;kv+=h;k+=g; } vl/=kv; float ao=s/k; c*=mix(vec3(ao),vec3(1.),vec3(.10,.05,.02)); }
    float y0=uCam.y,y1=uCam.y+w.y*L,H=70.; float hi=abs(y1-y0)<.5?exp(-max(y0,0.)/H):(exp(-max(min(y0,y1),0.)/H)-exp(-max(max(y0,y1),0.)/H))*H/max(abs(y1-y0),.5);
    float f=1.-exp(-uFD*L*(.35+.9*clamp(hi,0.,1.))); float mu=max(dot(w,uSun),0.);
    vec3 fc=mix(uFog,uFogS,pow(mu,5.)*.85+pow(mu,1.5)*.15); c=mix(c,fc,clamp(f,0.,.985)); vec3 hc=uHor+uSunC*(pow(mu,6.)*.26+pow(mu,48.)*.42)*(1.-uNight*.8); c=mix(c,hc,smoothstep(1300.,6800.,L));
    c+=uSunC*vl*uVol*(.22+pow(mu,3.)*1.5+pow(mu,24.)*1.4);
  }
  gl_FragColor=vec4(c,1.);
}`, { tC: V(null), tD: V(null), tA: V(null), uIP: V(new THREE.Matrix4()), uR: V(new THREE.Matrix3()), uCam: V(new THREE.Vector3()), uSun: V(new THREE.Vector3()), uFog: V(new THREE.Color()), uHor: V(new THREE.Color()), uSunC: V(new THREE.Color()), uFogS: V(new THREE.Color()), uFD: V(.001), uAO: V(1), uNight: V(0), uVol: V(0), apx: V(new THREE.Vector2()) });
    // wet streets: the picture itself is traced in the thin film of water on the ground
    this.wet = M(/* glsl */`
varying vec2 v; uniform sampler2D tC,tD,uNoise; uniform mat4 uIP,uP,uCW,uV; uniform vec2 px; uniform float uWet,uTime;
${PUDDLE}
vec3 vp(vec2 u,float d){ vec4 q=uIP*vec4(vec3(u,d)*2.-1.,1.); return q.xyz/q.w; }
vec3 wp(vec2 u){ return (uCW*vec4(vp(u,texture2D(tD,u).r),1.)).xyz; }
void main(){
  vec3 c=texture2D(tC,v).rgb; gl_FragColor=vec4(c,1.); float d=texture2D(tD,v).r; if(d>=.99999) return;
  vec3 P=vp(v,d),W=(uCW*vec4(P,1.)).xyz; if(W.y>.26||W.y<-.3||W.x<-456.||-P.z>150.) return;
  vec3 a=wp(v+vec2(px.x,0.))-W,b=wp(v-vec2(px.x,0.))-W,e=wp(v+vec2(0.,px.y))-W,f=wp(v-vec2(0.,px.y))-W; vec3 X=dot(a,a)<dot(b,b)?a:-b,Y=dot(e,e)<dot(f,f)?e:-f; float up=abs(normalize(cross(X,Y)).y); if(!(up>.9)) return;
  float pu=puddle(W.xz); vec2 rp=(texture2D(uNoise,W.xz*.9+uTime*.01).rg-.5); vec3 N=normalize(vec3(rp.x*mix(.030,.004,pu),1.,rp.y*mix(.030,.004,pu)));
  vec3 cam=uCW[3].xyz,I=normalize(W-cam),Rw=reflect(I,N); Rw.y=max(Rw.y,.02); vec3 R=mat3(uV)*Rw; float cs=max(0.,dot(-I,N)); float F=(.05+.95*pow(1.-cs,4.))*mix(.42,.96,pu)*uWet;
  float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))),t=.10,t0=0.,hit=0.; vec2 u=v; P.z+=.002*-P.z;
  for(int i=0;i<44;i++){ float s=t*(1.+j*.14); vec3 q=P+R*s; if(q.z>-.05) break; vec4 k=uP*vec4(q,1.); u=k.xy/k.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; float D=texture2D(tD,u).r,z=vp(u,D).z,g=z-q.z; if(D<.99999&&g>0.&&g<max(.35,(s-t0)*1.6+.02*-q.z)){ float lo=t0,hi=s; for(int n=0;n<5;n++){ float m=(lo+hi)*.5; vec3 r=P+R*m; vec4 h=uP*vec4(r,1.); vec2 w=h.xy/h.w*.5+.5; if(vp(w,texture2D(tD,w).r).z>r.z){ hi=m; u=w; } else lo=m; } hit=1.; t=hi; break; } t0=s; t*=1.17; }
  if(hit<.5) return; // open sky: the surface's own environment reflection is already right
  float bl=(1.-pu)*clamp(t/9.,.12,1.)*.030; vec3 r=vec3(0.); float w=0.; for(int i=-3;i<=3;i++){ float o=(float(i)+(j-.5)*.9)/3.; float g=exp(-o*o*1.6); vec2 q=u+vec2(o*bl*.12,o*bl); r+=min(texture2D(tC,clamp(q,px,1.-px)).rgb,vec3(14.))*g; w+=g; } r/=w;
  vec2 ed=smoothstep(vec2(0.),vec2(.07,.05),u)*smoothstep(vec2(0.),vec2(.07,.05),1.-u); float A=F*ed.x*ed.y*smoothstep(150.,90.,-P.z); if(!(r.r>=0.&&r.g>=0.&&r.b>=0.)) return; gl_FragColor=vec4(mix(c,r,A),1.);
}`, { tC: V(null), tD: V(null), uNoise: V(null), uIP: V(new THREE.Matrix4()), uP: V(new THREE.Matrix4()), uCW: V(new THREE.Matrix4()), uV: V(new THREE.Matrix4()), px: V(new THREE.Vector2()), uWet: V(0), uTime: V(0) });
    this.down = M(/* glsl */`
varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float uT;
vec3 s(vec2 o){ vec3 c=min(texture2D(t,v+o*px).rgb,vec3(24.)); return uT>0.?c/(1.+max(c.r,max(c.g,c.b))*.12):c; }
void main(){ vec3 c=s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625;
  if(uT>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-uT)/max(l,1e-4); } gl_FragColor=vec4(c,1.); }`, { t: V(null), px: V(new THREE.Vector2()), uT: V(0) });
    this.up = M(`varying vec2 v; uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++) c+=texture2D(t,v+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.; gl_FragColor=vec4(texture2D(b,v).rgb+c*.85,1.); }`, { t: V(null), b: V(null), px: V(new THREE.Vector2()) });
    this.shaft = M(/* glsl */`
varying vec2 v; uniform sampler2D tC,tD; uniform vec2 uS; uniform float asp;
void main(){ vec2 d=(uS-v)/26.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec2 u=v+d*j; vec3 c=vec3(0.); float w=1.;
  for(int i=0;i<26;i++){ if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.&&texture2D(tD,u).r>=.99999){ float q=length((u-uS)*vec2(asp,1.)); c+=min(texture2D(tC,u).rgb,vec3(3.))*w*smoothstep(.55,0.,q); } u+=d; w*=.955; } gl_FragColor=vec4(c/26.,1.); }`, { tC: V(null), tD: V(null), uS: V(new THREE.Vector2()), asp: V(1) });
    this.out = M(/* glsl */`
varying vec2 v; uniform sampler2D tC,tB,tS; uniform float uExp,uT,uBlur,uSh,uNight,asp,uFlash; uniform vec3 uShC;
vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
void main(){
  vec2 q=v-.5; float r2=dot(q*vec2(asp*.7,1.),q*vec2(asp*.7,1.)); vec3 c;
  if(uBlur>.003){ c=vec3(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); for(int i=0;i<8;i++){ float k=(float(i)+j)/8.; c+=texture2D(tC,v-q*k*uBlur*smoothstep(.02,.35,r2)).rgb; } c/=8.; } else c=texture2D(tC,v).rgb;
  c+=texture2D(tB,v).rgb*mix(.055,.13,uNight); c+=texture2D(tS,v).rgb*uShC*uSh;
  c*=uExp*(1.-r2*.42);
  c=aces(c*1.55); 
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.12); c=mix(c,c*c*(3.-2.*c),.16); c*=mix(vec3(.95,.99,1.07),vec3(1.03,1.,.95),smoothstep(.05,.6,l));
  c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,vec3(1.),uFlash);
  gl_FragColor=vec4(c,1.);
}`, { tC: V(null), tB: V(null), tS: V(null), uExp: V(1), uT: V(0), uBlur: V(0), uSh: V(0), uNight: V(0), asp: V(1), uFlash: V(0), uShC: V(new THREE.Color()) });
    // last step, at the screen's own resolution: smooth the stair-steps, bring back crispness, a breath of film grain
    this.fin = M(/* glsl */`
varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float uT,uK;
float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){
  vec3 m=texture2D(t,v).rgb,a=texture2D(t,v+px*vec2(-.5,-.5)).rgb,b=texture2D(t,v+px*vec2(.5,-.5)).rgb,c=texture2D(t,v+px*vec2(-.5,.5)).rgb,d=texture2D(t,v+px*vec2(.5,.5)).rgb;
  float A=lu(a),B=lu(b),C=lu(c),D=lu(d),Mm=lu(m),lo=min(Mm,min(min(A,B),min(C,D))),hi=max(Mm,max(max(A,B),max(C,D))); vec3 o=m;
  if(hi-lo>max(.035,hi*.11)){ vec2 g=vec2(-((A+B)-(C+D)),(A+C)-(B+D)); float r=max((A+B+C+D)*.03125,.0078); g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*px; vec3 p=.5*(texture2D(t,v+g*(1./3.-.5)).rgb+texture2D(t,v+g*(2./3.-.5)).rgb),q=p*.5+.25*(texture2D(t,v-g*.5).rgb+texture2D(t,v+g*.5).rgb); float l=lu(q); o=l<lo||l>hi?p:q; }
  vec3 n=texture2D(t,v+vec2(px.x,0.)).rgb,s=texture2D(t,v-vec2(px.x,0.)).rgb,e=texture2D(t,v+vec2(0.,px.y)).rgb,w=texture2D(t,v-vec2(0.,px.y)).rgb; vec3 mn=min(m,min(min(n,s),min(e,w))),mx=max(m,max(max(n,s),max(e,w))); vec3 k=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-3),0.,1.));
  o=clamp(o+(o*4.-n-s-e-w)*k*uK,mn*.94,min(mx*1.05,vec3(1.)));
  o+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.011; gl_FragColor=vec4(o,1.);
}`, { t: V(null), px: V(new THREE.Vector2()), uT: V(0), uK: V(.16) });
  }
  size(w, h) {
    this.w = w; this.h = h; for (const t of this.rts || []) { t.depthTexture?.dispose(); t.dispose(); } this.rts = [];
    const H = THREE.HalfFloatType, mk = (a, b, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: H, depthBuffer: false, ...o }); t.texture.generateMipmaps = false; this.rts.push(t); return t; };
    this.main = mk(w, h, { depthBuffer: true, samples: this.opt.samples }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.rA = mk(w / 2, h / 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.rL = mk(w, h); this.rW = mk(w, h); this.rO = mk(w, h, { type: THREE.UnsignedByteType }); this.rS = mk(w / 4, h / 4);
    this.dn = []; this.us = []; let a = w / 2, b = h / 2; for (let i = 0; i < 6; i++) { this.dn.push(mk(a, b)); this.us.push(mk(a, b)); a /= 2; b /= 2; }
  }
  look(t) { const u = this.lit.uniforms; u.uSun.value.copy(sunDir(t)); u.uFog.value.setRGB(...t.fog); u.uFogS.value.setRGB(...t.fogSun); u.uFD.value = t.fogD; u.uHor.value.setRGB(...t.hor); u.uSunC.value.setRGB(...t.sun); u.uNight.value = t.night; const o = this.out.uniforms; o.uExp.value = t.exp; o.uNight.value = t.night; this.vol = t.vol; this.wetK = t.wet || 0; o.uShC.value.setRGB(...t.sun); this.shK = t.night > .9 ? 0 : t.el < 30 ? .75 : .3; }
  pass(m, rt) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.scene, this.cam); }
  render(scene, cam, time, sun) {
    const r = this.r; r.setRenderTarget(this.main); r.render(scene, cam); const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const D = this.main.depthTexture;
    if (this.opt.ao) { const u = this.ao.uniforms; u.tD.value = D; u.tS.value = sun?.shadow.map?.texture ?? null; u.uVol.value = u.tS.value ? 1 : 0; if (sun) u.uSM.value.copy(sun.shadow.matrix); u.uCW.value.copy(cam.matrixWorld); u.uIP.value.copy(cam.projectionMatrixInverse); u.uP.value.copy(cam.projectionMatrix); u.px.value.set(1 / this.w, 1 / this.h); this.pass(this.ao, this.rA); }
    let img = this.main.texture; if (this.wetK && this.opt.wet !== false) { const u = this.wet.uniforms; u.tC.value = img; u.tD.value = D; u.uNoise.value = this.noise; u.uWet.value = this.wetK; u.uTime.value = time; u.uIP.value.copy(cam.projectionMatrixInverse); u.uP.value.copy(cam.projectionMatrix); u.uCW.value.copy(cam.matrixWorld); u.uV.value.copy(cam.matrixWorldInverse); u.px.value.set(1 / this.w, 1 / this.h); this.pass(this.wet, this.rW); img = this.rW.texture; }
    { const u = this.lit.uniforms; u.tC.value = img; u.tD.value = D; u.tA.value = this.rA.texture; u.uAO.value = this.opt.ao ? 1 : 0; u.uVol.value = this.opt.ao ? this.vol : 0; u.apx.value.set(2 / this.w, 2 / this.h); u.uIP.value.copy(cam.projectionMatrixInverse); u.uR.value.setFromMatrix4(cam.matrixWorld); u.uCam.value.setFromMatrixPosition(cam.matrixWorld); this.pass(this.lit, this.rL); }
    let src = this.rL; for (let i = 0; i < 6; i++) { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.uT.value = i ? 0 : .9; this.pass(this.down, this.dn[i]); src = this.dn[i]; }
    for (let i = 4; i >= 0; i--) { const u = this.up.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.b.value = this.dn[i].texture; this.pass(this.up, this.us[i]); src = this.us[i]; }
    const s = this.lit.uniforms.uSun.value.clone().multiplyScalar(1000).add(cam.getWorldPosition(new THREE.Vector3())).project(cam); let sh = 0;
    if (this.opt.shafts && s.z < 1 && Math.abs(s.x) < 1.7 && Math.abs(s.y) < 1.7 && this.shK) { sh = this.shK * Math.min(1, (1.7 - Math.max(Math.abs(s.x), Math.abs(s.y))) / .7); const u = this.shaft.uniforms; u.tC.value = this.main.texture; u.tD.value = D; u.uS.value.set(s.x * .5 + .5, s.y * .5 + .5); u.asp.value = this.w / this.h; this.pass(this.shaft, this.rS); }
    const o = this.out.uniforms; o.tC.value = this.rL.texture; o.tB.value = src.texture; o.tS.value = this.rS.texture; o.uSh.value = sh; o.uT.value = time % 10; o.asp.value = this.w / this.h; this.pass(this.out, this.rO); { const u = this.fin.uniforms; u.t.value = this.rO.texture; u.px.value.set(1 / this.w, 1 / this.h); u.uT.value = time % 10; this.pass(this.fin, null); } r.shadowMap.autoUpdate = sm;
  }
}
