// Real 3D parts on the buildings around the player: balconies, sills, cornices, air conditioners, awnings, fire escapes, shop signs, chimneys and roof tanks.
// Built a little at a time from the same integer rules the facade shader uses, so every part lands on its window.
import * as T from 'three';
import { DETAIL } from './ground.js';
import { STYLE, styleOf, isGlass } from './facade.js';
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const rnd = (x, y) => T.MathUtils.euclideanModulo(Math.sin(x * 91.345 + y * 47.853) * 24634.633, 1);
const g2 = v => Math.sqrt(Math.min(1, Math.max(0, v))); // colours travel as square roots
const CS = 40, RS = 160;
// depth of balconies, air conditioners, down pipes, cornice depth, roof gear, blade signs, awnings
const DET = {
  telaviv: { dep: 1.3, ac: .3, pipe: .6, cor: .1, roof: 'solar', blade: .06, awn: .5 }, jerusalem: { dep: 1.05, ac: .16, pipe: .4, cor: .14, roof: 'solar', blade: 0, awn: .4 },
  nyc: { dep: 1.1, acw: .2, pipe: .1, cor: .55, roof: 'tank', blade: .22, awn: .45, fire: .6 }, paris: { dep: .5, ac: 0, pipe: .5, cor: .38, roof: 'chimney', blade: .12, awn: .7, gc: 1 },
  london: { dep: .75, ac: 0, pipe: .7, cor: .3, roof: 'chimney', blade: .1, awn: .2 }, dubai: { dep: 1.3, ac: .05, pipe: 0, cor: .12, roof: 'hvac', blade: .08, awn: .15 },
  tokyo: { dep: 1.15, ac: .26, pipe: .7, cor: .07, roof: 'hvac', blade: .8, awn: .2 }, rio: { dep: 1.3, ac: .22, pipe: .4, cor: .16, roof: 'hvac', blade: .15, awn: .4 },
  alps: { dep: 1.2, ac: 0, pipe: .3, cor: 0, roof: 'chimney', blade: .1, awn: .2 }, canyon: { dep: 1, ac: 0, pipe: 0, cor: 0, roof: '', blade: 0, awn: 0 },
};
const PAIR = { f: [['#6e1b14', '#fff3df'], ['#191817', '#efd59a'], ['#e9dfc9', '#4d2410'], ['#a5281b', '#ffe9b8'], ['#20362b', '#f2e6c8']], c: [['#3a2618', '#f4e3c6'], ['#efe7d8', '#3a2618'], ['#20403a', '#f3efe2']], b: [['#141414', '#e7b04a'], ['#2a1620', '#f2d9e0'], ['#0f2530', '#d7eef2']], g: [['#1f6b34', '#ffffff'], ['#c8371c', '#ffffff'], ['#f2c21b', '#1b1b1b']], s: [['#f1f0ec', '#151515'], ['#161616', '#f6f6f4'], ['#26384f', '#ffffff'], ['#d9d2c6', '#232323'], ['#8c1d3c', '#ffffff']], p: [['#0f7a45', '#ffffff'], ['#f4f6f3', '#0d7a43']], m: [['#e8dfe4', '#3a2733'], ['#1d1a20', '#e4c9d8'], ['#3b4a57', '#ffffff']], h: [['#1b2438', '#e6cf95'], ['#3b1e22', '#f0ddb6']], k: [['#123f7d', '#ffffff'], ['#e9ecef', '#123f7d']] };
const WORDS = { telaviv: ['קפה', 'פיצה', 'מכולת', 'אופטיקה', 'מאפייה', 'פרחים', 'ספרים', 'כלי בית'], jerusalem: ['מאפייה', 'קפה', 'פלאפל', 'ספרים', 'מכולת', 'תכשיטים'], nyc: ['DELI GROCERY', 'PIZZA', 'NAILS', 'LAUNDROMAT', 'BAGELS', 'WINE & LIQUOR', 'SHOE REPAIR', 'PHARMACY'], paris: ['BOULANGERIE', 'TABAC', 'PHARMACIE', 'BRASSERIE', 'FROMAGERIE', 'LIBRAIRIE', 'COIFFEUR', 'FLEURISTE'], london: ['OFF LICENCE', 'DRY CLEANERS', 'NEWSAGENT', 'BOOKMAKERS', 'FISH & CHIPS', 'BARBERS', 'CAFE'], dubai: ['مطعم', 'صيدلية', 'SUPERMARKET', 'مخبز', 'LAUNDRY', 'CAFETERIA', 'TAILORS'], tokyo: ['ラーメン', '薬局', '寿司', '居酒屋', '喫茶店', '書店', '美容室', 'そば'], rio: ['PADARIA', 'FARMÁCIA', 'LANCHONETE', 'SUCOS', 'AÇOUGUE', 'PAPELARIA', 'BAR'], alps: ['BÄCKEREI', 'SPORT', 'APOTHEKE', 'KONDITOREI'], canyon: ['GENERAL STORE', 'GIFTS', 'CAFE'] };

