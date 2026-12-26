// Sun, moon, clouds, weather, image-based ambient light, rain and the sea.
import * as T from 'three';
import { G, U, clamp, lerp, sstep, damp, noise, tex, TAU } from './core.js';
import * as L from './layout.js';
import { GLSL_HASH, FAR } from './materials.js';

// ---------- fog shared by every lit material: height falloff + glow toward the sun
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;varying float vFogDepth;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;uniform float fogFar;
#endif
#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
vec3 fgc=fogColor;float fgd=vFogDepth*fogDensity;
#if defined(STANDARD)
vec3 fgv=(vec4(-vViewPosition,0.)*viewMatrix).xyz;float fgl=length(fgv);float fgh=fgv.y/max(fgl,.001);float fk=.0075;float fe=fgh*fgl*fk;
fgd=fgl*fogDensity*exp(-max(cameraPosition.y,0.)*fk)*(abs(fe)>.001?(1.-exp(-fe))/fe:1.);
#if NUM_DIR_LIGHTS>0
float fgs=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.);fgc+=directionalLights[0].color*(.05*pow(fgs,4.)+.085*pow(fgs,24.))*.9;
#endif
#endif
gl_FragColor.rgb=mix(gl_FragColor.rgb,fgc,1.-exp(-fgd*fgd*.35-fgd*.55));
#endif`;

export const sky = { sunDir: new T.Vector3(0, 1, 0), lightDir: new T.Vector3(0, 1, 0), exposure: 1, flash: 0 };
G.time = 16.2; G.dayLen = 1440; G.weather = 'clear'; const W = sky.w = { cloud: .32, rain: 0, fog: 0, wet: 0 };
const PRE = { clear: { cloud: .3, rain: 0, fog: 0 }, cloudy: { cloud: .74, rain: 0, fog: .16 }, rain: { cloud: 1, rain: 1, fog: .4 }, fog: { cloud: .6, rain: 0, fog: 1 } };
const KEY = [ // sin(elevation), zenith, horizon, sun colour, sun intensity
  [-.30, [.0052, .0092, .0195], [.024, .029, .042], [.42, .55, .9], .42], [-.12, [.011, .024, .062], [.055, .055, .083], [.42, .55, .9], .2], [-.02, [.035, .07, .17], [.42, .21, .14], [1, .38, .14], .25], [.06, [.065, .13, .30], [.92, .45, .20], [1, .43, .15], 4.4],
  [.2, [.08, .18, .42], [.80, .58, .39], [1, .58, .27], 10.2], [.45, [.066, .172, .45], [.56, .60, .64], [1, .74, .46], 13.6], [.75, [.066, .168, .42], [.51, .62, .75], [1, .87, .68], 14.6], [1, [.066, .165, .40], [.49, .62, .79], [1, .90, .74], 15]];
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
function key(e) { let i = 0; while (i < KEY.length - 2 && e > KEY[i + 1][0]) i++; const a = KEY[i], b = KEY[i + 1], t = clamp((e - a[0]) / (b[0] - a[0]), 0, 1); return [mix3(a[1], b[1], t), mix3(a[2], b[2], t), mix3(a[3], b[3], t), lerp(a[4], b[4], t)]; }
let mat, dome, sun, pm, envRT, envScene, envT = 0, envH = -1, envKey = '', rain, water, ren, scn, flashT = 14;
function noiseTex() { const n = 256, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const f = [4, 8, 16, 32][c], per = f, x = i / n * per, y = j / n * per; // tileable by blending
      const u = i / n, v = j / n, o = c * 37.3; const s = lerp(lerp(noise(x + o, y + o), noise(x - per + o, y + o), u), lerp(noise(x + o, y - per + o), noise(x - per + o, y - per + o), u), v); d[(j * n + i) * 4 + c] = clamp(.5 + s * .62, 0, 1) * 255; } const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

