// Game loop, combat, cameras, input and cinematic post processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { World, SUN, uniforms, installAtmosphere, makeSky } from './world.js';
import { Effects, Ribbon } from './fx.js';
import { Jet, TYPES, loadModels } from './jet.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';

const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const rand = (a, b) => a + Math.random() * (b - a);
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio || 1, touch ? 1.25 : 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 1, 200000);
installAtmosphere(scene);

const sun = new THREE.DirectionalLight(0xffc48c, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 120 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target, new THREE.HemisphereLight(0x8fb0e8, 0x8a4a30, 0.75));

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: touch ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera));
// A single NaN or infinite pixel would be smeared by the bloom into a black screen.
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    float safe(float v){ return (isnan(v) || isinf(v)) ? 0.0 : clamp(v, 0.0, 64.0); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; gl_FragColor = vec4(safe(c.r), safe(c.g), safe(c.b), 1.0); }`,
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 1.15);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const film = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uBlur: { value: 0 }, uSunPos: { value: new THREE.Vector2(9, 9) },
    uFlare: { value: 0 }, uHurt: { value: 0 }, uAspect: { value: 1 }, uG: { value: 0 }, uFade: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uBlur, uFlare, uHurt, uAspect, uG, uFade; uniform vec2 uSunPos; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      // speed blur towards the edges and lens chromatic aberration
      vec3 col = vec3(0.0);
      float ab = 0.0022 * r2 * 4.0 + uBlur * 0.0015;
      float jitter = hash(vUv * 731.0 + uTime) - 0.5;
      for (int i = 0; i < 8; i++) {
        vec2 o = c * (1.0 - (float(i) + jitter) / 8.0 * uBlur * 0.055 * smoothstep(0.02, 0.3, r2));
        col.r += texture2D(tDiffuse, o * (1.0 + ab) + 0.5).r;
        col.g += texture2D(tDiffuse, o + 0.5).g;
        col.b += texture2D(tDiffuse, o * (1.0 - ab) + 0.5).b;
      }
      col /= 8.0;
      // teal and orange grade, gentle contrast
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 1.08);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.28);
      col *= mix(vec3(0.93, 1.0, 1.08), vec3(1.07, 1.0, 0.92), smoothstep(0.15, 0.75, l));
      // anamorphic lens flare
      if (uFlare > 0.0) {
        vec2 d = (vUv - uSunPos) * vec2(uAspect, 1.0);
        col += vec3(1.0, 0.62, 0.3) * uFlare * (0.14 / (1.0 + dot(d, d) * 55.0) + 0.16 * exp(-abs(d.y) * 130.0) * exp(-abs(d.x) * 2.2));
        for (int i = 1; i < 5; i++) {
          vec2 gp = mix(uSunPos, vec2(0.5), float(i) * 0.47);
          float gd = length((vUv - gp) * vec2(uAspect, 1.0));
          col += vec3(0.25, 0.45, 0.6) * uFlare * 0.035 * smoothstep(0.03 + float(i) * 0.012, 0.0, gd);
        }
      }
      col *= 1.0 - r2 * (0.62 + uG * 2.2);
      col = mix(col, vec3(0.5, 0.02, 0.0), uHurt * smoothstep(0.05, 0.45, r2));
      col += (hash(vUv * vec2(1917.0, 1091.0) + fract(uTime) * 7.0) - 0.5) * 0.035;
      gl_FragColor = vec4(col * uFade, 1.0);
    }`,
});
composer.addPass(film);

const hud = new Hud($('hud'));
const sound = new Sound();

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(innerWidth, innerHeight);
  film.uniforms.uAspect.value = camera.aspect;
  hud.resize();
}
addEventListener('resize', resize);

// ---------- state ----------
let world, models, fx;
let player = null;
const G = {
  state: 'loading', mode: 'combat', choice: 'f16', assist: true, camMode: 0, time: 0,
  enemies: [], bullets: [], missiles: [], flarePts: [],
  score: 0, wave: 0, ammo: 6, flares: 30, reload: 0, gunT: 0, flareT: 0,
  target: null, lock: 0, beepT: 0, message: '', messageT: 0, lowBonus: 1, lowT: 0,
  shake: 0, hitT: 0, hurt: 0, slow: 0, deadT: 0, waveT: 0, respawn: false, fade: 0,
};
let best = 0;
try { best = +localStorage.getItem('canyon-best') || 0; } catch { /* storage unavailable */ }
const say = (m, t = 2.5) => { G.message = m; G.messageT = t; };

// ---------- input ----------
const keys = new Set();
const pressed = new Set();
const stick = { x: 0, y: 0 };
const held = new Set();
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function setupTouch() {
  const pad = $('stick'), nub = $('nub');
  let id = null;
  const move = e => {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.75), y = (e.clientY - r.top - R) / (R * 0.75);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y;
    nub.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
  };
  pad.addEventListener('pointerdown', e => { id = e.pointerId; pad.setPointerCapture(id); move(e); });
  pad.addEventListener('pointermove', e => e.pointerId === id && move(e));
  const end = e => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; nub.style.transform = ''; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('[data-key]')) {
    const k = b.dataset.key;
    b.addEventListener('pointerdown', e => { e.preventDefault(); held.add(k); pressed.add(k); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => held.delete(k));
  }
}

