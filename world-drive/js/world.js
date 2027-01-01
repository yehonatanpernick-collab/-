// World: real terrain (AWS/Mapzen DEM), Sentinel-2 imagery, Overture/OSM buildings, roads, runways and water.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ATM } from './sky.js';
import { SURF, PLACE, KERB, GRASS, GROUND_PARS, GROUND_MAIN, GROUND_NORMAL, layersOf, layerInfo, roadMaterials, fillets } from './ground.js';
import { facade } from './facade.js';
export const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// decode embedded textures through <img>: a strict content security policy may refuse fetch() on blob: URLs
gltf.register(p => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'img_textures' }; });
const { clamp, smoothstep, lerp } = T.MathUtils;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const tick = () => new Promise(r => setTimeout(r));

export const WORLDS = {
  telaviv: { name: 'תל אביב', land: 'ישראל', car: [-1500, 470], air: 'נתב״ג', runway: 0, hour: 17.2, walls: ['#e9e4da', '#d8d0c2', '#f1eee8', '#c9bda9'], roof: 'flat', tree: ['palm', 'broad'] },
  jerusalem: { name: 'ירושלים', land: 'ישראל', car: [0, 0], hour: 16.9, walls: ['#d9c7a3', '#e2d3b4', '#cdb88f', '#e8dcc4'], roof: 'flat', tree: ['conifer', 'broad'] },
  nyc: { name: 'ניו יורק', land: 'ארצות הברית', car: [0, 0], runway: 6, air: 'לה גווארדיה', hour: 17.4, walls: ['#8c5a46', '#b9a58c', '#9a9590', '#6f4a3c'], roof: 'flat', tree: ['broad', 'broad'] },
  paris: { name: 'פריז', land: 'צרפת', car: [-900, -600], air: 'שארל דה גול', hour: 18, walls: ['#e6dcc6', '#ddd0b6', '#efe8d8', '#d2c6ae'], roof: 'mansard', tree: ['broad', 'broad'] },
  london: { name: 'לונדון', land: 'בריטניה', car: [-900, 300], left: 1, runway: 2, air: 'לונדון סיטי', hour: 16, walls: ['#8d5f48', '#c9b797', '#a98468', '#dcd6c8'], roof: 'gable', tree: ['broad', 'broad'] },
  dubai: { name: 'דובאי', land: 'איחוד האמירויות', car: [0, 0], air: 'נמל התעופה דובאי', hour: 17.1, walls: ['#e6d9c0', '#d7c6a6', '#efe9dd', '#c4b190'], roof: 'flat', tree: ['palm', 'palm'] },
  tokyo: { name: 'טוקיו', land: 'יפן', car: [0, 0], left: 1, air: 'האנדה', hour: 18.2, walls: ['#cfcdc8', '#b8b4ab', '#e6e4df', '#9c9a95'], roof: 'flat', tree: ['broad', 'conifer'] },
  rio: { name: 'ריו דה ז׳ניירו', land: 'ברזיל', car: [600, 1800], runway: 3, air: 'סנטוס דומון', hour: 16.6, walls: ['#e9e2d4', '#d9b99a', '#c98f6c', '#f0ece4'], roof: 'flat', tree: ['palm', 'broad'] },
  alps: { name: 'מטרהורן', land: 'האלפים השוויצריים', car: [2200, -2700], hour: 10, walls: ['#6d4a31', '#e8e0d2', '#7c573b', '#573a27'], roof: 'gable', tree: ['conifer', 'conifer'] },
  canyon: { name: 'הגרנד קניון', land: 'אריזונה, ארצות הברית', car: [0, 5000], air: 'גרנד קניון', hour: 17.3, walls: ['#9c7a58', '#b79873', '#8a6a4d', '#cbb89a'], roof: 'gable', tree: ['conifer', 'conifer'] },
};
const MARKS = { // landmark, lat, lon, heading°
  paris: [['eiffel', 48.85837, 2.29448, 45]], rio: [['christ', -22.95191, -43.21049, 90]], nyc: [['liberty', 40.68925, -74.0445, -45]],
  dubai: [['burj', 25.19715, 55.27411, 0]], london: [['bigben', 51.50072, -.12463, 0]],
};

