// Sky: real HDR photographs (stored as compact Reinhard-encoded JPGs), cross-faded between moods.
import * as THREE from 'three';
import { SKY_GLSL } from './ocean.js';

const D2R = Math.PI / 180, SUN_AZ = 1.15; // every photo is rotated so its sun shares one azimuth
const C = (r, g, b) => new THREE.Color(r, g, b);
export const MOODS = {
  day: { u: .5951, el: 47.9, gain: 1.05, tint: C(.94, 1, 1.06), sun: C(1, .93, .82), si: 4.6, exp: .74, fog: .00021, env: 1.0, sat: 1.1, rain: 0 },
  sunset: { u: .6046, el: 5, gain: .50, tint: C(1.16, .93, .80), sun: C(1, .56, .26), si: 3.4, exp: .94, fog: .00030, env: .95, sat: 1.18, rain: 0 },
  storm: { u: .4669, el: 34, gain: .40, tint: C(.78, .93, 1.1), sun: C(.62, .74, .9), si: .75, exp: .98, fog: .00085, env: 1.1, sat: .88, rain: 1 },
  night: { u: .6007, el: 17, gain: .085, tint: C(.72, .92, 1.25), sun: C(.58, .74, 1), si: .85, exp: 1.25, fog: .00030, env: 1.2, sat: .95, rain: 0 },
};

