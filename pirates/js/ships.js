// Ships: photogrammetry-grade hulls, buoyancy, sails that really furl, cloth flags, sinking.
import * as THREE from 'three';
const V = new THREE.Vector3(), DN = ['pinnace', 'medium', 'large_01'];
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };

function flagTex(kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 340; const g = c.getContext('2d');
  const skull = (x, y, s, col, eye) => {
    g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = g.fillStyle = col; g.lineCap = 'round'; g.lineWidth = 15;
    for (const r of [.52, -.52]) { g.save(); g.translate(0, 66); g.rotate(r); g.beginPath(); g.moveTo(-104, 0); g.lineTo(104, 0); g.stroke(); for (const e of [-1, 1]) for (const f of [-9, 9]) { g.beginPath(); g.arc(e * 108, f, 11, 0, 7); g.fill(); } g.restore(); }
    g.beginPath(); g.ellipse(0, -22, 58, 55, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-38, 10); g.quadraticCurveTo(-34, 58, -24, 62); g.lineTo(24, 62); g.quadraticCurveTo(34, 58, 38, 10); g.fill();
    g.fillStyle = eye; for (const e of [-1, 1]) { g.beginPath(); g.ellipse(e * 23, -14, 15, 17, e * .25, 0, 7); g.fill(); } g.beginPath(); g.moveTo(0, 6); g.lineTo(-8, 24); g.lineTo(8, 24); g.fill(); g.lineWidth = 3; g.strokeStyle = eye; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 9, 38); g.lineTo(i * 8.4, 62); g.stroke(); } g.restore();
  };
  if (kind === 'pirate') { g.fillStyle = '#0c0b0c'; g.fillRect(0, 0, 512, 340); skull(256, 158, 1.35, '#ddd5c2', '#0c0b0c'); }
  else if (kind === 'boss') { g.fillStyle = '#5c0a0a'; g.fillRect(0, 0, 512, 340); skull(256, 158, 1.4, '#0d0808', '#7d1410'); }
  else if (kind === 'navy') { g.fillStyle = '#8e1a1c'; g.fillRect(0, 0, 512, 340); g.fillStyle = '#e4dccb'; g.fillRect(0, 0, 230, 160); g.fillStyle = '#8e1a1c'; g.fillRect(95, 0, 40, 160); g.fillRect(0, 60, 230, 40); }
  else { g.fillStyle = '#e2d9c4'; g.fillRect(0, 0, 512, 340); g.strokeStyle = '#97231c'; g.lineWidth = 26; for (const s of [1, -1]) { g.save(); g.translate(256, 170); g.rotate(s * .585); g.beginPath(); g.moveTo(-320, 0); g.lineTo(320, 0); for (let i = -7; i < 8; i++) { g.moveTo(i * 42, 0); g.lineTo(i * 42 + 16, -25); g.moveTo(i * 42 + 10, 0); g.lineTo(i * 42 - 6, 25); } g.stroke(); g.restore(); } }
  const d = g.getImageData(0, 0, 512, 340), p = d.data; for (let i = 0; i < p.length; i += 4) { const x = (i / 4) % 512, y = (i / 4 / 512) | 0, n = .84 + Math.random() * .12 + (((x % 3) === 0) !== ((y % 3) === 0) ? .06 : 0) - .1 * Math.sin(x * .013 + y * .02); p[i] *= n; p[i + 1] *= n; p[i + 2] *= n * .97; const fray = 505 - Math.abs(Math.sin(y * .21) * 9 + Math.sin(y * .77) * 6 + Math.sin(y * 2.3) * 3) * (kind === 'boss' ? 5 : 1.2); if (x > fray) p[i + 3] = 0; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Shipyard {
  constructor(scene, q, pin, fleet, sunDir, sunCol) {
    this.scene = scene; this.q = q; this.time = { value: 0 }; this.sunDir = sunDir; this.sunCol = sunCol; this.flags = {}; this.T = {};
    for (const n of DN) {
      const src = n === 'pinnace' ? pin : fleet, hi = src.getObjectByName(n), lo = src.getObjectByName(n + '_lod'); if (!hi || !lo) throw new Error('missing model ' + n);
      const wrapN = o => { const w = new THREE.Group(); o.removeFromParent(); w.add(o); if (n !== 'pinnace') o.rotation.y = -Math.PI / 2; w.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.layers.enable(1); if (m.material.map) m.material.map.anisotropy = 8; if (m.material.normalMap) m.material.normalMap.anisotropy = 4; if (/sail/.test(m.material.name)) { this.furlAttr(m); m.material = this.sailMat(m.material, { value: 0 }); m.userData.sail = true; } } }); w.updateMatrixWorld(true); return w; };
      const H = wrapN(hi), L = wrapN(lo), b = new THREE.Box3().setFromObject(H); const t = this.T[n] = { hi: H, lo: L, box: b };
      // measure: hull length at deck level, beam, mast tops
      let z0 = 9, z1 = -9, bx = 0; const tops = []; H.traverse(m => { if (!m.isMesh || m.userData.sail) return; const p = m.geometry.attributes.position, hull = /hull|aft/.test(m.material.name), rig = /rigging/.test(m.material.name); for (let i = 0; i < p.count; i += hull ? 3 : 1) { V.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (hull && V.y > .1 && V.y < 2.2) { z0 = Math.min(z0, V.z); z1 = Math.max(z1, V.z); bx = Math.max(bx, Math.abs(V.x)); } if (rig && V.y > b.max.y * .6) { let k = tops.find(q => Math.abs(q.z - V.z) < 2.6); if (!k) tops.push(k = V.clone()); else if (V.y > k.y) k.copy(V); } } });
      Object.assign(t, { z0, z1, len: z1 - z0, mid: (z0 + z1) / 2, beam: bx * 2, tops: tops.filter(k => k.y > b.max.y * .72).sort((a, c) => c.y - a.y).slice(0, 3) });
    }
  }

  // every sail is a connected patch: remember the height of its yard so it can be hauled up to it
  furlAttr(m) {
    const g = m.geometry, p = g.attributes.position, n = p.count, par = new Int32Array(n).map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, key = new Map();
    for (let i = 0; i < n; i++) { const k = p.getX(i).toFixed(4) + p.getY(i).toFixed(4) + p.getZ(i).toFixed(4); const o = key.get(k); if (o === undefined) key.set(k, i); else par[find(i)] = find(o); }
    const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = find(ix[i]); par[find(ix[i + 1])] = a; par[find(ix[i + 2])] = a; }
    const top = new Float32Array(n).fill(-1e9); for (let i = 0; i < n; i++) { const r = find(i); top[r] = Math.max(top[r], p.getY(i)); } const at = new Float32Array(n); for (let i = 0; i < n; i++) at[i] = top[find(i)]; g.setAttribute('yard', new THREE.BufferAttribute(at, 1));
  }

  sailMat(src, furl) {
    const m = src.clone(); m.side = THREE.DoubleSide; m.userData.furl = furl; m.alphaTest = .4; m.transparent = false;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uF: furl, uT: this.time, sD: this.sunDir, sC: this.sunCol });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float yard; uniform float uF,uT; varying vec3 vNw;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n float dy=yard-position.y; transformed.y=yard-dy*(1.-uF); transformed+=normal*(sin(uT*2.1+position.x*9.+position.y*5.+position.z*7.)*.004+sin(uT*7.+position.y*31.)*.0012)*(1.+uF*3.)*min(dy*3.,1.); vNw=normalize(mat3(modelMatrix)*normal);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNw; uniform vec3 sD,sC;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n vec3 nW=normalize(vNw)*(gl_FrontFacing?1.:-1.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.86,.66)*sC*max(dot(-nW,normalize(vec3(sD.x,max(sD.y,.1),sD.z))),0.)*.17;`);
    };
    m.customProgramCacheKey = () => 'sail'; return m;
  }

  flag(kind, w = 5.4) {
    const mat = this.flags[kind] ||= (() => { const m = new THREE.MeshStandardMaterial({ map: flagTex(kind), side: THREE.DoubleSide, roughness: .9, alphaTest: .5 }); m.onBeforeCompile = s => { s.uniforms.uT = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <beginnormal_vertex>', `float fx=uv.x; float ph=modelMatrix[3].x*.1; float w1=sin(fx*7.-uT*6.5+ph+uv.y*1.1), w2=sin(fx*15.-uT*11.+uv.y*3.); float dd=(cos(fx*7.-uT*6.5+ph+uv.y*1.1)*7.*.10+cos(fx*15.-uT*11.+uv.y*3.)*15.*.022)*fx; vec3 objectNormal=normalize(vec3(-dd,0.,1.));`).replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.z+=(w1*.55+w2*.12)*fx; transformed.y-=fx*fx*.35; transformed.x*=.96;'); }; return m; })();
    const g = new THREE.PlaneGeometry(w, w * .66, 26, 14); g.translate(w / 2, 0, 0); const f = new THREE.Mesh(g, mat); f.castShadow = true; f.layers.enable(1); f.userData.flag = true; return f;
  }

  create({ model, flag, player = false, scale = 1 }) {
    const t = this.T[model], root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(scale); root.rotation.order = 'YXZ';
    const furl = { value: 0 }; let sm; const own = o => { o.traverse(m => { if (m.isMesh && m.userData.sail) m.material = sm ||= this.sailMat(m.material, furl); }); return o; };
    let hi, lo; hi = own(t.hi.clone()); lo = own(t.lo.clone()); body.add(hi, lo);
    const fl = []; t.tops.slice(0, flag === 'spain' ? 1 : 2).forEach((p, i) => { const f = this.flag(flag, i ? 3.6 : 5.4); f.position.set(p.x, p.y + (i ? 0 : .3), p.z); body.add(f); fl.push(f); });
    this.scene.add(root);
    const S = { root, body, hi, lo, player, furl, flags: fl, t, scale, L: t.len * scale, W: t.beam * scale, H: 5.4 * scale, top: t.box.max.y * scale, mid: t.mid * scale, x: 0, z: 0, h: 0, y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, v: 0, yaw: 0, rudder: 0, sail: 0, sailS: 0, hp: 100, max: 100, fires: [], wakeT: 0, sink: -1, slow: 0, kx: 0, kz: 0 }; this.detail(S, false); return S;
  }

  // near: full hull for the camera, light hull only for its mirror image. far or low quality: light hull for both
  detail(s, near) { if (s.near === near) return; s.near = near; s.hi.visible = near; s.hi.traverse(o => o.layers.set(0)); s.lo.traverse(o => { o.layers.set(1); if (!near) o.layers.enable(0); }); }

  // buoyancy from five points of the real wave surface
  float(s, dt, ocean, world) {
    const sn = Math.sin(s.h), cs = Math.cos(s.h), L = s.L * .42, B = s.W * .5; const at = Math.min(1, Math.max(.2, (world.depthAt(s.x, s.z)) / 14));
    const hb = ocean.height(s.x + sn * L, s.z + cs * L, at), hs = ocean.height(s.x - sn * L, s.z - cs * L, at), hl = ocean.height(s.x + cs * B, s.z - sn * B, at), hr = ocean.height(s.x - cs * B, s.z + sn * B, at);
    const ty = (hb + hs + hl + hr) / 4 - .55 * s.scale, tp = -Math.atan2(hb - hs, 2 * L) * .8, tr = Math.atan2(hl - hr, 2 * B) * .42 + s.yaw * s.v * .055 + .028 * s.sailS / 3;
    s.vy += ((ty - s.y) * 7 - s.vy * 3.4) * dt; s.y += s.vy * dt; s.vp += ((tp - s.pitch) * 5 - s.vp * 2.6) * dt; s.pitch += s.vp * dt; s.vr += ((tr - s.roll) * 3.4 - s.vr * 1.5) * dt; s.roll += s.vr * dt; s.bowWater = hb;
  }

  update(s, dt, ocean, world, fx, cam) {
    s.sailS = damp(s.sailS, s.sail, .9, dt); s.furl.value = damp(s.furl.value, [.93, .62, .3, 0][Math.round(s.sail)], 1.1, dt);
    s.x += (Math.sin(s.h) * s.v + s.kx) * dt; s.z += (Math.cos(s.h) * s.v + s.kz) * dt; s.kx *= Math.exp(-dt * 1.4); s.kz *= Math.exp(-dt * 1.4);
    this.float(s, dt, ocean, world);
    let y = s.y, p = s.pitch, r = s.roll;
    if (s.sink >= 0) { s.sink += dt; const k = s.sink; y -= Math.pow(k / 15, 2.2) * (s.top + 8); p += Math.min(.42, k * .032) * s.sinkP; r += Math.min(.6, k * .05) * s.sinkR; s.v *= Math.exp(-dt * .5); }
    s.root.position.set(s.x, y, s.z); s.root.rotation.set(p, s.h, r); s.root.updateMatrixWorld();
    const d = Math.hypot(cam.position.x - s.x, cam.position.z - s.z); this.detail(s, !this.q.lowModels && (s.player || d < (s.near ? 105 : 90)));
    const wa = Math.atan2(fx.wind.x, fx.wind.z); for (const f of s.flags) f.rotation.y = wa - s.h - Math.PI / 2;
    // wake & bow spray
    if (d < 420 && s.sink < 6) {
      s.wakeT -= dt * Math.abs(s.v); const sn = Math.sin(s.h), cs = Math.cos(s.h);
      if (s.wakeT < 0 && Math.abs(s.v) > .8) { s.wakeT = 2.4; const k = Math.min(1, s.v / 11), bz = s.L * .47, sz = -s.L * .47, w = s.W * .5; const m = s.mid; for (const e of [-1, 1]) { fx.wake(s.x + sn * (bz * .82 + m) + cs * e * w * .75, s.z + cs * (bz * .82 + m) - sn * e * w * .75, 1.1, 3.4, .75 * k + .12, 2.2); fx.wake(s.x + sn * (sz * .2 + m) + cs * e * w * 1.02, s.z + cs * (sz * .2 + m) - sn * e * w * 1.02, 1, 5.5, .62 * k + .1, 7); } fx.wake(s.x + sn * (sz + m), s.z + cs * (sz + m), s.W * .42, s.W * 1.15, .85 * k + .08, 13); }
      if (s.v > 4 && d < 200) { const dip = s.bowWater - (s.y - Math.sin(s.pitch) * s.L * .45); const rate = Math.max(0, dip + .25) * s.v * 1.7; if (Math.random() < rate * dt) for (let i = 0; i < 3; i++) for (const e of [-1, 1]) fx.spray(s.x + sn * (s.L * .43 + s.mid) + cs * e * 1.6, s.bowWater + .4, s.z + cs * (s.L * .43 + s.mid) - sn * e * 1.6, sn * s.v * .6 + cs * e * 3.4, cs * s.v * .6 - sn * e * 3.4, Math.min(1.5, .6 + dip * .5)); }
    }
    if (s.sink > 0 && s.sink < 15 && Math.random() < dt * 9) { const a = Math.random() * 6.28, q = Math.random() * s.L * .5; fx.wake(s.x + Math.sin(a) * q * .6, s.z + Math.cos(a) * q, 2, 8, .9, 6); }
    for (const f of s.fires) { f.t -= dt; if (d < 700) { V.copy(f.p).applyMatrix4(s.root.matrixWorld); if (V.y > .5) fx.fire(V, f.s, dt); } } if (s.fires.length && s.fires[0].t < 0) s.fires.shift();
  }

  hull(s) { return { x: s.x + Math.sin(s.h) * s.mid, z: s.z + Math.cos(s.h) * s.mid, l: s.L * .40, w: s.W * .34, h: s.h }; }
  remove(s) { this.scene.remove(s.root); s.gone = true; }
}