const load = (u, prog) => fetch(u).then(r => { if (!r.ok) throw Error(u + ' ' + r.status); return r; });
async function bitmap(u) { return createImageBitmap(await (await load(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
function pixels(b) { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }
function tex(img, srgb, aniso, rep) { const t = new T.Texture(img); if (srgb) t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; return t; }
async function detailTex(id, aniso, n) {
  const L = layersOf(id), A = 11; const arr = async (s, srgb) => { const d = new Uint8Array(n * n * 4 * A); await Promise.all(L.map(async (k, i) => { const b = await (await load(`tex/${k}_${s}.jpg`)).blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; if (n < 1024) Object.assign(o, { resizeWidth: n, resizeHeight: n, resizeQuality: 'high' }); d.set(pixels(await createImageBitmap(b, o)), i * n * n * 4); }));
    const t = new T.DataArrayTexture(d, n, n, A); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.source.data.data = null; }; return t; };
  const [d, nn] = await Promise.all([arr('d', true), arr('n')]); return { d, n: nn };
}
const HV = `uniform highp sampler2D hI,hO;uniform vec2 ext;
    float bi(highp sampler2D t,vec2 p,float R){float n=float(textureSize(t,0).x);vec2 u=clamp((p+R)/(2.*R)*(n-1.),0.,n-1.001);ivec2 i=ivec2(u);vec2 f=u-vec2(i);return mix(mix(texelFetch(t,i,0).r,texelFetch(t,i+ivec2(1,0),0).r,f.x),mix(texelFetch(t,i+ivec2(0,1),0).r,texelFetch(t,i+ivec2(1,1),0).r,f.x),f.y);}
    float hgt(vec2 p){float m=max(abs(p.x),abs(p.y));float o=bi(hO,p,ext.y);if(m>ext.x-20.)return o;float a=bi(hI,p,ext.x);return mix(a,o,smoothstep(ext.x-1200.,ext.x-20.,m));}`;
export class World {
  static HV = HV;
  constructor(scene, renderer, Q) { this.scene = scene; this.r = renderer; this.Q = Q; this.g = new T.Group(); scene.add(this.g); this.time = { value: 0 }; }
  dispose() { this.g.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); }); for (const t of this.tx || []) t.dispose(); this.rt?.forEach(r => r.dispose()); this.scene.remove(this.g); this.dead = true; }

  async load(id, prog) {
    const W = this.def = WORLDS[id], p = `worlds/${id}/`; this.id = id; let done = 0; const step = (f, m) => prog(done = Math.max(done, f), m);
    step(.02, 'תמונת לוויין'); const A = Math.min(16, this.r.capabilities.getMaxAnisotropy());
    const jobs = { sat: bitmap(p + 'sat.jpg'), sato: bitmap(p + 'sato.jpg'), dem: bitmap(p + 'dem.png'), demo: bitmap(p + 'demo.png'), mask: bitmap(p + 'mask.png'), geo: load(p + 'geo.bin').then(r => r.arrayBuffer()), det: detailTex(id, A, this.Q.tex || 1024) };
    let n = 0; for (const k in jobs) jobs[k].then(() => step(.05 + .5 * ++n / 7, 'תמונת לוויין ומפת גבהים'));
    const J = {}; for (const k in jobs) J[k] = await jobs[k];
    this.satImg = J.sat; step(.58, 'בונה את פני השטח'); await tick();
    const hl = new DataView(J.geo).getUint32(0, true); const H = this.meta = JSON.parse(new TextDecoder().decode(new Uint8Array(J.geo, 4, hl))); this.IN = H.inner; this.BIG = H.outer;
    this.buildHeights(J.dem, J.demo); { const d = pixels(J.mask); this.maskN = J.mask.width; this.mask = d; }
    let sat = J.sat; const mx = Math.min(this.Q.sat, this.r.capabilities.maxTextureSize); if (sat.width > mx) sat = await createImageBitmap(sat, { resizeWidth: mx, resizeHeight: mx, resizeQuality: 'high' });
    this.tx = [tex(sat, true, A), tex(J.sato, true, 4), tex(J.mask, false, 4), J.det.d, J.det.n];
    { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(J.sat, 0, 0, 256, 256); this.satS = x.getImageData(0, 0, 256, 256).data; }
    let o = 4 + hl; const S = H.sec.map(l => { const a = o; o += l + (4 - l % 4) % 4; return a; });
    this.parseRoads(new Uint16Array(J.geo, S[2], H.nr * 4), new Float32Array(J.geo, S[3], H.nr * 2), new Int16Array(J.geo, S[4], H.nd * 2)); step(.66, 'סולל כבישים'); await tick();
    this.buildRoadRT(); this.buildTerrain(J.det); step(.72, 'מקים בניינים'); await tick();
    await this.buildBuildings(new Uint16Array(J.geo, S[0], H.nb * 4), new Int16Array(J.geo, S[1], H.nv * 2), J.det, f => step(.72 + .2 * f, 'מקים בניינים'));
    this.buildTrees(); step(.95, 'ציוני דרך'); await this.loadMarks(); step(1, 'מוכן'); return this;
  }
  xz(lat, lon) { const R = 6378137, k = Math.cos(this.meta.lat * Math.PI / 180), m = a => Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360)) * R; return [(lon - this.meta.lon) * Math.PI / 180 * R * k, -(m(lat) - m(this.meta.lat)) * k]; }

  // ---------------------------------------------------------------- terrain
  buildHeights(di, doo) {
    const dec = (b) => { const d = pixels(b), n = b.width, h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 8 - 1000; return [h, n, d]; };
    const [h0, n0] = dec(di), [h1, n1, d1] = dec(doo); const n = n0 * 2 - 1, h = new Float32Array(n * n); // Catmull-Rom ×2 so the ground is smooth to drive on
    const cr = (a, b, c, d) => (-a + 9 * b + 9 * c - d) / 16;
    for (let y = 0; y < n0; y++) for (let x = 0; x < n0; x++) { const k = y * n0 + x; h[y * 2 * n + x * 2] = h0[k]; if (x < n0 - 1) h[y * 2 * n + x * 2 + 1] = cr(h0[k - (x > 0)], h0[k], h0[k + 1], h0[k + 1 + (x < n0 - 2)]); }
    for (let y = 0; y < n0 - 1; y++) for (let x = 0; x < n; x++) { const r = i => h[clamp(i, 0, n0 - 1) * 2 * n + x]; h[(y * 2 + 1) * n + x] = cr(r(y - 1), r(y), r(y + 1), r(y + 2)); }
    this.h = h; this.hn = n; this.ho = h1; this.hon = n1;
    const ft = (a, n) => { const t = new T.DataTexture(a, n, n, T.RedFormat, T.FloatType); t.needsUpdate = true; return t; };
    const nt = (a, n, s, w) => { const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const gx = (a[y * n + Math.min(n - 1, x + 1)] - a[y * n + Math.max(0, x - 1)]) / (2 * s), gz = (a[Math.min(n - 1, y + 1) * n + x] - a[Math.max(0, y - 1) * n + x]) / (2 * s), l = 1 / Math.hypot(gx, gz, 1), i = (y * n + x) * 4; d[i] = (-gx * l * .5 + .5) * 255; d[i + 1] = (-gz * l * .5 + .5) * 255; d[i + 2] = w ? w[i + 2] : 0; d[i + 3] = 255; } const t = new T.DataTexture(d, n, n); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
    this.htx = [ft(h, n), ft(h1, n1), nt(h, n, 2 * this.IN / (n - 1)), nt(h1, n1, 2 * this.BIG / (n1 - 1), d1)];
  }
  // Mountains and canyon walls cast shadows: sweep both height fields away from the sun and keep the result in the alpha of the normal maps.
  shade(d) {
    const sw = (h, n, R, t) => { const px = t.image.data, cell = 2 * R / (n - 1), ax = Math.abs(d.x), az = Math.abs(d.z), xm = ax > az, M = Math.max(ax, az, 1e-4), st = (xm ? d.z : d.x) / M * Math.sign(xm ? d.x : d.z), drop = d.y / M * cell, s = new Float32Array(n * n), up = (xm ? d.x : d.z) > 0, id = xm ? (a, b) => b * n + a : (a, b) => a * n + b;
      for (let q = 0; q < n; q++) { const a = up ? n - 1 - q : q, pa = up ? a + 1 : a - 1, lat = up ? st : -st; for (let b = 0; b < n; b++) { const i = id(a, b), H = h[i]; let S = H; if (q) { const f = b + (up ? st : -st), b0 = clamp(Math.floor(f), 0, n - 2), t2 = clamp(f - b0, 0, 1); S = s[id(pa, b0)] * (1 - t2) + s[id(pa, b0 + 1)] * t2 - drop; } const u = S - H; s[i] = Math.max(H, S); px[i * 4 + 3] = 255 * (1 - clamp(u / (cell * .5 + 4), 0, 1)); } }
      t.needsUpdate = true; };
    sw(this.h, this.hn, this.IN, this.htx[2]); sw(this.ho, this.hon, this.BIG, this.htx[3]);
  }
  _bi(a, n, R, x, z) { const u = clamp((x + R) / (2 * R) * (n - 1), 0, n - 1.001), v = clamp((z + R) / (2 * R) * (n - 1), 0, n - 1.001), i = u | 0, j = v | 0, s = u - i, t = v - j, k = j * n + i; return (a[k] * (1 - s) + a[k + 1] * s) * (1 - t) + (a[k + n] * (1 - s) + a[k + n + 1] * s) * t; }
  height(x, z) { const m = Math.max(Math.abs(x), Math.abs(z)), R = this.IN; if (m < R - 1200) return this._bi(this.h, this.hn, R, x, z); const o = this._bi(this.ho, this.hon, this.BIG, x, z); if (m > R - 20) return o; return lerp(this._bi(this.h, this.hn, R, x, z), o, smoothstep(m, R - 1200, R - 20)); }
  normal(x, z, o, e = 1.5) { return o.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  maskAt(x, z, c) { const n = this.maskN, i = ((x + this.IN) / (2 * this.IN) * n) | 0, j = ((z + this.IN) / (2 * this.IN) * n) | 0; return i < 0 || j < 0 || i >= n || j >= n ? 0 : this.mask[(j * n + i) * 4 + c] / 255; }
  water(x, z) { const n = this.maskN, u = (x + this.IN) / (2 * this.IN) * n - .5, v = (z + this.IN) / (2 * this.IN) * n - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return false; const q = (a, b) => this.mask[((j + b) * n + i + a) * 4], s = u - i, t = v - j; return (q(0, 0) * (1 - s) + q(1, 0) * s) * (1 - t) + (q(0, 1) * (1 - s) + q(1, 1) * s) * t > 128; }

  buildTerrain(D) {
    const M = 128, s0 = this.Q.cell, pos = new Float32Array((M + 1) ** 2 * 3); let k = 0; for (let z = 0; z <= M; z++) for (let x = 0; x <= M; x++) { pos[k++] = x - M / 2; pos[k++] = 0; pos[k++] = z - M / 2; }
    const idx = hole => { const a = []; const q = M / 4 + 2; for (let z = 0; z < M; z++) for (let x = 0; x < M; x++) { if (hole && x >= q && x < M - q && z >= q && z < M - q) continue; const i = z * (M + 1) + x; a.push(i, i + M + 1, i + 1, i + 1, i + M + 1, i + M + 2); } return a; };
    const mk = h => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx(h)); return g; };
    const G0 = mk(false), G1 = mk(true), K = PLACE[this.id]; this.levels = [];
    const U = this.tu = { hI: { value: this.htx[0] }, hO: { value: this.htx[1] }, nI: { value: this.htx[2] }, nO: { value: this.htx[3] }, satI: { value: this.tx[0] }, satO: { value: this.tx[1] }, mk: { value: this.tx[2] },
      rA: { value: this.rt[0].texture }, rB: { value: this.rt[1].texture }, rAc: { value: new T.Vector3() }, rBc: { value: new T.Vector3() }, rC: { value: this.rt[2].texture }, rCc: { value: new T.Vector3() }, ext: { value: new T.Vector2(this.IN, this.BIG) }, tm: this.time,
      dtD: { value: D.d }, dtN: { value: D.n }, lm: { value: layerInfo(this.id) }, sunW: ATM.atmSun, pvP: { value: new T.Vector4(K.pat, K.kerb, K.kw, K.asp) }, pvT: { value: new T.Vector3(...K.tint) }, pvQ: { value: new T.Vector4(K.sw, 0, 0, 0) }, wcA: { value: new T.Vector3(...K.wa) }, wcB: { value: new T.Vector3(...K.wb) } };
    for (let l = 0; l < 10; l++) {
      const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }); const lu = { lv: { value: new T.Vector4() }, hole: { value: new T.Vector4(0, 0, -1, 0) } };
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, U, lu);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HV}uniform vec4 lv;varying vec3 vW;`)
          .replace('#include <begin_vertex>', `vec2 gp=position.xz;vec2 w0=gp*lv.z+lv.xy;vec2 dd=abs(w0-lv.xy)/(lv.z*64.);float mo=smoothstep(.72,.96,max(dd.x,dd.y));
          vec2 ig=floor(w0/lv.z+.5);vec2 od=ig-2.*floor(ig*.5);w0-=od*mo*lv.z;float hh=hgt(w0);vec3 transformed=vec3(w0.x,hh,w0.y);vW=transformed;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GROUND_PARS).replace('#include <map_fragment>', GROUND_MAIN)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('*=atmShadow(', '*=gSun*atmShadow('))
          .replace('#include <normal_fragment_maps>', GROUND_NORMAL).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm*diffuseColor.rgb*1.5+gEm*.012;')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>' + (this.Q.ao ? '\ngl_FragColor.a=gWater>.5?-1.:gPud>.02?-gPud:1.;' : '')); // a negative alpha tells the post pass how much this pixel mirrors
      };
      m.customProgramCacheKey = () => 'terrain8';
      const e = new T.Mesh(l ? G1 : G0, m); e.frustumCulled = false; e.receiveShadow = l < 3; e.userData = { s: s0 * 2 ** l, lu }; this.g.add(e); this.levels.push(e);
    }
  }

  // ---------------------------------------------------------------- roads
  parseRoads(hd, st, dl) {
    const R = this.roads = []; let k = 0; const cell = this.rcell = new Map(), CS = 48;
    for (let i = 0; i < hd.length / 4; i++) { const c = hd[i * 4], w = hd[i * 4 + 1] / 10, n = hd[i * 4 + 2], p = new Float32Array(n * 2); let x = st[i * 2], z = st[i * 2 + 1]; p[0] = x; p[1] = z; let len = 0;
      for (let j = 1; j < n; j++) { const a = dl[k++] * .25, b = dl[k++] * .25; len += Math.hypot(a, b); x += a; z += b; p[j * 2] = x; p[j * 2 + 1] = z; }
      const r = { c, w, p, n, len, i }; R.push(r);
      for (let j = 0; j < n - 1; j++) { const L = Math.hypot(p[j * 2 + 2] - p[j * 2], p[j * 2 + 3] - p[j * 2 + 1]), m = Math.ceil(L / CS) + 1, s = new Set(); for (let q = 0; q <= m; q++) s.add(Math.floor(lerp(p[j * 2], p[j * 2 + 2], q / m) / CS) * 65536 + Math.floor(lerp(p[j * 2 + 1], p[j * 2 + 3], q / m) / CS)); for (const key of s) { let a = cell.get(key); if (!a) cell.set(key, a = []); a.push(i, j); } } }
    this.runways = this.meta.runways;
  }
  // nearest road: {d, road, seg, t, x, z, dx, dz}
  nearRoad(x, z, rad = 60, maxC = 9) { const CS = 48, q = Math.ceil(rad / CS), cx = Math.floor(x / CS), cz = Math.floor(z / CS); let b = null, bd = rad;
    for (let a = -q; a <= q; a++) for (let e = -q; e <= q; e++) { const L = this.rcell.get((cx + a) * 65536 + cz + e); if (L) for (let i = 0; i < L.length; i += 2) { const r = this.roads[L[i]]; if (r.c > maxC) continue; const j = L[i + 1], p = r.p, x0 = p[j * 2], z0 = p[j * 2 + 1], dx = p[j * 2 + 2] - x0, dz = p[j * 2 + 3] - z0, l2 = dx * dx + dz * dz || 1, t = clamp(((x - x0) * dx + (z - z0) * dz) / l2, 0, 1), d = Math.hypot(x0 + dx * t - x, z0 + dz * t - z); if (d < bd) { bd = d; const l = Math.sqrt(l2); b = { d, road: r, seg: j, t, x: x0 + dx * t, z: z0 + dz * t, dx: dx / l, dz: dz / l }; } } } return b; }
  onRoad(x, z) { const r = this.nearRoad(x, z, 32); return !!r && r.d < r.road.w / 2 + 1.5; }
  graph() { // node key -> [[roadIndex, startsHere]]
    if (this._g) return this._g; const g = this._g = new Map(), key = this.nkey; for (const r of this.roads) { if (r.c > 6) continue; const e = [[r.p[0], r.p[1], 1], [r.p[r.n * 2 - 2], r.p[r.n * 2 - 1], 0]]; for (const [x, z, s] of e) { const k = key(x, z); let a = g.get(k); if (!a) g.set(k, a = []); a.push([r, s]); } } return g;
  }
  nkey(x, z) { return Math.round(x / 2) * 1048576 + Math.round(z / 2); }
  ends(r, atStart) { return atStart ? [r.p[0], r.p[1]] : [r.p[r.n * 2 - 2], r.p[r.n * 2 - 1]]; }
  nodeRoads(x, z) { const g = this.graph(), i = Math.round(x / 2), j = Math.round(z / 2), o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = g.get((i + a) * 1048576 + j + b); if (q) o.push(...q); } return o; }

  buildRoadRT() {
    this.roadScene = new T.Scene(); const cells = new Map(), CS = 1500;
    for (const r of this.roads) { const k = Math.floor(r.p[0] / CS) + ',' + Math.floor(r.p[1] / CS); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(r); }
    const [mat, matN] = this.roadMat = roadMaterials(this.id, this.def.left), SW = PLACE[this.id].sw; this.roadMesh = [];
    for (const L of cells.values()) { let nv = 0, ni = 0; for (const r of L) { nv += r.n * 2; ni += (r.n - 1) * 6; } const P = new Float32Array(nv * 3), A = new Float32Array(nv * 4), EE = new Float32Array(nv * 2), I = new Uint32Array(ni); let v = 0, q = 0;
      for (const r of L) { let u = 0; const J0 = r.c > 1 && r.c < 7 && r.len > 34 && this.nodeRoads(r.p[0], r.p[1]).length > 2, J1 = r.c > 1 && r.c < 7 && r.len > 34 && this.nodeRoads(r.p[r.n * 2 - 2], r.p[r.n * 2 - 1]).length > 2; const hw = r.w / 2, E = hw + (r.c < 8 ? SW + .5 : 1), cc = r.c + hash(r.i, 7) * .4, p = r.p; for (let j = 0; j < r.n; j++) { const x = p[j * 2], z = p[j * 2 + 1]; let ax = 0, az = 0, bx = 0, bz = 0; if (j) { ax = x - p[j * 2 - 2]; az = z - p[j * 2 - 1]; const l = Math.hypot(ax, az) || 1; u += l; ax /= l; az /= l; } if (j < r.n - 1) { bx = p[j * 2 + 2] - x; bz = p[j * 2 + 3] - z; const l = Math.hypot(bx, bz) || 1; bx /= l; bz /= l; } if (!j) { ax = bx; az = bz; } if (j === r.n - 1) { bx = ax; bz = az; }
        let tx = ax + bx, tz = az + bz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const m = Math.min(2, 1 / Math.max(.3, tx * ax + tz * az)) * E; for (const s of [-1, 1]) { const i = v * 2 + (s > 0); P.set([x - tz * s * m, 0, z + tx * s * m], i * 3); A.set([s * E, u, cc, hw], i * 4); EE.set([J0 ? u : 1e4 + u, J1 ? r.len - u : 1e4], i * 2); } if (j < r.n - 1) { const i = v * 2; I.set([i, i + 2, i + 1, i + 1, i + 2, i + 3], q); q += 6; } v++; } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('a', new T.BufferAttribute(A, 4)); g.setAttribute('e', new T.BufferAttribute(EE, 2)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); this.roadScene.add(m); this.roadMesh.push(m); }
    { const F = fillets(this), G = new Map(); for (const f of F) { const k = Math.floor(f[0] / 3000) + ',' + Math.floor(f[1] / 3000); let a = G.get(k); if (!a) G.set(k, a = []); a.push(f); }
      for (const L of G.values()) { const P = [], A = [], E = [], I = []; let v = 0; for (const f of L) { for (const q of [0, 2, 4, 6]) { P.push(f[q], 0, f[q + 1]); A.push(f[q] - f[4], f[q + 1] - f[5], 20, f[8]); E.push(1e4, 1e4); } I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('a', new T.Float32BufferAttribute(A, 4)); g.setAttribute('e', new T.Float32BufferAttribute(E, 2)); g.setIndex(I); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); this.roadScene.add(m); this.roadMesh.push(m); } }
    // painted runway thresholds
    const rt = (n) => new T.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8, depthBuffer: false });
    { const n = Math.min(2048, this.Q.road * 2); this.rt = [rt(this.Q.road), rt(this.Q.road), new T.WebGLRenderTarget(n, n, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8, depthBuffer: false })]; } this.roadCam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 100); this.roadCam.up.set(0, 0, -1);
    for (const [x0, z0, x1, z1] of this.runways) { const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, W = L < 2600 ? 22 : 27, P = []; const quad = (a, b, c, d) => { const q = (u, v) => [x0 + dx * u - dz * v, .1, z0 + dz * u + dx * v]; P.push(...q(a, c), ...q(b, c), ...q(b, d), ...q(a, c), ...q(b, d), ...q(a, d)); };
      for (const e of [0, 1]) for (let i = -5; i <= 5; i++) if (i) { const v = i * W / 6.3, a = e ? L - 42 : 12; quad(a, a + 30, v - .9, v + .9); if (Math.abs(i) === 2) { const b = e ? L - 360 : 300; quad(b, b + 50, v * 1.1 - 3, v * 1.1 + 3); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeBoundingSphere(); this.roadScene.add(new T.Mesh(g, new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: 'void main(){gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(0.,.75,0.,0.);}' }))); }
    this.rtC = [null, null, null];
  }
  renderRoads(x, z, fx, fz, alt) {
    const S = [360, 3200, 62], U = this.tu, r = this.r;
    for (let i = 0; i < 3; i++) { const h = S[i], sn = i === 2 ? 4 : 16, X = Math.round((x + fx * h * .55) / sn) * sn, Z = Math.round((z + fz * h * .55) / sn) * sn, c = this.rtC[i]; if (i === 0 && alt > 900 && c) continue; if (i === 2 && alt > 120 && c) continue; if (c && Math.hypot(c[0] - X, c[1] - Z) < h * .16) continue; this.rtC[i] = [X, Z];
      const C = this.roadCam; C.left = C.bottom = -h; C.right = C.top = h; C.position.set(X, 50, Z); C.lookAt(X, 0, Z); C.updateProjectionMatrix(); C.updateMatrixWorld();
      // texture v grows with +z, the render target's v grows upwards: flip through the projection
      C.projectionMatrix.elements[5] *= -1; C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
      const cc = r.getClearColor(new T.Color()), ca = r.getClearAlpha(), tm = r.toneMapping, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(this.rt[i]); r.clear(); const M = this.roadMat[i === 2 ? 1 : 0]; for (const m of this.roadMesh) m.material = M; r.render(this.roadScene, C); r.setRenderTarget(null); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sh;
      [U.rAc, U.rBc, U.rCc][i].value.set(X, Z, h); }
  }

  // ---------------------------------------------------------------- buildings
  async buildBuildings(hd, co, D, prog) {
    const nb = Math.min(hd.length / 4, this.Q.bld), CS = 700, cells = new Map(), free = (MARKS[this.id] || []).map(([k, la, lo]) => [...this.xz(la, lo), { eiffel: 62, christ: 40, liberty: 45, burj: 62, bigben: 16 }[k]]); this.B = []; this.bcell = new Map(); let k = 0;
    for (let i = 0; i < nb; i++) { const n = hd[i * 4], p = new Float32Array(n * 2); let cx = 0, cz = 0; for (let j = 0; j < n; j++) { p[j * 2] = co[k++] / 6; p[j * 2 + 1] = co[k++] / 6; cx += p[j * 2]; cz += p[j * 2 + 1]; } cx /= n; cz /= n; if (free.some(f => Math.hypot(cx - f[0], cz - f[1]) < f[2])) continue; let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = 0; j < n; j++) { const x = p[j * 2], z = p[j * 2 + 1], h = this.height(x, z); y0 = Math.min(y0, h); y1 = Math.max(y1, h); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const mh = hd[i * 4 + 2] / 10, b = { p, n, cx, cz, base: y0 + (mh || -1.5), top: y0 + hd[i * 4 + 1] / 10 + (y1 - y0) * .5, gy: y0, kind: hd[i * 4 + 3], mh, x0, x1, z0, z1, seed: hash(cx, cz) * 255 | 0 }; if (b.top < b.base + 1) b.top = b.base + 2.5; this.B.push(b);
      const key = Math.floor(cx / CS) + ',' + Math.floor(cz / CS); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(b);
      if (mh < 4) for (let a = Math.floor(x0 / 40); a <= Math.floor(x1 / 40); a++) for (let e = Math.floor(z0 / 40); e <= Math.floor(z1 / 40); e++) { const q = a * 65536 + e; let l = this.bcell.get(q); if (!l) this.bcell.set(q, l = []); l.push(b); } }
    this.bmat = facade(this); let d = 0; this.bm = [];
    for (const L of cells.values()) { const m = new T.Mesh(this.cellGeo(L), this.bmat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.g.add(m); this.bm.push(m); if (++d % 12 === 0) { prog(d / cells.size); await tick(); } }
  }
  satCol(x, z) { const i = clamp((x + this.IN) / (2 * this.IN) * 256 | 0, 0, 255), j = clamp((z + this.IN) / (2 * this.IN) * 256 | 0, 0, 255), k = (j * 256 + i) * 4; return [this.satS[k], this.satS[k + 1], this.satS[k + 2]]; }
  cellGeo(L) {
    const P = [], N = [], U = [], A = [], I = [], style = this.def.roof, alps = this.id === 'alps'; let v = 0;
    const vert = (p, n, u, w, len, at) => { P.push(p[0], p[1], p[2]); N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); U.push(u, w, len); A.push(at[0], at[1], at[2], at[3]); v++; };
    const quad = (a, b, c, d, n, u, len, at) => { vert(a, n, u[0], u[1], len, at); vert(b, n, u[2], u[3], len, at); vert(c, n, u[4], u[5], len, at); vert(d, n, u[6], u[7], len, at); I.push(v - 4, v - 3, v - 2, v - 4, v - 2, v - 1); };
    const nrm = (a, c, d) => { const n = _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); if (n.y < 0) n.negate(); return [n.x, n.y, n.z]; };
    for (const b of L) { const p = b.p, n = b.n, seed = b.seed, H = b.top - b.gy, E = []; let area = 0; for (let j = 0; j < n; j++) { const q = (j + 1) % n; area += p[j * 2] * p[q * 2 + 1] - p[q * 2] * p[j * 2 + 1]; } const s = Math.sign(area) || 1; area = Math.abs(area) / 2; b.area = area; b.s = s; const Hb = Math.min(255, H), roof = [seed, b.kind, 1, Hb];
      const gable = n === 4 && H < 15 && area < 420 && (style === 'gable' || style === 'mansard' && H < 9) && !b.mh;
      // sloped roofs on any footprint: pull the outline inwards, steep zinc for Paris, slate or shingle elsewhere
      let ring = null, rise = 0, ins = 0; if (!gable && !b.mh && n < 40 && area > 45 && (style === 'mansard' && H > 9 || style === 'gable' && H < 24 && area < 2600)) {
        ins = style === 'mansard' ? 1.35 : Math.min(5, Math.sqrt(area) * .3); for (let t = 0; t < 3 && !ring; t++, ins *= .6) { const r = new Float32Array(n * 2); let ok = true; for (let j = 0; j < n; j++) { const a = (j + n - 1) % n, c = (j + 1) % n; let ax = p[j * 2] - p[a * 2], az = p[j * 2 + 1] - p[a * 2 + 1], bx = p[c * 2] - p[j * 2], bz = p[c * 2 + 1] - p[j * 2 + 1]; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb; let mx = -(az + bz) * s, mz = (ax + bx) * s; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; const k = ins / Math.max(.4, -az * s * mx + ax * s * mz); r[j * 2] = p[j * 2] + mx * k; r[j * 2 + 1] = p[j * 2 + 1] + mz * k; }
          for (let j = 0; j < n && ok; j++) { const c = (j + 1) % n, ex = p[c * 2] - p[j * 2], ez = p[c * 2 + 1] - p[j * 2 + 1], l2 = ex * ex + ez * ez; if (l2 > .04 && (r[c * 2] - r[j * 2]) * ex + (r[c * 2 + 1] - r[j * 2 + 1]) * ez < l2 * .04) ok = false; } if (ok) { ring = r; rise = style === 'mansard' ? 3.1 : ins * (alps ? .8 : .7); break; } } }
      const wt = ring && style === 'mansard' ? b.top - rise : b.top, par = !gable && !ring && H > 5 && !b.mh ? .95 : 0, HW = Math.min(255, wt - b.gy), wall = [seed, b.kind, 0, HW]; b.wt = wt; b.par = par;
      for (let j = 0; j < n; j++) { const q = (j + 1) % n, x0 = p[j * 2], z0 = p[j * 2 + 1], x1 = p[q * 2], z1 = p[q * 2 + 1], l = Math.hypot(x1 - x0, z1 - z0); if (l < .05) continue; const nx = (z1 - z0) / l * s, nz = -(x1 - x0) / l * s, ub = Math.max(1, Math.round(l / 3)) * 3, y0 = b.base, y1 = wt + par, h0 = y0 - b.gy, h1 = y1 - b.gy, no = [nx, 0, nz];
        const a = [x0, y0, z0], c = [x1, y0, z1], e = [x1, y1, z1], f = [x0, y1, z0]; s > 0 ? quad(a, f, e, c, no, [0, h0, 0, h1, ub, h1, ub, h0], ub, wall) : quad(c, e, f, a, no, [ub, h0, ub, h1, 0, h1, 0, h0], ub, wall);
        if (ring) { const g = [ring[j * 2], wt + rise, ring[j * 2 + 1]], h = [ring[q * 2], wt + rise, ring[q * 2 + 1]], sl = Math.hypot(ins, rise), m = style === 'mansard', N2 = nrm(f, e, h), at = [seed, b.kind, m ? 5 : 2, 0], lu = m ? ub : l; s > 0 ? quad(f, g, h, e, N2, [0, 0, 0, sl, lu, sl, lu, 0], ub, at) : quad(e, h, g, f, N2, [lu, 0, lu, sl, 0, sl, 0, 0], ub, at); } }
      if (gable) { const e = [0, 1, 2, 3].map(j => Math.hypot(p[(j + 1) % 4 * 2] - p[j * 2], p[(j + 1) % 4 * 2 + 1] - p[j * 2 + 1])), o = e[0] + e[2] < e[1] + e[3] ? 0 : 1, V = j => [p[(j + o) % 4 * 2], b.top, p[(j + o) % 4 * 2 + 1]], w = Math.min(e[o], e[o + 2]), rh = Math.min(5.5, w * (alps ? .4 : .36)), mid = (a, c) => [(a[0] + c[0]) / 2, b.top + rh, (a[2] + c[2]) / 2], m1 = mid(V(0), V(1)), m2 = mid(V(2), V(3)), at = [seed, b.kind, 2, 0], sl = Math.hypot(w / 2, rh);
        // eaves reach past the walls
        const ov = alps ? 1.1 : .35, ux = m2[0] - m1[0], uz = m2[2] - m1[2], ul = Math.hypot(ux, uz) || 1, out = (a, k, m, d) => { const ex = a[0] - m[0], ey = a[1] - m[1], ez = a[2] - m[2], f = 1 + ov / sl; return [m[0] + ex * f - ux / ul * ov * d, m[1] + ey * f + .06, m[2] + ez * f - uz / ul * ov * d]; }, M1 = [m1[0] - ux / ul * ov, m1[1] + .06, m1[2] - uz / ul * ov], M2 = [m2[0] + ux / ul * ov, m2[1] + .06, m2[2] + uz / ul * ov];
        const S = (a, c, d, f) => { const N2 = nrm(a, c, d), W = Math.hypot(c[0] - a[0], c[2] - a[2]), q = sl + ov; _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])); _a.y > 0 ? quad(a, c, d, f, N2, [0, 0, W, 0, W, q, 0, q], W, at) : quad(f, d, c, a, N2, [0, q, W, q, W, 0, 0, 0], W, at); }; S(out(V(1), 0, m1, 1), out(V(2), 0, m2, -1), M2, M1); S(out(V(3), 0, m2, -1), out(V(0), 0, m1, 1), M1, M2);
        const ga = (a, c, d) => { _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); const ox = (a[0] + c[0]) / 2 - b.cx, oz = (a[2] + c[2]) / 2 - b.cz, w3 = [seed, b.kind, 3, 0], k = _a.x * ox + _a.z * oz > 0, no = k ? _a.toArray() : _a.negate().toArray(), T3 = k ? [a, c, d] : [c, a, d]; vert(T3[0], no, 0, 0, 1, w3); vert(T3[1], no, 1, 0, 1, w3); vert(T3[2], no, 1, 1, 1, w3); I.push(v - 3, v - 2, v - 1); }; ga(V(0), V(1), m1); ga(V(2), V(3), m2); }
      else { const c = [], top = ring ? wt + rise : b.top, r = ring || p; for (let j = 0; j < n; j++) c.push(new T.Vector2(r[j * 2], r[j * 2 + 1])); let f = []; try { f = T.ShapeUtils.triangulateShape(c, []); } catch { } const v0 = v, rf = ring && style === 'gable' ? [seed, b.kind, 2, 0] : roof; for (const q of c) vert([q.x, top, q.y], [0, 1, 0], q.x, q.y, 1, rf); for (const t of f) { const [a, e, d] = t, cr = (c[e].x - c[a].x) * (c[d].y - c[a].y) - (c[e].y - c[a].y) * (c[d].x - c[a].x); cr > 0 ? I.push(v0 + a, v0 + d, v0 + e) : I.push(v0 + a, v0 + e, v0 + d); }
        if (area > 110 && H > 8 && n < 40 && !(ring && style === 'gable')) { const dx = p[2] - p[0], dz = p[3] - p[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, bn = area > 700 ? 3 : 1 + seed % 2, R = Math.sqrt(area) * .22; for (let q = 0; q < bn; q++) { const r1 = hash(b.cx + q, b.cz) - .5, r2 = hash(b.cx, b.cz + q) - .5, X = b.cx + r1 * R * 1.5, Z = b.cz + r2 * R * 1.5, w = 1.4 + hash(q, b.cx) * Math.min(4, R * .4), d = 1.2 + hash(q, b.cz) * Math.min(3, R * .3), h = q ? 1.6 : 2.8; if (!inside(b, X, Z)) continue; const V = (i, j, y) => [X + ux * w * i - uz * d * j, top + y, Z + uz * w * i + ux * d * j], at = [seed, b.kind, 4, 0], bx = [[1, 1], [1, -1], [-1, -1], [-1, 1]], u0 = [0, 0, 1, 0, 1, 1, 0, 1]; for (let e = 0; e < 4; e++) { const [a0, a1] = bx[e], [b0, b1] = bx[(e + 1) % 4], n0 = [(a0 + b0) / 2, (a1 + b1) / 2]; quad(V(a0, a1, 0), V(b0, b1, 0), V(b0, b1, h), V(a0, a1, h), [ux * n0[0] - uz * n0[1], 0, uz * n0[0] + ux * n0[1]], u0, 1, at); } quad(V(1, 1, h), V(1, -1, h), V(-1, -1, h), V(-1, 1, h), [0, 1, 0], u0, 1, at); } } }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('fuv', new T.Float32BufferAttribute(U, 3)); g.setAttribute('fa', new T.BufferAttribute(new Uint8Array(A), 4)); g.setIndex(v > 65535 ? new T.Uint32BufferAttribute(I, 1) : new T.Uint16BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
  }
  inside(b, x, z) { return inside(b, x, z); }
  casters() { if (!this.cst || this.cst.n !== (this.marks || []).length) { const L = [...this.bm]; for (const g of this.markG || []) g.traverse(o => o.isMesh && L.push(o)); this.cst = { L, n: (this.marks || []).length }; } return this.cst.L; }
  near(x, z) { return this.bcell.get(Math.floor(x / 40) * 65536 + Math.floor(z / 40)) || []; }
  // true when the point is within a building volume
  hit(x, y, z) { for (const b of this.near(x, z)) if (y < b.top && y > b.base && inside(b, x, z)) return b; return null; }
  // push a circle out of walls; returns contact normal or null
  push(pos, r, y) { let out = null; const seen = new Set(); for (let a = -1; a <= 1; a += 2) for (let e = -1; e <= 1; e += 2) for (const b of this.near(pos.x + a * r, pos.z + e * r)) { if (seen.has(b) || y > b.top || y + 1 < b.base || pos.x < b.x0 - r || pos.x > b.x1 + r || pos.z < b.z0 - r || pos.z > b.z1 + r) continue; seen.add(b); let bd = 1e9, bx = 0, bz = 0; for (let j = 0; j < b.n; j++) { const q = (j + 1) % b.n, x0 = b.p[j * 2], z0 = b.p[j * 2 + 1], dx = b.p[q * 2] - x0, dz = b.p[q * 2 + 1] - z0, t = clamp(((pos.x - x0) * dx + (pos.z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1), X = x0 + dx * t, Z = z0 + dz * t, d = Math.hypot(pos.x - X, pos.z - Z); if (d < bd) { bd = d; bx = X; bz = Z; } }
      const ins = inside(b, pos.x, pos.z); if (!ins && bd >= r) continue; let nx = (pos.x - bx) / (bd || 1), nz = (pos.z - bz) / (bd || 1), m = r - bd; if (ins) { nx = -nx; nz = -nz; m = r + bd; } pos.x += nx * m; pos.z += nz * m; out = [nx, nz, m]; }
    if (this.props) for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) for (const q of this.props.get((Math.floor(pos.x / 12) + a) * 65536 + Math.floor(pos.z / 12) + e) || []) { const dx = pos.x - q[0], dz = pos.z - q[1], d = Math.hypot(dx, dz), m = r + q[2] - d; if (m <= 0 || Math.abs(y - q[3]) > 3) continue; const nx = dx / (d || 1), nz = dz / (d || 1); pos.x += nx * m; pos.z += nz * m; out = [nx, nz, m]; }
    return out; }

  // ---------------------------------------------------------------- trees
  // Real grass blades on lawns and verges around the player, placed entirely on the GPU from the same maps as the ground.
  buildLawn() {
    const N = this.Q.grass; if (!N) return; const g = new T.InstancedBufferGeometry(), P = [], I = []; for (let b = 0; b < 6; b++) { const a = b * 2.4, r = .06 + .07 * b, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .0085, h = .13 + .1 * hash(b, 3), dx = Math.cos(a * 1.7) * w, dz = Math.sin(a * 1.7) * w, lx = Math.cos(a) * .1, lz = Math.sin(a) * .1, v = b * 5; P.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x - dx * .7 + lx * .35, h * .6, z - dz * .7 + lz * .35, x + dx * .7 + lx * .35, h * .6, z + dz * .7 + lz * .35, x + lx, h, z + lz); I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4); }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); const o = new Float32Array(N * 4).map(() => Math.random()); g.setAttribute('o', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = N;
    const m = new T.MeshStandardMaterial({ roughness: .8, side: T.DoubleSide }); this.lawnC = { value: new T.Vector2() };
    m.onBeforeCompile = s => { const U = this.tu; Object.assign(s.uniforms, { hI: U.hI, hO: U.hO, ext: U.ext, satI: U.satI, mk: U.mk, rC: U.rC, rCc: U.rCc, tm: this.time, lc: this.lawnC });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HV}${GRASS}attribute vec4 o;uniform sampler2D satI,mk,rC;uniform vec3 rCc;uniform vec2 lc;uniform float tm;varying vec3 vG;`).replace('#include <begin_vertex>', `
        vec2 c=mod(o.xy*96.-lc,96.)-48.+lc;vec2 uI=(c+ext.x)/(2.*ext.x);vec3 sc=textureLod(satI,uI,0.).rgb,mI=textureLod(mk,uI,0.).rgb;vec2 qC=(c-rCc.xy)/rCc.z;vec4 rd=textureLod(rC,qC*.5+.5,0.);
        float gr=smoothstep(.25,.6,smoothstep(-.012,.03,sc.g-max(sc.r,sc.b)*.94)+mI.g*.6)*(1.-step(.5,mI.r));gr*=step(rd.a+rd.r,.03)*step(max(abs(qC.x),abs(qC.y)),.98)*(1.-smoothstep(36.,48.,length(c-lc)));
        float an=o.z*6.283,cs=cos(an),sn=sin(an),S=(.55+.75*o.w)*gr;vec3 q=position;vec3 transformed=vec3(q.x*cs-q.z*sn,q.y,q.x*sn+q.z*cs)*vec3(1.6,1.,1.6)*S;
        float wd=sin(tm*1.9+c.x*.35+c.y*.22)*.5+sin(tm*3.1+c.x*1.3)*.2;transformed.xz+=vec2(.11,.06)*wd*q.y*q.y*5.*S;
        vG=GRASS(sc)*(.55+2.6*q.y)*(.8+.45*o.w);transformed+=vec3(c.x,gr<.05?-1e4:hgt(c)-.02,c.y);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <map_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
    this.lawn = new T.Mesh(g, m); this.lawn.frustumCulled = false; this.lawn.receiveShadow = true; this.g.add(this.lawn);
  }
  buildTrees() { this.buildLawn();
    const N = this.Q.trees; this.tr = []; if (!N) return; const leaf = leafTex(), bark = new T.MeshStandardMaterial({ color: 0x4a4036, roughness: 1 });
    this.def.tree.forEach((k, i) => { const { trunk, crown } = treeGeo(k); const lm = new T.MeshStandardMaterial({ map: leaf[k === 'palm' ? 1 : k === 'conifer' ? 2 : 0], alphaTest: .4, alphaToCoverage: true, side: T.DoubleSide, roughness: .8, color: k === 'conifer' ? 0x9a9a74 : k === 'palm' ? 0xb9c487 : 0xb3b990 });
      lm.onBeforeCompile = s => { s.uniforms.tm = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float tm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec2 ip=instanceMatrix[3].xz;transformed.xz+=vec2(sin(tm*1.3+ip.x+position.y),cos(tm*1.1+ip.y+position.x))*.012*position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{float bk=max(0.,.45-.55*dot(normal,directLight.direction));reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.05,1.,.5)*bk*.11;}'); };
      const a = new T.InstancedMesh(trunk, bark, N), b = new T.InstancedMesh(crown, lm, N); b.castShadow = a.castShadow = true; b.receiveShadow = true; a.frustumCulled = b.frustumCulled = false; a.count = b.count = 0; b.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3), 3); this.g.add(a, b); this.tr.push({ a, b, k }); }); this.trC = null;
  }
  updateTrees(x, z) {
    if (!this.tr.length || (this.trC && Math.hypot(this.trC[0] - x, this.trC[1] - z) < 60)) return; this.trC = [x, z]; const R = this.Q.treeR, S = 11, N = this.Q.trees, m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s = new T.Vector3(), c = [0, 0], x0 = Math.floor((x - R) / S), z0 = Math.floor((z - R) / S), K = Math.ceil(2 * R / S), treeline = this.id === 'alps' ? 2250 : 1e9, pts = [];
    for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) { const gx = x0 + i, gz = z0 + j, r = hash(gx, gz), X = (gx + hash(gz, gx) * .9) * S, Z = (gz + hash(gx + 7, gz) * .9) * S, d = Math.hypot(X - x, Z - z); if (d > R) continue; const t = this.maskAt(X, Z, 1), u = this.maskAt(X, Z, 2); const p = Math.max(t * (this.id === 'canyon' ? .5 : .85), this.id === 'dubai' ? u * .03 : u * .1, this.id === 'canyon' || this.id === 'alps' ? 0 : .012); if (r > p) continue; if (d > R * .6 && r > p * .5) continue; pts.push([d, X, Z, r, hash(gz + 3, gx + 1), t]); }
    pts.sort((a, b) => a[0] - b[0]);
    for (const [, X, Z, r, h, t] of pts) { const k = (this.def.tree[0] === 'palm' && t > .5) ? 1 : h > .5 ? 1 : 0, o = this.tr[k]; if (c[k] >= N) continue; if (this.water(X, Z) || this.near(X, Z).some(b => X > b.x0 - 2 && X < b.x1 + 2 && Z > b.z0 - 2 && Z < b.z1 + 2)) continue; const rd = this.nearRoad(X, Z, 30); if (rd && rd.d < rd.road.w / 2 + 1.6) continue; if (rd && rd.road.c > 7 && rd.d < 90) continue; const y = this.height(X, Z); if (y > treeline) continue;
      const sc = .7 + h * .75; m.compose(v.set(X, y - .15, Z), q.setFromEuler(e.set(0, h * 40, 0)), s.set(sc, sc * (.9 + (r * 97 % 1) * .3), sc)); o.a.setMatrixAt(c[k], m); o.b.setMatrixAt(c[k], m); const g = .75 + (h * 31 % 1) * .5; o.b.instanceColor.setXYZ(c[k], g, g * (.95 + .1 * r), g * .9); c[k]++; }
    this.tr.forEach((o, i) => { o.a.count = o.b.count = c[i]; o.a.instanceMatrix.needsUpdate = o.b.instanceMatrix.needsUpdate = o.b.instanceColor.needsUpdate = true; });
  }
  async loadMarks() { for (const [k, la, lo, hd] of MARKS[this.id] || []) { try { const g = (await gltf.loadAsync(`marks/${k}.glb`)).scene, xz = this.xz(la, lo); let [x, z] = xz; if (k === 'christ') for (let a = -200; a <= 200; a += 10) for (let b = -200; b <= 200; b += 10) if (this.height(xz[0] + a, xz[1] + b) > this.height(x, z)) { x = xz[0] + a; z = xz[1] + b; } g.position.set(x, this.height(x, z) - .5, z); g.rotation.y = hd * Math.PI / 180; g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; m.metalness = Math.min(m.metalness, .3); m.roughness = Math.max(m.roughness, .5); if (k === 'eiffel') { m.color.set(0x5d4630); m.side = T.DoubleSide; } if (k === 'christ') m.color.set(0xc9c5b8); if (k === 'burj') { m.metalness = .65; m.roughness = .28; } if (k === 'eiffel' || k === 'bigben' || k === 'christ') { m.emissive = new T.Color(k === 'eiffel' ? 0xffa040 : 0xffd9a0); if (m.map) m.emissiveMap = m.map; this.glow = (this.glow || []).concat(m); } } }); this.g.add(g); (this.marks ??= []).push({ k, x, z }); g.updateMatrixWorld(true); (this.markG ??= []).push(g); } catch (e) { console.warn(e); } } }

  update(dt, cam, fwd, night) {
    this.time.value += dt; const x = cam.position.x, z = cam.position.z, alt = cam.position.y - this.height(x, z); let p = null; const skip = alt > 9000 ? 4 : alt > 3000 ? 2 : alt > 1200 ? 1 : 0;
    this.levels.forEach((e, l) => { const s = e.userData.s, u = e.userData.lu; e.visible = l >= skip; if (!e.visible) return; if (l === skip) e.geometry = this.levels[0].userData.g ??= this.levels[0].geometry; else if (l) e.geometry = this.levels[l].userData.g ??= e.geometry; const X = Math.round(x / (2 * s)) * 2 * s, Z = Math.round(z / (2 * s)) * 2 * s; u.lv.value.set(X, Z, s, 0); u.hole.value.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : -1, 0); p = [X, Z, s * 64 - s * 1.5]; });
    this.renderRoads(x, z, fwd.x, fwd.z, alt); if (this.lawn) { this.lawn.visible = alt < 60; this.lawnC.value.set(x + fwd.x * 38, z + fwd.z * 38); } if (alt < 1500) this.updateTrees(x, z); this.tr.forEach(o => o.a.visible = o.b.visible = alt < 1500); for (const m of this.glow || []) m.emissiveIntensity = night * .5;
  }
}
const _a = new T.Vector3(), _b = new T.Vector3();
function inside(b, x, z) { if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false; let c = false; const p = b.p; for (let i = 0, j = b.n - 1; i < b.n; j = i++) { const zi = p[i * 2 + 1], zj = p[j * 2 + 1]; if (zi > z !== zj > z && x < (p[j * 2] - p[i * 2]) * (z - zi) / (zj - zi) + p[i * 2]) c = !c; } return c; }

