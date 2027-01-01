// Renderer core: owns the WebGL context, all passes, and the frame order.
import * as THREE from 'three';
import { Pass, rt, U, u, pick, bitmap, bitmapPixels, arrayTexture, imageTexture, WORLD, clamp, sat, smooth, mix } from '../core.js';
import { Atmosphere, sunTransCPU } from './atmosphere.js';
import { Terrain } from './terrain.js';
import { Post } from './post.js';
import { MAXD } from './urban.js';
import { Shadows } from './shadows.js';
import { setupAirfields } from '../world/airfields.js';

const HALTON = []; for (let i = 1; i <= 16; i++) { const h = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }; HALTON.push([h(i, 2) - 0.5, h(i, 3) - 0.5]); }
export function noiseTexture(r) { // four independent tiling fbm fields
  const S = 256, d = new Uint8Array(S * S * 4); const H = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; };
  const layer = (c, f0, oct, gain, ridge, seed) => { const a = new Float32Array(S * S); let amp = 1; for (let o = 0; o < oct; o++) { const f = f0 << o, k = f / S; for (let y = 0; y < S; y++) { const Y = y * k, j = Math.floor(Y), v = Y - j, sv = v * v * v * (v * (v * 6 - 15) + 10); for (let x = 0; x < S; x++) { const X = x * k, i = Math.floor(X), w = X - i, su = w * w * w * (w * (w * 6 - 15) + 10); const g = (p, q, dx, dy) => { const t = H(((i + p) % f + f) % f, ((j + q) % f + f) % f, seed + o * 31) * 6.2831853; return Math.cos(t) * dx + Math.sin(t) * dy; }; const n = (g(0, 0, w, v) * (1 - su) + g(1, 0, w - 1, v) * su) * (1 - sv) + (g(0, 1, w, v - 1) * (1 - su) + g(1, 1, w - 1, v - 1) * su) * sv; a[y * S + x] += amp * (ridge ? 0.35 - Math.abs(n) * 1.6 : n); } } amp *= gain; } let m = 0; for (const v of a) m += v; m /= a.length; let s = 0; for (const v of a) s += (v - m) * (v - m); s = Math.sqrt(s / a.length); for (let i = 0; i < a.length; i++) d[i * 4 + c] = clamp(127.5 + (a[i] - m) / s * 52, 0, 255); };
  layer(0, 4, 6, 0.55, 0, 1); layer(1, 7, 6, 0.55, 0, 2); layer(2, 5, 6, 0.6, 1, 3); layer(3, 11, 5, 0.62, 0, 4);
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; r.initTexture(t); t.cpu = d; return t;
}
const solid = (r, rgba, type = THREE.HalfFloatType) => { const t = rt(1, 1, { type }); r.setRenderTarget(t); r.setClearColor(new THREE.Color().setRGB(rgba[0], rgba[1], rgba[2], THREE.LinearSRGBColorSpace), rgba[3]); r.clear(true, false, false); return t; };
export class Engine {
  constructor(canvas, preset) {
    this.q = preset; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.debug.checkShaderErrors = true; r.info.autoReset = false; const gl = this.gl = r.getContext();
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no-float-targets'); gl.getExtension('OES_texture_float_linear');
    this.cam = new THREE.PerspectiveCamera(60, 1, 1, 400000); this.pos = new THREE.Vector3(0, 1000, 0); this.prev = new THREE.Vector3(); this.world = new THREE.Scene(); this.world.matrixWorldAutoUpdate = true; this.root = new THREE.Group(); this.world.add(this.root); this.frame = 0; this.modules = []; this.time = 0; this.scale = preset.scale; this.haze = 1;
    u('tNoise', noiseTexture(r)); u('uShP', new THREE.Vector4(0.0005, 0, 0, 0.0008)); u('uShM', [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()]); u('uCShO', new THREE.Vector4(0, 0, 0, 0)); u('uShSlant', new THREE.Vector3()); u('uClH', new THREE.Vector2(1500, 1500));
    const S = preset.shadow; const sh = this.shRT = new THREE.WebGLRenderTarget(S * 3, S, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); sh.depthTexture = new THREE.DepthTexture(S * 3, S, THREE.UnsignedIntType); sh.depthTexture.compareFunction = THREE.LessEqualCompare; sh.depthTexture.minFilter = sh.depthTexture.magFilter = THREE.LinearFilter; r.setRenderTarget(sh); r.clear(true, true, false); u('tShad', sh.depthTexture); U.uShP.value.x = 1 / S;
    u('tCloud', solid(r, [0, 0, 0, 1]).texture); u('tCloudD', solid(r, [1000, 0, 1, 1]).texture); u('tCSh', solid(r, [1, 1, 1, 1]).texture); u('uDist', Array.from({ length: MAXD }, () => new THREE.Vector4())); u('uDistN', 0);
    this.atm = new Atmosphere(r, preset); this.post = new Post(r, preset); this.planes = Array.from({ length: 5 }, () => new THREE.Vector4()); this.vp = new THREE.Matrix4(); this.vpU = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.tmp = new THREE.Matrix4(); this.shadows = new Shadows(this); this.agl = 1000;
  }
  async textures(base, sizes) { // ground layers
    const r = this.r, q = this.q, s = sizes; const lay = async (pre, n, ext, size, full) => Promise.all(Array.from({ length: n }, (_, i) => bitmap(`${base}tex/${pre}${i}.${ext}`, s[pre + i], size < full ? size : 0)));
    const [meso, micro, farm, farmT, A, B, C, sdf] = await Promise.all([lay('meso', 8, 'webp', q.meso, 1024), lay('micro', 8, 'jpg', q.micro, 1024), bitmap(base + `tex/farm${q.farm}k.webp`, s['farm' + q.farm + 'k']), bitmap(base + 'tex/farmtrees.png', s.farmtrees), bitmap(base + 'map/ctlA.webp', s.ctlA), bitmap(base + 'map/ctlB.webp', s.ctlB), bitmap(base + 'map/ctlC.webp', s.ctlC), bitmap(base + 'map/sdf.webp', s.sdf, q.sdf || 0)]);
    u('tMeso', arrayTexture(r, meso, q.meso, { srgb: true, aniso: q.aniso })); u('tMicro', arrayTexture(r, micro, q.micro, { aniso: q.aniso })); u('tFarm', imageTexture(r, farm, { srgb: true, aniso: q.aniso })); u('tFarmT', imageTexture(r, farmT, {})); this.ctlC = bitmapPixels(C, 1024, 1024); this.ctlA = bitmapPixels(A, 1024, 1024); this.farmTreePx = bitmapPixels(farmT, 512, 512);
    u('tCtl', arrayTexture(r, [A, B, C], 2048, { aniso: 1 })); U.tCtl.value && this.clampArr(U.tCtl.value); u('tSdf', imageTexture(r, sdf, { repeat: false, aniso: 4 })); this.sdfPx = bitmapPixels(sdf, 2048, 2048); for (const b of [...meso, ...micro, farm, farmT, A, B, C, sdf]) b.close && b.close();
  }
  clampArr(t) { const gl = this.gl, g = this.r.properties.get(t).__webglTexture; gl.bindTexture(gl.TEXTURE_2D_ARRAY, g); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.r.resetState(); }
  setWorld(world) { this.wd = world; setupAirfields(world, this); this.terrain = new Terrain(this.r, world, this.q); this.world.add(this.terrain.mesh); }
  add(m) { this.modules.push(m); return m; }
  resize(w, h) { // css pixels * dpr already applied
    const k = Math.min(1, Math.sqrt(this.q.mp * 1e6 / (w * h))), H = Math.round(h * k), W = Math.round(w * k); this.W = W; this.H = H; this.r.setSize(W, H, false); this.setScale(this.scale, true);
  }
  setScale(s, force) { const w = Math.max(64, Math.round(this.W * s)), h = Math.max(64, Math.round(this.H * s)); if (!force && Math.abs(w - this.w) < 4) return; this.scale = s; this.w = w; this.h = h; if (this.sceneRT) { this.sceneRT.depthTexture.dispose(); this.sceneRT.dispose(); } const t = this.sceneRT = rt(w, h, { depth: true, min: THREE.NearestFilter, mag: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); u('tScene', null).value = t.texture; u('tDepth', null).value = t.depthTexture; this.post.size(this.W, this.H, w, h); for (const m of this.modules) m.resize && m.resize(w, h, this.W, this.H); this.cam.aspect = this.W / this.H; }
  // cheaper distance work without a reload: 0 = as the preset says, 1 and 2 = lighter
  lite(n) { const q = this.q; U.uLodR.value = q.lodRange * [1, 0.85, 0.7][n]; if (this.trees) { this.trees.R = q.treeDist * [1, 0.72, 0.5][n]; U.uTreeR.value.x = this.trees.R; } if (this.clouds) { this.clouds.div = Math.min(4, q.cloud.div + n); this.clouds.resize(this.w, this.h); } }
  // sun and moon from local solar time; day length is real, seasons are not
  setSky(hour, opt = {}) {
    const a = (hour - 12) / 24 * 2 * Math.PI, lat = 31 * Math.PI / 180, dec = 0.16, S = U.uSun.value; S.y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(a); S.x = -Math.cos(dec) * Math.sin(a); S.z = Math.cos(lat) * Math.sin(dec) * -1 + Math.sin(lat) * Math.cos(dec) * Math.cos(a); S.normalize();
    const b = a + Math.PI * 0.86, M = U.uMoon.value; M.y = Math.sin(lat) * Math.sin(-0.1) + Math.cos(lat) * Math.cos(0.1) * Math.cos(b) + 0.12; M.x = -Math.cos(0.1) * Math.sin(b); M.z = 0.1 + Math.sin(lat) * Math.cos(0.1) * Math.cos(b); M.normalize();
    const night = smooth(-0.02, -0.16, S.y); this.night = night; U.uMoonE.value.set(0.0125, 0.0145, 0.019).multiplyScalar(night * smooth(-0.05, 0.1, M.y)); U.uStars.value = night * 0.036; U.uLights.value = smooth(0.06, -0.06, S.y); U.uLoc.value.x = mix(0.70, 0.86, night); this.hour = hour;
    const R = this.tmp.makeRotationAxis(new THREE.Vector3(0, Math.sin(lat), -Math.cos(lat)).normalize(), a); U.uStarR.value.setFromMatrix4(R);
  }
  sunAt(y) { const s = U.uSun.value, t = sunTransCPU(Math.max(y, 1) / 1000, s.y, U.uAtm.value.x), e = U.uSunE.value; return [t[0] * e.x, t[1] * e.y, t[2] * e.z]; }
  render(dt, v) { // v: {pos, quat, fov, near, air: texture|null}
    const r = this.r, c = this.cam, P = this.pos.copy(v.pos); r.info.reset(); this.time += dt; U.uTime.value = this.time % 3600; this.frame++;
    c.fov = v.fov; c.near = v.near; c.far = 420000; c.quaternion.copy(v.quat); c.position.set(0, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.root.position.set(-P.x, -P.y, -P.z);
    const ty = Math.tan(c.fov * Math.PI / 360), tx = ty * c.aspect, R = U.uCamR.value, e = c.matrixWorld.elements; R[0].set(-e[8], -e[9], -e[10]); R[1].set(e[0] * tx, e[1] * tx, e[2] * tx); R[2].set(e[4] * ty, e[5] * ty, e[6] * ty);
    this.vpU.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const [jx, jy] = HALTON[this.frame % (this.scale < 0.9 ? 16 : 8)]; const J = U.uJit.value.set(jx * 2 / this.w, jy * 2 / this.h); if (this.noJit) J.set(0, 0); c.projectionMatrix.elements[8] -= J.x; c.projectionMatrix.elements[9] -= J.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    U.uVP.value.copy(this.vp); U.uCam.value.copy(P); const M = 8192, md = x => ((x % M) + M) % M; U.uCamM.value.set(md(P.x), md(P.z)); U.uCamKm.value = Math.max(P.y / 1000, 0.002); U.uNF.value.set(c.near, c.far); U.uDCam.value.set(P.x - this.prev.x, P.y - this.prev.y, P.z - this.prev.z); U.uPrevVP.value.copy(this.prevVP); if (U.uDCam.value.length() > 600) this.post.reset = 1;
    const m = this.vpU.elements, pl = this.planes, set = (p, a, b, c2, d) => { const l = Math.hypot(a, b, c2); p.set(a / l, b / l, c2 / l, d / l); }; set(pl[0], m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]); set(pl[1], m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]); set(pl[2], m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]); set(pl[3], m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]); set(pl[4], m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);
    const sc = this.sunAt(Math.max(P.y, 0)), g = U.uGround.value; const lit = Math.max(0, U.uSun.value.y) / Math.PI; g.set(0.10 * sc[0] * lit + 0.006, 0.11 * sc[1] * lit + 0.008, 0.07 * sc[2] * lit + 0.011); if (this.night > 0.5) g.multiplyScalar(0.12);
    { const w = this.sunAt(600), l = 0.2126 * w[0] + 0.7152 * w[1] + 0.0722 * w[2], k = 0.235 * smooth(-0.02, 0.06, U.uSun.value.y) + 0.40 * smooth(0.08, 0.6, U.uSun.value.y); if (l > 1e-4) U.uWB.value.set(Math.min(2, l / w[0]) ** k, Math.min(2, l / w[1]) ** k, Math.min(5, l / w[2]) ** k); else U.uWB.value.set(1, 1, 1); /* how far the eye gets used to the colour of the sun */ }
    this.atm.update(); this.terrain.updateShadow(this.frame < 2 || this.post.reset); this.terrain.select(P, pl);
    this.agl = P.y - Math.max(0, this.wd.heightFast(P.x, P.z)); if (this.craftPose) this.craftPose(dt); this.shadows.update(this.air && this.air.craft);
    for (const k of this.modules) k.before && k.before(this, dt, v);
    r.setRenderTarget(this.sceneRT); r.setClearColor(0x000000, 1); r.clear(true, true, false); r.render(this.world, c);
    for (const k of this.modules) k.after && k.after(this, dt, v);
    this.post.run(v.air || null, dt, null); this.prevVP.copy(this.vpU); this.prev.copy(P);
  }
}
