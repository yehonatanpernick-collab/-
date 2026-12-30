// Birds high over the hunt: eagles along the ridges, vultures circling over the canyons, a line of white egrets over the rain forest.
import * as T from 'three';
import { U, COMMON, FOG, clamp } from './world.js';

const KINDS = {
  // n: how many. size: half the span of the wings. high: metres above the cat. r: width of their circles. v: speed. flap: how much of the time the wings beat
  cold: { n: 6, size: 1.34, high: [15, 32], r: [18, 44], v: 10, flap: .30, rate: 9, top: [.085, .058, .036], under: [.10, .080, .060], tip: .45 },
  dry: { n: 9, size: 1.32, high: [15, 38], r: [14, 40], v: 9.5, flap: .16, rate: 8, top: [.27, .20, .125], under: [.20, .150, .100], tip: .22 },
  jungle: { n: 11, size: .74, high: [33, 38], r: [120, 120], v: 10.5, flap: 1, rate: 15, line: true, top: [.86, .86, .82], under: [.74, .75, .72], tip: 1 },
};
// one bird, head towards +z, wings one unit to each side; w tells how far out on the wing a point lies
function shape() {
  const p = [], w = [], n = [], tri = (...a) => { for (const [x, y, z, k = 0, nx = 0, ny = 1, nz = 0] of a) { p.push(x, y, z); w.push(k); n.push(nx, ny, nz); } };
  const st = [[.04, .15, -.13], [.24, .21, -.14], [.46, .235, -.125], [.68, .165, -.13], [.86, .075, -.12], [1, -.05, -.10]];  // out, front edge, back edge
  for (const s of [-1, 1]) for (let i = 0; i + 1 < st.length; i++) { const [a, f, b] = st[i], [c, g, h] = st[i + 1], A = [a * s, 0, f, a * s], B = [a * s, 0, b, a * s], C = [c * s, 0, g, c * s], D = [c * s, 0, h, c * s]; if (s > 0) tri(A, B, C, C, B, D); else tri(A, C, B, C, D, B); }
  tri([-.045, 0, -.24], [.045, 0, -.24], [-.13, 0, -.50], [.045, 0, -.24], [.13, 0, -.50], [-.13, 0, -.50]);  // tail
  const ring = [[.47, .006], [.40, .040], [.31, .046], [.20, .070], [.02, .082], [-.14, .062], [-.28, .022]], K = 6;  // beak, head, neck, chest, belly
  for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < K; k++) { const q = (j, m) => { const a = m / K * 6.2832, [z, r] = ring[j]; return [Math.cos(a) * r, Math.sin(a) * r * .9, z, 0, Math.cos(a), Math.sin(a), 0]; }; tri(q(i, k), q(i + 1, k), q(i, k + 1), q(i, k + 1), q(i + 1, k), q(i + 1, k + 1)); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('aW', new T.Float32BufferAttribute(w, 1)); return g;
}
export class Birds {
  constructor(max = 12) {
    this.g = shape(); this.a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.g.setAttribute('aA', this.a); this.g.setAttribute('aB', this.b); this.g.instanceCount = 0;
    this.u = { ...U, uHome: { value: new T.Vector3() }, uKind: { value: new T.Vector4() }, uTop: { value: new T.Vector3() }, uUnder: { value: new T.Vector3() }, uTip: { value: 1 } };  // uKind: speed, share of beating, beats, line
    this.mesh = new T.Mesh(this.g, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: this.u, vertexShader: COMMON + `attribute vec4 aA,aB;attribute float aW;uniform vec3 uHome;uniform vec4 uKind;varying vec3 vWP,vN;varying float vW;
void main(){ // aA: middle of the circle x,z, height, phase. aB: radius, direction, size, place behind the leader
 float R=aB.x,a=aA.w+aB.y*(uTime*uKind.x-aB.w)/R;vec3 f=vec3(-sin(a),0.,cos(a))*aB.y,u=vec3(0.,1.,0.),c=uHome+vec3(aA.x+cos(a)*R,aA.z+sin(uTime*.21+aA.w*3.)*1.6,aA.y+sin(a)*R);
 float bank=uKind.w>.5?.05:.34;vec3 s=cross(u,f);vec3 o=vec3(cos(a),0.,sin(a));u=normalize(u-o*bank);s=cross(u,f);
 float t=uTime+aA.w*7.,beat=uKind.w>.5?1.:smoothstep(1.-uKind.y*2.,1.-uKind.y*2.+.25,sin(t*.42)),w=t*uKind.z*(1.+.08*sin(aA.w*9.)),x=abs(aW);
 float y=x*.13+beat*(min(x,.46)*sin(w)*.75+max(x-.46,0.)*sin(w-.85)*1.05);vec3 p=position;p.x*=1.-.10*beat*abs(sin(w));p.y+=y;p.y+=beat*-.05*sin(w)*(1.-x);
 float tl=(beat*cos(w)*.35)*step(.001,x)*sign(aW);vec3 n=normalize(normal+vec3(-tl-.13*sign(aW)*step(.001,x),0.,0.));vN=s*n.x+u*n.y+f*n.z;vW=x;
 vec3 q=c+(s*p.x+u*p.y+f*p.z)*aB.z*(1.-uStorm);vWP=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`, fragmentShader: COMMON + 'uniform vec3 uTop,uUnder;uniform float uTip;varying vec3 vWP,vN;varying float vW;' + FOG + `
void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vWP);if(dot(n,v)<0.)n=-n;float up=step(0.,n.y);
 vec3 c=mix(uUnder,uTop,up)*mix(1.,uTip,smoothstep(.55,.95,vW));float d=max(dot(n,uSun),0.),b=max(-dot(n,uSun),0.);
 c*=uSunCol*(d*2.2+b*.5)+mix(uHor,uZen,n.y*.5+.5)*1.5;gl_FragColor=vec4(applyFog(c,vWP),1.);}` })); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  // a flock for this land, in sight when the hunt begins (dir: where the player looks first); the line of egrets then crosses the view
  set(land, terrain, at, dir) {
    const k = this.k = KINDS[land], u = this.u, r = Math.random; this.g.instanceCount = k.n; u.uKind.value.set(k.v, k.flap, k.rate, k.line ? 1 : 0); u.uTop.value.fromArray(k.top); u.uUnder.value.fromArray(k.under); u.uTip.value = k.tip;
    for (let i = 0; i < k.n; i++) { const side = Math.ceil(i / 2) * (i % 2 ? 1 : -1), high = k.high[0] + (k.high[1] - k.high[0]) * (i + r()) / k.n;
      if (k.line) { this.a.setXYZW(i, 0, 0, high, 1.5708 - dir - 1 - U.uTime.value * k.v / k.r[0]); this.b.setXYZW(i, k.r[0] + side * 1.7, 1, k.size * (.92 + .16 * r()), Math.abs(side) * 2.3 + r() * .7); }
      else { this.a.setXYZW(i, (r() - .5) * 26, (r() - .5) * 26, high, r() * 6.28); this.b.setXYZW(i, k.r[0] + (k.r[1] - k.r[0]) * r(), i % 4 ? 1 : -1, k.size * (.85 + .3 * r()), 0); } }
    this.a.needsUpdate = this.b.needsUpdate = true; let best = 1e9; const h = u.uHome.value, far = k.line ? 70 : 92;
    for (const t of [.18, -.18, .5, -.5, .85, -.85]) for (const d of [far, far * .75, far * 1.3]) { const x = at.x + Math.sin(dir + t) * d, z = at.z + Math.cos(dir + t) * d, s = Math.max(0, this.top(terrain, x, z) - at.y) + Math.abs(t) * 8 + Math.abs(d - far) * .05; if (s < best) { best = s; h.set(x, 0, z); } }
    h.y = this.y = this.level(terrain, at.y); this.mesh.visible = U.uNight.value < .5;
  }
  top(terrain, x, z) { let m = terrain.base(x, z); const R = Math.min(this.k.r[1] + 12, 90); for (let i = 0; i < 8; i++) m = Math.max(m, terrain.base(x + Math.cos(i * .7854) * R, z + Math.sin(i * .7854) * R)); return m; }
  level(terrain, y) { const h = this.u.uHome.value; return Math.max(y, this.top(terrain, h.x, h.z) + 8 - this.k.high[0]); }
  // they stay near: when the cat has gone far the whole flock glides after it
  update(dt, terrain, at) {
    if (!this.k) return; this.mesh.visible = U.uNight.value < .5 && U.uStorm.value < .97; const h = this.u.uHome.value, dx = at.x - h.x, dz = at.z - h.z, d = Math.hypot(dx, dz), far = this.k.line ? 110 : 120; if (d > far) { const s = Math.min(1, (d - far) / 60) * 7 * dt / d; h.x += dx * s; h.z += dz * s; }
    if ((this.t = (this.t || 0) - dt) < 0) { this.t = 1.5; this.y = this.level(terrain, at.y); } h.y += (this.y - h.y) * clamp(dt * .25, 0, 1);
  }
}
