// Aircraft models and arcade flight model.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Ribbon, makeFlame } from './fx.js';

export const TYPES = {
  f16: { name: 'F-16 Fighting Falcon', file: 'assets/f16.glb', yaw: Math.PI / 2, length: 15, nozzles: [[0, -1.0, 6.9]], nozzleR: 0.62, tips: [[-4.9, -0.8, 2.2], [4.9, -0.8, 2.2]], agility: 1.12, top: 430 },
  f22: { name: 'F-22 Raptor', file: 'assets/f22.glb', yaw: -Math.PI / 2, length: 18.9, nozzles: [[-0.75, -0.75, 7.6], [0.75, -0.75, 7.6]], nozzleR: 0.5, tips: [[-6.6, -0.7, 2.4], [6.6, -0.7, 2.4]], agility: 1.0, top: 465 },
  su57: { name: 'Su-57', file: 'assets/su57.glb', yaw: -Math.PI / 2, length: 20.1, nozzles: [[-1.4, -0.75, 8.2], [1.4, -0.75, 8.2]], nozzleR: 0.6, tips: [[-7, -0.5, 3], [7, -0.5, 3]], agility: 0.9, top: 420 },
};

export async function loadModels(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const models = {};
  let done = 0;
  for (const [key, t] of Object.entries(TYPES)) {
    const res = await fetch(t.file);
    if (!res.ok) throw new Error(`${t.file}: ${res.status}`);
    const buf = await res.arrayBuffer();
    // Decode textures through <img>, which works under stricter content security policies.
    const bitmap = window.createImageBitmap;
    const gltf = await new Promise((ok, fail) => {
      window.createImageBitmap = undefined;
      try { loader.parse(buf, '', ok, fail); } finally { window.createImageBitmap = bitmap; }
    });
    const inner = gltf.scene;
    inner.rotation.y = t.yaw;
    inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    const s = t.length / size.z;
    const root = new THREE.Group();
    inner.position.copy(centre).multiplyScalar(-s);
    inner.scale.multiplyScalar(s);
    root.add(inner);
    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const m = o.material;
      if (m.transparent && m.opacity > 0.95) { m.transparent = false; m.alphaTest = 0.4; }
      m.metalness = Math.min(Math.max(m.metalness, 0.25), 0.65);
      m.roughness = Math.min(Math.max(m.roughness, 0.28), 0.6);
      m.envMapIntensity = 1.15;
      if (m.map) m.map.anisotropy = 8;
    });
    models[key] = root;
    onProgress(++done / Object.keys(TYPES).length);
  }
  return models;
}

