// Atmosphere: photographed skies, and the haze, sunlight, reflections and street shading that match them.
import * as T from 'three';
import { SKIES } from './skies.js';

const f3 = () => new Float32Array(3);
// plain Float32Arrays are not cloned by three's UniformsUtils, so every material shares them
export const ATM = {
  atmSun: { value: f3() }, atmZen: { value: f3() }, atmR: { value: new Float32Array(15) },
  atmDen: { value: new Float32Array([2.2e-5, 1 / 1800]) }, atmNight: { value: new Float32Array([0, 0]) },
  fsM: { value: new Float32Array(16) }, fsP: { value: new Float32Array(4) }, fsT: { value: null }, // wide shadow map around the player, shared by every lit material
  svT: { value: null }, svP: { value: new Float32Array(4) }, svB: { value: f3() }, // how much sky each street sees, and the light its walls throw back
};
{ const t = new T.DepthTexture(4, 4, T.UnsignedIntType); t.minFilter = t.magFilter = T.NearestFilter; t.clone = () => t; ATM.fsT.value = t; }
const svRT = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false }); svRT.texture.clone = () => svRT.texture; svRT.texture.isRenderTargetTexture = false; ATM.svT.value = svRT.texture;
const PARS = `
uniform vec3 atmSun,atmZen,atmR[5]; uniform vec2 atmDen; uniform vec2 atmNight;
vec3 atmSky(vec3 d){ // smooth haze colour: the ring along the photographed horizon, fading into the colour aloft
  vec2 h=d.xz/max(length(d.xz),1e-4), s=atmSun.xz/max(length(atmSun.xz),1e-4);
  float c=dot(h,s), n=h.y*s.x-h.x*s.y;
  vec3 r=atmR[0]+atmR[1]*c+atmR[2]*n+atmR[3]*(2.*c*c-1.)+atmR[4]*(2.*c*n);
  return mix(max(r,atmR[0]*.25),atmZen,1.-exp(-max(d.y,0.)*2.2));
}
vec3 atmFog(vec3 col,vec3 rel,float camY){
  float d=length(rel); vec3 dir=rel/max(d,1e-3);
  float H=atmDen.y, k=dir.y*H;
  float od=atmDen.x*exp(-max(camY,0.)*H)*(abs(k)<1e-6?d:(1.-exp(-d*k))/k);
  vec3 f=1.-exp(-od*vec3(.8,.96,1.2));
  return mix(col,atmSky(vec3(dir.x,max(dir.y,0.),dir.z)),f);
}`;
const SHADOW = `
uniform mat4 fsM;uniform vec4 fsP;uniform highp sampler2D fsT;
float atmTap(vec2 i,float z){return step(z,texelFetch(fsT,ivec2(clamp(i,vec2(0.),vec2(fsP.y-1.))),0).r);}
float atmShadow(vec3 rel,vec3 n,vec2 nearUv){
  if(fsP.x<=0.)return 1.;
  vec2 e=abs(nearUv-.5)*2.;float w=smoothstep(.82,.97,max(e.x,e.y));if(w<=0.)return 1.;
  vec3 q=(fsM*vec4(rel+cameraPosition+n*fsP.x*1.6,1.)).xyz*.5+.5;vec2 a=abs(q.xy-.5)*2.;w*=1.-smoothstep(.86,.99,max(a.x,a.y));if(w<=0.||q.z>=1.)return 1.;
  vec2 u=q.xy*fsP.y-.5,i=floor(u),f=u-i;float z=q.z-fsP.z,s;
  if(fsP.w<.5)s=mix(mix(atmTap(i,z),atmTap(i+vec2(1.,0.),z),f.x),mix(atmTap(i+vec2(0.,1.),z),atmTap(i+1.,z),f.x),f.y);
  else{vec3 X=vec3(1.-f.x,1.,f.x),Y=vec3(1.-f.y,1.,f.y);s=0.;
    s+=Y.x*(X.x*atmTap(i+vec2(-1.,-1.),z)+atmTap(i+vec2(0.,-1.),z)+X.z*atmTap(i+vec2(1.,-1.),z));
    s+=atmTap(i+vec2(-1.,0.),z)*X.x+atmTap(i,z)+X.z*atmTap(i+vec2(1.,0.),z);
    s+=Y.z*(X.x*atmTap(i+vec2(-1.,1.),z)+atmTap(i+vec2(0.,1.),z)+X.z*atmTap(i+vec2(1.,1.),z));s/=4.;}
  return mix(1.,s,w);}
// share of the open sky seen from a point in the street: measured at 1, 10 and 32 m above the ground (rgb), ground height in a
uniform sampler2D svT;uniform vec4 svP;uniform vec3 svB;
float skyVis(vec3 p,vec3 n){
  if(svP.z<=0.)return 1.;vec2 q=(p.xz+n.xz*5.-svP.xy)/svP.z;float e=max(abs(q.x),abs(q.y));if(e>=1.)return 1.;
  vec4 t=texture2D(svT,q*.5+.5);float y=p.y-t.a;
  float v=y<10.?mix(t.r,t.g,clamp((y-1.)/9.,0.,1.)):y<32.?mix(t.g,t.b,(y-10.)/22.):mix(t.b,1.,clamp((y-32.)/90.,0.,1.));
  return mix(v,1.,smoothstep(.8,1.,e));}`;
