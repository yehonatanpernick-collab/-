// Everything read back from the depth buffer: ambient occlusion (contact shadows under cars, in corners, under balconies)
// and mirror images of the street in water and on wet roads.
import * as T from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { WAVES } from './ground.js';
import { ATM, ATM_GLSL } from './sky.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON = `varying vec2 u;uniform highp sampler2D dp;uniform vec2 nf,tn,to;
uniform vec2 ds;
vec2 sn(vec2 p){return(floor(clamp(p,vec2(0.),vec2(.99999))*ds)+.5)/ds;}
float lz(vec2 p){float d=texelFetch(dp,ivec2(clamp(p,vec2(0.),vec2(.99999))*ds),0).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
vec3 vp(vec2 p){p=sn(p);float z=lz(p);return vec3((p*2.-1.+to)*tn*z,-z);}`;
export class AOPass extends Pass {
  constructor(cam) {
    super(); this.cam = cam; this.time = 0; this.rt = new T.WebGLRenderTarget(4, 4, { format: T.RedFormat, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const un = () => ({ dp: { value: null }, nf: { value: new T.Vector2() }, tn: { value: new T.Vector2() }, to: { value: new T.Vector2() }, px: { value: new T.Vector2() }, ds: { value: new T.Vector2() } });
    this.a = new T.ShaderMaterial({ uniforms: un(), vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: COMMON + `uniform vec2 px;
      void main(){float z=lz(u);if(z>260.){gl_FragColor=vec4(1.);return;}vec3 P=vp(u);
        vec2 e=1./ds,c=sn(u);vec3 r=vp(c+vec2(e.x,0.))-P,l=P-vp(c-vec2(e.x,0.)),t=vp(c+vec2(0.,e.y))-P,b=P-vp(c-vec2(0.,e.y));
        if(c.x+e.x>1.)r=l;if(c.x<e.x)l=r;if(c.y+e.y>1.)t=b;if(c.y<e.y)b=t;
        vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
        float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.,R=max(1.5,z*.05);
        for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,a=n+float(i)*2.39996;vec2 q=u+vec2(cos(a),sin(a))*mix(.12,1.,k*k)*R/(z*tn*2.);
          if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;vec3 d=vp(q)-P;float L=length(d);o+=max(0.,dot(N,d)/L-.09)*(1.-smoothstep(R*.5,R*1.5,L));}
        float ao=1.-o/14.*2.5;gl_FragColor=vec4(mix(clamp(ao,0.,1.),1.,smoothstep(90.,260.,z)));}` });
    this.b = new T.ShaderMaterial({ uniforms: { ...un(), tc: { value: null }, ta: { value: null }, cw: { value: cam.matrixWorld }, tm: { value: 0 }, atmSun: ATM.atmSun, atmZen: ATM.atmZen, atmR: ATM.atmR, atmDen: ATM.atmDen, atmNight: ATM.atmNight }, vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: COMMON + ATM_GLSL + WAVES + `
