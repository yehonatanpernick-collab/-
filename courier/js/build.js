// Geometry builder + the one "everything" city material (each vertex carries a surface id, the shader paints it procedurally)
import * as THREE from 'three';
import { PUDDLE } from './gfx.js';
export const S = { plaster: 0, window: 1, paint: 2, metal: 3, curtain: 4, shutter: 5, asphalt: 6, paver: 7, grass: 8, sand: 9, roof: 10, stone: 11, tile: 12, solar: 13, sign: 14, awning: 15, wood: 16, lamp: 17, curb: 18, far: 19, azrieli: 20, carpaint: 21, rubber: 22, shop: 23, rock: 24, rainbow: 25, headlight: 26, taillight: 27, promenade: 28, brick: 29, glass: 30, tyre: 31, trim: 32 };

export class Builder {
  constructor(cap = 4096) { this.p = new Float32Array(cap * 3); this.n = new Int8Array(cap * 4); this.c = new Uint8Array(cap * 4); this.t = new Float32Array(cap * 2); this.i = new Uint32Array(cap * 2); this.v = 0; this.k = 0; this.marks = []; this.at(0, 0, 0, 0); }
  // remember a spot in world space (chairs, tables...)
  mark(t, x, y, z, r = 0) { this.marks.push({ t, x: this.ox + x * this.cr + z * this.sr, y: this.oy + y, z: this.oz - x * this.sr + z * this.cr, r: r + Math.atan2(this.sr, this.cr) }); }
  at(x, y, z, r) { this.ox = x; this.oy = y; this.oz = z; this.cr = Math.cos(r); this.sr = Math.sin(r); return this; }
  need(v, k) {
    const g = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
    if ((this.v + v) * 3 > this.p.length) { const n = this.v + v; this.p = g(this.p, n * 3); this.n = g(this.n, n * 4); this.c = g(this.c, n * 4); this.t = g(this.t, n * 2); }
    if (this.k + k > this.i.length) this.i = g(this.i, this.k + k);
  }
  vert(x, y, z, nx, ny, nz, col, m, u, w) {
    const v = this.v++, a = v * 3, b = v * 4; const { cr, sr } = this;
    this.p[a] = this.ox + x * cr + z * sr; this.p[a + 1] = this.oy + y; this.p[a + 2] = this.oz - x * sr + z * cr;
    this.n[b] = (nx * cr + nz * sr) * 127; this.n[b + 1] = ny * 127; this.n[b + 2] = (-nx * sr + nz * cr) * 127;
    this.c[b] = col >> 16 & 255; this.c[b + 1] = col >> 8 & 255; this.c[b + 2] = col & 255; this.c[b + 3] = m; this.t[v * 2] = u; this.t[v * 2 + 1] = w; return v;
  }
  tri(a, b, c) { this.i[this.k++] = a; this.i[this.k++] = b; this.i[this.k++] = c; }
  // quad a,b,c,d counter-clockwise from the outside; uv: metres by default
  quad(A, B, C, D, col, m, uv) {
    this.need(4, 6); const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; let l = Math.hypot(nx, ny, nz); if (l < 1e-9) { const a = C[0] - A[0], b = C[1] - A[1], c = C[2] - A[2]; nx = uy * c - uz * b; ny = uz * a - ux * c; nz = ux * b - uy * a; l = Math.hypot(nx, ny, nz) || 1; } nx /= l; ny /= l; nz /= l; // triangles arrive as quads with a repeated corner
    const w = uv ? uv[2] - uv[0] : Math.hypot(ux, uy, uz), h = uv ? uv[3] - uv[1] : Math.hypot(vx, vy, vz), u0 = uv ? uv[0] : 0, v0 = uv ? uv[1] : 0;
    const a = this.vert(...A, nx, ny, nz, col, m, u0, v0), b = this.vert(...B, nx, ny, nz, col, m, u0 + w, v0), c = this.vert(...C, nx, ny, nz, col, m, u0 + w, v0 + h), d = this.vert(...D, nx, ny, nz, col, m, u0, v0 + h); this.tri(a, b, c); this.tri(a, c, d);
  }
  // box centred on x,z standing on y. mask bits: 1 +z, 2 -z, 4 +x, 8 -x, 16 top, 32 bottom
  box(x, y, z, w, h, d, col, m, mask = 31, topCol, topM) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h;
    if (mask & 1) this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], col, m); if (mask & 2) this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], col, m);
    if (mask & 4) this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], col, m); if (mask & 8) this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], col, m);
    if (mask & 16) this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], topCol ?? col, topM ?? m); if (mask & 32) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], col, m);
  }
  cyl(x, y, z, r, h, col, m, seg = 10, r2 = r, cap = true) {
    this.need(seg * 2 + 2 + seg + 1, seg * 9); const s = this.v, sl = (r - r2) / h;
    for (let i = 0; i <= seg; i++) { const a = i / seg * 6.28318, c = Math.cos(a), q = Math.sin(a); this.vert(x + c * r, y, z + q * r, c, sl, q, col, m, a * r, 0); this.vert(x + c * r2, y + h, z + q * r2, c, sl, q, col, m, a * r, h); }
    for (let i = 0; i < seg; i++) { const a = s + i * 2; this.tri(a, a + 1, a + 2); this.tri(a + 1, a + 3, a + 2); }
    if (cap) { const c = this.vert(x, y + h, z, 0, 1, 0, col, m, 0, 0), f = this.v; for (let i = 0; i < seg; i++) { const a = i / seg * 6.28318; this.vert(x + Math.cos(a) * r2, y + h, z + Math.sin(a) * r2, 0, 1, 0, col, m, Math.cos(a) * r2, Math.sin(a) * r2); } for (let i = 0; i < seg; i++) this.tri(c, f + (i + 1) % seg, f + i); }
  }
  // horizontal cylinder along x
  tube(x, y, z, r, len, col, m, seg = 10) {
    this.need(seg * 2 + 2 + seg * 2, seg * 6 + seg * 6); const s = this.v;
    for (let i = 0; i <= seg; i++) { const a = i / seg * 6.28318, c = Math.cos(a), q = Math.sin(a); this.vert(x - len / 2, y + c * r, z + q * r, 0, c, q, col, m, 0, a * r); this.vert(x + len / 2, y + c * r, z + q * r, 0, c, q, col, m, len, a * r); }
    for (let i = 0; i < seg; i++) { const a = s + i * 2; this.tri(a, a + 2, a + 1); this.tri(a + 1, a + 2, a + 3); }
    for (const e of [-1, 1]) { const f = this.v; for (let i = 0; i < seg; i++) { const a = i / seg * 6.28318; this.vert(x + e * len / 2, y + Math.cos(a) * r, z + Math.sin(a) * r, e, 0, 0, col, m, 0, 0); } for (let i = 1; i < seg - 1; i++) e > 0 ? this.tri(f, f + i, f + i + 1) : this.tri(f, f + i + 1, f + i); }
  }
  // vertical wall along a path of [x,z] points (outside on the left when walking), smooth normals; both = also inner side
  wall(path, y, h, col, m, { th = 0, u0 = 0, closed = false } = {}) {
    const n = path.length, N = []; const seg = (i, j) => { const dx = path[j][0] - path[i][0], dz = path[j][1] - path[i][1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    for (let i = 0; i < n; i++) { const a = i > 0 ? seg(i - 1, i) : closed ? seg(n - 2, n - 1) : seg(0, 1), b = i < n - 1 ? seg(i, i + 1) : closed ? seg(0, 1) : a; const dot = a[0] * b[0] + a[1] * b[1]; N.push(dot > .55 ? (() => { const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [[x / l, z / l], [x / l, z / l], l / 2]; })() : [a, b, .72]); }
    const side = (o, sg, uu) => { let u = uu; this.need(n * 4, n * 6); for (let i = 0; i < n - 1; i++) { const A = path[i], B = path[i + 1], na = N[i][1], nb = N[i + 1][0], L = Math.hypot(B[0] - A[0], B[1] - A[1]); const ma = N[i][1], mb = N[i + 1][0]; const ax = A[0] - ma[0] * o, az = A[1] - ma[1] * o, bx = B[0] - mb[0] * o, bz = B[1] - mb[1] * o; const a = this.vert(ax, y, az, na[0] * sg, 0, na[1] * sg, col, m, u, 0), b = this.vert(bx, y, bz, nb[0] * sg, 0, nb[1] * sg, col, m, u + L, 0), c = this.vert(bx, y + h, bz, nb[0] * sg, 0, nb[1] * sg, col, m, u + L, h), d = this.vert(ax, y + h, az, na[0] * sg, 0, na[1] * sg, col, m, u, h); if (sg > 0) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, c, b); this.tri(a, d, c); } u += L; } };
    side(0, 1, u0); if (th) { side(th, -1, u0); for (let i = 0; i < n - 1; i++) { const A = path[i], B = path[i + 1], na = N[i][1], nb = N[i + 1][0]; this.need(4, 6); const q = [[A[0], A[1]], [B[0], B[1]], [B[0] - nb[0] * th, B[1] - nb[1] * th], [A[0] - na[0] * th, A[1] - na[1] * th]].map(e => this.vert(e[0], y + h, e[1], 0, 1, 0, col, m, 0, 0)); this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]); } }
  }
  // flat convex polygon (points in the same winding as wall paths), up or down
  poly(path, y, col, m, up = true) { const n = path.length; this.need(n, n * 3); const s = this.v; for (const p of path) this.vert(p[0], y, p[1], 0, up ? 1 : -1, 0, col, m, p[0], p[1]); for (let i = 1; i < n - 1; i++) up ? this.tri(s, s + i, s + i + 1) : this.tri(s, s + i + 1, s + i); }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, this.v * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(this.c.slice(0, this.v * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.t.slice(0, this.v * 2), 2));
    g.setIndex(new THREE.BufferAttribute(this.v < 65536 ? Uint16Array.from(this.i.subarray(0, this.k)) : this.i.slice(0, this.k), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

export const shared = { uLamp: { value: null }, uWet: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uNoise: { value: null }, uSign: { value: null }, uTile: { value: null }, uTileN: { value: null }, uShop: { value: null }, uEnvS: { value: null }, uEnvK: { value: null }, uEnvI: { value: 1 }, uEnvJ: { value: 1 }, uSR: { value: new THREE.Vector3(1, 0, 0) }, uSU: { value: new THREE.Vector3(0, 1, 0) } };
export function cityMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: opts.side ?? THREE.FrontSide, ...(opts.decal ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 } : {}) });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aC; varying vec4 vC; varying vec3 vWP,vWN; varying vec2 vT; varying vec3 vI;`).replace('#include <project_vertex>', `#include <project_vertex>
vC=aC; vT=uv; vI=vec3(1.); { vec4 w=vec4(transformed,1.); vec3 nn=normal;
#ifdef USE_INSTANCING
 w=instanceMatrix*w; nn=mat3(instanceMatrix)*nn;
#endif
#ifdef USE_INSTANCING_COLOR
 vI=instanceColor;
#endif
 vWP=(modelMatrix*w).xyz; vWN=mat3(modelMatrix)*nn; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vC; varying vec3 vWP,vWN; varying vec2 vT; varying vec3 vI; uniform float uTime,uNight,uWet; uniform sampler2D uNoise,uSign,uShop,uLamp; uniform mediump sampler2DArray uTile,uTileN; uniform sampler2D uEnvS,uEnvK; uniform float uEnvI,uEnvJ;
vec3 tl(float l,vec2 q){ return texture(uTile,vec3(q,l)).rgb*2.; }
vec3 tn(float l,vec2 q){ vec3 n=texture(uTileN,vec3(q,l)).rgb; return vec3(n.xy*2.-1.,n.z); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
${PUDDLE}
float ln(float x,float w){ float f=fwidth(x); float d=abs(fract(x+.5)-.5); return mix(1.-smoothstep(w,w+f*1.4,d),min(1.,w*2.),clamp(f*1.6-.25,0.,1.)); }
float gRough,gMetal; vec3 gEmit,gBump;
void paint(inout vec3 dc){
  int id=int(vC.a*255.+.5); vec3 c=pow(vC.rgb,vec3(2.2)); float R=.9,M=0.; vec3 E=vec3(0.),B=vec3(0.); vec3 wn=normalize(vWN);
  bool up=abs(wn.y)>.6; vec2 p=up?vWP.xz:vec2(abs(wn.x)>abs(wn.z)?vWP.z:vWP.x,vWP.y);
  vec4 a=texture2D(uNoise,p*.045),b=texture2D(uNoise,p*.31),g=texture2D(uNoise,p*1.7);
  #define BM(n) (up?vec3((n).x,0.,-(n).y):abs(wn.x)>abs(wn.z)?vec3(0.,-(n).y,(n).x):vec3((n).x,-(n).y,0.))
  float dist=length(vViewPosition), near=1.-smoothstep(25.,90.,dist);
  if(id==0||id==29){ // weathered plaster
    float st=up?.5:texture2D(uNoise,vec2(p.x*.55,p.y*.028)).r; float grime=smoothstep(.52,.78,st)*.22+smoothstep(.55,.8,a.a)*.10;
    c*=.98+.18*b.r; c=mix(c,c*vec3(.66,.60,.52),grime); if(!up) c=mix(c,c*vec3(.55,.51,.46),(1.-smoothstep(0.,2.4,vWP.y+b.r*1.4))*.55);
    float peel=smoothstep(.70,.80,texture2D(uNoise,p*.12+.37).r*.6+b.r*.42); c=mix(c,c*vec3(.80,.77,.73),peel*.55);
    vec3 tc=tl(1.,p*.31),nn=tn(1.,p*.31); c*=mix(vec3(1.),tc,.8); c*=.95+.10*tl(3.,p*1.3).g*near; B=BM(nn.xy)*.85+BM(tn(3.,p*1.3).xy)*.16*near; R=.86+.1*b.r;
  } else if(id==1){ // window set back into the wall: reveal, frame, roller shutter, curtains and a real room traced behind. uv 0..1, colour = seed / width / height
    vec2 wh=vec2(vC.g,vC.b)*10.; vec2 q=vT*wh; float seed=vC.r,s2=fract(seed*17.31),s3=fract(seed*53.7),s4=fract(seed*97.13); float px=max(fwidth(q.x),fwidth(q.y))+.0005;
    vec3 v=normalize(vWP-cameraPosition),tx=normalize(cross(vec3(0.,1.,0.),wn)); vec3 d=vec3(dot(v,tx),v.y,max(.07,-dot(v,wn))); float dp=.17*(1.-smoothstep(120.,200.,dist)); vec2 g1=q+d.xy/d.z*dp;
    vec2 o=max(-g1,g1-wh); 
    if(max(o.x,o.y)>0.){ // the plastered sides of the opening
      bool hz=o.y/abs(d.y+1e-5)>o.x/abs(d.x+1e-5); float t=hz?((d.y>0.?wh.y-q.y:-q.y)/d.y):((d.x>0.?wh.x-q.x:-q.x)/d.x); float z=clamp(t*d.z/.17,0.,1.);
      c=vec3(.70,.66,.58)*(hz?(d.y>0.?.42:.95):.66)*(1.-.38*z)*(.9+.2*b.r); R=.9; }
    else { float nm=max(1.,floor(wh.x/1.05+.4)),cwid=wh.x/nm,k=min(floor(g1.x/cwid),nm-1.); vec2 pq=vec2(g1.x-k*cwid,g1.y); float in2=mod(k,2.)*.025; 
      vec2 eg=min(pq,vec2(cwid,wh.y)-pq); float ed=min(eg.x,eg.y),fw=.052; float e=1.-smoothstep(fw-px*.5,fw+px*.5,ed); e*=1.-smoothstep(70.,220.,dist)*.5;
      vec3 fc=s3<.52?vec3(.70,.70,.67):s3<.8?vec3(.20,.17,.14):vec3(.42,.43,.43); fc*=.72+.28*smoothstep(0.,fw,ed)+.0*in2; fc*=1.-.45*smoothstep(wh.y-.22,wh.y,g1.y);
      float roll=s4<.40?wh.y*(.12+.75*fract(seed*211.)):0.; float sy=wh.y-g1.y; // roller shutter pulled part of the way down
      if(sy<roll&&wh.y>1.){ float l=fract(g1.y/.052),kk=clamp(1.2-px*22.,0.,1.); c=mix(vec3(.66,.63,.56),vec3(.56,.55,.52),s2)*mix(.80,.52+.48*smoothstep(0.,.35,l)*(1.-.35*smoothstep(.8,1.,l)),kk)*(.85+.2*b.r); c*=1.-.4*smoothstep(.25,.0,sy); R=.6; B=vec3(0.,(l-.5)*.5*kk,0.); E=vec3(1.,.6,.3)*uNight*.02; }
      else {
        float full=step(2.,wh.y),W=wh.x+1.7,Hh=2.75,sill=full>.5?.05:.95,Dp=2.9+1.8*s2; vec3 p0=vec3(g1.x+.85*(.4+1.2*s3),g1.y+sill,0.); W=max(W,p0.x+.05);
        float tb=Dp/d.z,ts=(d.x>0.?W-p0.x:-p0.x)/(abs(d.x)<1e-4?1e-4:d.x),tf=(d.y>0.?Hh-p0.y:-p0.y)/(abs(d.y)<1e-4?1e-4:d.y),t=min(tb,min(ts,tf)); vec3 h=p0+d*t; vec3 wc=s2<.4?vec3(.62,.58,.50):s2<.7?vec3(.52,.57,.58):vec3(.64,.53,.42); vec3 room;
        if(t==tb){ vec2 u=vec2(h.x/W,h.y/Hh); room=wc; float dr=step(abs(u.x-.2-.6*s4),.15)*step(h.y,2.05); vec2 pc=abs(vec2(h.x-W*(.75-.5*s4),h.y-1.62)); float pf=step(max(pc.x-.42,pc.y-.30),0.),pi=step(max(pc.x-.38,pc.y-.26),0.); room=mix(room,vec3(.33,.22,.14)*(.85+.3*step(.46,fract(h.y*1.1))),dr); room=mix(room,vec3(.08),pf*(1.-dr)); room=mix(room,.5+.4*cos(6.28*(vec3(0.,.3,.6)+s3*3.+u.x*1.7+u.y)),pi*(1.-dr)*.8); }
        else if(t==ts){ room=wc*.72; float bk=step(.35,s3)*step(h.y,1.95)*step(abs(h.z-Dp*.55),.75); vec2 bc=vec2(h.z*16.,h.y/.38); room=mix(room,(.18+.5*h21(floor(bc)+seed))*(.5+.5*cos(6.28*(h21(floor(bc)*1.7)+vec3(0.,.33,.67))))*step(.14,fract(bc.y))+.05,bk); }
        else room=d.y>0.?vec3(.66,.64,.60):mix(vec3(.36,.24,.15),vec3(.46,.42,.36),step(.5,s4))*(.8+.35*h21(floor(vec2(h.x/.16,h.z/.9))));
        float t2=(Dp*.52)/d.z; if(t2<t){ vec3 m=p0+d*t2; float sx=abs(m.x-W*(.3+.4*s4)); float so=step(sx,.95)*step(m.y,.42)+step(sx,1.05)*step(abs(sx-.98),.08)*step(m.y,.60)+step(sx,.95)*step(m.y,.82)*step(.42,m.y); if(so>.5) room=(.5+.35*cos(6.28*(s3+vec3(0.,.12,.28))))*vec3(.62,.58,.55)*(m.y<.42?.62:.9)*(1.-.3*step(.97,fract(sx*1.06))); vec2 lp=vec2(m.x-W*(.3+.4*s4)-1.35,m.y-1.5); if(abs(lp.x)<.16-lp.y*.35&&abs(lp.y)<.16) room=vec3(1.,.86,.62)*mix(.9,2.4,uNight); else if(abs(lp.x)<.015&&lp.y<0.) room=vec3(.06); }
        float sky=exp(-h.z*.42); room*=mix(.10+.42*sky,.45+.55*smoothstep(Dp+1.,0.,abs(h.z-Dp*.5)+abs(2.4-h.y)*.6),smoothstep(.2,.9,uNight));
        float cu=0.; vec3 cc=mix(vec3(.80,.76,.68),.5+.3*cos(6.28*(s2+vec3(0.,.1,.25))),.45); { vec2 m=g1+d.xy/d.z*.13; float X=m.x/wh.x,w=.14+.24*fract(seed*7.7); if(s3>.30) cu=max(step(X,w),step(1.-w,X)); float fo=sin(m.x*34.+sin(m.y*1.3+seed*40.)*.8); cc*=.62+.30*fo*clamp(1.4-px*24.,0.,1.); if(s3>.62&&cu<.5){ cu=.62; cc=vec3(.80,.79,.75)*(.86+.14*sin(m.x*52.)*clamp(1.2-px*30.,0.,1.)); } } room=mix(room,cc*mix(.30,.62,uNight),cu);
        float lit=step(1.-uNight*.62,fract(s4*7.3+s2)); vec3 warm=mix(vec3(1.,.62,.30),vec3(.85,.92,1.),step(.86,s3)); E=warm*room*lit*(1.-e)*mix(1.5,1.9,step(.5,uNight)); room*=1.-lit*.6;
        c=mix(room*mix(1.,.25,uNight),fc,e); R=mix(.035,.42,e); B=((vec3(h21(vec2(seed,1.+k)),h21(vec2(seed,2.+k)),h21(vec2(seed,3.+k)))-.5)*.035+(a.rba-.5)*.005)*(1.-e); } }
  } else if(id==2){ c*=.93+.12*b.r; R=.45; if(!up)c*=1.-.18*smoothstep(.5,.75,texture2D(uNoise,vec2(p.x*.6,p.y*.05)).r); }
  else if(id==3){ c*=.9+.15*b.r; R=.32; M=.85; }
  else if(id==4){ // curtain-wall glass, uv metres
    vec2 cs=vec2(1.5,3.6); vec2 k=floor(vT/cs),f=fract(vT/cs); float s=h21(k+floor(vC.rg*77.)); float sp=1.-smoothstep(.17,.18,f.y); float ml=max(ln(vT.x/cs.x,.028),ln(vT.y/cs.y,.012));
    c*=mix(.72,1.12,s); c=mix(c,c*.45+.02,sp); float bl=step(.74,h21(k*1.7+3.))*step(1.-fract(s*9.)*.7,f.y); c=mix(c,vec3(.15,.15,.14),bl*.5*(1.-sp)); M=.72*(1.-bl*.5); R=.07+.1*sp;
    B=vec3(h21(k+.5)-.5,h21(k+2.5)-.5,h21(k+7.5)-.5)*.022; float ft=h21(vec2(k.y,floor(vC.b*99.))); float lit=step(1.-uNight*.5,h21(vec2(floor(k.x/3.),k.y)*1.31))*(1.-sp); E=mix(vec3(1.,.72,.42),vec3(.75,.88,1.),step(.45,ft))*lit*mix(.28,.75,uNight)*(.6+s*.6)*(1.-ml);
    c=mix(c,vec3(.10),ml*.75); M=mix(M,.3,ml); R=mix(R,.4,ml);
  } else if(id==5){ float w=vT.y/.055; float l=abs(fract(w)-.5)*2.; float k=clamp(1.3-fwidth(w)*1.5,0.,1.); c*=mix(.86,.62+.42*l,k); B=vec3(0.,(fract(w)-.5)*.9*k,0.); R=.55; c*=.92+.15*b.r; }
  else if(id==6){ // asphalt: photographed tile, worn wheel tracks, tar-sealed cracks, patches, oil
    float t=texture2D(uNoise,p*.02).r; vec3 ta=tl(0.,p*.62),tb=tl(0.,p.yx*.27+.4); vec3 nn=tn(0.,p*.62); c*=mix(tb,ta,.35+.5*near)*(.70+.34*t+.22*b.r)*vec3(.60,.62,.66);
    float cr=smoothstep(.925,.95,texture2D(uNoise,p*.05+.21).b)*smoothstep(.5,.65,t)*.6; float pt=step(.70,texture2D(uNoise,floor(p/vec2(3.,5.))*.137).g)*step(.5,a.a); vec2 pf=abs(fract(p/vec2(3.,5.))-.5); float ped=pt*smoothstep(.490,.497,max(pf.x,pf.y)); c*=1.-.30*pt+.18*pt*ta.g; c=mix(c,vec3(.018),max(cr*.85,ped*.8)*(.4+.6*near));
    float oil=smoothstep(.62,.76,texture2D(uNoise,p*.21+.13).r*.7+a.a*.35); c*=1.-.35*oil; R=mix(.90,.55,max(oil*.5,cr))-.10*(1.-nn.z); B=BM(nn.xy)*.62*(1.-cr*.7); }
  else if(id==7){ // concrete pavers
    vec2 q=p/1.6; vec3 ta=tl(2.,q),nn=tn(2.,q); c*=mix(vec3(dot(ta,vec3(.33))),ta,.55); c*=.78+.34*b.r; float dirt=smoothstep(.52,.80,a.r); c=mix(c,c*vec3(.56,.52,.47),dirt*.55); float gum=smoothstep(.93,.96,texture2D(uNoise,p*.53+.2).g*.5+g.r*.75); c*=1.-.35*gum*near; float st=smoothstep(.60,.74,texture2D(uNoise,p*.17+.6).r); c*=1.-.24*st; R=.84-.12*st; B=BM(nn.xy)*.75; }
  else if(id==8){ c=mix(c,vec3(dot(c,vec3(.4,.5,.1)))*vec3(1.05,1.,.62),.42)*.80; vec3 ta=tl(4.,p*.42),tb=tl(4.,p.yx*.13+.3); float q=texture2D(uNoise,p*.9).r; c*=ta*mix(vec3(1.),tb,.5)*(.55+.7*q); c=mix(c,vec3(.26,.20,.12)*ta,smoothstep(.55,.75,a.r)*.6); R=.95; B=BM(tn(4.,p*.42).xy)*.9; }
  else if(id==9){ // beach sand: grain, wind ripples, footprints
    float rp=texture2D(uNoise,p*vec2(.16,.07)).r; vec3 ta=tl(3.,p*.8),nn=tn(3.,p*.8); c*=(.88+.22*rp)*.80; c*=mix(vec3(1.),ta,.30*near+.10); vec2 fc=p/vec2(.55,.75); vec2 fk=floor(fc),ff=fract(fc)-.5-(vec2(h21(fk+3.),h21(fk+7.))-.5)*.5; float busy=smoothstep(.42,.6,texture2D(uNoise,p*.06).r); float fr=length(ff*vec2(2.6,1.5)); float fp=(1.-smoothstep(.22,.42,fr))*step(.35,h21(fk))*busy*near; float rim=smoothstep(.25,.42,fr)*(1.-smoothstep(.42,.62,fr))*step(.35,h21(fk))*busy*near; c*=1.-.28*fp+.08*rim;
    float rpl=sin((p.x*.9+p.y*.35+rp*3.)*18.)*(1.-busy)*smoothstep(30.,8.,dist); B=vec3(rp-.5,0.,b.a-.5)*.42+BM(nn.xy)*.45+vec3(ff.x,0.,ff.y)*(fp*1.3-rim*.8)+vec3(rpl*.10,0.,rpl*.04); float wet=1.-smoothstep(-2.25,-1.72,vWP.y+(a.r-.5)*.25); c=mix(c,c*vec3(.42,.38,.34),wet); R=mix(.95,.16,wet); B*=1.-wet; }
  else if(id==10){ // roof: whitewash / bitumen sheets with stains
    float se=ln(p.x/1.05,.02)*.35; c*=.78+.36*b.r; c=mix(c,c*vec3(.50,.48,.45),smoothstep(.45,.72,a.r)*.62); c*=1.-se*near; float pud=smoothstep(.66,.74,texture2D(uNoise,p*.08+.6).r); c*=1.-.3*pud; R=mix(.92,.5,pud); c*=mix(vec3(1.),tl(3.,p*.7),.45); B=BM(tn(3.,p*.7).xy)*.4; }
  else if(id==11){ // kurkar / limestone masonry
    vec2 q=p/2.4; vec3 ta=tl(5.,q),nn=tn(5.,q); c*=ta*(.80+.36*b.r); if(!up)c=mix(c,c*vec3(.55,.5,.45),smoothstep(.5,.8,texture2D(uNoise,vec2(p.x*.4,p.y*.04)).r)*.5); B=BM(nn.xy)*.9; R=.93; }
  else if(id==12){ float x=vT.x/.22,y=vT.y/.34; float w=sin(x*6.2832); float k=clamp(1.3-fwidth(x)*1.4,0.,1.); c*=.80+.3*h21(floor(vec2(x,y)))*k+.12*w*k; c*=1.-.35*(1.-smoothstep(0.,.2,fract(y)))*k; c*=.72+.5*b.r; B=vec3(w*.5*k,0.,0.); R=.85; }
  else if(id==13){ float l=ln(vT.x/.11,.06); c=mix(vec3(.012,.018,.035),vec3(.05,.06,.08),l); R=.09; M=.25; }
  else if(id==14){ vec4 t=texture2D(uSign,vT); c=t.rgb; E=c*mix(.10,1.5,uNight); R=.4; }
  else if(id==15){ float s=step(.5,fract(vT.x/.5)); c=mix(vec3(.62,.58,.50),c*.8+.03,s); c*=.66+.5*b.r; c=mix(c,c*vec3(.55,.5,.44),smoothstep(.45,.75,a.r)*.6); R=.85; E=c*.04; }
  else if(id==16){ float s=texture2D(uNoise,vec2(vT.x*.08,vT.y*1.4)).r; c*=.6+.75*s; c*=1.-.5*ln(vT.y/.14,.04)*near; R=.75; }
  else if(id==17){ E=c*mix(.06,9.,uNight); R=.3; }
  else if(id==18){ float s=step(.5,fract((abs(wn.x)>.5||(up&&vC.b>.9)?vWP.z:vWP.x)/2.)); vec3 r=c; c=mix(vec3(.62),r,s)*(.62+.5*b.r); float jn=ln((abs(wn.x)>.5||(up&&vC.b>.9)?vWP.z:vWP.x),.012); c*=1.-.55*jn*near; vec3 ta=tl(3.,p*1.1); float ch=smoothstep(.62,.72,texture2D(uNoise,p*.7).r); c=mix(c,vec3(.42,.40,.37),ch*.6); c*=mix(vec3(1.),ta,.45); B=BM(tn(3.,p*1.1).xy)*.4; R=.82; }
  else if(id==19){ // distant fabric: facade in one quad
    vec2 cs=vec2(3.3,3.1); vec2 k=floor(vT/cs),f=fract(vT/cs); float s=h21(k+floor(vC.rg*91.)); float w=step(.2,f.x)*step(f.x,.78)*step(.30,f.y)*step(f.y,.80); if(up)w=0.; float fd=clamp(fwidth(vT.x)*.4,0.,1.); w=mix(w,.29,fd); float bal=step(f.y,.26)*step(.45,h21(vec2(floor(vT.x/cs.x/2.),7.)));
    c*=.84+.25*b.r; c*=1.+.10*bal; if(up)c*=.8+.3*a.r; vec3 gl=mix(vec3(.04,.05,.07),vec3(.20,.22,.24),s*s); c=mix(c,gl,w*.85); R=mix(.9,.15,w*(1.-fd)); E=vec3(1.,.62,.30)*w*step(1.-uNight*.5,s)*1.3; }
  else if(id==20){ // white square grid with recessed glazing
    vec2 cs=vec2(1.95,3.75); vec2 k=floor(vT/cs),f=fract(vT/cs); float s=h21(k); vec2 d=abs(f-.5); float w=1.-smoothstep(.0,.03+fwidth(vT.x)*.5,max(d.x-.36,d.y-.33)); float sh=smoothstep(.70,.83,f.y)+smoothstep(.70,.86,f.x)*.5; vec3 gl=mix(vec3(.10,.17,.24),vec3(.24,.34,.42),s)*(1.-.55*sh);
    c*=.9+.12*b.r; c=mix(c,gl,w); R=mix(.55,.08,w); M=.55*w; E=mix(vec3(1.,.74,.44),vec3(.8,.9,1.),step(.6,s))*w*step(1.-uNight*.48,h21(vec2(floor(k.x/2.),k.y)+4.))*1.1; }
  else if(id==21){ c*=vI; R=.17; M=.10; float du=smoothstep(.75,.15,vWP.y)*.35+.10*b.r; c=mix(c,vec3(.30,.26,.20),du*.35); R+=du*.55; }
  else if(id==22){ c*=.8+.3*b.r; R=.85; }
  else if(id==23){ // shop: a real room traced behind the glass. colour = seed / width / height
    vec3 q0=floor(vC.rgb*2040.+.5)/2040.; vec3 v=normalize(vWP-cameraPosition); vec3 tx=normalize(cross(vec3(0.,1.,0.),wn)); float dn=max(.10,-dot(v,wn)); float W=max(2.2,q0.g*10.),H=max(2.4,q0.b*10.); float k=floor(vT.x/W); vec3 q=vec3(vT.x-k*W,vT.y,0.); vec3 d=vec3(dot(v,tx),v.y,dn); float sd=fract(q0.r*37.7+k*.37); float Dp=3.2+2.4*fract(sd*7.3);
    float tb=Dp/dn, ts=(d.x>0.?W-q.x:-q.x)/(abs(d.x)<1e-4?1e-4:d.x), tf=(d.y>0.?H-q.y:-q.y)/(abs(d.y)<1e-4?1e-4:d.y); float t=min(tb,min(ts,tf)); vec3 h=q+d*t; float lod=clamp(log2(dist*.13+.6),0.,6.); int ty=int(mod(floor(vC.r*255.+.5),8.)); float id2=float(ty); float pc=ty==2||ty==3||ty==4?2.:ty==0||ty==1||ty==5?1.:ty==6?0.:3.; float ds=ty==3?1.:ty<2?0.:ty==2?2.:3.; vec2 cl=vec2(mod(id2,4.),floor(id2/4.)); vec3 room; float dk=1.-.45*h.z/Dp;
    #define ATL(c,u) textureLod(uShop,(c+clamp(u,.012,.988))*.25,lod)
    if(t==tb) room=ATL(cl,vec2(h.x/W,h.y/H)).rgb; else if(t==ts) room=ATL(cl,vec2(fract(h.z/W),h.y/H)).rgb*.62; else if(d.y>0.){ vec2 lp=abs(fract(vec2(h.x/1.6,h.z/1.5))-.5); room=vec3(.52,.50,.46)+vec3(3.4,2.9,2.2)*step(max(lp.x*.8,lp.y*2.4),.24); } else { vec2 fl=floor(vec2(h.x,h.z)/.4); room=mix(vec3(.30,.24,.18),vec3(.42,.38,.33),fract(sd*3.1)>.5?mod(fl.x+fl.y,2.):h21(vec2(floor(h.x/.14),1.)))*.8; }
    room*=dk; float t2=(1.1+.9*fract(sd*11.))/dn; if(t2<t){ vec3 m=q+d*t2; vec4 s=ATL(vec2(pc,2.),vec2(m.x/W,m.y/H)); room=room*(1.-s.a)+s.rgb*.95; } float t3=.22/dn; { vec3 m=q+d*t3; if(m.x>0.&&m.x<W&&m.y>0.){ vec4 s=ATL(vec2(ds,3.),vec2(m.x/W,m.y/H)); room=room*(1.-s.a)+s.rgb*1.1; } }
    float open=step(uNight*.18,fract(sd*23.)); float m=max(max(step(q.x,.06),step(W-.06,q.x)),max(step(vT.y,.22),1.-step(.022,abs(q.x-W*.70)))); m=max(m,(1.-step(.022,abs(q.x-W*.70-1.0)))*step(q.x,W)); float hd=(1.-step(.016,abs(q.x-W*.70-.12)))*step(.8,vT.y)*step(vT.y,1.35); 
    E=room*mix(.62,1.75,uNight)*(1.-m)*mix(.12,1.,open); c=mix(vec3(.02),vec3(.07,.07,.075),m); c=mix(c,vec3(.6),hd); E*=1.-hd; R=mix(.03,.42,m); }
  else if(id==24){ c*=.45+.95*b.r; c*=.7+.6*a.b; B=vec3(b.r-.5,b.a-.5,g.r-.5)*1.1; float wet=1.-smoothstep(-2.2,-1.1,vWP.y); c*=1.-.55*wet; R=mix(.95,.3,wet); }
  else if(id==25){ // rainbow op-art hotel facade
    vec2 k=floor(vT/vec2(1.6,1.)); float t=vT.x/52.+.02*sin(k.y*1.7)+step(.5,fract(k.y*.5))*.045; vec3 rb=.5+.5*cos(6.2832*(t+vec3(0.,.33,.67))); float s=step(.5,fract(vT.x/3.2+floor(vT.y/3.2)*.5)); c=mix(rb*rb*.85+.05,vec3(.78),s*.35); c*=.85+.2*b.r; R=.6; }
  else if(id==26){ vec2 hp=vec2(dot(vWP,normalize(cross(vec3(0.,1.,0.),wn+vec3(1e-3,0.,0.)))),vWP.y); float rb=clamp(1.3-fwidth(hp.x)*90.,0.,1.); c=vec3(.10,.105,.11)+vec3(.30)*smoothstep(.25,.5,abs(fract(hp.x/.034)-.5))*rb; R=.07; M=.30; B=vec3(0.,sin(hp.x*185.)*.12*rb,0.); E=vec3(1.,.93,.8)*(.02+7.*uNight*uNight); }
  else if(id==27){ c=vec3(.35,.012,.01); R=.2; E=vec3(1.,.04,.02)*mix(.12,3.,uNight); }
  else if(id==28){ // seafront paving with waves
    float w=sin(p.x*.55+sin(p.y*.24)*2.6)+sin(p.y*.16); float k=smoothstep(-.08,.08,w); c=mix(vec3(.47,.42,.34),vec3(.29,.215,.155),k)*(.76+.38*b.r); vec2 q=p/vec2(.3); float j=max(ln(q.x,.03),ln(q.y,.03)); c*=1.-.3*j*near; R=.82; }
  else if(id==30){ c=vec3(.012,.016,.018)*(1.+b.r); R=.05; M=0.; }
  else if(id==31){ c*=.8+.5*g.g; R=.92; B=vec3(g.r-.5,g.g-.5,g.a-.5)*.3*near; }
  else if(id==32){ R=.52; c*=.9+.2*g.r; }
  if(uWet>.01){ // after the rain: darker, glossy, water standing in the hollows
    if(up&&vWP.y<.6&&vWP.x>-456.&&(id==6||id==7||id==18||id==28||id==2)){ float pu=puddle(vWP.xz); c*=mix(1.,mix(.62,.40,pu),uWet); R=mix(R,mix(.30,.035,pu),uWet); B*=1.-uWet*mix(.35,.97,pu); }
    else if(up&&id!=9){ c*=1.-.32*uWet; R=mix(R,.32,uWet*.8); } else if(id==0||id==29||id==11||id==18) c*=1.-uWet*.20*smoothstep(3.,0.,vWP.y+b.r*1.5); }
  if(uNight>.01&&id!=17){ float up=normalize(vWN).y; E+=c*vec3(1.,.60,.29)*texture2D(uLamp,(vWP.xz+720.)/1440.).r*uNight*1.5*smoothstep(8.2,5.6,vWP.y)*mix(.34,1.,clamp(up,0.,1.)); } // street lamps
  dc=c; gRough=clamp(R,.03,1.); gMetal=M; gEmit=E; gBump=B;
}`)
      .replace('#include <map_fragment>', 'paint(diffuseColor.rgb);').replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gBump,0.)).xyz);')
      .replace('#include <lights_fragment_maps>', `
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectSpecular )
 { // down in the streets the light and the reflections are those of the street, higher up and on the seafront those of the open sky
   vec3 nW=inverseTransformDirection(geometryNormal,viewMatrix), rW=inverseTransformDirection(normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,material.roughness*material.roughness)),viewMatrix);
   float k=smoothstep(27.,9.,vWP.y)*smoothstep(-438.,-418.,vWP.x)*(1.-smoothstep(480.,500.,vWP.x)); k*=1.-smoothstep(58.,34.,distance(vWP.xz,vec2(-110.,-80.)))*.55;
   if(k>.003){ iblIrradiance+=PI*k*uEnvI*textureCubeUV(uEnvS,nW,1.).rgb; radiance+=k*uEnvI*textureCubeUV(uEnvS,rW,material.roughness).rgb; }
   if(k<.997){ iblIrradiance+=PI*(1.-k)*uEnvJ*textureCubeUV(uEnvK,nW,1.).rgb; radiance+=(1.-k)*uEnvJ*textureCubeUV(uEnvK,rW,material.roughness).rgb; } }
#endif`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEmit;');
  };
  m.customProgramCacheKey = () => 'city'; return m;
}
