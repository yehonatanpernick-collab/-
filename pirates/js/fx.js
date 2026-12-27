// Effects: lit volumetric-looking particles, wakes, debris, rain, lightning, cannonballs.
import * as THREE from 'three';
const MAXP = 1500, MAXW = 900, MAXD = 140, MAXB = 90;
const rnd = (a = 1, b) => b === undefined ? (Math.random() - .5) * 2 * a : a + Math.random() * (b - a);

export class FX {
  constructor(renderer, scene, q, ocean, tex) {
    this.r = renderer; this.scene = scene; this.q = q; this.ocean = ocean; this.wind = new THREE.Vector3(1.6, 0, 1.1);
    // --- particles
    this.p = []; const g = this.pg = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a0 = at('a0', 4); this.a1 = at('a1', 4); this.a2 = at('a2', 4); g.instanceCount = 0;
    this.pu = { nz: { value: ocean.foamTex }, sunDir: ocean.u.sunDir, sunCol: ocean.u.sunCol, amb: ocean.u.amb, fogC: { value: scene.fog.color }, fogD: ocean.u.fogD };
    this.pm = new THREE.Mesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.pu, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      vertexShader: `in vec4 a0,a1,a2; out vec2 q; out vec4 c; out vec3 m; out float vd; void main(){ q=position.xy; c=a1; m=a2.yzw; float s=sin(a2.x),k=cos(a2.x); vec2 r=mat2(k,s,-s,k)*q; vec4 v=viewMatrix*vec4(a0.xyz,1.); v.xy+=r*a0.w; vd=-v.z; q=position.xy; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `precision highp float; in vec2 q; in vec4 c; in vec3 m; in float vd; out vec4 o; uniform sampler2D nz; uniform vec3 sunDir,sunCol,amb,fogC; uniform float fogD;
      void main(){ float r=length(q); if(r>1.) discard; vec2 u=q*.13+m.x; float n=texture(nz,u).g, n2=texture(nz,q*.31+m.x*3.7+m.z*.1).g; float b=(n*.6+n2*.55); 
        float a; vec3 col;
        if(m.y>1.5){ a=smoothstep(1.,.0,r); a*=a; col=c.rgb; o=vec4(col*a*c.a,0.); return; }      // glow / spark
        if(m.y>.5){ float d=smoothstep(1.,.15,r+(.62-b)*1.35); col=mix(vec3(1.,.12,.01),vec3(1.,.72,.28),smoothstep(.35,1.,d))*c.rgb; o=vec4(col*d*c.a*3.2,d*c.a*.25); return; } // fire
        a=smoothstep(1.,.25,r+(.60-b)*1.25)*c.a; 
        vec3 N=normalize(vec3(q+ (vec2(n,n2)-.5)*1.6,sqrt(max(0.,1.-r*r))+.25)); vec3 L=(viewMatrix*vec4(sunDir,0.)).xyz; float l=dot(N,L)*.5+.5; float th=pow(max(0.,-L.z),4.)*.6*(1.-a);
        col=c.rgb*(amb*1.0+sunCol*(l*l*.42+th)); float f=1.-exp(-pow(vd*fogD,1.35)); col=mix(col,fogC,f); a*=smoothstep(.4,3.,vd); o=vec4(col*a,a); }`,
    })); this.pm.frustumCulled = false; this.pm.renderOrder = 10; scene.add(this.pm);
    // --- wake map (top-down)
    this.wrt = new THREE.WebGLRenderTarget(q.wakeRes, q.wakeRes, { minFilter: THREE.LinearFilter, depthBuffer: false }); this.wS = 460;
    this.ws = new THREE.Scene(); this.wc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const wg = this.wg = new THREE.InstancedBufferGeometry(); wg.setAttribute('position', g.attributes.position.clone()); wg.setIndex([0, 1, 2, 0, 2, 3]);
    const wa = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXW * 4), 4); a.setUsage(THREE.DynamicDrawUsage); wg.setAttribute(n, a); return a; }; this.w0 = wa('a0'); this.w1 = wa('a1');
    this.wu = { C: { value: new THREE.Vector2() }, S: { value: this.wS }, nz: { value: ocean.foamTex } };
    const wm = new THREE.Mesh(wg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.wu, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.MaxEquation,
      vertexShader: `in vec4 a0,a1; out vec2 q; out vec3 m; uniform vec2 C; uniform float S; void main(){ q=position.xy; m=a1.yzw; float s=sin(a1.x),c=cos(a1.x); vec2 l=q*a0.zw; vec2 w=a0.xy+vec2(c*l.x+s*l.y,-s*l.x+c*l.y); vec2 n=(w-C)/S*2.; gl_Position=vec4(n,0.,1.); }`,
      fragmentShader: `precision highp float; in vec2 q; in vec3 m; out vec4 o; uniform sampler2D nz; void main(){ if(m.z>.5){ float w=1.-pow(abs(q.y),2.6); float e=smoothstep(1.,.72,abs(q.x)/max(w,.01)); o=vec4(0.,e*step(abs(q.y),1.),0.,1.); return; } float r=length(q); float n=texture(nz,q*.11+m.y).g; o=vec4(smoothstep(1.,.1,r+(.5-n)*.5)*m.x,0.,0.,1.); }` }));
    wm.frustumCulled = false; this.ws.add(wm); this.wakes = []; ocean.u.wake.value = this.wrt.texture; ocean.u.wakeS.value = this.wS;
    // --- cannonballs
    this.balls = []; this.bm = new THREE.InstancedMesh(new THREE.SphereGeometry(.21, 12, 8), new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: .55, metalness: .8 }), MAXB); this.bm.frustumCulled = false; this.bm.count = 0; scene.add(this.bm);
    // --- debris planks
    this.deb = []; this.dm = new THREE.InstancedMesh(new THREE.BoxGeometry(.34, .1, 2.1), new THREE.MeshStandardMaterial({ map: tex.planks_d, color: 0x8a6a4c, roughness: .9 }), MAXD); this.dm.frustumCulled = false; this.dm.count = 0; this.dm.castShadow = true; scene.add(this.dm);
    // --- rain
    const n = 4200, rp = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); rp.set([x, y, z, x, y, z + 2], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); this.ru = { t: { value: 0 }, c: { value: new THREE.Vector3() }, k: { value: 0 } };
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: this.ru, transparent: true, depthWrite: false, vertexShader: `uniform float t; uniform vec3 c; varying float a; void main(){ float e=step(1.5,position.z); vec3 p=position; p.z-=e*2.; vec3 B=vec3(56.,34.,56.); vec3 v=vec3(9.,-38.,6.); vec3 w=p*B+v*t*(1.+p.x*.25); w=mod(w-c+B*.5,B)-B*.5+c; w-=v*.022*e; a=mix(.22,.02,e); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `uniform float k; varying float a; void main(){ gl_FragColor=vec4(vec3(.62,.70,.78),a*k); }` })); this.rain.frustumCulled = false; this.rain.renderOrder = 12; this.rain.visible = false; rg.setDrawRange(0, q.rain * 2); scene.add(this.rain);
    // --- lightning
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(18, 22, 34), side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.bolt.visible = false; this.bolt.frustumCulled = false; this.bolt.renderOrder = -50; scene.add(this.bolt); this.boltT = 0;
    this.M = new THREE.Matrix4(); this.V = new THREE.Vector3(); this.Q = new THREE.Quaternion(); this.S = new THREE.Vector3(1, 1, 1); this.ambient = [];
  }

  applyQuality() { this.wrt.setSize(this.q.wakeRes, this.q.wakeRes); this.rain.geometry.setDrawRange(0, this.q.rain * 2); }

  // k: 0 smoke/spray · 1 fire · 2 glow
  add(o) { if (this.p.length >= MAXP) this.p.shift(); this.p.push(Object.assign({ vx: 0, vy: 0, vz: 0, s0: 1, s1: 3, a: 1, life: 2, t: 0, g: 0, drag: .5, r: 1, gC: 1, b: 1, k: 0, rot: Math.random() * 6.28, vr: rnd(.35), seed: Math.random() * 9, wind: 0, fin: .08 }, o)); }
  muzzle(p, d) {
    this.add({ x: p.x + d.x, y: p.y, z: p.z + d.z, vx: d.x * 5, vy: .5, vz: d.z * 5, s0: 1.7, s1: 3, a: 1.6, life: .11, k: 1, r: 4, gC: 3.2, b: 2.2, fin: .01 });
    this.add({ x: p.x + d.x, y: p.y, z: p.z + d.z, s0: 2.4, s1: 3.8, a: .8, life: .12, k: 2, r: 5, gC: 2.7, b: 1, fin: .01 });
    const n = this.q.fxN; for (let i = 0; i < 9 * n; i++) { const v = rnd(3, 21), l = .9 + Math.random() * .12; this.add({ x: p.x + d.x * .6, y: p.y, z: p.z + d.z * .6, vx: d.x * v * l + rnd(1.6), vy: rnd(1.1) + .7, vz: d.z * v * l + rnd(1.6), s0: rnd(.5, .9), s1: rnd(3.2, 6.4), a: rnd(.5, .85), life: rnd(2.6, 6), drag: 2.3, r: .84, gC: .82, b: .79, wind: 1, fin: .02 }); }
    for (let i = 0; i < 5; i++) this.add({ x: p.x, y: p.y, z: p.z, vx: d.x * rnd(12, 30) + rnd(4), vy: rnd(4), vz: d.z * rnd(12, 30) + rnd(4), s0: .12, s1: .04, a: 1, life: rnd(.2, .6), k: 2, r: 18, gC: 8, b: 2, g: 9 });
  }
  splash(x, z, pow = 1) {
    const y = this.ocean.height(x, z), n = this.q.fxN;
    for (let i = 0; i < 13 * n; i++) { const a = Math.random() * 6.28, h = rnd(4, 17) * pow, o = rnd(.2, 2.2) * pow; this.add({ x: x + Math.cos(a) * .4, y: y + .2, z: z + Math.sin(a) * .4, vx: Math.cos(a) * o, vy: h, vz: Math.sin(a) * o, s0: .45 * pow, s1: rnd(1.3, 2.6) * pow, a: .85, life: rnd(.9, 2.1), g: 11, drag: .35, r: .95, gC: .98, b: 1, wind: .25, fin: .03 }); }
    for (let i = 0; i < 4 * n; i++) this.add({ x: x + rnd(1), y: y + 1, z: z + rnd(1), vx: rnd(1.5), vy: rnd(1, 3), vz: rnd(1.5), s0: 1.5, s1: 5 * pow, a: .28, life: rnd(1.5, 3), drag: 1, r: .92, gC: .96, b: 1, wind: 1 });
    this.wake(x, z, 1.4 * pow, 7 * pow, .95, 5);
  }
  impact(p, big = 1) {
    this.add({ x: p.x, y: p.y, z: p.z, s0: 3 * big, s1: 6 * big, a: 1, life: .16, k: 2, r: 8, gC: 4, b: 1.4, fin: .01 });
    for (let i = 0; i < 6 * this.q.fxN * big; i++) this.add({ x: p.x, y: p.y, z: p.z, vx: rnd(4), vy: rnd(1, 5), vz: rnd(4), s0: .8, s1: rnd(2.5, 5) * big, a: .7, life: rnd(1, 2.8), drag: 2, r: .34, gC: .29, b: .25, wind: 1, fin: .02 });
    for (let i = 0; i < 6 * big; i++) this.debris(p);
    for (let i = 0; i < 7 * big; i++) this.add({ x: p.x, y: p.y, z: p.z, vx: rnd(11), vy: rnd(1, 11), vz: rnd(11), s0: .13, s1: .03, a: 1, life: rnd(.4, 1.1), k: 2, r: 14, gC: 6, b: 1.4, g: 10 });
  }
  explode(p) { this.impact(p, 2.4); for (let i = 0; i < 16 * this.q.fxN; i++) this.add({ x: p.x + rnd(2), y: p.y + rnd(1), z: p.z + rnd(2), vx: rnd(6), vy: rnd(2, 10), vz: rnd(6), s0: 1.4, s1: rnd(4, 8), a: 1, life: rnd(.4, 1.1), drag: 2, k: 1, r: 2.6, gC: 2, b: 1.4, fin: .02 }); for (let i = 0; i < 14 * this.q.fxN; i++) this.add({ x: p.x + rnd(3), y: p.y + 1, z: p.z + rnd(3), vx: rnd(4), vy: rnd(3, 9), vz: rnd(4), s0: 2, s1: rnd(7, 13), a: .75, life: rnd(3, 7), drag: .9, r: .12, gC: .11, b: .1, wind: 1 }); }
  fire(p, s = 1, dt = .016) {
    if (Math.random() < dt * 20) this.add({ x: p.x + rnd(.6 * s), y: p.y, z: p.z + rnd(.6 * s), vx: rnd(.5), vy: rnd(1.6, 4) * s, vz: rnd(.5), s0: .55 * s, s1: rnd(.9, 1.7) * s, a: .9, life: rnd(.45, 1), k: 1, r: 1.6, gC: 1.3, b: 1, wind: .6 });
    if (Math.random() < dt * 5 * this.q.fxN) this.add({ x: p.x, y: p.y + 1.4 * s, z: p.z, vx: rnd(.4), vy: rnd(2.2, 4.2), vz: rnd(.4), s0: .8 * s, s1: rnd(5, 9) * s, a: .5, life: rnd(4, 7.5), drag: .3, r: .13, gC: .12, b: .115, wind: 1.3, fin: .12 });
  }
  torch(p, dt) { if (Math.random() < dt * 14) this.add({ x: p.x + rnd(.08), y: p.y, z: p.z + rnd(.08), vy: rnd(.7, 1.5), s0: .22, s1: .12, a: .8, life: .5, k: 1, r: 1.4, gC: 1.1, b: .8, wind: .3 }); }
  spray(x, y, z, vx, vz, s) { this.add({ x, y, z, vx: vx + rnd(1.4), vy: rnd(1.5, 5) * s, vz: vz + rnd(1.4), s0: .3, s1: rnd(.9, 2.2) * s, a: .42, life: rnd(.6, 1.3), g: 9, drag: .5, r: .95, gC: .98, b: 1, fin: .05, wind: .3 }); }
  debris(p) { if (this.deb.length >= MAXD) this.deb.shift(); this.deb.push({ x: p.x, y: p.y, z: p.z, vx: rnd(8), vy: rnd(3, 11), vz: rnd(8), e: new THREE.Euler(rnd(3), rnd(3), rnd(3)), w: [rnd(6), rnd(6), rnd(6)], s: rnd(.35, 1.2), t: rnd(12, 26), fl: false }); }
  wake(x, z, s0, s1, a, life, rot = 0) { if (this.wakes.length > MAXW - 40) this.wakes.shift(); this.wakes.push({ x, z, s0, s1, a, life, t: 0, seed: Math.random(), rot }); }
  ball(o) { if (this.balls.length < MAXB) this.balls.push(o); }

  strike(cam) {
    const a = Math.random() * 6.28, d = 1600 + Math.random() * 1500, x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d, v = [], seg = (x0, y0, z0, x1, y1, z1, w) => { const px = -Math.sin(a) * w, pz = Math.cos(a) * w; v.push(x0 - px, y0, z0 - pz, x0 + px, y0, z0 + pz, x1 + px, y1, z1 + pz, x0 - px, y0, z0 - pz, x1 + px, y1, z1 + pz, x1 - px, y1, z1 - pz); };
    const walk = (cx, y, cz, w, dn) => { while (y > 0 && w > .5) { const s = rnd(26), ny = y - rnd(18, 44), nx = cx - Math.sin(a) * s, nz = cz + Math.cos(a) * s; seg(cx, y, cz, nx, ny, nz, w); if (dn && Math.random() < .2) { let bx = nx, by = ny, bz = nz, bw = w * .45; const dir = Math.sign(rnd(1)); for (let i = 0; i < 8; i++) { const s2 = dir * rnd(8, 40), q = by - rnd(8, 30); seg(bx, by, bz, bx - Math.sin(a) * s2, q, bz + Math.cos(a) * s2, bw); bx -= Math.sin(a) * s2; bz += Math.cos(a) * s2; by = q; bw *= .85; } } cx = nx; y = ny; cz = nz; } }; walk(x, 760, z, 2.8, true);
    this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry(); this.bolt.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); this.bolt.visible = true; this.boltT = .34; return d;
  }

  update(dt, cam, hulls, rain) {
    const W = this.wind, cp = cam.position, P = this.p;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; } const d = Math.exp(-p.drag * dt), wk = p.wind * (1 - d) + p.wind * dt * .15; p.vx = p.vx * d + W.x * wk; p.vz = p.vz * d + W.z * wk; p.vy = p.vy * (p.g ? 1 : d) - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; if (p.g && p.y < -1.5) p.t = p.life; p.d = (p.x - cp.x) ** 2 + (p.y - cp.y) ** 2 + (p.z - cp.z) ** 2; }
    P.sort((a, b) => b.d - a.d);
    const A = this.a0.array, B = this.a1.array, C = this.a2.array; let i = 0;
    for (const p of P) { const t = p.t / p.life, j = i * 4, e = 1 - (1 - t) * (1 - t); A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = p.s0 + (p.s1 - p.s0) * e; B[j] = p.r; B[j + 1] = p.gC; B[j + 2] = p.b; B[j + 3] = p.a * Math.min(1, t / p.fin) * Math.pow(1 - t, p.k === 0 ? 1.3 : .8); C[j] = p.rot; C[j + 1] = p.seed; C[j + 2] = p.k; C[j + 3] = p.t; i++; }
    this.pg.instanceCount = i; this.pm.visible = i > 0; for (const a of [this.a0, this.a1, this.a2]) { a.clearUpdateRanges(); a.addUpdateRange(0, i * 4); a.needsUpdate = true; }
    // debris
    const D = this.deb; for (let k = D.length - 1; k >= 0; k--) { const b = D[k]; b.t -= dt; if (b.t < 0) { D.splice(k, 1); continue; } if (!b.fl) { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.e.x += b.w[0] * dt; b.e.y += b.w[1] * dt; if (b.y < .2) { b.fl = true; b.e.x = rnd(.1); b.e.z = rnd(.1); } } else { b.fy = b.fy === undefined ? b.y : b.fy; if ((this.fr + k) % 3 === 0) b.ty = this.ocean.height(b.x, b.z); b.y += ((b.ty || 0) - b.y) * Math.min(1, dt * 6); b.x += W.x * dt * .15; b.z += W.z * dt * .15; if (b.t < 3) b.y -= (3 - b.t) * .25; } }
    this.fr = (this.fr || 0) + 1; D.forEach((b, k) => { this.Q.setFromEuler(b.e); this.M.compose(this.V.set(b.x, b.y, b.z), this.Q, this.S.setScalar(b.s)); this.dm.setMatrixAt(k, this.M); }); this.dm.count = D.length; this.dm.instanceMatrix.needsUpdate = true;
    this.Q.identity(); this.balls.forEach((b, k) => { this.M.compose(this.V.set(b.x, b.y, b.z), this.Q, this.S.setScalar(b.s || 1)); this.bm.setMatrixAt(k, this.M); }); this.bm.count = this.balls.length; this.bm.instanceMatrix.needsUpdate = true;
    // wake map
    const tx = this.wS / this.q.wakeRes, cx = Math.round(cp.x / tx) * tx, cz = Math.round(cp.z / tx) * tx; this.wu.C.value.set(cx, cz); this.ocean.u.wakeC.value.set(cx, cz);
    const a = this.w0.array, c = this.w1.array; let n = 0; const wk = this.wakes; for (let k = wk.length - 1; k >= 0; k--) { const w = wk[k]; w.t += dt; if (w.t > w.life) { wk.splice(k, 1); } }
    for (const w of wk) { if (Math.abs(w.x - cx) > 250 || Math.abs(w.z - cz) > 250) continue; const t = w.t / w.life, s = w.s0 + (w.s1 - w.s0) * Math.sqrt(t), j = n * 4; a[j] = w.x; a[j + 1] = w.z; a[j + 2] = a[j + 3] = s; c[j] = w.rot; c[j + 1] = w.a * Math.pow(1 - t, 1.2); c[j + 2] = w.seed; c[j + 3] = 0; n++; }
    for (const h of hulls) { if (n >= MAXW) break; const j = n * 4; a[j] = h.x; a[j + 1] = h.z; a[j + 2] = h.w; a[j + 3] = h.l; c[j] = h.h; c[j + 1] = 0; c[j + 2] = 0; c[j + 3] = 1; n++; }
    this.wg.instanceCount = n; this.w0.needsUpdate = this.w1.needsUpdate = true;
    const o = this.r.getRenderTarget(); this.r.getClearColor(this.cc ||= new THREE.Color()); const ca = this.r.getClearAlpha(); this.r.setClearColor(0, 0); this.r.setRenderTarget(this.wrt); this.r.clear(); this.r.render(this.ws, this.wc); this.r.setRenderTarget(o); this.r.setClearColor(this.cc, ca);
    // weather
    this.rain.visible = rain > .02; this.ru.k.value = rain; this.ru.t.value = (this.ru.t.value + dt) % 600; this.ru.c.value.copy(cp);
    if (this.boltT > 0) { this.boltT -= dt; this.bolt.visible = this.boltT > 0 && Math.random() > .25; }
  }
}
