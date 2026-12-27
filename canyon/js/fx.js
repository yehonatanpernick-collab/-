// Particles, tracers, afterburners and vapour trails.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

function puffTexture() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  let seed = 5; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * S * 0.28, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, rad = S * (0.08 + r() * 0.16);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return new THREE.CanvasTexture(cv);
}

class Particles {
  constructor(scene, max, additive, tex) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); // xyz size
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); // rgba
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);     // rotation
    g.setAttribute('aPos', this.a); g.setAttribute('aCol', this.b); g.setAttribute('aRot', this.c);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTex: { value: null } }]),
      vertexShader: `
        #include <fog_pars_vertex>
        attribute vec4 aPos, aCol; attribute float aRot; varying vec4 vCol; varying vec2 vUv;
        void main(){
          vCol = aCol; vUv = position.xy + 0.5;
          vec4 mvPosition = viewMatrix * vec4(aPos.xyz, 1.0);
          float s = sin(aRot), c = cos(aRot);
          mvPosition.xy += mat2(c, s, -s, c) * position.xy * aPos.w;
          gl_Position = projectionMatrix * mvPosition;
          vCol.a *= smoothstep(2.0, 14.0, -mvPosition.z);
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform sampler2D uTex; varying vec4 vCol; varying vec2 vUv;
        void main(){
          float t = texture2D(uTex, vUv).a;
          gl_FragColor = vec4(vCol.rgb, vCol.a * t);
          if (gl_FragColor.a < 0.004) discard;
          ${additive ? '' : '#include <fog_fragment>'}
        }`,
    });
    mat.uniforms.uTex.value = tex;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 3 : 2;
    scene.add(this.mesh);
    this.max = max; this.items = [];
  }
  emit(p) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({
      pos: p.pos.clone(), vel: p.vel ? p.vel.clone() : new THREE.Vector3(), age: 0, life: p.life ?? 1,
      size: p.size ?? 4, grow: p.grow ?? 0, color: p.color ?? [1, 1, 1], alpha: p.alpha ?? 1,
      drag: p.drag ?? 0, gravity: p.gravity ?? 0, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * (p.spin ?? 1), fadeIn: p.fadeIn ?? 0.04,
    });
  }
  update(dt) {
    const a = this.a.array, b = this.b.array, c = this.c.array;
    let n = 0;
    const keep = [];
    for (const p of this.items) {
      p.age += dt;
      if (p.age >= p.life) continue;
      keep.push(p);
      if (p.drag) p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot += p.spin * dt;
      const k = p.age / p.life;
      a[n * 4] = p.pos.x; a[n * 4 + 1] = p.pos.y; a[n * 4 + 2] = p.pos.z; a[n * 4 + 3] = p.size + p.grow * Math.sqrt(k);
      b[n * 4] = p.color[0]; b[n * 4 + 1] = p.color[1]; b[n * 4 + 2] = p.color[2];
      b[n * 4 + 3] = p.alpha * (1 - k) * Math.min(1, k / p.fadeIn);
      c[n] = p.rot;
      n++;
    }
    this.items = keep;
    this.mesh.geometry.instanceCount = n;
    for (const at of [this.a, this.b, this.c]) at.needsUpdate = true;
  }
  clear() { this.items.length = 0; }
}