function leafTex() { const mk = f => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); let s = 5; f(x, () => (s = (s * 16807) % 2147483647) / 2147483647); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  const leaf = (x, a, l, w, col) => { x.save(); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, l * .5, 0, l); x.quadraticCurveTo(-w, l * .5, 0, 0); x.fill(); x.restore(); };
  return [mk((x, R) => { for (let i = 0; i < 900; i++) { const a = R() * 6.3, lob = .84 + .16 * Math.sin(a * 5 + 1) * Math.sin(a * 3), r = Math.sqrt(R()) * 112 * lob; x.save(); x.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); leaf(x, R() * 6.3, 11 + R() * 10, 4.5 + R() * 3, `hsl(${72 + R() * 28},${20 + R() * 18}%,${24 + i / 900 * 20 + R() * 14}%)`); x.restore(); } }),
    mk((x, R) => { x.translate(128, 4); x.strokeStyle = '#7d8a4e'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 248); x.stroke(); for (let i = 0; i < 64; i++) { const y = 10 + i * 3.7, L = Math.sin(Math.min(1, i / 50) * 2.5 + .35) * 112; for (const s of [-1, 1]) { x.save(); x.translate(0, y); leaf(x, s * -(1.15 - i * .007), L, 5, `hsl(${76 + R() * 18},${30 + R() * 15}%,${36 + R() * 20}%)`); x.restore(); } } }),
    mk((x, R) => { x.translate(128, 8); x.strokeStyle = '#4b3a28'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 236); x.stroke(); for (let i = 0; i < 520; i++) { const y = R() * 232, W = (1 - y / 250) * 100 + 10, s = R() < .5 ? -1 : 1, r = R() * W; x.save(); x.translate(s * r, y + r * .25); leaf(x, s * -(.5 + R() * .9), 22 + R() * 14, 3.4, `hsl(${92 + R() * 30},${22 + R() * 16}%,${24 + R() * 26}%)`); x.restore(); } })]; }
