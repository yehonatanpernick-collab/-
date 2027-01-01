// Opponents in the races: a glowing see-through aircraft that flies the next medal's time, and the player's own best run.
import * as THREE from 'three';
import { U, pick, HEAD, mix, sat } from '../core.js';
import { CONST } from '../render/glsl.js';
import { LAYER } from '../air/craft.js';
const STEP = 0.4, D = Math.PI / 180, KEY = 'rakia.run.', wrap = a => a - 360 * Math.round(a / 360);
// a run: t seconds in all, s the time at every gate, g the height of every gate, p six whole numbers per sample: x, y, z in quarter metres; heading, pitch, bank in tenths of a degree
export class Recorder {
  constructor() { this.p = []; this.s = []; this.n = 0; }
  add(f, t) { if (t < this.n * STEP) return; this.n++; this.p.push(...f.pos.map(v => Math.round(v * 4)), ...[f.hdg, f.pitch, f.bank].map(v => Math.round(v / D * 10))); }
  end(t, G) { return { t: +t.toFixed(2), s: this.s.map(v => +v.toFixed(2)), g: G.map(q => Math.round(q.y)), p: this.p }; }
}
export const runs = {
  load(id) { try { const r = JSON.parse(localStorage.getItem(KEY + id)); return r && r.p && r.p.length > 24 ? r : null; } catch { return null; } },
  save(id, r) { try { localStorage.setItem(KEY + id, JSON.stringify(r)); } catch { } }
};
export class Rival {
  // total: the time in which the run is flown; its pace is stretched to fit
  constructor(fx, craft, run, total, col, label, G) {
    this.fx = fx; this.run = run; this.k = run.t / total; this.label = label; this.s = run.s.map(v => v / this.k); this.a = 0; this.pos = new THREE.Vector3(); this.n = run.p.length / 6; this.dy = G.map((q, i) => q.y - (run.g ? run.g[i] : q.y)); // the gates can stand higher than when the run was flown
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...pick('uCam', 'tDepth', 'uNF', 'uScr', 'uLayer', 'uSun'), uC: { value: new THREE.Vector4(...col, 0) } },
      vertexShader: HEAD + CONST + `in vec3 position; in vec3 normal; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; out vec3 vN; out vec3 vR; out float vZ; void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y-=dot(w.xz,w.xz)*(.5/EARTH); vN=mat3(modelMatrix)*normal; vR=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; vZ=gl_Position.w; }`,
      fragmentShader: HEAD + CONST + LAYER + `uniform vec3 uSun; uniform vec4 uC; in vec3 vN; in vec3 vR; in float vZ; out vec4 o; void main(){ if(vZ>worldZ()*1.0006+.3) discard; float f=1.-abs(dot(normalize(vN),normalize(vR))); float g=.16+1.5*f*f; o=vec4(uC.rgb*g*mix(.014,2.4,smoothstep(-.06,.25,uSun.y)),.22+.5*f)*uC.a; }` });
    const g = this.g = new THREE.Group(); g.rotation.order = 'YXZ'; g.visible = false; for (const k in craft.parts) if (craft.spec.fm.fixed || !/^(gear|k\d|door)/i.test(k)) craft.parts[k].traverse(o => { if (!o.isMesh || (o.material.defines && o.material.defines.GLASS)) return; const m = new THREE.Mesh(o.geometry, this.mat); m.frustumCulled = false; m.renderOrder = 20; g.add(m); }); fx.scene.add(g);
  }
  at(i, c) { return this.run.p[Math.min(this.n - 1, Math.max(0, i)) * 6 + c]; }
  // t: race time, negative before the start; cam: viewer
  update(t, dt, cam) {
    const u = t * this.k / STEP, last = this.n - 1, on = t >= 0 && u < last + 8 ? 1 : 0; this.a = mix(this.a, on, 1 - Math.exp(-dt * 3)); this.g.visible = this.a > 0.01 && t >= 0; if (!this.g.visible) return; const i = Math.min(Math.floor(u), last - 1), f = u - i, P = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const a = this.at(i - 1, c), b = this.at(i, c), d = this.at(i + 1, c), e = this.at(i + 2, c); P[c] = (f > 1 ? d + (d - b) * (f - 1) : 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f)) / 4; }
    { const s = this.run.s, now = t * this.k; let j = 0; while (j < s.length - 2 && s[j + 1] < now) j++; const q = sat((now - s[j]) / (s[j + 1] - s[j] || 1)); P[1] += mix(this.dy[j], this.dy[j + 1] || 0, q * q * (3 - 2 * q)); }
    const A = c => { const a = this.at(i, c) / 10, b = this.at(i + 1, c) / 10; return (a + wrap(b - a) * Math.min(f, 1)) * D; }; this.pos.set(...P); this.g.position.copy(this.pos).sub(cam); this.g.rotation.set(A(4), -A(3), -A(5)); const d = this.g.position.length(); this.mat.uniforms.uC.value.w = this.a * sat((d - 9) / 30) * (f > 1 ? sat(1 - (f - 1) / 7) : 1);
  }
  dispose() { this.fx.scene.remove(this.g); this.mat.dispose(); }
}