class Buf {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.I = []; this.v = 0; }
  quad(a, b, c, d, n, col, k, u0, v0, u1, v1) { const { P, N, C, U, I } = this, v = this.v; P.push(...a, ...b, ...c, ...d); const r = g2(col[0]) * 255, g = g2(col[1]) * 255, l = g2(col[2]) * 255, x = n[0] * 127, y = n[1] * 127, z = n[2] * 127; for (let i = 0; i < 4; i++) { N.push(x, y, z, 0); C.push(r, g, l, k); } U.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(v, v + 1, v + 2, v, v + 2, v + 3); this.v += 4; }
  mesh(mat, dm) { if (!this.v) return null; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(this.N), 4, true)); g.setAttribute('dc', new T.BufferAttribute(new Uint8Array(this.C), 4)); g.setAttribute('uv', new T.Float32BufferAttribute(this.U, 2)); g.setIndex(this.v > 65535 ? new T.Uint32BufferAttribute(this.I, 1) : new T.Uint16BufferAttribute(this.I, 1)); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dm; m.matrixAutoUpdate = false; return m; }
}
// a wall's own axes: u along, y up, d out of the wall
class Frame {
  constructor(B, x, z, ux, uz, nx, nz, s = 1) { Object.assign(this, { B, x, z, ux, uz, nx, nz, s, n: [nx, 0, nz], t: [ux, 0, uz], m: [-ux, 0, -uz], b: [-nx, 0, -nz] }); }
  p(u, y, d) { return [this.x + this.ux * u + this.nx * d, y, this.z + this.uz * u + this.nz * d]; }
  // faces: 1 front 2 top 4 bottom 8 left 16 right 32 back
  box(u0, u1, y0, y1, d0, d1, c, f = 31, k = 0) { const p = (u, y, d) => this.p(u, y, d), B = this.B, w = u1 - u0, h = y1 - y0, e = d1 - d0;
    if (f & 1) B.quad(p(u0, y0, d1), p(u1, y0, d1), p(u1, y1, d1), p(u0, y1, d1), this.n, c, k, 0, 0, w, h); if (f & 2) B.quad(p(u0, y1, d1), p(u1, y1, d1), p(u1, y1, d0), p(u0, y1, d0), UP, c, 0, 0, 0, w, e); if (f & 4) B.quad(p(u0, y0, d0), p(u1, y0, d0), p(u1, y0, d1), p(u0, y0, d1), DN, c, 0, 0, 0, w, e);
    if (f & 8) B.quad(p(u0, y0, d0), p(u0, y0, d1), p(u0, y1, d1), p(u0, y1, d0), this.m, c, 0, 0, 0, e, h); if (f & 16) B.quad(p(u1, y0, d1), p(u1, y0, d0), p(u1, y1, d0), p(u1, y1, d1), this.t, c, 0, 0, 0, e, h); if (f & 32) B.quad(p(u1, y0, d0), p(u0, y0, d0), p(u0, y1, d0), p(u1, y1, d0), this.b, c, 0, 0, 0, w, h); }
  front(u0, u1, y0, y1, d, c, k, U0, V0, U1, V1) { this.B.quad(this.p(u0, y0, d), this.p(u1, y0, d), this.p(u1, y1, d), this.p(u0, y1, d), this.n, c, k, U0, V0, U1, V1); }
  side(u, d0, d1, y0, y1, c, k, U0, V0, U1, V1) { this.B.quad(this.p(u, y0, d0), this.p(u, y0, d1), this.p(u, y1, d1), this.p(u, y1, d0), this.m, c, k, U0, V0, U1, V1); }
}
const UP = [0, 1, 0], DN = [0, -1, 0];
function tube(B, cx, y0, cz, r0, r1, h, c, n = 10, cap = 1) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), m = (a + b) / 2; B.quad([cx + ca * r0, y0, cz + sa * r0], [cx + cb * r0, y0, cz + sb * r0], [cx + cb * r1, y0 + h, cz + sb * r1], [cx + ca * r1, y0 + h, cz + sa * r1], [Math.cos(m), (r0 - r1) / h * .7, Math.sin(m)], c, 0, a * r0, 0, b * r0, h); if (cap && r1 > .01) B.quad([cx, y0 + h, cz], [cx + ca * r1, y0 + h, cz + sa * r1], [cx + cb * r1, y0 + h, cz + sb * r1], [cx, y0 + h, cz], UP, c, 0, 0, 0, r1, r1); } }

