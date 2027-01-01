// World: real terrain (AWS/Mapzen DEM), Sentinel-2 imagery, Overture/OSM buildings, roads, runways and water.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ATM } from './sky.js';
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
// Ground materials live in two texture arrays (colour, normal): WebGL only guarantees 16 samplers per shader, and real GPUs enforce it.
const LAYERS = ['grass', 'rock', 'sand', 'asphalt', 'concrete'];
let detail;
async function detailTex(aniso) {
  if (detail) return detail;
  const arr = async s => { const px = await Promise.all(LAYERS.map(async k => pixels(await bitmap(`tex/${k}_${s}.jpg`)))), n = Math.sqrt(px[0].length / 4), d = new Uint8Array(px[0].length * px.length); px.forEach((p, i) => d.set(p, i * p.length)); const t = new T.DataArrayTexture(d, n, n, px.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  const [d, n] = await Promise.all([arr('d'), arr('n')]); return detail = { d, n };
}
const GRASS = '\n#define GRASS(c) (mix(vec3(.1,.145,.042),vec3(.15,.15,.055),smoothstep(.0,.06,c.r-c.g+.03))*clamp(.5+dot(c,vec3(.3,.59,.11))*2.6,.65,1.45))\n';
const HV = `uniform highp sampler2D hI,hO;uniform vec2 ext;
    float bi(highp sampler2D t,vec2 p,float R){float n=float(textureSize(t,0).x);vec2 u=clamp((p+R)/(2.*R)*(n-1.),0.,n-1.001);ivec2 i=ivec2(u);vec2 f=u-vec2(i);return mix(mix(texelFetch(t,i,0).r,texelFetch(t,i+ivec2(1,0),0).r,f.x),mix(texelFetch(t,i+ivec2(0,1),0).r,texelFetch(t,i+ivec2(1,1),0).r,f.x),f.y);}
    float hgt(vec2 p){float m=max(abs(p.x),abs(p.y));float o=bi(hO,p,ext.y);if(m>ext.x-20.)return o;float a=bi(hI,p,ext.x);return mix(a,o,smoothstep(ext.x-1200.,ext.x-20.,m));}`;
const DETAIL = 'uniform highp sampler2DArray dtD,dtN;\n#define TD(l,p) texture(dtD,vec3(p,l))\n#define TN(l,p) texture(dtN,vec3(p,l))\n';

export class World {
  static HV = HV;
  constructor(scene, renderer, Q) { this.scene = scene; this.r = renderer; this.Q = Q; this.g = new T.Group(); scene.add(this.g); this.time = { value: 0 }; }
  dispose() { this.g.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); }); for (const t of this.tx || []) t.dispose(); this.rt?.forEach(r => r.dispose()); this.scene.remove(this.g); this.dead = true; }

  async load(id, prog) {
    const W = this.def = WORLDS[id], p = `worlds/${id}/`; this.id = id; let done = 0; const step = (f, m) => prog(done = Math.max(done, f), m);
    step(.02, 'תמונת לוויין'); const A = Math.min(16, this.r.capabilities.getMaxAnisotropy());
    const jobs = { sat: bitmap(p + 'sat.jpg'), sato: bitmap(p + 'sato.jpg'), dem: bitmap(p + 'dem.png'), demo: bitmap(p + 'demo.png'), mask: bitmap(p + 'mask.png'), geo: load(p + 'geo.bin').then(r => r.arrayBuffer()), det: detailTex(A) };
    let n = 0; for (const k in jobs) jobs[k].then(() => step(.05 + .5 * ++n / 7, 'תמונת לוויין ומפת גבהים'));
    const J = {}; for (const k in jobs) J[k] = await jobs[k];
    this.satImg = J.sat; step(.58, 'בונה את פני השטח'); await tick();
    const hl = new DataView(J.geo).getUint32(0, true); const H = this.meta = JSON.parse(new TextDecoder().decode(new Uint8Array(J.geo, 4, hl))); this.IN = H.inner; this.BIG = H.outer;
    this.buildHeights(J.dem, J.demo); { const d = pixels(J.mask); this.maskN = J.mask.width; this.mask = d; }
    let sat = J.sat; const mx = Math.min(this.Q.sat, this.r.capabilities.maxTextureSize); if (sat.width > mx) sat = await createImageBitmap(sat, { resizeWidth: mx, resizeHeight: mx, resizeQuality: 'high' });
    this.tx = [tex(sat, true, A), tex(J.sato, true, 4), tex(J.mask, false, 4)];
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
    const G0 = mk(false), G1 = mk(true); this.levels = [];
    const U = this.tu = { hI: { value: this.htx[0] }, hO: { value: this.htx[1] }, nI: { value: this.htx[2] }, nO: { value: this.htx[3] }, satI: { value: this.tx[0] }, satO: { value: this.tx[1] }, mk: { value: this.tx[2] },
      rA: { value: this.rt[0].texture }, rB: { value: this.rt[1].texture }, rAc: { value: new T.Vector3() }, rBc: { value: new T.Vector3() }, rC: { value: this.rt[2].texture }, rCc: { value: new T.Vector3() }, ext: { value: new T.Vector2(this.IN, this.BIG) }, tm: this.time,
      dtD: { value: D.d }, dtN: { value: D.n } };
    for (let l = 0; l < 10; l++) {
      const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }); const lu = { lv: { value: new T.Vector4() }, hole: { value: new T.Vector4(0, 0, -1, 0) } };
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, U, lu);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HV}uniform vec4 lv;varying vec3 vW;`)
          .replace('#include <begin_vertex>', `vec2 gp=position.xz;vec2 w0=gp*lv.z+lv.xy;vec2 dd=abs(w0-lv.xy)/(lv.z*64.);float mo=smoothstep(.72,.96,max(dd.x,dd.y));
          vec2 ig=floor(w0/lv.z+.5);vec2 od=ig-2.*floor(ig*.5);w0-=od*mo*lv.z;float hh=hgt(w0);vec3 transformed=vec3(w0.x,hh,w0.y);vW=transformed;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          ${DETAIL}uniform sampler2D nI,nO,satI,satO,mk,rA,rB,rC;uniform vec2 ext;uniform vec3 rAc,rBc,rCc;uniform float tm;uniform vec4 hole;varying vec3 vW;
          vec3 gN;float gWater,gAsph,gRough,gSun=1.;vec3 gEm;
          float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
          ${GRASS}          vec2 wv(vec2 p,float t){return vec2(sin(p.x*.9+p.y*.35+t*1.3)+.6*sin(p.x*2.3-p.y*1.7+t*2.1)+.35*sin(p.y*5.1+p.x*3.3+t*3.),sin(p.y*.8-p.x*.5+t*1.1)+.6*sin(p.y*2.1+p.x*1.9-t*1.9)+.35*sin(p.x*4.7-p.y*3.9+t*2.7));}`)
          .replace('#include <map_fragment>', `
          if(hole.z>0.&&all(lessThan(abs(vW.xz-hole.xy),vec2(hole.z))))discard;
          vec2 P=vW.xz;float mxd=max(abs(P.x),abs(P.y));float oB=smoothstep(ext.x-1200.,ext.x-20.,mxd);float dist=length(vW-cameraPosition);
          vec2 uI=(P+ext.x)/(2.*ext.x),uO=(P+ext.y)/(2.*ext.y);vec2 hp=(P+ext.x)/(2.*ext.x);float hn=float(textureSize(nI,0).x);hp=(hp*(hn-1.)+.5)/hn;
          vec4 nIv=texture2D(nI,hp),nOv=texture2D(nO,uO);gSun=mix(nIv.a,nOv.a,oB);vec2 nn=mix(nIv.xy,nOv.xy,oB)*2.-1.;gN=normalize(vec3(nn.x,sqrt(max(.02,1.-dot(nn,nn))),nn.y));
          vec3 mI=texture2D(mk,uI).rgb;mI*=1.-oB;
          vec3 sc=mix(texture2D(satI,uI).rgb,texture2D(satO,uO).rgb,oB);{float L=lum(sc);sc=max(vec3(0.),mix(vec3(L),sc,1.16))*(1.-.64*smoothstep(.02,.75,L));}
          float wr=mix(mI.r,nOv.b,oB);float fw=max(fwidth(wr),.02);gWater=smoothstep(.5-fw,.5+fw,wr);
          float slope=1.-gN.y;float gs=sc.g-max(sc.r,sc.b)*.94;float green=smoothstep(-.012,.03,gs)+mI.g*.6;green=clamp(green,0.,1.)*(1.-smoothstep(.25,.5,slope));
          float rock=smoothstep(.16,.34,slope);float urb=mI.b*(1.-green)*(1.-rock);
          float snow=smoothstep(.5,.75,min(sc.r,min(sc.g,sc.b)))*step(900.,vW.y);
          float kn=1.-smoothstep(60.,420.,dist),kf=1.-smoothstep(500.,4200.,dist);
          // detail tiles carry only contrast; the real colour stays the satellite's
          vec2 tp=rock>.5&&slope>.3?vec2(P.x+P.y,vW.y):P;
          vec3 d1=mix(mix(TD(2.,tp*.21).rgb,TD(0.,tp*.33).rgb,green),TD(1.,tp*.07).rgb,rock);d1=mix(d1,TD(4.,P*.25).rgb,urb*.9);
          vec3 d2=mix(mix(TD(2.,tp*.031).rgb,TD(0.,tp*.041).rgb,green),TD(1.,tp*.013).rgb,rock);
          vec3 mean=mix(mix(vec3(.62,.55,.45),vec3(.34,.37,.2),green),vec3(.45,.42,.38),rock);mean=mix(mean,vec3(.5),urb*.9);
          float l1=lum(d1)/lum(mean),l2=lum(d2)/lum(mix(mean,vec3(.45),urb*.5));
          vec3 g=sc;vec3 near=mix(sc,sc*.45+lum(sc)*1.05*vec3(.78,1.,.44)*.62,green*.75);near=mix(near,GRASS(sc),green*.88);{float l9=max(lum(sc),.02);near=mix(near,mix(vec3(l9),sc,.45)/l9*mix(l9,.2,.65),urb);}
          g=mix(g,near,kn*.9)*mix(1.,clamp(l1,.35,1.9),kn*(1.-snow*.8))*mix(1.,clamp(l2,.55,1.5),kf*.55*(1.-snow));
          gRough=mix(.97,.55,snow);gAsph=0.;gEm=vec3(0.);
          vec2 qA=(P-rAc.xy)/rAc.z,qB=(P-rBc.xy)/rBc.z;vec4 rd=vec4(0.);float eB=max(abs(qB.x),abs(qB.y)),eA=max(abs(qA.x),abs(qA.y));
          if(eB<1.)rd=texture2D(rB,qB*.5+.5)*(1.-smoothstep(.85,1.,eB));if(eA<1.)rd=mix(rd,texture2D(rA,qA*.5+.5),1.-smoothstep(.85,1.,eA));
          float eC=1.;if(rCc.z>0.){vec2 qC=(P-rCc.xy)/rCc.z;eC=max(abs(qC.x),abs(qC.y));if(eC<1.)rd=mix(rd,texture2D(rC,qC*.5+.5),1.-smoothstep(.8,1.,eC));}
          float side=clamp(rd.a*4.,0.,1.);float asp=smoothstep(.06,.19,rd.r);
          vec3 as=TD(3.,P*.3).rgb,co=TD(4.,P*.36).rgb;
          vec3 pave=mix(vec3(.26,.25,.235),co*co*vec3(.9,.87,.82),.6);g=mix(g,mix(vec3(lum(sc))*1.1,pave,mix(.35,1.,kn)),side*(1.-asp)*mix(.35,.95,kn));
          vec3 asc=vec3(.168,.163,.155)*(.5+lum(as)*1.4)*(.85+.3*TD(2.,P*.017).r);
          float wear=.5+.5*TD(3.,P*.05).r;
          g=mix(g,asc,asp*.94);float mkv=rd.g*(1.-smoothstep(.3,.42,rd.r));g=mix(g,vec3(.78,.78,.74),clamp(mkv*1.5,0.,1.)*wear*.9);
          {float cb=side*smoothstep(.0,.35,rd.r*4.)*(1.-smoothstep(.6,.95,rd.r*4.))*(1.-smoothstep(.7,.95,eC));g=mix(g,vec3(.5,.49,.46),cb*.8);}gAsph=asp;gRough=mix(gRough,mix(.86,.3,atmNight.y*(.5+.5*TD(2.,P*.05).g)),asp);if(atmNight.y>.5)g*=.72;
          // street lights and distant city glow
          gEm=vec3(1.,.72,.42)*atmNight.x*(rd.b*rd.b*(asp*.5+side*.3+.08)*1.5);
          {vec2 c=floor(P/38.);float r=fract(sin(dot(c,vec2(12.98,78.23)))*43758.5);vec2 f=fract(P/38.)-.5;float far=smoothstep(900.,3500.,dist);
           float b=exp(-dot(f,f)*26.)*step(.45,r);b=mix(b,.11,smoothstep(3500.,11000.,dist));float u2=mix(mI.b,smoothstep(.1,.3,lum(sc))*(1.-nOv.b)*.12,oB);gEm+=mix(vec3(1.,.66,.33),vec3(.8,.9,1.),step(.86,r))*b*u2*far*atmNight.x*1.6;}
          vec3 wc=vec3(.008,.036,.05);{float sh=clamp(mI.r<.9?1.-(wr-.5)*2.5:0.,0.,1.);wc=mix(wc,vec3(.02,.1,.1),sh);}
          g=mix(g,wc,gWater);gRough=mix(gRough,mix(.07,.24,smoothstep(300.,9000.,dist)),gWater);gEm*=1.-gWater;
          diffuseColor.rgb=g;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('*=atmShadow(', '*=gSun*atmShadow('))
          .replace('#include <normal_fragment_maps>', `{vec3 N=gN;float kk=1.-smoothstep(30.,260.,dist);
          vec3 t=mix(mix(TN(2.,tp*.21).xyz,TN(0.,tp*.33).xyz,green),TN(1.,tp*.07).xyz,rock);t=mix(t,TN(4.,P*.25).xyz,urb);t=mix(t,mix(TN(4.,P*.36).xyz,TN(3.,P*.3).xyz,asp),max(asp,side));
          t=t*2.-1.;float am=mix(1.,.45,asp)*kk;N=normalize(N+vec3(t.x,0.,-t.y)*am);
          if(rock>.01){vec3 b=TN(1.,tp*.013).xyz*2.-1.;N=normalize(N+vec3(b.x,0.,-b.y)*rock*.7*kf);}
          if(gWater>0.){vec2 fw2=fwidth(P);float pf=max(fw2.x,fw2.y);vec2 w=wv(P*.55,tm)*.035*(1.-smoothstep(.12,.7,pf))+wv(P*.07+wv(P*.013,tm*.2),tm*.7)*.022*(1.-smoothstep(1.,6.,pf));N=normalize(mix(N,vec3(-w.x,1.,-w.y),gWater));}
          normal=normalize((viewMatrix*vec4(N,0.)).xyz);}`)
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm*diffuseColor.rgb*1.5+gEm*.012;');
      };
      m.customProgramCacheKey = () => 'terrain6';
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
    const mat = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor,
      vertexShader: 'attribute vec4 a;attribute vec2 e;varying vec4 v;varying vec2 vE;void main(){v=a;vE=e;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      defines: { SD: this.def.left ? '-1.' : '1.' }, fragmentShader: `varying vec4 v;varying vec2 vE;
      float ln(float x,float c,float w){float f=fwidth(x);return (1.-smoothstep(w-f*.3,w+f,abs(x-c)))*min(1.,w*2./max(f,1e-4)+.15);}
      void main(){float x=v.x,u=v.y,c=floor(v.z+.5),hw=v.w;float ax=abs(x);float f=fwidth(x);
       float as=1.-smoothstep(hw-f*.5,hw+f*.5,ax);float mk=0.;float sd=0.,lp=0.;
       if(c<1.5){mk=ln(ax,hw-.7,.09)+ln(ax,hw/3.,.08)*step(fract(u/12.),.35);}
       else if(c<4.5){mk=ln(x,0.,.075)*step(fract(u/9.),.45);if(c<3.5)mk+=ln(ax,hw*.52,.07)*step(fract(u/9.+.5),.35);mk+=ln(ax,hw-.35,.06)*.7;sd=1.;}
       else if(c<6.5){mk=c<5.5?ln(x,0.,.06)*step(fract(u/7.),.4)*.8:0.;sd=1.;}
       else if(c<7.5){sd=1.;as=0.;}
       else if(c<8.5){mk=ln(x,0.,.18)*.9;}
       else{float L=hw;mk=ln(x,0.,.45)*step(fract(u/60.),.6)+ln(ax,hw-1.2,.45);}
       if(c>1.5&&c<6.5){float de=min(vE.x,vE.y);float jn=step(0.,de);if(jn>.5){mk*=step(10.6,de);float zb=step(6.4,de)*step(de,9.6);float sf=fwidth(x)/.95,sx=abs(fract(x/.95)-.5);float s=mix(1.-smoothstep(.26-sf,.26+sf,sx),.5,smoothstep(.3,.9,sf));if(c<5.5){mk=max(mk,zb*s*step(ax,hw-.35));mk=max(mk,step(10.6,de)*step(de,11.1)*step(ax,hw-.3)*(vE.x<vE.y?step(x*SD,0.):step(0.,x*SD)));}}}
       if(c<7.5&&c>.5){float pu=fract(u/34.)-.5;lp=exp(-(pu*pu*34.*34.)/70.-(ax-hw*.5)*(ax-hw*.5)/40.);}
       gl_FragColor=vec4(as*.25,mk*as*.8,lp,sd*.25*(1.-smoothstep(hw+2.2,hw+2.6,ax)));}` });
    for (const L of cells.values()) { let nv = 0, ni = 0; for (const r of L) { nv += r.n * 2; ni += (r.n - 1) * 6; } const P = new Float32Array(nv * 3), A = new Float32Array(nv * 4), EE = new Float32Array(nv * 2), I = new Uint32Array(ni); let v = 0, q = 0;
      for (const r of L) { let u = 0; const J0 = r.c > 1 && r.c < 7 && r.len > 34 && this.nodeRoads(r.p[0], r.p[1]).length > 2, J1 = r.c > 1 && r.c < 7 && r.len > 34 && this.nodeRoads(r.p[r.n * 2 - 2], r.p[r.n * 2 - 1]).length > 2; const hw = r.w / 2, E = hw + (r.c < 8 ? 2.7 : 1), p = r.p; for (let j = 0; j < r.n; j++) { const x = p[j * 2], z = p[j * 2 + 1]; let ax = 0, az = 0, bx = 0, bz = 0; if (j) { ax = x - p[j * 2 - 2]; az = z - p[j * 2 - 1]; const l = Math.hypot(ax, az) || 1; u += l; ax /= l; az /= l; } if (j < r.n - 1) { bx = p[j * 2 + 2] - x; bz = p[j * 2 + 3] - z; const l = Math.hypot(bx, bz) || 1; bx /= l; bz /= l; } if (!j) { ax = bx; az = bz; } if (j === r.n - 1) { bx = ax; bz = az; }
        let tx = ax + bx, tz = az + bz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const m = Math.min(2, 1 / Math.max(.3, tx * ax + tz * az)) * E; for (const s of [-1, 1]) { const i = v * 2 + (s > 0); P.set([x - tz * s * m, 0, z + tx * s * m], i * 3); A.set([s * E, u, r.c, hw], i * 4); EE.set([J0 ? u : 1e4 + u, J1 ? r.len - u : 1e4], i * 2); } if (j < r.n - 1) { const i = v * 2; I.set([i, i + 2, i + 1, i + 1, i + 2, i + 3], q); q += 6; } v++; } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('a', new T.BufferAttribute(A, 4)); g.setAttribute('e', new T.BufferAttribute(EE, 2)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeBoundingSphere(); this.roadScene.add(new T.Mesh(g, mat)); }
    // painted runway thresholds
    const rt = (n) => new T.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8, depthBuffer: false });
    this.rt = [rt(this.Q.road), rt(this.Q.road), rt(Math.min(2048, this.Q.road * 2))]; this.rt[2].samples = 4; this.roadCam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 100); this.roadCam.up.set(0, 0, -1);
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
      const cc = r.getClearColor(new T.Color()), ca = r.getClearAlpha(), tm = r.toneMapping, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(this.rt[i]); r.clear(); r.render(this.roadScene, C); r.setRenderTarget(null); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sh;
      [U.rAc, U.rBc, U.rCc][i].value.set(X, Z, h); }
  }

  // ---------------------------------------------------------------- buildings
  async buildBuildings(hd, co, D, prog) {
    const nb = Math.min(hd.length / 4, this.Q.bld), CS = 700, cells = new Map(), free = (MARKS[this.id] || []).map(([k, la, lo]) => [...this.xz(la, lo), { eiffel: 62, christ: 40, liberty: 45, burj: 62, bigben: 16 }[k]]); this.B = []; this.bcell = new Map(); let k = 0;
    for (let i = 0; i < nb; i++) { const n = hd[i * 4], p = new Float32Array(n * 2); let cx = 0, cz = 0; for (let j = 0; j < n; j++) { p[j * 2] = co[k++] / 6; p[j * 2 + 1] = co[k++] / 6; cx += p[j * 2]; cz += p[j * 2 + 1]; } cx /= n; cz /= n; if (free.some(f => Math.hypot(cx - f[0], cz - f[1]) < f[2])) continue; let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = 0; j < n; j++) { const x = p[j * 2], z = p[j * 2 + 1], h = this.height(x, z); y0 = Math.min(y0, h); y1 = Math.max(y1, h); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const mh = hd[i * 4 + 2] / 10, b = { p, n, cx, cz, base: y0 + (mh || -1.5), top: y0 + hd[i * 4 + 1] / 10 + (y1 - y0) * .5, gy: y0, kind: hd[i * 4 + 3], mh, x0, x1, z0, z1 }; if (b.top < b.base + 1) b.top = b.base + 2.5; this.B.push(b);
      const key = Math.floor(cx / CS) + ',' + Math.floor(cz / CS); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(b);
      if (mh < 4) for (let a = Math.floor(x0 / 40); a <= Math.floor(x1 / 40); a++) for (let e = Math.floor(z0 / 40); e <= Math.floor(z1 / 40); e++) { const q = a * 65536 + e; let l = this.bcell.get(q); if (!l) this.bcell.set(q, l = []); l.push(b); } }
    this.bmat = this.facade(D); let d = 0; this.bm = [];
    for (const L of cells.values()) { const m = new T.Mesh(this.cellGeo(L), this.bmat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.g.add(m); this.bm.push(m); if (++d % 12 === 0) { prog(d / cells.size); await tick(); } }
  }
  satCol(x, z) { const i = clamp((x + this.IN) / (2 * this.IN) * 256 | 0, 0, 255), j = clamp((z + this.IN) / (2 * this.IN) * 256 | 0, 0, 255), k = (j * 256 + i) * 4; return [this.satS[k], this.satS[k + 1], this.satS[k + 2]]; }
  cellGeo(L) {
    const P = [], N = [], U = [], A = [], I = []; const style = this.def.roof; let v = 0;
    const quad = (a, b, c, d, n, ua, ub, uc, ud, at) => { P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); A.push(...at); } U.push(...ua, ...ub, ...uc, ...ud); I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; };
    const tri = (a, b, c, n, at) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); A.push(...at); } U.push(0, 0, 1, 0, 1, 1); I.push(v, v + 1, v + 2); v += 3; };
    for (const b of L) { const p = b.p, n = b.n, seed = hash(b.cx, b.cz) * 255 | 0, H = b.top - b.gy; let area = 0; for (let j = 0; j < n; j++) { const q = (j + 1) % n; area += p[j * 2] * p[q * 2 + 1] - p[q * 2] * p[j * 2 + 1]; } const s = Math.sign(area) || 1; area = Math.abs(area) / 2; const wall = [seed, b.kind, 0, Math.min(255, H)], roof = [seed, b.kind, 1, Math.min(255, H)];
      const pitched = n === 4 && H < 15 && area < 420 && (style === 'gable' || style === 'mansard') && !b.mh, par = !pitched && H > 5 && !b.mh ? .95 : 0;
      for (let j = 0; j < n; j++) { const q = (j + 1) % n, x0 = p[j * 2], z0 = p[j * 2 + 1], x1 = p[q * 2], z1 = p[q * 2 + 1], l = Math.hypot(x1 - x0, z1 - z0); if (l < .05) continue; const nx = (z1 - z0) / l * s, nz = -(x1 - x0) / l * s; const ub = Math.max(1, Math.round(l / 3)) * 3, y0 = b.base, y1 = b.top + par, h0 = y0 - b.gy, h1 = y1 - b.gy;
        const a = [x0, y0, z0], c = [x1, y0, z1], e = [x1, y1, z1], f = [x0, y1, z0]; if (s > 0) quad(a, f, e, c, [nx, 0, nz], [0, h0], [0, h1], [ub, h1], [ub, h0], wall); else quad(c, e, f, a, [nx, 0, nz], [ub, h0], [ub, h1], [0, h1], [0, h0], wall); }
      let done = false;
      if (pitched) { const e = [0, 1, 2, 3].map(j => Math.hypot(p[(j + 1) % 4 * 2] - p[j * 2], p[(j + 1) % 4 * 2 + 1] - p[j * 2 + 1])); const o = e[0] + e[2] < e[1] + e[3] ? 0 : 1, V = j => [p[(j + o) % 4 * 2], b.top, p[(j + o) % 4 * 2 + 1]], w = Math.min(e[o], e[o + 2]); const rh = Math.min(5, w * (this.id === 'alps' ? .38 : .32)), m1 = [(V(0)[0] + V(1)[0]) / 2, b.top + rh, (V(0)[2] + V(1)[2]) / 2], m2 = [(V(2)[0] + V(3)[0]) / 2, b.top + rh, (V(2)[2] + V(3)[2]) / 2]; roof[2] = 2; const nr = (a, c, d) => { const n = _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); if (n.y < 0) n.negate(); return [n.x, n.y, n.z]; };
        const S = (a, c, d, f) => { const N = nr(a, c, d), W = Math.hypot(c[0] - a[0], c[2] - a[2]); _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])); _a.y > 0 ? quad(a, c, d, f, N, [0, 0], [W, 0], [W, 4], [0, 4], roof) : quad(f, d, c, a, N, [0, 4], [W, 4], [W, 0], [0, 0], roof); }; S(V(1), V(2), m2, m1); S(V(3), V(0), m1, m2);
        const ga = (a, c, d) => { _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); const ox = (a[0] + c[0]) / 2 - b.cx, oz = (a[2] + c[2]) / 2 - b.cz; const w3 = [seed, b.kind, 3, 0]; if (_a.x * ox + _a.z * oz > 0) tri(a, c, d, _a.toArray(), w3); else tri(c, a, d, _a.negate().toArray(), w3); }; ga(V(0), V(1), m1); ga(V(2), V(3), m2); done = true; }
      if (!done) { const c = []; for (let j = 0; j < n; j++) c.push(new T.Vector2(p[j * 2], p[j * 2 + 1])); let f = []; try { f = T.ShapeUtils.triangulateShape(c, []); } catch { } const v0 = v; for (const q of c) { P.push(q.x, b.top, q.y); N.push(0, 127, 0, 0); U.push(q.x, q.y); A.push(...roof); v++; } for (const t of f) { const [a, e, d] = t, cr = (c[e].x - c[a].x) * (c[d].y - c[a].y) - (c[e].y - c[a].y) * (c[d].x - c[a].x); cr > 0 ? I.push(v0 + a, v0 + d, v0 + e) : I.push(v0 + a, v0 + e, v0 + d); }
        if (area > 110 && H > 8 && n < 40) { const dx = p[2] - p[0], dz = p[3] - p[1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, bn = area > 700 ? 3 : 1 + seed % 2, R = Math.sqrt(area) * .22; for (let q = 0; q < bn; q++) { const r1 = hash(b.cx + q, b.cz) - .5, r2 = hash(b.cx, b.cz + q) - .5, X = b.cx + r1 * R * 1.5, Z = b.cz + r2 * R * 1.5, w = 1.4 + hash(q, b.cx) * Math.min(4, R * .4), d = 1.2 + hash(q, b.cz) * Math.min(3, R * .3), h = q ? 1.6 : 2.8; if (!inside(b, X, Z)) continue; const V = (i, j, y) => [X + ux * w * i - uz * d * j, b.top + y, Z + uz * w * i + ux * d * j], at = [seed, b.kind, 4, 0]; const bx = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; for (let e = 0; e < 4; e++) { const [a0, a1] = bx[e], [b0, b1] = bx[(e + 1) % 4], n0 = [(a0 + b0) / 2, (a1 + b1) / 2]; quad(V(a0, a1, 0), V(b0, b1, 0), V(b0, b1, h), V(a0, a1, h), [ux * n0[0] - uz * n0[1], 0, uz * n0[0] + ux * n0[1]], [0, 0], [1, 0], [1, 1], [0, 1], at); } quad(V(1, 1, h), V(1, -1, h), V(-1, -1, h), V(-1, 1, h), [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], at); } } }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('fuv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('fa', new T.BufferAttribute(new Uint8Array(A), 4)); g.setIndex(v > 65535 ? new T.Uint32BufferAttribute(I, 1) : new T.Uint16BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
  }
  facade(D) {
    const m = new T.MeshStandardMaterial({ roughness: .9, side: T.DoubleSide, shadowSide: T.BackSide }), W = this.def.walls.map(c => new T.Color(c)), id = this.id;
    const mat = { jerusalem: 1, paris: 1, nyc: 2, london: 2, alps: 3, canyon: 3 }[id] || 0; // plaster, ashlar, brick, timber
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { wc: { value: W }, satI: { value: this.tx[0] }, dtD: { value: D.d }, dtN: { value: D.n }, ext: { value: this.IN }, rs: { value: { flat: 0, mansard: 1, gable: 2 }[this.def.roof] }, snow: { value: id === 'alps' ? 1 : 0 }, mt: { value: mat }, lg: { value: { telaviv: .8, rio: .75, dubai: .6, jerusalem: .35, tokyo: .6, paris: 0, london: .1, nyc: .05 }[id] ?? .2 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fuv;attribute vec4 fa;varying vec2 vU;varying vec4 vA;varying vec3 vW,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=fuv;vA=fa;vW=position;vNw=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        ${DETAIL}uniform vec3 wc[4];uniform sampler2D satI;uniform float ext,rs,snow,mt,lg;varying vec2 vU;varying vec4 vA;varying vec3 vW,vNw;float gR,gM;vec3 gE,gNo;
        float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        // anti-aliased rectangle in metres
        float rc(vec2 p,vec2 a,vec2 b,vec2 w){vec2 q=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p));return q.x*q.y;}
        // what you see through a pane: a furnished box room behind the wall
        vec3 room(vec2 q,vec3 v,vec2 sz,float r,out float lit){vec3 o=vec3(q,0.),iv=1./(abs(v)+1e-4);vec3 t=(vec3(v.x>0.?sz.x:0.,v.y>0.?sz.y:0.,4.5)-o*vec3(1.,1.,0.))*sign(v+1e-5);t=abs(t)*iv;float k=min(t.x,min(t.y,t.z));vec3 h=o+v*k;
          vec3 wl=mix(vec3(.62,.56,.47),vec3(.5,.55,.58),step(.5,fract(r*7.)));wl=mix(wl,vec3(.55,.3,.22),step(.88,fract(r*13.)));vec3 c=t.y<=k+1e-4?(v.y>0.?vec3(.72):vec3(.3,.2,.13)):wl;
          if(t.z<=k+1e-4){float pic=rc(h.xy,sz*vec2(.3,.45),sz*vec2(.6,.75),vec2(.01));c=mix(c,vec3(.15,.2,.24)+.4*vec3(fract(r*31.),fract(r*57.),fract(r*17.)),pic*.8);if(h.y<1.)c*=mix(1.,.35,step(.25,fract(h.x*.4+r)));}
          lit=1.-.5*h.z/4.5;return c*(1.-.72*clamp(h.z/4.5,0.,1.));}`)
        .replace('#include <map_fragment>', `{
        float sd=floor(vA.x+.5)/255.,kd=floor(vA.y+.5),tp=floor(vA.z+.5),H=vA.w>254.5?1e4:vA.w;gR=.9;gM=0.;gE=vec3(0.);gNo=normalize(vNw);vec3 c;
        vec3 V=vW-cameraPosition;float dist=length(V);V/=max(dist,.001);
        vec3 wl=wc[int(mod(floor(vA.x+.5),4.)+.5)]*(.66+.24*h2(vec2(sd,3.)));wl=mix(vec3(dot(wl,vec3(.3,.59,.11))),wl,.74);
        if(tp<.5){
          vec3 Tn=normalize(vec3(-gNo.z,0.,gNo.x));{float q=dot(dFdx(vW),Tn)*dFdx(vU.x)+dot(dFdy(vW),Tn)*dFdy(vU.x);if(q<0.)Tn=-Tn;}
          vec3 v=vec3(dot(V,Tn),V.y,max(.02,abs(dot(V,gNo))));
          bool com=kd>.5&&kd<1.5,glass=com&&(H>38.||sd>.55);vec2 cs=glass?vec2(1.5,3.6):vec2(3.,3.3);vec2 g=vU/cs,id=floor(g),p=(g-id)*cs,w=fwidth(vU)*.7+1e-4;
          float lod=smoothstep(.3,.85,max(w.x/cs.x,w.y/cs.y)*1.4),nr=1.-smoothstep(45.,150.,dist);float r=h2(id+sd*91.),on=step(glass?.66:.66,h2(id*1.7+sd*17.));
          // wall material
          vec3 gr=TD(4.,vU*.31).rgb,g2=TD(4.,vU*vec2(.043,.027)+sd).rgb;float tx=mix(1.,.62+dot(gr,vec3(.33))*.78,nr)*(.72+dot(g2,vec3(.33))*.58);
          float ml=mix(1.,0.,smoothstep(.15,.5,max(w.x*4.,w.y*12.)));
          if(mt>.5&&mt<1.5){vec2 b=vec2(vU.x/.72,vU.y/.36);b.x+=.5*mod(floor(b.y),2.);vec2 f=fract(b);float jt=step(.022,f.x)*step(.045,f.y);tx*=mix(1.,mix(.72,.93+.14*h2(floor(b)+sd),jt),ml);}
          else if(mt>1.5&&mt<2.5&&!glass){vec2 b=vec2(vU.x/.23,vU.y/.078);b.x+=.5*mod(floor(b.y),2.);vec2 f=fract(b);float jt=step(.05,f.x)*step(.14,f.y),m2=1.-smoothstep(.12,.5,w.y/.078);tx*=mix(1.,mix(1.25,.84+.3*h2(floor(b)+sd),jt),m2);}
          else if(mt>2.5){float b=vU.y/.19;tx*=mix(1.,.55+.55*smoothstep(0.,.25,fract(b))*(.9+.2*h2(vec2(floor(b),sd))),1.-smoothstep(.15,.6,w.y/.19));}
          vec3 wc2=wl*tx;
          // floor line, cornice, plinth
          float top=H-vU.y;if(!glass){float ln=rc(vec2(.5,p.y),vec2(0.,-.02),vec2(1.,rs>.5&&rs<1.5?.2:.09),vec2(.01,w.y));wc2*=1.+.1*ln*(1.-lod);wc2*=1.-.32*(1.-smoothstep(0.,.35,cs.y-p.y))*.35*(1.-lod);}
          wc2*=mix(.72,1.,smoothstep(.45,.5+w.y,vU.y));wc2*=1.+.16*(1.-smoothstep(.55,.6+w.y,top));wc2*=mix(.66,1.,smoothstep(.6,1.,top)+step(top,.6));
          // streaks and dirt
          wc2*=1.-.16*(1.-smoothstep(0.,9.,vU.y))*(.5+.5*gr.r);
          bool shop=vU.y<4.&&com&&H>7.;bool res=kd<.5||kd>1.5;
          bool logg=!glass&&res&&H>9.&&vU.y>3.3&&fract(sd*17.)<lg&&mod(id.x+floor(sd*9.),3.)<1.;
          vec2 a,b;float dp=.2,ht=cs.y;vec2 P0=p;
          if(shop){float X=mod(vU.x,6.);P0=vec2(X,vU.y);a=vec2(.25,.35);b=vec2(5.75,3.);dp=.35;r=h2(vec2(floor(vU.x/6.),sd));ht=3.2;}
          else if(glass){a=vec2(.04,.0);b=vec2(1.46,3.6);dp=.07;}
          else if(logg){a=vec2(.06,.12);b=vec2(2.94,3.02);dp=1.25;}
          else{float ww=mix(.55,.95,fract(sd*7.));a=vec2(ww,rs>.5&&rs<1.5?.35:.95);b=vec2(3.-ww,2.72);if(mt>2.5){a.x+=.15;b.x-=.15;}}
          float open=step(.3,vU.y)*step(.9,top)*step(4.,H+step(.5,mt));
          float hole=rc(P0,a,b,w)*open;
          float avg=glass?.8:logg?.5:shop?.7:.3;
          // parallax: step into the recess
          vec2 q=P0+v.xy/v.z*dp;q=mix(P0,q,nr);float in1=rc(q,a,b,w);
          vec3 win;float wr=.06,wm=0.;vec3 em=vec3(0.);float il=1.;vec3 rm;
          vec3 fr=mix(vec3(.78),vec3(.06,.065,.07),step(.45,fract(sd*23.)));if(mt>2.5)fr=vec3(.3,.18,.1);
          if(glass){vec3 ti=mix(vec3(.10,.17,.21),vec3(.24,.21,.17),step(.7,fract(sd*5.)));ti=mix(ti,vec3(.14,.2,.17),step(.85,fract(sd*3.)));rm=room(p,v,cs,r,il)*.55;
            float sp=1.-smoothstep(.75,.75+w.y,p.y);float mu=1.-rc(p,vec2(.04,.0),vec2(1.46,3.6),w);float fl=1.-smoothstep(.07,.07+w.y,abs(p.y-.78));
            win=mix(ti*(.75+.5*r),rm*ti*3.,.32*(1.-sp)*nr);win=mix(win,ti*.75,sp);win=mix(win,vec3(.32,.33,.34)*(.5+sd),max(mu,fl)*(1.-lod)*step(.3,fract(sd*41.)));wm=.82*(1.-max(mu,fl)*.5);wr=.05+.05*r;em=rm*on*(1.-sp)*2.1;hole=open*step(.0,vU.y);in1=1.;
            vec2 tl=vec2(h2(id+.3),h2(id+.7))-.5;gNo=normalize(gNo+(Tn*tl.x+vec3(0.,tl.y,0.))*.028*nr);}
          else{vec2 c0=a,c1=b;if(logg){c0=vec2(.35,.12);c1=vec2(2.65,2.5);}float ge=rc(q,c0+.06,c1-.06,w)*(1.-rc(vec2(q.x,.5),vec2((c0.x+c1.x)*.5-.03,0.),vec2((c0.x+c1.x)*.5+.03,1.),vec2(w.x,.01))*(shop?0.:1.));
            if(rs>.5&&!shop&&!logg)ge*=1.-rc(vec2(.5,q.y),vec2(0.,mix(a.y,b.y,.66)-.02),vec2(1.,mix(a.y,b.y,.66)+.02),vec2(.01,w.y));
            if(shop)ge*=1.-rc(vec2(mod(q.x,1.9),.5),vec2(.0),vec2(.05,1.),vec2(w.x,.01));
            rm=room(shop?vec2(q.x,q.y):q,v,shop?vec2(6.,4.):cs,r,il);
            if(shop)rm*=.9+.9*vec3(h2(floor(q*vec2(1.6,1.3))+r),h2(floor(q*vec2(1.6,1.3))+r+2.),h2(floor(q*vec2(1.6,1.3))+r+5.))*step(.35,q.y)*(1.-step(2.1,q.y));
            float bl=step(.45,h2(id+sd*33.))*(shop?0.:1.);float bh=mix(a.y,b.y,1.-.75*h2(id*3.1+sd));float cu=bl*smoothstep(bh-w.y,bh+w.y,q.y);vec3 cl=mix(vec3(.66,.63,.56),vec3(.45,.47,.48),r)*(.85+.15*step(.5,fract(q.y*9.)*nr+.5*(1.-nr)));rm=mix(rm,cl*.55,cu);
            vec3 gl=mix(vec3(.05,.06,.065),rm,.6);win=mix(fr*.8,gl,ge);if(logg){vec3 bw=wl*.62;win=mix(bw,win,rc(q,c0,c1,w));}
            wr=mix(.5,.05,ge);wm=ge*.2;em=rm*on*ge*(shop?1.9:1.5)*mix(1.,.55,cu);if(shop)em=rm*ge*1.8;
            win=mix(wc2*.62,win,in1);wr=mix(.9,wr,in1);wm*=in1;em*=in1;
            win*=mix(1.,mix(.45,1.,smoothstep(0.,dp*1.1+.1,b.y-q.y)),nr*.8);
            if(logg){float ry=p.y-.12;float gls=step(.5,fract(sd*29.));float rl=(1.-step(1.02,ry))*step(0.,ry);float bars=gls>.5?.0:max(step(.55,fract(p.x*8.))*(1.-smoothstep(.1,.35,w.x*8.))+.45*smoothstep(.1,.35,w.x*8.),step(.96,ry));
              vec3 rcx=gls>.5?mix(win,vec3(.3,.38,.4),.45):mix(win,fr*.6,bars);if(gls>.5&&ry>.97)rcx=vec3(.6);win=mix(win,rcx,rl);wr=mix(wr,.15,rl*gls);em*=1.-rl*.4;}
          }
          float q0=hole*(1.-lod)+avg*lod*open;
          vec3 avc=glass?win:mix(vec3(.07,.08,.09),vec3(.25,.24,.22),r*.4);
          c=mix(wc2,mix(win,avc,lod),q0);gR=mix(.9,mix(wr,.2,lod*.6),q0);gM=mix(0.,wm*(1.-lod*.3),q0);
          // sill, lintel, surround
          if(!glass&&!shop&&!logg){float sl=rc(p,vec2(a.x-.12,a.y-.1),vec2(b.x+.12,a.y),w)*open*(1.-lod);c=mix(c,wl*1.12,sl);c*=1.-.3*rc(p,vec2(a.x-.1,a.y-.24),vec2(b.x+.1,a.y-.1),vec2(w.x,.05))*open*(1.-lod);
            if(rs>.5&&rs<1.5||mt>.5&&mt<1.5){float su=rc(p,a-.14,b+.14,w)*(1.-hole)*open*(1.-lod);c=mix(c,wl*1.1,su*.6);}
            if(rs>.5&&rs<1.5&&vU.y>3.3){float ry=p.y-.35,rl=step(0.,ry)*step(ry,.85)*rc(vec2(p.x,.5),vec2(a.x-.1,0.),vec2(b.x+.1,1.),vec2(w.x,.01))*open;float bb=max(step(.62,fract(p.x*9.))*(1.-smoothstep(.1,.35,w.x*9.))+.38*smoothstep(.1,.35,w.x*9.),step(.8,ry));c=mix(c,vec3(.025),rl*bb*(1.-lod));}}
          if(shop){vec3 sc=.12+.8*vec3(h2(vec2(r,1.)),h2(vec2(r,2.)),h2(vec2(r,3.)));sc=mix(sc,vec3(dot(sc,vec3(.33))),.35);float X=P0.x;float bd=rc(vec2(X,vU.y),vec2(.15,3.08),vec2(5.85,3.72),w);
            vec2 tq=(vec2(X,vU.y)-vec2(1.4,3.24))/vec2(.26,.32);float tx2=step(0.,tq.x)*step(tq.x,4.+floor(r*8.))*step(0.,tq.y)*step(tq.y,1.)*step(.22,fract(tq.x))*step(.3,h2(floor(tq*vec2(4.,4.))+r));tx2*=1.-smoothstep(.02,.07,w.x);
            vec3 sg=mix(sc*.6,vec3(.9),tx2);c=mix(c,sg,bd);gR=mix(gR,.45,bd);gM*=1.-bd;em=mix(em,sg*1.3,bd);q0=max(q0,bd);
            if(r>.55){float aw=rc(vec2(X,vU.y),vec2(.1,2.45),vec2(5.9,3.05),w);vec3 ac=mix(sc,vec3(.85),step(.5,fract(X*1.4)));c=mix(c,ac*.75,aw);gR=mix(gR,.9,aw);gM*=1.-aw;em*=1.-aw*.85;}}
          vec3 lc=mix(vec3(1.,.67,.36),vec3(.86,.93,1.),step(.72,h2(id.yy+sd))*(glass?1.:.3));
          vec3 eL=mix(em*lc*1.25,lc*on*.3*(glass?.7:.55),lod);gE=eL*q0*atmNight.x*(.3+.6*r);
        }else if(tp<1.5){vec3 s=texture2D(satI,(vW.xz+ext)/(2.*ext)).rgb*.8;vec3 k=TD(4.,vW.xz*.13).rgb;float nr=1.-smoothstep(120.,500.,dist);c=mix(s*1.05,vec3(dot(s,vec3(.33)))*1.1,.35)*(.9+.2*sd)*mix(1.,.55+dot(k,vec3(.33))*.9,nr);if(snow>.5&&vW.y>2500.)c=vec3(.8);}
        else if(tp<2.5){vec3 t=rs<1.5?vec3(.2,.22,.25):snow>.5?vec3(.19,.15,.13):mix(vec3(.25,.13,.09),vec3(.16,.15,.16),step(.5,sd));float w=fwidth(vU.y)*2.6;c=t*(.8+.35*mix(step(.25,fract(vU.y*2.6)),.75,smoothstep(.2,.7,w)))*(.85+.3*mix(h2(floor(vU*vec2(2.,2.6))),.5,smoothstep(.2,.7,w)));gR=.8;}
        else if(tp<3.5)c=wl;else{float lv=step(.35,fract(vW.y*5.));c=vec3(.5)*(.7+.5*sd)*(abs(vNw.y)<.5?mix(.9,.55+.45*lv,1.-smoothstep(.1,.5,fwidth(vW.y)*5.)):1.);gR=.6;}
        diffuseColor.rgb=c;if(atmNight.y>.5)gR*=.7;}`)
        .replace('#include <normal_fragment_maps>', 'if(vA.z<.5){vec3 n9=normalize((viewMatrix*vec4(gNo,0.)).xyz);normal=dot(n9,normalize(vViewPosition))<0.?-n9:n9;}')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;'); };
    return m;
  }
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