const _e = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export class Jet {
  constructor(scene, models, type, team) {
    this.type = TYPES[type];
    this.team = team;
    this.scene = scene;
    this.obj = new THREE.Group();
    this.model = models[type].clone(true);
    this.obj.add(this.model);
    this.flames = this.type.nozzles.map(n => {
      const f = makeFlame(this.type.nozzleR);
      f.position.set(n[0], n[1], n[2]);
      this.obj.add(f);
      return f;
    });
    this.trails = this.type.tips.map(() => new Ribbon(scene, 70, 0.34, 0.42, [0.93, 0.93, 0.98], 0.9));
    scene.add(this.obj);
    this.pos = this.obj.position;
    this.quat = this.obj.quaternion;
    this.vel = new THREE.Vector3();
    this.rates = new THREE.Vector3(); // pitch, yaw, roll
    this.speed = 240;
    this.throttle = 0.6;
    this.burner = 0;
    this.gees = 1;
    this.health = 100;
    this.alive = true;
    this.input = { pitch: 0, roll: 0, yaw: 0, boost: false, brake: false, assist: false };
  }

  forward(out = new THREE.Vector3()) { return out.set(0, 0, -1).applyQuaternion(this.quat); }
  up(out = new THREE.Vector3()) { return out.set(0, 1, 0).applyQuaternion(this.quat); }
  right(out = new THREE.Vector3()) { return out.set(1, 0, 0).applyQuaternion(this.quat); }

  place(pos, dir, speed = 240) {
    this.pos.copy(pos);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, UP);
    this.quat.setFromRotationMatrix(m);
    this.speed = speed;
    this.rates.set(0, 0, 0);
    this.forward(this.vel).multiplyScalar(speed);
    this.trails.forEach(t => t.clear());
  }

  update(dt, time, camPos) {
    const i = this.input, ag = this.type.agility;
    this.forward(_f); this.up(_u); this.right(_r);
    // corner speed: too slow or too fast turns worse
    const eff = THREE.MathUtils.clamp(1.25 - Math.abs(this.speed - 230) / 520, 0.6, 1.15) * (i.brake ? 1.18 : 1);
    const want = _e.set(i.pitch * 1.25 * eff * ag, -i.yaw * 0.45 * ag, -i.roll * 3.1 * ag);
    if (i.assist) {
      if (Math.abs(i.roll) < 0.05 && Math.abs(i.pitch) < 0.05 && _u.y > -0.2) {
        want.z += THREE.MathUtils.clamp(_r.y * 1.6, -0.9, 0.9);      // level the wings
        want.x += THREE.MathUtils.clamp(-_f.y * 0.55, -0.3, 0.3);    // ease back to the horizon
      }
    }
    this.rates.x += (want.x - this.rates.x) * Math.min(1, dt * 4.5);
    this.rates.y += (want.y - this.rates.y) * Math.min(1, dt * 4);
    this.rates.z += (want.z - this.rates.z) * Math.min(1, dt * 6.5);
    _q.setFromEuler(new THREE.Euler(this.rates.x * dt, this.rates.y * dt, this.rates.z * dt, 'XYZ'));
    this.quat.multiply(_q);
    // banked turn: tilted lift pulls the nose around
    const bankTurn = THREE.MathUtils.clamp(_r.y, -1, 1) * 0.42 * (_u.y > 0 ? 1 : 0.4) * Math.sqrt(Math.max(0, 1 - _f.y * _f.y));
    _q.setFromAxisAngle(UP, bankTurn * dt);
    this.quat.premultiply(_q).normalize();

    const target = i.boost ? this.type.top : i.brake ? 135 : 160 + this.throttle * 130;
    this.speed += (target - this.speed) * dt * (i.boost ? 0.55 : i.brake ? 0.9 : 0.4);
    this.speed -= _f.y * 62 * dt;
    this.speed -= Math.abs(this.rates.x) * 16 * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, 110, this.type.top + 60);
    this.forward(_f);
    this.vel.lerp(_e.copy(_f).multiplyScalar(this.speed), Math.min(1, dt * 3.2));
    this.pos.addScaledVector(this.vel, dt);

    this.gees = 1 + Math.abs(this.rates.x) * this.speed / 38;
    this.burner += ((i.boost ? 1 : i.brake ? 0 : 0.18) - this.burner) * Math.min(1, dt * 5);
    this.flames.forEach(f => f.userData.set(this.burner, time));

    const vapour = THREE.MathUtils.clamp((this.gees - 3.2) / 4, 0, 1) + (Math.abs(this.rates.z) > 2.2 ? 0.25 : 0);
    this.obj.updateMatrixWorld(true);
    this.type.tips.forEach((t, k) => {
      const head = _e.set(t[0], t[1], t[2]).applyMatrix4(this.obj.matrixWorld);
      this.trails[k].update(dt, head, Math.min(1, vapour), camPos);
    });
  }

  /** Steer towards a world direction (used by the AI and the cinematic autopilot). */
  steer(dir, aggression = 1) {
    const local = _e.copy(dir).normalize().applyQuaternion(_q.copy(this.quat).invert());
    const i = this.input;
    const off = Math.acos(THREE.MathUtils.clamp(-local.z, -1, 1));
    this.up(_u); this.right(_r);
    if (off < 0.14) {
      i.roll = THREE.MathUtils.clamp(local.x * 3 + _r.y * 1.2, -1, 1);
      i.pitch = THREE.MathUtils.clamp(local.y * 6, -1, 1) * aggression;
      i.yaw = THREE.MathUtils.clamp(local.x * 5, -1, 1);
    } else {
      const roll = Math.atan2(local.x, local.y);
      i.roll = THREE.MathUtils.clamp(roll * 1.3, -1, 1) * aggression;
      i.pitch = Math.abs(roll) < 1.0 ? Math.min(1, off * 1.8) * aggression : 0.1;
      i.yaw = 0;
    }
  }

  setVisible(v) { this.obj.visible = v; }

  dispose() {
    this.scene.remove(this.obj);
    this.trails.forEach(t => t.dispose());
    this.flames.forEach(f => f.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }));
  }
}
