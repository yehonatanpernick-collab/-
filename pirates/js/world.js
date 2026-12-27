// World: islands (procedural height field, photographed ground textures), harbour fort, palms, rocks, treasure sites.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SIZE = 3600, RADIUS = 1650;
const GRID = 1024;
export const ISLANDS = [
  { id: 'port', name: 'נמל המלח', x: -430, z: 420, R: 215, peak: 42, seed: 3, port: true },
  { id: 'skull', name: 'אי הגולגולת', x: 540, z: 560, R: 240, peak: 92, seed: 11, dig: 3.6 },
  { id: 'palms', name: 'אי הדקלים', x: -760, z: -540, R: 190, peak: 26, seed: 23, dig: .9 },
  { id: 'thunder', name: 'צוקי הרעם', x: 800, z: -640, R: 250, peak: 128, seed: 37, dig: 2.4 },
  { id: 'fang', name: 'שן הכריש', x: 60, z: -1020, R: 110, peak: 58, seed: 41 },
  { id: 'ghost', name: 'אי הרוחות', x: -1220, z: 130, R: 150, peak: 48, seed: 53 },
  { id: 'reef', name: 'שונית הסירנות', x: 130, z: 1130, R: 125, peak: 17, seed: 67 },
];
const h2 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const sm = t => t * t * (3 - 2 * t), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return sm(t); }, mix = (a, b, t) => a + (b - a) * t;
function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j); return mix(mix(h2(i, j, s), h2(i + 1, j, s), u), mix(h2(i, j + 1, s), h2(i + 1, j + 1, s), u), v); }
function fbm(x, y, s, o = 5) { let a = .5, r = 0; for (let i = 0; i < o; i++) { r += a * noise(x, y, s + i); x = x * 2.03 + 11.7; y = y * 2.03 - 5.3; a *= .5; } return r; }
function ridge(x, y, s) { let a = .55, r = 0; for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(noise(x, y, s + i * 7) * 2 - 1); r += a * n * n; x = x * 2.1 + 3.1; y = y * 2.1 + 7.7; a *= .47; } return r; }

function islandH(I, x, z) {
  const dx = x - I.x, dz = z - I.z, r = Math.hypot(dx, dz) / I.R; if (r > 2.1) return -30;
  const warp = (fbm(dx / 95 + 50, dz / 95 + 50, I.seed) - .5) * .85, t = 1 - r - warp * ss(0, .5, r);
  let h;
  if (t <= 0) h = -30 * sm(Math.min(1, -t * 1.5)) - Math.min(1, -t * 14) * 1.3;
  else {
    h = Math.min(t / .2, 1) * 3.2;
    const m = ss(.14, .85, t); if (m > 0) h += I.peak * Math.pow(m, 1.25) * (.35 + .95 * ridge(dx / 82, dz / 82, I.seed)) + (fbm(dx / 14, dz / 14, I.seed, 4) - .5) * 7 * ss(.16, .4, t);
  }
  if (I.fort) { const f = I.fort, d = Math.hypot(x - f.x, z - f.z); h = mix(f.y, h, ss(44, 74, d)); }
  return h;
}

export class World {
  constructor(scene, q, max, tex, props, palm) {
    this.max = max;
    this.scene = scene; this.q = q; this.group = new THREE.Group(); scene.add(this.group); this.time = { value: 0 }; this.flames = [];
    for (const I of ISLANDS) { if (I.port) { this.placePort(I); } }
    // baked height grid shared by physics, the ocean shader and the chart
    const H = this.H = new Float32Array(GRID * GRID).fill(-30), hf = new Uint16Array(GRID * GRID);
    for (const I of ISLANDS) { const g = v => Math.max(0, Math.min(GRID - 1, Math.floor((v / SIZE + .5) * GRID))), e = I.R * 2.1; for (let j = g(I.z - e); j <= g(I.z + e); j++) for (let i = g(I.x - e); i <= g(I.x + e); i++) { const x = ((i + .5) / GRID - .5) * SIZE, z = ((j + .5) / GRID - .5) * SIZE; H[j * GRID + i] = Math.max(H[j * GRID + i], islandH(I, x, z)); } }
    for (let i = 0; i < H.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(H[i]);
    this.hmap = new THREE.DataTexture(hf, GRID, GRID, THREE.RedFormat, THREE.HalfFloatType); this.hmap.minFilter = this.hmap.magFilter = THREE.LinearFilter; this.hmap.needsUpdate = true;
    this.mat = this.terrainMat(tex);
    this.palmParts = this.parts(palm); this.props = props;
    for (const I of ISLANDS) this.buildIsland(I);
    const port = ISLANDS[0]; this.buildFort(port, tex, props);
  }

  applyQuality() { for (const I of ISLANDS) I.detail(this.q); }

  heightAt(x, z) { const u = (x / SIZE + .5) * GRID - .5, v = (z / SIZE + .5) * GRID - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= GRID - 1 || j >= GRID - 1) return -30; const a = u - i, b = v - j, H = this.H, k = j * GRID + i; return mix(mix(H[k], H[k + 1], a), mix(H[k + GRID], H[k + GRID + 1], a), b); }
  depthAt(x, z) { return -this.heightAt(x, z); }

