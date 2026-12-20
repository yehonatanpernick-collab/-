// Procedural 3D drone (three.js), studio-lit on white. Used by the hero, the exploded view and the
// damage map. Every part belongs to a zone so the diagnosis can light it up.
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const BLUE = new THREE.Color('#0071e3');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

function materials() {
  const shell = new THREE.MeshPhysicalMaterial({ color: '#46474b', roughness: 0.48, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.45 });
  return {
    shell,
    cover: new THREE.MeshPhysicalMaterial({ color: '#2b2c2f', roughness: 0.38, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
    arm: new THREE.MeshPhysicalMaterial({ color: '#333438', roughness: 0.55, metalness: 0.05 }),
    motor: new THREE.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.32, metalness: 0.75 }),
    motorCap: new THREE.MeshStandardMaterial({ color: '#8e8e93', roughness: 0.25, metalness: 0.95 }),
    prop: new THREE.MeshPhysicalMaterial({ color: '#2a2a2c', roughness: 0.42, metalness: 0.0, clearcoat: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#050507', roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 }),
    ring: new THREE.MeshStandardMaterial({ color: '#c7c7cc', roughness: 0.2, metalness: 1 }),
    battery: new THREE.MeshPhysicalMaterial({ color: '#46474b', roughness: 0.5, metalness: 0.05, clearcoat: 0.2 }),
    led: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.2 }),
  };
}

function bladeGeometry() {
  // A tapered, slightly curved blade outline, extruded very thin.
  const s = new THREE.Shape();
  s.moveTo(0, -0.025);
  s.bezierCurveTo(0.12, -0.05, 0.36, -0.045, 0.5, -0.012);
  s.quadraticCurveTo(0.53, 0, 0.5, 0.014);
  s.bezierCurveTo(0.36, 0.03, 0.12, 0.035, 0, 0.025);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 16 });
  g.rotateX(-Math.PI / 2);
  return g;
}

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.30)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function buildDrone() {
  const m = materials();
  const root = new THREE.Group();
  const parts = []; // { group, zone, dir: Vector3 }
  const add = (zone, dir, ...meshes) => {
    const group = new THREE.Group();
    meshes.forEach((mesh) => group.add(mesh));
    group.userData.base = group.position.clone();
    root.add(group);
    parts.push({ group, zone, dir: new THREE.Vector3(...dir) });
    return group;
  };
  const mesh = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, mat.clone());
    o.position.set(...pos); o.rotation.set(...rot);
    return o;
  };

  // Body, top cover and front sensors.
  const body = mesh(new RoundedBoxGeometry(0.78, 0.3, 1.5, 6, 0.13), m.shell);
  const cover = mesh(new RoundedBoxGeometry(0.7, 0.07, 0.95, 4, 0.03), m.cover, [0, 0.165, 0.18]);
  const eyeGeo = new RoundedBoxGeometry(0.12, 0.07, 0.02, 3, 0.02);
  const eyeL = mesh(eyeGeo, m.glass, [-0.17, 0.05, 0.752]);
  const eyeR = mesh(eyeGeo, m.glass, [0.17, 0.05, 0.752]);
  add('body', [0, 0, 0], body, cover, eyeL, eyeR);

  // Battery slides in from the back, with its LED strip.
  const battery = mesh(new RoundedBoxGeometry(0.62, 0.12, 0.6, 4, 0.04), m.battery, [0, 0.13, -0.5]);
  const leds = [-0.09, -0.03, 0.03, 0.09].map((x) => mesh(new THREE.BoxGeometry(0.035, 0.012, 0.012), m.led, [x, 0.17, -0.8]));
  add('battery', [0, 0.9, -1.1], battery, ...leds);

  // Gimbal: yoke, camera housing, lens.
  const yoke = mesh(new RoundedBoxGeometry(0.3, 0.06, 0.16, 3, 0.025), m.cover, [0, -0.08, 0.76]);
  const cam = mesh(new RoundedBoxGeometry(0.28, 0.24, 0.24, 5, 0.08), m.shell, [0, -0.17, 0.86]);
  const lens = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 48), m.glass, [0, -0.17, 0.99], [Math.PI / 2, 0, 0]);
  const ring = mesh(new THREE.TorusGeometry(0.078, 0.009, 16, 48), m.ring, [0, -0.17, 1.012]);
  add('gimbal', [0, -0.25, 1.2], yoke, cam, lens, ring);

  // Arms, motors and propellers at the four corners.
  const blade = bladeGeometry();
  const corners = [
    { x: 0.37, z: 0.5, ax: 1.08, az: 1.02, side: 1 },
    { x: -0.37, z: 0.5, ax: -1.08, az: 1.02, side: -1 },
    { x: 0.37, z: -0.5, ax: 1.12, az: -0.98, side: -1 },
    { x: -0.37, z: -0.5, ax: -1.12, az: -0.98, side: 1 },
  ];
  const props = [];
  for (const c of corners) {
    const dx = c.ax - c.x, dz = c.az - c.z;
    const len = Math.hypot(dx, dz);
    const y = c.z > 0 ? 0.05 : -0.04; // front arms sit higher than rear arms
    const arm = mesh(new RoundedBoxGeometry(0.11, 0.085, len, 3, 0.035), m.arm, [(c.x + c.ax) / 2, y, (c.z + c.az) / 2], [0, Math.atan2(dx, dz), 0]);
    const foot = mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.12, 16), m.arm, [c.ax * 0.86, y - 0.08, c.az * 0.86]);
    const dir = new THREE.Vector3(c.ax, 0, c.az).normalize();
    add('arms', [dir.x * 0.35, 0, dir.z * 0.35], arm, foot);

    const motor = mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.13, 40), m.motor, [c.ax, y + 0.04, c.az]);
    const cap = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.04, 32), m.motorCap, [c.ax, y + 0.125, c.az]);
    add('motors', [dir.x * 0.7, 0.25, dir.z * 0.7], motor, cap);

    const hub = new THREE.Group();
    hub.position.set(c.ax, y + 0.15, c.az);
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Mesh(blade, m.prop.clone());
      b.rotation.y = i * Math.PI;
      b.rotation.z = 0.06 * c.side;
      hub.add(b);
    }
    hub.userData.side = c.side;
    props.push(hub);
    add('props', [dir.x * 1.0, 0.75, dir.z * 1.0], hub);
  }

  root.traverse((o) => {
    if (o.isMesh) o.userData.color = o.material.color.clone();
  });
  return { root, parts, props };
}