let padPrev = [];
function readInput() {
  const k = c => keys.has(c) || held.has(c);
  const axis = (neg, pos) => (pos.some(k) ? 1 : 0) - (neg.some(k) ? 1 : 0);
  const i = {
    roll: axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']) + stick.x * Math.abs(stick.x),
    pitch: axis(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']) + stick.y * Math.abs(stick.y),
    yaw: axis(['KeyQ'], ['KeyE']),
    boost: k('ShiftLeft') || k('ShiftRight'),
    brake: k('KeyX') || k('ControlLeft'),
    fire: k('Space'),
  };
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (gp) {
    const dz = v => Math.abs(v) < 0.12 ? 0 : v;
    i.roll += dz(gp.axes[0] || 0); i.pitch += dz(gp.axes[1] || 0); i.yaw += dz(gp.axes[2] || 0);
    const b = n => gp.buttons[n]?.pressed;
    i.boost ||= b(7); i.brake ||= b(6); i.fire ||= b(0);
    [[1, 'KeyF'], [2, 'KeyG'], [3, 'KeyC'], [9, 'KeyP']].forEach(([n, code]) => { if (b(n) && !padPrev[n]) pressed.add(code); });
    padPrev = gp.buttons.map(x => x.pressed);
  }
  i.roll = clamp(i.roll, -1, 1); i.pitch = clamp(i.pitch, -1, 1);
  return i;
}

// ---------- spawning ----------
function riverFrame(t) {
  const r = world.river, n = r.length;
  const i = clamp(Math.floor(t), 0, n - 2), f = clamp(t - i, 0, 1);
  const p = r[i].clone().lerp(r[i + 1], f);
  const dir = r[Math.min(i + 4, n - 1)].clone().sub(r[Math.max(i - 1, 0)]).setY(0).normalize();
  return { p, dir };
}

function safeAltitude(x, z, dir, clearance) {
  let h = world.height(x, z);
  for (let d = 200; d <= 1400; d += 200) h = Math.max(h, world.height(x + dir.x * d, z + dir.z * d));
  return h + clearance;
}

function spawnPlayer() {
  player?.dispose();
  player = new Jet(scene, models, G.choice, 0);
  const { p, dir } = riverFrame(world.river.length * 0.22);
  p.y += 480;
  player.place(p, dir, 230);
  G.camPos.copy(p).addScaledVector(dir, -30).y += 8;
  G.camUp.set(0, 1, 0);
}

function clearCombat() {
  G.enemies.forEach(e => e.dispose());
  G.missiles.forEach(m => m.dispose());
  G.enemies = []; G.missiles = []; G.bullets = []; G.flarePts = [];
  fx.clear();
  G.target = null; G.lock = 0;
}

function spawnWave() {
  G.wave++;
  const n = Math.min(1 + G.wave, 6);
  player.forward(tmpF).setY(0).normalize();
  for (let i = 0; i < n; i++) {
    const e = new Jet(scene, models, 'su57', 1);
    const a = Math.atan2(tmpF.z, tmpF.x) + rand(-0.6, 0.6);
    const d = rand(1800, 3200) + i * 250;
    const p = V(player.pos.x + Math.cos(a) * d, 0, player.pos.z + Math.sin(a) * d);
    p.x = clamp(p.x, -world.half * 0.8, world.half * 0.8); p.z = clamp(p.z, -world.half * 0.8, world.half * 0.8);
    const dir = player.pos.clone().sub(p).setY(0).normalize();
    p.y = Math.max(safeAltitude(p.x, p.z, dir, 250), player.pos.y + rand(-100, 300));
    e.place(p, dir, 210);
    e.health = 60;
    e.ai = { fireT: rand(3, 7), gunT: 0, evade: 0, offset: V(rand(-150, 150), rand(-60, 120), rand(-150, 150)) };
    G.enemies.push(e);
  }
  G.ammo = 6; G.flares = 30;
  say(`גל ${G.wave} — ${n} מטוסי אויב`, 3.5);
}

// ---------- weapons ----------
const FRIEND = new THREE.Color(7, 4.2, 1.2), FOE = new THREE.Color(7, 0.9, 0.5);
function shoot(jet, spread) {
  jet.forward(tmpF);
  const pos = jet.pos.clone().addScaledVector(tmpF, 9);
  const vel = tmpF.clone().multiplyScalar(1050).add(V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread));
  G.bullets.push({ pos, vel, age: 0, team: jet.team, color: jet.team ? FOE : FRIEND });
}

const missileGeo = (() => {
  const body = new THREE.CylinderGeometry(0.13, 0.13, 3, 8); body.rotateX(Math.PI / 2);
  return body;
})();
const missileMat = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.4, metalness: 0.4 });

