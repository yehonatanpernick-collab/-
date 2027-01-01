// Ambient occlusion from the depth buffer: contact shadows under cars, in corners, under trees and balconies.
import * as T from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON = `varying vec2 u;uniform highp sampler2D dp;uniform vec2 nf,tn;
uniform vec2 ds;
vec2 sn(vec2 p){return(floor(clamp(p,vec2(0.),vec2(.99999))*ds)+.5)/ds;}
float lz(vec2 p){float d=texelFetch(dp,ivec2(clamp(p,vec2(0.),vec2(.99999))*ds),0).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
vec3 vp(vec2 p){p=sn(p);float z=lz(p);return vec3((p*2.-1.)*tn*z,-z);}`;
export class AOPass extends Pass {
  constructor(cam) {
    super(); this.cam = cam; this.rt = new T.WebGLRenderTarget(4, 4, { format: T.RedFormat, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const un = () => ({ dp: { value: null }, nf: { value: new T.Vector2() }, tn: { value: new T.Vector2() }, px: { value: new T.Vector2() }, ds: { value: new T.Vector2() } });
    this.a = new T.ShaderMaterial({ uniforms: un(), vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: COMMON + `uniform vec2 px;
      void main(){float z=lz(u);if(z>260.){gl_FragColor=vec4(1.);return;}vec3 P=vp(u);
        vec2 e=1./ds,c=sn(u);vec3 r=vp(c+vec2(e.x,0.))-P,l=P-vp(c-vec2(e.x,0.)),t=vp(c+vec2(0.,e.y))-P,b=P-vp(c-vec2(0.,e.y));
        if(c.x+e.x>1.)r=l;if(c.x<e.x)l=r;if(c.y+e.y>1.)t=b;if(c.y<e.y)b=t;
        vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
        float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.,R=max(1.5,z*.05);
        for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,a=n+float(i)*2.39996;vec2 q=u+vec2(cos(a),sin(a))*mix(.12,1.,k*k)*R/(z*tn*2.);
          if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;vec3 d=vp(q)-P;float L=length(d);o+=max(0.,dot(N,d)/L-.09)*(1.-smoothstep(R*.5,R*1.5,L));}
        float ao=1.-o/14.*2.5;gl_FragColor=vec4(mix(clamp(ao,0.,1.),1.,smoothstep(90.,260.,z)));}` });
    this.b = new T.ShaderMaterial({ uniforms: { ...un(), tc: { value: null }, ta: { value: null } }, vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: COMMON + `uniform vec2 px;uniform sampler2D tc,ta;
      void main(){vec4 c=texture2D(tc,u);float z=lz(u),s=0.,w=0.;if(z<260.){for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 q=u+(vec2(x,y)+.5)*px;float k=exp(-abs(lz(q)-z)*9./(1.+z*.12))+1e-4;s+=texture2D(ta,q).r*k;w+=k;}
        float a=s/w;c.rgb*=mix(vec3(a*a*.35+a*.65),vec3(1.),smoothstep(1.5,5.,max(c.r,max(c.g,c.b))));}gl_FragColor=c;}` });
    this.q = new FullScreenQuad();
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w * .6), Math.ceil(h * .6)); }
  render(r, write, read) {
    const c = this.cam, t = Math.tan(c.fov * Math.PI / 360); for (const m of [this.a, this.b]) { const U = m.uniforms; U.dp.value = read.depthTexture; U.nf.value.set(c.near, c.far); U.tn.value.set(t * c.aspect, t); U.ds.value.set(read.width, read.height); U.px.value.set(1 / this.rt.width, 1 / this.rt.height); }
    this.q.material = this.a; r.setRenderTarget(this.rt); this.q.render(r);
    this.b.uniforms.tc.value = read.texture; this.b.uniforms.ta.value = this.rt.texture; this.q.material = this.b; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r);
  }
}
