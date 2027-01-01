// Street furniture around the player: lamp posts, parked cars, benches, bins and signs. Everything is instanced and placed from the real road network.
import * as T from 'three';
import { contacts } from './contact.js';
import { KERB } from './ground.js';
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const PAINT = [0xf2f2f0, 0xe4e4e0, 0x1b1c1f, 0x26282b, 0x8d9297, 0xb4b8bb, 0x6d1216, 0x1f3a63, 0xd8d6cf, 0x3c4146, 0x2d4a3a, 0x9a7b4f];

function merge(parts) { // [geometry, rgb, glow]
  const P = [], N = [], C = [], I = []; let v = 0;
  for (const [g, c, e = 0] of parts) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...c, e); } for (const i of g.index.array) I.push(i + v); v += p.count; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('vc', new T.Float32BufferAttribute(C, 4)); g.setIndex(I); return g;
}
const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), cyl = (a, b, h, x, y, z, s = 8) => new T.CylinderGeometry(a, b, h, s).translate(x, y, z);
const STEEL = [.09, .1, .11], GREY = [.34, .35, .36];
const KINDS = {
  lamp: () => merge([[cyl(.055, .095, 7.6, 0, 3.8, 0), STEEL], [cyl(.14, .16, .7, 0, .35, 0), STEEL], [new T.CylinderGeometry(.04, .05, 1.9, 6).rotateZ(1.42).translate(-.9, 7.68, 0), STEEL], [box(.72, .09, .24, -1.95, 7.82, 0), STEEL], [box(.56, .03, .17, -1.97, 7.765, 0), [1, .95, .85], 1]]),
  bench: () => merge([[box(1.7, .05, .14, 0, .46, -.17), [.3, .17, .08]], [box(1.7, .05, .14, 0, .46, 0), [.3, .17, .08]], [box(1.7, .05, .14, 0, .46, .17), [.3, .17, .08]], [box(1.7, .13, .04, 0, .72, .27), [.3, .17, .08]], [box(1.7, .13, .04, 0, .9, .31), [.3, .17, .08]], [box(.05, .46, .44, -.7, .23, .03), STEEL], [box(.05, .46, .44, .7, .23, .03), STEEL]]),
  bin: () => merge([[cyl(.24, .2, .85, 0, .5, 0, 12), [.07, .12, .1]], [cyl(.27, .27, .06, 0, .95, 0, 12), GREY]]),
  sign: () => merge([[cyl(.03, .03, 2.7, 0, 1.35, 0, 6), GREY], [new T.CylinderGeometry(.3, .3, .025, 24).rotateX(Math.PI / 2).translate(0, 2.55, .05), [.75, .75, .74]], [new T.TorusGeometry(.28, .035, 6, 24).translate(0, 2.55, .065), [.55, .03, .03]]]),
};
function material(paint) {
  const m = new T.MeshStandardMaterial({ roughness: paint ? .3 : .55, metalness: paint ? .25 : .2 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 vc;varying vec4 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=vc;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC;').replace('#include <color_fragment>', paint ? 'vec3 pc=diffuseColor.rgb;\n#ifdef USE_COLOR\npc*=vColor;\n#endif\ndiffuseColor.rgb=vC.a>.9?pc:vC.rgb;' : 'diffuseColor.rgb=vC.rgb;')
      .replace('#include <emissivemap_fragment>', paint ? '' : 'totalEmissiveRadiance+=vC.rgb*vC.a*atmNight.x*7.;');
  };
  m.customProgramCacheKey = () => 'street' + paint; return m;
}

export class Street {
  constructor(w, scene, k) { this.w = w; this.k = k; this.g = new T.Group(); scene.add(this.g); this.m = {}; this.R = 240; if (!k) return;
    const mat = material(0); for (const [n, f] of Object.entries(KINDS)) this.add(n, f(), mat, Math.round({ lamp: 260, bench: 60, bin: 80, sign: 60 }[n] * k)); }
  add(n, geo, mat, N) { const m = new T.InstancedMesh(geo, mat, N); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.m[n] = m; this.g.add(m); return m; }
  cars(geo) { if (!this.k || this.m.car) return; const m = this.add('car', geo, material(1), Math.round(80 * this.k)); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); this.cs = contacts(m.instanceMatrix.count); this.g.add(this.cs); this.at = null; }
  update(x, z, alt) {
    if (!this.k) return; this.g.visible = alt < 500; if (!this.g.visible || (this.at && Math.hypot(this.at[0] - x, this.at[1] - z) < 45)) return; this.at = [x, z];
    const w = this.w, R = this.R, CS = 48, q = Math.ceil(R / CS), cx = Math.floor(x / CS), cz = Math.floor(z / CS), seen = new Set(), put = { lamp: [], bench: [], bin: [], sign: [], car: [] }, side = w.def.left ? -1 : 1, city = w.id !== 'canyon' && w.id !== 'alps';
    for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) { const L = w.rcell.get((cx + a) * 65536 + cz + b); if (L) for (let i = 0; i < L.length; i += 2) seen.add(L[i]); }
    for (const ri of seen) { const r = w.roads[ri]; if (r.c < 2 || r.c > 6) continue; const hw = r.w / 2, p = r.p; let u = 0;
      const clear = (X, Z, m) => { const n = w.nearRoad(X, Z, 20, 6); return !(n && n.road !== r && n.d < n.road.w / 2 + m); };
      for (let j = 0; j < r.n - 1; j++) { const ax = p[j * 2], az = p[j * 2 + 1], dx0 = p[j * 2 + 2] - ax, dz0 = p[j * 2 + 3] - az, l = Math.hypot(dx0, dz0) || 1, dx = dx0 / l, dz = dz0 / l;
        const at = (s, o) => [ax + dx * s - dz * o, az + dz * s + dx * o];
        const near = (X, Z) => { const d = Math.hypot(X - x, Z - z); return d < R ? d : 0; };
        for (let k = Math.ceil((u - 17) / 34); ; k++) { const s = k * 34 + 17 - u; if (s > l) break; if (s < 0 || u + s < 6 || u + s > r.len - 6) continue; const sd = (k & 1) ? 1 : -1, both = r.c < 4; for (const S of both ? [1, -1] : [sd]) { const [X, Z] = at(s, S * (hw + .7)), d = near(X, Z); if (d && city && clear(X, Z, .6) && !w.hit(X, w.height(X, Z) + 3, Z)) put.lamp.push([d, X, Z, Math.atan2(-dz, dx) + (S > 0 ? 0 : Math.PI), .12]); } }
        for (let k = Math.ceil(u / 6.1); ; k++) { const s = k * 6.1 - u; if (s > l) break; if (s < 0 || u + s < 15 || u + s > r.len - 15) continue;
          for (const S of [1, -1]) { const h = hash(ri + k * 1.7, S * 3.1); if (city && r.c > 3 && hw > 2.6 && h < (r.c > 4 ? .5 : .3)) { const [X, Z] = at(s, S * (hw - .15 + (h * 17 % 1) * .12)), d = near(X, Z); if (d && clear(X, Z, 3)) put.car.push([d, X, Z, Math.atan2(-dx, -dz) + (S * side > 0 ? 0 : Math.PI) + (h * 91 % 1 - .5) * .05, 1, h]); }
            else if (city && h > .93) { const t = h * 313 % 1, kd = t < .35 ? 'bench' : t < .75 ? 'bin' : 'sign', [X, Z] = at(s, S * (hw + (kd === 'bench' ? 1.9 : .75))), d = near(X, Z); if (d && clear(X, Z, 1) && !w.hit(X, w.height(X, Z) + 1, Z)) put[kd].push([d, X, Z, kd === 'sign' ? Math.atan2(-dx, -dz) + (S * side > 0 ? 0 : Math.PI) : Math.atan2(-dz, dx) + (S > 0 ? Math.PI / 2 : -Math.PI / 2), kd === 'bench' ? .4 : .15]); } } }
        u += l; } }
    const M = new T.Matrix4(), Q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1), col = new T.Color(); w.props = new Map();
    const solid = (X, Z, r, y) => { const k = Math.floor(X / 12) * 65536 + Math.floor(Z / 12); let l = w.props.get(k); if (!l) w.props.set(k, l = []); l.push([X, Z, r, y]); };
    for (const [n, L] of Object.entries(put)) { const m = this.m[n]; if (!m) continue; L.sort((a, b) => a[0] - b[0]); const N = Math.min(L.length, m.instanceMatrix.count);
      for (let i = 0; i < N; i++) { const [, X, Z, yaw, rad, h] = L[i], y = w.height(X, Z) + (n === 'car' ? 0 : KERB); let pitch = 0; if (n === 'car') { const fx = -Math.sin(yaw) * 1.4, fz = -Math.cos(yaw) * 1.4; pitch = Math.atan2(w.height(X + fx, Z + fz) - w.height(X - fx, Z - fz), 2.8); m.setColorAt(i, col.set(PAINT[h * 977 % 1 * PAINT.length | 0])); for (const s of [-.95, 0, .95]) solid(X + fx * s, Z + fz * s, .92, y); } else solid(X, Z, rad, y); M.compose(v.set(X, y, Z), Q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ')), one); m.setMatrixAt(i, M); if (n === 'car') this.cs.setMatrixAt(i, M.scale(v.set(2, 1, 4.7))); }
      m.count = N; if (n === 'car') { this.cs.count = N; this.cs.instanceMatrix.needsUpdate = true; } m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  dispose() { this.g.removeFromParent(); this.cs?.dispose(); for (const m of Object.values(this.m)) m.geometry !== this.shared && m.geometry.dispose(); if (this.w) this.w.props = null; }
}