function launchMissile(owner, target) {
  const mesh = new THREE.Mesh(missileGeo, missileMat);
  const pos = owner.pos.clone().addScaledVector(owner.up(tmpU), -1.8).addScaledVector(owner.right(tmpR), (G.ammo % 2 ? 1 : -1) * 3);
  const dir = owner.forward(V());
  const trail = new Ribbon(scene, 150, 0.55, 0.6, [0.82, 0.78, 0.76], 2.4);
  scene.add(mesh);
  const m = {
    mesh, pos, dir, target, team: owner.team, age: 0, speed: owner.speed + 60, trail, dead: false, fade: 0,
    dispose() { scene.remove(mesh); trail.dispose(); },
  };
  mesh.position.copy(pos);
  G.missiles.push(m);
  sound.missile();
}

function damage(jet, amount) {
  if (!jet.alive) return;
  jet.health -= jet === player && touch ? amount * 0.65 : amount;
  if (jet !== player) G.hitT = 0.18;
  if (jet === player) {
    G.hurt = 0.75; G.shake = Math.max(G.shake, 0.7); sound.hit();
  }
  if (jet.health <= 0) destroy(jet);
}

function destroy(jet) {
  jet.alive = false;
  jet.setVisible(false);
  fx.explosion(jet.pos.clone(), jet === player ? 1.4 : 1.15, jet.vel);
  sound.explosion(jet.pos.distanceTo(camera.position));
  G.shake = Math.max(G.shake, clamp(300 / jet.pos.distanceTo(camera.position), 0, 1.2));
  if (jet === player) {
    G.state = 'dead'; G.deadT = 0;
  } else {
    G.score += 500 * G.wave;
    G.slow = 0.7;
    say('פגיעה! מטוס אויב הופל', 2);
  }
}

function updateWeapons(dt, input) {
  G.gunT -= dt; G.flareT -= dt; G.reload += dt;
  if (G.ammo < 6 && G.reload > 7) { G.ammo++; G.reload = 0; }
  // on touch screens the cannon fires by itself when the lead point is in the sight
  let auto = false;
  if (touch) {
    player.forward(tmpF);
    auto = G.enemies.some(e => {
      if (!e.alive) return false;
      const d = e.pos.distanceTo(player.pos);
      return d < 1100 && tmpV.copy(e.pos).addScaledVector(e.vel, d / 1050).sub(player.pos).normalize().dot(tmpF) > 0.9993;
    });
  }
  G.hitT -= dt;
  if ((input.fire || auto) && G.gunT <= 0) { shoot(player, 6); G.gunT = 0.065; sound.gun(); G.shake = Math.max(G.shake, 0.12); }

  // missile seeker: the enemy closest to the nose
  player.forward(tmpF);
  let pick = null, bestDot = touch ? 0.8 : 0.86;
  for (const e of G.enemies) {
    if (!e.alive) continue;
    tmpV.subVectors(e.pos, player.pos);
    const d = tmpV.length(), dot = tmpV.divideScalar(d).dot(tmpF);
    if (d < 4500 && dot > bestDot) { bestDot = dot; pick = e; }
  }
  if (pick !== G.target) { G.target = pick; G.lock = 0; }
  if (G.target) {
    const before = G.lock;
    G.lock = Math.min(1, G.lock + dt / (touch ? 0.75 : 1.1));
    G.beepT -= dt;
    if (G.lock < 1 && G.beepT <= 0) { sound.tone(900, 0.06, 0.05); G.beepT = 0.18; }
    if (before < 1 && G.lock >= 1) sound.tone(1500, 0.3, 0.07);
  }
  if (pressed.has('KeyF') || pressed.has('Enter')) {
    if (G.ammo > 0) {
      launchMissile(player, G.lock >= 1 ? G.target : null);
      G.ammo--; G.reload = 0;
    } else say('אין טילים — טוען מחדש', 1.2);
  }
  if (pressed.has('KeyG') && G.flares > 0 && G.flareT <= 0) {
    G.flareT = 0.6;
    G.flares -= 6;
    sound.flare();
    player.up(tmpU); player.right(tmpR);
    for (let i = 0; i < 6; i++) {
      const vel = player.vel.clone().multiplyScalar(0.55).addScaledVector(tmpU, -35).addScaledVector(tmpR, (i - 2.5) * 16);
      G.flarePts.push({ pos: player.pos.clone(), vel, age: 0 });
    }
  }
}

