// Ocean: three tiling cascades of summed gravity waves computed on the GPU every frame.
// The very same wave list is evaluated on the CPU for buoyancy, so ships sit exactly on the rendered water.
import * as THREE from 'three';

const G = 9.81, TAU = Math.PI * 2;
export const SKY_GLSL = /* glsl */`
vec2 eqUv(vec3 d){ return vec2(atan(d.z,d.x)*0.15915494+0.5, asin(clamp(d.y,-1.,1.))*0.31830989+0.5); }
vec3 skyAt(sampler2D s, vec3 d, float lod){ return textureLod(s, eqUv(d), lod).rgb; }
`;
const FS_VERT = `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Ocean {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.time = 0; this.sea = 0.4; this.windAngle = 0.6;
    this.N = 32; const res = q.waveRes;
    const R = rng(7);
    const spec = [
      { L: 431, lo: 2, hi: 11, slope: 0.105, spread: 0.55 },
      { L: 97, lo: 3, hi: 14, slope: 0.15, spread: 0.85 },
      { L: 18.7, lo: 3, hi: 21, slope: 0.17, spread: 1.3 },
    ];
    this.casc = spec.map((s, c) => {
      const waves = []; const seen = new Set(); let guard = 0;
      while (waves.length < this.N && guard++ < 20000) {
        const n = s.lo * Math.pow(s.hi / s.lo, R()); // log-uniform wavelength
        const g = (R() + R() + R() - 1.5) * 1.33 * s.spread, a = this.windAngle + g;
        const nx = Math.round(n * Math.cos(a)), nz = Math.round(n * Math.sin(a)), key = nx + ',' + nz;
        if ((nx === 0 && nz === 0) || (seen.has(key) && guard < 12000)) continue;
        seen.add(key);
        const kx = nx * TAU / s.L, kz = nz * TAU / s.L, k = Math.hypot(kx, kz);
        waves.push({ kx, kz, k, w: Math.sqrt(G * k), a: s.slope * Math.sqrt(2 / this.N) / k * (0.6 + 0.8 * R()), p: R() * TAU });
      }
      const mk = () => { const t = new THREE.WebGLRenderTarget(res, res, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); t.textures.forEach(x => x.anisotropy = 4); return t; };
      return { ...s, waves, rt: mk(), u: waves.map(() => new THREE.Vector4()) };
    });
    // CPU subset: the waves that matter to a 35 m hull
    this.cpu = [...this.casc[0].waves.map(w => ({ ...w, c: 0 })), ...[...this.casc[1].waves].sort((a, b) => b.a - a.a).slice(0, 14).map(w => ({ ...w, c: 1 }))];
    for (const w of this.cpu) { w.ph = w.p; w.am = w.a * 0.4; }

    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);
    this.waveMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { W: { value: this.casc[0].u }, L: { value: 1 }, amp: { value: 1 } }, vertexShader: FS_VERT,
      fragmentShader: `precision highp float; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      uniform vec4 W[${this.N}]; uniform float L, amp;
      void main(){ vec2 x=vUv*L; vec4 D=vec4(0.), E=vec4(0.);
        for(int i=0;i<${this.N};i++){ vec4 w=W[i]; float t=dot(w.xy,x)+w.w; float s=sin(t), c=cos(t), a=w.z*amp; float k=length(w.xy); vec2 kh=w.xy/k;
          D+=vec4(-kh.x*a*s, a*c, -kh.y*a*s, -kh.x*w.y*a*c);
          E+=vec4(-a*w.x*s, -a*w.y*s, -kh.x*w.x*a*c, -kh.y*w.y*a*c); }
        o0=D; o1=E; }`,
    });
    // persistent foam (cascades 0+1 folded separately)
    const fmk = () => new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
    this.foam = [0, 1].map(() => [fmk(), fmk()]);
    this.foamMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { d0: { value: null }, d1: { value: null }, prev: { value: null }, decay: { value: 0.98 }, thr: { value: 0.7 } }, vertexShader: FS_VERT,
      fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D d0,d1,prev; uniform float decay,thr;
      void main(){ vec4 a=textureLod(d0,vUv,0.), b=textureLod(d1,vUv,0.); float J=(1.+b.z*1.25)*(1.+b.w*1.25)-a.w*a.w*1.56;
        float f=clamp((thr-J)*3.2,0.,1.); vec2 e=1./vec2(textureSize(prev,0));
        float p=(textureLod(prev,vUv,0.).r*2.+textureLod(prev,vUv+vec2(e.x,0.),0.).r+textureLod(prev,vUv-vec2(e.x,0.),0.).r+textureLod(prev,vUv+vec2(0.,e.y),0.).r+textureLod(prev,vUv-vec2(0.,e.y),0.).r)/6.;
        o=vec4(max(f,p*decay-.0008)); }`,
    });
    this.foamTex = this.bakeFoam();
    this.mesh = this.buildMesh();
    this.flip = 0;
  }

  applyQuality() {
    const n = this.q.waveRes; for (const c of this.casc) c.rt.setSize(n, n); for (const p of this.foam) for (const t of p) t.setSize(n, n);
    this.u.wres.value = n; const m = this.buildGeo(); this.mesh.geometry.dispose(); this.mesh.geometry = m;
  }

  pass(mat, target) { this.fsQuad.material = mat; const o = this.r.getRenderTarget(); this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); this.r.setRenderTarget(o); }

  bakeFoam() {
    const rt = new THREE.WebGLRenderTarget(1024, 1024, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
    rt.texture.anisotropy = 8;
    this.pass(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FS_VERT, depthTest: false, fragmentShader: `precision highp float; in vec2 vUv; out vec4 o;
      vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=h2(mod(i,per)).x,b=h2(mod(i+vec2(1,0),per)).x,c=h2(mod(i+vec2(0,1),per)).x,d=h2(mod(i+vec2(1,1),per)).x; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      float fbm(vec2 p,float per){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p*per,per); per*=2.; a*=.5; } return s; }
      float wor(vec2 u,float per){ vec2 p=u*per,i=floor(p),f=p-i; float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h2(mod(i+g,per))-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(b)-sqrt(a); }
      void main(){ vec2 u=vUv; vec2 w=vec2(fbm(u,6.),fbm(u+.37,6.))-.5; vec2 q=u+w*.09;
        float net=1.-smoothstep(.0,.34,wor(q,9.)); float net2=1.-smoothstep(.0,.38,wor(q+.2,23.)); float bub=1.-smoothstep(.0,.5,wor(u,64.));
        float n=fbm(u+w*.1,8.);
        float f=net*.55+net2*.38+bub*.16; f*=.45+n*1.1; o=vec4(clamp(f,0.,1.), n, fbm(u,32.), 1.); }`,
    }), rt);
    return rt.texture;
  }

  buildGeo() {
    const q = this.q, S = q.oceanSegs, Rn = q.oceanRings, b = 6.55 / Rn, a = 16.5;
    const pos = new Float32Array((Rn + 1) * S * 3), idx = new Uint32Array(Rn * S * 6); let o = 0;
    for (let i = 0; i <= Rn; i++) { const r = a * (Math.exp(b * i) - 1), sp = Math.max(b * (r + a), r * TAU / S); for (let s = 0; s < S; s++) { const t = (s + (i & 1) * 0.5) / S * TAU; pos[o++] = Math.cos(t) * r; pos[o++] = sp; pos[o++] = Math.sin(t) * r; } }
    o = 0;
    for (let i = 0; i < Rn; i++) for (let s = 0; s < S; s++) { const n = (s + 1) % S, A = i * S + s, B = i * S + n, C = A + S, D = B + S; if (i & 1) { idx[o++] = A; idx[o++] = B; idx[o++] = D; idx[o++] = A; idx[o++] = D; idx[o++] = C; } else { idx[o++] = A; idx[o++] = B; idx[o++] = C; idx[o++] = B; idx[o++] = D; idx[o++] = C; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }

  buildMesh() {
    const q = this.q, g = this.buildGeo();
    const c = this.casc;
    this.u = {
      D0: { value: c[0].rt.textures[0] }, D1: { value: c[1].rt.textures[0] }, D2: { value: c[2].rt.textures[0] },
      E0: { value: c[0].rt.textures[1] }, E1: { value: c[1].rt.textures[1] }, E2: { value: c[2].rt.textures[1] },
      F0: { value: null }, F1: { value: null }, foamTex: { value: this.foamTex },
      Ls: { value: new THREE.Vector3(c[0].L, c[1].L, c[2].L) }, wres: { value: q.waveRes }, ctr: { value: new THREE.Vector2() }, time: { value: 0 }, sea: { value: .4 },
      sky: { value: null }, skyLod: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, amb: { value: new THREE.Color() },
      deep: { value: new THREE.Color(0.004, 0.028, 0.04) }, scat: { value: new THREE.Color(0.02, 0.16, 0.15) },
      wake: { value: null }, wakeC: { value: new THREE.Vector2() }, wakeS: { value: 512 },
      hmap: { value: null }, hmapS: { value: 3600 },
      refl: { value: null }, reflM: { value: new THREE.Matrix4() }, reflOn: { value: 0 },
      fogD: { value: 0.0003 }, flash: { value: 0 }, rain: { value: 0 },
      lights: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    };
    const mat = this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthWrite: true, side: THREE.DoubleSide,
      vertexShader: `precision highp float; uniform sampler2D D0,D1,D2,wake,hmap; uniform vec3 Ls; uniform vec2 ctr,wakeC; uniform float wres,wakeS,hmapS; uniform mat4 reflM;
      out vec3 wp; out vec2 p0; out vec4 rp; out float hgt;
      void main(){ float sp=position.y; vec2 p=position.xz+ctr; p0=p; float r=length(position.xz);
        vec3 lod=max(vec3(0.),log2(sp*wres/Ls)); 
        vec3 d=textureLod(D0,p/Ls.x,lod.x).xyz*(1.-smoothstep(2500.,7000.,r));
        d+=textureLod(D1,p/Ls.y,lod.y).xyz*(1.-smoothstep(300.,1100.,r));
        d+=textureLod(D2,p/Ls.z,lod.z).xyz*(1.-smoothstep(40.,140.,r));
        float th=textureLod(hmap,p/hmapS+.5,0.).r; float inb=step(max(abs(p.x),abs(p.y)),hmapS*.5); th=mix(-30.,th,inb);
        float att=mix(1.,.16+.84*smoothstep(1.,14.,-th),inb); d*=att;
        vec2 wu=(p-wakeC)/wakeS+.5; if(all(greaterThan(wu,vec2(0.)))&&all(lessThan(wu,vec2(1.)))) d.y-=textureLod(wake,wu,0.).g*2.6;
        hgt=d.y; wp=vec3(p.x+d.x,d.y,p.y+d.z); rp=reflM*vec4(wp.x,wp.y*.25,wp.z,1.);
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      fragmentShader: `precision highp float; precision highp sampler2D;
      in vec3 wp; in vec2 p0; in vec4 rp; in float hgt; out vec4 outC;
      uniform sampler2D E0,E1,E2,D0,D1,F0,F1,foamTex,sky,wake,hmap,refl; uniform vec3 Ls,sunDir,sunCol,amb,deep,scat; uniform vec2 wakeC; uniform float time,sea,skyLod,wakeS,hmapS,reflOn,fogD,flash,rain; uniform vec4 lights[4];
      ${SKY_GLSL}
      float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec3 toC=cameraPosition-wp; float dist=length(toC); vec3 V=toC/dist;
        float inb=step(max(abs(p0.x),abs(p0.y)),hmapS*.5); float th=mix(-30.,texture(hmap,p0/hmapS+.5).r,inb); float depth=max(0.,wp.y-th);
        float att=mix(1.,.2+.8*smoothstep(1.,14.,-th),inb);
        vec4 e=texture(E0,p0/Ls.x)*(1.-smoothstep(3000.,8000.,dist))+texture(E1,p0/Ls.y)+texture(E2,p0/Ls.z)*(1.-smoothstep(150.,600.,dist));
        e*=att;
        vec2 sl=e.xy/max(vec2(.35),1.+e.zw);
        if(rain>.01&&dist<90.){ vec2 q=wp.xz*2.2; for(int i=0;i<2;i++){ vec2 c=floor(q); float t=fract(time*1.4+h1(c+float(i)*7.)); vec2 f=fract(q)-.5-(vec2(h1(c+3.),h1(c+9.))-.5)*.5; float d=length(f); float w=sin((d-t*.5)*40.)*exp(-abs(d-t*.5)*18.)*(1.-t); sl+=normalize(f+1e-4)*w*.35*rain*(1.-dist/90.); q=q*1.37+17.; } }
        vec3 N=normalize(vec3(-sl.x,1.,-sl.y));
        if(dot(N,V)<.02) N=normalize(N+V*(.04-dot(N,V)));
        float nv=max(dot(N,V),.02);
        float vfar=smoothstep(20.,1400.,dist); float r2=.0022+(.012+.03*sea)*vfar+.004*rain;
        float rg=sqrt(sqrt(r2));
        float F=.02+.98*pow(1.-nv,5.*exp(-2.2*rg*rg*3.))/(1.+16.*pow(rg*rg,1.5)*3.);
        vec3 R=reflect(-V,N); R.y=abs(R.y)*.96+.015; R=normalize(R);
        vec3 rc=skyAt(sky,R,skyLod+1.+rg*rg*14.)*(1.+flash*2.);
        if(reflOn>.5){ vec2 ru=rp.xy/rp.w; ru+=N.xz*vec2(.10,.16)*(1.-.5*smoothstep(100.,900.,dist)); vec4 q=texture(refl,ru); if(all(greaterThan(ru,vec2(0.)))&&all(lessThan(ru,vec2(1.)))) rc=mix(rc,q.rgb/max(q.a,.001),clamp(q.a,0.,1.)*.92); }
        // sun glitter (GGX)
        vec3 H=normalize(V+sunDir); float nh=max(dot(N,H),0.), nl=max(dot(N,sunDir),0.), vh=max(dot(V,H),0.);
        float a2=r2*r2*8.+r2*.25; float dn=nh*nh*(a2-1.)+1.; float D=a2/(3.14159*dn*dn); float Fs=.02+.98*pow(1.-vh,5.);
        vec3 spec=sunCol*min(D*Fs*nl/(4.*max(nl,.12)*max(nv,.12)+.02),60.);
        // water body
        float crest=clamp(hgt/(1.2+3.*sea)+.35,0.,1.6);
        float back=pow(max(dot(-V,normalize(vec3(sunDir.x,sunDir.y*.4,sunDir.z))),0.),3.);
        float sss=crest*(back*.95+.1)*pow(clamp(1.-nv*.6,0.,1.),1.5);
        vec3 body=deep*(amb*3.2+sunCol*.35*max(sunDir.y,.08))+scat*(amb*(.10+.22*crest)+sunCol*sss*.34);
        // shallows
        float sh=exp(-depth*.16)*inb; body=mix(body,vec3(.045,.33,.33)*(amb*.9+sunCol*.22*max(sunDir.y,.12)),sh*.72);
        vec3 col=mix(body,rc,clamp(F,0.,1.))+spec*(1.-sh*.3);
        for(int i=0;i<4;i++){ vec4 l=lights[i]; if(l.w>.01){ vec3 d=l.xyz-wp; float q=dot(d,d); vec3 ld=d/sqrt(q); vec3 hh=normalize(ld+V); col+=vec3(1.,.55,.2)*l.w*(pow(max(dot(N,hh),0.),90.)*6.+.04)/(1.+q*.012); } }
        // foam
        vec2 wu=(wp.xz-wakeC)/wakeS+.5; float wk=0.; if(all(greaterThan(wu,vec2(0.)))&&all(lessThan(wu,vec2(1.)))) wk=texture(wake,wu).r;
        float f0=texture(F0,p0/Ls.x).r*att, f1=texture(F1,p0/Ls.y).r*att;
        vec3 ft=texture(foamTex,p0*.052+N.xz*.03).rgb, ft2=texture(foamTex,p0*.0137+vec2(time*.002)).rgb;
        float amt=clamp(f0*.95+f1*.62*smoothstep(.25,.75,ft2.g+f0*.5),0.,1.);
        float wash=0.; if(inb>.5&&depth<5.){ float wv=sin(depth*2.1-time*1.05+ft2.g*7.)*.5+.5; wash=smoothstep(2.6,.05,depth)*(.42+.58*pow(wv,2.5)); }
        amt=clamp(max(max(amt,wash),wk),0.,1.);
        float tx=mix(ft.r*.8+ft2.r*.35,.42,smoothstep(150.,900.,dist));
        float fm=smoothstep(1.02-amt,1.35-amt*.72,tx+amt*.42)*smoothstep(0.,.12,amt);
        float haze=amt*.26; float ndl=.35+.65*max(dot(normalize(N+vec3(0.,.6,0.)),sunDir),0.);
        vec3 fc=(amb*.95+sunCol*.26*ndl)*(.72+.35*ft.b);
        col=mix(col,scat*(amb+sunCol*.25)*1.9+col*.45,haze); col=mix(col,fc,clamp(fm,0.,.96));
        // aerial perspective
        float fg=1.-exp(-pow(dist*fogD,1.35)); vec3 hz=skyAt(sky,normalize(vec3(-V.x,.012,-V.z)),skyLod+3.5)*(1.+flash);
        col=mix(col,hz,clamp(max(fg,smoothstep(5500.,10500.,dist)),0.,1.));
        float al=inb>.5?clamp(max(1.-exp(-depth*.75),fm),0.,1.)*smoothstep(0.,.25,depth+fm*.1):1.;
        outC=vec4(min(col,vec3(90.)),al); }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; return m;
  }

  update(dt, cam) {
    this.time += dt; const t = this.time;
    const amp = [this.sea, 0.35 + this.sea * 0.62, 0.62 + this.sea * 0.42]; this.amp = amp;
    this.casc.forEach((c, ci) => {
      c.waves.forEach((w, i) => { w.ph = (w.p - w.w * t) % TAU; c.u[i].set(w.kx, w.kz, w.a, w.ph); });
      const u = this.waveMat.uniforms; u.W.value = c.u; u.L.value = c.L; u.amp.value = amp[ci]; this.waveMat.uniformsNeedUpdate = true;
      this.pass(this.waveMat, c.rt);
    });
    for (const w of this.cpu) { w.ph = (w.p - w.w * t) % TAU; w.am = w.a * amp[w.c]; }
    this.flip ^= 1;
    for (let i = 0; i < 2; i++) {
      const u = this.foamMat.uniforms; u.d0.value = this.casc[i].rt.textures[0]; u.d1.value = this.casc[i].rt.textures[1]; u.prev.value = this.foam[i][this.flip ^ 1].texture;
      u.decay.value = Math.pow(i ? 0.42 : 0.62, dt); u.thr.value = i ? 0.60 : 0.80; this.pass(this.foamMat, this.foam[i][this.flip]);
      this.u[i ? 'F1' : 'F0'].value = this.foam[i][this.flip].texture;
    }
    this.u.time.value = t; this.u.sea.value = this.sea; this.u.ctr.value.set(cam.position.x, cam.position.z);
  }

  // surface height at world x,z (inverts the horizontal displacement)
  height(x, z, att = 1) {
    let px = x, pz = z, y = 0;
    for (let it = 0; it < 3; it++) {
      let dx = 0, dz = 0; y = 0;
      for (const w of this.cpu) { const th = w.kx * px + w.kz * pz + w.ph, s = Math.sin(th) * w.am; dx -= w.kx / w.k * s; dz -= w.kz / w.k * s; if (it === 2) y += Math.cos(th) * w.am; }
      if (it < 2) { px = x - dx * att; pz = z - dz * att; }
    }
    return y * att;
  }
}
