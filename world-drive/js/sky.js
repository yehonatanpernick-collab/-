// Atmosphere: one analytic sky shared by the dome, the fog of every material, the sun/hemisphere lights and the reflections.
import * as T from 'three';

const f3 = () => new Float32Array(3);
// plain Float32Arrays are not cloned by three's UniformsUtils, so every material shares them
export const ATM = {
  atmSun: { value: f3() }, atmZen: { value: f3() }, atmHor: { value: f3() }, atmGlow: { value: f3() },
  atmDen: { value: new Float32Array([2.2e-5, 1 / 2600]) }, atmNight: { value: new Float32Array([0, 0]) },
  fsM: { value: new Float32Array(16) }, fsP: { value: new Float32Array(4) }, fsT: { value: null }, // wide shadow map around the player, shared by every lit material
};
{ const t = new T.DepthTexture(4, 4, T.UnsignedIntType); t.minFilter = t.magFilter = T.NearestFilter; t.clone = () => t; ATM.fsT.value = t; }
const PARS = `
uniform vec3 atmSun,atmZen,atmHor,atmGlow; uniform vec2 atmDen; uniform vec2 atmNight;
vec3 atmSky(vec3 d){
  float h=max(d.y,0.), m=max(dot(d,atmSun),0.);
  vec3 c=mix(atmHor,atmZen,1.-exp(-h*3.6));
  float low=exp(-h*3.2);
  c+=atmGlow*(pow(m,5.)*.16*(.35+.65*low)+pow(m,48.)*.35+pow(m,420.)*.8);
  return c;
}
vec3 atmFog(vec3 col,vec3 rel,float camY){
  float d=length(rel); vec3 dir=rel/max(d,1e-3);
  float H=atmDen.y, k=dir.y*H;
  float od=atmDen.x*exp(-max(camY,0.)*H)*(abs(k)<1e-6?d:(1.-exp(-d*k))/k);
  vec3 f=1.-exp(-od*vec3(.72,.95,1.3));
  return mix(col,atmSky(normalize(vec3(dir.x,max(dir.y,.012),dir.z)))*.96,f);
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
  else{vec3 X=vec3(1.-f.x,1.,f.x),Y=vec3(1.-f.y,1.,f.y);i-=vec2(0.);s=0.;
    s+=Y.x*(X.x*atmTap(i+vec2(-1.,-1.),z)+atmTap(i+vec2(0.,-1.),z)+X.z*atmTap(i+vec2(1.,-1.),z));
    s+=atmTap(i+vec2(-1.,0.),z)*X.x+atmTap(i,z)+X.z*atmTap(i+vec2(1.,0.),z);
    s+=Y.z*(X.x*atmTap(i+vec2(-1.,1.),z)+atmTap(i+vec2(0.,1.),z)+X.z*atmTap(i+vec2(1.,1.),z));s/=4.;}
  return mix(1.,s,w);}`;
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
// fog has to be applied in linear light, before tone mapping
for (const k of ['standard', 'physical', 'basic', 'lambert', 'points', 'sprite', 'phong']) {
  const s = T.ShaderLib[k]; Object.assign(s.uniforms, ATM);
  s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>');
}