function updateProjectiles(dt) {
  const jets = [player, ...G.enemies];
  G.bullets = G.bullets.filter(b => {
    b.age += dt;
    const step = tmpV.copy(b.vel).multiplyScalar(dt);
    const len = step.length();
    // swept hit test so fast rounds cannot tunnel through a jet
    for (const j of jets) {
      if (!j.alive || j.team === b.team) continue;
      tmpR.subVectors(j.pos, b.pos);
      const t = clamp(tmpR.dot(step) / (len * len || 1), 0, 1);
      if (tmpR.addScaledVector(step, -t).lengthSq() < (j === player ? 8 * 8 : 13 * 13)) {
        damage(j, j === player ? 2.5 : 6);
        fx.fire.emit({ pos: j.pos, size: 6, grow: 8, life: 0.2, color: [6, 3, 1] });
        return false;
      }
    }
    b.pos.add(step);
    b.vel.y -= 9 * dt;
    if (b.pos.y < world.height(b.pos.x, b.pos.z)) {
      if (world.isWater(b.pos.x, b.pos.z)) fx.smoke.emit({ pos: b.pos, vel: V(0, 25, 0), gravity: 40, size: 2, grow: 8, life: 0.8, color: [0.7, 0.75, 0.8] });
      else fx.smoke.emit({ pos: b.pos, vel: V(0, 8, 0), size: 3, grow: 14, life: 1.4, color: [0.35, 0.18, 0.1], alpha: 0.7 });
      return false;
    }
    return b.age < 1.7;
  });

  G.missiles = G.missiles.filter(m => {
    if (m.dead) {
      m.fade += dt;
      m.trail.update(dt, null, 0, camera.position);
      if (m.fade > 2.5) { m.dispose(); return false; }
      return true;
    }
    m.age += dt;
    m.speed = Math.min(m.speed + 420 * dt, m.team ? 470 : 720);
    // flares can steal the seeker
    if (m.target === player) {
      const f = G.flarePts.find(f => f.age > 0.15 && f.pos.distanceTo(m.pos) < 650);
      if (f && Math.random() < dt * 4) m.target = f;
    }
    if (m.target && (m.target.alive ?? m.target.age < 3.5) && m.age > 0.25) {
      const tv = m.target.vel;
      const d = m.target.pos.distanceTo(m.pos);
      tmpV.copy(m.target.pos).addScaledVector(tv, d / m.speed * 0.8).sub(m.pos).normalize();
      const turn = (m.team ? 1.15 : 2.6) * dt;
      const ang = m.dir.angleTo(tmpV);
      if (ang > 1.9) m.target = null;
      else m.dir.lerp(tmpV, Math.min(1, turn / (ang || 1))).normalize();
    }
    const step = tmpV.copy(m.dir).multiplyScalar(m.speed * dt);
    const len = step.length();
    let boom = false;
    for (const j of jets) {
      if (!j.alive || j.team === m.team) continue;
      tmpR.subVectors(j.pos, m.pos);
      const t = clamp(tmpR.dot(step) / (len * len || 1), 0, 1);
      if (tmpR.addScaledVector(step, -t).length() < 20) { damage(j, j === player ? 34 : 100); boom = true; break; }
    }
    m.pos.add(step);
    const ground = world.height(m.pos.x, m.pos.z);
    if (!boom && (m.pos.y < ground || m.age > 8)) boom = true;
    if (!boom && m.target && m.target.alive === undefined && m.pos.distanceTo(m.target.pos) < 25) boom = true;
    m.mesh.position.copy(m.pos);
    m.mesh.quaternion.setFromUnitVectors(tmpU.set(0, 0, 1), m.dir);
    const tail = tmpR.copy(m.pos).addScaledVector(m.dir, -2);
    m.trail.update(dt, tail, 1, camera.position);
    fx.fire.emit({ pos: tail, size: 3.5, life: 0.07, color: [8, 4, 1.5] });
    if (boom) {
      fx.explosion(m.pos.clone(), 0.55);
      sound.explosion(m.pos.distanceTo(camera.position));
      scene.remove(m.mesh);
      m.dead = true;
    }
    return true;
  });

  G.flarePts = G.flarePts.filter(f => {
    f.age += dt;
    f.vel.multiplyScalar(Math.exp(-1.3 * dt)); f.vel.y -= 30 * dt;
    f.pos.addScaledVector(f.vel, dt);
    fx.fire.emit({ pos: f.pos, size: 5, life: 0.12, color: [12, 8, 4] });
    fx.smoke.emit({ pos: f.pos, size: 2, grow: 9, life: 1.6, color: [0.8, 0.78, 0.75], alpha: 0.4 });
    return f.age < 3.5;
  });
}

