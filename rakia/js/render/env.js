// Small reflection cube around the camera: sky, clouds and lit ground, one face per frame.
import * as THREE from 'three';
import { Pass, U, u, pick } from '../core.js';
import { CONST, ATM, ATM_LUT, IRR, SKYVIEW, SKY, SHADOW } from './glsl.js';
import { CLOUD } from './clouds.js';
const F = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];
export class Env {
  constructor(eng) {
    const S = this.S = eng.q.env; const t = this.t = new THREE.WebGLCubeRenderTarget(S, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); t.texture.colorSpace = THREE.NoColorSpace; u('tEnv', null).value = t.texture; u('uEnvMip', null).value = Math.log2(S); u('uEnvOn', 1).value = 1; this.face = 0; this.done = 0;
    this.pass = new Pass(CONST + ATM + ATM_LUT + IRR + SKYVIEW + SKY + SHADOW + CLOUD + `uniform vec3 uF[3]; uniform vec3 uCam,uSunE,uMoon,uMoonE,uGround; uniform sampler2D tHLo; uniform highp sampler2DArray tCtl; in vec2 vUv; out vec4 o;
      float shell(float H,float dy,bool far){ float c=(uCam.y-H)*(uCam.y+H+2.*EARTH); float b=(uCam.y+EARTH)*dy; float D=b*b-c; if(D<0.)return -1.; D=sqrt(D); float t0,t1; if(b>0.){ float q=-b-D; t0=q; t1=c/q; } else { float q=-b+D; t1=q; t0=c/q; } return far?t1:t0; }
      void main(){ vec2 n=vUv*2.-1.; vec3 d=normalize(uF[0]+uF[1]*n.x+uF[2]*n.y); vec3 col; float tg=1e9; vec3 up=skyIrr(vec3(0.,1.,0.)); vec3 sc=uSunE*sunT(.3,uSun.y);
        float t=8.,pt=0.; bool hit=false; for(int i=0;i<26;i++){ vec3 p=uCam+d*t; p.y=altOf(uCam.y,d.y,t); if(p.y>4300.&&d.y>0.)break; vec2 c=p.xz/65536.+.5; float h=any(greaterThan(abs(c-.5),vec2(.5)))?-50.:textureLod(tHLo,c,clamp(log2(t/700.),0.,5.)).r; if(max(h,0.)>p.y){ hit=true; break; } pt=t; t=t*1.36+6.; if(t>70000.)break; }
        if(!hit&&d.y<0.){ float g=shell(0.,d.y,false); if(g>0.){ hit=true; t=g; } } else if(hit){ t=.5*(t+pt); }
        if(hit){ tg=t; vec3 p=uCam+d*t; vec2 c=p.xz/65536.+.5; float h=textureLod(tHLo,c,0.).r; bool sea=any(greaterThan(abs(c-.5),vec2(.5)))||h<.5; vec3 alb; vec3 N=vec3(0.,1.,0.); if(!sea){ vec3 A=textureLod(tCtl,vec3(c,0.),1.).rgb,B=textureLod(tCtl,vec3(c,1.),1.).rgb; alb=vec3(.085,.10,.045); alb=mix(alb,vec3(.045,.06,.025),A.r); alb=mix(alb,vec3(.15,.14,.075),A.g); alb=mix(alb,vec3(.34,.20,.12),A.b); alb=mix(alb,vec3(.75),smoothstep(.45,.58,B.g)); float e=1./1024.; N=normalize(vec3(textureLod(tHLo,c-vec2(e,0.),1.).r-textureLod(tHLo,c+vec2(e,0.),1.).r,128.,textureLod(tHLo,c-vec2(0.,e),1.).r-textureLod(tHLo,c+vec2(0.,e),1.).r)); }
          else { float fr=.02+.98*pow5(1.-sat(-d.y)); alb=vec3(.012,.035,.055); col=skyCol(normalize(vec3(d.x,abs(d.y)+.06,d.z)))*fr*.8; }
          vec3 q=vec3(p.x,max(h,0.)+4.,p.z); float sh=terrShadow(q)*cloudShadow(q); vec3 lit=alb*(sc*sat(dot(N,uSun))*sh/PI+up+uMoonE*.25/PI); col=sea?col+lit:lit; float f=exp(-t/32000.); col=mix(skyCol(normalize(vec3(d.x,.015,d.z))),col,f); }
        else col=skyCol(d);
        // clouds, coarse
        float lo=uCl.y,hi=uCl.y+uCl.z,a=0.,b=0.; if(uCam.y<lo){ if(d.y>0.){a=shell(lo,d.y,true);b=shell(hi,d.y,true);} } else if(uCam.y<hi){ b=shell(d.y<0.?lo:hi,d.y,d.y>=0.); } else if(d.y<0.){ a=shell(hi,d.y,false); b=shell(lo,d.y,false); if(a<0.)b=-1.; } b=min(b,min(tg,42000.)); if(b>a){ float T=1.; vec3 L=vec3(0.); float pr=a; vec3 cs=uSunE*sunT(uCl.y*1e-3+.6,uSun.y); for(int i=0;i<14;i++){ float f=(float(i)+.5)/14.; float s=a+(b-a)*f*f; float e1=(float(i)+1.)/14.; float nx=a+(b-a)*e1*e1; float ds=nx-pr; pr=nx; vec3 p=uCam+d*s; p.y=altOf(uCam.y,d.y,s); float de=cloudD(p,covAt(p.xz),false)*.8; if(de>0.){ float y=sat((p.y-lo)/uCl.z); float e=exp(-de*uCl.w*ds*.7); L+=T*(1.-e)*(cs*(.05+.20*y*y)+mix(uGround,up,y)*.85+uMoonE*.05); T*=e; } } col=col*T+L; }
        float cs2=dot(d,uSun); if(!hit)col+=uSunE*sunT(uCamKm,d.y)*smoothstep(.9985,.9999,cs2)*18.*textureLod(tCSh,vec2(.5),0.).r; o=vec4(min(col,vec3(60.)),1.); }`, { ...pick('uAtm', 'tTrans', 'tMulti', 'tIrr', 'tSky', 'uSun', 'uCamKm', 'tTSh', 'tCSh', 'uCShO', 'uShSlant', 'uClH', 'tShad', 'uShM', 'uShP', 'uShB', 'uShS', 'tBase', 'tDetl', 'tNoise', 'uCl', 'uClW', 'uCam', 'uSunE', 'uMoon', 'uMoonE', 'uGround', 'tHLo', 'tCtl'), uF: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } });
  }
  before(eng) { const n = this.done < 6 || eng.post.reset ? 6 : 1; for (let k = 0; k < n; k++) { const f = F[this.face], v = this.pass.uniforms.uF.value; for (let i = 0; i < 3; i++) v[i].fromArray(f[i]); this.t.texture.generateMipmaps = k === n - 1; eng.r.setRenderTarget(this.t, this.face); eng.r.render(this.pass.scene, eng.cam); this.face = (this.face + 1) % 6; this.done++; } eng.r.setRenderTarget(null); }
}
export async function install(eng) { return eng.env = eng.add(new Env(eng)); }
