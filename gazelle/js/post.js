// HDR pipeline: MSAA scene -> contact occlusion -> bloom -> sun shafts -> filmic grade.
import { THREE, U, Q, FSV, fsMat, blit } from './core.js';
export class Post {
  constructor(r) {
    this.r = r; this.sz = new THREE.Vector2(); const H = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = new THREE.WebGLRenderTarget(4, 4, { ...H, type: THREE.UnsignedByteType }); this.ao2 = this.ao.clone(); this.b = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, H)); this.c = this.b.map(() => new THREE.WebGLRenderTarget(4, 4, H)); this.sh = new THREE.WebGLRenderTarget(4, 4, H);
    const u = this.u = { tC: { value: this.rt.texture }, tZ: { value: this.rt.depthTexture }, tAO: { value: null }, tB: { value: null }, tSf: { value: null }, tS: { value: null }, px: { value: new THREE.Vector2() }, iP: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uExp: { value: 1 }, uSunS: { value: new THREE.Vector3() }, uSunC: U.uSunCol, uSense: { value: 0 }, uHurt: { value: 0 }, uT: U.uTime, uFade: { value: 1 }, uNightK: { value: 0 }, uRain: { value: 0 } };
    // exponent bits, not isnan(): drivers with fast maths may optimise isnan() away and let one bad pixel blacken the bloom
    const OK = 'bool bad(vec3 c){uvec3 e=floatBitsToUint(c)&uvec3(0x7f800000u);return e.x==0x7f800000u||e.y==0x7f800000u||e.z==0x7f800000u;}vec3 ok(vec3 c){return bad(c)?vec3(0.):clamp(c,vec3(0.),vec3(4000.));}\n';
    const VP = OK + 'uniform sampler2D tC,tZ,tAO,tB,tSf,tS;uniform vec2 px;uniform mat4 iP,uP;float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}vec3 vp(vec2 u){float z=texture2D(tZ,u).r;vec4 p=iP*vec4(vec3(u,z)*2.-1.,1.);return p.xyz/p.w;}\n';
    this.mAO = fsMat(VP + /* glsl */`void main(){vec3 p=vp(vUv);if(-p.z>220.){gl_FragColor=vec4(1.);return;}vec3 n=normalize(cross(dFdx(p),dFdy(p)));float r=min(1.1,.25-p.z*.02),o=0.;float a0=ign(gl_FragCoord.xy)*6.283;
      for(int i=0;i<10;i++){float f=(float(i)+.5)/10.,a=a0+float(i)*2.399;vec2 d=vec2(cos(a),sin(a))*r*sqrt(f)*vec2(uP[0][0],uP[1][1])*.5/-p.z;vec3 q=vp(vUv+d)-p;float l=length(q);o+=max(0.,dot(n,q)/max(l,1e-3)-.12)*smoothstep(1.,0.,l/(r*1.8));}
      gl_FragColor=vec4(clamp(1.-o*.21,0.,1.));}`, u);
    this.mBl = fsMat(VP + /* glsl */`uniform vec2 dir;void main(){float z=-vp(vUv).z,s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 v=vUv+dir*float(i)*px*2.;float k=exp(-float(i*i)*.16)*max(1e-3,1.-abs(-vp(v).z-z)/(.06*z+.05));s+=texture2D(tS,v).r*k;w+=k;}gl_FragColor=vec4(s/w);}`, { ...u, dir: { value: new THREE.Vector2(1, 0) } });
    this.mDn = fsMat(OK + `uniform sampler2D tS;uniform vec2 px;uniform float k,uExp;void main(){vec3 c=vec3(0.);vec2 o=px;c+=ok(texture2D(tS,vUv).rgb)*4.;c+=ok(texture2D(tS,vUv+o).rgb)+ok(texture2D(tS,vUv-o).rgb)+ok(texture2D(tS,vUv+vec2(o.x,-o.y)).rgb)+ok(texture2D(tS,vUv+vec2(-o.x,o.y)).rgb);c/=8.;if(k>.5){c=min(c,vec3(60.));float l=max(c.r,max(c.g,c.b))*uExp;c*=smoothstep(.75,2.4,l);}gl_FragColor=vec4(c,1.);}`, { tS: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0 }, uExp: u.uExp });
    this.mUp = fsMat(OK + `uniform sampler2D tS,tL;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture2D(tL,vUv+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(ok(texture2D(tS,vUv).rgb)+ok(c/16.*.85),1.);}`, { tS: { value: null }, tL: { value: null }, px: { value: new THREE.Vector2() } });
    this.mSf = fsMat(VP + `uniform vec3 uSunS,uSunC;void main(){vec2 d=(uSunS.xy-vUv);float L=length(d);d*=.9/28.;float s=0.,j=ign(gl_FragCoord.xy);vec2 q=vUv+d*j;for(int i=0;i<28;i++){s+=step(.99999,texture2D(tZ,q).r)*(1.-float(i)/34.);q+=d;}gl_FragColor=vec4(uSunC*s/28.*exp(-L*2.3)*uSunS.z,1.);}`, u);
    this.mF = fsMat(VP + /* glsl */`uniform float uExp,uSense,uHurt,uT,uFade,uNightK,uRain;
      vec3 agx(vec3 v){const mat3 i=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);const mat3 o=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
       v=i*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
       float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.38));v=l*.0+mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.30);v=o*v;return pow(max(v,0.),vec3(2.2));}
      void main(){vec2 uv=vUv;vec3 c=texture2D(tC,uv).rgb;
       vec3 bl=(ok(texture2D(tC,uv+vec2(px.x,0.)).rgb)+ok(texture2D(tC,uv-vec2(px.x,0.)).rgb)+ok(texture2D(tC,uv+vec2(0.,px.y)).rgb)+ok(texture2D(tC,uv-vec2(0.,px.y)).rgb))*.25;if(bad(c))c=bl;c=max(vec3(0.),c+clamp((c-bl)*.22,-c*.25,c*.25+.0));
       float a=${Q.ao ? 'texture2D(tAO,uv).r' : '1.'};c*=mix(vec3(a),vec3(1.),.12);c+=ok(texture2D(tB,uv).rgb)*.055;c+=ok(texture2D(tSf,uv).rgb)*.014;c*=uExp;
       vec2 q=uv-.5;c*=1.-dot(q,q)*.55; float l0=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,l0*vec3(.62,.82,1.25),uNightK*.62*(1.-smoothstep(.0,.5,l0)));
       c=agx(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(l)*vec3(1.05,1.,.86)*.9,uSense*.72); c=mix(c,vec3(l*.9,l*.25,l*.2),uHurt*smoothstep(.15,.6,length(q))*.9);
       c=clamp(c,0.,1.);{vec3 e=sqrt(c);e=mix(e,e*e*(3.-2.*e),.38);c=e*e;} c=mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(ign(gl_FragCoord.xy+fract(uT)*61.)-.5)*(.012+.014*uNightK); gl_FragColor=vec4(c*uFade,1.);}`, u);
  }
  resize(w, h) { this.w = w; this.h = h; this.rt.setSize(w, h); const a = w >> 1, b = h >> 1; this.ao.setSize(a, b); this.ao2.setSize(a, b); this.sh.setSize(w >> 2, h >> 2); let x = a, y = b; for (let i = 0; i < 6; i++) { this.b[i].setSize(Math.max(2, x), Math.max(2, y)); this.c[i].setSize(Math.max(2, x), Math.max(2, y)); x >>= 1; y >>= 1; } this.u.px.value.set(1 / w, 1 / h); }
  render(scene, cam) {
    const r = this.r, u = this.u; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); r.setRenderTarget(null); u.uP.value.copy(cam.projectionMatrix); u.iP.value.copy(cam.projectionMatrixInverse);
    if (Q.ao) { blit(r, this.mAO, this.ao); const m = this.mBl.uniforms; m.tS.value = this.ao.texture; m.dir.value.set(1, 0); blit(r, this.mBl, this.ao2); m.tS.value = this.ao2.texture; m.dir.value.set(0, 1); blit(r, this.mBl, this.ao); u.tS.value = null; u.tAO.value = this.ao.texture; }
    let src = this.rt.texture, w = this.w, h = this.h; const d = this.mDn.uniforms; for (let i = 0; i < 6; i++) { d.tS.value = src; d.px.value.set(1 / w, 1 / h); d.k.value = i ? 0 : 1; blit(r, this.mDn, this.b[i]); src = this.b[i].texture; w = this.b[i].width; h = this.b[i].height; }
    let lo = this.b[5]; const p = this.mUp.uniforms; for (let i = 4; i >= 0; i--) { p.tS.value = this.b[i].texture; p.tL.value = lo.texture; p.px.value.set(1 / lo.width, 1 / lo.height); blit(r, this.mUp, this.c[i]); lo = this.c[i]; } u.tB.value = lo.texture;
    const s = this.v || (this.v = new THREE.Vector3()); s.copy(U.uSun.value).multiplyScalar(1e4).add(cam.position).project(cam); const f = cam.getWorldDirection(this.v2 || (this.v2 = new THREE.Vector3())).dot(U.uSun.value); if (!(f > .02)) s.set(0, 0, 0); u.uSunS.value.set(s.x * .5 + .5, s.y * .5 + .5, f > .02 ? Math.min(1, (f - .02) * 2) * (1 - U.uCloud.value * .7) : 0); blit(r, this.mSf, this.sh); u.tSf.value = this.sh.texture;
    blit(r, this.mF, null);
  }
}