/** Camera facing ribbon that follows a point (wingtip vapour, missile smoke). */
export class Ribbon {
  constructor(scene, length, width, opacity, color = [0.92, 0.9, 0.92], life = 1.6) {
    this.n = length; this.width = width; this.life = life; this.points = [];
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(length * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.alpha = new THREE.BufferAttribute(new Float32Array(length * 2), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aAlpha', this.alpha);
    const idx = [];
    for (let i = 0; i < length - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(...color) }, uOpacity: { value: opacity } }]),
      vertexShader: `
        #include <fog_pars_vertex>
        attribute float aAlpha; varying float vA;
        void main(){ vA = aAlpha; vec4 mvPosition = viewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition; vA *= smoothstep(20.0, 110.0, -mvPosition.z);
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main(){ gl_FragColor = vec4(uColor, vA * uOpacity);
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    g.setDrawRange(0, 0);
    scene.add(this.mesh);
  }
  update(dt, head, strength, camPos) {
    const P = this.points;
    for (const p of P) p.age += dt;
    if (head) P.unshift({ p: head.clone(), age: 0, s: strength });
    while (P.length && (P.length > this.n || P[P.length - 1].age > this.life)) P.pop();
    const pos = this.pos.array, al = this.alpha.array;
    for (let i = 0; i < P.length; i++) {
      const cur = P[i], a = P[Math.max(i - 1, 0)].p, b = P[Math.min(i + 1, P.length - 1)].p;
      const side = _v.subVectors(a, b).cross(_s.subVectors(camPos, cur.p)).normalize();
      const k = cur.age / this.life, w = this.width * (0.35 + k * 1.6);
      cur.p.toArray(pos, i * 6); cur.p.toArray(pos, i * 6 + 3);
      pos[i * 6] -= side.x * w; pos[i * 6 + 1] -= side.y * w; pos[i * 6 + 2] -= side.z * w;
      pos[i * 6 + 3] += side.x * w; pos[i * 6 + 4] += side.y * w; pos[i * 6 + 5] += side.z * w;
      al[i * 2] = al[i * 2 + 1] = cur.s * (1 - k) * Math.min(1, i / 2);
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, P.length - 1) * 6);
    this.pos.needsUpdate = this.alpha.needsUpdate = true;
  }
  clear() { this.points.length = 0; this.mesh.geometry.setDrawRange(0, 0); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Afterburner plume: two nested additive cones with shock diamonds. */
export function makeFlame(radius) {
  const make = (r, len, color, diamonds) => {
    const g = new THREE.CylinderGeometry(r * 0.12, r, 1, 20, 24, true);
    g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uPower: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(...color) }, uDia: { value: diamonds } },
      vertexShader: `uniform float uTime, uPower; varying vec2 vUv; varying vec3 vN, vV;
        void main(){ vUv = uv; vec3 p = position; p.xy *= 1.0 + 0.06*sin(p.z*34.0 - uTime*90.0) ;
          vec4 mv = modelViewMatrix*vec4(p,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uPower, uTime, uDia; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN, vV;
        void main(){
          float along = vUv.y; // 1 at nozzle end of the cylinder before rotation
          float x = 1.0 - along;
          float face = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
          float dia = 1.0 + uDia * pow(max(0.5 + 0.5*cos(x*38.0), 0.0), 6.0) * 2.2 * (1.0 - x);
          float a = face * pow(max(1.0 - x, 0.0), 1.6) * dia * (0.85 + 0.15*sin(uTime*70.0 + x*19.0));
          gl_FragColor = vec4(uColor * a * uPower, 1.0);
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.userData.len = len;
    m.renderOrder = 4;
    return m;
  };
  const group = new THREE.Group();
  group.add(make(radius * 1.05, radius * 13, [3.2, 1.05, 0.35], 0.25), make(radius * 0.62, radius * 8, [2.4, 2.8, 6.0], 1));
  group.userData.set = (power, t) => {
    for (const m of group.children) {
      m.material.uniforms.uPower.value = 0.12 + power * 0.95;
      m.material.uniforms.uTime.value = t;
      m.scale.z = m.userData.len * (0.18 + power * 0.82);
    }
  };
  group.userData.set(0, 0);
  return group;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    const tex = puffTexture();
    this.fire = new Particles(scene, 2500, true, tex);
    this.smoke = new Particles(scene, 2500, false, tex);
    const tg = new THREE.BoxGeometry(0.32, 0.32, 1);
    this.tracers = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), 400);
    this.tracers.frustumCulled = false;
    this.tracers.count = 0;
    this.tracers.setColorAt(0, new THREE.Color());
    scene.add(this.tracers);
    this.waves = [];
    this.waveGeo = new THREE.SphereGeometry(1, 32, 16);
    this.flash = new THREE.PointLight(0xffa050, 0, 900, 1.2);
    scene.add(this.flash);
  }

  drawTracers(bullets) {
    let n = 0;
    for (const b of bullets) {
      if (n >= 400) break;
      _v.copy(b.vel).normalize();
      _q.setFromUnitVectors(Z, _v);
      _m.compose(b.pos, _q, _s.set(1, 1, Math.min(22, b.age * b.vel.length())));
      this.tracers.setMatrixAt(n, _m);
      this.tracers.setColorAt(n, b.color);
      n++;
    }
    this.tracers.count = n;
    this.tracers.instanceMatrix.needsUpdate = true;
    if (this.tracers.instanceColor) this.tracers.instanceColor.needsUpdate = true;
  }

  explosion(pos, scale = 1, vel = new THREE.Vector3()) {
    const rv = s => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(s * Math.cbrt(Math.random()));
    const carry = vel.clone().multiplyScalar(0.35);
    this.fire.emit({ pos, size: 40 * scale, grow: 90 * scale, life: 0.18, color: [9, 6, 3], alpha: 1 });
    for (let i = 0; i < 55 * scale; i++)
      this.fire.emit({ pos: pos.clone().add(rv(8 * scale)), vel: rv(46 * scale).add(carry), drag: 2.4, size: 7 * scale, grow: 22 * scale, life: 0.45 + Math.random() * 0.8, color: [5.5, 1.7 + Math.random(), 0.3], alpha: 0.9 });
    for (let i = 0; i < 90 * scale; i++)
      this.fire.emit({ pos, vel: rv(190 * scale).add(carry), drag: 1.1, gravity: 35, size: 1.4, life: 0.8 + Math.random() * 1.6, color: [8, 3.5, 1], spin: 0 });
    for (let i = 0; i < 60 * scale; i++)
      this.smoke.emit({ pos: pos.clone().add(rv(10 * scale)), vel: rv(26 * scale).add(carry), drag: 1.6, gravity: -3, size: 10 * scale, grow: 46 * scale, life: 3 + Math.random() * 4, color: [0.035, 0.03, 0.03], alpha: 0.75, fadeIn: 0.12 });
    const w = new THREE.Mesh(this.waveGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 1 } },
      vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uA; varying vec3 vN, vV; void main(){ float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), 4.0); gl_FragColor = vec4(vec3(1.4,0.9,0.6)*f*uA, 1.0); }`,
    }));
    w.position.copy(pos);
    this.scene.add(w);
    this.waves.push({ m: w, age: 0, scale });
    this.flash.position.copy(pos); this.flash.intensity = 4000 * scale;
  }

  splash(pos) {
    for (let i = 0; i < 70; i++)
      this.smoke.emit({ pos, vel: new THREE.Vector3((Math.random() - 0.5) * 40, 20 + Math.random() * 80, (Math.random() - 0.5) * 40), gravity: 40, drag: 0.4, size: 4, grow: 20, life: 1.5 + Math.random() * 1.5, color: [0.7, 0.75, 0.8], alpha: 0.8 });
  }

  update(dt) {
    this.fire.update(dt);
    this.smoke.update(dt);
    this.flash.intensity *= Math.exp(-6 * dt);
    this.waves = this.waves.filter(w => {
      w.age += dt;
      w.m.scale.setScalar(5 + w.age * 260 * w.scale);
      w.m.material.uniforms.uA.value = Math.max(0, 1 - w.age / 0.55);
      if (w.age < 0.55) return true;
      this.scene.remove(w.m); w.m.material.dispose(); return false;
    });
  }

  clear() { this.fire.clear(); this.smoke.clear(); this.tracers.count = 0; }
}