const FRAG = `float bars(float x,float p,float d){float w=fwidth(x)/p;float s=1.-smoothstep(d*.5-w*.5,d*.5+w*.5,abs(fract(x/p)-.5));return mix(s,d,smoothstep(.35,1.1,w));}`;
function materials(D, W) {
  const U = W.tu, u = { dtD: U.dtD, dtN: U.dtN, lm: U.lm, at: { value: D.atlas } };
  const m = new T.MeshStandardMaterial({ roughness: .8, side: T.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 dc;varying vec4 vD;varying vec2 vQ;varying vec3 vNw,vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=vec4(dc.rgb/255.,dc.a);vQ=uv;vNw=normal;vPw=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${DETAIL}uniform sampler2D at;varying vec4 vD;varying vec2 vQ;varying vec3 vNw,vPw;float gR,gM;vec3 gE;${FRAG}`).replace('#include <map_fragment>', `{
      int k=int(vD.a+.5);vec3 c=vD.rgb*vD.rgb;float al=1.;gR=.82;gM=0.;gE=vec3(0.);vec2 gx=dFdx(vQ),gy=dFdy(vQ);
      if(k==0||k==3||k==8){vec2 q=vQ+vPw.xz*.37;vec3 d=dG(5,q,gx,gy);c*=mix(vec3(1.),d,.75)*(.8+.34*vn(vQ*vec2(1.7,.6)+vPw.xz*.4));if(k==3){vec2 p=vQ-.0;float r=length(p-vec2(.28,.27)),e=fwidth(r);float ci=1.-smoothstep(.225-e,.225+e,r);c=mix(c,mix(c*.5,vec3(.02),bars(r,.03,.5)),ci);c*=1.-.4*bars(vQ.y,.05,.18)*step(.56,vQ.x);}if(k==8)c*=1.-.55*bars(vQ.y,.07,.35);}
      else if(k==1){float e=fwidth(vQ.y);al=max(bars(vQ.x,.115,.2),max(smoothstep(.955-e,.955+e,vQ.y),1.-smoothstep(.06-e,.06+e,abs(vQ.y-.08)+.03)));gR=.5;gM=.3;}
      else if(k==2){al=.5;gR=.07;c=mix(c,vec3(.75,.8,.8),step(.97,vQ.y));if(vQ.y>.97)al=1.;}
      else if(k==4){c*=mix(.55,1.,step(.5,fract(vQ.x*.9)))*(.9+.2*vn(vQ*3.));if(fract(vQ.x*.9)>=.5)c=mix(c,vec3(.78,.76,.7),vD.r>.5?0.:.85);gR=.95;}
      else if(k==5){vec3 t=texture2D(at,vQ).rgb;c=t*.82;gR=.42;gE=t*atmNight.x*1.15;}
      else if(k==6){al=max(bars(vQ.x,.08,.4),bars(vQ.y,.5,.1));gR=.7;gM=.2;}
      else if(k==7){float l=max(bars(vQ.x,.16,.05),bars(vQ.y,.95,.03));c=mix(vec3(.008,.014,.032),vec3(.3),l);gR=mix(.07,.5,l);}
      if(al<.04)discard;diffuseColor=vec4(c,al);if(atmNight.y>.5)gR*=.7;}`)
      .replace('#include <normal_fragment_maps>', '{vec3 n9=normalize((viewMatrix*vec4(normalize(vNw),0.)).xyz);normal=dot(n9,normalize(vViewPosition))<0.?-n9:n9;}')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;').replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);'); };
  m.customProgramCacheKey = () => 'detail1';
  const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }); dm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 dc;varying float vK;varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=dc.a;vQ=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;varying vec2 vQ;').replace('#include <map_fragment>', 'int k=int(vK+.5);if(k==2||(k==1&&vQ.y<.94&&fract(vQ.x/.23)>.34)||(k==6&&fract(vQ.x/.24)>.45))discard;'); };
  return [m, dm];
}

export class Detail {
  constructor(W, scene, R, r) {
    this.W = W; this.R = R; this.r = r; this.g = new T.Group(); scene.add(this.g); this.A = new Map(); this.Bm = new Map(); this.q = []; this.id = W.id; this.D = DET[W.id]; if (!R) return;
    const c = document.createElement('canvas'); c.width = 4096; c.height = 2048; const x = c.getContext('2d'); x.fillStyle = '#4a4a48'; x.fillRect(0, 0, 4096, 2048); this.atlas = new T.CanvasTexture(c); this.atlas.colorSpace = T.SRGBColorSpace; this.atlas.flipY = false; this.atlas.anisotropy = 8; this.free = [...Array(256).keys()].reverse(); this.used = [];
    this.pen = document.createElement('canvas'); this.pen.width = 512; this.pen.height = 64; this.px = this.pen.getContext('2d'); this.pt = new T.CanvasTexture(this.pen); this.pt.flipY = false; this.pt.colorSpace = T.SRGBColorSpace; this.pt.generateMipmaps = false; this.todo = [];
    [this.mat, this.dm] = materials(this, W);
    this.shops = new Map(); this.ready = fetch(`worlds/${W.id}/shops.txt`).then(r => r.ok ? r.text() : '').then(t => { for (const l of t.split('\n')) { const m = /^(-?\d+) (-?\d+) (\w) (.+)$/.exec(l); if (!m) continue; const X = +m[1], Z = +m[2], k = Math.floor(X / 32) * 65536 + Math.floor(Z / 32); let a = this.shops.get(k); if (!a) this.shops.set(k, a = []); a.push([X, Z, m[3], m[4]]); } }).catch(() => { });
  }
  // ---- signs: 128 slots in one texture, reused in turn; names are real places from the map
  name(x, z) { let b = null, bd = 26; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.shops.get((Math.floor(x / 32) + i) * 65536 + Math.floor(z / 32) + j) || []) { if (s.u) continue; const d = Math.hypot(s[0] - x, s[1] - z); if (d < bd) { bd = d; b = s; } } if (b) { b.u = 1; return [b[3], b[2]]; } const w = WORDS[this.id], h = rnd(x, z); return [w[h * w.length | 0], 'fcgsms'[h * 53 % 6 | 0]]; }
  sign(x, z, tall) {
    let q; if (this.free.length) { const [n, g] = this.name(x, z), P = PAIR[g] || PAIR.s; q = { i: this.free.pop(), n, tall, p: P[rnd(z, x) * P.length | 0] }; this.cs.push(q); this.used.push(q); this.todo.push(q); } // nearest first; when the sheet is full, far shops share a sign
    else { const L = this.used.filter(s => !!s.tall === !!tall), A = L.length ? L : this.used; q = A[rnd(x, z) * A.length | 0]; }
    const X = (q.i % 8) / 8, Y = (q.i >> 3) / 32; return [X + .001, Y + .0012, X + .124, Y + .03];
  }
  paint(max) { const c = this.px; for (let n = 0; n < max && this.todo.length; n++) { const s = this.todo.shift(); if (s.dead) continue; c.fillStyle = s.p[0]; c.fillRect(0, 0, 512, 64); c.fillStyle = s.p[1]; c.textBaseline = 'middle'; c.textAlign = 'center'; const ff = '"Heebo","Noto Sans Hebrew","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","Noto Sans Arabic",Arial,sans-serif';
      if (s.tall) { const t = [...s.n.toUpperCase()].filter(q => q !== ' ').slice(0, 9), h = 512 / Math.max(4, t.length); c.font = `700 ${Math.min(48, h * .92)}px ${ff}`; t.forEach((q, i) => { c.save(); c.translate((i + .5) * h * (t.length < 4 ? t.length / 4 : 1) + (t.length < 4 ? (4 - t.length) * 32 : 0), 32); c.rotate(-Math.PI / 2); c.fillText(q, 0, 2); c.restore(); }); }
      else { let f = 44; c.font = `700 ${f}px ${ff}`; const w = c.measureText(s.n).width; if (w > 470) { f = Math.max(18, f * 470 / w); c.font = `700 ${f}px ${ff}`; } c.fillText(s.n, 256, 34, 480); }
      this.pt.needsUpdate = true; _v.set((s.i % 8) * 512, (s.i >> 3) * 64); this.r.initTexture(this.atlas); this.r.copyTextureToTexture(this.pt, this.atlas, null, _v); } }

  // ---- one wall
  wall(B, b, j) {
    const W = this.W, D = this.D, id = this.id, p = b.p, q = (j + 1) % b.n, x0 = p[j * 2], z0 = p[j * 2 + 1], dx = p[q * 2] - x0, dz = p[q * 2 + 1] - z0, l = Math.hypot(dx, dz); if (l < 1.2) return; const ux = dx / l, uz = dz / l, s = b.s, nx = uz * s, nz = -ux * s;
    { const mx = x0 + dx / 2 + nx * .7, mz = z0 + dz / 2 + nz * .7; for (const o of W.near(mx, mz)) if (o !== b && o.wt > b.wt - 3 && mx > o.x0 && mx < o.x1 && mz > o.z0 && mz < o.z1 && W.inside(o, mx, mz)) return; } // party wall
    const F = new Frame(B, x0, z0, ux, uz, nx, nz, s), nb = Math.max(1, Math.round(l / 3)), k = l / (nb * 3), gy = b.gy, seed = b.seed, Hi = Math.min(255, b.wt - gy) | 0, H = b.wt - gy, S = styleOf(id, seed), gl = isGlass(id, seed, b.kind, Hi), com = b.kind === 1, old = id === 'paris' || id === 'jerusalem', alps = id === 'alps';
    const br = .8 + .36 * ((seed * 13) % 32) / 32, tint = S.tint.map(v => v * br), tl = (tint[0] + tint[1] + tint[2]) / 3, tr = tint.map(v => (v * .7 + tl * .3) * (1.25 - .35 * tl) + .07), metal = [.05, .052, .055];
    const nf = Math.floor((H - .9) / 3.3), r0 = hash(b.cx, b.cz + j);
    // cornice or coping
    if (!gl && H > 5) { const e = D.cor; if (e > .05) { F.box(-e * .9, l + e * .9, b.wt - .3, b.wt + .1, 0, e, tr, 31); if (e > .3) F.box(-.1, l + .1, b.wt - .62, b.wt - .3, 0, e * .5, tr, 5); } }
    if (b.par) F.box(-.05, l + .05, b.wt + b.par - .1, b.wt + b.par + .05, -.26, .07, gl ? [.3, .31, .32] : tr, 39); if (b.par) F.box(0, l, b.wt, b.wt + b.par - .1, -.2, -.19, tint, 32);
    if (gl) { if (com && Hi > 7) this.shop(F, b, l, k, nb, gy, j); return; }
    const sill = this.R > 110, win = S.win, top = b.wt - 1;
    if (old || win >= 1 && win <= 2) for (let f = 1; f <= nf && f < 9; f++) { const y = gy + f * 3.3; if (com && f === 1) continue; F.box(0, l, y - .02, y + (f === 1 ? .22 : .1), 0, f === 1 ? .2 : .09, tr, 7); }
    const bays = []; for (let f = 1; f <= nf && f < 24; f++) { const y = gy + f * 3.3; if (y + 2.7 > top || (com && Hi > 7 && f < 2)) continue; let run = -1;
      for (let i = 0; i <= nb; i++) { let on = i < nb && S.has && (i + S.off) % S.per === 0 && Hi > 6; if (old && S.per === 1) on = on && (f === 1 || f === 2 || f === 5); if (on && S.bt === 2) { if (S.per === 1) { if (run < 0) run = i; } else this.balcony(F, (i * 3 + .12) * k, (i * 3 + 2.88) * k, y, D.dep, S.rail, S.rail === 0 ? tint : tr, metal, alps); } else { if (run >= 0) { this.balcony(F, (run * 3 + .1) * k, (i * 3 - .1) * k, y, D.dep, S.rail, S.rail === 0 ? tint : tr, metal, alps); run = -1; } }
        if (i < nb && !on) bays.push(f, i); } }
    if (!(com && Hi > 7)) for (let i = 0; i < nb; i++) if (i % 7 !== seed % 7) bays.push(0, i); // ground floor windows
    const jt = win === 3 ? 0 : (((seed * 13) % 32) / 32 - .5) * .24, a0 = S.x + jt, sc = alps ? tr : tr;
    for (let n = 0; n < bays.length; n += 2) { const f = bays[n], i = bays[n + 1], y = gy + f * 3.3, u0 = (i * 3 + a0) * k, u1 = (i * 3 + 3 - a0) * k, h = hash(seed + i * 7.13, f * 3.7 + j); if (y + S.head > top + (alps ? .8 : .4)) continue;
      if (sill && S.tr && win !== 3) F.box(u0 - .12, u1 + .12, y + S.sill - .1, y + S.sill, 0, .13, sc, 31);
      if (sill && S.tr === 2 && win === 2) F.box(u0 - .1, u1 + .1, y + S.head, y + S.head + .2, 0, .07, sc, 31);
      if (D.gc && f && win === 1) { F.front(u0 - .05, u1 + .05, y + S.sill, y + S.sill + .95, .1, metal, 1, u0, 0, u1, 1); F.side(u0 - .05, 0, .1, y + S.sill, y + S.sill + .95, metal, 1, 0, 0, .1, 1); F.side(u1 + .05, 0, .1, y + S.sill, y + S.sill + .95, metal, 1, 0, 0, .1, 1); }
      if (alps && f && h < .5) { const c = [[.5, .03, .04], [.55, .1, .2], [.5, .2, .05]][h * 6 | 0]; F.box(u0 - .1, u1 + .1, y + S.sill - .02, y + S.sill + .16, .13, .36, [.12, .07, .04], 31); F.box(u0 - .06, u1 + .06, y + S.sill + .14, y + S.sill + .36, .12, .42, c, 31); }
      if (D.ac && f && h < D.ac) { const u = (u0 + u1) / 2 + (h * 97 % 1 - .5) * .5, y1 = y + Math.max(.1, S.sill - .85), c = [.55, .55, .53]; F.box(u - .41, u + .41, y1, y1 + .55, .08, .4, c, 31, 3); F.box(u - .3, u - .26, y1 - .08, y1, 0, .38, metal, 31); F.box(u + .26, u + .3, y1 - .08, y1, 0, .38, metal, 31); }
      if (D.acw && h < D.acw) { const u = (u0 + u1) / 2; F.box(u - .32, u + .32, y + S.sill + .02, y + S.sill + .44, -.1, .36, [.42, .42, .4], 31, 8); } }
    bays.length = 0;
    if (D.pipe > r0 && l > 7 && H > 5) { const c = id === 'london' ? [.03, .03, .032] : id === 'paris' ? [.32, .33, .33] : tr, pu = [.3]; if (l > 20) pu.push(l - .3); for (const u of pu) F.box(u - .055, u + .055, gy + .1, b.wt - .35, .03, .14, c, 25); }
    if (D.fire && win === 2 && nf >= 3 && nf < 9 && nb >= 3 && rnd(seed, j) < D.fire) this.escape(F, (Math.floor((nb - 2) * r0) * 3 + .35) * k, k, gy, nf, top);
    if (com && Hi > 7) this.shop(F, b, l, k, nb, gy, j);
  }
  balcony(F, u0, u1, y, d, rail, c, metal, alps) {
    if (alps) { F.box(u0, u1, y - .1, y + .05, 0, d, [.2, .12, .07], 31); F.box(u0, u1, y + .05, y + .95, d - .06, d, [.2, .115, .06], 35, 8); F.box(u0, u0 + .06, y + .05, y + .95, 0, d, [.2, .115, .06], 26); F.box(u1 - .06, u1, y + .05, y + .95, 0, d, [.2, .115, .06], 26); if (rnd(u0, y) < .6) F.box(u0 + .1, u1 - .1, y + .86, y + 1.12, d - .02, d + .24, rnd(y, u0) < .6 ? [.5, .03, .035] : [.5, .09, .16], 31); return; }
    if (rail === 0) { F.box(u0, u1, y - .13, y + 1.02, d - .1, d, c, 35); F.box(u0, u0 + .1, y - .13, y + 1.02, 0, d, c, 26); F.box(u1 - .1, u1, y - .13, y + 1.02, 0, d, c, 26); F.box(u0, u1, y - .13, y + .06, 0, d - .1, c, 6); return; }
    F.box(u0, u1, y - .13, y + .06, 0, d, c, 31); const k = rail === 1 ? 1 : 2, m = rail === 1 ? metal : [.2, .26, .26], e = .05, h = y + 1.05; F.front(u0 + e, u1 - e, y + .06, h, d - e, m, k, 0, 0, u1 - u0, 1); F.side(u0 + e, 0, d - e, y + .06, h, m, k, 0, 0, d, 1); F.side(u1 - e, 0, d - e, y + .06, h, m, k, 0, 0, d, 1);
    const hr = rail === 1 ? metal : [.5, .5, .5]; F.box(u0 + .02, u1 - .02, h - .01, h + .035, d - .08, d - .02, hr, 7); F.box(u0 + .02, u0 + .08, h - .01, h + .035, 0, d - .08, hr, 26); F.box(u1 - .08, u1 - .02, h - .01, h + .035, 0, d - .08, hr, 26);
  }
  escape(F, u0, k, gy, nf, top) { // iron fire escape: a landing per floor and a stair between them
    const u1 = u0 + 5.2 * k, c = rnd(u0, gy) < .7 ? [.022, .022, .024] : [.05, .035, .03], d = 1.05; for (let f = 1; f <= nf; f++) { const y = gy + f * 3.3 + .3; if (y + 2 > top) break; F.B.quad(F.p(u0, y, .05), F.p(u1, y, .05), F.p(u1, y, d), F.p(u0, y, d), UP, c, 6, 0, 0, u1 - u0, d); F.box(u0, u1, y - .1, y, d - .04, d, c, 37); F.box(u0, u0 + .05, y - .1, y, 0, d, c, 28); F.box(u1 - .05, u1, y - .1, y, 0, d, c, 28);
      F.front(u0, u1, y, y + .95, d - .02, c, 1, 0, 0, u1 - u0, 1); F.side(u0 + .02, 0, d, y, y + .95, c, 1, 0, 0, d, 1); F.side(u1 - .02, 0, d, y, y + .95, c, 1, 0, 0, d, 1);
      if (f < nf && y + 5.3 < top) { const a = f & 1 ? u0 + .5 : u1 - .5, b = f & 1 ? u0 + 3.9 * k : u1 - 3.9 * k, s0 = .3, s1 = .85; F.B.quad(F.p(a, y, s0), F.p(a, y, s1), F.p(b, y + 3.3, s1), F.p(b, y + 3.3, s0), UP, c, 6, 0, 0, .55, 4.7); for (const s of [s0, s1]) { F.B.quad(F.p(a, y - .1, s), F.p(b, y + 3.2, s), F.p(b, y + 3.34, s), F.p(a, y + .04, s), F.n, c, 0, 0, 0, 4.7, .14); F.B.quad(F.p(a, y + .85, s), F.p(b, y + 4.15, s), F.p(b, y + 4.19, s), F.p(a, y + .89, s), F.n, c, 0, 0, 0, 4.7, .04); } }
      if (f === 1) F.front(u0 + .6, u0 + 1.05, gy + 1.9, y, d - .1, c, 6, 0, 0, .45, y - gy - 1.9); }
  }
  shop(F, b, l, k, nb, gy, j) {
    const D = this.D, tokyo = this.id === 'tokyo'; for (let s = 0; s * 2 < nb; s++) { const w = Math.min(5.8, (nb - s * 2) * 3 - .2), u0 = (s * 6 + .2) * k, u1 = (s * 6 + w) * k, um = (u0 + u1) / 2, [mx, , mz] = F.p(um, 0, .2), h = hash(b.seed + s * 3.1, j + b.cx); if (u1 - u0 < 2.4) continue;
      const q = this.sign(mx, mz), full = w > 4, c = [.3, .3, .3]; const m = full ? 0 : .031; F.s > 0 ? F.front(u0, u1, gy + 3.05, gy + 3.7, .17, c, 5, q[2] - m, q[3], q[0] + m, q[1]) : F.front(u0, u1, gy + 3.05, gy + 3.7, .17, c, 5, q[0] + m, q[3], q[2] - m, q[1]); F.box(u0, u1, gy + 3.05, gy + 3.7, 0, .17, [.12, .12, .12], 30);
      if (h < D.awn) { const a = [[.42, .05, .04], [.03, .13, .07], [.05, .09, .2], [.35, .2, .05], [.55, .5, .4], [.04, .04, .045]][h / D.awn * 6 | 0], y0 = gy + 3, y1 = gy + 2.45, d = 1.35, W = u1 - u0; F.B.quad(F.p(u0, y1, d), F.p(u1, y1, d), F.p(u1, y0, .1), F.p(u0, y0, .1), [F.nx * .4, .92, F.nz * .4], a, 4, 0, 0, W, 1.3); F.front(u0, u1, y1 - .22, y1, d, a, 4, 0, 0, W, .2); for (const u of [u0, u1]) F.B.quad(F.p(u, y1, .1), F.p(u, y1, d), F.p(u, y1 + .01, d), F.p(u, y0, .1), F.m, a, 4, .1, 0, .2, .5); }
      if (rnd(b.seed + s, j) < D.blade && b.wt - gy > 9) { const q2 = this.sign(mx + 1, mz + 1, tokyo), u = u0 + .15, t = .07, hh = tokyo ? Math.min(6.2, b.wt - gy - 5) : .55, y0 = gy + (tokyo ? 4.2 : 3.9), d0 = .12, d1 = tokyo ? .9 : 1.25; for (const [e, n, L] of [[u - t, F.m, F.s > 0], [u + t, F.t, F.s <= 0]]) { const a = L ? d1 : d0, c2 = L ? d0 : d1; // a is the reader's left
          F.B.quad(F.p(e, y0, a), F.p(e, y0, c2), F.p(e, y0 + hh, c2), F.p(e, y0 + hh, a), n, c, 5, q2[0] + .02, q2[3], q2[2] - .02, q2[1]); if (tokyo) F.B.U.splice(-8, 8, q2[2], q2[3], q2[2], q2[1], q2[0], q2[1], q2[0], q2[3]); } // letters stacked downwards
        F.box(u - t, u + t, y0, y0 + hh, d0, d1, [.2, .2, .2], 7); F.box(u - .03, u + .03, y0 + hh * .15, y0 + hh * .15 + .05, 0, d0, [.05, .05, .05], 13); F.box(u - .03, u + .03, y0 + hh * .85, y0 + hh * .85 + .05, 0, d0, [.05, .05, .05], 13); } }
  }

  // ---- roofs
  roof(B, b) {
    const D = this.D, W = this.W, id = this.id, H = b.wt - b.gy, flat = !!b.par, top = b.wt, r = hash(b.cz, b.cx), inn = (x, z) => W.inside(b, x, z), ang = Math.atan2(b.p[3] - b.p[1], b.p[2] - b.p[0]), ca = Math.cos(ang), sa = Math.sin(ang), at = (i, j) => [b.cx + ca * i - sa * j, b.cz + sa * i + ca * j];
    const bx = (x, y, z, w, h, d, c, k = 0, rot = 1) => { const F = new Frame(B, x - (rot ? ca * w - sa * d : w) / 2, z - (rot ? sa * w + ca * d : d) / 2, rot ? ca : 1, rot ? sa : 0, rot ? -sa : 0, rot ? ca : 1); F.box(0, w, y, y + h, 0, d, c, 59, 0); if (k) B.P.length; };
    if (D.roof === 'solar' && flat && H < 45) { const n = Math.min(9, Math.max(1, b.area / 55 | 0)), m = Math.ceil(Math.sqrt(n)); for (let i = 0; i < n; i++) { const [x, z] = at((i % m - (m - 1) / 2) * 3.4 + (r - .5) * 2, ((i / m | 0) - (m - 1) / 2) * 3.2); if (!inn(x - 1, z - 1) || !inn(x + 1, z + 1) || hash(i, b.cx) < .2) continue; B.quad([x - .95, top + .25, z + .55], [x + .95, top + .25, z + .55], [x + .95, top + 1.05, z - .4], [x - .95, top + 1.05, z - .4], [0, .77, .64], [.02, .03, .06], 7, 0, 0, 1.9, 1.25);
        const t = top + 1.25, N = 8; for (let e = 0; e < N; e++) { const a = e / N * 6.283, c = (e + 1) / N * 6.283, R = .28; B.quad([x - .65, t + Math.sin(a) * R, z - .55 + Math.cos(a) * R], [x + .65, t + Math.sin(a) * R, z - .55 + Math.cos(a) * R], [x + .65, t + Math.sin(c) * R, z - .55 + Math.cos(c) * R], [x - .65, t + Math.sin(c) * R, z - .55 + Math.cos(c) * R], [0, Math.sin((a + c) / 2), Math.cos((a + c) / 2)], [.72, .72, .7], 0, 0, 0, 1.3, .2); } for (const e of [-1, 1]) B.quad([x + e * .65, t - .28, z - .83], [x + e * .65, t - .28, z - .27], [x + e * .65, t + .28, z - .27], [x + e * .65, t + .28, z - .83], [e, 0, 0], [.6, .6, .58], 0, 0, 0, .5, .5); bx(x, top, z - .55, 1.2, 1, .06, [.4, .41, .42], 0, 0); } }
    if (D.roof === 'tank' && flat && H > 15 && b.area > 110 && r < .55) { const [x, z] = at((r - .25) * 5, (hash(b.cx, 4) - .5) * 5); if (inn(x - 2, z - 2) && inn(x + 2, z + 2) && inn(x + 2, z - 2) && inn(x - 2, z + 2)) { const R = 1.5 + r, y = top + 2.6 + r * 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bx(x + i * R * .62, top, z + j * R * .62, .16, y - top, .16, [.05, .05, .055], 0, 0); bx(x, y - .15, z, R * 1.7, .15, R * 1.7, [.1, .07, .05], 0, 0); tube(B, x, y, z, R, R * .96, 3.1, [.2, .125, .075], 12, 0); tube(B, x, y + 3.1, z, R * 1.05, .02, 1.1, [.13, .1, .08], 12, 0); } }
    if ((D.roof === 'hvac' || D.roof === 'tank') && flat && b.area > 90) { const n = Math.min(7, 1 + b.area / 130 | 0); for (let i = 0; i < n; i++) { const e = Math.sqrt(b.area) * .36, [x, z] = at((hash(i, b.cx) - .5) * 2 * e, (hash(b.cz, i) - .5) * 2 * e), w = 1.2 + hash(i + 2, b.cz) * 1.8; if (!inn(x - 1.6, z - 1.6) || !inn(x + 1.6, z + 1.6)) continue; const h = .9 + hash(i, 7) * .9; bx(x, top + .15, z, w, h, 1.1, [.4, .405, .4]); tube(B, x, top + .15 + h, z, .42, .4, .1, [.06, .06, .065], 10); } }
    if (D.roof === 'chimney' && H > 4) { const y = b.par ? top : top + (id === 'paris' ? 2.6 : .2); let k = 0; for (let j = 0; j < b.n && k < (id === 'alps' ? 1 : 3); j++) { const q = (j + 1) % b.n, dx = b.p[q * 2] - b.p[j * 2], dz = b.p[q * 2 + 1] - b.p[j * 2 + 1], l = Math.hypot(dx, dz); if (l < 5 || l > 17 || hash(j, b.cx) < .35) continue; k++; const nx = dz / l * b.s, nz = -dx / l * b.s, w = id === 'alps' ? .8 : 1.3 + hash(j, b.cz) * 1.6, F = new Frame(B, (b.p[j * 2] + b.p[q * 2]) / 2 - dx / l * w / 2 - nx * 1.9, (b.p[j * 2 + 1] + b.p[q * 2 + 1]) / 2 - dz / l * w / 2 - nz * 1.9, dx / l, dz / l, nx, nz), h = id === 'alps' ? 2.4 : 1.9, c = id === 'paris' ? [.4, .33, .25] : id === 'alps' ? [.6, .57, .52] : [.24, .13, .085]; F.box(0, w, y - 1.4, y + h, 0, .62, c, 59); F.box(-.07, w + .07, y + h, y + h + .12, -.07, .69, [.4, .38, .34], 63); if (id !== 'alps') for (let u = .22; u < w - .1; u += .34) { const [x, , z] = F.p(u, 0, .31); tube(B, x, y + h + .1, z, .12, .1, .5, [.42, .17, .09], 6); } } }
    if ((id === 'telaviv' || id === 'rio' || id === 'jerusalem' || id === 'tokyo') && flat && r > .6) { const [x, z] = at(2, 1.5); if (inn(x, z)) { bx(x, top, z, .05, 3.2, .05, [.3, .3, .3], 0, 0); bx(x, top + 2.9, z, 1.3, .04, .04, [.3, .3, .3]); bx(x, top + 2.5, z, .9, .04, .04, [.3, .3, .3]); } }
  }
  cell(M, k, i, j, S) { const B = new Buf(), W = this.W, cs = this.cs = []; if (S === CS) { for (const b of W.near((i + .5) * CS, (j + .5) * CS)) { if (b.wt === undefined || b.mh) continue; for (let e = 0; e < b.n; e++) { const q = (e + 1) % b.n; if (Math.floor((b.p[e * 2] + b.p[q * 2]) / 2 / CS) === i && Math.floor((b.p[e * 2 + 1] + b.p[q * 2 + 1]) / 2 / CS) === j) this.wall(B, b, e); } } }
    else for (const b of this.by.get(k) || []) this.roof(B, b); const m = B.mesh(this.mat, this.dm); if (m) this.g.add(m); M.set(k, { m, cs, x: (i + .5) * S, z: (j + .5) * S }); }
  drop(c) { if (c.m) { c.m.removeFromParent(); c.m.geometry.dispose(); } for (const s of c.cs) { s.dead = 1; this.free.push(s.i); const i = this.used.indexOf(s); if (i >= 0) this.used.splice(i, 1); } }
  update(x, z, alt) {
    if (!this.R) return; const W = this.W; this.g.visible = alt < 1400; if (!this.g.visible) return; if (!this.by) { this.by = new Map(); for (const b of W.B) { if (b.mh) continue; const k = Math.floor(b.cx / RS) * 65536 + Math.floor(b.cz / RS); let a = this.by.get(k); if (!a) this.by.set(k, a = []); a.push(b); } }
    const near = alt < 220, first = !this.Bm.size; if (!this.at || Math.hypot(this.at[0] - x, this.at[1] - z) > 9 || this.at[2] !== near) { this.at = [x, z, near]; this.q.length = 0;
      for (const [M, S, R] of [[this.A, CS, near ? this.R : 0], [this.Bm, RS, this.R * 3]]) { const n = Math.ceil(R / S), cx = Math.floor(x / S), cz = Math.floor(z / S); for (const [k, c] of M) if (Math.hypot(c.x - x, c.z - z) > (R || -99) + S * 1.3) { this.drop(c); M.delete(k); } if (R) for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = cx + i, b = cz + j, d = Math.hypot((a + .5) * S - x, (b + .5) * S - z); if (d > R + S * .5) continue; const k = a * 65536 + b; if (!M.has(k)) this.q.push([d * (S === RS ? .5 : 1), M, k, a, b, S]); } } this.q.sort((a, b) => a[0] - b[0]); }
    const t = performance.now(), lim = first ? 1e4 : 2.5; while (this.q.length && performance.now() - t < lim) { const [, M, k, a, b, S] = this.q.shift(); this.cell(M, k, a, b, S); } this.paint(first ? 200 : 2);
  }
  dispose() { this.g.traverse(o => o.geometry?.dispose()); this.g.removeFromParent(); this.mat?.dispose(); this.atlas?.dispose(); this.pt?.dispose(); }
}
const _v = new T.Vector2();
