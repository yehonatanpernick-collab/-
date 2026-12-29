/* 3D scene: terrain, vegetation, water, animals, sky. Uses three.js (global THREE), DATA, ENGINE. */
const SCENE = (() => {
'use strict';
const { T, clamp } = ENGINE, D = ENGINE.decode(DATA), H = D._H, NX = D.nx, NY = D.ny, C = D.cell, G = D.gx, GY = D.gy;
const VX = 1.35;                         // vertical exaggeration
const LX = NX * C / 2, LZ = NY * C / 2, mobile = Math.min(innerWidth, innerHeight) < 560 || navigator.maxTouchPoints > 1;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hash = (x, y, s = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1); return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b; };
const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
const at = (i, j) => H[clamp(j, 0, NY - 1) * NX + clamp(i, 0, NX - 1)];
function base(x, z) { // smooth metres above sea level
  const u = (x + LX) / C, v = (z + LZ) / C, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, r = [];
  for (let k = -1; k < 3; k++) r.push(cr(at(i - 1, j + k), at(i, j + k), at(i + 1, j + k), at(i + 2, j + k), a)); return cr(r[0], r[1], r[2], r[3], b);
}
function height(x, z) { // with natural rock steps along the bedding and small relief
  const h = base(x, z), sx = base(x + 12, z) - h, sz = base(x, z + 12) - h, s = clamp(Math.hypot(sx, sz) / 12 * 1.6);
  const p = 6.5, f = ((h + vnoise(x / 60, z / 60) * 5) / p) % 1, st = clamp((f - .3) / .22), step = (st * st * (3 - 2 * st) - f) * p * .5;
  return (h + s * step + (vnoise(x / 9, z / 9) - .5) * (.5 + 1.2 * s)) * VX;
}
const cellOf = (x, z) => clamp((z + LZ) / (4 * C) | 0, 0, GY - 1) * G + clamp((x + LX) / (4 * C) | 0, 0, G - 1);

let R, scene, cam, sun, hemi, sky, W = null, cover = null, year = 0, N = null, human = false;
const st = { month: 2, hour: 9, snow: 0, rain: false, labels: true, km: 8, flow: 1, burn: null };
const U = { uSnow: { value: 0 }, uPatch: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime: { value: 0 } };

/* ---- terrain ---- */
const NOISE = `float h21(vec2 p){p=mod(p,289.);p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
function groundMat(map, patch) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNw; uniform float uSnow; uniform vec4 uPatch;\n' + NOISE)
      .replace('#include <map_fragment>', `${patch ? '' : 'if(uPatch.w>0.&&max(abs(vW.x-uPatch.x),abs(vW.z-uPatch.y))<uPatch.z)discard;'}
        #include <map_fragment>
        float dc=length(vW-cameraPosition); float n1=vn(vW.xz/38.),n2=vn(vW.xz/7.),n3=vn(vW.xz/1.1);
        float near=1.-smoothstep(150.,1500.,dc);
        float mid=smoothstep(200.,900.,dc)*(1.-smoothstep(5000.,11000.,dc)); diffuseColor.rgb*=1.-mid*.42*smoothstep(.35,.7,vn(vW.xz/13.))-mid*.1; diffuseColor.rgb*=.86+.2*n1+.1*near*(n2-.5)+.22*(1.-smoothstep(20.,160.,dc))*(n3-.5);
        float steep=1.-normalize(vNw).y; float rk=smoothstep(.1,.3,steep+.12*(n2-.5))*near;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.565,.47)*(.75+.45*n3),rk*.75);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.17,.09),near*.28*smoothstep(.55,.8,vn(vW.xz/19.+7.))*(1.-rk));
        float sn=uSnow*smoothstep(${(480 * VX).toFixed(1)},${(760 * VX).toFixed(1)},vW.y+60.*(n1-.5))*smoothstep(.55,.2,steep-.1*n2);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.93,.98),clamp(sn,0.,.96));`);
  };
  m.customProgramCacheKey = () => 'ground' + patch; return m;
}
let tex, texData, patch, PN = mobile ? 160 : 230, PS = 1500;
function buildTerrain() {
  texData = new Uint8Array(NX * NY * 4); tex = new THREE.DataTexture(texData, NX, NY); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8;
  const q = 2, w = NX / q, h = NY / q, pos = new Float32Array((w + 1) * (h + 1) * 3), uv = new Float32Array((w + 1) * (h + 1) * 2), idx = [];
  for (let j = 0, k = 0; j <= h; j++) for (let i = 0; i <= w; i++, k++) { const x = Math.min(i * q, NX - 1) * C - LX, z = Math.min(j * q, NY - 1) * C - LZ; pos.set([x, at(i * q, j * q) * VX, z], k * 3); uv.set([(x + LX) / (2 * LX), (z + LZ) / (2 * LZ)], k * 2); if (i < w && j < h) idx.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, groundMat(tex, false)));
  // cut edge of the block, painted as rock layers
  const ep = [], ec = [], ei = [], cols = GEO.map(l => new THREE.Color(l[2])), edge = (x, z, x2, z2, n) => { for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, P = [[x + (x2 - x) * a, z + (z2 - z) * a], [x + (x2 - x) * b, z + (z2 - z) * b]], t = P.map(p => base(...p) * VX), B = -900;
    const L = 9; for (let l = 0; l < L; l++) { const c = cols[l % cols.length], k = ep.length / 3; for (const e of [0, 1]) for (const f of [l / L, (l + 1) / L]) { ep.push(P[e][0], t[e] + (B - t[e]) * f, P[e][1]); ec.push(c.r, c.g, c.b); } ei.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } };
  const e = LX - C, f = LZ - C; edge(-LX, f, e, f, 160); edge(e, f, e, -LZ, 110); edge(e, -LZ, -LX, -LZ, 160); edge(-LX, -LZ, -LX, f, 110);
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3)); eg.setIndex(ei);
  scene.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  // detail patch that follows the camera
  const pg = new THREE.BufferGeometry(), n = PN + 1, pi = []; pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3)); pg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * n * 2), 2));
  for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++) { const k = j * n + i; pi.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } pg.setIndex(pi);
  patch = new THREE.Mesh(pg, groundMat(tex, true)); patch.frustumCulled = false; patch.receiveShadow = true; patch.visible = false; scene.add(patch);
}
function movePatch(cx, cz) {
  const n = PN + 1, p = patch.geometry.attributes.position, uv = patch.geometry.attributes.uv, d = PS / PN;
  cx = clamp(cx, -LX + PS / 2 + C, LX - PS / 2 - 2 * C); cz = clamp(cz, -LZ + PS / 2 + C, LZ - PS / 2 - 2 * C); cx = Math.round(cx / d) * d; cz = Math.round(cz / d) * d;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const x = cx + (i - PN / 2) * d, z = cz + (j - PN / 2) * d, e = clamp(Math.min(i, j, PN - i, PN - j) / 10);
    const y = e < 1 ? (base(x, z) * VX - (e === 0 ? 14 : 0)) * (1 - e) + height(x, z) * e : height(x, z);
    p.setXYZ(k, x, y, z); uv.setXY(k, (x + LX) / (2 * LX), (z + LZ) / (2 * LZ));
  }
  p.needsUpdate = uv.needsUpdate = true; patch.geometry.computeVertexNormals(); patch.cx = cx; patch.cz = cz; U.uPatch.value.set(cx, cz, PS / 2 - 3 * d, 1);
}
const hex = h => [h >> 16, h >> 8 & 255, h & 255], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const green = m => [.95, 1, 1, .8, .35, .08, 0, 0, 0, .05, .3, .7][m];             // annuals: green in winter, straw in summer
const leaf = m => [.05, .1, .6, 1, 1, .95, .9, .85, .75, .55, .4, .15][m];        // deciduous leaf area
const palette = m => { const g = green(m), a = [];
  a[T.OAK] = hex(0x41592b); a[T.DEC] = m > 8 && m < 11 ? hex(0xa06a2c) : mix(hex(0x7d7055), hex(0x5f8636), leaf(m)); a[T.PINE] = hex(0x3f6a4a); a[T.CAROB] = hex(0x4b6b32); a[T.RIP] = mix(hex(0x7f8a55), hex(0x67983c), leaf(m));
  a[T.SHRUB] = mix(hex(0x7c7a4c), hex(0x71853f), g); a[T.BATHA] = mix(hex(0xa28c60), hex(0x86904e), g); a[T.HERB] = mix(hex(0xd1b878), hex(0x84ac42), g); a[T.ROCK] = hex(0xcdc1a6); a[T.BUILT] = hex(0xc3b8a6); a[T.ORCH] = hex(0x8e9560); a[T.EXOT] = hex(0x6c8263); return a; };
function pick(k, r) { let s = 0; for (let t = 0; t < 12; t++) { s += cover[t][k]; if (r < s) return t; } return T.ROCK; }
function paint() {
  if (!cover) return; const pal = palette(st.month);
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
    // jitter the lookup so that model cells do not show as squares
    const gi = clamp((i + (hash(i, j, 1) - .5) * 5) / 4 | 0, 0, G - 1), gj = clamp((j + (hash(i, j, 2) - .5) * 5) / 4 | 0, 0, GY - 1), c = gj * G + gi;
    const a = pal[pick(c, hash(i, j, 3))], b = pal[pick(c, hash(i, j, 4))], o = pal[pick(c, hash(i, j, 5))], v = st.burn ? st.burn[c] : 255, dk = v < 4 ? .35 + .16 * v : 1;
    for (let q = 0; q < 3; q++) texData[k * 4 + q] = (a[q] * .44 + b[q] * .3 + o[q] * .26) * dk; texData[k * 4 + 3] = 255;
  } tex.needsUpdate = true;
}

/* ---- geometry kit ---- */
function kit() { const p = [], n = [], c = [], t = [], o = { // merged geometry with vertex colours
  add(g, col, m) { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(m); g.computeVertexNormals(); const a = g.attributes.position, nn = g.attributes.normal, k = new THREE.Color(col); for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i), a.getZ(i)); n.push(nn.getX(i), nn.getY(i), nn.getZ(i)); c.push(k.r, k.g, k.b); t.push(.03, .97); } return o; },
  // leaf clusters on an ellipsoid: a dark core and outward cards with rounded shading
  crown(x, y, z, r, ry, cards, size, sd, tone = 1) { o.add(new THREE.IcosahedronGeometry(1, 1), new THREE.Color(.3 * tone, .33 * tone, .27 * tone), o.at(x, y, z, r * .72, ry * .7, r * .72));
    for (let i = 0; i < cards; i++) { const v = 1 - 2 * (i + .5) / cards * .93, a = i * 2.39996 + sd, h = Math.sqrt(1 - v * v), q = .74 + .34 * hash(i, sd, 1), D = new THREE.Vector3(Math.cos(a) * h, v, Math.sin(a) * h), P = new THREE.Vector3(x + D.x * r * q, y + D.y * ry * q, z + D.z * r * q);
      const F = D.clone().add(new THREE.Vector3(hash(i, sd, 2) - .5, hash(i, sd, 3) - .1, hash(i, sd, 4) - .5).multiplyScalar(1.5)).normalize(), A = new THREE.Vector3(hash(i, sd, 5) - .5, hash(i, sd, 6) - .5, hash(i, sd, 7) - .5).cross(F).normalize(), B = F.clone().cross(A), w = size * (.7 + .6 * hash(i, sd, 8)), l = (.62 + .42 * (v * .5 + .5) + .16 * (hash(i, sd, 9) - .5)) * tone * (.55 + .5 * q);
      for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(P.x + (A.x * e + B.x * f) * w, P.y + (A.y * e + B.y * f) * w, P.z + (A.z * e + B.z * f) * w); n.push(D.x * .85, D.y * .85 + .3, D.z * .85); c.push(l, l, l * .95); t.push(e * .5 + .5, (f * .5 + .5) * .9); } } return o; },
  at: (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)),
  blob(x, y, z, r, ry, col, d = 1, s = 1) { const g = new THREE.IcosahedronGeometry(1, d), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const X = a.getX(i), Y = a.getY(i), Z = a.getZ(i), q = .8 + .2 * vnoise(X * 1.7 + s * 9, Z * 1.7 + Y * 2.3) + .26 * vnoise(X * 4.1 + Y * 3 + s * 5, Z * 4.1 - Y * 2); a.setXYZ(i, X * q, Y * q, Z * q); } 
    const k = p.length; o.add(g, col, o.at(x, y, z, r, ry, r)); for (let i = k; i < p.length; i += 3) { const l = clamp((p[i + 1] - (y - ry)) / (2 * ry)), v = [p[i] - x, (p[i + 1] - y) * 1.2 + .3 * ry, p[i + 2] - z], L = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) { n[i + q] = n[i + q] * .45 + v[q] / L * .55; c[i + q] *= .5 + .62 * l; } } return o; },
  cyl(x, y, z, r, r2, h, col, rx = 0, rz = 0, seg = 5) { return o.add(new THREE.CylinderGeometry(r2, r, h, seg), col, o.at(x, y, z, 1, 1, 1, rx, 0, rz)); },
  box(x, y, z, a, b, d, col, rx = 0, rz = 0) { return o.add(new THREE.BoxGeometry(a, b, d), col, o.at(x, y, z, 1, 1, 1, rx, 0, rz)); },
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; } }; return o; }
const wood = 0xffdcc0;
const CD = mobile ? 26 : 62;
const treeGeo = {
  [T.OAK]: () => kit().cyl(-.5, 1.1, 0, .2, .13, 2.6, wood, 0, .25, 7).cyl(.45, 1.1, .2, .18, .1, 2.5, wood, .1, -.25, 7).cyl(0, 1, -.3, .14, .09, 2.2, wood, -.2, 0, 6).crown(-1, 2.9, .2, 2, 1.5, CD, .62, 1).crown(1.2, 3.1, -.4, 1.9, 1.6, CD, .62, 2, .95).crown(0, 4.1, .5, 1.8, 1.3, CD, .6, 3, 1.06).done(),
  [T.DEC]: () => kit().cyl(0, 1.7, 0, .3, .17, 3.8, 0xf0e0d0, 0, 0, 7).cyl(.6, 3.4, .3, .12, .06, 2, 0xf0e0d0, .2, -.7).cyl(-.6, 3.4, -.3, .12, .06, 2, 0xf0e0d0, -.2, .7).crown(0, 5.2, 0, 2.4, 2, CD * 1.3 | 0, .68, 4).crown(1.5, 4.2, .8, 1.7, 1.3, CD * .8 | 0, .6, 5, .95).crown(-1.5, 4.3, -.7, 1.7, 1.3, CD * .8 | 0, .6, 6).done(),
  [T.PINE]: () => kit().cyl(0, 3.6, 0, .25, .1, 7.6, 0xffc8a0, 0, .05, 7).cyl(.6, 5.3, -.3, .07, .04, 1.8, 0xffc8a0, .2, -1).cyl(-.6, 5.9, .3, .07, .04, 1.8, 0xffc8a0, -.2, 1).crown(.1, 8.2, 0, 1.7, 1.2, CD, .55, 7, 1.05).crown(-1.2, 6.8, .6, 1.4, .7, CD * .7 | 0, .5, 8).crown(1.3, 6.2, -.6, 1.4, .6, CD * .7 | 0, .5, 9).done(),
  [T.CAROB]: () => kit().cyl(0, .9, 0, .42, .28, 2, 0xf5dcc4, 0, 0, 7).crown(0, 2.9, 0, 2.7, 1.7, CD * 1.5 | 0, .68, 10).crown(1.7, 2.3, 1, 1.7, 1.2, CD * .8 | 0, .6, 11, .95).done(),
  [T.RIP]: () => kit().cyl(0, 1.6, 0, .22, .12, 3.4, 0xf0e6cc, 0, 0, 7).crown(0, 4.6, 0, 1.6, 2.2, CD * 1.2 | 0, .52, 12).crown(1, 3.4, .5, 1.2, 1.4, CD * .7 | 0, .48, 13).crown(-.9, 3.2, -.5, 1.2, 1.3, CD * .7 | 0, .48, 14).done()
};
function leafTex() { const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'); g.clearRect(0, 0, N, N); for (let i = 0; i < 120; i++) { const a = hash(i, 1, 40) * 6.283, d = Math.sqrt(hash(i, 2, 40)) * 52, x = 64 + Math.cos(a) * d, y = 70 + Math.sin(a) * d * .92, l = 150 + 105 * hash(i, 3, 40) | 0; g.save(); g.translate(x, y); g.rotate(a + (hash(i, 4, 40) - .5) * 1.6); g.fillStyle = `rgb(${l},${l},${l * .92 | 0})`; g.beginPath(); g.ellipse(0, 0, 8, 3.7, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,60,50,.35)'; g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.stroke(); g.restore(); } g.fillStyle = '#fff'; g.fillRect(0, 0, 9, 9); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const TT = [T.OAK, T.DEC, T.PINE, T.CAROB, T.RIP]; // orchard -> carob form, exotics -> riparian form
const near = {}, far = {}, under = {}; let builds, gravel;
const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), SV = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), CO = new THREE.Color();
// far crowns: clumpy light and dark from 3D noise
const LEAF = `{vec3 q=vL/2.2,i=floor(q),f=fract(q);f=f*f*(3.-2.*f);vec2 o=vec2(37.,17.);float a=mix(vn(q.xy+i.z*o),vn(q.xy+(i.z+1.)*o),f.z); diffuseColor.rgb*=.55+.85*a;}
`;
let LT = null;
const snowMat = (leafy = 0) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: leafy === 2 ? THREE.DoubleSide : THREE.FrontSide }); if (leafy === 2) { m.map = LT || (LT = leafTex()); m.alphaTest = .42; } m.customProgramCacheKey = () => 'inst' + leafy; m.onBeforeCompile = s => { s.uniforms.uSnow = U.uSnow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vS; varying vec3 vL; varying vec3 vWn; varying float vCr; uniform float uSnow;').replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  float ey=instanceMatrix[3].y; vS=uSnow*smoothstep(${(480 * VX).toFixed(1)},${(760 * VX).toFixed(1)},ey)*smoothstep(.25,.75,normal.y);
  vL=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vWn=normalize((instanceMatrix*vec4(normal,0.)).xyz); vCr=step(color.r*.92,color.g)*step(color.r*.8,color.b);
  #else
  vS=0.;vL=position;vWn=normal;vCr=0.;
  #endif`); if (leafy === 2) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif(color.r>color.g*1.1) vColor=color*vec3(.3,.27,.25);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS; varying vec3 vL; varying vec3 vWn; varying float vCr;\n' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + (leafy === 1 ? LEAF : '') + 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.95,1.),vS*.9);').replace('#include <normal_fragment_begin>', leafy === 2 ? '#include <normal_fragment_begin>\nnormal=normalize(vNormal);' : '#include <normal_fragment_begin>'); }; return m; };