/**
 * @param {HTMLElement} el container (its size drives the canvas)
 * @param {{spin?: number, drag?: boolean, turntable?: number, view?: 'hero'|'top'|'three-quarter'}} opts
 *   turntable: slow automatic rotation in radians per second (paused while dragging)
 */
export function createDroneView(el, { spin = 1, drag = false, turntable = 0, view = 'three-quarter' } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight('#ffffff', 1.4);
  key.position.set(2, 4, 3);
  scene.add(key, new THREE.HemisphereLight('#ffffff', '#d8d8dc', 0.6));

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const { root, parts, props } = buildDrone();
  const rig = new THREE.Group();
  rig.add(root);
  scene.add(rig);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.55;
  scene.add(shadow);

  const pose = { yaw: -0.6, pitch: 0.42, lift: 0, scale: 1, explode: 0, dist: 6.2 };
  if (view === 'top') Object.assign(pose, { yaw: 0, pitch: 1.2 });
  if (view === 'hero') Object.assign(pose, { yaw: -0.5, pitch: 0.3 });
  const target = { ...pose };
  let focusZone = null;
  let dragYaw = 0;
  let dragging = false;

  function resize() {
    const w = el.clientWidth, h = el.clientHeight || w * 0.75;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  if (drag) {
    let last = null;
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', (e) => { last = e.clientX; dragging = true; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', (e) => { if (last !== null) { dragYaw += (e.clientX - last) * 0.01; last = e.clientX; } });
    const end = () => { last = null; dragging = false; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '100px' });
  io.observe(el);

  let raf = 0, t0 = performance.now(), spinAngle = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
    const k = reduceMotion ? 1 : 1 - Math.pow(0.0015, dt); // smooth, frame-rate independent easing
    for (const key of Object.keys(target)) pose[key] += (target[key] - pose[key]) * k;

    if (!reduceMotion) spinAngle += dt * spin * 9;
    if (!reduceMotion && !dragging) dragYaw += dt * turntable;
    props.forEach((p) => { p.rotation.y = spinAngle * p.userData.side; });

    rig.rotation.set(0, pose.yaw + dragYaw, 0);
    root.rotation.x = 0;
    rig.position.y = pose.lift;
    rig.scale.setScalar(pose.scale);
    for (const p of parts) {
      p.group.position.copy(p.dir).multiplyScalar(pose.explode * 0.55);
      const dim = focusZone && p.zone !== focusZone;
      p.group.traverse((o) => {
        if (!o.isMesh || o.userData.state) return;
        o.material.transparent = !!focusZone;
        o.material.opacity += ((dim ? 0.18 : 1) - o.material.opacity) * k;
      });
    }
    shadow.material.opacity = 1 - pose.explode * 0.6;
    shadow.position.y = -0.55 + pose.lift * 0.2;

    const d = pose.dist + pose.explode * 3.2;
    camera.position.set(0, Math.sin(pose.pitch) * d, Math.cos(pose.pitch) * d);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }
  function loop() {
    cancelAnimationFrame(raf);
    const tick = (now) => {
      if (!visible || document.hidden) return;
      frame(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => !document.hidden && loop());
  loop();

  return {
    set(p) { Object.assign(target, p); },
    focus(zone) {
      focusZone = zone;
      for (const p of parts) p.group.traverse((o) => {
        if (!o.isMesh || o.userData.state) return;
        o.material.color.copy(p.zone === zone ? BLUE : o.userData.color);
        o.material.emissive?.copy(p.zone === zone ? BLUE : new THREE.Color(0)).multiplyScalar(p.zone === zone ? 0.25 : 1);
      });
    },
    // Damage map: likely zones in solid blue, possible ones in a light blue.
    highlight(zones = [], maybe = []) {
      const light = new THREE.Color('#8ec5ff');
      for (const p of parts) {
        const state = zones.includes(p.zone) ? 'hit' : maybe.includes(p.zone) ? 'maybe' : null;
        p.group.traverse((o) => {
          if (!o.isMesh) return;
          o.userData.state = state;
          o.material.transparent = false;
          o.material.opacity = 1;
          const c = state === 'hit' ? BLUE : state === 'maybe' ? light : o.userData.color;
          o.material.color.copy(c);
          if (o.material.emissive) o.material.emissive.copy(state ? c : new THREE.Color(0)).multiplyScalar(state ? 0.35 : 1);
        });
      }
    },
    destroy() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      renderer.dispose(); el.removeChild(renderer.domElement);
    },
  };
}
