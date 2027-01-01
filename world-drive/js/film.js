// The "camera": exposure, film curve, colour grade, sharpening, speed blur, vignette and grain in one final pass.
import * as T from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export const FILM = `
float flT(float x){ // Uchimura's curve: soft toe, straight middle, gentle shoulder
  const float P=1.,a=1.,m=.2,l=.36,c=1.28;const float l0=(P-m)*l/a,S0=m+l0,S1=m+a*l0,C2=a*P/(P-S1),CP=-C2/P;
  float w0=1.-smoothstep(0.,m,x),w2=step(m+l0,x),w1=1.-w0-w2;return m*pow(max(x,0.)/m,c)*w0+(m+a*(x-m))*w1+(P-(P-S1)*exp(CP*(x-S0)))*w2;}
vec3 film(vec3 c){c=max(c,0.);vec3 a=vec3(flT(c.r),flT(c.g),flT(c.b));float p=max(c.r,max(c.g,c.b)),q=flT(p);vec3 b=c*(q/max(p,1e-5));b=mix(b,vec3(q),smoothstep(.72,1.,q)*.75); // keep the hue of bright colours
  c=mix(a,b,.45);float y=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(y),c,1.06);
  c=mix(c,c*vec3(.99,1.,1.012),1.-smoothstep(0.,.32,y));c=mix(c,c*vec3(1.025,1.,.965),smoothstep(.35,.9,y));return clamp(c,0.,1.);}`;
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FILM + '\nvec3 CustomToneMapping( vec3 color ) { return film( color*toneMappingExposure ); }');

export class FilmPass extends Pass {
  constructor() {
    super(); this.u = { t: { value: null }, px: { value: new T.Vector2() }, ex: { value: 1 }, sp: { value: 0 }, tm: { value: 0 }, hit: { value: 0 }, asp: { value: 1 }, gl: { value: 0 }, sh: { value: .35 }, ae: { value: null }, am: { value: new T.Vector4(.2, .55, .7, 2.4) } };
    // automatic exposure: average brightness of the street ahead, eased over about a second, kept on the GPU
    this.lr = new T.WebGLRenderTarget(64, 64, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); this.er = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.u.ae.value = this.er.texture; this.snap = 3; const V = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
    this.lm = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: this.u.t }, vertexShader: V, fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)c+=min(texture2D(t,u+(vec2(float(i&1),float(i>>1))-.5)*.0078).rgb,vec3(6.));float w=mix(1.,.16,smoothstep(.5,.72,u.y))*(1.-.5*smoothstep(.25,.5,abs(u.x-.5)));gl_FragColor=vec4(w*log2(max(dot(c,vec3(.053,.179,.018)),.002)),w,0.,1.);}' });
    this.em = new T.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, uniforms: { l: { value: this.lr.texture }, k: { value: 1 } }, vertexShader: V, fragmentShader: 'uniform sampler2D l;uniform float k;void main(){vec2 q=textureLod(l,vec2(.5),6.).rg;gl_FragColor=vec4(q.r/max(q.g,1e-3)+16.,0.,0.,k);}' });
    this.m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D t;uniform vec2 px;uniform float ex,sp,tm,hit,asp,gl,sh;uniform sampler2D ae;uniform vec4 am;varying vec2 u;${FILM}
      void main(){float ex=ex*clamp(pow(am.x/exp2(texture2D(ae,vec2(.5)).r-16.),am.y),am.z,am.w);vec2 d=u-vec2(.5,.47);float r=length(d*vec2(asp,1.));vec3 c=vec3(0.);float k=(sp*.05+hit*.05)*smoothstep(.28,1.,r);
      if(k>.0008){for(int i=0;i<8;i++)c+=min(texture2D(t,u-d*k*float(i)/7.).rgb,vec3(40.));c/=8.;c=film(c*ex);}
      else{c=film(texture2D(t,u).rgb*ex);vec3 a=film(texture2D(t,u+vec2(px.x,0.)).rgb*ex),b=film(texture2D(t,u-vec2(px.x,0.)).rgb*ex),e=film(texture2D(t,u+vec2(0.,px.y)).rgb*ex),f=film(texture2D(t,u-vec2(0.,px.y)).rgb*ex);
        vec3 mn=min(c,min(min(a,b),min(e,f))),mx=max(c,max(max(a,b),max(e,f))),w=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-4),0.,1.))*-mix(.06,.19,sh);c=clamp((c+(a+b+e+f)*w)/(1.+4.*w),0.,1.);} // contrast-adaptive sharpening
      float l=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(l),gl*.75);c*=1.-.14*smoothstep(.55,1.3,r)-gl*smoothstep(.2,.9,r);
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(.41667))-.055,step(.0031308,c));c+=(fract(sin(dot(u+fract(tm),vec2(12.98,78.23)))*43758.5)-.5)*.012;gl_FragColor=vec4(c,1.);}` });
    this.q = new FullScreenQuad(this.m);
  }
  setSize(w, h) { this.u.px.value.set(1 / w, 1 / h); }
  render(r, write, read, dt) { this.u.t.value = read.texture; const ac = r.autoClear; r.autoClear = false; this.q.material = this.lm; r.setRenderTarget(this.lr); this.q.render(r); this.em.uniforms.k.value = this.snap-- > 0 ? 1 : 1 - Math.exp(-Math.min(.1, dt || .016) * 1.6); this.snap = Math.max(0, this.snap); this.q.material = this.em; r.setRenderTarget(this.er); this.q.render(r); this.q.material = this.m; r.autoClear = ac; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
