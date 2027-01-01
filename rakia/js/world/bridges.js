// Draws the bridges described in span.js: a cable-stayed landmark over the bay, and concrete beams over the rivers.
import * as THREE from 'three';
import { Geo, PropSet } from './props.js';
import { pick, HEAD as TOP, mix } from '../core.js';
import { CONST, IRR } from '../render/glsl.js';
import { LAYER } from '../air/craft.js';
import { BAY, bayY, leg, stay, onBay, lay, FOOT, HEAD, PIER0, PIER } from './span.js';
const CON = [0.50, 0.49, 0.465, 0.85], PALE = [0.72, 0.715, 0.69, 0.6], DARK = [0.34, 0.335, 0.32, 0.9], ASPH = [0.062, 0.064, 0.068, 0.85], LINE = [0.60, 0.60, 0.57, 0.7], POLE = [0.42, 0.43, 0.44, 0.4, 0.7], LAMP = [1, 0.80, 0.55, 0.2, 0, 1.3], RAIL = [0.58, 0.58, 0.56, 0.55, 0.3], WALK = [0.25, 0.245, 0.235, 0.9], EDGE = [0.43, 0.42, 0.395, 0.9];
// the towers are lit from the road and from their feet: brightest just above the lamps, fading towards the top
const lit = y => [...PALE, 0, y < 52 ? mix(0.0016, 0.0035, Math.max(0, y) / 52) : mix(0.0085, 0.0022, Math.min(1, (y - 52) / 140) ** 0.7)];
// a quad that always faces the side it is meant for; k2: material of its far edge
function face(g, a, b, c, d, k, n, k2) { const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), w = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; const V = [[a, k], [b, k], [c, k2 || k], [d, k2 || k]]; if (w < 0) V.reverse(); const l = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) * Math.sign(w || 1), N = [(u[1] * v[2] - u[2] * v[1]) / l, (u[2] * v[0] - u[0] * v[2]) / l, (u[0] * v[1] - u[1] * v[0]) / l], i = V.map(([p, m]) => g.v(p, N, m)); g.ix.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
// a beam between two rectangular sections [x, y, z, width, depth]
function loft(g, p, q, k, k2) { const S = ([x, y, z, w, d]) => [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], A = S(p), B = S(q), N = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(g, A[i], A[j], B[j], B[i], k, N[i], k2); } face(g, ...B, k2 || k, [0, 1, 0]); }
// the great bridge in its own frame: x across, z along
function bayGeo(wd, lights, cables) {
  const glow = (k, e) => [...k.slice(0, 4), k[4] || 0, e], ASPH2 = glow(ASPH, 0.085), CON2 = glow(CON, 0.011), RAIL2 = glow(RAIL, 0.008), LINE2 = glow(LINE, 0.014); // the road lies in the light of its own lamps
  const g = new Geo(), W = BAY.wide, H = BAY.half, n = 92, G = BAY.girder;
  for (let i = 0; i < n; i++) { const z0 = -H + 2 * H * i / n, z1 = -H + 2 * H * (i + 1) / n, y0 = bayY(z0), y1 = bayY(z1), strip = (xa, ya, xb, yb, k, nn) => face(g, [xa, y0 + ya, z0], [xb, y0 + yb, z0], [xb, y1 + yb, z1], [xa, y1 + ya, z1], k, nn);
    strip(-W, 0, W, 0, ASPH2, [0, 1, 0]); for (const s of [-1, 1]) { strip(s * W, 0, s * W, -0.9, glow(CON, 0.004), [s, 0, 0]); strip(s * W, -0.9, s * 8.4, -G, DARK, [s * 0.4, -1, 0]); strip(s * (W - 0.45), 1, s * (W - 0.45), 0, CON2, [-s, 0, 0]); strip(s * W, 1, s * W, 0, glow(RAIL, 0.004), [s, 0, 0]); strip(s * (W - 0.45), 1, s * W, 1, RAIL2, [0, 1, 0]); strip(s * 12.9, 0.03, s * 13.1, 0.03, LINE2, [0, 1, 0]); strip(s * 0.3, 0.8, s * 0.3, 0, CON2, [s, 0, 0]); } strip(-8.4, -G, 8.4, -G, DARK, [0, -1, 0]); strip(-0.3, 0.8, 0.3, 0.8, CON2, [0, 1, 0]);
    for (const x of [-8.9, -4.8, 4.8, 8.9]) for (const f of [0.15, 0.65]) { const a = mix(z0, z1, f), b = a + 4.5, p = y => bayY(y) + 0.03; face(g, [x - 0.09, p(a), a], [x + 0.09, p(a), a], [x + 0.09, p(b), b], [x - 0.09, p(b), b], LINE2, [0, 1, 0]); } }
  for (const P of [-BAY.tower, BAY.tower]) {
    for (const s of [-1, 1]) { const Y = [-10, 12, 30, 44, 62, 80, 98, 112, BAY.join]; for (let i = 0; i < Y.length - 1; i++) { const q = y => [s * leg(y), y, P, mix(4.2, 3.1, (y + 10) / 136), mix(7.4, 6.2, (y + 10) / 136)]; loft(g, q(Y[i]), q(Y[i + 1]), lit(Y[i]), lit(Y[i + 1])); } }
    loft(g, [0, BAY.join - 5, P, 7.6, 6.2], [0, BAY.join + 9, P, 5.2, 6.2], lit(BAY.join), lit(BAY.join + 9)); loft(g, [0, BAY.join + 9, P, 5.2, 6.2], [0, BAY.mast - 5, P, 4.2, 5.2], lit(BAY.join + 9), lit(BAY.mast)); loft(g, [0, BAY.mast - 5, P, 2.6, 3.4], [0, BAY.mast, P, 1.2, 1.6], POLE);
    const yd = bayY(P); g.box(0, yd - 8, P, 2 * leg(yd - 6), 3.8, 5, PALE); g.box(0, -6, P, 45, 9.2, 21, CON); g.box(0, 3.2, P, 41, 0.6, 17, CON);
    for (const o of [-1, 1]) for (let i = 0; i < BAY.stays; i++) { const [f, h] = stay(i), z = P + o * f; for (const s of [-1, 1]) cables.push([[s * FOOT, bayY(z) + 0.2, z], [s * HEAD, h, P + o * 1.6]]); }
    const [x, z] = onBay(P, 0); lights.add(x, BAY.mast + 1, z, [1, 0.03, 0.02], 4, 2, 1.6, 0, 0.45);
  }
  // land piers, from the last cable to the point where the road reaches the ground
  for (let u = PIER0; u < H; u += PIER) for (const s of [-1, 1]) { const [x, z] = onBay(s * u, 0), y = wd.heightFast(x, z), d = bayY(u) - G; if (d - y < 1) continue; loft(g, [0, y - 4, s * u, 11.5, 2], [0, d - 1.6, s * u, 11.5, 2], CON); g.box(0, d - 1.6, s * u, 17, 1.6, 2.8, CON); }
  for (let u = -H + 24, i = 0; u < H - 10; u += 36, i++) for (const s of [-1, 1]) { if (Math.abs(Math.abs(u) - BAY.tower) < 7) continue; const y = bayY(u); g.rod([s * 14.75, y, u], [s * 14.75, y + 10.5, u], 0.11, POLE, 5); g.rod([s * 14.75, y + 10.4, u], [s * 12.2, y + 10.9, u], 0.07, POLE, 4); g.box(s * 12, y + 10.75, u, 0.9, 0.16, 0.36, LAMP); const [x, z] = onBay(u, s * 12); lights.add(x, y + 10.6, z, [1, 0.74, 0.42], 1.75); }
  return g;
}
// one small bridge, relative to its middle: x east, y up, z south. It follows its road, and its ramps stand on solid walls.
function spanGeo(wd, b, lights) {
  const g = new Geo(), W = b.w, R = b.road, S = b.S, [n0, n1] = b.n, P = (s, t, h = 0) => [s[0] - b.x + s[3] * t, s[4] - b.y + h, s[1] - b.z - s[2] * t], ground = (s, t) => wd.height(s[0] + s[3] * t, s[1] - s[2] * t) - b.y, high = b.city ? 1.05 : 0.8, TAR = b.city ? [0.068, 0.061, 0.053, 0.85, 0, 0.15] : ASPH, PATH = b.city ? [...WALK, 0, 0.05] : WALK;
  for (let i = 0; i < S.length - 1; i++) { const p = S[i], q = S[i + 1], mid = i >= n0 && i < n1, strip = (xa, ya, xb, yb, k, t, up) => face(g, P(p, xa, ya), P(p, xb, yb), P(q, xb, yb), P(q, xa, ya), k, up ? [0, up, 0] : [p[3] * t, 0, -p[2] * t]);
    strip(-R, 0, R, 0, TAR, 0, 1); for (const s of [-1, 1]) { const e = s * (W - 0.34); if (b.city) { strip(s * R, 0, s * R, 0.16, CON, -s); strip(s * R, 0.16, e, 0.16, PATH, 0, 1); } else { strip(s * R, 0, e, 0, ASPH, 0, 1); strip(s * 3.84, 0.02, s * 3.98, 0.02, LINE, 0, 1); }
      strip(e, high, e, 0, EDGE, -s); strip(s * W, high, s * W, 0, EDGE, s); strip(e, high, s * W, high, EDGE, 0, 1); if (mid) strip(s * W, 0, s * W, -1, CON, s); else { const wall = o => { const c = P(o, s * W); return [c, [c[0], Math.min(ground(o, s * W), c[1]) - 1.5, c[2]]]; }, [a, c] = wall(p), [d, h] = wall(q); face(g, a, c, h, d, CON, [p[3] * s, 0, -p[2] * s]); } }
    if (mid) strip(-W, -1, W, -1, DARK, 0, -1); const m = (k, t) => { const a = P(p, t, 0.02), c = P(q, t, 0.02); return a.map((v, j) => mix(v, c[j], k)); }; for (const t of b.city ? [-R / 2, 0, R / 2] : [0]) face(g, m(0.2, t - 0.08), m(0.2, t + 0.08), m(0.75, t + 0.08), m(0.75, t - 0.08), LINE, [0, 1, 0]); }
  const beam = (s, t0, t1, top, low, half, k) => { const c = (t, h, o) => { const v = P(s, t); return [v[0] + s[2] * o, h, v[2] + s[3] * o]; }; for (const o of [-1, 1]) { face(g, c(t0, low, half * o), c(t1, low, half * o), c(t1, top, half * o), c(t0, top, half * o), k, [s[2] * o, 0, s[3] * o]); const t = o > 0 ? t1 : t0; face(g, c(t, low, -half), c(t, low, half), c(t, top, half), c(t, top, -half), k, [s[3] * o, 0, -s[2] * o]); } };
  for (const i of b.n) { const s = S[i], top = s[4] - b.y - 0.9; beam(s, -W, W, top, Math.min(ground(s, 0), ground(s, W), ground(s, -W), top) - 2, 0.6, CON); } // the ends of the span rest on walls
  const a0 = S[n0][5], a1 = S[n1][5], m = Math.max(2, Math.round((a1 - a0) / 25)); for (let j = 1; j <= m; j++) { let i = n0; while (S[i][5] < mix(a0, a1, j / (m + 1))) i++; const s = S[i], top = s[4] - b.y - 1, low = Math.min(ground(s, 3), ground(s, -3)) - 3; if (b.city) { beam(s, -W + 1, W - 1, top, low, 0.8, CON); continue; } beam(s, -4.6, 4.6, top, top - 0.8, 0.6, CON); if (top - low > 3.6) for (const t of [-3.1, 3.1]) { const c = P(s, t); g.rod([c[0], low, c[2]], [c[0], top - 0.7, c[2]], 0.55, CON, 8); } }
  if (b.city) for (let i = 2; i < S.length - 2; i += 4) for (const t of [-1, 1]) { const s = S[i], c = P(s, t * (W - 0.2)), d = P(s, t * (W - 2.2)); g.rod(c, [c[0], c[1] + 7.6, c[2]], 0.09, POLE, 5); g.rod([c[0], c[1] + 7.5, c[2]], [d[0], d[1] + 7.9, d[2]], 0.06, POLE, 4); lights.add(d[0] + b.x, d[1] + b.y + 7.7, d[2] + b.z, [1, 0.72, 0.40], 0.9); }
  return g;
}
// The stay cables, in the crisp layer: smooth lines that are never thinner than a pixel and grow paler instead.
class Cables {
  constructor(list) {
    const N = 8, P = [], D = [], S = [], ix = []; for (const [a, b] of list) { const [x0, z0] = onBay(a[2], a[0]), [x1, z1] = onBay(b[2], b[0]), A = [x0, a[1], z0], B = [x1, b[1], z1], d = B.map((v, i) => v - A[i]), l = Math.hypot(...d); for (let i = 0; i <= N; i++) { const f = i / N, o = P.length / 3; for (const s of [-1, 1]) { P.push(A[0] + d[0] * f, A[1] + d[1] * f - l * 0.022 * f * (1 - f), A[2] + d[2] * f); D.push(d[0] / l, d[1] / l, d[2] / l); S.push(s); } if (i < N) ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(D), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(S), 1)); g.setIndex(ix);
    const m = this.m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: pick('uCam', 'tDepth', 'uNF', 'uScr', 'uLayer', 'tIrr', 'uSun', 'uAirSun', 'uLights', 'uFog'),
      vertexShader: TOP + CONST + `in vec3 position; in vec3 aD; in float aS; uniform vec3 uCam; uniform mat4 viewMatrix,projectionMatrix; uniform vec2 uScr; out float q; out float w; out float vZ; out vec3 vD; out float vY; void main(){ vec3 r=position-uCam; vY=position.y; r.y-=dot(r.xz,r.xz)*(.5/EARTH); float z=max((projectionMatrix*viewMatrix*vec4(r,1.)).w,.1); float px=2.*z*uScr.y/projectionMatrix[1][1]; w=.19/px; float h=max(w,.5)+.5; r+=normalize(cross(aD,r)+1e-6)*aS*h*px; q=aS*h; vD=aD; gl_Position=projectionMatrix*viewMatrix*vec4(r,1.); vZ=gl_Position.w; }`,
      fragmentShader: TOP + CONST + IRR + LAYER + `uniform vec3 uSun,uAirSun; uniform vec4 uFog; uniform float uLights; in float q; in float w; in float vZ; in vec3 vD; in float vY; out vec4 o; void main(){ if(uLayer.x>.5&&vZ>worldZ()*1.001+.3) discard; float a=sat(max(w,.5)+.5-abs(q))*min(1.,w*2.)*exp(-vZ*(1./7000.+uFog.x)); if(a<.004) discard; float sd=dot(vD,uSun); vec3 c=vec3(.74,.74,.72)*(skyIrr(vec3(0.,1.,0.))*.62+uAirSun*.24*sqrt(max(0.,1.-sd*sd))+uLights*mix(.006,.002,sat((vY-50.)/140.))); o=vec4(c*a,a); }` })); m.frustumCulled = false; m.renderOrder = 8; this.s = new THREE.Scene(); this.s.add(m);
  }
  draw(r, c, eng) { if (Math.hypot(eng.pos.x - BAY.x, eng.pos.z - BAY.z) < 14000) r.render(this.s, c); }
}
export class Bridges {
  constructor(eng, wd, lights) {
    const cables = [], big = eng.add(new PropSet(eng, bayGeo(wd, lights, cables), 1, { far: 34000 })); eng.air.extra.push(new Cables(cables)); big.items.push({ x: BAY.x, y: 0, z: BAY.z, yaw: Math.atan2(BAY.ux, BAY.uz) });
    for (const b of lay(wd)) eng.add(new PropSet(eng, spanGeo(wd, b, lights), 1, { far: 11000 })).items.push({ x: b.x, y: b.y, z: b.z });
  }
}