// ---------- enemy pilots ----------
function updateEnemies(dt) {
  for (const e of G.enemies) {
    if (!e.alive) continue;
    const ai = e.ai;
    const to = player.pos.clone().sub(e.pos);
    const dist = to.length();
    const hunted = G.target === e && G.lock >= 1;
    ai.evade -= dt;
    if ((hunted && Math.random() < dt * 0.5) || dist < 220) {
      ai.evade = rand(1.2, 2.5);
      ai.offset.set(rand(-1, 1), rand(0, 0.8), rand(-1, 1)).normalize();
    }
    const want = ai.evade > 0 ? ai.offset.clone().add(e.forward(tmpF).multiplyScalar(0.6))
      : to.clone().addScaledVector(player.vel, dist / 900);
    want.normalize();
    // terrain avoidance overrides everything
    e.forward(tmpF);
    let danger = 0;
    for (const t of [0.8, 1.8, 3.2, 4.5]) {
      tmpV.copy(e.pos).addScaledVector(tmpF, e.speed * t);
      danger = Math.max(danger, world.height(tmpV.x, tmpV.z) + 170 - tmpV.y);
    }
    if (e.pos.y - world.height(e.pos.x, e.pos.z) < 150) danger = Math.max(danger, 200);
    if (danger > 0) { want.y += 0.5 + danger / 150; want.normalize(); }
    if (Math.abs(e.pos.x) > world.half * 0.92 || Math.abs(e.pos.z) > world.half * 0.92) want.set(-e.pos.x, 2200 - e.pos.y, -e.pos.z).normalize();
    e.steer(want, danger > 0 ? 1 : 0.55 + Math.min(G.wave, 5) * 0.08);
    e.input.boost = dist > 1800;
    e.input.brake = dist < 500 && to.dot(tmpF) > 0;
    e.update(dt, G.time, camera.position);

    const aim = to.normalize().dot(e.forward(tmpF));
    ai.fireT -= dt; ai.gunT -= dt;
    if (G.state === 'play' && aim > 0.992 && dist < 900 && ai.gunT <= 0) { shoot(e, 14); ai.gunT = 0.14; }
    const incoming = G.missiles.filter(m => !m.dead && m.team === 1).length;
    if (G.state === 'play' && aim > 0.93 && dist > 600 && dist < 2800 && ai.fireT <= 0 && incoming < 1 + (G.wave > 3)) {
      launchMissile(e, player);
      ai.fireT = rand(11, 18) - Math.min(G.wave, 6);
    }
    if (e.pos.y < world.height(e.pos.x, e.pos.z) + 3) destroy(e);
    if (e.health < 35 && Math.random() < dt * 30) fx.smoke.emit({ pos: e.pos, size: 4, grow: 20, life: 2.2, color: [0.04, 0.035, 0.03], alpha: 0.6 });
    if (dist < 14 && player.alive) { destroy(e); damage(player, 60); }
  }
}

// ---------- cameras ----------
const tmpF = V(), tmpU = V(), tmpR = V(), tmpV = V();
G.camPos = V(); G.camUp = V(0, 1, 0);
const cine = { t: 0, shot: -1, anchor: V(), side: 1 };

function keepAboveGround(p, margin = 4) {
  p.y = Math.max(p.y, world.height(p.x, p.z) + margin);
}

