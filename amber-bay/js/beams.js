// Light you can see in the air: cones under the street lamps and in front of headlights, thicker in fog and rain.
import * as T from 'three';
import { U, G } from './core.js';
import { sky } from './sky.js';
import { world } from './world.js';
import { lampsOf } from './vehicles.js';
const MAX = 46, CARS = 14; let lampM, carM; const u = { uK: { value: 0 }, uC: { value: new T.Color(1, .70, .40) } }, v = { uK: { value: 0 }, uC: { value: new T.Color(1, .90, .74) } };
const mat = un => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { ...un, uTime: U.uTime },
  vertexShader: 'varying vec3 vN,vP;varying float vT;void main(){vT=uv.y;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `uniform float uK,uTime;uniform vec3 uC;varying vec3 vN,vP;varying float vT;void main(){vec3 d=vP-cameraPosition;float l=length(d);float e=abs(dot(normalize(vN),d/l));float a=e*e*sqrt(e)*vT*vT*(3.-2.*vT);
    a*=smoothstep(.6,5.,l)*(1.-smoothstep(70.,125.,l));a*=.85+.15*sin(vP.x*1.7+vP.y*2.3+vP.z*1.3+uTime*.6);gl_FragColor=vec4(uC*a*uK,1.);}` });
export function initBeams(scene) {
  const g = new T.CylinderGeometry(.12, 3.1, 7.1, 44, 6, true); g.translate(0, -3.55, 0); lampM = new T.InstancedMesh(g, mat(u), MAX);
  const h = new T.CylinderGeometry(.10, 1.05, 8.5, 14, 1, true); h.translate(0, -4.25, 0); h.rotateX(-Math.PI / 2 + .055); carM = new T.InstancedMesh(h, mat(v), CARS * 2);
  for (const m of [lampM, carM]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 940; m.castShadow = m.receiveShadow = false; m.visible = false; scene.add(m); }
}
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(0, 0, 0, 'YXZ'), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1); let t = 0;
export function updateBeams(dt, cam, cars) {
  const N = U.uNight.value, on = N > .15 && G.quality !== 'low'; lampM.visible = carM.visible = on; if (!on) return; const w = sky.w, air = .13 + w.fog * .5 + w.rain * .34; u.uK.value = N * air * 1.15; v.uK.value = N * air * 1.25;
  if ((t -= dt) <= 0) { t = .4; const c = cam.position; let n = 0; const l = []; for (const p of world.lampPts) { if (p[3]?.down) continue; const d = (p[0] - c.x) ** 2 + (p[2] - c.z) ** 2; if (d < 15600) l.push([d, p]); } l.sort((a, b) => a[0] - b[0]); for (const [, p] of l) { if (n >= MAX) break; _m.makeTranslation(p[0], p[1], p[2]); lampM.setMatrixAt(n++, _m); } lampM.count = n; lampM.instanceMatrix.needsUpdate = true; }
  let k = 0; for (const c of cars) { if (k >= CARS * 2) break; if (!c.lights || c.blown || c.s.bike || !(c.dist < 90)) continue; const s = Math.sin(c.yaw), q = Math.cos(c.yaw), [x, Y, f] = lampsOf(c.type).f; _q.setFromEuler(_e.set(c.pitch || 0, c.yaw, 0)); for (const i of [-1, 1]) { _p.set(c.x + s * f + q * x * i, c.y + Y - Math.sin(c.pitch || 0) * f, c.z + q * f - s * x * i); _m.compose(_p, _q, _s); carM.setMatrixAt(k++, _m); } } carM.count = k; if (k) carM.instanceMatrix.needsUpdate = true;
}