// half a sphere of real sky: no mipmaps, so the seam behind the viewer never shows; brightness-only sheets take a quarter of the memory
const sheet = (n, one) => { const t = tex(n, { aniso: 1 }); t.generateMipmaps = false; t.minFilter = T.LinearFilter; if (one) t.format = T.RedFormat; return t; };
export function initSky(renderer, scene) {
  ren = renderer; scn = scene; scene.fog = new T.FogExp2(0xa0b0c0, .0005); const nt = noiseTex();
  const u = { uTime: U.uTime, uTop: { value: new T.Vector3() }, uHor: { value: new T.Vector3() }, uSunC: { value: new T.Vector3() }, uSun: { value: sky.sunDir }, uMoon: { value: new T.Vector3() }, uCloud: { value: .3 }, uNight: U.uNight, uDisc: { value: 1 }, uFlash: { value: 0 }, tN: { value: nt }, tMoon: { value: tex('moon', { srgb: true, rep: false }) }, tDay: { value: sheet('sky_day', 1) }, tRain: { value: sheet('sky_rain', 1) }, tDusk: { value: sheet('sky_dusk') }, uAz: { value: 0 }, uDusk: { value: 0 }, uDuskK: { value: 1 } };
  mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: true, uniforms: u, vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 vD;uniform float uTime,uCloud,uNight,uDisc,uFlash,uAz,uDusk,uDuskK;uniform vec3 uTop,uHor,uSunC,uSun,uMoon;uniform sampler2D tN,tMoon,tDay,tRain,tDusk;${GLSL_HASH}
    void main(){vec3 d=normalize(vD);float y=max(d.y,0.);float t=1.-exp(-y*5.2);vec3 c=mix(uHor,uTop,pow(t,.72));float sd=max(dot(d,uSun),0.);float up=smoothstep(-.18,.05,uSun.y);
      c+=uSunC*(.035*pow(sd,4.)+.05*pow(sd,24.)+.16*pow(sd,220.))*.8*up;
      if(uNight>.02&&d.y>0.){vec3 q=d*210.;vec3 id=floor(q);float h=h21(id.xy+id.z*17.31);float s=smoothstep(.985,1.,h)*smoothstep(.34,.0,length(fract(q)-.5));float tw=.7+.3*sin(uTime*2.+h*900.);float clr=1.-smoothstep(.35,.8,uCloud);c+=vec3(.8,.9,1.)*s*tw*1.0*uNight*clr*smoothstep(.02,.3,d.y);float mw=pow(max(0.,1.-abs(dot(d,normalize(vec3(.6,.35,-.7))))*2.6),2.);c+=vec3(.010,.012,.02)*mw*uNight*(.4+texture2D(tN,d.xz*1.3).y);}
      float md=dot(d,uMoon);if(md>.9996-.0004&&uNight>.01){vec3 r=normalize(cross(vec3(0,1,0),uMoon)),b=cross(uMoon,r);vec2 m=vec2(dot(d,r),dot(d,b))/.028;if(dot(m,m)<1.){vec3 mt=texture2D(tMoon,m*.5+.5).rgb;c=mix(c,mt*1.35,uNight*smoothstep(1.,.93,length(m)));}}c+=vec3(.3,.4,.6)*.05*pow(max(md,0.),90.)*uNight;
      if(uDisc>.5)c+=uSunC*28.*smoothstep(.99988,.99995,dot(d,uSun))*up;
      if(d.y>.002){float az=atan(d.x,d.z)-uAz;vec2 q=vec2(fract(.5+az*.1591549),asin(min(d.y,1.))*.6366198);float hz=smoothstep(.002,.05,d.y),ov=smoothstep(.42,.92,uCloud);
        // photographed clouds: how thick, and how bright; the sun and the sky of the hour colour them
        float al=texture2D(tDay,vec2(q.x,min(.5+q.y*.5,.999))).r,s1=texture2D(tDay,vec2(q.x,clamp(q.y*.5,.001,.498))).r;vec3 amb=mix(uHor,uTop,.45)*1.02+uHor*.14;
        vec3 cc=amb*(.62+.62*s1)+uSunC*(.012+.15*s1*s1)*(1.+.8*pow(sd,6.));float k=al*hz*(1.-.55*uNight)*mix(1.,.5,uDusk);
        vec3 c0=mix(c,cc,k*.97);
        if(uDusk>.004){vec3 ph=pow(texture2D(tDusk,q).rgb,vec3(2.1));vec3 dk=ph*uDuskK*mix(vec3(1.),vec3(1.22,.98,.86),pow(sd,3.));c0=mix(c0,dk,uDusk*smoothstep(-.01,.09,d.y));}
        if(ov>.003){float r=texture2D(tRain,vec2(fract(q.x+uTime*.00035),q.y)).r;vec3 gc=amb*(.34+1.25*r*r+.25*r)+uSunC*.05*r*pow(sd,5.);gc+=vec3(.6,.7,1.)*uFlash*(.25+r);c0=mix(c0,gc,ov*hz*.985);}
        c=c0;}
      if(d.y<0.)c=mix(uHor,uHor*.62,smoothstep(0.,-.3,d.y));
      gl_FragColor=vec4(max(c,0.),1.);}` });
  dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), mat); dome.frustumCulled = false; dome.renderOrder = 900; dome.scale.setScalar(1); scene.add(dome);
  envScene = new T.Scene(); const d2 = new T.Mesh(new T.SphereGeometry(50, 32, 16), mat.clone()); d2.material.uniforms = u; d2.material.vertexShader = 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'; envScene.add(d2); const fl = new T.Mesh(new T.CircleGeometry(45, 32), new T.MeshBasicMaterial({ color: 0x555049 })); fl.rotation.x = -Math.PI / 2; fl.position.y = -9; envScene.add(fl); envScene.userData.floor = fl; envCity(); pm = new T.PMREMGenerator(renderer);
  sun = sky.sun = new T.DirectionalLight(0xffffff, 5); sun.castShadow = true; sun.shadow.bias = -.00025; sun.shadow.normalBias = .05; scene.add(sun, sun.target); setShadow();
  // rain streaks
  { const n = G.mobile ? 1400 : 4200, p = new Float32Array(n * 12), o = new Float32Array(n * 12), I = []; for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 4; k++) { o.set(a, (i * 4 + k) * 3); p.set([k % 2 ? 1 : -1, k > 1 ? 1 : 0, 0], (i * 4 + k) * 3); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('off', new T.BufferAttribute(o, 3)); g.setIndex(I); rain = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uTime: U.uTime, uA: { value: 0 }, uC: { value: new T.Vector3() } }, vertexShader: `attribute vec3 off;uniform float uTime;varying float vA;void main(){vec3 S=vec3(34.,20.,34.);vec3 w=off*S;w.y-=uTime*(17.+off.x*5.);w.x+=uTime*1.6;vec3 c=cameraPosition;w=mod(w-c,S)-S*.5;vec3 q=w+c;vec3 v=normalize(q-c);vec3 s=normalize(cross(vec3(.09,-1.,0.),v));float dist=length(w);q+=s*position.x*.0045*(1.+dist*.09)+vec3(-.04,.5,0.)*position.y;vA=smoothstep(1.2,5.,dist)*(1.-smoothstep(10.,17.,dist))*(.4+.6*position.y);gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`, fragmentShader: `uniform float uA;uniform vec3 uC;varying float vA;void main(){gl_FragColor=vec4(uC,vA*uA);}` })); rain.frustumCulled = false; rain.renderOrder = 950; rain.visible = false; scene.add(rain); }
  stepSky(0, new T.Vector3()); refreshEnv();
}
export function setShadow() { const q = { low: [1536, 55], medium: [2048, 75], high: [3072, 100], ultra: [4096, 130] }[G.quality]; const s = sun.shadow; if (s.map) { s.map.dispose(); s.map = null; } s.mapSize.set(q[0], q[0]); sky.sr = q[1]; Object.assign(s.camera, { left: -q[1], right: q[1], top: q[1], bottom: -q[1], near: 10, far: 900 }); s.camera.updateProjectionMatrix(); s.radius = 1.6; }
// the town as shiny things and shaded walls see it: a ring of lit blocks with windows, which sinks out of sight in the open country
let ring = null, ringK = -1;
function envCity() {
  const P = [], N = [], B = [], I = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 46; k++) { const a = k / 46 * TAU + (r() - .5) * .05; if (k % 11 === 3) continue; const R = 15 + r() * 7, w = 1.1 + r() * .75, h = (r() < .25 ? 8 : 3.4) + r() * 4.5, al = .62 + r() * .5, tn = r(), c = Math.cos(a), q = Math.sin(a), i = P.length / 3; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(c * R - q * w * u, -9 + v * (h + 6.5), q * R + c * w * u); N.push(-c, 0, -q); B.push(al, tn, u * w, ); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('b', new T.Float32BufferAttribute(B, 3)); g.setIndex(I);
  ring = new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uS: { value: new T.Vector3() }, uA: { value: new T.Vector3() }, uL: { value: new T.Vector3() }, uNight: U.uNight }, vertexShader: 'attribute vec3 b;varying vec3 vB,vN;varying float vY;void main(){vB=b;vN=normal;vY=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 uS,uA,uL;uniform float uNight;varying vec3 vB,vN;varying float vY;void main(){vec3 al=vB.x*mix(vec3(.52,.47,.40),vec3(.44,.46,.48),vB.y);vec2 q=fract(vec2(vB.z*2.2,vY*1.5));float w=step(.22,q.x)*step(q.x,.78)*step(.28,q.y)*step(q.y,.8);vec3 c=al*(uA+uS*max(dot(vN,uL),0.));c=mix(c,uA*.42,w*.75);float l=step(.55,fract(sin(dot(floor(vec2(vB.z*2.2,vY*1.5)),vec2(12.9,78.2))+vB.y*40.)*43758.5));c+=vec3(1.,.66,.34)*w*l*uNight*.5;gl_FragColor=vec4(c,1.);}' })); ring.frustumCulled = false; envScene.add(ring);
}
export function refreshEnv() { mat.uniforms.uDisc.value = 0; const h = mat.uniforms.uHor.value, tp = mat.uniforms.uTop.value; const sc = sun.color, k = sun.intensity * Math.max(0, sky.lightDir.y) * .085; envScene.userData.floor.material.color.setRGB(tp.x * .1 + h.x * .12 + sc.r * k, tp.y * .1 + h.y * .12 + sc.g * k, tp.z * .1 + h.z * .12 + sc.b * k, T.LinearSRGBColorSpace); if (ring) { const u = ring.material.uniforms, si = sun.intensity / Math.PI; u.uS.value.set(sc.r * si, sc.g * si, sc.b * si); u.uA.value.set(tp.x * .6 + h.x * .5, tp.y * .6 + h.y * .5, tp.z * .55 + h.z * .5); u.uL.value.copy(sky.lightDir); ring.position.y = -(1 - Math.max(0, ringK)) * 16; } const kt = tp.clone(), g = (tp.x + tp.y + tp.z) / 3; tp.lerp(new T.Vector3(g * 1.02, g, g * 1.06), .42); const tm = ren.toneMapping; ren.toneMapping = T.NoToneMapping; const old = envRT; envRT = pm.fromScene(envScene, .015, 1, 100); scn.environment = envRT.texture; if (old) old.dispose(); ren.toneMapping = tm; mat.uniforms.uDisc.value = 1; tp.copy(kt); }
const _r = new T.Vector3(), _u = new T.Vector3(), _f = new T.Vector3();
function stepSky(dt, cam) {
  G.time = (G.time + dt * 24 / G.dayLen) % 24; const P = PRE[G.weather], k = dt ? .22 : 1e3; W.cloud = damp(W.cloud, P.cloud, k, dt || 1); W.rain = damp(W.rain, P.rain, k, dt || 1); W.fog = damp(W.fog, P.fog, k, dt || 1); W.wet = damp(W.wet, W.rain > .25 ? 1 : 0, W.rain > .25 ? .14 : .035, dt || 1); U.uWet.value = W.wet; U.uWind.value = 1 + W.rain * 1.8;
  const tt = G.time, a = tt >= 5.6 && tt <= 19.6 ? (tt - 5.6) / 14 * Math.PI : Math.PI + ((tt + 24 - 19.6) % 24) / 10 * Math.PI, sd = sky.sunDir.set(Math.cos(a) * .92, Math.sin(a), .46).normalize(), e = sd.y, K = key(e), ov = sstep(.45, 1, W.cloud); U.uNight.value = 1 - sstep(-.09, .17, e); const N = U.uNight.value;
  const u = mat.uniforms, lum = (K[0][0] + K[0][1] + K[0][2]) / 3, lh = (K[1][0] + K[1][1] + K[1][2]) / 3, g = ov * .93; u.uTop.value.fromArray(mix3(K[0], [lum * 1.25, lum * 1.32, lum * 1.42], g)); u.uHor.value.fromArray(mix3(K[1], [lh * .66, lh * .69, lh * .72], g)); if (N > .3) { const gl = (.020 + .010 * ov) * N; u.uHor.value.x += gl * 1.1; u.uHor.value.y += gl * .84; u.uHor.value.z += gl * .72; u.uTop.value.x += gl * .34 * ov; u.uTop.value.y += gl * .32 * ov; u.uTop.value.z += gl * .36 * ov; } u.uCloud.value = W.cloud; u.uAz.value = Math.atan2(sd.x, sd.z); u.uDusk.value = sstep(-.16, -.02, e) * (1 - sstep(.10, .27, e)) * (1 - ov); u.uDuskK.value = lerp(.25, 1.15, sstep(-.13, .05, e));
  u.uMoon.value.set(-sd.x * .8, Math.max(.12, -sd.y) + .1, -.52).normalize(); const up = e > -.03; sky.lightDir.copy(up ? sd : u.uMoon.value); if (sky.lightDir.y < .09) { sky.lightDir.y = .09; sky.lightDir.normalize(); }
  flashT -= dt * (W.rain > .8 ? 1 : 0); if (flashT < 0) { flashT = 12 + Math.random() * 22; sky.flash = 1; sky.onThunder?.(); } sky.flash = Math.max(0, sky.flash - dt * 3.2); const fl = sky.flash > .55 || sky.flash > .2 && sky.flash < .35 ? sky.flash : 0; u.uFlash.value = fl;
  const si = K[3] * (1 - .9 * ov) * (1 - .55 * W.fog); sun.color.setRGB(...mix3(K[2], [.8, .84, .9], ov * .7), T.LinearSRGBColorSpace); sun.intensity = si; u.uSunC.value.fromArray(mix3(K[2], [.8, .84, .9], ov * .7)).multiplyScalar(up ? K[3] * (1 - .75 * ov) : .1); sky.si = si; sky.gold = sstep(-.12, .04, e) * (1 - sstep(.22, .55, e)) * (1 - ov * .7);
  scn.fog.color.setRGB(u.uHor.value.x, u.uHor.value.y, u.uHor.value.z, T.LinearSRGBColorSpace); scn.fog.density = lerp(.00046, .0010, sstep(.3, 1, W.cloud)) * (1 + .7 * sstep(-.1, .03, e) * (1 - sstep(.08, .4, e))) + W.fog * W.fog * .0085; scn.environmentIntensity = lerp(1.62, 1.18, sstep(.12, .34, e) * (1 - ov)) * (1 - N) + 2.35 * N + fl * 1.6; sky.exposure = lerp(lerp(1.75, .84, sstep(.03, .32, e)), 2.75, sstep(.03, .2, -e)) * lerp(1, 1.16, ov * (1 - N));
  // shadow frustum follows the view, snapped to texels
  const D = sky.lightDir; if (cam.isCamera) { cam.getWorldDirection(_f); _f.y = 0; if (_f.lengthSq() < .01) _f.set(0, 0, 1); _f.normalize(); const c = sky.focus || cam.position; const tx = sky.sr * 2 / sun.shadow.mapSize.x; _r.set(0, 1, 0).cross(D).normalize(); _u.crossVectors(D, _r); const px = c.x + _f.x * sky.sr * .6, py = c.y, pz = c.z + _f.z * sky.sr * .6; const du = Math.round((px * _r.x + py * _r.y + pz * _r.z) / tx) * tx, dv = Math.round((px * _u.x + py * _u.y + pz * _u.z) / tx) * tx, dw = px * D.x + py * D.y + pz * D.z; sun.target.position.set(0, 0, 0).addScaledVector(_r, du).addScaledVector(_u, dv).addScaledVector(D, dw); sun.position.copy(sun.target.position).addScaledVector(D, 420); }
  rain.visible = W.rain > .04; rain.material.uniforms.uA.value = W.rain * .34; const rc = u.uHor.value; rain.material.uniforms.uC.value.set(rc.x * 1.3 + .02, rc.y * 1.3 + .025, rc.z * 1.3 + .03);
}
// city-wide shadow map: only building shells, redrawn when the sun or the viewer has moved enough
const farCam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 1400), farMat = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }), farP = new T.Vector3(1e9, 0, 0), farD = new T.Vector3(); let farRT = null, farT = 0; farCam.layers.set(3);
export function farShadow(dt, cam, force) {
  const N = { low: [1024, 330], medium: [2048, 420], high: [2048, 480], ultra: [3072, 560] }[G.quality]; if (!farRT || farRT.width !== N[0]) { farRT?.dispose(); farRT = new T.WebGLRenderTarget(N[0], N[0], { depthTexture: new T.DepthTexture(N[0], N[0], T.UnsignedIntType), minFilter: T.NearestFilter, magFilter: T.NearestFilter }); FAR.t.value = farRT.depthTexture; force = true; }
  farT -= dt; const c = cam.position, D = sky.lightDir; if (!force && (farT > 0 || farP.distanceTo(c) < 70 && farD.dot(D) > .99996)) return; farT = .5; farP.copy(c); farD.copy(D); const S = N[1]; Object.assign(farCam, { left: -S, right: S, top: S, bottom: -S }); farCam.updateProjectionMatrix(); farCam.position.copy(c).addScaledVector(D, 700); farCam.lookAt(c); farCam.updateMatrixWorld();
  const rt = ren.getRenderTarget(), au = ren.shadowMap.autoUpdate, ov = scn.overrideMaterial, ev = scn.environment, bg = scn.background; ren.shadowMap.autoUpdate = false; scn.overrideMaterial = farMat; scn.environment = null; ren.setRenderTarget(farRT); ren.clear(); ren.render(scn, farCam); ren.setRenderTarget(rt); scn.overrideMaterial = ov; scn.environment = ev; scn.background = bg; ren.shadowMap.autoUpdate = au;
  FAR.m.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(farCam.projectionMatrix).multiply(farCam.matrixWorldInverse); FAR.on.value = 1;
}
export function updateSky(dt, cam) { U.uTime.value += dt; stepSky(dt, cam); farShadow(dt, cam); dome.position.copy(cam.position); envT -= dt; const tj = Math.abs(G.time - envH); if (tj > .25 && tj < 23.75) envT = -1; { const f = sky.focus || cam.position, w = L.inCity(f.x, f.z, 0) ? 1 : L.inCity(f.x, f.z, 45) ? .55 : 0; if (w !== ringK) { ringK = w; envKey = ''; envT = Math.min(envT, 0); } } const k = G.time.toFixed(1) + W.cloud.toFixed(1) + W.fog.toFixed(1); if (envT <= 0 && k !== envKey) { envT = 2.5; envKey = k; envH = G.time; refreshEnv(); } if (water) { const s = 8; water.position.x = Math.round(cam.position.x / s) * s; water.position.z = Math.round(cam.position.z / s) * s; } }

// ---------- sea
export const waveAt = (x, z, t = U.uTime.value) => (.16 * Math.sin(x * .11 + t * .9) + .13 * Math.sin(z * .14 - x * .05 + t * 1.15) + .07 * Math.sin((x + z) * .29 + t * 1.9)) * sstep(-.2, -4, L.heightAt(x, z)) * (1 + W.rain * .8);
export function initWater(scene) {
  const n = 512, d = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = clamp((L.heightAt((i + .5) / n * 3000 - 1500, (j + .5) / n * 3000 - 1500) + 10) / 12, 0, 1) * 255; const dt = new T.DataTexture(d, n, n, T.RedFormat); dt.minFilter = dt.magFilter = T.LinearFilter; dt.needsUpdate = true;
  const P = [], I = [], rings = 90, seg = 96; for (let r = 0; r <= rings; r++) { const R = r === 0 ? 0 : 1.6 * r + Math.pow(r / rings, 5) * 6500; for (let s = 0; s < seg; s++) { const a = s / seg * TAU; P.push(Math.cos(a) * R, 0, Math.sin(a) * R); } } for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
  const m = new T.MeshStandardMaterial({ roughness: .08, metalness: 0 }); const wn = tex('water_n'); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uWet: U.uWet, tWN: { value: wn }, tDep: { value: dt }, tSand: { value: tex('sand', { srgb: true }) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform float uTime,uWet;uniform sampler2D tDep;').replace('#include <begin_vertex>', `vec3 transformed=position;vec3 wp0=(modelMatrix*vec4(position,1.)).xyz;float dp=1.-smoothstep(.483,.8167,texture2D(tDep,wp0.xz/3000.+.5).r);if(max(abs(wp0.x),abs(wp0.z))>1495.)dp=1.;transformed.y+=(.16*sin(wp0.x*.11+uTime*.9)+.13*sin(wp0.z*.14-wp0.x*.05+uTime*1.15)+.07*sin((wp0.x+wp0.z)*.29+uTime*1.9))*dp*(1.+uWet*.8);vWP=vec3(wp0.x,transformed.y,wp0.z);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;uniform float uTime,uWet;uniform sampler2D tWN,tDep,tSand;vec3 wN;float foam;float wR;${GLSL_HASH}`)
      .replace('#include <map_fragment>', `vec2 p=vWP.xz;float dist=length(vWP-cameraPosition);float dep=max(abs(p.x),abs(p.y))>1495.?10.:(10.-texture2D(tDep,p/3000.+.5).r*12.);
        vec2 a=texture2D(tWN,p*.043+uTime*vec2(.012,.018)).xy+texture2D(tWN,p.yx*.071-uTime*vec2(.017,.009)).xy-1.;vec2 b=texture2D(tWN,p*.19+uTime*vec2(-.03,.041)).xy*2.-1.;vec2 c=texture2D(tWN,p*.0091+uTime*.003).xy*2.-1.;
        float fa=1.-smoothstep(60.,700.,dist);vec2 nn=a*.17*mix(.35,1.,fa)+b*.13*fa*fa+c*.10;nn*=mix(.35,1.,smoothstep(0.,2.5,dep))*(1.+uWet*.7);wN=normalize(vec3(nn.x,1.,nn.y));wR=mix(.075,.26,smoothstep(30.,1500.,dist));
        vec3 V=normalize(cameraPosition-vWP);float path=max(dep,0.)*(1.+1./max(V.y,.22));vec3 bed=texture2D(tSand,p*.2+nn*dep*.6).rgb*.62;float ca=texture2D(tWN,p*.13+nn+uTime*.02).x*texture2D(tWN,p.yx*.17-uTime*.025).y;bed*=1.+smoothstep(.22,.5,ca)*1.1*exp(-dep*.5);
        vec3 ab=exp(-path*vec3(.62,.155,.115));vec3 body=mix(vec3(.020,.15,.165),vec3(.006,.042,.068),smoothstep(1.,9.,dep));vec3 col=bed*ab+body*(1.-ab);
        float nz=vn(p*.9+nn*6.)*.6+vn(p*2.7-uTime*.3)*.4;float w=dep+.22*sin(uTime*.55+p.x*.04);foam=smoothstep(.34,.02,abs(w-.10))*smoothstep(.22,.62,nz)*.9;float ln=fract(dep*.42+uTime*.085+vn(p*.05)*1.4);foam+=smoothstep(.86,.98,ln)*smoothstep(1.,.985,ln)*smoothstep(2.6,.4,dep)*smoothstep(.38,.7,nz)*.75;foam+=smoothstep(.80,.93,vn(p*.055+uTime*.03)*.5+nz*.5)*.24*fa;foam=clamp(foam,0.,1.);
        diffuseColor.rgb=mix(col,vec3(.88,.92,.93),foam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(wR,.8,foam);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wN,0.)).xyz);')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=1.-.9*(1.-foam)*smoothstep(0.,.5,dep);'); };
  m.customProgramCacheKey = () => 'sea'; water = sky.water = new T.Mesh(g, m); water.frustumCulled = false; water.receiveShadow = true; scene.add(water);
}