function setFov(f, dt) {
  camera.fov += (f - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
}

function cinematicCamera(dt, jet) {
  cine.t -= dt;
  jet.forward(tmpF); jet.right(tmpR);
  if (cine.t <= 0) {
    cine.shot = (cine.shot + 1) % 5; cine.t = 6; cine.side = Math.random() < 0.5 ? -1 : 1;
    cine.anchor.copy(jet.pos).addScaledVector(tmpF, 330).addScaledVector(tmpR, cine.side * 30);
    cine.anchor.y += rand(-14, 22);
    keepAboveGround(cine.anchor, 12);
    G.fade = 0;
  }
  const k = 1 - cine.t / 6, p = camera.position;
  camera.up.copy(UP);
  let fov = 50;
  const flat = tmpV.copy(tmpF).setY(0).normalize();
  const side = V(-flat.z, 0, flat.x).multiplyScalar(cine.side);
  switch (cine.shot) {
    case 0: p.copy(jet.pos).addScaledVector(side, 24 + k * 6).addScaledVector(flat, 14 - k * 22).add(V(0, 3, 0)); fov = 46; break;
    case 1: p.copy(cine.anchor); fov = clamp(6000 / p.distanceTo(jet.pos), 14, 62); break;
    case 2: p.copy(jet.pos).addScaledVector(flat, -52 + k * 12).addScaledVector(side, 9).add(V(0, 11, 0)); fov = 58; break;
    case 3: p.copy(jet.pos).addScaledVector(flat, 34 - k * 6).addScaledVector(side, 12).add(V(0, -2, 0)); fov = 44; break;
    default: p.copy(jet.pos).addScaledVector(flat, -120 - k * 160).addScaledVector(side, 70).add(V(0, 70 + k * 80, 0)); fov = 52;
  }
  keepAboveGround(p, 25);
  // if a ridge hides the jet, climb until it is in sight again
  for (let n = 0; n < 6; n++) {
    let blocked = false;
    for (let t = 0.1; t < 0.95 && !blocked; t += 0.08) {
      tmpU.lerpVectors(p, jet.pos, t);
      blocked = tmpU.y < world.height(tmpU.x, tmpU.z) + 2;
    }
    if (!blocked) break;
    p.y += 35;
  }
  camera.lookAt(jet.pos);
  camera.fov = fov; camera.updateProjectionMatrix();
}

function chaseCamera(dt) {
  const mode = G.camMode;
  player.forward(tmpF); player.up(tmpU);
  player.setVisible(player.alive && mode !== 1);
  if (mode === 1) { // cockpit
    camera.position.copy(player.pos).addScaledVector(tmpF, 4.5).addScaledVector(tmpU, 1.2);
    camera.quaternion.copy(player.quat);
    setFov(player.input.boost ? 86 : 76, dt);
  } else if (mode === 2) {
    cinematicCamera(dt, player);
  } else {
    // spring the camera behind the jet, rolling partially with it
    G.camUp.lerp(tmpV.copy(UP).lerp(tmpU, 0.82).normalize(), Math.min(1, dt * 4)).normalize();
    const want = player.pos.clone().addScaledVector(tmpF, -(26 + player.burner * 6)).addScaledVector(G.camUp, 6.5);
    G.camPos.addScaledVector(player.vel, dt);
    G.camPos.lerp(want, 1 - Math.exp(-dt * 6.5));
    keepAboveGround(G.camPos, 5);
    camera.position.copy(G.camPos);
    camera.up.copy(G.camUp);
    camera.lookAt(tmpV.copy(player.pos).addScaledVector(tmpF, 55).addScaledVector(G.camUp, 2));
    setFov((camera.aspect < 1 ? 82 : 62) + player.burner * 13, dt);
  }
}

// ---------- flight of the player ----------
function updatePlayer(dt, input) {
  Object.assign(player.input, input, { assist: G.assist });
  // stay inside the mapped region
  const edge = world.half * 0.95;
  if (Math.abs(player.pos.x) > edge || Math.abs(player.pos.z) > edge) {
    const home = V(-player.pos.x, 2500 - player.pos.y, -player.pos.z).normalize();
    player.steer(home, 0.8);
    say('חוזר לאזור המשימה', 0.5);
  }
  if (player.pos.y > 4800 && player.forward(tmpF).y > 0) { player.input.pitch = 0; player.steer(tmpF.setY(-0.2).normalize(), 0.6); say('תקרת טיסה', 0.5); }
  player.update(dt, G.time, camera.position);

  const ground = world.height(player.pos.x, player.pos.z);
  player.forward(tmpF); player.right(tmpR);
  let hit = player.pos.y < ground + 3;
  for (const [f, r] of [[7, 0], [0, 6], [0, -6]]) {
    tmpV.copy(player.pos).addScaledVector(tmpF, f).addScaledVector(tmpR, r);
    if (tmpV.y < world.height(tmpV.x, tmpV.z) + 0.5) hit = true;
  }
  if (hit) {
    if (world.isWater(player.pos.x, player.pos.z)) fx.splash(player.pos.clone());
    player.health = 0;
    destroy(player);
    return;
  }
  // canyon run bonus: low and fast below the rim
  const agl = player.pos.y - ground;
  if (agl < 140 && player.pos.y < 1900) {
    G.lowT += dt;
    G.lowBonus = Math.min(8, 1 + Math.floor(G.lowT / 2.5) + (agl < 50 ? 1 : 0));
    if (G.lowBonus > 1) G.scoreFrac = (G.scoreFrac || 0) + dt * 25 * G.lowBonus;
    if (G.scoreFrac >= 1) { G.score += Math.floor(G.scoreFrac); G.scoreFrac %= 1; }
    if (agl < 70) G.shake = Math.max(G.shake, 0.16);
  } else { G.lowT = 0; G.lowBonus = 1; }
}

function pullUpWarning() {
  player.forward(tmpF);
  for (let t = 0.4; t <= 2.6; t += 0.3) {
    tmpV.copy(player.pos).addScaledVector(player.vel, t);
    if (tmpV.y < world.height(tmpV.x, tmpV.z) + 8) return true;
  }
  return false;
}

// ---------- menu / flow ----------
let demo = null, demoT = 6;
function startDemo() {
  demo?.dispose();
  demo = new Jet(scene, models, G.choice, 0);
  demoT = 6;
  const { p, dir } = riverFrame(demoT);
  p.y += 330;
  demo.place(p, dir, 210);
}

function updateDemo(dt) {
  // autopilot following the Colorado river
  let bestI = demoT, bestD = 1e18;
  for (let i = Math.max(0, demoT - 2); i < Math.min(world.river.length - 1, demoT + 10); i++) {
    const d = (world.river[i].x - demo.pos.x) ** 2 + (world.river[i].z - demo.pos.z) ** 2;
    if (d < bestD) { bestD = d; bestI = i; }
  }
  demoT = bestI;
  if (demoT > world.river.length - 14) { startDemo(); cine.t = 0; return; }
  const look = world.river[Math.min(world.river.length - 1, demoT + 5)].clone();
  look.y = Math.max(look.y + 330, safeAltitude(demo.pos.x, demo.pos.z, demo.forward(tmpF), 130));
  demo.steer(look.sub(demo.pos).normalize(), 0.6);
  demo.input.boost = true;
  demo.input.assist = false;
  demo.speed = Math.min(demo.speed, 240);
  demo.update(dt, G.time, camera.position);
  keepAboveGround(demo.pos, 60);
}

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  document.body.classList.toggle('playing', !id);
}

function toMenu() {
  G.state = 'menu';
  if (player) { player.dispose(); player = null; }
  clearCombat();
  hud.clear();
  startDemo();
  cine.t = 0;
  $('best').textContent = best ? `שיא אישי: ${best}` : '';
  show('menu');
}