export const ATM_GLSL = PARS;
const C = T.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vFogV;\n' + PARS + SHADOW + '\n#endif';
C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=atmFog(gl_FragColor.rgb,(vec4(vFogV,0.)*viewMatrix).xyz,cameraPosition.y);\n#endif';
{ // the wide shadow map continues where three's own map ends
  const a = /(directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;)/; if (!a.test(C.lights_fragment_begin)) console.warn('shadow chunk changed');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(a, `$1
		#ifdef USE_FOG
		directLight.color*=atmShadow((vec4(vFogV,0.)*viewMatrix).xyz,(vec4(geometryNormal,0.)*viewMatrix).xyz,vDirectionalShadowCoord[ i ].xy/vDirectionalShadowCoord[ i ].w);
		#endif`);
}
// Skylight is blocked by the buildings around; what they block they partly replace with reflected sunlight. Reflections below the roof line show the street, not the sky.
C.lights_fragment_maps += `
#if defined( USE_FOG ) && defined( RE_IndirectDiffuse ) && defined( STANDARD )
{ vec3 svW=(vec4(vFogV,0.)*viewMatrix).xyz+cameraPosition,svN=(vec4(geometryNormal,0.)*viewMatrix).xyz;float sv=skyVis(svW,svN);vec3 bn=svB*(1.-sv)*(.35+.65*sv);
  irradiance*=sv;iblIrradiance=iblIrradiance*sv+bn;
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && !defined( LOCAL_ENV )
  float sh=sqrt(max(0.,1.-sv)),so=smoothstep(0.,.3,sh);vec3 svV=(vec4(geometryViewDir,0.)*viewMatrix).xyz;float ry=reflect(-svV,svN).y,rw=.1+.5*material.roughness;
  radiance=mix(radiance,bn*RECIPROCAL_PI*.8,smoothstep(-rw,rw,sh*.9-ry)*so);
  #ifdef USE_CLEARCOAT
  clearcoatRadiance=mix(clearcoatRadiance,bn*RECIPROCAL_PI*.8,smoothstep(-.12,.12,sh*.9-ry)*so);
  #endif
  #endif
}
#endif`;
// fog has to be applied in linear light, before tone mapping
for (const k of ['standard', 'physical', 'basic', 'lambert', 'points', 'sprite', 'phong']) {
  const s = T.ShaderLib[k]; Object.assign(s.uniforms, ATM);
  s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>');
}

const SKYTEX = `uniform sampler2D skT;uniform vec4 skW;uniform float skG;
vec3 skyTex(vec3 v,float lod){ // equirectangular photo, upper half only, turned to the sun and stretched a little so its sun sits at the game's sun height
  float e=asin(clamp(v.y,0.,1.));e=e<skW.y?e*skW.z/skW.y:skW.z+(e-skW.y)*(1.5708-skW.z)/(1.5708-skW.y);
  vec3 x=textureLod(skT,vec2((atan(v.x,-v.z)-skW.x)*.1591549+.5,clamp(1.-e*.6366198,.0005,.9992)),lod).rgb;return x/(1.125-x)*skG;}`;
