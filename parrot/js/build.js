// Geometry builder + the one "everything" city material (each vertex carries a surface id, the shader paints it procedurally)
import * as THREE from 'three';
export const S = { plaster: 0, window: 1, paint: 2, metal: 3, curtain: 4, shutter: 5, asphalt: 6, paver: 7, grass: 8, sand: 9, roof: 10, stone: 11, tile: 12, solar: 13, sign: 14, awning: 15, wood: 16, lamp: 17, curb: 18, far: 19, azrieli: 20, carpaint: 21, rubber: 22, shop: 23, rock: 24, rainbow: 25, headlight: 26, taillight: 27, promenade: 28, brick: 29 };

export class Builder {
  constructor(cap = 4096) { this.p = new Float32Array(cap * 3); this.n = new Int8Array(cap * 4); this.c = new Uint8Array(cap * 4); this.t = new Float32Array(cap * 2); this.i = new Uint32Array(cap * 2); this.v = 0; this.k = 0; this.at(0, 0, 0, 0); }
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
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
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

export const shared = { uTime: { value: 0 }, uNight: { value: 0 }, uNoise: { value: null }, uSign: { value: null } };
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
varying vec4 vC; varying vec3 vWP,vWN; varying vec2 vT; varying vec3 vI; uniform float uTime,uNight; uniform sampler2D uNoise,uSign;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ln(float x,float w){ float f=fwidth(x); float d=abs(fract(x+.5)-.5); return mix(1.-smoothstep(w,w+f*1.4,d),min(1.,w*2.),clamp(f*1.6-.25,0.,1.)); }
float gRough,gMetal; vec3 gEmit,gBump;
void paint(inout vec3 dc){
  int id=int(vC.a*255.+.5); vec3 c=pow(vC.rgb,vec3(2.2)); float R=.9,M=0.; vec3 E=vec3(0.),B=vec3(0.); vec3 wn=normalize(vWN);
  bool up=abs(wn.y)>.6; vec2 p=up?vWP.xz:vec2(abs(wn.x)>abs(wn.z)?vWP.z:vWP.x,vWP.y);
  vec4 a=texture2D(uNoise,p*.045),b=texture2D(uNoise,p*.31),g=texture2D(uNoise,p*1.7);
  float dist=length(vViewPosition), near=1.-smoothstep(25.,90.,dist);
  if(id==0||id==29){ // weathered plaster
    float st=up?.5:texture2D(uNoise,vec2(p.x*.55,p.y*.028)).r; float grime=smoothstep(.52,.78,st)*.30+smoothstep(.55,.8,a.a)*.13;
    c*=.86+.22*b.r; c=mix(c,c*vec3(.60,.55,.49),grime); if(!up) c=mix(c,c*vec3(.55,.51,.46),(1.-smoothstep(0.,2.4,vWP.y+b.r*1.4))*.55);
    float peel=smoothstep(.70,.74,texture2D(uNoise,p*.12+.37).r*.6+b.r*.42); c=mix(c,vec3(.36,.33,.29),peel*.6);
    B=vec3(g.r-.5,0.,g.a-.5)*.16*near; R=.88+.1*b.r;
  } else if(id==1){ // window: uv 0..1, colour = seed / width / height
    vec2 wh=vec2(vC.g,vC.b)*10.; vec2 q=vT*wh; float seed=vC.r; float fr=.055; float e=max(max(step(q.x,fr),step(wh.x-fr,q.x)),max(step(q.y,fr),step(wh.y-fr,q.y)));
    float nm=max(1.,floor(wh.x/1.1+.4)); float mx=abs(fract(vT.x*nm+.5)-.5)*wh.x/nm; if(nm>1.) e=max(e,1.-step(.028,mx)); e*=1.-smoothstep(70.,220.,dist)*.55;
    vec3 v=normalize(vWP-cameraPosition); vec3 tx=normalize(cross(vec3(0.,1.,0.),wn)); float dn=max(.12,-dot(v,wn)); vec2 par=vec2(dot(v,tx),v.y)/dn*1.8; vec2 rq=q+par;
    float s2=fract(seed*17.31),s3=fract(seed*53.7); vec3 room=mix(vec3(.05,.045,.04),vec3(.16,.13,.10),s2)*(.45+.55*smoothstep(-1.,2.5,rq.y)); 
    float furn=step(.55,h21(floor(rq*vec2(1.3,1.))+seed*91.)); room*=mix(.55,1.1,furn);
    float cw=s3>.35?.5*fract(seed*7.7)+.1:0.; float cx=abs(vT.x-.5)*2.; float cur=step(1.-cw,cx); if(s2>.86) cur=step(1.-vT.y,.35+.5*s3); 
    vec3 cc=mix(vec3(.62,.58,.50),vec3(.45,.50,.55),fract(seed*31.))*(.75+.25*sin(q.x*26.)); room=mix(room,cc*.55,cur);
    float lit=step(1.-uNight*.62,fract(seed*97.13+s2)); vec3 warm=mix(vec3(1.,.56,.24),vec3(.85,.92,1.),step(.86,s3)); E=warm*lit*(1.-e)*mix(.5+.8*furn,1.,cur)*(.55+s3)*mix(1.6,.9,step(.5,uNight));
    c=mix(room,vec3(.62,.62,.60),e); R=mix(.04,.5,e); B=(vec3(b.r,b.a,g.r)-.5)*.02*(1.-e);
  } else if(id==2){ c*=.93+.12*b.r; R=.45; if(!up)c*=1.-.18*smoothstep(.5,.75,texture2D(uNoise,vec2(p.x*.6,p.y*.05)).r); }
  else if(id==3){ c*=.9+.15*b.r; R=.32; M=.85; }
  else if(id==4){ // curtain-wall glass, uv metres
    vec2 cs=vec2(1.5,3.6); vec2 k=floor(vT/cs),f=fract(vT/cs); float s=h21(k+floor(vC.rg*77.)); float sp=1.-smoothstep(.17,.18,f.y); float ml=max(ln(vT.x/cs.x,.028),ln(vT.y/cs.y,.012));
    c*=mix(.72,1.12,s); c=mix(c,c*.45+.02,sp); float bl=step(.74,h21(k*1.7+3.))*step(1.-fract(s*9.)*.7,f.y); c=mix(c,vec3(.15,.15,.14),bl*.5*(1.-sp)); M=.72*(1.-bl*.5); R=.07+.1*sp;
    B=vec3(h21(k+.5)-.5,h21(k+2.5)-.5,h21(k+7.5)-.5)*.022; float ft=h21(vec2(k.y,floor(vC.b*99.))); float lit=step(1.-uNight*.5,h21(vec2(floor(k.x/3.),k.y)*1.31))*(1.-sp); E=mix(vec3(1.,.72,.42),vec3(.75,.88,1.),step(.45,ft))*lit*mix(.28,.75,uNight)*(.6+s*.6)*(1.-ml);
    c=mix(c,vec3(.10),ml*.75); M=mix(M,.3,ml); R=mix(R,.4,ml);
  } else if(id==5){ float w=vT.y/.055; float l=abs(fract(w)-.5)*2.; float k=clamp(1.3-fwidth(w)*1.5,0.,1.); c*=mix(.86,.62+.42*l,k); B=vec3(0.,(fract(w)-.5)*.9*k,0.); R=.55; c*=.92+.15*b.r; }
  else if(id==6){ // asphalt
    float t=texture2D(uNoise,p*.02).r; c*=.72+.55*b.r*.6+.3*t; c*=.9+.25*(g.g-.5)*near; float cr=smoothstep(.86,.93,texture2D(uNoise,p*.05+.21).b); c*=1.-.5*cr*near; float pt=step(.64,texture2D(uNoise,floor(p/vec2(3.,5.))*.137).g)*step(.5,a.a); c*=1.-.22*pt; R=.80+.15*b.r-.12*smoothstep(.6,.8,a.r); B=vec3(g.g-.5,0.,g.r-.5)*.25*near; }
  else if(id==7){ // interlocking Tel Aviv pavers
    vec2 q=p/vec2(.4,.2); q.x+=.5*mod(floor(q.y),2.); float k=clamp(1.4-fwidth(q.y)*1.2,0.,1.); float j=max(ln(q.x,.03),ln(q.y,.055)); float s=h21(floor(q)); c*=mix(1.,.84+.3*s,k); c*=1.-.45*j*k; c*=.80+.32*b.r; c=mix(c,c*vec3(.5,.47,.43),smoothstep(.58,.82,a.r)*.5); R=.86; B=vec3(j,0.,j)*.1*k; }
  else if(id==8){ float q=texture2D(uNoise,p*.9).r; c*=.55+.9*q; c=mix(c,vec3(.24,.18,.10),smoothstep(.55,.75,a.r)*.55); c*=.75+.5*g.g*near+.25*(1.-near); R=.95; B=vec3(g.r-.5,0.,g.a-.5)*.7*near; }
  else if(id==9){ // beach sand
    float rp=texture2D(uNoise,p*vec2(.16,.07)).r; c*=.86+.26*rp; float ft=smoothstep(.48,.70,texture2D(uNoise,p*.45).r); c*=1.-.22*ft; B=vec3(rp-.5+(b.r-.5)*2.*near,0.,(b.a-.5)*2.*near)*.42; float wet=1.-smoothstep(-2.25,-1.72,vWP.y+(a.r-.5)*.25); c=mix(c,c*vec3(.42,.38,.34),wet); R=mix(.95,.16,wet); B*=1.-wet; c*=.94+.12*(g.g)*near; }
  else if(id==10){ // roof: whitewash / bitumen sheets with stains
    float se=ln(p.x/1.05,.02)*.35; c*=.78+.36*b.r; c=mix(c,c*vec3(.50,.48,.45),smoothstep(.45,.72,a.r)*.62); c*=1.-se*near; float pud=smoothstep(.66,.74,texture2D(uNoise,p*.08+.6).r); c*=1.-.3*pud; R=mix(.92,.5,pud); B=vec3(g.r-.5,0.,g.a-.5)*.2*near; }
  else if(id==11){ // kurkar / limestone masonry
    vec2 q=p/vec2(.62,.30); q.x+=.5*mod(floor(q.y),2.); float s=h21(floor(q)); float k=clamp(1.4-fwidth(q.y),0.,1.); float j=max(ln(q.x,.02),ln(q.y,.035)); c*=mix(1.,.76+.42*s,k); c*=1.-.38*j*k; c*=.78+.4*b.r; if(!up)c=mix(c,c*vec3(.55,.5,.45),smoothstep(.5,.8,texture2D(uNoise,vec2(p.x*.4,p.y*.04)).r)*.5); B=vec3(g.r-.5,j*.6,g.a-.5)*.4*k; R=.93; }
  else if(id==12){ float x=vT.x/.22,y=vT.y/.34; float w=sin(x*6.2832); float k=clamp(1.3-fwidth(x)*1.4,0.,1.); c*=.80+.3*h21(floor(vec2(x,y)))*k+.12*w*k; c*=1.-.35*(1.-smoothstep(0.,.2,fract(y)))*k; c*=.72+.5*b.r; B=vec3(w*.5*k,0.,0.); R=.85; }
  else if(id==13){ float l=ln(vT.x/.11,.06); c=mix(vec3(.012,.018,.035),vec3(.05,.06,.08),l); R=.09; M=.25; }
  else if(id==14){ vec4 t=texture2D(uSign,vT); c=t.rgb; E=c*mix(.10,1.5,uNight); R=.4; }
  else if(id==15){ float s=step(.5,fract(vT.x/.5)); c=mix(vec3(.62,.58,.50),c*.8+.03,s); c*=.66+.5*b.r; c=mix(c,c*vec3(.55,.5,.44),smoothstep(.45,.75,a.r)*.6); R=.85; E=c*.04; }
  else if(id==16){ float s=texture2D(uNoise,vec2(vT.x*.08,vT.y*1.4)).r; c*=.6+.75*s; c*=1.-.5*ln(vT.y/.14,.04)*near; R=.75; }
  else if(id==17){ E=c*mix(.25,9.,uNight); R=.3; }
  else if(id==18){ float s=step(.5,fract((abs(wn.x)>.5||(up&&vC.b>.9)?vWP.z:vWP.x)/2.)); vec3 r=c; c=mix(vec3(.66),r,s)*(.62+.5*b.r); R=.8; }
  else if(id==19){ // distant fabric: facade in one quad
    vec2 cs=vec2(3.3,3.1); vec2 k=floor(vT/cs),f=fract(vT/cs); float s=h21(k+floor(vC.rg*91.)); float w=step(.2,f.x)*step(f.x,.78)*step(.30,f.y)*step(f.y,.80); if(up)w=0.; float fd=clamp(fwidth(vT.x)*.4,0.,1.); w=mix(w,.29,fd); float bal=step(f.y,.26)*step(.45,h21(vec2(floor(vT.x/cs.x/2.),7.)));
    c*=.84+.25*b.r; c*=1.+.10*bal; if(up)c*=.8+.3*a.r; vec3 gl=mix(vec3(.04,.05,.07),vec3(.20,.22,.24),s*s); c=mix(c,gl,w*.85); R=mix(.9,.15,w*(1.-fd)); E=vec3(1.,.62,.30)*w*step(1.-uNight*.5,s)*1.3; }
  else if(id==20){ // white square grid with recessed glazing
    vec2 cs=vec2(1.95,3.75); vec2 k=floor(vT/cs),f=fract(vT/cs); float s=h21(k); vec2 d=abs(f-.5); float w=1.-smoothstep(.0,.03+fwidth(vT.x)*.5,max(d.x-.36,d.y-.33)); float sh=smoothstep(.70,.83,f.y)+smoothstep(.70,.86,f.x)*.5; vec3 gl=mix(vec3(.10,.17,.24),vec3(.24,.34,.42),s)*(1.-.55*sh);
    c*=.9+.12*b.r; c=mix(c,gl,w); R=mix(.55,.08,w); M=.55*w; E=mix(vec3(1.,.74,.44),vec3(.8,.9,1.),step(.6,s))*w*step(1.-uNight*.48,h21(vec2(floor(k.x/2.),k.y)+4.))*1.1; }
  else if(id==21){ c*=vI; R=.26; M=.12; c*=1.-.15*b.r; }
  else if(id==22){ c*=.8+.3*b.r; R=.85; }
  else if(id==23){ // shop interior behind glass, uv metres
    vec3 v=normalize(vWP-cameraPosition); vec3 tx=normalize(cross(vec3(0.,1.,0.),wn)); float dn=max(.15,-dot(v,wn)); vec2 q=vT+vec2(dot(v,tx),v.y)/dn*1.6; float sh=step(.62,fract(q.y/.55)); vec2 k=floor(vec2(q.x/.24,q.y/.55)); float s=h21(k+floor(vC.r*99.)); 
    vec3 it=.5+.5*cos(6.283*(s+vec3(0.,.33,.67))); vec3 room=mix(vec3(.34,.25,.17),mix(vec3(.42,.31,.21),it*vec3(.7,.5,.35),.42),step(.25,s)*step(.35,fract(q.x/.24))*(1.-sh)); float fl=step(vT.y+v.y/dn*1.6,.25); room=mix(room,vec3(.14,.11,.09),fl); float m=max(ln(vT.x/1.6,.02),1.-step(.09,vT.y)); 
    E=room*mix(.55,1.5,uNight)*(1.-m); c=mix(room*.3,vec3(.05),m); R=mix(.05,.4,m); }
  else if(id==24){ c*=.45+.95*b.r; c*=.7+.6*a.b; B=vec3(b.r-.5,b.a-.5,g.r-.5)*1.1; float wet=1.-smoothstep(-2.2,-1.1,vWP.y); c*=1.-.55*wet; R=mix(.95,.3,wet); }
  else if(id==25){ // rainbow op-art hotel facade
    vec2 k=floor(vT/vec2(1.6,1.)); float t=vT.x/52.+.02*sin(k.y*1.7)+step(.5,fract(k.y*.5))*.045; vec3 rb=.5+.5*cos(6.2832*(t+vec3(0.,.33,.67))); float s=step(.5,fract(vT.x/3.2+floor(vT.y/3.2)*.5)); c=mix(rb*rb*.85+.05,vec3(.78),s*.35); c*=.85+.2*b.r; R=.6; }
  else if(id==26){ c=vec3(.7,.72,.75); R=.12; E=vec3(1.,.93,.8)*mix(.06,7.,uNight); }
  else if(id==27){ c=vec3(.35,.012,.01); R=.2; E=vec3(1.,.04,.02)*mix(.12,3.,uNight); }
  else if(id==28){ // seafront paving with waves
    float w=sin(p.x*.55+sin(p.y*.24)*2.6)+sin(p.y*.16); float k=smoothstep(-.08,.08,w); c=mix(vec3(.62,.56,.46),vec3(.40,.31,.23),k)*(.76+.38*b.r); vec2 q=p/vec2(.3); float j=max(ln(q.x,.03),ln(q.y,.03)); c*=1.-.3*j*near; R=.82; }
  dc=c; gRough=R; gMetal=M; gEmit=E; gBump=B;
}`)
      .replace('#include <map_fragment>', 'paint(diffuseColor.rgb);').replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gBump,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEmit;');
  };
  m.customProgramCacheKey = () => 'city'; return m;
}
