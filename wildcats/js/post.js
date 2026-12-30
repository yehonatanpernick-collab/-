// Film look: ambient occlusion, god rays, bloom, focus, tone curve, grain.
import * as T from 'three';
import { U, REF } from './world.js';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new T.Scene(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.quad = new T.Mesh(g); this.quad.frustumCulled = false; this.sc.add(this.quad);
    const M = (f, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.down = M(`varying vec2 v;uniform sampler2D t;uniform vec2 p;uniform float first;vec3 s(vec2 o){vec3 c=texture2D(t,v+o*p).rgb;return first>.5?min(c,vec3(24.)):c;}void main(){vec3 c=s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625;if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.9,2.4,l);}gl_FragColor=vec4(c,1.);}`, { t: { value: null }, p: { value: new T.Vector2() }, first: { value: 0 } });
    this.up = M(`varying vec2 v;uniform sampler2D t,b;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(t,v+vec2(x,y)*p*1.2).rgb*w;}gl_FragColor=vec4(c/16.*.82+texture2D(b,v).rgb,1.);}`, { t: { value: null }, b: { value: null }, p: { value: new T.Vector2() } });
    // half-res: r = ambient occlusion, g = light shafts
    this.aux = M(`varying vec2 v;uniform sampler2D tD;uniform mat4 iP;uniform vec2 px;uniform vec3 sun;uniform float nf,fr,sc,seed;
 float lin(float d){float z=d*2.-1.;return 2.*nf*fr/(fr+nf-z*(fr-nf));}
 vec3 vp(vec2 u){float d=texture2D(tD,u).r;vec4 p=iP*vec4(u*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
 float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
 void main(){vec3 p=vp(v);float z=-p.z,n0=h(gl_FragCoord.xy);float ao=1.;
 #if AO>0
 if(z<140.){vec3 a=vp(v+vec2(px.x,0.))-p,a2=p-vp(v-vec2(px.x,0.)),b=vp(v+vec2(0.,px.y))-p,b2=p-vp(v-vec2(0.,px.y));if(abs(a2.z)<abs(a.z))a=a2;if(abs(b2.z)<abs(b.z))b=b2;vec3 n=normalize(cross(a,b));float o=0.;float R=.34+z*.012;for(int i=0;i<AO;i++){float f=(float(i)+.5+n0*.6)/float(AO);float an=float(i)*2.399+n0*6.28;vec2 u=v+vec2(cos(an),sin(an)*sc)*f*min(R/z*.9,.12);vec3 q=vp(u)-p;float l=length(q);o+=max(dot(n,q)/(l+1e-4)-.12-z*.0008,0.)*smoothstep(R*2.2,R*.4,l);}ao=clamp(1.-o/float(AO)*2.3,0.,1.);ao=mix(ao,1.,smoothstep(70.,140.,z));}
 #endif
 float g=0.;if(sun.z>0.){vec2 d=(sun.xy-v);float L=length(d*vec2(1.,sc));d*=min(1.,.75/max(L,.001));float w=1.;for(int i=0;i<RAYS;i++){vec2 u=v+d*(float(i)+n0)/float(RAYS),e=min(u,1.-u);
 // beyond the frame nothing is known: a soft half light, not a copy of the frame's last row (that drew upright stripes)
 float s=step(.99999,texture2D(tD,clamp(u,0.001,.999)).r);g+=mix(.4,s,smoothstep(.0,.08,min(e.x,e.y)))*w;w*=.965;}g/=float(RAYS)*.68;g*=smoothstep(1.15,.0,L)*sun.z;}
 gl_FragColor=vec4(ao,g,0.,1.);}`, { tD: { value: null }, iP: { value: new T.Matrix4() }, px: { value: new T.Vector2() }, sun: { value: new T.Vector3() }, nf: { value: .1 }, fr: { value: 100 }, sc: { value: 1 }, seed: { value: 0 } });
    this.aux.defines = { AO: q.ao, RAYS: q.rays };
    // the eye: how bright the view is on the whole, mostly around the cat, followed slowly and kept in a single pixel
    this.eye = M(`uniform sampler2D t,p;uniform float k,mid;void main(){float s=0.,w=0.;for(int y=0;y<10;y++)for(int x=0;x<16;x++){vec2 u=(vec2(x,y)+.5)/vec2(16.,10.),d=(u-vec2(.5,mid))*vec2(1.3,1.7);float g=exp(-2.*dot(d,d));s+=g*log2(clamp(dot(texture2D(t,u).rgb,vec3(.25,.65,.1)),.004,3.));w+=g;}gl_FragColor=vec4(mix(texture2D(p,vec2(.5)).r,s/w,k),0.,0.,1.);}`, { t: { value: null }, p: { value: null }, k: { value: 1 }, mid: { value: .42 } });
    this.e = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter })); this.seen = -1;
    this.fin = M(`varying vec2 v;uniform sampler2D t,b,tD,tA,tE;uniform vec2 px,apx;uniform float time,exposure,blue,sense,hurt,foc,dof,fade,nf,fr,asp,punch,veil,key;uniform vec3 uGlow,lite,shad;
 float lin(float d){float z=d*2.-1.;return 2.*nf*fr/(fr+nf-z*(fr-nf));}
 float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 // the film: soft in the highlights, open in the shadows (AgX), with a print that brings back depth and colour
 vec3 film(vec3 c){const mat3 A=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956),B=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187),I=mat3(.856627,.137319,.111898,.095121,.761242,.076799,.048252,.101439,.811302),O=mat3(1.127101,-.141330,-.141330,-.110607,1.157824,-.110607,-.016494,-.016494,1.251936);
 c=I*(A*c);c=clamp((log2(max(c,1e-10))+12.47393)/16.500009,0.,1.);vec3 x=c*c,y=x*x;c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;c=pow(max(c,0.),vec3(punch));float l=dot(c,vec3(.2126,.7152,.0722));c=max(vec3(l)+(c-l)*1.24,0.);return clamp(B*pow(max(O*c,0.),vec3(2.2)),0.,1.);}
 void main(){vec2 c0=v-.5;float r2=dot(c0,c0);float z=lin(texture2D(tD,v).r);vec3 c=texture2D(t,v).rgb;
 float coc=dof*clamp(abs(z-foc)/z-.05,0.,1.)*(z<foc?.6:1.)*.0085;
 if(coc>.0006){vec3 s=c;float w=1.;float a0=h(gl_FragCoord.xy)*6.28;for(int i=0;i<DOF;i++){float f=sqrt((float(i)+.5)/float(DOF)),an=float(i)*2.39996+a0;vec2 u=v+vec2(cos(an),sin(an)*asp)*f*coc;float zz=lin(texture2D(tD,u).r);float k=(zz<foc*1.25&&z>foc*1.3)?.02:1.;s+=min(texture2D(t,u).rgb,vec3(14.))*k;w+=k;}c=s/w;}
  vec2 A=vec2(0.);float wA=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 u=v+vec2(x,y)*apx;float zz=lin(texture2D(tD,u).r);float k=1./(1.+abs(zz-z)*4./(1.+z*.1));A+=texture2D(tA,u).rg*k;wA+=k;}A/=wA;
 c*=mix(vec3(.10,.13,.2),vec3(1.),mix(1.,A.x,.85));c+=uGlow*A.y*veil;c+=texture2D(b,v).rgb*.075;
 c*=exposure*exp2(clamp((key-texture2D(tE,vec2(.5)).r-log2(exposure))*.74,-.45,1.5));if(sense>0.){float l=dot(c,vec3(.3,.6,.1));c=mix(c,l*vec3(.62,.80,1.0),sense*.72);c*=mix(1.,smoothstep(.62,.1,r2)*.9+.25,sense);}
 // by moonlight the eye loses colour and sees blue
 if(blue>0.)c=mix(c,dot(c,vec3(.18,.62,.20))*vec3(.66,.90,1.34),blue);c=film(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.18);c*=mix(shad,lite,smoothstep(.02,.62,l));c*=1.-r2*.55;c=mix(c,vec3(l*.6,.0,.0),hurt*smoothstep(.08,.5,r2)*.8);
 c=mix(12.92*c,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));c*=fade;gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114)));}`, { t: { value: null }, b: { value: null }, tD: { value: null }, tA: { value: null }, tE: { value: null }, key: { value: -1 }, px: { value: new T.Vector2() }, apx: { value: new T.Vector2() }, time: U.uTime, blue: { value: 0 }, exposure: { value: 2.9 }, sense: U.uSense, hurt: { value: 0 }, foc: { value: 5 }, dof: { value: 0 }, fade: { value: 1 }, nf: { value: .1 }, fr: { value: 100 }, asp: { value: 1 }, punch: { value: 1.7 }, veil: { value: .3 }, lite: { value: new T.Vector3(1, 1, 1) }, shad: { value: new T.Vector3(1, 1, 1) }, uGlow: U.uGlow });
    this.fin.defines = { DOF: q.dof };
    // the picture water mirrors in the next frame: colour, and how far away everything is
    this.keep = M(`varying vec2 v;uniform sampler2D t,tD;uniform float nf,fr;void main(){float z=texture2D(tD,v).r*2.-1.;gl_FragColor=vec4(min(texture2D(t,v).rgb,vec3(20.)),2.*nf*fr/(fr+nf-z*(fr-nf)));}`, { t: { value: null }, tD: { value: null }, nf: { value: .1 }, fr: { value: 100 } });
    // edge smoothing on the finished picture, then a trace of grain
    this.aa = M(`varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float time;
 float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float L(vec2 u){return texture2D(t,u).a;}
 vec3 fx(){float m=L(v),n=L(v+vec2(0.,px.y)),s=L(v-vec2(0.,px.y)),e=L(v+vec2(px.x,0.)),w=L(v-vec2(px.x,0.));float mx=max(m,max(max(n,s),max(e,w))),mn=min(m,min(min(n,s),min(e,w))),rg=mx-mn;vec3 c0=texture2D(t,v).rgb;
 if(rg<max(.035,mx*.10)){vec3 b=(texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb+texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb)*.25;return c0+(c0-b)*.35;}
 float ne=L(v+px),sw=L(v-px),nw=L(v+vec2(-px.x,px.y)),se=L(v+vec2(px.x,-px.y));
 float eh=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m)+abs(ne+se-2.*e),ev=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m)+abs(sw+se-2.*s);bool hz=eh>=ev;
 float l1=hz?s:w,l2=hz?n:e,g1=abs(l1-m),g2=abs(l2-m);float st=hz?px.y:px.x;bool one=g1>=g2;if(one)st=-st;float gs=.25*max(g1,g2),la=.5*((one?l1:l2)+m);
 vec2 u=v;if(hz)u.y+=st*.5;else u.x+=st*.5;vec2 o=hz?vec2(px.x,0.):vec2(0.,px.y),a=u-o,b=u+o;float ea=L(a)-la,eb=L(b)-la;bool da=abs(ea)>=gs,db=abs(eb)>=gs;
 for(int i=0;i<10;i++){float k=i<4?1.:i<7?2.:5.;if(!da){a-=o*k;ea=L(a)-la;da=abs(ea)>=gs;}if(!db){b+=o*k;eb=L(b)-la;db=abs(eb)>=gs;}if(da&&db)break;}
 float d1=hz?v.x-a.x:v.y-a.y,d2=hz?b.x-v.x:b.y-v.y;float po=-min(d1,d2)/(d1+d2)+.5;bool ok=((d1<d2?ea:eb)<0.)!=(m<la);po=ok?po:0.;
 float av=(2.*(n+s+e+w)+ne+nw+se+sw)/12.,sb=clamp(abs(av-m)/rg,0.,1.);sb=(-2.*sb+3.)*sb*sb;po=max(po,sb*sb*.75);vec2 f=v;if(hz)f.y+=po*st;else f.x+=po*st;return texture2D(t,f).rgb;}
 void main(){vec3 c=fx();c+=(h(gl_FragCoord.xy+fract(time)*91.)-.5)*.012;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new T.Vector2() }, time: U.uTime });
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.rt?.dispose(); this.a?.dispose(); this.o?.dispose(); this.prev?.dispose(); this.prev = null; REF.tPrev.value = null; REF.uRefN.value = 0; this.mips?.forEach(m => m.forEach(x => x.dispose()));
    const O = { type: T.HalfFloatType, depthBuffer: false }; this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: this.q.msaa, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) }); const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.a = new T.WebGLRenderTarget(a, b, { depthBuffer: false }); this.o = new T.WebGLRenderTarget(w, h, { depthBuffer: false });
    this.mips = []; let x = w, y = h; for (let i = 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.mips.push([new T.WebGLRenderTarget(x, y, O), new T.WebGLRenderTarget(x, y, O)]); }
  }
  dispose() { this.w = 0; REF.tPrev.value = null; REF.uRefN.value = 0; for (const t of [this.rt, this.a, this.o, this.prev, ...this.e, ...(this.mips || []).flat()]) t?.dispose(); for (const m of [this.down, this.up, this.aux, this.eye, this.fin, this.aa, this.keep]) m.dispose(); this.quad.geometry.dispose(); }
  pass(m, rt) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.sc, this.cam); }
  render(scene, cam) {
    const r = this.r, { rt, mips } = this; r.setRenderTarget(rt); r.setClearColor(0, 1); r.clear(); r.render(scene, cam);
    if (U.uJun.value > 0 && this.q.mirror) {
      this.prev ||= new T.WebGLRenderTarget(this.a.width, this.a.height, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); const k = this.keep.uniforms; k.t.value = rt.texture; k.tD.value = rt.depthTexture; k.nf.value = cam.near; k.fr.value = cam.far; this.pass(this.keep, this.prev); REF.tPrev.value = this.prev.texture; REF.uPVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); REF.uRefN.value = this.q.mirror;
    } else REF.uRefN.value = 0;
    let src = rt.texture, sw = this.w, sh = this.h; mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src; u.p.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1; this.pass(this.down, m[0]); src = m[0].texture; sw = m[0].width; sh = m[0].height; });
    for (let i = mips.length - 2; i >= 0; i--) { const u = this.up.uniforms; u.t.value = i === mips.length - 2 ? mips[i + 1][0].texture : mips[i + 1][1].texture; u.b.value = mips[i][0].texture; u.p.value.set(1 / mips[i + 1][0].width, 1 / mips[i + 1][0].height); this.pass(this.up, mips[i][1]); }
    const e = this.eye.uniforms, now = U.uTime.value, dt = now - this.seen; e.t.value = rt.texture; e.p.value = this.e[1].texture; e.k.value = this.seen < 0 || dt < 0 || dt > 2 ? 1 : 1 - Math.exp(-dt / .9); this.seen = now; this.pass(this.eye, this.e[0]); this.e.reverse();
    const s = new T.Vector3().copy(U.uSunV.value).multiplyScalar(1000).add(cam.position), f = new T.Vector3(); cam.getWorldDirection(f); const fd = f.dot(U.uSunV.value); s.project(cam);
    const a = this.aux.uniforms; a.tD.value = rt.depthTexture; a.iP.value.copy(cam.projectionMatrixInverse); a.px.value.set(2 / this.w, 2 / this.h); a.nf.value = cam.near; a.fr.value = cam.far; a.sc.value = cam.aspect; const out = Math.max(Math.abs(s.x), Math.abs(s.y)); a.sun.value.set(s.x * .5 + .5, s.y * .5 + .5, fd > .05 ? Math.min(1, (fd - .05) * 2.5) * Math.min(1, Math.max(0, 2.2 - out)) : 0); this.pass(this.aux, this.a);
    const u = this.fin.uniforms; u.t.value = rt.texture; u.b.value = mips[0][1].texture; u.tD.value = rt.depthTexture; u.tA.value = this.a.texture; u.tE.value = this.e[1].texture; u.px.value.set(1 / this.w, 1 / this.h); u.apx.value.set(1 / this.a.width, 1 / this.a.height); u.nf.value = cam.near; u.fr.value = cam.far; u.asp.value = cam.aspect; this.pass(this.fin, this.o); this.aa.uniforms.t.value = this.o.texture; this.aa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.aa, null);
  }
}