const lerp = (a, b, t) => a + (b - a) * t, clamp = T.MathUtils.clamp;
// which photo belongs to which sun height (degrees)
const PICK = { clear: [[-7, 'n1'], [1.8, 'd1'], [11, 'c1'], [23, 'c2'], [41, 'c3'], [99, 'c4']], fair: [[-7, 'n1'], [1.5, 'd1'], [5.8, 'f1'], [9.6, 'f2'], [21, 'f3'], [38, 'f4'], [99, 'f5']], overcast: [[-6, 'n2'], [10, 'o1'], [99, 'o2']], storm: [[-6, 'n2'], [99, 's1']] };
const GAIN = { o1: 1.25, o2: 1.75, s1: .8, n1: .05, n2: .07, d1: .9 };

export class Sky {
  constructor(scene, renderer, Q) {
    this.scene = scene; this.r = renderer; this.Q = Q; this.hour = 16.8; this.weather = 'fair'; this.night = 0; this.wet = 0; this.tc = new Map();
    scene.fog = new T.FogExp2(0xffffff, 1e-5);
    const px = new T.DataTexture(new Uint8Array([90, 110, 140, 255]), 1, 1); px.needsUpdate = true;
    const U = this.U = { ...ATM, skT: { value: px }, skW: { value: new T.Vector4(0, .3, .3, 0) }, skG: { value: 1 }, sunC: { value: new T.Color() }, lod: { value: 0 } };
    this.dome = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, uniforms: U,
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: PARS + SKYTEX + `varying vec3 d;uniform vec3 sunC;uniform float lod;
      void main(){vec3 v=normalize(d);vec3 c=mix(atmSky(vec3(v.x,0.,v.z)),skyTex(v,lod),smoothstep(-.004,.04,v.y));
       float a=acos(clamp(dot(v,atmSun),-1.,1.))*57.2958;
       c+=sunC*(smoothstep(.36,.28,a)*26.+exp(-a*1.9)*.9+exp(-a*.42)*.11)*smoothstep(-.012,.004,v.y);
       gl_FragColor=vec4(c,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new T.DirectionalLight(0xffffff, 4); this.sun.castShadow = Q.shadow > 0;
    this.sun.shadow.mapSize.set(Q.shadow || 512, Q.shadow || 512); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .04;
    scene.add(this.sun, this.sun.target);
    this.pm = new T.PMREMGenerator(renderer); this.envScene = new T.Scene();
    { const m = this.dome.material.clone(); m.uniforms = { ...U, lod: { value: 2.5 }, sunC: { value: new T.Color(0) } }; m.fragmentShader = m.fragmentShader.replace('gl_FragColor=vec4(c,1.);', 'gl_FragColor=vec4(mix(vec3(dot(c,vec3(.25,.5,.25))),c,.55),1.);'); this.envDome = new T.Mesh(this.dome.geometry, m); this.envScene.add(this.envDome); }
    this.envGround = new T.Mesh(new T.CircleGeometry(40, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x55524c, fog: false })); this.envGround.position.y = -1.2; this.envScene.add(this.envGround);
    if (Q.far) { this.frt = new T.WebGLRenderTarget(Q.far, Q.far, { depthTexture: ATM.fsT.value, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.fcam = new T.OrthographicCamera(-1, 1, 1, -1, 10, 9000); this.fmat = new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide, colorWrite: false }); this.fat = null; }
    this.dir = new T.Vector3(); this.makeClouds(); this.makeRain();
  }
  // resolves when the photo for the current hour and weather is on screen
  async photo(k) {
    let t = this.tc.get(k); if (!t) { const b = await (await fetch(`sky/${k}.jpg`)).blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; if (this.Q.sky < 4096) Object.assign(o, { resizeWidth: this.Q.sky, resizeHeight: this.Q.sky / 4, resizeQuality: 'high' });
      t = new T.Texture(await createImageBitmap(b, o)); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; this.tc.set(k, t); if (this.tc.size > 4) { const [o, x] = [...this.tc][0]; if (o !== this.k) { x.dispose(); this.tc.delete(o); } } }
    return t;
  }
  set(hour, weather) {
    this.hour = hour; this.weather = weather;
    const el = Math.sin((hour - 6.2) / 12.4 * Math.PI) * 62, az = (hour - 12) / 12 * Math.PI * .95, k = PICK[weather].find(p => el < p[0])[1], P = SKIES[k], night = k[0] === 'n', sun = !'osn'.includes(k[0]);
    const e = T.MathUtils.degToRad(night ? 24 : k === 's1' ? 50 : clamp(el, Math.max(1.6, P.el * .7), P.el * 1.45));
    { const x = night ? .35 : -Math.sin(az), z = night ? -.5 : Math.cos(az) * .8 + .15, l = Math.hypot(x, z); this.dir.set(x / l * Math.cos(e), Math.sin(e), z / l * Math.cos(e)); }
    this.night = clamp((1.6 - el) / 8, 0, 1); this.wet = weather === 'storm' ? 1 : 0; this.sunny = sun;
    const dusk = k === 'd1' ? lerp(.16, 1, smooth(el, -7, 1)) : k === 'f1' ? .85 : 1, G = (GAIN[k] || 1) * dusk, W = { clear: 2.1e-5, fair: 2.7e-5, overcast: 6e-5, storm: 1.5e-4 }[weather] * (sun && el < 12 ? 1.5 : 1);
    ATM.atmSun.value.set(this.dir.toArray()); ATM.atmDen.value[0] = W; ATM.atmNight.value.set([this.night, this.wet]);
    ATM.atmZen.value.set(P.zen.map(v => v * G)); ATM.atmR.value.set(P.ring.map(v => v * G));
    const S = P.sun.map(v => v * (night ? 1 : dusk)), m = Math.max(...S), a = Math.sin(e), eh = S.map((v, i) => v * a * .8 + P.sky[i] * G); // light falling on open ground
    this.sun.color.setRGB(S[0] / m, S[1] / m, S[2] / m); this.sun.intensity = m;
    const U = this.U; U.skG.value = G; U.skW.value.set(Math.atan2(this.dir.x, -this.dir.z), e, T.MathUtils.degToRad(P.el), 0); U.sunC.value.setRGB(...(sun ? S.map(v => v * (k === 'f1' ? .25 : k === 'd1' ? 0 : 1)) : night ? S.map(v => v * .35) : [0, 0, 0]));
    this.envGround.material.color.setRGB(eh[0] * .068, eh[1] * .064, eh[2] * .058);
    ATM.svB.value.set([eh[0] * .3 + .05 * this.night, eh[1] * .275 + .032 * this.night, eh[2] * .24 + .016 * this.night]);
    this.scene.environmentIntensity = 1.2; const c = this.cloudMat.uniforms; c.sc.value.setRGB(...S.map(v => v * .3)); c.ac.value.setRGB(...P.zen.map((v, i) => (v * .7 + P.ring[i] * .5) * G));
    this.cloudN2 = Math.floor(this.cloudN * { clear: .12, fair: .55, overcast: 1, storm: 1 }[weather]); c.dark.value = weather === 'storm' ? .6 : 1; this.rain.visible = !!this.wet; this.k = k;
    const tk = this.tk = {}; return this.ready = this.photo(k).then(t => { if (this.tk !== tk) return; U.skT.value = t; this.bakeEnv(); }).catch(e => console.warn('sky', e)).then(() => { });
  }
  // Shadows of whole city blocks out to the horizon. Redrawn only when the player has moved a good distance or the sun has.
  farShadow(world, focus, alt) {
    if (!this.frt || !world?.bm) return; const S = alt > 1100 ? 4200 : alt > 260 ? 2300 : 1050, d = ATM.atmSun.value, k = S + '|' + [...d].map(v => v.toFixed(3)) + (world.trees?.ver || 0), F = this.fat; if (F && F.w === world && F.k === k && Math.hypot(F.x - focus.x, F.z - focus.z) < S * .16) return;
    this.fat = { w: world, k, x: focus.x, z: focus.z }; const c = this.fcam, r = this.r; c.left = c.bottom = -S; c.right = c.top = S; _v.set(...d); c.position.set(focus.x, world.height(focus.x, focus.z), focus.z).addScaledVector(_v, 4500); c.up.set(0, 1, 0); c.lookAt(focus.x, world.height(focus.x, focus.z), focus.z); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const sc = this.fsc ??= new T.Scene(); sc.overrideMaterial = this.fmat; const L = world.casters(), P = L.map(o => o.parent), au = r.shadowMap.autoUpdate, tm = r.toneMapping; r.shadowMap.autoUpdate = false; r.toneMapping = T.NoToneMapping; L.forEach(o => { o.userData.v = o.visible; o.visible = true; }); sc.children = L; sc.matrixWorldAutoUpdate = false; r.setRenderTarget(this.frt); r.clear(); r.render(sc, c); if (world.trees?.L.length) { const ac = r.autoClear; r.autoClear = false; sc.overrideMaterial = null; sc.children = world.trees.L.map(e => e.sh); r.render(sc, c); r.autoClear = ac; } r.setRenderTarget(null); sc.children = []; L.forEach((o, i) => { o.parent = P[i]; o.visible = o.userData.v; }); r.shadowMap.autoUpdate = au; r.toneMapping = tm;
    ATM.fsM.value.set(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements); ATM.fsP.value.set([2 * S / this.Q.far, this.Q.far, 1.2 * (2 * S / this.Q.far) / 8990, this.Q.ao ? 1 : 0]);
  }
  bakeEnv() { const o = this.env; this.env = this.pm.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.env.texture; o?.dispose(); }
  // How much open sky each street sees: building heights are drawn from above, then swept in 16 directions, one strip per frame so nothing stalls.
  streetSky(world, f, alt, all) {
    const n = this.Q.vis, r = this.r; if (!n || !world?.bm) { ATM.svP.value[2] = 0; return; } const S = this.sv ??= this.svSetup(n), c = alt > 500 ? 9 : 4, half = n * c / 2, K = 16;
    if (S.step < 0) { if (S.w === world && S.c === c && Math.hypot(S.x - f.x, S.z - f.z) < half * .2) return; const same = S.w === world; Object.assign(S, { w: world, c, x: Math.round(f.x / 72) * 72, z: Math.round(f.z / 72) * 72, step: 0 }); if (!same) { all = true; ATM.svP.value[2] = 0; }
      S.base = Math.round(world.height(S.x, S.z)); const C = S.cam; C.left = C.bottom = -half; C.right = C.top = half; C.position.set(S.x, S.base + 4000, S.z); C.lookAt(S.x, S.base, S.z); C.updateProjectionMatrix(); C.updateMatrixWorld(); C.projectionMatrix.elements[5] *= -1;
      const W = world.tu; if (!S.gr) S.gr = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { hI: W.hI, hO: W.hO, ext: W.ext, q: { value: new T.Vector4() } }, vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: world.constructor.HV + 'varying vec2 u;uniform vec4 q;void main(){float h=hgt(q.xy+u*q.z)-q.w;gl_FragColor=vec4(h,h,0.,1.);}' });
      const gu = S.gr.uniforms; gu.hI.value = W.hI.value; gu.hO.value = W.hO.value; gu.ext.value = W.ext.value; gu.q.value.set(S.x, S.z, half, S.base); S.bl.uniforms.b.value = S.base;
      this.off(() => { r.setRenderTarget(S.h); S.q.material = S.gr; r.render(S.q, S.qc); r.autoClear = false; const sc = S.sc, L = world.casters(), P = L.map(o => o.parent); L.forEach(o => { o.userData.v = o.visible; o.visible = true; }); sc.children = L; r.render(sc, C); sc.children = []; L.forEach((o, i) => { o.parent = P[i]; o.visible = o.userData.v; }); }); }
    this.off(() => { S.m.uniforms.tx.value = S.c; S.m.uniforms.b.value = S.base; S.q.material = S.m; S.b.scissorTest = true; do { S.b.scissor.set(0, Math.floor(S.step * n / K), n, Math.ceil(n / K) + 1); r.setRenderTarget(S.b); r.render(S.q, S.qc); S.step++; } while (all && S.step < K);
      if (S.step >= K) { S.step = -1; S.cp.uniforms.t.value = S.b.texture; S.q.material = S.cp; r.setRenderTarget(svRT); r.render(S.q, S.qc); ATM.svP.value.set([S.x, S.z, half, 1]); } });
  }
  off(f) { const r = this.r, a = r.shadowMap.autoUpdate, t = r.toneMapping, c = r.autoClear; r.shadowMap.autoUpdate = false; r.toneMapping = T.NoToneMapping; f(); r.setRenderTarget(null); r.shadowMap.autoUpdate = a; r.toneMapping = t; r.autoClear = c; }
  svSetup(n) {
    const o = { type: T.HalfFloatType, depthBuffer: false }, vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', h = new T.WebGLRenderTarget(n, n, { ...o, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); svRT.setSize(n, n);
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { h: { value: h.texture }, tx: { value: 4 }, b: { value: 0 } }, vertexShader: vs, fragmentShader: `uniform sampler2D h;uniform float tx,b;void main(){float n=${n}.;vec2 u=gl_FragCoord.xy/n,c=textureLod(h,u,0.).rg;
      if(c.x>c.y+2.5){vec2 o=vec2(0.);bool ok=false;for(int r=1;r<4;r++)for(int i=0;i<8;i++){float a=float(i)*.7854;vec2 d=vec2(cos(a),sin(a))*float(r)/n,s=textureLod(h,u+d,0.).rg;if(!ok&&s.x<s.y+2.5){ok=true;o=d;c=s;}}u+=o;}
      vec3 v=vec3(0.),l=c.y+vec3(1.,10.,32.);for(int i=0;i<16;i++){float a=(float(i)+.5)*.392699;vec2 d=vec2(cos(a),sin(a));vec3 t=vec3(0.);float D=5.5;for(int k=0;k<10;k++){t=max(t,(textureLod(h,u+d*D/(tx*n),max(0.,log2(D*.28/tx))).r-l)/D);D*=1.45;}v+=1./(1.+t*t);}
      gl_FragColor=vec4(v/16.,c.y+b);}` });
    const bl = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { b: { value: 0 } }, vertexShader: 'varying float y;uniform float b;void main(){vec4 p=modelMatrix*vec4(position,1.);y=p.y-b;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: 'varying float y;void main(){gl_FragColor=vec4(y,-9e3,0.,1.);}' });
    const sc = new T.Scene(); sc.overrideMaterial = bl; sc.matrixWorldAutoUpdate = false; const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; const cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 9000); cam.up.set(0, 0, -1);
    return { h, b: new T.WebGLRenderTarget(n, n, o), m, bl, sc, q, cam, qc: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), step: -1, cp: new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){gl_FragColor=texture2D(t,u);}' }) };
  }
  makeClouds() {
    const P = 15, N = this.cloudN = this.Q.clouds * P, g = new T.InstancedBufferGeometry(); g.index = new T.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    const o = new Float32Array(N * 4), e = new Float32Array(N * 3); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let c = 0; c < N / P; c++) { const a = R() * 7, r = Math.sqrt(R()) * 17000, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 1500 + R() * 700, S = 260 + R() * 520;
      for (let i = 0; i < P; i++) { const k = c * P + i, u = R() * 6.28, q = Math.sqrt(R()); const hx = Math.cos(u) * q, hz = Math.sin(u) * q, hy = R() * (1 - q * .7);
        o.set([x + hx * S * 1.5, y + hy * S * .7, z + hz * S, S * (.42 + .4 * (1 - q)) * (.7 + R() * .5)], k * 4); e.set([hy, R(), R() * 6.28], k * 3); } }
    g.setAttribute('o', new T.InstancedBufferAttribute(o, 4)); g.setAttribute('e', new T.InstancedBufferAttribute(e, 3)); g.instanceCount = N;
    this.cloudMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...ATM, map: { value: puffTex() }, sc: { value: new T.Color() }, ac: { value: new T.Color() }, ctr: { value: new T.Vector3() }, tm: { value: 0 }, dark: { value: 1 }, by: { value: 0 } },
      vertexShader: `attribute vec4 o;attribute vec3 e;uniform vec3 ctr;uniform float tm,by;varying vec2 u;varying vec3 w;varying vec2 k;varying float fa;
      void main(){vec3 c=o.xyz;c.x+=tm*6.;c.y+=by;c.xz=mod(c.xz-ctr.xz+17000.,34000.)-17000.+ctr.xz;
       vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),p=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
       float a=e.z,cs=cos(a),sn=sin(a);vec2 q=position.xy;u=vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs)*.5+.5;w=c+(r*q.x*1.25+p*q.y)*o.w;k=vec2(e.x+q.y*.22,e.y);
       float d=length(c-cameraPosition);fa=smoothstep(o.w*.25,o.w*1.6,d)*smoothstep(17000.,13500.,length(c.xz-ctr.xz));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: PARS + `uniform sampler2D map;uniform vec3 sc,ac;uniform float dark;varying vec2 u;varying vec3 w;varying vec2 k;varying float fa;
      void main(){vec4 t=texture2D(map,u);float a=t.a*fa*.62;if(a<.004)discard;vec3 rel=w-cameraPosition;float m=max(dot(normalize(rel),atmSun),0.);
       vec3 c=ac*(.75+.5*k.x)+sc*(.32+.85*clamp(k.x+t.r*.3,0.,1.))+sc*pow(m,6.)*(1.-t.a)*1.6;c*=dark;
       gl_FragColor=vec4(atmFog(c,rel,cameraPosition.y),a);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }` });
    this.cm = new T.Mesh(g, this.cloudMat); this.cm.frustumCulled = false; this.cm.renderOrder = 5; this.scene.add(this.cm);
    this.clouds = { get count() { return g.instanceCount; }, set count(v) { g.instanceCount = v; } };
  }
  makeRain() {
    const n = 5000, g = new T.BufferGeometry(), p = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); }
    const e = new Float32Array(n * 2).map((_, i) => i & 1); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('e', new T.BufferAttribute(e, 1));
    this.rain = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tm: { value: 0 }, v: { value: new T.Vector3() } },
      vertexShader: 'attribute float e;uniform float tm;uniform vec3 v;varying float a;void main(){vec3 S=vec3(36.,24.,36.);vec3 p=position*S;p+=vec3(2.,-22.,1.)*tm;vec3 w=mod(p-cameraPosition+S*.5,S)-S*.5+cameraPosition;w+=e*(vec3(.06,-.7,.03)-v*.028);a=.28*(1.-e*.6);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.8,.86,.95,a);}' })); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }
  update(dt, cam, focus, vel, span) {
    this.dome.position.copy(cam.position); this.cloudMat.uniforms.ctr.value.copy(cam.position); this.t = (this.t || 0) + dt;
    this.cm.visible = !!this.air; this.clouds.count = this.cloudN2 || 0; this.cloudMat.uniforms.tm.value = this.rain.material.uniforms.tm.value = this.t; this.rain.material.uniforms.v.value.copy(vel);
    const s = this.sun, c = s.shadow.camera; if (c.right !== span) { c.left = c.bottom = -span; c.right = c.top = span; c.near = 10; c.far = 1600; c.updateProjectionMatrix(); }
    const tx = span * 2 / s.shadow.mapSize.x; // snap to texels so shadows do not crawl
    _m.lookAt(this.dir.set(...ATM.atmSun.value), _o, _up); _mi.copy(_m).invert(); _v.copy(focus).applyMatrix4(_mi); _v.x = Math.round(_v.x / tx) * tx; _v.y = Math.round(_v.y / tx) * tx; _v.applyMatrix4(_m);
    s.target.position.copy(_v); s.position.copy(_v).addScaledVector(this.dir, 800);
  }
}
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _m = new T.Matrix4(), _mi = new T.Matrix4(), _o = new T.Vector3(), _up = new T.Vector3(0, 1, 0), _v = new T.Vector3();

