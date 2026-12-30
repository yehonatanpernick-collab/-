// Drift rules: clipping zones, chains, multipliers. No rendering here except the painted zones.
import * as THREE from 'three';
import {G,U,setup,inject} from './gfx.js';
import {HALF} from './track.js';
import {clamp} from './util.js';
export function findZones(t){const Z=[],n=t.n;let i=0;while(i<n){if(Math.abs(t.curv[i])<.0085){i++;continue}const s=Math.sign(t.curv[i]);let j=i;while(j<n&&t.curv[j]*s>.0085)j++;const len=j-i;if(len>7){const m=(i+j)>>1,h=Math.min(9,Math.max(4,len>>2));Z.push({i0:m-h,i1:m+h,d:s*(HALF-1.7),in:true});const e=Math.min(n-2,j+2);Z.push({i0:e-7,i1:Math.min(n-1,e+7),d:-s*(HALF-1.6),in:false})}i=j+1}return Z}
export const DEG=57.2958;
export class DriftScore{
  constructor(k=1){this.k=k;this.reset()}
  reset(){this.total=0;this.chain=0;this.mult=1;this.t=0;this.gap=0;this.best=0;this.off=0;this.ang=0;this.z=-1;this.on=false;this.near=false}
  bank(){const p=Math.round(this.chain*this.mult);this.total+=p;this.best=Math.max(this.best,p);this.chain=0;this.mult=1;this.t=0;return p}
  // returns null or [event, points]
  update(dt,v,zones,others){const L=v.loc,a=this.ang=v.vx>2?Math.abs(v.beta)*DEG:0;const lost=this.chain>40&&(v.hit>.2&&v.hitImp>3.6||Math.abs(v.vx)<2&&Math.abs(v.vy)>3||this.off>1.4);
    this.off=L.surf>=2?this.off+dt:0;if(lost){const p=Math.round(this.chain*this.mult);this.chain=0;this.mult=1;this.t=0;this.on=false;return['lost',p]}
    this.on=a>11&&v.speed>7.5&&L.surf<2;let ev=null;
    if(this.on){this.gap=0;this.t+=dt;const wall=Math.min(L.wL-L.d,L.wR+L.d)<3.1?1.35:1;this.near=false;for(const o of others)if(o!==v&&(o.x-v.x)**2+(o.z-v.z)**2<64&&Math.abs(o.beta)>.15){this.near=true;break}
      this.chain+=v.speed*Math.min(a,62)*.26*wall*(this.near?1.5:1)*this.k*dt;this.mult=Math.max(this.mult,Math.min(4,1+Math.floor(this.t/1.5)*.25+(this.zb||0)));
      const z=zones.findIndex(z=>L.i>=z.i0&&L.i<=z.i1&&Math.abs(L.d-z.d)<2.1);if(z>=0&&z!==this.z){this.z=z;const p=Math.round((zones[z].in?300:220)*this.k);this.chain+=p;this.zb=(this.zb||0)+.25;ev=['zone',p]}
      if(this.t>14){this.zb=0;ev=['bank',this.bank()]}}// a perfect chain pays out and starts again
    else if(this.chain>0){this.gap+=dt;if(this.gap>1.7){this.zb=0;const c=this.chain;if(c<40){this.chain=0;this.mult=1;this.t=0}else ev=['bank',this.bank()]}}
    if(!this.chain)this.zb=0;return ev}
}
// chevrons painted on the asphalt, glowing when a car slides through them
export class ZoneMarks{constructor(t,Z){const p=[],a=[],ix=[];this.glow=new Float32Array(Z.length);this.Z=Z;const id=[];Z.forEach((z,q)=>{const w=1.25;for(let i=z.i0;i<=z.i1;i++){const j=t.w(i),f=(i-z.i0)*t.ds;for(const s of[-1,1]){const d=z.d+s*w;p.push(t.px[j]+t.nx[j]*d,t.surfY(j,d)+.012,t.pz[j]+t.nz[j]*d);a.push(s,f,(z.i1-z.i0)*t.ds,z.in?1:0);id.push(q)}if(i<z.i1){const b=p.length/3-2;ix.push(b,b+2,b+1,b+1,b+2,b+3)}}});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('aZ',new THREE.Float32BufferAttribute(a,4));this.id=id;this.A=new THREE.BufferAttribute(new Float32Array(id.length),1);g.setAttribute('aG',this.A);g.setIndex(ix);this.k={value:1};
    const m=setup(new THREE.MeshBasicMaterial({transparent:true,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-1.5}),'zones',sh=>{sh.uniforms.uNoise=U.uNoise;sh.uniforms.uK=this.k;inject(sh,'vertexShader',[['#include <common>','#include <common>\nattribute vec4 aZ;attribute float aG;varying vec4 vZ;varying float vG;'],['#include <begin_vertex>','#include <begin_vertex>\nvZ=aZ;vG=aG;']]);inject(sh,'fragmentShader',[['#include <common>','#include <common>\nvarying vec4 vZ;varying float vG;uniform sampler2D uNoise;uniform float uK;'],['#include <map_fragment>',`float ed=smoothstep(.93,.97,abs(vZ.x));float ch=fract((vZ.y-abs(vZ.x)*1.1-uTime*vG*5.)/2.4);float w=fwidth(vZ.y)/2.4+.01;float cv=smoothstep(.0,w,ch)*(1.-smoothstep(.42-w,.42+w,ch));float cap=1.-smoothstep(.25,.3,min(vZ.y,vZ.z-vZ.y));float m=max(max(ed,cap),cv*.85);float wr=texture2D(uNoise,vFogV.xz*0.+vZ.xy*vec2(.23,.11)).g;vec3 zc=mix(vec3(.95,.30,.03),vec3(.02,.62,.72),vZ.w);diffuseColor=vec4(zc*(uK+vG*2.),m*(.62+.38*smoothstep(.35,.6,wr))*.86*mix(1.,.10+.75*clamp(-normalize(vFogV).y*2.2,0.,1.),uRain)+vG*.12);`]])},false);
    this.m=new THREE.Mesh(g,m);this.m.frustumCulled=false;this.m.renderOrder=0;G.scene.add(this.m)}
  hit(q){if(q>=0)this.glow[q]=1}
  update(dt){let any=false;for(let i=0;i<this.glow.length;i++)if(this.glow[i]>0){this.glow[i]=Math.max(0,this.glow[i]-dt*.8);any=true}if(any||this.any){for(let i=0;i<this.id.length;i++)this.A.array[i]=this.glow[this.id[i]];this.A.needsUpdate=true}this.any=any}
}