function inst(g, n, shadow, leafy) { const m = new THREE.InstancedMesh(g, snowMat(leafy), n); m.frustumCulled = false; m.count = 0; m.castShadow = !!shadow; m.setColorAt(0, CO.set(0xffffff)); scene.add(m); return m; }
function put(m, x, y, z, s, sy, r, col) { if (m.count >= m.instanceMatrix.count) return; Q.setFromAxisAngle(UPV, r); M4.compose(V.set(x, y, z), Q, SV.set(s, sy, s)); m.setMatrixAt(m.count, M4); m.setColorAt(m.count, col); m.count++; }
const flush = o => { for (const k in o) { const m = o[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
const FLOW = [ // name, months, colour, height, count of heads, spread
  ['רקפת', [11, 0, 1, 2], 0xe58fc0, .2], ['כלנית', [0, 1, 2], 0x8f5bd0, .22], ['נרקיס', [10, 11, 0], 0xfff6cf, .34], ['צבעוני', [2], 0xd6281e, .28], ['תורמוס', [1, 2], 0x3d55c9, .45], ['עירית', [1, 2, 3], 0xf6eee6, .95],
  ['חצב', [7, 8, 9], 0xfffaf0, 1.1], ['סתוונית', [9, 10], 0xe7b9dd, .1], ['כרכום', [10, 11, 0], 0xfdfdfd, .08], ['לוטם', [2, 3, 4], 0xf0a8c4, .5], ['חוטמית', [4, 5], 0xe487b4, 1]];
function buildPlants() {
  const nn = mobile ? 1500 : 4500, nf = mobile ? 11000 : 34000;
  for (const t of TT) { near[t] = inst(treeGeo[t](), nn, !mobile, 2); far[t] = inst((t === T.PINE ? kit().blob(0, 6.8, 0, 1.9, 2.3, 0xffffff, 1, 5) : kit().blob(0, 3.2, 0, 2.7, 2.5, 0xffffff, 1, 6)).done(), nf, false, 1); }
  under.shrub = inst(kit().crown(0, .42, 0, .62, .5, 26, .26, 21).crown(.5, .32, .3, .42, .38, 16, .22, 22, .94).done(), 5000, !mobile, 2);
  under.batha = inst(kit().crown(0, .15, 0, .36, .2, 16, .13, 23).done(), 5000, false, 2);
  const gr = kit(); for (let i = 0; i < 13; i++) gr.add(new THREE.ConeGeometry(.016, .5, 3), 0xffffff, gr.at((hash(i, 1) - .5) * .9, .2, (hash(i, 2) - .5) * .9, 1, .7 + hash(i, 3), 1, (hash(i, 4) - .5) * .7, 0, (hash(i, 5) - .5) * .7)); under.grass = inst(gr.done(), 9000);
  under.rock = inst(kit().blob(0, .1, 0, .9, .55, 0xcfc5b0, 1, 8).done(), 3000, !mobile);
  const fl = kit(); for (let i = 0; i < 6; i++) { const x = (hash(i, 6) - .5) * .7, z = (hash(i, 7) - .5) * .7, y = .65 + .35 * hash(i, 8); fl.cyl(x, y / 2, z, .012, .01, y, 0x9fb27a, 0, 0, 3).add(new THREE.IcosahedronGeometry(.055, 0), 0xffffff, fl.at(x, y, z, 1, 1, 1)); } under.flower = inst(fl.done(), 2600);
  const b = kit().box(0, .5, 0, 1, 1, 1, 0xe3d8c2).box(0, 1.01, 0, 1.06, .04, 1.06, 0xb9aa92).box(.2, 1.1, .1, .3, .16, .3, 0xd0c4ac); builds = inst(b.done(), 26000, false);
}
let veg = { x: 1e9, z: 0, s: 0 }, und = { x: 1e9, z: 0 };
const treeTint = (t, r) => { const p = palette(st.month), c = p[t]; return CO.setRGB(c[0] / 255 * (.8 + .42 * r), c[1] / 255 * (.8 + .42 * r), c[2] / 255 * (.8 + .42 * r), THREE.SRGBColorSpace); };
function plantTrees(cx, cz, S) {
  for (const t of TT) near[t].count = far[t].count = 0; veg = { x: cx, z: cz, s: S };
  const RN = Math.round((mobile ? 66 : 100) * qual), i0 = Math.round(cx / S), j0 = Math.round(cz / S), k = Math.pow(S / 8, .95), nr = (mobile ? 130 : 230) * qual;
  for (let j = j0 - RN; j <= j0 + RN; j++) for (let i = i0 - RN; i <= i0 + RN; i++) {
    const d2 = (i - i0) ** 2 + (j - j0) ** 2; if (d2 > RN * RN) continue;
    const x = (i + .9 * (hash(i, j, 11) - .5)) * S, z = (j + .9 * (hash(i, j, 12) - .5)) * S; if (Math.abs(x) > LX - 60 || Math.abs(z) > LZ - 60) continue;
    let t = pick(cellOf(x + (hash(i, j, 14) - .5) * 90, z + (hash(i, j, 15) - .5) * 90), hash(i, j, 13)); if (t > 4 && t < T.ORCH) continue; if (t === T.ORCH && hash(i, j, 9) > .45) continue;
    const y = S <= 8 ? height(x, z) : base(x, z) * VX, r = hash(i, j, 16), col = treeTint(t, r), g = t === T.ORCH ? T.CAROB : t === T.EXOT ? T.RIP : t, s = (.8 + .62 * r) * k * (t === T.ORCH ? .6 : 1) * (S > 8 ? 1.3 : 1); if (st.clear && Math.hypot(x - st.clear[0], z - st.clear[1]) < 30) continue;
    put(S === 8 && Math.sqrt(d2) * S < nr ? near[g] : far[g], x, y - .15 * k, z, s, s * (.85 + .35 * hash(i, j, 17)), r * 6.28, col);
  }
  flush(near); flush(far);
}
function plantUnder(cx, cz) {
  for (const k in under) under[k].count = 0; und = { x: cx, z: cz }; const S = 1.35, RN = mobile ? 38 : 56, i0 = Math.round(cx / S), j0 = Math.round(cz / S), g = green(st.month), fl = FLOW.filter(f => f[1].includes(st.month)), pal = palette(st.month);
  const col = (t, r) => { const c = pal[t]; return CO.setRGB(c[0] / 255 * (.8 + .5 * r), c[1] / 255 * (.8 + .5 * r), c[2] / 255 * (.8 + .5 * r), THREE.SRGBColorSpace); };
  for (let j = j0 - RN; j <= j0 + RN; j++) for (let i = i0 - RN; i <= i0 + RN; i++) {
    if ((i - i0) ** 2 + (j - j0) ** 2 > RN * RN) continue; const x = (i + hash(i, j, 21) - .5) * S, z = (j + hash(i, j, 22) - .5) * S; if (Math.abs(x) > LX - 60 || Math.abs(z) > LZ - 60) continue;
    if (st.clear && Math.hypot(x - st.clear[0], z - st.clear[1]) < 16 && hash(i, j, 30) < .75) continue; const c = cellOf(x, z), a = cover[T.SHRUB][c], b = cover[T.BATHA][c], h = cover[T.HERB][c], ro = cover[T.ROCK][c], tr = 1 - a - b - h - ro - cover[T.BUILT][c], q = hash(i, j, 23), r = hash(i, j, 24), y = height(x, z), patchy = vnoise(x / 7, z / 7);
    if (q < a * .42) put(under.shrub, x, y, z, .7 + r * 1.1, .7 + r, r * 6, col(T.SHRUB, r)); else if (q < a * .42 + b * .8) put(under.batha, x, y, z, .7 + r * .9, .7 + r, r * 6, col(T.BATHA, r));
    else if (q > 1 - ro * .55) put(under.rock, x, y, z, .3 + r * 1.1, .3 + r * .8, r * 6, CO.setHSL(.1, .16, .62 + .2 * r));
    else if (fl.length && patchy > .5 && hash(i, j, 25) < .42) { const f = fl[Math.floor(vnoise(x / 14 + 50, z / 14) * fl.length * 1.3) % fl.length]; let cc = f[2]; if (f[0] === 'כלנית') cc = [0x8f5bd0, 0xf6f0fa, 0xe59ac8, 0xd32b2b][Math.floor(r * 3.3)]; put(under.flower, x, y, z, 1, f[3] * (.8 + .5 * r), r * 6, CO.set(cc)); }
    else if (q < .5 + h * .5 + tr * .1) put(under.grass, x, y, z, .8 + r * .8, (.4 + r * .7) * (.55 + .6 * Math.max(g, .45)), r * 6, col(T.HERB, r));
  } flush(under);
}
function plantBuildings() {
  builds.count = 0; if (human && cover) { const L = D._lc, n = G * GY; for (let k = 0; k < n; k++) { const b0 = L[4 * n + k] / 255, b = cover[T.BUILT][k]; if (b < .04) continue; const m = Math.round(b0 * 5), keep = b / b0;
    for (let q = 0; q < m; q++) { if (hash(k, q, 5) > keep * 1.15) continue; const x = ((k % G) + .1 + .8 * hash(k, q, 1)) * 4 * C - LX, z = ((k / G | 0) + .1 + .8 * hash(k, q, 2)) * 4 * C - LZ, r = hash(k, q, 3); put(builds, x, base(x, z) * VX - 3, z, 11 + 15 * r, (9 + 26 * hash(k, q, 4) ** 3 * (b0 > .6 ? 1.5 : .6)) * (.35 + .65 * keep) + 3, Math.floor(r * 4) * .4, CO.setHSL(.1 - .02 * (1 - keep), .2, .62 + .2 * r - .2 * (1 - keep))); } } }
  flush({ builds });
}

/* ---- water ---- */
let stream, streamA, streamInfo = [], pools = [];
function buildWater() {
  const p = [], s = [], a = [], ix = [];
  D.streams.forEach((l, li) => { let km = 0; const n = l.p.length / 2, pt = []; for (let i = 0; i < n; i++) { pt.push([l.p[2 * i] * C - LX, l.p[2 * i + 1] * C - LZ]); if (i) km += Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1]) / 1000; }
    const start = p.length / 3, wd = 1 + 2.2 * Math.log10(l.a + 1), fine = []; for (let i = 0; i < n - 1; i++) for (let q = 0; q < 3; q++) { const t = q / 3, g = k => pt[clamp(k, 0, n - 1)]; fine.push([0, 1].map(e => cr(g(i - 1)[e], g(i)[e], g(i + 1)[e], g(i + 2)[e], t))); } fine.push(pt[n - 1]);
    fine.forEach((v, i) => { const u = fine[Math.max(0, i - 1)], w = fine[Math.min(fine.length - 1, i + 1)], L = Math.hypot(w[0] - u[0], w[1] - u[1]) || 1, nx = -(w[1] - u[1]) / L, nz = (w[0] - u[0]) / L, y = Math.max(height(v[0], v[1]), base(v[0], v[1]) * VX); for (const e of [-1, 1]) { p.push(v[0], y + .5, v[1]); s.push(nx * e * wd, nz * e * wd); a.push(0); } if (i) { const k = start + i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
    streamInfo.push({ a: l.a, km, s: start, e: p.length / 3, el: base(...pt[n >> 1]), r: hash(li, 7) }); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(s, 2)); streamA = new THREE.Float32BufferAttribute(a, 1); g.setAttribute('wet', streamA); g.setIndex(ix);
  stream = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uW: { value: 1 }, uLift: { value: 0 }, uTime: U.uTime, uSun: { value: 1 }, uNear: { value: 1 } },
    vertexShader: 'attribute vec2 side; attribute float wet; uniform float uW,uLift; varying float vWet; varying vec2 vP; void main(){vWet=wet; vec3 q=position+vec3(side.x,0.,side.y)*uW*(.35+.65*wet); q.y+=uLift; vP=q.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}',
    fragmentShader: NOISE + 'uniform float uTime,uSun,uNear; varying float vWet; varying vec2 vP; void main(){float n=(vn(vP/3.+uTime*.6)*.5+vn(vP/9.-uTime*.3)*.5)*uNear+(1.-uNear)*.45; vec3 w=mix(vec3(.10,.36,.47),vec3(.62,.82,.88),smoothstep(.55,.85,n)); vec3 d=vec3(.78,.72,.6); gl_FragColor=vec4(mix(d,w,smoothstep(.1,.4,vWet))*uSun,mix(.28,.92,vWet)); #include <colorspace_fragment>\n}'.replace(' #include', '\n#include') })); stream.frustumCulled = false; scene.add(stream);
  const pm = new THREE.MeshPhongMaterial({ color: 0x2f7f8c, shininess: 120, transparent: true, opacity: .9 }); for (const s of SPRINGS) { const [x, z] = xz(s[0], s[1]), m = new THREE.Mesh(new THREE.CircleGeometry(3.5, 14), pm); m.rotation.x = -Math.PI / 2; let y = -1e9; for (let a = 0; a < 6; a++) y = Math.max(y, height(x + 3 * Math.cos(a), z + 3 * Math.sin(a))); m.position.set(x, y + .15, z); scene.add(m); pools.push(m); }
}
function setWater() {
  const winter = [1, 1, .75, .35, .05, 0, 0, 0, 0, .05, .25, .7][st.month]; let left = st.km; const order = streamInfo.map((v, i) => i).sort((a, b) => streamInfo[b].r - streamInfo[a].r), perm = new Set();
  for (const i of order) { const v = streamInfo[i]; if (v.a > 4 && v.el > 330 && v.km < left) { perm.add(i); left -= v.km; } }
  streamInfo.forEach((v, i) => { const w = Math.max(perm.has(i) ? .85 : 0, winter * clamp((Math.log10(v.a) + .55) / 1.5) * clamp(st.flow, .3, 1.3)); for (let k = v.s; k < v.e; k++) streamA.array[k] = clamp(w); }); streamA.needsUpdate = true;
}
const xz = (lon, lat) => { const [w, s, e, n] = D.bbox, m = a => Math.asinh(Math.tan(a * Math.PI / 180)); return [(lon - w) / (e - w) * 2 * LX - LX, (m(n) - m(lat)) / (m(n) - m(s)) * 2 * LZ - LZ]; };

/* ---- animals: simplified bodies in true size ---- */
const quad = (L, Hh, col, o = {}) => { const k = kit(), b = o.b || .3, leg = Hh * (o.leg || .5), y = leg + (Hh - leg) / 2, th = (Hh - leg); // L body length, Hh shoulder height
  const K = k; K.add(new THREE.IcosahedronGeometry(1, 1), col, K.at(0, y, 0, th * b * 1.5, th * .55, L * .5)); if (o.belly) K.add(new THREE.IcosahedronGeometry(1, 1), o.belly, K.at(0, y - th * .16, 0, th * b * 1.35, th * .45, L * .42));
  for (const x of [-1, 1]) for (const z of [-1, 1]) K.cyl(x * th * b * .8, leg / 2 + .02, z * L * .34, Hh * .035 + .01, Hh * .055 + .01, leg * 1.15, o.legc || col);
  const nk = o.neck == null ? .35 : o.neck, hy = Hh + Hh * nk * .75, hz = L * .5 + Hh * (.12 + .1 * nk); K.cyl(0, (y + hy) / 2 + .02, L * .42 + Hh * .06, th * .28, th * .17, Hh * (.35 + nk * .7), col, .45); const hs = o.head || Hh * .15;
  K.add(new THREE.IcosahedronGeometry(1, 1), o.hc || col, K.at(0, hy, hz, hs * .75, hs * .8, hs * (o.snout || 1.35))); for (const x of [-1, 1]) K.add(new THREE.ConeGeometry(hs * .28, hs * (o.ear || .9), 3), col, K.at(x * hs * .55, hy + hs * .85, hz - hs * .3, 1, 1, 1, 0, 0, -x * .35));
  if (o.mane) K.add(new THREE.IcosahedronGeometry(1, 1), o.mane, K.at(0, hy - hs * .3, hz - hs * .9, hs * 1.6, hs * 1.8, hs * 1.1)); if (o.tail) K.cyl(0, y + th * .1, -L * .5 - o.tail * .35, .02 + Hh * .025, .02 + Hh * (o.bush || .03), o.tail, o.tc || col, -1.05 - (o.tu || 0));
  if (o.horn) for (const x of [-1, 1]) { K.cyl(x * hs * .6, hy + hs * .8 + o.horn / 2, hz - hs * .35, .018 + Hh * .012, .008, o.horn, o.hcol || 0x4a3f33, -.25, -x * (o.spread || .2)); if (o.tine) for (const q of [.45, .8]) K.cyl(x * (hs * .6 + o.horn * q * (o.spread || .2) + .07), hy + hs * .8 + o.horn * q, hz - hs * .2, .016, .008, o.horn * .4, o.hcol || 0x8a7358, .7, -x * .5); }
  if (o.stripe) for (let i = -2; i < 3; i++) K.box(0, y + th * .12, i * L * .16, th * b * 3.1, th * .7, L * .035, o.stripe); if (o.spots) for (let i = 0; i < 26; i++) { const a = hash(i, 1) * 2.4 - 1.2, z = (hash(i, 2) - .5) * .8, r = Math.sqrt(1 - z * z * 1.1); K.add(new THREE.OctahedronGeometry(Hh * .028), o.spots, K.at(Math.sin(a) * th * b * 1.5 * r, y + Math.cos(a) * th * .55 * r, z * L * .98, 1.2, .5, 1.2)); } if (o.quill) for (let i = 0; i < 40; i++) K.add(new THREE.ConeGeometry(.012, .34, 3), i % 2 ? 0xf0e8da : 0x2e2620, K.at((hash(i, 1) - .5) * .3, y + .12, -L * (hash(i, 2) * .5), 1, 1, 1, -.9 - hash(i, 3) * .4, 0, (hash(i, 4) - .5) * 1.4)); return K.done(); };
const BODY = {
  gazelle: [() => quad(.95, .62, 0xb98452, { belly: 0xf3ead9, horn: .26, neck: .6, tail: .1 }), 5], fallow: [() => quad(1.45, .95, 0xb06f3b, { spots: 0xf7ead0, belly: 0xe9d7ba, horn: .6, tine: 1, spread: .5, neck: .55, tail: .16 }), 5], roe: [() => quad(1.05, .7, 0x9a6238, { horn: .18, tine: 1, neck: .55 }), 2], red: [() => quad(1.9, 1.25, 0x84502f, { horn: .85, tine: 1, spread: .45, neck: .6, tail: .14 }), 3],
  aurochs: [() => quad(2.7, 1.7, 0x33251d, { b: .36, horn: .7, spread: .95, hcol: 0xe6dcc6, neck: .12, head: .27, tail: .9, snout: 1.6 }), 3], cattle: [() => quad(2.1, 1.3, 0x8c5633, { b: .36, belly: 0xe8dcc8, horn: .25, spread: .9, neck: .14, head: .22, tail: .8, snout: 1.6 }), 4],
  boar: [() => quad(1.35, .78, 0x4d4238, { b: .4, neck: .02, head: .2, snout: 2.1, leg: .38, tail: .2 }), 5], hare: [() => quad(.45, .26, 0xa48d6a, { head: .06, ear: 2.6, leg: .35 }), 2], porcupine: [() => quad(.7, .34, 0x3a302a, { b: .42, neck: 0, head: .1, leg: .25, quill: 1 }), 2], hyrax: [() => quad(.45, .24, 0x8a6e50, { b: .42, neck: .05, head: .08, leg: .25 }), 6],
  lion: [() => quad(1.8, 1.0, 0xc49a5c, { neck: .15, head: .2, mane: 0x6d4526, tail: .8, tc: 0xb58a50, ear: .5 }), 3], leopard: [() => quad(1.3, .62, 0xd2a259, { spots: 0x2a2018, neck: .12, head: .13, tail: .85, ear: .5 }), 1], wolf: [() => quad(1.1, .72, 0x9a8b73, { neck: .25, head: .13, snout: 1.8, tail: .4, bush: .07 }), 4], hyena: [() => quad(1.05, .74, 0xa89a80, { stripe: 0x33291f, neck: .35, head: .14, snout: 1.6, tail: .35, bush: .08, mane: 0x4a3f33 }), 1],
  bear: [() => quad(1.75, 1.0, 0xa98a5c, { b: .42, neck: .08, head: .2, leg: .4, ear: .45, snout: 1.5 }), 1], caracal: [() => quad(.78, .46, 0xbf7f4a, { neck: .15, head: .1, ear: 1.7, tail: .22 }), 1], jungle: [() => quad(.72, .4, 0xa89468, { neck: .15, head: .095, ear: 1, tail: .26 }), 1], wildcat: [() => quad(.55, .3, 0xa8987c, { stripe: 0x574a3a, neck: .15, head: .08, tail: .3, bush: .05 }), 1], feralcat: [() => quad(.48, .27, 0x5b5650, { belly: 0xf2efe9, neck: .15, head: .075, tail: .28 }), 3],
  jackal: [() => quad(.8, .46, 0xb18a55, { neck: .25, head: .09, snout: 1.9, tail: .28, bush: .08, tc: 0x4a3a28 }), 4], fox: [() => quad(.65, .36, 0xba7440, { neck: .22, head: .08, snout: 1.8, tail: .4, bush: .13, belly: 0xefe4d2, ear: 1.3 }), 1], badger: [() => quad(.72, .32, 0x7d776b, { b: .45, neck: 0, head: .09, hc: 0xf0ece2, snout: 1.9, leg: .25, legc: 0x2b2723, tail: .14 }), 1], marten: [() => quad(.46, .2, 0x6b4d36, { neck: .15, head: .055, belly: 0xf2ead8, tail: .26, bush: .12 }), 1], mongoose: [() => quad(.55, .2, 0x6f6655, { neck: .05, head: .05, snout: 2, tail: .45, bush: .08 }), 1]
};
const geoCache = {}, herd = []; let follow = null, birds = [], amat;
function spawn(cx, cz) {
  for (const a of herd) scene.remove(a.m); herd.length = 0; if (!N) return; if (st.clear && Math.hypot(cx - st.clear[0], cz - st.clear[1]) < 400) [cx, cz] = st.clear; let sd = Math.round(cx) * 31 + Math.round(cz) | 0;
  const list = ENGINE.FAUNA.filter(a => N[a.id] >= 1.5).map(a => { const w = Math.min(1, (N[a.id] / (D.km2 * G * GY)) * .9 + .06) * (a.id === follow ? 1e3 : 1); return [a.id, w * (.4 + hash(sd, a.kg * 10 | 0, 77))]; }).sort((a, b) => b[1] - a[1]).slice(0, mobile ? 5 : 8);
  list.forEach(([id], li) => { const B = BODY[id], g = geoCache[id] || (geoCache[id] = B[0]()), me = id === follow, an = me ? 0 : hash(sd, li, 1) * 6.28, r0 = me ? 0 : 22 + 60 * hash(sd, li, 2), gx = cx + Math.cos(an) * r0, gz = cz + Math.sin(an) * r0;
    for (let i = 0; i < B[1]; i++) { const m = new THREE.Mesh(g, amat); m.castShadow = !mobile; const s = i === 0 ? 1 : .72 + .3 * hash(sd, li, i + 9); m.scale.setScalar(s); scene.add(m); herd.push({ m, id, hx: gx, hz: gz, x: gx + (hash(sd, li, i + 20) - .5) * 12, z: gz + (hash(sd, li, i + 40) - .5) * 12, a: hash(sd, li, i + 60) * 6.28, v: 0, t: hash(sd, li, i + 80) * 8 }); } });
}
function moveHerd(dt) {
  for (const a of herd) { a.t -= dt; if (a.t < 0) { a.t = 3 + Math.random() * 7; a.v = Math.random() < .45 ? 0 : .5 + Math.random() * .9; a.a = Math.atan2(a.hx - a.x, a.hz - a.z) + (Math.random() - .5) * 3.6; } if (!calm) { a.x += Math.sin(a.a) * a.v * dt; a.z += Math.cos(a.a) * a.v * dt; } const y = height(a.x, a.z), f = height(a.x + Math.sin(a.a) * .6, a.z + Math.cos(a.a) * .6); a.m.position.set(a.x, y + (a.v ? Math.abs(Math.sin(U.uTime.value * 7 + a.t)) * .04 : 0), a.z); let d = a.a - a.m.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.m.rotation.order = 'YXZ'; a.m.rotation.y += d * Math.min(1, dt * 3); a.m.rotation.x = -Math.atan2(f - y, .6) * .6; }
}
function buildBirds() { const k = kit(); k.add(new THREE.IcosahedronGeometry(1, 0), 0x4d3c2c, k.at(0, 0, 0, .16, .14, .5)); for (const s of [-1, 1]) k.box(s * .75, .1, .05, 1.3, .03, .5, 0x3d3026, 0, s * .16); k.box(0, 0, -.6, .3, .03, .3, 0x5b4a38); const g = k.done(); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(g, amat); scene.add(m); birds.push({ m, r: 40 + 25 * i, h: 60 + 14 * i, p: i * 1.3, w: .12 + .02 * i }); } }

