// Particles and tyre marks. Everything is drawn from noise computed here: no image files.
import * as THREE from 'three';
import {clamp} from './util.js';
import {G,U,setup,inject,FOG_F,QV,SHU,SUNVIS,LATE,blit} from './gfx.js';
// Kinds: 0 smoke, .5 water spray, 1 dust, 2 spark, 3 stone, 3.3 turf, 3.6 rubber, 4 exhaust flame, 5 water drop
const CW=4,CH=2;
export class Particles{
  constructor(n=900){this.n=n;this.k=0;this.at=0;this.me=0;this.len=0;const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    this.s=new Array(n).fill(null);this.live=[];const at=(k)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);a.usage=THREE.DynamicDrawUsage;g.setAttribute(k,a);return a};
    this.A=at('aA');this.B=at('aB');this.C=at('aC');g.instanceCount=0;this.g=g;
    this.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{...SHU,tDep:U.tDep,uPx:U.uPx,uSun:U.uSun,uFogCol:U.uFogCol,uFogSun:U.uFogSun,uFogDen:U.uFogDen,uCam:U.uCam,uSunCol:U.uSunCol,uLampK:U.uLampK,uForest:U.uForest,uRain:U.uRain,k:{value:1},tA:{value:null},tB:{value:null},uCv:{value:new THREE.Vector3()},uTail:{value:new THREE.Vector4()},uLook:{value:new THREE.Vector4(0,0,1,7)}},
      vertexShader:SUNVIS+`attribute vec4 aA,aB,aC;varying vec2 vQ,vU;varying vec4 vB;varying vec3 vFogV,vLm,vL;varying float vS,vSh,vAge;uniform vec3 uSun,uLampK,uCv;uniform vec4 uTail;uniform sampler2D uForest;
      void main(){vQ=position.xy;vB=aB;vS=aA.w;vAge=aC.w;vec4 p=viewMatrix*vec4(aA.xyz,1.);vec3 sv=(viewMatrix*vec4(uSun,0.)).xyz;float k=aB.x;
        // a puff turns slowly while it lives; the light turns with it so the lit side always faces the sun
        float an=aB.z*43.+aC.w*(aB.z-.5)*1.5,ca=cos(an),sa=sin(an);mat2 R=mat2(ca,sa,-sa,ca);vec2 c=vec2(mod(floor(aB.z*797.),${CW}.),mod(floor(aB.z*397.),${CH}.));vU=((R*position.xy)*.485+.5+c)/vec2(${CW}.,${CH}.);vL=vec3(R*sv.xy,sv.z);
        vLm=uLampK*texture2D(uForest,(aA.xz+vec2(1300.,1500.))/2600.).b*.6;vec3 tl=aA.xyz-uTail.xyz;vLm+=vec3(1.,.035,.015)*uTail.w/(1.+dot(tl,tl)*.8);
        if(k>1.5&&(k<3.9||k>4.5)){// drawn as a streak along its flight, like an open shutter sees it
          vec3 w=(viewMatrix*vec4(aC.xyz-uCv*.5,0.)).xyz;float L=length(w);vec2 d=w.xy-p.xy*(w.z/min(p.z,-.1));float m=length(d);d=m>1e-4?d/m:vec2(0.,1.);float wd=max(aA.w,-p.z*.0008);
          p.xy+=d*position.y*(wd+L*(k<2.5?.013:k>4.5?.0042:.004)*clamp(m/max(L,1e-3),0.,1.))+vec2(d.y,-d.x)*position.x*wd;vSh=k<2.5?1.:sunAt(aA.xyz);}
        else if(k>3.9){// a tongue of flame: starts at the pipe, points back along the car's own movement
          vec3 w=-(viewMatrix*vec4(aC.xyz,0.)).xyz;float L=length(w);w/=max(L,.01);vec2 d=w.xy-p.xy*(w.z/min(p.z,-.1));float m=length(d);d=m>1e-3?d/m:vec2(0.,1.);float wd=aA.w*.55,ln=max(wd,aA.w*2.6*clamp(m,0.,1.));p.xy+=d*(position.y*.5+.5)*ln+d*(-wd*.5)*(1.-position.y)*.5+vec2(d.y,-d.x)*position.x*wd;vSh=1.;}
        else{p.xy+=position.xy*aA.w;vec3 q=aA.xyz+transpose(mat3(viewMatrix))*vec3(position.xy*aA.w*.6,0.);vSh=k>3.5?1.:.25*(sunAt(q)+sunAt(q+vec3(.5,.1,.2))+sunAt(q+vec3(-.2,.4,.5))+sunAt(q+vec3(-.3,-.1,-.5)));}
        vFogV=transpose(mat3(viewMatrix))*p.xyz;gl_Position=aB.w<=0.?vec4(2.,2.,2.,1.):projectionMatrix*p;}`,
      fragmentShader:LATE+`varying vec2 vQ,vU;varying vec4 vB;varying float vS,vSh,vAge;varying vec3 vLm,vL;uniform sampler2D tA,tB;uniform vec3 uSunCol;uniform float k;uniform vec4 uLook;${FOG_F}
      void main(){float r=length(vQ),K=vB.x,bh=behind();if(bh<=0.)discard;
        if(K>1.5){
          if(K<2.5){float a=1.-vQ.x*vQ.x;a*=a*smoothstep(-1.,.75,vQ.y)*smoothstep(1.,.8,vQ.y);gl_FragColor=vec4(mix(vec3(26.,15.,6.),vec3(9.,1.5,.12),smoothstep(0.,.7,vAge))*a*vB.w,0.);return;}
          if(K<3.9){if(r>.78+.2*sin(atan(vQ.y,vQ.x)*3.+vB.z*40.))discard;float h=fract(vB.z*91.);vec3 al=K<3.2?mix(vec3(.30,.25,.19),vec3(.44,.41,.36),h):K<3.5?mix(vec3(.055,.085,.018),vec3(.11,.070,.035),step(.5,h)):vec3(.012);
            float dl=.25+.75*max(dot(normalize(vec3(vQ,.7)),normalize(vL+1e-4)),0.);gl_FragColor=vec4(aerial(al*(uSunCol*dl*1.9*vSh+uFogCol*1.1+vLm*.8)),1.)*vB.w;return;}
          if(K<4.5){float y=vQ.y*.5+.5,n=texture2D(tA,vU).a,w=mix(.42,.95,smoothstep(0.,.30,y))*sqrt(max(1.-y,0.))*(.72+.5*n),e=smoothstep(w,w*.25,abs(vQ.x))*smoothstep(0.,.05,y),h=e*smoothstep(.62,.05,y+abs(vQ.x)*.9);gl_FragColor=vec4((vec3(9.,2.1,.22)*e*e*(1.-.6*y)+vec3(2.6,4.2,13.)*h*h*.8)*vB.w,0.);return;}
          {float a=(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y)*vB.w,m=max(dot(normalize(vFogV),uSun),0.);gl_FragColor=vec4((uFogCol*1.7+uSunCol*vSh*(.10+2.2*pow(m,8.))+vLm*.35)*a,a*.5);return;}
        }
        // six-sided light: each texel knows how much of the light from every side reaches it through the puff
        vec4 A=texture2D(tA,vU),B=texture2D(tB,vU);float er=.06+vAge*.34,fog=step(.25,K)*step(K,.75),a=vB.w*1.05;vec3 q=vL*vL;
        float s=q.x*(vL.x>0.?A.r:A.g)+q.y*(vL.y>0.?A.b:B.r)+q.z*(vL.z>0.?B.g:B.b),up=A.b*.55+(A.r+A.g+B.g)*.15,m=pow(max(dot(normalize(vFogV),uSun),0.),6.);
        vec3 c=mix(vec3(.80,.81,.84),vec3(.42,.33,.22),vB.x*(1.-fog)),sc=mix(vec3(dot(uSunCol,vec3(.3,.6,.1))),uSunCol,.55);
        c*=(sc*vSh*(1.75*s+2.6*m*(1.-.55*A.a))+uFogCol*(.35+1.05*up)+mix(vec3(dot(vLm,vec3(.3,.6,.1))),vLm,.62)*(.05+.21*up))*k;c=aerial(c);
        a*=smoothstep(0.,.30+.35*vS,bh)*smoothstep(.0,.20+.22*vS,vFogV.y+uCam.y-vB.y)*(1.-.45*uRain);{// sight line: a corridor from the camera past the car stays clear, smoke only shows beside it
        vec2 q=vFogV.xz;float al=dot(q,uLook.xy),lat=abs(q.x*uLook.y-q.y*uLook.x);float w=2.1+max(al-uLook.w,0.)*.05;float side=smoothstep(w*.8,w+2.6,lat);float far=smoothstep(uLook.w+5.,uLook.w+30.,al),by=smoothstep(uLook.w-3.4,uLook.w-1.,al)*smoothstep(uLook.w+3.5,uLook.w+1.,al)*smoothstep(1.15,.30,vFogV.y+uCam.y-vB.y);// low smoke right at the wheels hides nothing, so it stays
        float own=step(uLook.z,0.);a*=mix(.03+.40*far+1.7*by,mix(.52,1.,own),max(side,own))*mix(smoothstep(2.5,6.5,length(vFogV)),1.,by);}a=clamp(a,0.,1.);
        // thin smoke is less of it, not a paler picture of it: its ragged rim goes first, so no round discs show
        a=mix(1.-pow(1.-.985*smoothstep(er,er+.62,A.a)*smoothstep(1.,.62-.50*vAge,r),a/(3.-2.*a)),a*(.35+.65*A.a)*pow(max(1.-r*r,0.),2.)*1.143,fog);gl_FragColor=vec4(c*a,a);}`});
    this.mesh=new THREE.Mesh(g,this.mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=5;G.late.add(this.mesh)}
  // eight small clouds, ray-marched once at load. Light is measured from six sides and kept in two pictures
  bake(n3,size=160){const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{n3:{value:n3},w:{value:0}},vertexShader:QV,fragmentShader:`precision highp sampler3D;varying vec2 vUv;uniform sampler3D n3;uniform float w;
      float den(vec3 p,vec3 o){float r=length(p);if(r>.97)return 0.;float a=texture(n3,p*.21+o).r,b=texture(n3,p*.46+o.zxy).g,c=texture(n3,p*1.15+o.yzx).g;return smoothstep(0.,.30,(1.-r*r)*1.02+(a-.5)*1.3+(b-.5)*.75+(c-.5)*.34-.50)*smoothstep(.97,.80,r);}
      float lt(vec3 p,vec3 d,vec3 o){float s=0.,t=.04;for(int i=0;i<4;i++){float ds=.08*exp2(float(i)*.85);s+=den(p+d*(t+ds*.5),o)*ds;t+=ds;}return s;}
      void main(){vec2 g=vUv*vec2(${CW}.,${CH}.),c=floor(g);vec2 q=(fract(g)*2.-1.)/.97;vec3 o=vec3(c*.37+.11,c.x*.23+c.y*.61);float T=1.;vec3 L=vec3(0.);const int N=22;float ds=2./float(N);
        for(int i=0;i<N;i++){vec3 p=vec3(q,1.-(float(i)+.5)*ds);float d=den(p,o);if(d<=0.)continue;vec3 s=w<.5?vec3(lt(p,vec3(1.,0.,0.),o),lt(p,vec3(-1.,0.,0.),o),lt(p,vec3(0.,1.,0.),o)):vec3(lt(p,vec3(0.,-1.,0.),o),lt(p,vec3(0.,0.,1.),o),lt(p,vec3(0.,0.,-1.),o));
          s=max(exp(-s*7.),exp(-s*1.5)*.58);float e=exp(-d*ds*2.7);L+=T*(1.-e)*s;T*=e;if(T<.01)break;}
        float a=1.-T;gl_FragColor=vec4((L+.03)/(a+.03),a);}`});
    for(const[k,w]of[['tA',0],['tB',1]]){const t=new THREE.WebGLRenderTarget(size*CW,size*CH,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});m.uniforms.w.value=w;blit(m,t);this.mat.uniforms[k].value=t.texture}m.dispose()}
  // g: ground height under the particle, used for fading and bouncing. at: where on the lap it was made; smoke on the road ahead of the player is drawn thin, so the next corner stays readable
  emit(t,x,y,z,vx,vy,vz,size,grow,life,al,g=y-.25){this.s[this.k]={t,x,y,z,vx,vy,vz,size,grow,life,al,a:0,r:Math.random(),g,d:0,s:this.at};this.k=(this.k+1)%this.n}
  clear(){this.s.fill(null);this.g.instanceCount=0}
  update(dt,cam=G.camera.position){const L=this.live,ln=this.len,look=this.mat.uniforms.uLook.value;let n=0;
    for(let i=0;i<this.n;i++){const p=this.s[i];if(!p)continue;p.a+=dt;if(p.a>=p.life){this.s[i]=null;continue}const solid=p.t>=2&&p.t!==4,dr=solid?.4:2.2;p.vx*=1-dr*dt;p.vz*=1-dr*dt;if(solid)p.vy-=9.8*dt;else p.vy*=1-1.5*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
      if(solid&&p.y<p.g+p.size&&p.vy<0){if(p.t===5){this.s[i]=null;continue}p.y=p.g+p.size;p.vy*=-.38;p.vx*=.72;p.vz*=.72}p.d=(p.x-cam.x)*look.x+(p.z-cam.z)*look.y;L[n++]=p}
    L.length=n;L.sort((a,b)=>b.d-a.d);const a=this.A.array,b=this.B.array,c=this.C.array;// far ones first
    for(let i=0,o=0;i<n;i++,o+=4){const p=L[i],q=p.a/p.life,s=p.size+p.grow*Math.sqrt(q),soft=p.t<2;let thin=1;if(soft&&ln){const e=(p.s-this.me+ln)%ln;thin=1-.74*clamp((e-2)/9,0,1)*clamp((95-e)/30,0,1)}a[o]=p.x;a[o+1]=soft?p.y+s*.58:p.y;a[o+2]=p.z;a[o+3]=s;b[o]=p.t;b[o+1]=p.g;b[o+2]=p.r;b[o+3]=p.t>=3&&p.t<4?Math.min(1,(1-q)*5):p.al*Math.min(1,q*(p.t<.25?16:p.t<1?4:8))*(1-q)*(soft?(1-q*.6)*thin:1);c[o]=p.vx;c[o+1]=p.vy;c[o+2]=p.vz;c[o+3]=q}
    this.g.instanceCount=n;if(n)for(const t of[this.A,this.B,this.C]){t.clearUpdateRanges();t.addUpdateRange(0,n*4);t.needsUpdate=true}}
}
// Tyre marks: rubber laid in streaks, denser at the edges of the tread, thinner where the tyre skips
export class Skids{constructor(n=9000){this.n=n;this.k=0;this.last={};this.p=new Float32Array(n*12);this.al=new Float32Array(n*12);const ix=[];for(let i=0;i<n;i++){const b=i*4;ix.push(b,b+2,b+1,b+1,b+2,b+3)}const g=new THREE.BufferGeometry();this.P=new THREE.BufferAttribute(this.p,3).setUsage(THREE.DynamicDrawUsage);this.L=new THREE.BufferAttribute(this.al,3).setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',this.P);g.setAttribute('aL',this.L);g.setIndex(ix);
    const m=setup(new THREE.MeshBasicMaterial({color:0x050505,side:THREE.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),'skid',sh=>{sh.uniforms.uNoise=U.uNoise;inject(sh,'vertexShader',[['#include <common>','#include <common>\nattribute vec3 aL;varying vec3 vL;'],['#include <begin_vertex>','#include <begin_vertex>\nvL=aL;']]);inject(sh,'fragmentShader',[['#include <common>','#include <common>\nvarying vec3 vL;uniform sampler2D uNoise;'],['#include <map_fragment>',`float u=vL.y,st=texture2D(uNoise,vec2(u*.085+.3,vL.z*.0032)).g,sk=texture2D(uNoise,vec2(vL.z*.031,.7)).r;
      diffuseColor.a=vL.x*smoothstep(1.,.80,abs(u))*mix(.62,1.12,smoothstep(.30,.62,st))*mix(.72,1.06,smoothstep(.34,.52,sk))*(.80+.20*u*u);`]])},false);this.m=new THREE.Mesh(g,m);this.m.frustumCulled=false;this.m.renderOrder=0;G.scene.add(this.m)}
  // a mark fades in where the tyre starts to slide and fades out where it grips again
  add(id,x,y,z,nx,nz,a){const l=this.last[id],end=a<=.02;if(end){if(!l)return;a=0}if(l){const d=Math.hypot(x-l.x,z-l.z);if(d<(end?.08:.35)){if(end)this.last[id]=null;return}if(d>4){this.last[id]=end?null:{x,y,z,nx,nz,a:0,s:0};return}const k=this.k,w=.155,s=l.s+d;this.p.set([l.x+l.nx*w,l.y,l.z+l.nz*w,l.x-l.nx*w,l.y,l.z-l.nz*w,x+nx*w,y,z+nz*w,x-nx*w,y,z-nz*w],k*12);this.al.set([l.a,1,l.s,l.a,-1,l.s,a,1,s,a,-1,s],k*12);this.k=(k+1)%this.n;this.P.addUpdateRange(k*12,12);this.L.addUpdateRange(k*12,12);this.P.needsUpdate=this.L.needsUpdate=true;this.last[id]=end?null:{x,y,z,nx,nz,a,s};return}this.last[id]={x,y,z,nx,nz,a:0,s:0}}
  clear(){this.al.fill(0);this.L.clearUpdateRanges();this.L.needsUpdate=true;this.last={}}
}