  // walk outwards from the island centre until the ground drops to height y
  shore(I, ang, y) { const c = Math.cos(ang), s = Math.sin(ang); let last = 0; for (let r = 0; r < I.R * 2; r += 1.5) if (islandH(I, I.x + c * r, I.z + s * r) > y) last = r; return { x: I.x + c * last, z: I.z + s * last, r: last }; }

  placePort(I) {
    const a = Math.atan2(-I.z, -I.x) + .15; I.ang = a;
    const s = this.shore(I, a, 3); const r = Math.max(40, s.r - 62); I.fort = { x: I.x + Math.cos(a) * r, z: I.z + Math.sin(a) * r, y: 12 };
    const p = this.shore(I, a + .42, .4); I.pierA = a + .42; I.pier = p; I.dock = { x: p.x + Math.cos(I.pierA) * 78, z: p.z + Math.sin(I.pierA) * 78 };
  }

  parts(root) { root.updateMatrixWorld(true); const out = []; root.traverse(o => { if (o.isMesh) { const g = this.plain(o.geometry); g.applyMatrix4(o.matrixWorld); out.push({ g, m: o.material }); } }); return out; }
  // de-quantise so transforms can be baked in
  plain(src) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = src.attributes[k]; if (!a) continue; const n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, n)); } if (src.index) g.setIndex(src.index.clone()); return g; }

  terrainMat(t) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, map: t.sand_d, normalMap: t.sand_n, envMapIntensity: .9 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { rkD: { value: t.rock_d }, rkN: { value: t.rock_n }, jgD: { value: t.jungle_d }, jgN: { value: t.jungle_n }, uT: this.time });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vWN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vWN; uniform sampler2D rkD,rkN,jgD,jgN; uniform float uT; vec3 gT; vec4 gW; float gWet;
        float hh(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y); }
        vec3 tri(sampler2D s,vec3 p,vec3 w){ return texture2D(s,p.zy).rgb*w.x+texture2D(s,p.xz).rgb*w.y+texture2D(s,p.xy).rgb*w.z; }`)
        .replace('#include <map_fragment>', `
          vec3 wn=normalize(vWN); gT=pow(abs(wn),vec3(5.)); gT/=dot(gT,vec3(1.)); float ns=nn(vW.xz*.06)*.6+nn(vW.xz*.31)*.4;
          float rock=smoothstep(.80,.66,wn.y+(ns-.5)*.18); float jg=smoothstep(3.1,5.4,vW.y+(ns-.5)*3.4)*(1.-rock); float sand=max(0.,1.-rock-jg);
          vec3 cs=mix(texture2D(map,vW.xz*.16).rgb,texture2D(map,vW.xz*.031).rgb,.45); cs=pow(cs,vec3(.86))*vec3(1.42,1.27,1.02);
          vec3 cr=mix(tri(rkD,vW*.055,gT),tri(rkD,vW*.013,gT),.5)*vec3(.98,.92,.84)*1.1;
          vec3 cj=mix(texture2D(jgD,vW.xz*.14).rgb,texture2D(jgD,vW.xz*.024).rgb,.5); cj=mix(cj*vec3(.62,.70,.36),cj*vec3(.34,.47,.22),smoothstep(.3,.7,ns))*mix(.72,1.12,nn(vW.xz*.9));
          cr=mix(cr,cj,smoothstep(.45,.9,wn.y+ns*.3-.2)*.55*smoothstep(5.,14.,vW.y));
          gWet=1.-smoothstep(.5,1.7,vW.y+(ns-.5)*.5+sin(uT*.35)*.12);
          vec3 al=cs*sand+cr*rock+cj*jg; al*=mix(1.,.46,gWet); al*=mix(.62,1.,smoothstep(0.,1.,nn(vW.xz*.017)+.35));
          diffuseColor.rgb*=al; gW=vec4(sand,rock,jg,0.);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.96,.22,gWet*gW.x+gWet*gW.y*.6);')
        .replace('#include <normal_fragment_maps>', `
          vec3 n1=texture2D(normalMap,vW.xz*.16).xyz*2.-1.; vec3 n3=texture2D(jgN,vW.xz*.14).xyz*2.-1.;
          vec3 rx=texture2D(rkN,vW.zy*.055).xyz*2.-1., ry=texture2D(rkN,vW.xz*.055).xyz*2.-1., rz=texture2D(rkN,vW.xy*.055).xyz*2.-1.;
          vec3 fl=n1*gW.x+n3*gW.z*1.3; vec3 pert=vec3(fl.x,0.,-fl.y)*(1.-gWet*.7);
          pert+=(vec3(0.,rx.y,rx.x)*gT.x+vec3(ry.x,0.,-ry.y)*gT.y+vec3(rz.x,rz.y,0.)*gT.z)*gW.y*1.5;
          normal=normalize(normal+(viewMatrix*vec4(pert,0.)).xyz*.9);`);
    };
    return m;
  }

  buildIsland(I) {
    const n = this.max.terrain, ext = I.R * 3.1, g = new THREE.PlaneGeometry(ext, ext, n, n); g.rotateX(-Math.PI / 2); g.translate(I.x, 0, I.z); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, islandH(I, p.getX(i), p.getZ(i)));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const half = []; for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) { const a = j * (n + 1) + i, b = a + 2, c = a + 2 * (n + 1), d = c + 2; half.push(a, c, b, c, d, b); }
    const full = g.index, coarse = new THREE.BufferAttribute(new Uint32Array(half), 1); I.detail = q => g.setIndex(q.terrain <= n / 2 ? coarse : full); I.detail(this.q);
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.castShadow = false; m.layers.enable(1); this.group.add(m);
    let seed = I.seed * 1000; const R = () => h2(seed++, 17, 5);
    const nrmY = (x, z) => { const a = islandH(I, x + 1, z) - islandH(I, x - 1, z), b = islandH(I, x, z + 1) - islandH(I, x, z - 1); return 2 / Math.hypot(a, b, 2); };
    const nearFort = (x, z) => I.fort && Math.hypot(x - I.fort.x, z - I.fort.z) < 58;
    // palms: dense along the beach line, thinning inland
    const mats = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler(); let guard = 0;
    const want = Math.round(this.max.palms * (I.R / 200) * (I.id === 'palms' ? 1.5 : I.id === 'fang' ? .4 : 1));
    while (mats.length < want && guard++ < 6000) {
      const a = R() * 6.283, r = Math.sqrt(R()) * I.R * 1.15, x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r, h = islandH(I, x, z);
      if (h < 1.9 || h > 34 || nrmY(x, z) < .78 || nearFort(x, z) || (h > 12 && R() < .45)) continue;
      const s = 1.35 + R() * 1.15; mats.push(M.compose(P.set(x, h - .25, z), Q.setFromEuler(E.set((R() - .5) * .22, R() * 6.28, (R() - .5) * .22)), S.set(s, s * (.9 + R() * .35), s)).clone());
    }
    I.inst = [];
    for (const { g: pg, m: pm } of this.palmParts) this.inst(pg, this.wind(pm), mats, I, true);
    // rocks on the waterline and cliffs on steep flanks
    const rocks = this.rockParts ||= ['rock_moss_set_01', 'coast_rocks_05', 'namaqualand_cliff_02'].map(k => { const hi = this.parts(this.props[k]), lo = this.parts(this.props[k + '_lod']); hi.forEach((p, i) => p.lo = lo[i].g); return hi; });
    const dg = I.dig !== undefined && this.shore(I, I.dig, 2.2);
    const place = (part, cnt, ok, sc, sink) => { const list = []; let gd = 0; while (list.length < cnt && gd++ < 5000) { const a = R() * 6.283, r = Math.sqrt(R()) * I.R * 1.35, x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r, h = islandH(I, x, z); if (!ok(h, x, z) || nearFort(x, z) || (dg && Math.hypot(x - dg.x, z - dg.z) < 16) || (I.pier && Math.hypot(x - I.dock.x, z - I.dock.z) < 95)) continue; const s = sc[0] + R() * R() * (sc[1] - sc[0]); list.push(M.compose(P.set(x, h - sink * s, z), Q.setFromEuler(E.set((R() - .5) * .3, R() * 6.28, (R() - .5) * .3)), S.set(s, s * (.8 + R() * .5), s)).clone()); } for (const { g: pg, m: pm, lo } of part) { this.inst(pg, pm, list, I, false, 0, 'near'); this.inst(lo, pm, list, I, false, 0, 'far'); } };
    place([rocks[0][I.seed % rocks[0].length]], 12, h => h > -2 && h < 2.5, [1.5, 5], .15); place([rocks[0][(I.seed + 2) % rocks[0].length]], 12, h => h > -2.5 && h < 6, [1.2, 6], .15);
    place(rocks[1], 9, h => h > -2.2 && h < 1.6, [1.6, 6.5], .1);
    place(rocks[2], Math.round(I.peak / 9), (h, x, z) => h > 5 && h < I.peak * .5 && nrmY(x, z) < .72, [1.0, 2.6], .8);
    const fern = this.fern ||= this.parts(this.props.fern_02);
    const fl = []; guard = 0; while (fl.length < this.max.ferns && guard++ < 3000) { const a = R() * 6.283, r = Math.sqrt(R()) * I.R, x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r, h = islandH(I, x, z); if (h < 3 || h > 26 || nrmY(x, z) < .8 || nearFort(x, z)) continue; const s = 3.4 + R() * R() * 6; fl.push(M.compose(P.set(x, h - .1, z), Q.setFromEuler(E.set(0, R() * 6.28, 0)), S.set(s, s, s)).clone()); }
    for (const { g: pg, m: pm } of fern) this.inst(pg, this.wind(pm), fl, I, false, 420, 'ferns');
    if (I.dig !== undefined) {
      const s = this.shore(I, I.dig, 2.2), d = this.shore(I, I.dig, -9); I.spot = { x: s.x, z: s.z, y: islandH(I, s.x, s.z) }; I.anchor = { x: d.x + Math.cos(I.dig) * 14, z: d.z + Math.sin(I.dig) * 14 };
      const ch = this.props.treasure_chest.clone(); ch.scale.setScalar(4.2); ch.position.set(s.x, I.spot.y - 2.4, s.z); ch.rotation.y = -I.dig + Math.PI / 2; ch.visible = false; ch.traverse(o => { o.castShadow = o.receiveShadow = true; o.layers.enable(1); }); this.group.add(ch); I.chest = ch;
      this.rigChest(ch, I);
      const xm = new THREE.MeshStandardMaterial({ color: 0x5a0f0a, roughness: .9 }), X = new THREE.Group(); for (const r of [.78, -.78]) { const b = new THREE.Mesh(new THREE.BoxGeometry(11, .3, 1.6, 12, 1, 1), xm); b.rotation.y = r; X.add(b); }
      X.position.set(s.x, I.spot.y + .35, s.z); const e = 1.5, nx = (islandH(I, s.x + e, s.z) - islandH(I, s.x - e, s.z)) / (2 * e), nz = (islandH(I, s.x, s.z + e) - islandH(I, s.x, s.z - e)) / (2 * e); X.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-nx, 1, -nz).normalize()); this.group.add(X); I.xmark = X;
    }
  }

  // hinge the lid on its back edge (opposite the lock) and fill the chest with coins
  rigChest(ch, I) {
    const box = re => { let n; ch.traverse(o => { if (!n && re.test(o.name)) n = o; }); const keep = [ch.position.clone(), ch.quaternion.clone(), ch.scale.clone()]; ch.position.set(0, 0, 0); ch.quaternion.identity(); ch.scale.setScalar(1); ch.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(n); ch.position.copy(keep[0]); ch.quaternion.copy(keep[1]); ch.scale.copy(keep[2]); ch.updateMatrixWorld(true); return [n, b]; };
    const [lid, lb] = box(/chest_lid/), [, kb] = box(/chest_lock/), front = Math.sign(kb.max.z + kb.min.z) || 1, hinge = new THREE.Group(); hinge.position.set(0, lb.min.y, front > 0 ? lb.min.z : lb.max.z); ch.add(hinge); hinge.updateMatrixWorld(true); hinge.attach(lid); I.lid = hinge; I.lidDir = front;
    const n = 420, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(.027, .027, .006, 14), new THREE.MeshStandardMaterial({ color: 0xffc04a, metalness: 1, roughness: .28 }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), w = (lb.max.x - lb.min.x) * .4, d = (lb.max.z - lb.min.z) * .34; for (let i = 0; i < n; i++) { const x = (h2(i, 1, 7) - .5) * 2, z = (h2(i, 2, 7) - .5) * 2; Q.setFromEuler(new THREE.Euler((h2(i, 3, 7) - .5) * 1.3, h2(i, 4, 7) * 6, (h2(i, 5, 7) - .5) * 1.3)); M.compose(new THREE.Vector3(x * w, lb.min.y - .015 + (1 - x * x * .8) * (1 - z * z * .8) * .085 * Math.sqrt(h2(i, 6, 7)), z * d), Q, new THREE.Vector3(1, 1, 1)); coins.setMatrixAt(i, M); } coins.layers.enable(1); ch.add(coins);
  }

  inst(g, m, mats, I, thin = false, maxD = 0, key = thin ? 'palms' : '') { if (!mats.length) return; const im = new THREE.InstancedMesh(g, m, mats.length); mats.forEach((x, i) => im.setMatrixAt(i, x)); im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; im.layers.enable(1); this.group.add(im); I.inst.push({ im, n: mats.length, thin, maxD, key }); }

  wind(m) {
    if (m.userData.windy) return m.userData.windy; const c = m.clone(); m.userData.windy = c; c.side = THREE.DoubleSide; if (c.alphaMode !== 'OPAQUE' && (c.alphaTest > 0 || c.transparent)) { c.alphaTest = .4; c.transparent = false; }
    c.onBeforeCompile = s => { s.uniforms.uT = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17; float b=max(position.y,0.); b*=b*.0042; transformed.x+=(sin(uT*1.1+ph)*.6+.7+sin(uT*3.3+ph*2.+position.x)*.16)*b; transformed.z+=cos(uT*.9+ph)*.35*b;
      #endif`); };
    return c;
  }

  buildFort(I, tex, props) {
    const F = I.fort, g = new THREE.Group(); g.position.set(F.x, F.y, F.z); g.rotation.y = -I.ang + Math.PI / 2; // local +z faces the sea
    const stone = new THREE.MeshStandardMaterial({ map: tex.stone_d, normalMap: tex.stone_n, roughness: .93, color: 0xc9c6bd, normalScale: new THREE.Vector2(1.4, 1.4) });
    const wood = new THREE.MeshStandardMaterial({ map: tex.planks_d, normalMap: tex.planks_n, roughness: .85, color: 0xb79f86 });
    const uvw = (geo, k) => { const q = geo.index ? geo.toNonIndexed() : geo, p = q.attributes.position, n = q.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i); u[i * 2] = (ax > ay && ax > az ? z : x) * k; u[i * 2 + 1] = (ay > ax && ay > az ? z : y) * k; } q.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return q; };
    const st = [], wd = [], box = (l, w, h, d, x, y, z, ry = 0, k = .16) => { const b = new THREE.BoxGeometry(w, h, d); const c = uvw(b, k); c.rotateY(ry); c.translate(x, y, z); l.push(c); };
    const cyl = (r0, r1, h, x, y, z) => { const c = new THREE.CylinderGeometry(r0, r1, h, 40, 1).toNonIndexed(), u = c.attributes.uv, n = c.attributes.normal, p = c.attributes.position; for (let i = 0; i < u.count; i++) Math.abs(n.getY(i)) > .8 ? u.setXY(i, p.getX(i) * .16, p.getZ(i) * .16) : u.setXY(i, u.getX(i) * Math.round(r1 * 1.0), p.getY(i) * .16); c.translate(x, y, z); st.push(c); };
    const wall = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; box(st, L, 19, 4, mx, 2.5, mz, a); box(st, L, .8, 5.2, mx, 11.6, mz, a); const n = Math.floor(L / 3.4); for (let i = 0; i < n; i++) { const t = (i + .5) / n; box(st, 1.9, 1.7, 1.1, x0 + (x1 - x0) * t + Math.sin(a) * 2, 12.8, z0 + (z1 - z0) * t + Math.cos(a) * 2, a); } };
    const c = [[-32, 24], [32, 24], [26, -24], [-26, -24]]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; wall(...(i === 0 ? [...a, ...b] : [...a, ...b])); }
    for (const [x, z] of c) { cyl(7.2, 8.6, 26, x, 4, z); cyl(8.3, 7.4, 1.6, x, 17.6, z); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; box(st, 2.2, 2, 1.2, x + Math.cos(a) * 7.4, 19.4, z + Math.sin(a) * 7.4, -a + Math.PI / 2); } }
    box(st, 22, 24, 17, 0, 10, -8); box(st, 23.4, 1, 18.4, 0, 22.4, -8); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) box(st, 1.8, 1.8, 1, -10 + i * 3.35, 23.8, -8 + s * 8.6); cyl(4, 4.6, 17, 7, 27, -10); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; box(st, 1.6, 1.6, .9, 7 + Math.cos(a) * 3.6, 36.2, -10 + Math.sin(a) * 3.6, -a + Math.PI / 2); }
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0806, roughness: 1 }), lit = this.winMat = new THREE.MeshStandardMaterial({ color: 0x1a0f06, emissive: 0xff8a35, emissiveIntensity: .5 });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, .3), (i + j) % 2 ? lit : dark); w.position.set(-8 + i * 4, 9 + j * 6, .55); g.add(w); }
    const door = new THREE.Mesh(new THREE.BoxGeometry(6, 8, .6), wood); door.position.set(0, 0.5, 26.1); g.add(door);
    const add = (l, m) => { const x = new THREE.Mesh(mergeGeometries(l), m); x.castShadow = x.receiveShadow = true; g.add(x); }; add(st, stone);
    for (let i = 0; i < 6; i++) { const cn = props.cannon_01.clone(); cn.scale.setScalar(1.7); cn.position.set(-24 + i * 9.6, 12, 23.4); cn.rotation.y = this.cannonYaw || 0; g.add(cn); }
    I.flagPos = new THREE.Vector3(7, 48, -10); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.14, .2, 14, 8), wood); pole.position.set(7, 42, -10); g.add(pole);
    this.group.add(g); I.fortG = g;
    // pier, crates of barrels and warehouses along it
    const D = new THREE.Group(); D.position.set(I.pier.x, 0, I.pier.z); D.rotation.y = -I.pierA + Math.PI / 2; let R = 1; const rr = () => h2(R++, 5, 9);
    for (let i = 0; i < 74; i++) box(wd, 6.4 + rr() * .5, .22, .88, (rr() - .5) * .15, 2.75 + (rr() - .5) * .05, -14 + i * .96, 0, .3);
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const p = uvw(new THREE.CylinderGeometry(.26, .32, 15, 9), .3); p.translate(s * 3, -3.6 + rr() * .5, -10 + i * 5.6); wd.push(p); }
    for (let i = 0; i < 9; i++) box(wd, 7, .35, .35, 0, 2.45, -10 + i * 8, 0, .3);
    const pm = new THREE.Mesh(mergeGeometries(wd), wood); pm.castShadow = pm.receiveShadow = true; D.add(pm);
    for (let i = 0; i < 16; i++) { const b = props.wine_barrel_01.clone(); b.scale.setScalar(1.35); b.position.set((rr() > .5 ? 1 : -1) * (1.9 + rr() * .8), 2.87, -8 + rr() * 52); b.rotation.y = rr() * 6; D.add(b); }
    for (let i = 0; i < 3; i++) { const p = new THREE.Vector3((i % 2 ? 1 : -1) * 3, 5.6, 6 + i * 23), post = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, 3.4, 7), wood); post.position.set(p.x, 4.2, p.z); D.add(post); D.updateMatrixWorld(true); this.flames.push(D.localToWorld(p.clone())); }
    this.group.add(D); for (const o of [g, D]) o.traverse(x => { x.layers.enable(1); if (x.isMesh) x.castShadow = x.receiveShadow = true; });
    I.pierG = D;
  }

  update(dt, cam, night) {
    this.time.value += dt; if (this.winMat) this.winMat.emissiveIntensity = .3 + night * 4;
    for (const I of ISLANDS) { const d = Math.hypot(cam.position.x - I.x, cam.position.z - I.z) - I.R, near = d < (this.q.lowModels ? 25 : 170); for (const k of I.inst) { k.im.visible = k.key === 'near' ? near : k.key === 'far' ? !near : !k.maxD || d < k.maxD; if (this.max[k.key]) k.im.count = Math.ceil(k.n * Math.min(1, this.q[k.key] / this.max[k.key]) * (!k.thin ? 1 : d > 700 ? .4 : d > 350 ? .7 : 1)); k.im.castShadow = d < 120; k.thin && (d < 220 ? k.im.layers.enable(1) : k.im.layers.disable(1)); } }
  }
}
