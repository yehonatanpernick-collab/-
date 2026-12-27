// Grand Canyon world: real elevation data, procedural rock strata, river, sky and atmosphere.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(-0.86, 0.41, 0.31).normalize();
export const uniforms = {
  uSun: { value: SUN },
  uTime: { value: 0 },
};

// ---------- atmosphere shared by every material ----------
const SKY_GLSL = /* glsl */`
vec3 skyBase(vec3 d, vec3 sun) {
  float up = clamp(d.y, 0.0, 1.0);
  float mu = max(dot(d, sun), 0.0);
  float side = dot(normalize(d.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5;
  vec3 horizon = mix(vec3(0.36, 0.47, 0.66), vec3(0.98, 0.60, 0.34), pow(max(side, 0.0), 2.2));
  vec3 mid = mix(vec3(0.16, 0.32, 0.62), vec3(0.42, 0.42, 0.56), pow(max(side, 0.0), 3.0));
  vec3 zenith = vec3(0.035, 0.11, 0.33);
  vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, up));
  c = mix(c, zenith, smoothstep(0.18, 0.85, up));
  c += vec3(1.0, 0.55, 0.22) * pow(mu, 6.0) * 0.35;
  c += vec3(1.0, 0.72, 0.42) * pow(mu, 48.0) * 0.6;
  return c;
}
vec3 applyAtmos(vec3 col, vec3 wp, vec3 cam, vec3 sun) {
  vec3 v = wp - cam;
  float dist = length(v);
  vec3 d = v / max(dist, 1e-3);
  float b = 1.0 / 650.0;
  float dy = abs(d.y) < 1e-3 ? 1e-3 : d.y;
  float dense = 0.000055 * exp(-max(cam.y - 700.0, -200.0) * b);
  float od = clamp(dense * (1.0 - exp(-dist * dy * b)) / (dy * b), 0.0, 1.6);
  vec3 ext = exp(-dist * vec3(0.000016, 0.000024, 0.000040) - od);
  vec3 ins = skyBase(normalize(vec3(d.x, max(d.y, 0.0) * 0.5 + 0.03, d.z)), sun);
  ins = mix(ins, ins * vec3(0.78, 0.9, 1.12), 0.5);
  return col * ext + ins * (1.0 - ext);
}
`;

/** Replace three.js fog with the atmosphere so jets, smoke and terrain all match. */
export function installAtmosphere(scene) {
  const s = `vec3(${SUN.x.toFixed(5)}, ${SUN.y.toFixed(5)}, ${SUN.z.toFixed(5)})`;
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vAtmosWorld;\n#endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vAtmosWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;\n#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vAtmosWorld; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;\n${SKY_GLSL}\n#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n gl_FragColor.rgb = applyAtmos(gl_FragColor.rgb, vAtmosWorld, cameraPosition, ${s});\n#endif`;
  scene.fog = new THREE.Fog(0x000000, 1, 2);
}

// ---------- procedural textures ----------
function tileNoise(size, octaves, base, seed, ridged) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  let rnd = seed;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (let o = 0; o < octaves; o++) {
    const n = base << o;
    const lat = new Float32Array(n * n).map(rand);
    for (let y = 0; y < size; y++) {
      const fy = y / size * n, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const r0 = (y0 % n) * n, r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = x / size * n, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % n;
        let v = (lat[r0 + x0] * (1 - sx) + lat[r0 + x1] * sx) * (1 - sy) + (lat[r1 + x0] * (1 - sx) + lat[r1 + x1] * sx) * sy;
        if (ridged) { v = 1 - Math.abs(v * 2 - 1); v *= v; }
        out[y * size + x] += v * amp;
      }
    }
    total += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function dataTex(data, w, h, { repeat = false, format = THREE.RGBAFormat, type = THREE.UnsignedByteType, nearest = false, mip = true } = {}) {
  const t = new THREE.DataTexture(data, w, h, format, type);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  t.minFilter = nearest ? THREE.NearestFilter : mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mip && !nearest;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** RG = bump normal, B = height, A = broad colour variation. */
function rockTexture() {
  const S = 512;
  const a = tileNoise(S, 6, 4, 11, true), b = tileNoise(S, 7, 8, 37, false), c = tileNoise(S, 4, 3, 91, false);
  const h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = a[i] * 0.65 + b[i] * 0.35;
  const px = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const dx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S];
    const dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    px[i * 4] = Math.max(0, Math.min(255, 128 - dx * 900));
    px[i * 4 + 1] = Math.max(0, Math.min(255, 128 - dy * 900));
    px[i * 4 + 2] = h[i] * 255;
    px[i * 4 + 3] = c[i] * 255;
  }
  return dataTex(px, S, S, { repeat: true });
}