function treeGeo(k) { const P = [], N = [], U = [], I = []; let v = 0, s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; const o = new T.Vector3(), X = new T.Vector3(), Y = new T.Vector3(), c = new T.Vector3();
  const card = (o, X, Y, n) => { for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(o.x + X.x * a + Y.x * b, o.y + X.y * a + Y.y * b, o.z + X.z * a + Y.z * b); U.push(a * .5 + .5, 1 - b); N.push(...n(P.at(-3), P.at(-2), P.at(-1))); } I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; }; let trunk;
  if (k === 'broad') { trunk = new T.CylinderGeometry(.13, .28, 4.6, 8).translate(0, 2.3, 0); const C = new T.Vector3(0, 6, 0); // foliage in clumps around a few boughs, not one ball
    for (let b = 0; b < 11; b++) { const a = b * 2.4 + R(), h = 1 - 2 * (b + .5) / 11, q = Math.sqrt(1 - h * h) * 1.95, B = new T.Vector3(Math.cos(a) * q * (.8 + R() * .4), 6.1 + h * 1.75, Math.sin(a) * q * (.8 + R() * .4)); const nr = (x, y, z) => { c.set(x, y, z); const d = c.clone().sub(B).multiplyScalar(.5); c.sub(C).divideScalar(3).add(d).add(_a.set(0, .3, 0)).normalize(); return [c.x, c.y, c.z]; };
      for (let i = 0; i < 6; i++) { const w = 1.15 + R() * .5; X.set(R() - .5, R() * .6 - .3, R() - .5).normalize(); Y.set(R() - .5, R() + .2, R() - .5).cross(X).normalize(); o.copy(B).add(_a.set(R() - .5, R() - .5, R() - .5).multiplyScalar(1.1)).addScaledVector(Y, -w); card(o, X.multiplyScalar(w), Y.multiplyScalar(2 * w), nr); } } }
  else if (k === 'palm') { trunk = new T.CylinderGeometry(.16, .26, 9, 7, 4).translate(0, 4.5, 0); const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + (p.getY(i) / 9) ** 2 * .7); for (let i = 0; i < 17; i++) { const a = i * 2.4, e = .75 - i * .075, L = 3.3 - i * .05; let y = 8.95, x = .7, z = 0; o.set(x, y, z); const dx = Math.cos(a), dz = Math.sin(a); X.set(-dz * .62, 0, dx * .62); for (let q = 0; q < 2; q++) { const an = e - q * .75; Y.set(dx * Math.cos(an), Math.sin(an), dz * Math.cos(an)).multiplyScalar(L / 2); const v0 = v; card(o, X, Y, () => [dx * .3, .95, dz * .3]); for (let j = 0; j < 4; j++) { const t = [0, 0, 1, 1][j]; U[(v0 + j) * 2 + 1] = (t + q) / 2; } o.add(Y); } } }
  else { trunk = new T.CylinderGeometry(.08, .28, 9, 6).translate(0, 4.5, 0); for (let l = 0; l < 9; l++) { const y = 1.6 + l * 1.05, w = 2.7 * (1 - l / 10.5); for (let i = 0; i < 5; i++) { const a = i * 1.257 + l * .6, dx = Math.cos(a), dz = Math.sin(a); o.set(0, y + .5, 0); X.set(-dz * w * .5, 0, dx * w * .5); Y.set(dx * w, -w * .38, dz * w); card(o, X, Y, () => { c.set(dx, .7, dz).normalize(); return [c.x, c.y, c.z]; }); } } o.set(0, 10.1, 0); X.set(.4, 0, 0); Y.set(0, 1.7, 0); card(o, X, Y, () => [0, 1, 0]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); return { trunk, crown: g }; }
