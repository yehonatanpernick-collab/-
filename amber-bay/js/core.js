// Shared state, maths and noise used by every module.
import * as T from 'three';
export const G = { quality: 'high', mobile: false, chunksReady: false };
export const U = { uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uWind: { value: 1 } };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
// smooth turning: the heading follows `to` like a critically damped spring, never faster than `mx` rad/s
export const swing = (o, to, w, dt, mx = 9) => { if (dt <= 0) return; const x = -angDiff(o.yaw, to), v = o.yr || 0, j = v + w * x, e = Math.exp(-w * dt), d = clamp((x + j * dt) * e - x, -mx * dt, mx * dt); o.yr = clamp((v - w * j * dt) * e, -mx, mx); o.yaw += d; };
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{ const r = rng(90210), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = r() * TAU; GX[i] = Math.cos(a); GY[i] = Math.sin(a); } }
export function noise(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), xi = X & 255, yi = Y & 255;
  const a = P[P[xi] + yi], b = P[P[xi + 1] + yi], c = P[P[xi] + yi + 1], d = P[P[xi + 1] + yi + 1];
  const n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy, n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
  return (n0 + (n1 - n0) * u + (n2 + (n3 - n2) * u - n0 - (n1 - n0) * u) * v) * 1.5;
}
export function fbm(x, y, o = 5) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; }
export function ridge(x, y, o = 5) { let s = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y)) * 1.25; n = Math.max(0, n); n *= n * w; w = clamp(n * 1.6, 0, 1); s += a * n; x = x * 2.05 + 5.3; y = y * 2.05 + 1.7; a *= .5; } return s; }
export const V3 = (x, y, z) => new T.Vector3(x, y, z);
export const load = { mgr: new T.LoadingManager() };
export function tex(name, { srgb = false, rep = true, aniso = 8 } = {}) {
  const t = new T.TextureLoader(load.mgr).load('assets/' + name + '.webp'); if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; return t;
}
