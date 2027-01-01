// Three shadow maps side by side in one depth texture: 0 follows the player's aircraft, 1 and 2 the surroundings.
import * as THREE from 'three';
import { U, u } from '../core.js';
import { depthMat } from '../air/craft.js';
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Vector3();
export class Shadows {
  constructor(eng) { this.e = eng; this.S = eng.q.shadow; this.cam = new THREE.Camera(); this.cam.layers.set(1); this.scene = new THREE.Scene(); u('uLVP', new THREE.Matrix4()); u('uShB', new THREE.Vector3(1e-5, 1e-4, 2e-4)); u('uShS', new THREE.Vector4(1, 1, 0, 0)); this.r = [0, 170, 900]; this.tick = 0; this.on = true; }
  // orthographic light matrix around a camera-relative centre
  fit(i, c, r, back, fwd, snap) {
    const s = U.uShDir.value; Z.copy(s).normalize(); X.set(Math.abs(Z.y) > 0.98 ? 1 : 0, Math.abs(Z.y) > 0.98 ? 0 : 1, 0).cross(Z).normalize(); Y.crossVectors(Z, X); let cx = c.dot(X), cy = c.dot(Y); const cz = c.dot(Z);
    if (snap) { const t = 2 * r / this.S, P = this.e.pos, wx = P.x * X.x + P.y * X.y + P.z * X.z, wy = P.x * Y.x + P.y * Y.y + P.z * Y.z; cx = Math.round((cx + wx) / t) * t - wx; cy = Math.round((cy + wy) / t) * t - wy; }
    const n = -(cz + back), f = -(cz - fwd), d = f - n, m = U.uShM.value[i]; // view z = -dot(p,Z)
    m.set(X.x / r, X.y / r, X.z / r, -cx / r, Y.x / r, Y.y / r, Y.z / r, -cy / r, -2 * Z.x / d, -2 * Z.y / d, -2 * Z.z / d, -(f + n) / d, 0, 0, 0, 1); return d;
  }
  update(craft) {
    const e = this.e, r = e.r, sh = e.shRT, S = this.S, n = e.q.casc; if (!this.on || U.uShDir.value.y < 0.02) { U.uShP.value.y = 0; return; }
    U.uShP.value.set(1 / S, n, n > 2 ? this.r[2] : n > 1 ? this.r[1] * 1.6 : 400, 0); const full = (i, clear, scene, cam) => { sh.viewport.set(i * S, 0, S, S); sh.scissor.set(i * S, 0, S, S); sh.scissorTest = true; r.setRenderTarget(sh); if (clear) r.clear(true, true, false); if (scene) { U.uLVP.value.copy(U.uShM.value[i]); r.render(scene, cam); } };
    if (craft) { const R = craft.radius * 1.04; C.copy(craft.root.position); const d = this.fit(0, C, R, R * 1.5, 2600, false); U.uShB.value.x = 0.012 * (1 + R * 0.05) / d; U.uShS.value.set(d, 2 * R, (R * 1.5) / d, 0); craft.scene.overrideMaterial = depthMat; craft.scene.background = null; full(0, true, craft.scene, this.cam); craft.scene.overrideMaterial = null; } else { U.uShM.value[0].makeScale(1e-9, 1e-9, 1e-9); U.uShM.value[0].elements[12] = 9; }
    this.tick++; const f = U.uCamR.value[0]; const hi = Math.max(0, e.agl || 0); this.r[1] = hi > 260 ? 420 : 170; this.r[2] = hi > 500 ? 2600 : hi > 160 ? 1500 : 900; U.uShP.value.z = n > 2 ? this.r[2] * 1.7 : U.uShP.value.z; for (let i = 1; i < n; i++) { if (i === 2 && this.tick % 2 && !e.post.reset) { this.carry(2); continue; } const R = this.r[i]; C.set(f.x, 0, f.z).multiplyScalar(R * 0.72); const agl = Math.max(0, e.agl || 0); C.y = -Math.min(agl, R * 1.5); const d = this.fit(i, C, R, 1500, 1800, true); U.uShB.value.setComponent(i, R * (i === 1 ? 0.0009 : 0.0007) / d); if (i === 2) this.at = e.pos.clone(); full(i, true, this.scene, this.cam); }
    sh.scissorTest = false; sh.viewport.set(0, 0, S * 3, S);
  }
  carry(i) { const m = U.uShM.value[i], P = this.e.pos, d = X.subVectors(P, this.at), e = m.elements; e[12] += e[0] * d.x + e[4] * d.y + e[8] * d.z; e[13] += e[1] * d.x + e[5] * d.y + e[9] * d.z; e[14] += e[2] * d.x + e[6] * d.y + e[10] * d.z; this.at.copy(P); }
}