function startGame(mode) {
  sound.start();
  G.mode = mode; G.state = 'play';
  G.score = 0; G.wave = 0; G.ammo = 6; G.flares = 30; G.reload = 0; G.lowT = 0; G.slow = 0; G.hurt = 0; G.waveT = 0; G.fade = 0; G.camMode = 0; G.scoreFrac = 0;
  demo?.dispose(); demo = null;
  clearCombat();
  spawnPlayer();
  show(null);
  if (mode === 'combat') G.waveT = 3, say('המריאו. עקבו אחרי הנהר.', 3);
  else say('טיסה חופשית — חקרו את הקניון', 3);
}

function gameOver() {
  G.state = 'over';
  if (G.score > best) { best = G.score; try { localStorage.setItem('canyon-best', best); } catch { /* storage unavailable */ } }
  $('final').textContent = `ניקוד: ${G.score}   ·   שיא: ${best}`;
  $('overTitle').textContent = 'המטוס אבד';
  hud.clear();
  show('over');
}

function togglePause(force) {
  if (G.state === 'play' && force !== false) { G.state = 'pause'; sound.suspend(); show('pause'); }
  else if (G.state === 'pause') { G.state = 'play'; sound.resume(); show(null); }
}
addEventListener('visibilitychange', () => document.hidden && togglePause(true));

// ---------- main loop ----------
const clock = new THREE.Clock();
let fpsT = 0, fpsN = 0, lightK = 1;

function frame() {
  const real = Math.min(clock.getDelta(), 0.05);
  if (pressed.has('KeyP') || pressed.has('Escape')) togglePause();
  if (pressed.has('KeyM')) sound.setMuted(!sound.muted);
  if (G.state === 'pause') { pressed.clear(); return; }

  G.slow = Math.max(0, G.slow - real);
  const dt = real * (G.slow > 0 ? 0.4 : 1);
  G.time += dt;
  uniforms.uTime.value = G.time;
  G.messageT -= real;
  G.shake *= Math.exp(-4 * real);
  G.hurt *= Math.exp(-2.5 * real);
  G.fade = Math.min(1, G.fade + real * 2);

  let focus = player || demo;
  if (G.state === 'menu') {
    updateDemo(dt);
    focus = demo;
    cinematicCamera(dt, demo);
  } else {
    const input = readInput();
    if (G.state === 'play') {
      if (pressed.has('KeyC')) { G.camMode = (G.camMode + 1) % 3; cine.t = 0; G.camPos.copy(player.pos); }
      updatePlayer(dt, input);
      if (G.mode === 'combat' && player.alive) {
        updateWeapons(dt, input);
        if (!G.enemies.some(e => e.alive)) {
          if (G.waveT <= 0) { G.waveT = 4; if (G.wave) { G.score += 1000 * G.wave; say(`גל ${G.wave} הושמד! +${1000 * G.wave}`, 3); player.health = Math.min(100, player.health + 40); } }
          G.waveT -= dt;
          if (G.waveT <= 0) { G.enemies.forEach(e => e.dispose()); G.enemies = []; spawnWave(); }
        }
      }
      chaseCamera(dt);
    } else {
      G.deadT += real;
      camera.position.addScaledVector(tmpV.subVectors(player.pos, camera.position).normalize(), dt * 14);
      camera.position.y += dt * 9;
      keepAboveGround(camera.position, 20);
      camera.up.copy(UP);
      camera.lookAt(player.pos);
      if (Math.random() < dt * 30 && G.deadT < 3) fx.smoke.emit({ pos: player.pos, vel: V(rand(-6, 6), rand(8, 20), rand(-6, 6)), size: 8, grow: 40, life: 4, color: [0.03, 0.025, 0.025], alpha: 0.7 });
      if (G.state === 'dead' && G.deadT > 3.2) gameOver();
    }
    updateEnemies(dt);
    updateProjectiles(dt);
    focus = player;
  }
  fx.update(dt);
  fx.drawTracers(G.bullets);

  // camera shake
  if (G.shake > 0.01) {
    const s = G.shake * 0.012;
    camera.rotateX(rand(-s, s)); camera.rotateY(rand(-s, s)); camera.rotateZ(rand(-s, s));
  }

  // the jet darkens when it flies into the shadow of the walls
  lightK += ((focus.alive ? world.sunlight(focus.pos) : 1) - lightK) * Math.min(1, real * 4);
  sun.intensity = 0.25 + 3.4 * lightK;
  sun.position.copy(focus.pos).addScaledVector(SUN, 60);
  sun.target.position.copy(focus.pos);

  world.update(camera, touch ? 0.6 : 1);

  // sun flare when the disk is visible
  tmpV.copy(camera.position).addScaledVector(SUN, 1000).project(camera);
  camera.getWorldDirection(tmpF);
  const facing = tmpF.dot(SUN);
  film.uniforms.uSunPos.value.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);
  const flareWant = facing > 0.3 && world.sunlight(camera.position) ? clamp((facing - 0.3) * 1.8, 0, 1) : 0;
  film.uniforms.uFlare.value += (flareWant - film.uniforms.uFlare.value) * Math.min(1, real * 8);
  film.uniforms.uTime.value = G.time % 100;
  film.uniforms.uBlur.value = G.state === 'play' && G.camMode !== 2 ? clamp(player.burner * (player.speed - 200) / 200, 0, 1) : 0;
  film.uniforms.uHurt.value = G.hurt;
  film.uniforms.uG.value = G.state === 'play' ? clamp((player.gees - 6) / 14, 0, 0.3) : 0;
  film.uniforms.uFade.value = G.fade;
  document.body.classList.toggle('cine', G.state === 'menu' || G.slow > 0 || (G.state === 'play' && G.camMode === 2) || G.state === 'dead');

  composer.render(real);
  watchdog(real);

  if (G.state === 'play') {
    hud.draw({
      player, camera, enemies: G.enemies, missiles: G.missiles.filter(m => !m.dead), target: G.target, lock: G.lock,
      ammo: G.ammo, flares: G.flares, score: G.score, wave: G.wave, mode: G.mode, touch, time: performance.now() / 1000,
      hit: G.hitT > 0, ground: world.height(player.pos.x, player.pos.z), lowBonus: G.lowBonus, message: G.message, messageT: G.messageT,
      incoming: G.missiles.some(m => !m.dead && m.target === player), pullUp: pullUpWarning(),
    });
    if (G.missiles.some(m => !m.dead && m.target === player) && (G.time * 6 | 0) % 2 && G.beepT <= 0) { sound.tone(620, 0.09, 0.09); G.beepT = 0.22; }
    G.beepT -= real;
  } else hud.clear();

  sound.update({
    speed: focus.speed, burner: focus.burner, inCockpit: G.camMode === 1, alive: focus.alive,
    combat: G.state === 'play' && G.enemies.some(e => e.alive),
  });
  pressed.clear();

  // keep the frame rate playable by scaling resolution
  fpsT += real; fpsN++;
  if (fpsT > 2.5) {
    const fps = fpsN / fpsT;
    const next = fps < 40 ? Math.max(0.6, pixelRatio - 0.2) : fps > 57 ? Math.min(Math.min(devicePixelRatio || 1, touch ? 1.5 : 1.75), pixelRatio + 0.1) : pixelRatio;
    if (Math.abs(next - pixelRatio) > 0.05 && !window.__noScale) { pixelRatio = next; resize(); }
    fpsT = 0; fpsN = 0;
  }
}