const KEY = [ // sun elevation°, zenith, horizon, glow, sun colour, sun power, ambient
  [-18, [.004, .007, .018], [.014, .02, .038], [0, 0, 0], [.45, .55, .9], .12, .25],
  [-6, [.02, .04, .11], [.16, .12, .14], [.5, .2, .08], [.6, .45, .5], .1, .35],
  [0, [.07, .14, .32], [.66, .36, .2], [1.9, .8, .25], [1, .45, .18], .9, .5],
  [7, [.12, .25, .55], [.78, .6, .42], [1.6, .95, .5], [1, .7, .42], 2.9, .7],
  [20, [.12, .29, .68], [.6, .7, .82], [.9, .75, .55], [1, .9, .76], 4.1, .85],
  [60, [.09, .26, .68], [.52, .68, .88], [.6, .58, .5], [1, .97, .91], 4.7, 1],
];
const lerp = (a, b, t) => a + (b - a) * t, l3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export class Sky {
  constructor(scene, renderer, Q) {
    this.scene = scene; this.r = renderer; this.Q = Q; this.hour = 16.8; this.weather = 'fair'; this.night = 0; this.wet = 0;
    scene.fog = new T.FogExp2(0xffffff, 1e-5);
    this.dome = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { ...ATM, cover: { value: .3 }, tm: { value: 0 }, nz: { value: noiseTex() } },
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: PARS + `varying vec3 d;uniform float cover,tm;uniform sampler2D nz;
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      void main(){vec3 v=normalize(d);vec3 c=atmSky(vec3(v.x,max(v.y,.012),v.z)*1.);
       float m=dot(v,atmSun);
       c+=atmGlow*smoothstep(.99993,.99997,m)*40.*step(0.,atmSun.y+.03);
       if(atmNight.x>.02&&v.y>0.){vec3 q=v*210.;vec3 i=floor(q);float s=h3(i);float r=length(fract(q)-.5);
         c+=step(.9965,s)*smoothstep(.34,.0,r)*atmNight.x*(.5+2.5*fract(s*977.))*smoothstep(0.,.2,v.y)*(1.-cover);}
       if(v.y>.02){vec2 u=v.xz/(v.y+.18);float a=texture2D(nz,u*.11+tm*.0004).r,b=texture2D(nz,u*vec2(.31,.5)+tm*.0007).r;
         float ci=smoothstep(.62-cover*.45,1.02-cover*.25,a*.72+b*.42)*smoothstep(.02,.25,v.y);
         vec3 cc=atmHor*.75+atmZen*.35+atmGlow*(.12+.35*pow(max(m,0.),6.));c=mix(c,cc,ci*(.55+.4*cover));}
       gl_FragColor=vec4(c,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new T.DirectionalLight(0xffffff, 4); this.sun.castShadow = Q.shadow > 0;
    this.sun.shadow.mapSize.set(Q.shadow || 512, Q.shadow || 512); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .04;
    scene.add(this.sun, this.sun.target);
    this.hemi = new T.HemisphereLight(0xffffff, 0x554a3c, .6); scene.add(this.hemi);
    this.pm = new T.PMREMGenerator(renderer); this.envScene = new T.Scene();
    this.envDome = new T.Mesh(this.dome.geometry, this.dome.material.clone()); Object.assign(this.envDome.material.uniforms, this.dome.material.uniforms); this.envDome.material.fragmentShader = this.envDome.material.fragmentShader.replace('gl_FragColor=vec4(c,1.);', 'gl_FragColor=vec4(mix(vec3(dot(c,vec3(.25,.5,.25))),c,.42),1.);'); this.envScene.add(this.envDome);
    this.envGround = new T.Mesh(new T.CircleGeometry(40, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x55524c, fog: false })); this.envGround.position.y = -1.2; this.envScene.add(this.envGround);
    if (Q.far) { this.frt = new T.WebGLRenderTarget(Q.far, Q.far, { depthTexture: ATM.fsT.value, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.fcam = new T.OrthographicCamera(-1, 1, 1, -1, 10, 9000); this.fmat = new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide, colorWrite: false }); this.fat = null; }
    this.dir = new T.Vector3(); this.makeClouds(); this.makeRain();
  }
  set(hour, weather, groundTint) {
    this.hour = hour; this.weather = weather; if (groundTint) this.tint = groundTint;
    const el = Math.sin((hour - 6.2) / 12.4 * Math.PI) * 62, az = (hour - 12) / 12 * Math.PI * .95;
    const e = T.MathUtils.degToRad(el); let d = this.dir.set(-Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e) * .8 + .15).normalize();
    let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] < el) i++;
    const A = KEY[i], B = KEY[i + 1], t = T.MathUtils.clamp((el - A[0]) / (B[0] - A[0]), 0, 1);
    let zen = l3(A[1], B[1], t), hor = l3(A[2], B[2], t), glow = l3(A[3], B[3], t), sc = l3(A[4], B[4], t), sp = lerp(A[5], B[5], t), am = lerp(A[6], B[6], t);
    const W = { clear: [0.02, 1, 1.5e-5, 0], fair: [.28, 1, 1.5e-5, 0], overcast: [.9, .28, 6e-5, 0], storm: [1, .12, 1.5e-4, 1] }[weather];
    const g = W[0] > .8 ? (W[3] ? .9 : .7) : 0;
    if (g) { const L = (hor[0] + hor[1] + hor[2]) / 3 * (W[3] ? .5 : .8); zen = l3(zen, [L * .72, L * .8, L * .92], g); hor = l3(hor, [L * .95, L, L * 1.06], g); glow = glow.map(v => v * (1 - g)); }
    this.night = T.MathUtils.clamp((2 - el) / 9, 0, 1); this.wet = W[3]; this.cover = W[0];
    const moon = el < -4; if (moon) d.set(.35, .75, -.5).normalize();
    ATM.atmSun.value.set(d.toArray()); ATM.atmZen.value.set(zen); ATM.atmHor.value.set(hor); ATM.atmGlow.value.set(glow);
    ATM.atmDen.value[0] = W[2]; ATM.atmNight.value.set([this.night, this.wet]);
    this.dome.material.uniforms.cover.value = W[0];
    this.sun.color.setRGB(...sc); this.sun.intensity = sp * W[1];
    { const c = l3(zen, hor, .6).map(v => v / Math.max(...hor, ...zen)), L = (c[0] + c[1] + c[2]) / 3; this.hemi.color.setRGB(...c.map(v => v * .6 + L * .4)); } this.hemi.groundColor.setRGB(.5, .44, .36);
    this.hemi.intensity = am * (.6 + .3 * W[1]);
    const gl = (sp * .25 * W[1] + .35 * am); this.envGround.material.color.setRGB(.42 * gl, .39 * gl, .34 * gl);
    this.scene.environmentIntensity = .95; this.bakeEnv();
    this.cloudMat.uniforms.sc.value.setRGB(...sc.map((v, j) => v * sp * W[1] * .34)); this.cloudMat.uniforms.ac.value.setRGB(...zen.map((v, j) => (v * .6 + hor[j] * .55)));
    const n = { clear: 0, fair: .55, overcast: 1, storm: 1 }[weather]; this.clouds.count = Math.floor(this.cloudN * n); this.cloudMat.uniforms.dark.value = W[3] ? .55 : g ? .8 : 1;
    this.rain.visible = !!W[3];
  }
  // Shadows of whole city blocks out to the horizon. Redrawn only when the player has moved a good distance or the sun has.
  farShadow(world, focus, alt) {
    if (!this.frt || !world?.bm) return; const S = alt > 1100 ? 4200 : alt > 260 ? 2300 : 1050, d = ATM.atmSun.value, k = S + '|' + [...d].map(v => v.toFixed(3)), F = this.fat; if (F && F.w === world && F.k === k && Math.hypot(F.x - focus.x, F.z - focus.z) < S * .16) return;
    this.fat = { w: world, k, x: focus.x, z: focus.z }; const c = this.fcam, r = this.r; c.left = c.bottom = -S; c.right = c.top = S; _v.set(...d); c.position.set(focus.x, world.height(focus.x, focus.z), focus.z).addScaledVector(_v, 4500); c.up.set(0, 1, 0); c.lookAt(focus.x, world.height(focus.x, focus.z), focus.z); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const sc = this.fsc ??= new T.Scene(); sc.overrideMaterial = this.fmat; const L = world.casters(), P = L.map(o => o.parent), au = r.shadowMap.autoUpdate, tm = r.toneMapping; r.shadowMap.autoUpdate = false; r.toneMapping = T.NoToneMapping; L.forEach(o => { o.userData.v = o.visible; o.visible = true; }); sc.children = L; sc.matrixWorldAutoUpdate = false; r.setRenderTarget(this.frt); r.clear(); r.render(sc, c); r.setRenderTarget(null); sc.children = []; L.forEach((o, i) => { o.parent = P[i]; o.visible = o.userData.v; }); r.shadowMap.autoUpdate = au; r.toneMapping = tm;
    ATM.fsM.value.set(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements); ATM.fsP.value.set([2 * S / this.Q.far, this.Q.far, 1.2 * (2 * S / this.Q.far) / 8990, this.Q.ao ? 1 : 0]);
  }
  bakeEnv() { const o = this.env; this.env = this.pm.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.env.texture; o?.dispose(); }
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
    this.cloudMat.uniforms.tm.value = this.dome.material.uniforms.tm.value = this.rain.material.uniforms.tm.value = this.t; this.rain.material.uniforms.v.value.copy(vel);
    const s = this.sun, c = s.shadow.camera; if (c.right !== span) { c.left = c.bottom = -span; c.right = c.top = span; c.near = 10; c.far = 1600; c.updateProjectionMatrix(); }
    const tx = span * 2 / s.shadow.mapSize.x; // snap to texels so shadows do not crawl
    _m.lookAt(this.dir.set(...ATM.atmSun.value), _o, _up); _mi.copy(_m).invert(); _v.copy(focus).applyMatrix4(_mi); _v.x = Math.round(_v.x / tx) * tx; _v.y = Math.round(_v.y / tx) * tx; _v.applyMatrix4(_m);
    s.target.position.copy(_v); s.position.copy(_v).addScaledVector(this.dir, 800);
  }
}
const _m = new T.Matrix4(), _mi = new T.Matrix4(), _o = new T.Vector3(), _up = new T.Vector3(0, 1, 0), _v = new T.Vector3();

export function fbm(n, oct, seed, base = 4) { // tileable value-noise fbm, 0..1
  const o = new Float32Array(n * n); let a = .5, tot = 0;
  for (let k = 0, f = base; k < oct && f <= n; k++, f *= 2, a *= .5) { let s = seed * 131 + k * 17 + 1; const g = new Float32Array(f * f).map(() => (s = (s * 16807) % 2147483647) / 2147483647); tot += a;
    for (let y = 0; y < n; y++) { const v = y * f / n, y0 = v | 0, ty = v - y0, sy = ty * ty * (3 - 2 * ty), a0 = y0 * f, a1 = (y0 + 1) % f * f; for (let x = 0; x < n; x++) { const u = x * f / n, x0 = u | 0, tx = u - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % f;
      o[y * n + x] += a * ((g[a0 + x0] * (1 - sx) + g[a0 + x1] * sx) * (1 - sy) + (g[a1 + x0] * (1 - sx) + g[a1 + x1] * sx) * sy); } } }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
function noiseTex() { const n = 512, f = fbm(n, 7, 3), d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.min(255, Math.max(0, (f[i] - .2) * 420)); d[i * 4 + 3] = 255; } const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
export function puffTex() { const n = 256, f = fbm(n, 6, 9), d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, r = Math.hypot(x / n - .5, y / n - .5) * 2, v = f[i]; let a = Math.max(0, 1 - r - (1 - v) * .55 + .12); a = Math.min(1, a * 2.1); a = a * a * (3 - 2 * a) * Math.max(0, Math.min(1, (1 - r) * 6)); d.set([v * 255, v * 255, v * 255, a * 255], i * 4); } const t = new T.DataTexture(d, n, n); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