export function fbm(n, oct, seed, base = 4) { // tileable value-noise fbm, 0..1
  const o = new Float32Array(n * n); let a = .5, tot = 0;
  for (let k = 0, f = base; k < oct && f <= n; k++, f *= 2, a *= .5) { let s = seed * 131 + k * 17 + 1; const g = new Float32Array(f * f).map(() => (s = (s * 16807) % 2147483647) / 2147483647); tot += a;
    for (let y = 0; y < n; y++) { const v = y * f / n, y0 = v | 0, ty = v - y0, sy = ty * ty * (3 - 2 * ty), a0 = y0 * f, a1 = (y0 + 1) % f * f; for (let x = 0; x < n; x++) { const u = x * f / n, x0 = u | 0, tx = u - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % f;
      o[y * n + x] += a * ((g[a0 + x0] * (1 - sx) + g[a0 + x1] * sx) * (1 - sy) + (g[a1 + x0] * (1 - sx) + g[a1 + x1] * sx) * sy); } } }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
export function puffTex() { const n = 256, f = fbm(n, 6, 9), d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, r = Math.hypot(x / n - .5, y / n - .5) * 2, v = f[i]; let a = Math.max(0, 1 - r - (1 - v) * .55 + .12); a = Math.min(1, a * 2.1); a = a * a * (3 - 2 * a) * Math.max(0, Math.min(1, (1 - r) * 6)); d.set([v * 255, v * 255, v * 255, a * 255], i * 4); } const t = new T.DataTexture(d, n, n); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