uniform vec2 px;uniform sampler2D tc,ta;uniform mat4 cw;uniform float tm;
      float hs(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      // follow the mirrored ray through the depth buffer until it meets something; rgb: what it met, a: how sure
      vec4 mirror(vec3 P,vec3 R,float z,float jit,float blur){vec4 up=vec4(cw[0].y,cw[1].y,cw[2].y,cw[3].y);float y0=dot(up,vec4(P,1.)),yt=.15+z*.0012;
        float L=z*5.+120.;if(R.z>0.)L=min(L,(z-nf.x*2.)/R.z);vec3 E=P+R*L;vec2 s0=u,s1=(E.xy/(-E.z*tn)-to)*.5+.5,d=s1-s0;float k0=1./z,k1=1./-E.z,f1=1.;
        if(d.x>0.)f1=min(f1,(1.-s0.x)/d.x);else if(d.x<0.)f1=min(f1,-s0.x/d.x);if(d.y>0.)f1=min(f1,(1.-s0.y)/d.y);else if(d.y<0.)f1=min(f1,-s0.y/d.y);
        float f0=0.,zp=z;const float N=34.;for(float i=0.;i<N;i++){float f=f1*pow((i+jit+.15)/N,1.35);vec2 s=s0+d*f;float zr=1./mix(k0,k1,f),zs=lz(s);
          if(zr>zs*1.001+.03&&zs<nf.y*.7&&zr-zs<max(1.2,abs(zr-zp)*1.6+zr*.05)&&dot(up,vec4(vp(s),1.))-y0>yt){float a=f0,b=f;for(int j=0;j<5;j++){float m=(a+b)*.5;if(1./mix(k0,k1,m)>lz(s0+d*m))b=m;else a=m;}
            s=s0+d*b;zr=1./mix(k0,k1,b);float q=blur*clamp((zr-z)/zr,0.,1.)+px.y*.5;vec3 h=min(texture2D(tc,s).rgb,8.)*.4+min(texture2D(tc,s+vec2(0.,q)).rgb,8.)*.3+min(texture2D(tc,s-vec2(0.,q)).rgb,8.)*.3;
            float w=smoothstep(0.,.05,min(s.x,1.-s.x))*smoothstep(0.,.06,1.-s.y);return vec4(h,w);}
          f0=f;zp=zr;}return vec4(0.);}
      void main(){vec4 c=texture2D(tc,u);float z=lz(u),s=0.,w=0.,mir=-c.a;c.a=1.;if(z<260.){for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 q=u+(vec2(x,y)+.5)*px;float k=exp(-abs(lz(q)-z)*9./(1.+z*.12))+1e-4;s+=texture2D(ta,q).r*k;w+=k;}
        float a=s/w;c.rgb*=mix(vec3(a*a*.35+a*.65),vec3(1.),smoothstep(1.5,5.,max(c.r,max(c.g,c.b))));}
        if(mir>.02&&z<12000.){vec3 V=vec3((u*2.-1.+to)*tn,-1.),P=V*z,W=(cw*vec4(P,1.)).xyz,I=normalize(mat3(cw)*V),N=vec3(0.,1.,0.);bool wat=mir>.9;float j=hs(gl_FragCoord.xy);
          if(wat){float pf=z*tn.y*2.*px.y/max(-I.y,.02);vec2 sl=wslope(W.xz,min(pf,60.),tm);N=normalize(vec3(-sl.x,1.,-sl.y));}else N=normalize(vec3((j-.5)*.03,1.,(hs(gl_FragCoord.yx+7.)-.5)*.03)*vec3(1.-mir,1.,1.-mir));
          vec3 Rw=reflect(I,N);Rw.y=max(Rw.y,.004);vec4 h=mirror(P,normalize(transpose(mat3(cw))*Rw),z,wat?.4+.2*j:j,wat?.03:mix(.1,.008,smoothstep(.2,.8,mir)));
          float nv=max(-I.y,0.);if(wat){float F=.02+.98*pow(1.-min(nv+.13,1.),5.);c.rgb=mix(c.rgb,c.rgb*.1+h.rgb*F,h.a);}
          else{float F=(.04+.75*pow(1.-nv,5.))*mir*h.a;c.rgb=max(c.rgb-atmSky(Rw)*F*.8,c.rgb*.35)+h.rgb*F;}}
        gl_FragColor=c;}` });
    this.q = new FullScreenQuad();
  }
  setSize(w, h) { this.rt.setSize(Math.ceil(w * .6), Math.ceil(h * .6)); }
  render(r, write, read) {
    const c = this.cam, t = Math.tan(c.fov * Math.PI / 360); for (const m of [this.a, this.b]) { const U = m.uniforms; U.dp.value = read.depthTexture; U.nf.value.set(c.near, c.far); U.tn.value.set(t * c.aspect, t); { const e = c.projectionMatrix.elements; U.to.value.set(e[8], e[9]); } U.ds.value.set(read.width, read.height); U.px.value.set(1 / this.rt.width, 1 / this.rt.height); }
    this.q.material = this.a; r.setRenderTarget(this.rt); this.q.render(r);
    this.b.uniforms.tm.value = this.time; this.b.uniforms.tc.value = read.texture; this.b.uniforms.ta.value = this.rt.texture; this.q.material = this.b; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r);
  }
}