export class Sky {
  constructor(renderer, scene, q, textures) {
    this.r = renderer; this.scene = scene; this.q = q; this.tex = textures;
    const W = q.skyW, mk = (w, mip) => { const t = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: mip, depthBuffer: false }); t.texture.mapping = THREE.EquirectangularReflectionMapping; return t; };
    this.big = mk(W, true); this.small = mk(1024, false); this.lod = Math.log2(W / 1024);
    this.pm = new THREE.PMREMGenerator(renderer); this.env = null;
    this.a = 'sunset'; this.b = 'sunset'; this.t = 1; this.envTimer = 0; this.flash = 0;
    this.cur = this.mix(MOODS.sunset, MOODS.sunset, 1);
    this.dirLight = new THREE.DirectionalLight(0xffffff, 3); this.dirLight.castShadow = true;
    const s = this.dirLight.shadow; s.mapSize.set(q.shadow, q.shadow); s.camera.near = 10; s.camera.far = 420; const e = 62; s.camera.left = -e; s.camera.right = e; s.camera.top = e; s.camera.bottom = -e; s.bias = -.0004; s.normalBias = .06; s.radius = 2.2;
    this.flashLight = new THREE.HemisphereLight(0xcfe0ff, 0x33445a, 0);
    scene.add(this.dirLight, this.dirLight.target, this.flashLight);
    [this.dirLight, this.flashLight].forEach(l => l.layers.enable(1));

    this.fs = new THREE.Scene(); this.fc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.dec = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { A: { value: null }, B: { value: null }, t: { value: 1 }, oa: { value: 0 }, ob: { value: 0 }, ga: { value: C(1, 1, 1) }, gb: { value: C(1, 1, 1) }, knee: { value: 0 } },
      vertexShader: `out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform sampler2D A,B; uniform float t,oa,ob; uniform vec3 ga,gb; uniform float knee;
      vec3 dec(sampler2D s,float off,vec3 g){ vec2 u=vec2(fract(v.x+off),1.-max(v.y,.503)); vec3 e=min(textureLod(s,u,0.).rgb,vec3(.996)); e*=e; return min(e/(1.-e),vec3(110.))*g; }
      void main(){ vec3 c=mix(dec(A,oa,ga),dec(B,ob,gb),t); float l=max(dot(c,vec3(.3,.55,.15)),1e-4), e=max(l-.6,0.); c*=mix(1.,(l-e+e/(1.+e))/l,knee); o=vec4(c,1.); }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dec); quad.frustumCulled = false; this.fs.add(quad);

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { sky: { value: this.big.texture }, flash: { value: 0 }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: C(1, 1, 1) }, disc: { value: 1 } },
      vertexShader: `out vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*1000.,1.); gl_Position=p.xyww; }`,
      fragmentShader: `precision highp float; in vec3 d; out vec4 o; uniform sampler2D sky; uniform float flash,disc; uniform vec3 sunDir,sunCol; ${SKY_GLSL}
      void main(){ vec3 n=normalize(d); vec3 c=skyAt(sky,n,0.); float m=max(dot(n,sunDir),0.);
        c+=sunCol*disc*(smoothstep(.99990,.99997,m)*22.+pow(m,1800.)*1.2+pow(m,120.)*.10);
        c*=1.+flash*(1.5+2.5*smoothstep(-.2,.6,n.y)); o=vec4(min(c,vec3(90.)),1.); }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -100; scene.add(this.dome);
    scene.fog = new THREE.FogExp2(0xffffff, .0003);
    this.sunDir = new THREE.Vector3(); this.amb = C(0, 0, 0);
    this.set('sunset', true);
  }

  mix(a, b, t) {
    const l = (x, y) => x + (y - x) * t, o = {};
    for (const k of ['gain', 'si', 'exp', 'fog', 'env', 'sat', 'rain', 'el']) o[k] = l(a[k], b[k]);
    o.sun = a.sun.clone().lerp(b.sun, t); return o;
  }

  set(name, instant = false, dur = 14) {
    if (name === this.b && !instant) return;
    if (this.t < 1 && !instant) { this.queue = [name, dur]; return; }
    this.a = instant ? name : this.b; this.b = name; this.t = instant ? 1 : 0; this.dur = dur; this.dirty = true; this.envTimer = 0;
    if (instant) { this.queue = null; this.apply(true); }
  }
  get name() { return this.queue ? this.queue[0] : this.b; }

  apply(env) {
    const A = MOODS[this.a], B = MOODS[this.b], t = this.t * this.t * (3 - 2 * this.t), u = this.dec.uniforms;
    u.A.value = this.tex[this.a]; u.B.value = this.tex[this.b]; u.t.value = t;
    // world azimuth SUN_AZ maps to u = SUN_AZ/2π+0.5
    const w = SUN_AZ / (Math.PI * 2) + .5; u.oa.value = A.u - w; u.ob.value = B.u - w;
    u.ga.value.copy(A.tint).multiplyScalar(A.gain); u.gb.value.copy(B.tint).multiplyScalar(B.gain);
    const old = this.r.getRenderTarget();
    u.knee.value = 1; this.r.setRenderTarget(this.big); this.r.render(this.fs, this.fc);
    u.knee.value = 0; if (env) { this.r.setRenderTarget(this.small); this.r.render(this.fs, this.fc); this.env = this.pm.fromEquirectangular(this.small.texture, this.env); this.scene.environment = this.env.texture; this.sampleHorizon(); }
    this.r.setRenderTarget(old);
    const c = this.cur = this.mix(A, B, t);
    const vis = Math.max(c.el, .5) * D2R; this.sunDir.set(Math.cos(vis) * Math.cos(SUN_AZ), Math.sin(vis), Math.cos(vis) * Math.sin(SUN_AZ));
    this.dirLight.color.copy(c.sun);
    this.scene.environmentIntensity = c.env;
    this.dome.material.uniforms.sunDir.value.copy(this.sunDir); this.dome.material.uniforms.sunCol.value.copy(c.sun).multiplyScalar(c.si);
  }

  applyQuality() {
    const s = this.dirLight.shadow, q = this.q; s.mapSize.set(q.shadow, q.shadow); if (s.map) { s.map.dispose(); s.map = null; }
    if (this.big.width !== q.skyW) { this.big.setSize(q.skyW, q.skyW / 2); this.lod = Math.log2(q.skyW / 1024); this.apply(false); }
  }

  sampleHorizon() {
    // average colour of the horizon band and of the upper sky, read back from the small map
    const w = 1024, buf = new Uint16Array(w * 4), avg = (row, out) => { this.r.readRenderTargetPixels(this.small, 0, row, w, 1, buf); let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < w; i += 8) { const f = THREE.DataUtils.fromHalfFloat; r += Math.min(4, f(buf[i * 4])); g += Math.min(4, f(buf[i * 4 + 1])); b += Math.min(4, f(buf[i * 4 + 2])); n++; } out.setRGB(r / n, g / n, b / n); };
    avg(262, this.scene.fog.color); const h = C(0, 0, 0), k = C(0, 0, 0); avg(330, h); avg(430, k); this.amb.copy(h).add(k).multiplyScalar(.5);
  }

  strike() { this.flash = 1; }

  update(dt, focus) {
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.dur); this.envTimer -= dt; const e = this.envTimer <= 0 || this.t === 1; if (e) this.envTimer = .5; this.apply(e); }
    else if (this.queue) { const [n, d] = this.queue; this.queue = null; this.set(n, false, d); }
    this.flash *= Math.exp(-dt * 7); const f = this.flash > .25 && Math.random() < .3 ? this.flash * .4 : this.flash;
    this.dome.material.uniforms.flash.value = f; this.flashLight.intensity = f * 5; this.flashNow = f;
    // keep shading light a little above the horizon so sunsets still rake across the decks
    const d = this.sunDir, y = Math.max(d.y, .13), h = Math.hypot(d.x, d.z), s = Math.sqrt(1 - y * y) / h;
    const L = this.dirLight; L.intensity = this.cur.si;
    const tx = 124 / this.q.shadow, sn = v => Math.round(v / tx) * tx;
    L.target.position.set(sn(focus.x), 8, sn(focus.z)); L.position.set(d.x * s, y, d.z * s).multiplyScalar(210).add(L.target.position);
    this.scene.fog.density = this.cur.fog * 1.05;
  }
}