/* ---- sky, light, weather ---- */
let drops, dropPos;
function buildSky() {
  sky = new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, s: { value: new THREE.Vector3() }, d: { value: 1 } }, vertexShader: 'varying vec3 v; void main(){v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + 'uniform vec3 a,b,s; uniform float d; varying vec3 v; void main(){float h=max(v.y,0.); vec3 c=mix(b,a,pow(h,.5)); float q=max(dot(normalize(v),s),0.); c+=vec3(1.,.72,.42)*(pow(q,900.)*2.+pow(q,9.)*.22)*d; vec2 p=v.xz/(v.y+.12)*2.2; float n=vn(p)*.55+vn(p*2.3)*.3+vn(p*5.1)*.15; c=mix(c,mix(b,vec3(1.),.55)*(.4+.6*d),smoothstep(.55,.85,n)*smoothstep(.02,.25,v.y)*.55); if(d<.3){float t=step(.9975,h21(floor(v.xy*260.)+floor(v.z*260.))); c+=t*(1.-d*3.)*.8*h;} gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' }));
  sky.renderOrder = -1; scene.add(sky); hemi = new THREE.HemisphereLight(0xffffff, 0xb0a27e, 1); sun = new THREE.DirectionalLight(0xffffff, 2); scene.add(hemi, sun, sun.target);
  if (!mobile) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -120; c.right = c.top = 120; c.near = 10; c.far = 1600; sun.shadow.bias = -.0006; sun.shadow.normalBias = .5; }
  const n = mobile ? 1500 : 4000; dropPos = new Float32Array(n * 3); for (let i = 0; i < dropPos.length; i++) dropPos[i] = (Math.random() - .5) * 80; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dropPos, 3)); drops = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: .16, transparent: true, opacity: .85, depthWrite: false })); drops.frustumCulled = false; drops.visible = false; scene.add(drops);
}
const sunDir = new THREE.Vector3();
function setLight() {
  const dec = -.409 * Math.cos((st.month + .8) / 12 * 6.283), lat = .554, ha = (st.hour - 12) / 24 * 6.283, y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha), x = -Math.cos(dec) * Math.sin(ha), z = -(Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha));
  sunDir.set(x, y, z).normalize(); const d = clamp(y * 3.2 + .12), gold = clamp(1 - y * 2.6) * d, wet = st.rain ? 1 : 0, u = sky.material.uniforms, c = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  u.a.value.copy(c(0x0a1428, 0x2f74b8, d)).lerp(new THREE.Color(0x75818c), wet * .75); u.b.value.copy(c(0x1a2740, 0xcfe0ea, d)).lerp(new THREE.Color(0xf2b27c), gold * .75).lerp(new THREE.Color(0xa9b1b6), wet * .7); u.s.value.copy(sunDir); u.d.value = d * (1 - wet * .8);
  sun.color.copy(c(0xfff4e2, 0xffa45c, gold)); sun.intensity = (y > 0 ? 2.7 * Math.min(1, .25 + d) : 0) * (1 - wet * .65); if (y <= 0) { sunDir.set(.4, .7, .3).normalize(); sun.color.set(0x8fa8d8); sun.intensity = .35; } hemi.intensity = .8 + 1.6 * d; hemi.color.copy(u.a.value).lerp(new THREE.Color(0xffffff), .55); scene.fog.color.copy(u.b.value); stream.material.uniforms.uSun.value = .25 + .75 * d;
}