/** Colour by elevation following the real Grand Canyon formations. */
function strataTexture() {
  const layers = [ // [top elevation m, colour A, colour B]
    [920, '#3a2e2b', '#54423a'],   // Vishnu schist
    [1020, '#6f4a37', '#8d6448'],  // Tapeats sandstone
    [1180, '#7d7558', '#9a8a66'],  // Bright Angel shale
    [1270, '#8f7154', '#a5896a'],  // Muav limestone
    [1460, '#94432b', '#b05a38'],  // Redwall
    [1720, '#8c3f2a', '#b9744c'],  // Supai group
    [1810, '#7e2f1f', '#9d422b'],  // Hermit shale
    [1930, '#cfae7e', '#ead3a6'],  // Coconino sandstone
    [2030, '#9f7a5c', '#c3a584'],  // Toroweap
    [2700, '#b7a182', '#d8c8a8'],  // Kaibab limestone
  ];
  const N = 2048, lo = 600, hi = 2700;
  const px = new Uint8Array(N * 4);
  let rnd = 7;
  const rand = () => ((rnd = (rnd * 48271) % 2147483647) / 2147483647);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  let bandLeft = 0, mix = 0, shade = 1;
  for (let i = 0; i < N; i++) {
    const e = lo + (hi - lo) * i / N;
    const L = layers.find(l => e < l[0]) || layers[layers.length - 1];
    if (bandLeft-- <= 0) { bandLeft = 2 + rand() * rand() * 22; mix = rand(); shade = 0.8 + rand() * 0.34; }
    const A = hex(L[1]), B = hex(L[2]);
    for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.min(255, (A[k] + (B[k] - A[k]) * mix) * shade);
    px[i * 4 + 3] = 255;
  }
  const t = dataTex(px, N, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- asset decoding ----------
async function loadPixels(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const cv = document.createElement('canvas');
  cv.width = bmp.width; cv.height = bmp.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  return { data: ctx.getImageData(0, 0, bmp.width, bmp.height).data, size: bmp.width };
}

function decodeHeights(px, scale) {
  const h = new Float32Array(px.size * px.size);
  for (let i = 0; i < h.length; i++) h[i] = (px.data[i * 4] * 256 + px.data[i * 4 + 1]) * scale;
  return h;
}

function bakeNormals(h, size, cell, extra) {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = (h[y * size + Math.min(x + 1, size - 1)] - h[y * size + Math.max(x - 1, 0)]) / (2 * cell);
    const dz = (h[Math.min(y + 1, size - 1) * size + x] - h[Math.max(y - 1, 0) * size + x]) / (2 * cell);
    const l = Math.hypot(dx, 1, dz);
    out[i * 4] = (-dx / l * 0.5 + 0.5) * 255;
    out[i * 4 + 1] = (-dz / l * 0.5 + 0.5) * 255;
    out[i * 4 + 2] = extra ? extra.data[i * 4] : 255;      // sun shadow
    out[i * 4 + 3] = extra ? extra.data[i * 4 + 1] : 235;  // ambient occlusion
  }
  return out;
}

// ---------- terrain ----------
const TERRAIN_VERT = /* glsl */`
uniform highp sampler2D uHeight;
uniform float uSize, uWorld, uDrop;
uniform vec2 uCentre;
varying vec3 vWorld;
float texel(ivec2 p) { return texelFetch(uHeight, clamp(p, ivec2(0), ivec2(int(uSize) - 1)), 0).r; }
float heightAt(vec2 xz) {
  vec2 p = (xz - uCentre + uWorld * 0.5) / uWorld * uSize;
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  return mix(mix(texel(i), texel(i + ivec2(1, 0)), f.x), mix(texel(i + ivec2(0, 1)), texel(i + ivec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 wp = (modelMatrix * vec4(position.x, 0.0, position.z, 1.0)).xyz;
  wp.y = heightAt(wp.xz) - position.y * 60.0 - uDrop;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const TERRAIN_FRAG = /* glsl */`
uniform sampler2D uMap, uRiver, uRock, uStrata, uAerial, uPhoto;
uniform float uSize, uWorld, uNearWorld, uTime;
uniform vec2 uCentre;
uniform vec3 uSun;
varying vec3 vWorld;
${SKY_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 wp = vWorld;
  #ifdef FAR
  if (max(abs(wp.x), abs(wp.z)) < uNearWorld * 0.5 - 30.0) discard;
  #endif
  vec2 uv = (wp.xz - uCentre + uWorld * 0.5) / uWorld + 0.5 / uSize;
  vec4 m = texture2D(uMap, uv);
  vec2 nxz = m.xy * 2.0 - 1.0;
  vec3 N = normalize(vec3(nxz.x, sqrt(max(1.0 - dot(nxz, nxz), 0.01)), nxz.y));
  float shadow = m.z, ao = m.w;
  float dist = length(wp - cameraPosition);

  // triplanar rock detail at two scales
  vec3 w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z;
  vec4 bigX = texture2D(uRock, wp.zy / vec2(610.0, 340.0)), bigY = texture2D(uRock, wp.xz / 730.0), bigZ = texture2D(uRock, wp.xy / vec2(610.0, 340.0));
  vec4 midX = texture2D(uRock, wp.zy / vec2(97.0, 61.0)), midY = texture2D(uRock, wp.xz / 113.0), midZ = texture2D(uRock, wp.xy / vec2(97.0, 61.0));
  vec4 big = bigX * w.x + bigY * w.y + bigZ * w.z;
  vec4 mid = midX * w.x + midY * w.y + midZ * w.z;
  vec3 bump = vec3(0.0);
  vec2 bx = bigX.xy * 2.0 - 1.0 + (midX.xy * 2.0 - 1.0) * 0.7;
  vec2 by = bigY.xy * 2.0 - 1.0 + (midY.xy * 2.0 - 1.0) * 0.7;
  vec2 bz = bigZ.xy * 2.0 - 1.0 + (midZ.xy * 2.0 - 1.0) * 0.7;
  // scanned rock: RG = normal, B = albedo detail
  vec3 sx = texture2D(uPhoto, wp.zy / vec2(70.0, 52.0)).rgb, sy = texture2D(uPhoto, wp.xz / 64.0).rgb, sz = texture2D(uPhoto, wp.xy / vec2(70.0, 52.0)).rgb;
  float photoK = 1.0 - smoothstep(600.0, 3200.0, dist);
  float grain = mix(0.5, sx.b * w.x + sy.b * w.y + sz.b * w.z, photoK);
  bx += (sx.xy * 2.0 - 1.0) * 0.55 * photoK; by += (sy.xy * 2.0 - 1.0) * 0.55 * photoK; bz += (sz.xy * 2.0 - 1.0) * 0.55 * photoK;
  float nearK = 1.0 - smoothstep(250.0, 1400.0, dist);
  if (nearK > 0.0) {
    vec4 fx = texture2D(uRock, wp.zy / vec2(17.0, 11.0)), fy = texture2D(uRock, wp.xz / 19.0), fz = texture2D(uRock, wp.xy / vec2(17.0, 11.0));
    bx += (fx.xy * 2.0 - 1.0) * 0.6 * nearK; by += (fy.xy * 2.0 - 1.0) * 0.6 * nearK; bz += (fz.xy * 2.0 - 1.0) * 0.6 * nearK;
    mid.b = mix(mid.b, mid.b * (0.55 + (fx.b * w.x + fy.b * w.y + fz.b * w.z) * 0.9), nearK);
  }
  bump += vec3(0.0, bx.y, bx.x) * w.x + vec3(by.x, 0.0, by.y) * w.y + vec3(bz.x, bz.y, 0.0) * w.z;
  vec3 n = normalize(N + bump * 0.85);

  float slope = clamp(N.y, 0.0, 1.0);
  float warp = (big.a - 0.5) * 46.0 + (mid.b - 0.5) * 14.0;
  vec3 rock = texture2D(uStrata, vec2((wp.y + warp - 600.0) / 2100.0, 0.5)).rgb;
  // desert varnish: dark vertical streaks on sheer walls
  float cliff = 1.0 - smoothstep(0.45, 0.72, slope);
  float streak = texture2D(uRock, vec2((wp.x + wp.z) / 230.0, wp.y / 1900.0)).a;
  rock *= 1.0 - cliff * smoothstep(0.52, 0.72, streak) * 0.45;
  rock *= 0.62 + mid.b * 0.62 + (big.b - 0.5) * 0.35;
  // talus and soil on gentle slopes
  vec3 soil = mix(vec3(0.21, 0.11, 0.062), vec3(0.34, 0.23, 0.13), smoothstep(1750.0, 2100.0, wp.y));
  soil = mix(soil, vec3(0.16, 0.14, 0.085), smoothstep(0.5, 0.62, big.a) * 0.7);
  float flatK = smoothstep(0.68, 0.9, slope);
  vec3 alb = mix(rock, soil * (0.7 + mid.b * 0.6), flatK * 0.82);
  // juniper and pinyon scrub
  vec2 cellP = wp.xz / 9.0;
  float tuft = smoothstep(0.34, 0.1, length(fract(cellP) - 0.5 - (vec2(hash(floor(cellP)), hash(floor(cellP) + 7.0)) - 0.5) * 0.5));
  float cover = smoothstep(0.62, 0.9, slope) * smoothstep(0.36, 0.62, big.a + mid.a * 0.3 - 0.15) * smoothstep(1100.0, 2100.0, wp.y);
  float veg = mix(tuft * step(hash(floor(cellP) + 3.0), 0.75), 0.26, smoothstep(700.0, 2600.0, dist)) * cover;
  alb = mix(alb, vec3(0.028, 0.048, 0.018), veg);

  // real aerial photography: strongest on ground seen from above, a tint on the walls
  vec2 auv = (wp.xz - uCentre + uWorld * 0.5) / uWorld;
  vec3 photo = texture2D(uAerial, auv).rgb;
  float flatness = smoothstep(0.45, 0.88, slope);
  float shade = clamp(sqrt(dot(photo, vec3(0.3, 0.59, 0.11)) / 0.17), 0.62, 1.3);   // gullies, ledges, scrub
  alb *= mix(1.0, shade, mix(0.25, 0.8, flatness));
  alb = mix(alb, photo * vec3(1.15, 0.9, 0.7), 0.22 * flatness);
  float green = smoothstep(-0.008, 0.012, photo.g - photo.r) * flatness;               // forest on the rims
  alb = mix(alb, photo * 0.8, green * 0.85);
  alb *= 0.5 + grain;

  float ndl = max(dot(n, uSun), 0.0);
  float soft = max(dot(N, uSun), 0.0);
  vec3 sunCol = vec3(1.0, 0.70, 0.43) * 5.2;
  vec3 skyAmb = vec3(0.20, 0.29, 0.50) * (0.55 + 0.45 * n.y);
  vec3 bounce = vec3(0.34, 0.15, 0.07) * (1.0 - n.y * 0.6);
  float cav = mix(1.0, smoothstep(0.15, 0.65, mid.b), 0.4);
  vec3 col = alb * (sunCol * ndl * shadow * step(0.001, soft + 0.2) + (skyAmb + bounce) * ao * cav * 1.15);

  // Colorado river
  #ifndef FAR
  float river = texture2D(uRiver, uv).r;
  if (river > 0.01) {
    vec2 r1 = texture2D(uRock, wp.xz / 90.0 + uTime * vec2(0.021, 0.008)).xy * 2.0 - 1.0;
    vec2 r2 = texture2D(uRock, wp.xz / 31.0 - uTime * vec2(0.012, 0.043)).xy * 2.0 - 1.0;
    vec3 wn = normalize(vec3((r1.x + r2.x) * 0.16, 1.0, (r1.y + r2.y) * 0.16));
    vec3 V = normalize(cameraPosition - wp);
    float fres = 0.03 + 0.97 * pow(clamp(1.0 - dot(V, wn), 0.0, 1.0), 5.0);
    vec3 R = reflect(-V, wn); R.y = abs(R.y);
    vec3 refl = skyBase(R, uSun);
    refl = mix(rock * 0.25, refl, smoothstep(0.05, 0.45, R.y));
    vec3 body = vec3(0.012, 0.055, 0.045) * (0.6 + shadow);
    vec3 water = mix(body, refl, fres);
    water += vec3(1.0, 0.72, 0.42) * pow(max(dot(R, uSun), 0.0), 260.0) * 14.0 * shadow;
    float foam = smoothstep(0.62, 0.8, texture2D(uRock, wp.xz / 44.0 + uTime * vec2(0.05, 0.02)).b) * smoothstep(0.55, 0.7, texture2D(uRock, wp.xz / 500.0).a);
    water = mix(water, vec3(0.55, 0.6, 0.62) * (0.35 + shadow), foam * 0.6);
    col = mix(col, water, smoothstep(0.15, 0.75, river));
  }
  #endif
  gl_FragColor = vec4(applyAtmos(col, wp, cameraPosition, uSun), 1.0);
}`;

function gridGeometry(n) {
  const pos = [], idx = [];
  for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) pos.push(x / n, 0, z / n);
  const at = (x, z) => z * (n + 1) + x;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++)
    idx.push(at(x, z), at(x, z + 1), at(x + 1, z), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1));
  // skirts hide the seams between levels of detail
  const edges = [i => [i, 0], i => [n, i], i => [n - i, n], i => [0, n - i]];
  for (const e of edges) {
    const start = pos.length / 3;
    for (let i = 0; i <= n; i++) { const [x, z] = e(i); pos.push(x / n, 1, z / n); }
    for (let i = 0; i < n; i++) {
      const a = at(...e(i)), b = at(...e(i + 1)), c = start + i, d = start + i + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class World {
  static async load(scene, onProgress) {
    const tex = new THREE.TextureLoader();
    const meta = await (await fetch('assets/world.json')).json();
    onProgress(0.15);
    const [terrain, light, far, aerial, aerialFar, photo] = await Promise.all([
      loadPixels('assets/terrain.png'), loadPixels('assets/light.png'), loadPixels('assets/far.png'),
      tex.loadAsync('assets/aerial.jpg'), tex.loadAsync('assets/aerial_far.jpg'), tex.loadAsync('assets/rock.jpg'),
    ]);
    for (const t of [aerial, aerialFar, photo]) { t.flipY = false; t.anisotropy = 8; }
    aerial.colorSpace = aerialFar.colorSpace = THREE.SRGBColorSpace;
    photo.wrapS = photo.wrapT = THREE.RepeatWrapping;
    onProgress(0.5);
    return new World(scene, meta, terrain, light, far, { aerial, aerialFar, photo });
  }

  constructor(scene, meta, terrain, light, far, maps) {
    this.meta = meta;
    this.size = meta.size; this.world = meta.world; this.cell = meta.world / meta.size;
    this.half = meta.world / 2;
    this.heights = decodeHeights(terrain, meta.heightScale);
    this.farHeights = decodeHeights(far, meta.heightScale);
    this.farSize = far.size;
    this.light = light;
    this.riverMask = new Uint8Array(this.size * this.size);
    for (let i = 0; i < this.riverMask.length; i++) this.riverMask[i] = terrain.data[i * 4 + 2];
    this.river = meta.river.map(p => new THREE.Vector3(p[0], p[1], p[2]));

    SUN.fromArray(meta.sun).normalize();

    const rock = rockTexture(), strata = strataTexture();
    const base = (heights, size, world, normals, river, centre, drop, aerial) => ({
      uAerial: { value: aerial }, uPhoto: { value: maps.photo },
      uHeight: { value: dataTex(heights, size, size, { format: THREE.RedFormat, type: THREE.FloatType, nearest: true }) },
      uMap: { value: dataTex(normals, size, size) },
      uRiver: { value: river },
      uRock: { value: rock }, uStrata: { value: strata },
      uSize: { value: size }, uWorld: { value: world }, uNearWorld: { value: this.world },
      uCentre: { value: centre }, uDrop: { value: drop },
      uSun: uniforms.uSun, uTime: uniforms.uTime,
    });

    const riverTex = dataTex(this.riverMask, this.size, this.size, { format: THREE.RedFormat });
    const material = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG,
      uniforms: base(this.heights, this.size, this.world, bakeNormals(this.heights, this.size, this.cell, light), riverTex, new THREE.Vector2(), 0, maps.aerial),
    });

    // near field: chunks with distance based level of detail
    const CH = 24, SEG = 64;
    const geos = [64, 32, 16, 8].map(gridGeometry);
    this.chunks = [];
    const cw = this.world / CH;
    for (let cz = 0; cz < CH; cz++) for (let cx = 0; cx < CH; cx++) {
      let lo = 1e9, hi = -1e9;
      for (let z = cz * SEG; z <= Math.min((cz + 1) * SEG, this.size - 1); z += 2)
        for (let x = cx * SEG; x <= Math.min((cx + 1) * SEG, this.size - 1); x += 2) {
          const v = this.heights[z * this.size + x]; lo = Math.min(lo, v); hi = Math.max(hi, v);
        }
      const mesh = new THREE.Mesh(geos[3], material);
      mesh.position.set(-this.half + cx * cw, 0, -this.half + cz * cw);
      mesh.scale.set(cw, 1, cw);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.updateMatrixWorld(true);
      scene.add(mesh);
      const box = new THREE.Box3(new THREE.Vector3(mesh.position.x, lo - 80, mesh.position.z),
        new THREE.Vector3(mesh.position.x + cw, hi + 20, mesh.position.z + cw));
      this.chunks.push({ mesh, box });
    }
    this.geos = geos;

    // far field
    const F = meta.far;
    const farRiver = dataTex(new Uint8Array(4), 1, 1);
    const farMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG, defines: { FAR: '' },
      uniforms: base(this.farHeights, this.farSize, F.world, bakeNormals(this.farHeights, this.farSize, F.world / this.farSize, null), farRiver, new THREE.Vector2(F.x, F.z), 14, maps.aerialFar),
    });
    const farMesh = new THREE.Mesh(gridGeometry(448), farMat);
    farMesh.position.set(F.x - F.world / 2, 0, F.z - F.world / 2);
    farMesh.scale.set(F.world, 1, F.world);
    farMesh.frustumCulled = false;
    scene.add(farMesh);

    this.sky = makeSky();
    scene.add(this.sky);
    this.frustum = new THREE.Frustum();
    this.pv = new THREE.Matrix4();
  }

  update(camera, detail = 1) {
    camera.updateMatrixWorld();
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const p = camera.position;
    for (const c of this.chunks) {
      c.mesh.visible = this.frustum.intersectsBox(c.box);
      if (!c.mesh.visible) continue;
      const d = c.box.distanceToPoint(p) / detail;
      c.mesh.geometry = this.geos[d < 1600 ? 0 : d < 4000 ? 1 : d < 8500 ? 2 : 3];
    }
    this.sky.position.copy(p);
  }

  height(x, z) {
    let data = this.heights, size = this.size, world = this.world, ox = 0, oz = 0;
    if (Math.abs(x) > this.half - 20 || Math.abs(z) > this.half - 20) {
      const F = this.meta.far; data = this.farHeights; size = this.farSize; world = F.world; ox = F.x; oz = F.z;
    }
    const px = Math.max(0, Math.min(size - 1.001, (x - ox + world / 2) / world * size));
    const pz = Math.max(0, Math.min(size - 1.001, (z - oz + world / 2) / world * size));
    const x0 = px | 0, z0 = pz | 0, fx = px - x0, fz = pz - z0, i = z0 * size + x0;
    return (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fz) + (data[i + size] * (1 - fx) + data[i + size + 1] * fx) * fz;
  }

  isWater(x, z) {
    const c = Math.round((x + this.half) / this.cell), r = Math.round((z + this.half) / this.cell);
    return c >= 0 && r >= 0 && c < this.size && r < this.size && this.riverMask[r * this.size + c] > 100;
  }

  /** 1 = lit by the sun, 0 = in the shadow of the canyon. */
  sunlight(p) {
    let d = 30;
    for (let i = 0; i < 44; i++) {
      if (this.height(p.x + SUN.x * d, p.z + SUN.z * d) > p.y + SUN.y * d) return 0;
      d += 30 + d * 0.09;
    }
    return 1;
  }
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: uniforms.uSun, uTime: uniforms.uTime, uRad: { value: 1 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform float uTime, uRad; varying vec3 vDir;
      ${SKY_GLSL}
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ v += a*noise(p); p = p*2.13 + 17.7; a *= 0.5; } return v; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = skyBase(d, uSun);
        float mu = max(dot(d, uSun), 0.0);
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.09) * 1.5 + uTime * 0.0035;
          float n = fbm(p + fbm(p * 0.6) * 1.4);
          float c = smoothstep(0.50, 0.86, n);
          float lit = clamp((n - fbm(p + uSun.xz * 0.16)) * 3.2 + 0.45, 0.0, 1.0);
          vec3 cc = mix(vec3(0.30, 0.29, 0.40), vec3(1.25, 0.82, 0.56), lit);
          cc += vec3(1.6, 0.9, 0.45) * pow(mu, 8.0) * (1.0 - c * 0.7);
          col = mix(col, cc, c * smoothstep(0.015, 0.16, d.y) * 0.92);
          float cirrus = smoothstep(0.52, 0.95, fbm(d.xz / (d.y + 0.2) * vec2(1.1, 7.0) + 31.0));
          col += vec3(0.75, 0.55, 0.45) * cirrus * 0.22 * smoothstep(0.05, 0.3, d.y);
        }
        col += vec3(1.0, 0.78, 0.5) * smoothstep(0.99985, 0.99994, mu) * 30.0 * uRad;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
