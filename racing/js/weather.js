// Weather that is not a surface: falling rain, petals and leaves on the wind, and light cones under the street lamps.
import * as THREE from 'three';
import {G,U,FOG_F,SHU,SUNVIS,LATE} from './gfx.js';
import {rng} from './util.js';
import {lampSpots} from './track.js';

export const WEATHER={clear:'בהיר',rain:'גשם',fog:'ערפל'};
const quadI=(n,seed)=>{const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);const R=rng(seed),a=new Float32Array(n*4);for(let i=0;i<a.length;i++)a[i]=R();g.setAttribute('aR',new THREE.InstancedBufferAttribute(a,4));g.instanceCount=n;return g};
const ADD={transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,side:THREE.DoubleSide};
const LAMP='uniform vec3 uLampK;uniform sampler2D uForest;vec3 lampAt(vec3 p){return uLampK*texture2D(uForest,(p.xz+vec2(1300.,1500.))/2600.).b;}';
export class Weather{
  constructor(track){this.v=new THREE.Vector3();this.pc=new THREE.Vector3();
    const base=()=>({uSun:U.uSun,uFogCol:U.uFogCol,uFogSun:U.uFogSun,uFogDen:U.uFogDen,uCam:U.uCam,uSunCol:U.uSunCol,uLampK:U.uLampK,uForest:U.uForest,uTime:U.uTime,off:{value:new THREE.Vector3()},rel:{value:new THREE.Vector3(0,-1,0)},near:{value:2.6},tDep:U.tDep,uPx:U.uPx});
    const mk=(n,seed,vs,fs)=>{const m=new THREE.Mesh(quadI(n,seed),new THREE.ShaderMaterial({...ADD,uniforms:base(),vertexShader:vs,fragmentShader:fs}));m.frustumCulled=false;m.renderOrder=6;m.visible=false;G.late.add(m);return m};
    this.rain=mk(8000,4,`attribute vec4 aR;uniform vec3 uCam,off,rel;uniform float near;varying vec3 vFogV,vL;varying vec2 vQ;varying float vA;${LAMP}
      void main(){const vec3 B=vec3(30.,17.,30.);vec3 p=mod(aR.xyz*B+off,B)-B*.5;float d=length(p);vec3 dir=normalize(rel),sd=normalize(cross(dir,p)+1e-5);float ln=clamp(length(rel)*.012,.10,.75)*(.6+.8*aR.w);p+=dir*position.y*ln+sd*position.x*(.0022+d*.00075);
      vFogV=p;vQ=position.xy;vA=smoothstep(near,near+2.,d)*(1.-smoothstep(11.,15.,d));vL=lampAt(p+uCam);gl_Position=projectionMatrix*viewMatrix*vec4(p+uCam,1.);}`,
      LATE+`varying vec3 vL;varying vec2 vQ;varying float vA;uniform vec3 uSunCol;${FOG_F}void main(){if(behind()<0.)discard;float a=(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y)*vA*.34;float m=max(dot(normalize(vFogV),uSun),0.);vec3 c=uFogCol*1.5+uFogSun*pow(m,5.)*1.6+uSunCol*(.10+pow(m,12.)*2.)+vL*.22;gl_FragColor=vec4(c*a,a*.55);}`);
    this.leaf=mk(420,9,`attribute vec4 aR;uniform vec3 uCam,off;uniform float uTime;varying vec3 vFogV,vL,vC,vN;varying vec2 vQ;varying float vA;${LAMP}
      void main(){const vec3 B=vec3(52.,11.,52.);vec3 p=mod(aR.xyz*B+off*(.75+.5*aR.w),B)-B*.5;float t=uTime*(1.2+2.6*aR.w)+aR.x*40.;p+=vec3(sin(t*.7),sin(t)*.5,cos(t*.6))*.7;float d=length(p);
      vec3 a=normalize(vec3(sin(t),cos(t*.8),sin(t*.6+2.))),b=normalize(cross(a,vec3(.3,.8,.5)));float pk=step(aR.w,.72);float z=mix(.045,.030,pk);vN=cross(a,b);
      vC=pk>.5?mix(vec3(.85,.42,.50),vec3(.95,.72,.76),aR.y):mix(vec3(.45,.17,.03),vec3(.42,.36,.05),aR.y);vec3 q=p+(a*position.x+b*position.y*.62)*z;vFogV=q;vQ=position.xy;vA=smoothstep(2.5,4.5,d)*(1.-smoothstep(18.,26.,d));vL=lampAt(p+uCam);gl_Position=projectionMatrix*viewMatrix*vec4(q+uCam,1.);}`,
      LATE+`varying vec3 vL,vC,vN;varying vec2 vQ;varying float vA;uniform vec3 uSunCol;${FOG_F}void main(){if(dot(vQ,vQ)>1.||behind()<0.)discard;float a=vA;vec3 c=vC*(uSunCol*(.35+.65*abs(dot(normalize(vN),uSun)))*2.2+uFogCol*1.1+vL*.8);gl_FragColor=vec4(aerial(c)*a,a);}`);
    // dust in the air: each speck lights up only where the sun really reaches it, so beams between the stands and trees fill with glints
    this.mote=mk(700,31,SUNVIS+`attribute vec4 aR;uniform vec3 uCam,off,rel,uSun;uniform float uTime,near;varying vec3 vFogV,vL;varying vec2 vQ;varying float vA,vS;${LAMP}
      void main(){const vec3 B=vec3(24.,8.,24.);vec3 p=mod(aR.xyz*B+off,B)-B*.5;float t=uTime*(.5+aR.w)+aR.x*40.;p+=vec3(sin(t),sin(t*.7+1.),cos(t*.8))*.3;float d=length(p);vec3 dir=normalize(rel+1e-4),sd=normalize(cross(dir,p)+1e-5);
      float z=.0028+.0040*aR.y*aR.y,w=max(z,d*.0011),ln=w+min(length(rel)*.0045,.13);vFogV=p;vQ=position.xy;vS=sunAt(p+uCam);vL=lampAt(p+uCam);vA=smoothstep(near,near+1.2,d)*(1.-smoothstep(8.,12.,d))*z*z/(w*w)*min(1.,(w*3.)/ln);p+=dir*position.y*ln+sd*position.x*w;gl_Position=projectionMatrix*viewMatrix*vec4(p+uCam,1.);}`,
      LATE+`varying vec3 vL;varying vec2 vQ;varying float vA,vS;uniform vec3 uSunCol;${FOG_F}void main(){if(behind()<0.)discard;float a=(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y)*vA,m=max(dot(normalize(vFogV),uSun),0.);gl_FragColor=vec4((uSunCol*vS*(.10+1.6*pow(m,5.)+5.*pow(m,40.))+vL*.22)*a,0.);}`);
    Object.assign(this.mote.material.uniforms,SHU);
    // light cones and halos
    const L=lampSpots(track).filter(l=>l[2]);const n=L.length,P=new Float32Array(n*3);L.forEach(([i,d,,s],k)=>{const y=track.yaw[i],lx=-s*2.3,x=track.px[i]+track.nx[i]*d,z=track.pz[i]+track.nz[i]*d;P.set([x+Math.cos(y)*lx,track.surfY(i,Math.max(-22,Math.min(22,d)))+8.42,z-Math.sin(y)*lx],k*3)});
    const cg=new THREE.InstancedBufferGeometry(),c0=new THREE.CylinderGeometry(.16,3.7,8.6,24,1,true).translate(0,-4.3,0);for(const k of['position','normal'])cg.setAttribute(k,c0.attributes[k]);cg.setIndex(c0.index);cg.setAttribute('aP',new THREE.InstancedBufferAttribute(P,3));cg.instanceCount=n;
    const hg=quadI(n,1);hg.setAttribute('aP',new THREE.InstancedBufferAttribute(P,3));this.glow={value:0};const un={...base(),k:this.glow};
    const add={...ADD,side:THREE.FrontSide};// alpha stays 0: adds light and leaves the road gloss mask alone
    this.cone=new THREE.Mesh(cg,new THREE.ShaderMaterial({...add,uniforms:un,vertexShader:`attribute vec3 aP;varying vec3 vP,vN;varying float vH;void main(){vP=position+aP;vN=normal;vH=-position.y/8.6;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      fragmentShader:`varying vec3 vP,vN;varying float vH;uniform vec3 uCam;uniform float k,uFogDen;void main(){vec3 v=uCam-vP;float d=length(v);float f=pow(abs(dot(normalize(vN.xz),normalize(v.xz+1e-4))),2.6);float a=f*pow(1.-vH,1.5)*smoothstep(0.,.03,vH)*smoothstep(3.,9.,d)*exp(-d*(uFogDen+.004));gl_FragColor=vec4(vec3(1.,.70,.40)*a*k,0.);}`}));
    this.halo=new THREE.Mesh(hg,new THREE.ShaderMaterial({...add,uniforms:un,vertexShader:`attribute vec3 aP;varying vec2 vQ;varying float vD;uniform vec3 uCam;void main(){vQ=position.xy;vD=distance(aP,uCam);vec4 p=viewMatrix*vec4(aP,1.);p.xy+=position.xy*2.6;p.z+=.4;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec2 vQ;varying float vD;uniform float k,uFogDen;void main(){float r=length(vQ);float a=pow(max(1.-r,0.),3.)*exp(-vD*(uFogDen*.7+.001))*smoothstep(3.,10.,vD);gl_FragColor=vec4(vec3(1.,.70,.40)*a*k*2.2,0.);}`}));
    // fireworks behind the stands in the dark
    {const N=7,Q=220,g=quadI(N*Q,77),b=new Float32Array(N*Q);for(let i=0;i<b.length;i++)b[i]=i/Q|0;g.setAttribute('aB',new THREE.InstancedBufferAttribute(b,1));const c=[298,446,684,914,1088,1246,track.start].map((i,k)=>{const d=k%2?120:-120;return new THREE.Vector3(track.px[i]+track.nx[i]*d,0,track.pz[i]+track.nz[i]*d)});
      this.fw=new THREE.Mesh(g,new THREE.ShaderMaterial({...add,uniforms:{...base(),ce:{value:c}},vertexShader:`attribute vec4 aR;attribute float aB;uniform vec3 ce[7],uCam;uniform float uTime;varying vec2 vQ;varying vec3 vC;float h(float x){return fract(sin(x*127.1)*43758.5453);}
        void main(){float T=uTime/(3.4+aB*.23)+aB*.37,n=floor(T)+aB*17.,t=fract(T)*3.4;vec3 c=ce[int(aB)]+vec3(h(n)-.5,0.,h(n+3.)-.5)*110.;c.y=88.+45.*h(n+5.);float u=aR.x*2.-1.,a=aR.y*6.283,R=(22.+16.*h(n+7.))*(aR.z>.5?1.:.62+.4*aR.w);float e=max(t-.7,0.);vec3 d=vec3(sqrt(1.-u*u)*cos(a),u,sqrt(1.-u*u)*sin(a));vec3 p=t<.7?vec3(c.x,mix(4.,c.y,1.-pow(1.-t/.7,2.))-aR.w*5.,c.z):c+d*R*(1.-exp(-e*2.6))-vec3(0.,3.4*e*e,0.);
        float life=t<.7?.35*step(aR.z,.2):exp(-e*1.35)*smoothstep(2.7,1.7,e)*(.55+.45*sin(uTime*30.+aR.w*90.));float k=h(n+9.);vec3 c1=k<.25?vec3(1.,.38,.04):k<.5?vec3(1.,.04,.07):k<.75?vec3(.05,.30,1.):vec3(.55,.05,1.);vC=mix(c1,vec3(1.,.62,.22),aR.z>.5?.0:.45)*life*step(.35,h(n+11.))*46.;vQ=position.xy;vec4 q=viewMatrix*vec4(p,1.);float sz=max(.6,-q.z*.0050);if(aR.w<.012){q.xyz=(viewMatrix*vec4(c,1.)).xyz;sz=R*1.5;vC*=t<.7?0.:.030*exp(-e*3.)/max(life,.02)*step(0.,e);vC=c1*46.*step(.35,h(n+11.))*(t<.7?0.:.045*exp(-e*2.6));}q.xy+=position.xy*sz;gl_Position=vC.r+vC.g+vC.b<.01?vec4(2.,2.,2.,1.):projectionMatrix*q;}`,
        fragmentShader:'varying vec2 vQ;varying vec3 vC;void main(){float r=max(1.-length(vQ),0.);gl_FragColor=vec4(vC*r*r,0.);}'}));this.fw.frustumCulled=false;this.fw.renderOrder=3;this.fw.visible=false;G.scene.add(this.fw)}
    for(const m of[this.cone,this.halo]){m.frustumCulled=false;m.renderOrder=4;G.scene.add(m)}for(const m of[this.halo,this.fw])m.layers.enable(1)}
  // w: weather id, t: the active time of day
  set(w,t){this.w=w;this.rain.visible=w==='rain';this.leaf.visible=w!=='rain';this.mote.visible=w!=='rain';this.fw.visible=!!(t.gain||t.dk)&&w==='clear';this.base=w==='rain'?1.9:w==='fog'?.7:1.15;this.glow.value=t.lamp?Math.min(1,t.lamp/9)*(w==='fog'?.62:w==='rain'?.42:.16)*(t.gain?1:.7):0;this.cone.visible=this.halo.visible=this.glow.value>0}
  update(dt,cam,cut,inside){const T=U.uTime.value,g=U.uWind.value=this.base*(.72+.30*Math.sin(T*.37)+.22*Math.sin(T*.91+1.3)*Math.sin(T*.23)+.10*Math.sin(T*2.3));
    this.v.copy(cam.position).sub(this.pc);if(cut||this.v.lengthSq()>25)this.v.set(0,0,0);const cv=this.v.clone().divideScalar(Math.max(dt,.004));this.pc.copy(cam.position);
    const go=(m,B,vx,vy,vz)=>{if(!m.visible)return;const u=m.material.uniforms,o=u.off.value;o.x=((o.x+vx*dt-this.v.x)%B[0]+B[0])%B[0];o.y=((o.y+vy*dt-this.v.y)%B[1]+B[1])%B[1];o.z=((o.z+vz*dt-this.v.z)%B[2]+B[2])%B[2];u.rel.value.set(vx-cv.x,vy-cv.y,vz-cv.z);u.near.value=inside?2.8:1.4};
    go(this.rain,[30,17,30],g*2.6,-12.5,g*1.5);go(this.leaf,[52,11,52],g*3.4,-.55,g*1.9);go(this.mote,[24,8,24],g*.8,-.05,g*.5);this.rain.geometry.instanceCount=G.q.rain}
}