/* ---- camera ---- */
const view = { x: 0, z: 0, d: 24000, a: .5, p: .62 }, goal = Object.assign({}, view); let auto = !calm;
function controls(el) {
  const P = new Map(); let pin = 0; const pan = (dx, dy) => { const k = goal.d * .0013; goal.x -= (Math.cos(goal.a) * dx + Math.sin(goal.a) * dy) * k; goal.z -= (-Math.sin(goal.a) * dx + Math.cos(goal.a) * dy) * k; };
  el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); auto = false; pin = 0; });
  el.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 1) { if (e.buttons & 2 || e.shiftKey) { goal.a -= dx * .005; goal.p = clamp(goal.p - dy * .004, .03, 1.5); } else pan(dx, dy); } else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(a[1] - b[1], a[0] - b[0]); if (pin) { goal.d = clamp(goal.d * pin.d / d, 9, 34000); let q = an - pin.an; if (Math.abs(q) < 1) goal.a += q; goal.p = clamp(goal.p + dy * -.0025, .03, 1.5); } pin = { d, an }; } });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, e => { P.delete(e.pointerId); pin = 0; });
  el.addEventListener('wheel', e => { e.preventDefault(); auto = false; goal.d = clamp(goal.d * Math.exp(clamp(e.deltaY, -150, 150) * .0016), 9, 34000); }, { passive: false });
  const keys = new Set(); addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; keys.add(e.key); if (/^Arrow|^[+\-qe]$/.test(e.key)) auto = false; }); addEventListener('keyup', e => keys.delete(e.key)); addEventListener('blur', () => keys.clear());
  return dt => { const s = 420 * dt; if (keys.has('ArrowLeft')) pan(s, 0); if (keys.has('ArrowRight')) pan(-s, 0); if (keys.has('ArrowUp')) pan(0, s); if (keys.has('ArrowDown')) pan(0, -s); if (keys.has('q')) goal.a += dt; if (keys.has('e')) goal.a -= dt; if (keys.has('+')) goal.d = Math.max(9, goal.d * (1 - dt)); if (keys.has('-')) goal.d = Math.min(34000, goal.d * (1 + dt)); };
}
let qual = 1, slowT = 0, slowN = 0, keyMove, last = 0, labels = [], onframe = null, dirty = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; U.uTime.value += calm ? 0 : dt; keyMove(dt);
  slowT += dt; if (++slowN === 45) { const a = slowT / 45; if (a > .045 && qual > .5) { qual *= .8; R.setPixelRatio(Math.max(1, R.getPixelRatio() * .8)); dirty |= 1; } slowT = slowN = 0; } // weaker devices get fewer trees and pixels
  if (auto) goal.a += dt * .025;
  goal.x = clamp(goal.x, -LX + 300, LX - 300); goal.z = clamp(goal.z, -LZ + 300, LZ - 300); if (follow && herd[0] && herd[0].id === follow && goal.d < 60 && Math.hypot(herd[0].x - st.clear[0], herd[0].z - st.clear[1]) < 60) { goal.x = herd[0].x; goal.z = herd[0].z; }
  const e = calm ? 1 : 1 - Math.exp(-dt * 4.5); for (const k in view) view[k] += (goal[k] - view[k]) * e;
  const D0 = view.d, gy = D0 < 1800 ? height(view.x, view.z) : base(view.x, view.z) * VX, lift = Math.min(1.2, D0 * .05), cx = view.x + Math.sin(view.a) * Math.cos(view.p) * D0, cz = view.z + Math.cos(view.a) * Math.cos(view.p) * D0; let cy = gy + lift + Math.sin(view.p) * D0; const inside = Math.abs(cx) < LX && Math.abs(cz) < LZ; if (inside) cy = Math.max(cy, (D0 < 1800 ? height(cx, cz) : base(cx, cz) * VX) + 1.6); cam.position.set(cx, cy, cz); cam.lookAt(view.x, gy + lift, view.z);
  cam.near = clamp(D0 * .02, .15, 60); cam.far = 70000; cam.updateProjectionMatrix(); sky.position.copy(cam.position); scene.fog.density = .55 / Math.max(9000, D0 * 2.6) * (st.rain ? 2.2 : 1);
  const close = D0 < 1600; if (close && (!patch.visible || Math.hypot(view.x - patch.gx, view.z - patch.gz) > 150)) { movePatch(view.x, view.z); patch.gx = view.x; patch.gz = view.z; } patch.visible = close; U.uPatch.value.w = close ? 1 : 0;
  if (cover) { const S = clamp(8 * Math.pow(2, Math.round(Math.log2(D0 / 850))), 8, 32), on = D0 < 5200; if (on && (S !== veg.s || Math.hypot(view.x - veg.x, view.z - veg.z) > S * 9 || dirty & 1)) { plantTrees(view.x, view.z, S); dirty &= ~1; } for (const k of TT) near[k].visible = far[k].visible = on;
    const lo = D0 < 240; if (lo && (Math.hypot(view.x - und.x, view.z - und.z) > 12 || dirty & 2)) { plantUnder(view.x, view.z); dirty &= ~2; } for (const k in under) under[k].visible = lo;
    if (D0 < 500 && (!herd.length || Math.hypot(view.x - herd.cx, view.z - herd.cz) > 130 || dirty & 4)) { spawn(view.x, view.z); herd.cx = view.x; herd.cz = view.z; dirty &= ~4; } }
  if (D0 < 700) { moveHerd(dt); for (const b of birds) { b.p += calm ? 0 : dt * b.w; b.m.visible = true; b.m.position.set(view.x + Math.cos(b.p) * b.r, gy + b.h, view.z + Math.sin(b.p) * b.r); b.m.rotation.set(0, -b.p, -.25); b.m.scale.setScalar(1.3); } } else for (const b of birds) b.m.visible = false; for (const a of herd) a.m.visible = D0 < 700;
  stream.material.uniforms.uW.value = Math.max(1, D0 / 3200); stream.material.uniforms.uNear.value = clamp(1.6 - D0 / 700); stream.material.uniforms.uLift.value = D0 < 1600 ? .3 : D0 * .004; sun.position.set(view.x, gy, view.z).addScaledVector(sunDir, 700); sun.target.position.set(view.x, gy, view.z); if (!mobile) sun.castShadow = D0 < 420;
  drops.visible = (st.rain || st.falling) && D0 < 3000; if (drops.visible) { const sn = st.falling, v = sn ? 2.2 : 26; drops.material.size = sn ? .2 : .1; for (let i = 0; i < dropPos.length; i += 3) { dropPos[i + 1] -= v * dt * (.7 + (i % 7) * .08); if (sn) dropPos[i] += Math.sin(U.uTime.value + i) * dt * .8; if (dropPos[i + 1] < -40) dropPos[i + 1] += 80; } drops.geometry.attributes.position.needsUpdate = true; drops.position.copy(cam.position); }
  R.render(scene, cam); placeLabels(); if (onframe) onframe(view);
}
function placeLabels() { const w = R.domElement.clientWidth, h = R.domElement.clientHeight, used = []; for (const l of labels) { const vis = st.labels && (l.spring ? view.d < 9000 : view.d > 700); V.set(l.x, l.y, l.z).project(cam); const x = (V.x + 1) / 2 * w, y = (1 - V.y) / 2 * h; let ok = vis && V.z < 1 && x > 50 && x < w - 50 && y > 40 && y < h - 40; if (ok) for (const u of used) if (Math.abs(u[0] - x) < 84 && Math.abs(u[1] - y) < 24) { ok = false; break; } if (ok) used.push([x, y]); l.el.style.display = ok ? '' : 'none'; if (ok) l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } }

return {
  st, view, goal, D, FLOW, calm,
  init(canvas, labelBox) {
    R = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' }); R.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2)); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; R.shadowMap.enabled = !mobile; R.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xcfe0ea, .00002); cam = new THREE.PerspectiveCamera(42, 1, 1, 70000); amat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    buildSky(); buildTerrain(); buildPlants(); buildWater(); buildBirds(); keyMove = controls(canvas);
    for (const [src, sp] of [[PLACES, 0], [SPRINGS, 1]]) for (const p of src) { const [x, z] = xz(p[0], p[1]), el = document.createElement('div'); if (Math.abs(x) > LX || Math.abs(z) > LZ) continue; el.className = sp ? 'lb sp' : 'lb ' + p[3]; el.textContent = p[2]; labelBox.append(el); labels.push({ x, z, y: base(x, z) * VX + (sp ? 6 : 40), el, spring: sp }); }
    const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 56 : 42; cam.updateProjectionMatrix(); }; const ro = new ResizeObserver(fit); ro.observe(canvas); fit(); setLight(); requestAnimationFrame(frame);
  },
  setState(c, n, o) { cover = c; N = n; human = o.human; st.km = o.km; st.flow = o.rain / 550; st.burn = o.burn; paint(); plantBuildings(); setWater(); dirty = 7; },
  season() { paint(); setLight(); setWater(); dirty |= 3; }, light: setLight, snow(v) { U.uSnow.value = v; }, weather: setLight,
  fly(x, z, d, a, p) { auto = false; Object.assign(goal, { x, z, d, p }); if (a != null) goal.a = a; }, flyLL(lon, lat, d, a, p) { const [x, z] = xz(lon, lat); this.fly(x, z, d, a, p); },
  goAnimal(id) { // the best habitat for this species in the current state
    const f = ENGINE.FAUNA.find(a => a.id === id), h = f.hab || [.8, .7, .5, .5, .4]; let b = -1, bk = 0; for (let k = 0; k < G * GY; k++) { const x = k % G, y = k / G | 0; if (x < 6 || y < 6 || x > G - 7 || y > GY - 7 || D._sl[k] > .45) continue; const c = cover, s = h[0] * (c[0][k] + c[1][k] + c[2][k]) * .55 + h[1] * c[5][k] + h[2] * (c[7][k] + c[6][k] * .5) * 1.2 + h[3] * c[4][k] - c[9][k] * 2 + .12 * hash(k, id.length, 5); if (s > b) { b = s; bk = k; } }
    follow = id; dirty |= 7; st.clear = [((bk % G) + .5) * 4 * C - LX, ((bk / G | 0) + .5) * 4 * C - LZ]; herd.length && (herd.cx = 1e9); this.fly(((bk % G) + .5) * 4 * C - LX, ((bk / G | 0) + .5) * 4 * C - LZ, 7 + 5 * Math.cbrt(f.kg), null, .3); goal.d = Math.max(9, goal.d * .6); }, unfollow() { follow = null; st.clear = null; dirty |= 1; },
  onframe(f) { onframe = f; }, height, xz, info: () => ({ tris: R.info.render.triangles, calls: R.info.render.calls, herd: herd.map(a => a.id) })
};
})();
