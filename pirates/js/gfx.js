// Renderer, quality presets, planar reflections and the final cinematic grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export const QUALITY = {
  low: { dpr: 1, msaa: 0, waveRes: 128, oceanSegs: 256, oceanRings: 190, shadow: 1024, skyW: 2048, bloom: true, shafts: 0, refl: 0, wakeRes: 512, terrain: 120, palms: 44, ferns: 60, fxN: .5, rain: 1100, lowModels: true },
  medium: { dpr: 1.25, msaa: 2, waveRes: 256, oceanSegs: 384, oceanRings: 280, shadow: 2048, skyW: 4096, bloom: true, shafts: 16, refl: .4, wakeRes: 1024, terrain: 190, palms: 95, ferns: 190, fxN: .8, rain: 2400, lowModels: false },
  high: { dpr: 2, msaa: 4, waveRes: 256, oceanSegs: 560, oceanRings: 400, shadow: 4096, skyW: 4096, bloom: true, shafts: 28, refl: .5, wakeRes: 1024, terrain: 256, palms: 130, ferns: 320, fxN: 1, rain: 4200, lowModels: false },
};

export class Gfx {
  constructor(canvas, q) {
    this.q = q; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(55, 1, .4, 14000); this.scene.add(this.cam); this.scale = 1; this.stage = 0; this.slow = 0;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa }); this.comp = new EffectComposer(r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .17, .7, 1.6); this.comp.addPass(this.bloom);
    this.fin = new ShaderPass(new THREE.ShaderMaterial({
      defines: { SH: q.shafts },
      uniforms: { tDiffuse: { value: null }, exp: { value: 1 }, sat: { value: 1 }, t: { value: 0 }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, wet: { value: 0 }, hurt: { value: 0 }, asp: { value: 1 }, scope: { value: 0 }, fade: { value: 0 } },
      vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float exp,sat,t,wet,hurt,asp,scope,fade; uniform vec3 sun,sunC;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      vec2 drops(vec2 u,float k,float sp){ vec2 g=u*vec2(k*asp,k); vec2 i=floor(g),f=fract(g)-.5; float r=h(i); float T=fract(t*sp*.12+r*7.); vec2 c=(vec2(h(i+1.3),h(i+4.7))-.5)*.6; vec2 d=f-c; d.y*=.75; float s=.10*(.4+r)*step(.72,h(i+floor(t*sp*.12+r*7.)))*smoothstep(1.,.1,T); float m=1.-smoothstep(s*.3,s+.001,length(d)); return s>.004?d*m*.55/(k*.5):vec2(0.); }
      vec3 fit(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; c=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
      void main(){ vec2 u=v; if(wet>.01) u+=(drops(v,9.,1.)+drops(v+.37,17.,1.6)*.6)*wet;
        vec2 c=v-.5; vec2 ca=c*dot(c,c)*.0045*(1.+hurt*4.);
        vec3 col=vec3(texture2D(tDiffuse,u+ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-ca).b);
        #if SH>0
        if(sun.z>0.){ vec2 d=(sun.xy-u); float j=h(gl_FragCoord.xy*.013+fract(t)); vec3 a=vec3(0.); vec2 s=u; float w=1.,W=0.; vec2 st=d/float(SH)*.92; s+=st*j; for(int i=0;i<SH;i++){ vec3 q=min(texture2D(tDiffuse,clamp(s,0.,1.)).rgb,vec3(4.)); a+=max(q-1.5,0.)*w; W+=w; w*=.955; s+=st; } col+=a/W*sun.z*.10*smoothstep(1.3,.0,length(d*vec2(asp,1.))); }
        #endif
        col*=exp*1.75; col=fit(col); float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,sat*1.06);
        col=mix(col,col*vec3(.95,1.,1.05),(1.-l)*.5); col*=mix(1.,.62,smoothstep(.32,.95,length(c*vec2(.92,1.05))*1.25)); col=mix(col,vec3(.34,.0,.0),hurt*smoothstep(.25,.8,length(c))*.75);
        if(scope>.01){ float r=length(c*vec2(asp,1.)); col*=mix(1.,smoothstep(.475,.462,r),scope); col*=1.-scope*.35*smoothstep(.36,.47,r); }
        col=mix(12.92*col,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(vec3(.0031308),col)); col+=(h(gl_FragCoord.xy*.0071+fract(t*7.13))-.5)*.022; gl_FragColor=vec4(col*(1.-fade),1.); }`,
    })); this.comp.addPass(this.fin); this.fu = this.fin.material.uniforms;
    { this.rc = new THREE.PerspectiveCamera(); this.rc.layers.set(1); this.rrt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); }
    this.ft = 16; this.adj = 0; this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.q.dpr) * this.scale; this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.fu.asp.value = w / h; if (this.q.refl) this.rrt.setSize(Math.max(8, w * d * this.q.refl | 0), Math.max(8, h * d * this.q.refl | 0)); }
  // switch quality in place: only buffers and one shader variant change, the world and the battle carry on
  applyQuality() {
    const q = this.q; for (const t of [this.comp.renderTarget1, this.comp.renderTarget2]) { t.samples = q.msaa; t.dispose(); }
    this.fin.material.defines.SH = q.shafts; this.fin.material.needsUpdate = true; this.noRefl = false; this.stage = this.slow = this.adj = 0; this.ft = 16; this.scale = 1; this.resize();
  }
  // keep the frame rate up by trading resolution
  adapt(ms) { this.ft += (Math.min(ms, 120) - this.ft) * .04; this.adj += ms; if (this.adj < 2500) return; let s = this.scale; if (this.ft > 25) s *= .86; else if (this.ft < 14.5 && s < 1) s *= 1.08; s = Math.min(1, Math.max(.45, s)); if (Math.abs(s - this.scale) > .02) { this.scale = s; this.resize(); this.adj = 0; } else { this.adj = 1200; if (s < .5 && this.ft > 32 && ++this.slow > 4 && this.stage < 1) { this.stage = 1; this.noRefl = true; } } }
  reflect(ocean) {
    const c = this.cam, m = this.rc, r = this.r; c.updateMatrixWorld(); if (c.position.y < .4) { ocean.u.reflOn.value = 0; return; }
    const p = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), f = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(c.matrixWorld);
    m.position.set(p.x, -p.y, p.z); m.up.set(up.x, -up.y, up.z); m.lookAt(p.x + f.x, -(p.y + f.y), p.z + f.z); m.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix); m.matrixWorldInverse.copy(m.matrixWorld).invert();
    ocean.u.reflM.value.copy(this.bias).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.05).applyMatrix4(m.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = m.projectionMatrix, q = new THREE.Vector4((Math.sign(cp.x) + P.elements[8]) / P.elements[0], (Math.sign(cp.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]); cp.multiplyScalar(2 / cp.dot(q)); P.elements[2] = cp.x; P.elements[6] = cp.y; P.elements[10] = cp.z + 1; P.elements[14] = cp.w; m.projectionMatrixInverse.copy(P).invert();
    const old = r.getRenderTarget(), sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.getClearColor(this.cc ||= new THREE.Color()); const ca = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.rrt); r.clear(); r.render(this.scene, m); r.setRenderTarget(old); r.setClearColor(this.cc, ca); r.shadowMap.autoUpdate = sa; ocean.u.refl.value = this.rrt.texture; ocean.u.reflOn.value = 1;
  }
  render(dt, sky, ocean) {
    const u = this.fu; u.t.value = (u.t.value + dt) % 97; this.r.info.reset(); if (this.q.refl && !this.noRefl) this.reflect(ocean); else ocean.u.reflOn.value = 0;
    const s = this.sv ||= new THREE.Vector3(); s.copy(sky.sunDir).multiplyScalar(5000).add(this.cam.position).project(this.cam); const f = new THREE.Vector3(0, 0, -1).transformDirection(this.cam.matrixWorld).dot(sky.sunDir); u.sun.value.set(s.x * .5 + .5, s.y * .5 + .5, Math.max(0, f) * Math.min(1, sky.cur.si / 3) * (1 - sky.cur.rain)); u.exp.value = sky.cur.exp; u.sat.value = sky.cur.sat; this.comp.render(dt);
  }
}