// ---------- black screen watchdog ----------
let watchT = 0, blackCount = 0;
const probe = new Uint8Array(4);
function watchdog(dt) {
  watchT += dt;
  if (watchT < 0.7 || G.fade < 0.9 || (G.state !== 'play' && G.state !== 'menu')) return;
  watchT = 0;
  const gl = renderer.getContext();
  renderer.setRenderTarget(null);
  const black = [[0.25, 0.35], [0.5, 0.6], [0.75, 0.35], [0.2, 0.75], [0.8, 0.75]].every(([x, y]) => {
    gl.readPixels(x * gl.drawingBufferWidth | 0, y * gl.drawingBufferHeight | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
    return Math.max(probe[0], probe[1], probe[2]) < 10;
  });
  blackCount = black ? blackCount + 1 : 0;
  if (blackCount < 2) return;
  blackCount = 0;
  if (bloom.enabled) bloom.enabled = false;
  else film.enabled = false;
  console.warn('black frame detected, post effects reduced');
}

// ---------- boot ----------
async function boot() {
  const bar = $('bar');
  const progress = p => { bar.style.width = `${Math.round(p * 100)}%`; };
  try {
    world = await World.load(scene, progress);
    models = await loadModels(p => progress(0.5 + p * 0.45));
  } catch (e) {
    console.error(e);
    $('loadText').textContent = `שגיאה בטעינה: ${e.message}. יש להריץ דרך שרת (ראו README).`;
    return;
  }
  fx = new Effects(scene);

  // reflections on the airframes come from the same sky
  const envScene = new THREE.Scene();
  const envSky = makeSky(); envSky.material.uniforms.uRad = { value: 0.15 };
  envScene.add(envSky);
  const ground = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.09, 0.045), side: THREE.BackSide }));
  envScene.add(ground);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0, 1, 2000).texture;

  if (touch) { document.body.classList.add('touch'); }
  setupTouch();
  $('btnCombat').onclick = () => startGame('combat');
  $('btnFree').onclick = () => startGame('free');
  $('btnAgain').onclick = () => startGame(G.mode);
  $('btnMenu').onclick = toMenu;
  $('btnResume').onclick = () => togglePause(false);
  $('btnQuit').onclick = toMenu;
  $('btnPause').onclick = () => togglePause(true);
  $('assist').onchange = e => { G.assist = e.target.checked; };
  for (const b of document.querySelectorAll('[data-jet]')) b.onclick = () => {
    G.choice = b.dataset.jet;
    document.querySelectorAll('[data-jet]').forEach(x => x.classList.toggle('on', x === b));
    startDemo(); cine.t = 0;
  };
  resize();
  progress(1);
  toMenu();
  renderer.setAnimationLoop(frame);
  window.__game = { G, world, camera, fx, spawnWave, launchMissile, get models() { return models; }, get player() { return player; }, startGame, togglePause, setCam: m => { G.camMode = m; } };
}
boot();
