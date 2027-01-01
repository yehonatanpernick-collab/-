// Weather presets and everything that changes with them: clouds, haze, fog, rain, lightning, sea and wind.
import * as THREE from 'three';
import { U, clamp, mix, sat, smooth, HEAD, pick } from '../core.js';
import { CONST } from '../render/glsl.js';
import { LAYER } from '../air/craft.js';
import { WEATHER, WORDER } from './weather-data.js';
export { WEATHER, WORDER };
export class Weather {
  constructor(eng, air) { this.e = eng; this.air = air; this.haze0 = U.uAtm.value.x; this.flash = 0; this.next = 6; this.onThunder = null; this.rain = 0; this.cur = 'fair'; this.still = matchMedia('(prefers-reduced-motion:reduce)').matches; this.makeRain(); this.fc = [0, 0, 0]; }
  set(k, over = {}) {
    const w = { ...WEATHER[k], ...over }; this.cur = k; this.w = w; U.uCl.value.set(...w.cl); U.uClW.value.z = w.wind[3]; U.uCirr.value.x = w.ci; U.uCirr.value.y = w.ac || 0; U.uWet.value = w.wet; U.uFog.value.set(w.fog[0], w.fog[1], 0, w.fog[2] || 0); this.fl0 = null; U.uAtm.value.x = this.haze0 * w.haze; this.rain = w.rain; this.air.setWind(...w.wind); if (this.e.ocean && this.sea !== w.wind[1]) { this.sea = w.wind[1]; this.e.ocean.setWind(clamp(3.5 + w.wind[1] * 0.75, 4, 14), w.wind[0] + 180); } if (this.e.clouds) this.e.clouds.reset = 1; this.e.post.reset = 1;
  }
  makeRain() { // streaks in a box that wraps around the camera, smeared along the apparent velocity
    const N = this.N = 2600, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) s[i] = Math.random(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = N;
    this.rm = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...pick('uCam', 'tDepth', 'uNF', 'uScr', 'uLayer'), uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector4() } },
      vertexShader: HEAD + CONST + `in vec3 position; in vec3 aS; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uOff,uVel; out float vZ; out vec2 q; out float vF; void main(){ vec3 B=vec3(34.,24.,34.); vec3 p=(fract(aS+uOff/B)-.5)*B; vec3 d=uVel; float l=length(d); d/=l; float len=clamp(l*.014,.16,1.5); vec3 s=normalize(cross(d,normalize(p)+1e-4)); float r=length(p); vec3 w=p+d*len*position.y+s*position.x*(.0035+r*.00042); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); vZ=gl_Position.w; q=position.xy; vF=smoothstep(17.,7.,r)*smoothstep(.8,2.5,r); }`,
      fragmentShader: HEAD + CONST + LAYER + `in float vZ; in vec2 q; in float vF; uniform vec4 uCol; out vec4 o; void main(){ if(vZ>worldZ()) discard; float a=uCol.a*vF*(1.-abs(q.x))*sin(q.y*PI); o=vec4(uCol.rgb*a,a*.6); }` });
    this.rmesh = new THREE.Mesh(g, this.rm); this.rmesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.rmesh); this.off = new THREE.Vector3(); this.pv = new THREE.Vector3();
  }
  update(dt, pos, vel) {
    if (this.w.fog[0] > 0) { // the layer lies on the valley floor around the aircraft
      if (this.fl0 === null || (this.fk = (this.fk || 0) + 1) % 20 === 0) { const a = []; for (let i = 0; i < 12; i++) { const r = i < 6 ? 900 : 2600, t = i * 1.047; a.push(Math.max(0, this.air.wd.heightFast(pos.x + Math.cos(t) * r, pos.z + Math.sin(t) * r))); } a.sort((x, y) => x - y); this.fl1 = a[3]; } this.fl0 = this.fl0 === null ? this.fl1 : this.fl0 + (this.fl1 - this.fl0) * Math.min(1, dt * 0.25); U.uFog.value.z = this.fl0; }
    const e = this.e, sy = U.uSun.value.y, s = e.sunAt(Math.max(pos.y, 50)), k = Math.max(0, sy) * 0.35 / Math.PI + 0.035, n = e.night, dim = mix(1, 0.34, sat((U.uCl.value.x - 0.55) / 0.3)); for (let i = 0; i < 3; i++) U.uFogC.value.setComponent(i, (s[i] * k + [0.05, 0.065, 0.09][i] * smooth(-0.1, 0.3, sy) + [0.0009, 0.0011, 0.0016][i] * (0.4 + n)) * dim + this.flash * 0.3); { const F = U.uFogC.value, g = F.x * 0.3 + F.y * 0.55 + F.z * 0.15, q = sat(this.w.wind[3] * 1.5); F.set(mix(F.x, g * 0.95, q), mix(F.y, g, q), mix(F.z, g * 1.08, q)); } /* under a storm the murk is grey */
    const inC = e.clouds ? e.clouds.inCloud || 0 : 0; this.wetCloud = inC; if (this.w.wind[3] > 0) { this.next -= dt; if (this.next < 0) { this.next = 3 + Math.random() * 11; this.fl = 0.42; const a = Math.random() * 6.28, d = 2500 + Math.random() * 9000; U.uFlashP.value.set(pos.x + Math.cos(a) * d, this.w.cl[1] + 500, pos.z + Math.sin(a) * d); this.onThunder && this.onThunder(d); } }
    if (this.fl > 0) { this.fl -= dt; const t = 0.42 - this.fl; this.flash = this.still ? 0.25 * Math.exp(-t * 6) : (Math.exp(-t * 16) + 0.8 * Math.exp(-Math.abs(t - 0.16) * 30)) * 0.9; } else this.flash = 0; U.uFlash.value = this.flash * mix(2.2, 0.5, smooth(0, 0.3, sy));
    const under = this.rain * smooth(this.w.cl[1] + 700, this.w.cl[1] - 100, pos.y); this.amount = under; this.rmesh.visible = under > 0.02; const v = this.pv.set(-vel.x + this.air.base[0], -vel.y - 9, -vel.z + this.air.base[1]); this.off.addScaledVector(v, dt); const B = [34, 24, 34]; this.off.set(this.off.x % B[0], this.off.y % B[1], this.off.z % B[2]); this.rm.uniforms.uOff.value.copy(this.off); this.rm.uniforms.uVel.value.copy(v); const f = U.uFogC.value; this.rm.uniforms.uCol.value.set(f.x * 1.9, f.y * 1.9, f.z * 1.9, 0.5 * under);
  }
  draw(r, c) { if (this.rmesh.visible) r.render(this.scene, c); }
}
