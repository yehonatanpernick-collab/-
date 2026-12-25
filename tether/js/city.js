// Manhattan, compressed: real street proportions, a midtown and a downtown peak, Broadway, the park, two rivers and a bridge.
import * as THREE from 'three';
import {rng,hash,clamp,smooth} from './util.js';
export const AVE=[[-1200,13],[-950,15],[-690,15],[-430,15],[-170,16],[90,15],[230,10],[370,17],[510,11],[760,15],[1000,15],[1200,13]];
export const ST=80,Z0=-30,Z1=34; // street k runs along z = k*80
export const swOf=k=>((k%8)+8)%8===0?12:7.5;
export const PARK=[-415,-2160,75,-1120]; // x0,z0,x1,z1
const BW=[[-600,-1120],[330,1360]],BWH=12; // Broadway
const SHORE={w:[[-1240,1440],[-430,2760]],e:[[1240,1360],[560,2760]],n:-2440,s:2740};
export const LIM={x0:-1245,x1:1245,z0:SHORE.n,z1:SHORE.s};
const side=(l,p)=>{const[a,b]=l,dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);return((p[0]-a[0])*dz-(p[1]-a[1])*dx)/L}; // + = east of a southbound line
export function clip(poly,l,s,off){const o=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=side(l,a)*s-off,db=side(l,b)*s-off;if(da>=0)o.push(a);if(da*db<0){const t=da/(da-db);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}return o}
export const area=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1]}return Math.abs(a/2)};
const cen=p=>{let x=0,z=0;for(const q of p){x+=q[0];z+=q[1]}return[x/p.length,z/p.length]};
const rect=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
const scale=(p,s,t=s)=>{const c=cen(p);return p.map(q=>[c[0]+(q[0]-c[0])*s,c[1]+(q[1]-c[1])*t])};
const inset=(p,d)=>{const c=cen(p);let r=1e9;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);r=Math.min(r,Math.abs((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/L)}
 if(p.length===4){const w=Math.abs(p[1][0]-p[0][0])/2,h=Math.abs(p[2][1]-p[1][1])/2;if(Math.abs(p[0][1]-p[1][1])<.01&&w>d&&h>d)return scale(p,1-d/w,1-d/h)}return scale(p,Math.max(.1,1-d/r))};
export const onLand=(x,z)=>z>SHORE.n&&z<SHORE.s&&x>LIM.x0&&x<LIM.x1&&(z<SHORE.w[0][1]||side(SHORE.w,[x,z])>0)&&(z<SHORE.e[0][1]||side(SHORE.e,[x,z])<0);
const shoreClip=p=>{if(p.some(q=>q[1]>SHORE.w[0][1]))p=clip(p,SHORE.w,1,14);if(p.length>2&&p.some(q=>q[1]>SHORE.e[0][1]))p=clip(p,SHORE.e,-1,14);return p};

class Geo{constructor(){this.p=[];this.n=[];this.u=[];this.s=[];this.c=[];this.i=[]}
 quad(a,b,c,d,n,uv,s,col,ao=[1,1,1,1]){const k=this.p.length/3;for(const[j,v]of[a,b,c,d].entries()){this.p.push(v[0],v[1],v[2]);this.n.push(n[0]*127,n[1]*127,n[2]*127,0);this.u.push(uv[j*2],uv[j*2+1]);this.s.push(...s);this.c.push(col[0]*255,col[1]*255,col[2]*255,ao[j]*255)}
  // wind so the face looks along n
  const e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],f=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],x=(e[1]*f[2]-e[2]*f[1])*n[0]+(e[2]*f[0]-e[0]*f[2])*n[1]+(e[0]*f[1]-e[1]*f[0])*n[2];x>0?this.i.push(k,k+1,k+2,k,k+2,k+3):this.i.push(k,k+2,k+1,k,k+3,k+2)}
 cap(poly,y,s,col,up=1,ao=1){const k=this.p.length/3;for(const q of poly){this.p.push(q[0],y,q[1]);this.n.push(0,127*up,0,0);this.u.push(q[0],q[1]);this.s.push(...s);this.c.push(col[0]*255,col[1]*255,col[2]*255,ao*255)}
  let ar=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];ar+=a[0]*b[1]-b[0]*a[1]}const f=(ar<0)===(up>0);for(let i=1;i<poly.length-1;i++)f?this.i.push(k,k+i,k+i+1):this.i.push(k,k+i+1,k+i)}
 // walls of a convex prism; top may be a different polygon of the same size (taper)
 walls(poly,y0,y1,st,seed,bay,fh,col,o={}){const top=o.top||poly,c=cen(poly),base=o.base??y0;
  for(let i=0;i<poly.length;i++){let j=(i+1)%poly.length,a=poly[i],b=poly[j],A=top[i],B=top[j];let L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.05)continue;let nx=(b[1]-a[1])/L,nz=-(b[0]-a[0])/L;if((nx*(a[0]-c[0])+nz*(a[1]-c[1])<0)!==!!o.inner){nx=-nx;nz=-nz}
   if((b[0]-a[0])*nz-(b[1]-a[1])*nx<0){[a,b]=[b,a];[A,B]=[B,A]}let n=[nx,0,nz];
   if(o.top){const ma=[(a[0]+b[0]-A[0]-B[0])/2,(a[1]+b[1]-A[1]-B[1])/2],k=(ma[0]*nx+ma[1]*nz)/(y1-y0),l=Math.hypot(1,k);n=[nx/l,k/l,nz/l]}
   let s,u;if(st>9){s=[st,seed,20,40];u=[0,y0-base,L,y0-base,L,y1-base,0,y1-base]}else{const m=Math.max(1,Math.round(L/bay));s=[st,seed,clamp(L/m*20,1,255),clamp(fh*40,1,255)];u=[0,(y0-base)/fh,m,(y0-base)/fh,m,(y1-base)/fh,0,(y1-base)/fh]}
   this.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[B[0],y1,B[1]],[A[0],y1,A[1]],n,u,s,col)}}
 box(x,y,z,w,h,d,st,col,seed=0){const p=rect(x-w/2,z-d/2,x+w/2,z+d/2);this.walls(p,y,y+h,st,seed,1,1,col);this.cap(p,y+h,[st,seed,20,40],col)}
 ring(poly,y0,y1,out,st,col){const o=scaleOut(poly,out);this.walls(o,y0,y1,st,0,1,1,col);for(let i=0;i<poly.length;i++){const j=(i+1)%poly.length;for(const[y,u]of[[y1,1],[y0,-1]])this.quad([poly[i][0],y,poly[i][1]],[poly[j][0],y,poly[j][1]],[o[j][0],y,o[j][1]],[o[i][0],y,o[i][1]],[0,u,0],[0,0,1,0,1,1,0,1],[st,0,20,40],col,u<0?[.4,.4,.7,.7]:undefined)}}
 mesh(m){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.p),3));g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(this.n),4,true));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(this.u),2));g.setAttribute('aS',new THREE.BufferAttribute(new Uint8Array(this.s),4));g.setAttribute('aC',new THREE.BufferAttribute(new Uint8Array(this.c),4,true));g.setIndex(new THREE.BufferAttribute(this.p.length/3>65535?new Uint32Array(this.i):new Uint16Array(this.i),1));g.computeBoundingSphere();const o=new THREE.Mesh(g,m);o.matrixAutoUpdate=false;for(const k of['p','n','u','s','c','i'])this[k]=null;return o}}
const scaleOut=(p,d)=>{const c=cen(p);if(p.length===4&&Math.abs(p[0][1]-p[1][1])<.01){const w=Math.abs(p[1][0]-p[0][0])/2,h=Math.abs(p[2][1]-p[1][1])/2;return scale(p,1+d/w,1+d/h)}const r=Math.sqrt(area(p)/3);return scale(p,1+d/r)};

const BRICK=[[.62,.25,.15],[.52,.20,.13],[.70,.36,.23],[.74,.55,.38],[.80,.68,.52],[.42,.22,.17],[.66,.44,.31],[.78,.75,.70]],STONE=[[.62,.56,.46],[.56,.51,.43],[.66,.62,.55],[.52,.44,.35]],CONC=[[.62,.60,.56],[.52,.51,.50],[.70,.66,.58],[.42,.38,.34]],METAL=[[.30,.32,.34],[.18,.19,.21],[.42,.40,.36],[.26,.24,.22]];
export function build(){
 const R=rng(41),pick=a=>a[R()*a.length|0],CH=320,chunks=new Map(),solids=[],props=[],ads=[];
 const geo=(x,z)=>{const k=Math.floor(x/CH)+','+Math.floor(z/CH);let g=chunks.get(k);if(!g)chunks.set(k,g=new Geo());return g};
 const solid=(poly,y0,y1,o)=>{let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;const c=cen(poly),E=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);x0=Math.min(x0,a[0]);x1=Math.max(x1,a[0]);z0=Math.min(z0,a[1]);z1=Math.max(z1,a[1]);if(L<.05)continue;let nx=(b[1]-a[1])/L,nz=-(b[0]-a[0])/L;if(nx*(a[0]-c[0])+nz*(a[1]-c[1])<0){nx=-nx;nz=-nz}E.push([nx,nz,nx*a[0]+nz*a[1]])}const s={E,y0,y1,x0,x1,z0,z1,poly,...o};solids.push(s);return s};
 const prop=(t,x,y,z,r=0,s=1,c)=>props.push({t,x,y,z,r,s,c});
 const peak=(x,z)=>{const m=Math.exp(-(((x-120)/520)**2+((z+430)/560)**2)),d=Math.exp(-(((x-40)/420)**2+((z-2130)/430)**2)),p=Math.exp(-(((z+1060)/90)**2+((x+150)/420)**2));return Math.max(m*150,d*165,p*110)};
 // ---- one building
 function tower(poly,h,st,base=.16){const c=cen(poly),g=geo(...c),seed=R()*255|0,a=area(poly);let col=st===0||st===4?pick(BRICK):st===1?pick(STONE):st===2?pick(METAL):pick(CONC),fh=st===4?3.3:st===0?3.25:st===1?3.7:3.9,bay=st===2?1.5+R()*1.2:st===3?3.2+R()*2.4:st===1?2.1+R()*.7:2.4+R()*1.1;
  h=Math.round(h/fh)*fh;const tiers=[];
  if(st===1&&h>42){let p=poly,y=0,n=h>110?4:h>70?3:2,sc=[1,.82,.8,.74];const fr=n===4?[.3,.22,.2,.28]:n===3?[.42,.28,.30]:[.62,.38];for(let i=0;i<n;i++){if(i)p=scale(p,sc[i],sc[i]*(.96+R()*.08));const y1=i===n-1?h:y+Math.round(h*fr[i]/fh)*fh;tiers.push([p,y,y1]);y=y1}}
  else if((st===2||st===3)&&h>60&&R()<.55){const y=Math.round((12+R()*16)/fh)*fh;tiers.push([poly,0,y],[scale(poly,.72+R()*.14,.72+R()*.14),y,h])}
  else tiers.push([poly,0,h]);
  const trim=st===2?[.25,.26,.28]:st===3?col:[.60,.56,.48],ts=st===2?12:11;
  tiers.forEach(([p,y0,y1],i)=>{const last=i===tiers.length-1,b=base,par=st===2?.6:1.05;g.walls(p,y0+b,y1+b,st,seed,bay,fh,col,{base:b});
   g.walls(p,y1+b,y1+b+par,ts,seed,1,1,trim);const q=inset(p,.35);g.walls(q,y1+b,y1+b+par,ts,seed,1,1,trim,{inner:true});for(let k=0;k<p.length;k++){const j=(k+1)%p.length,Y=y1+b+par;g.quad([p[k][0],Y,p[k][1]],[p[j][0],Y,p[j][1]],[q[j][0],Y,q[j][1]],[q[k][0],Y,q[k][1]],[0,1,0],[0,0,3,0,3,.35,0,.35],[ts,seed,20,40],trim)}
   g.cap(q,y1+b+.02,[10,seed,20,40],[.75,.73,.70],1,.85);
   if(st===0||st===4||st===1){g.ring(p,y1+b-.55,y1+b+.12,st===1?.35:.62,11,trim);if(st!==4&&y0===0)g.ring(p,fh*1+b-.12,fh+b+.12,.14,11,trim);if(st===0&&h>26)g.ring(p,y1+b-fh*2-.1,y1+b-fh*2+.1,.12,11,trim)}
   solid(p,y0+(i?0:-1),y1+b+(last?.0:0),{b:1,par:y1+b+par})});
  // roof furniture on the last tier
  const[p,,y]=tiers.at(-1),Y=y+base,cc=cen(p),w=Math.sqrt(area(p));
  if(w>9){const bw=Math.min(w*.32,7+R()*4),bd=Math.min(w*.26,6),bh=st>=2&&h>50?5+R()*3:3;const ox=(R()-.5)*w*.25,oz=(R()-.5)*w*.25;g.box(cc[0]+ox,Y,cc[1]+oz,bw,bh,bd,st===2?12:13,[.55,.53,.5]);solid(rect(cc[0]+ox-bw/2,cc[1]+oz-bd/2,cc[0]+ox+bw/2,cc[1]+oz+bd/2),Y-1,Y+bh);
   if((st===0||st===1)&&h>19&&h<150&&R()<.75){const s=.85+R()*.4;prop('tank',cc[0]-ox*1.1+(ox>0?-1:1)*w*.18,Y,cc[1]-oz*1.1+(oz>0?-1:1)*w*.14,R()*6,s)}
   const n=Math.min(6,w/6|0);for(let i=0;i<n;i++){const x=cc[0]+(R()-.5)*w*.66,z=cc[1]+(R()-.5)*w*.6;if(Math.abs(x-cc[0]-ox)<bw/2+1.4&&Math.abs(z-cc[1]-oz)<bd/2+1.4)continue;prop('ac',x,Y,z,(R()*4|0)*Math.PI/2,.8+R()*.8)}
   if(h>120&&R()<.6)prop('mast',cc[0]+ox,Y+bh,cc[1]+oz,0,.7+R()*.8)}
  // iron fire escapes on the street face of old walk-ups
  if((st===0||st===4)&&h<34&&poly.length===4&&R()<.62){const s=c[1]<Math.round(c[1]/ST)*ST?1:-1,fz=s>0?poly[2][1]:poly[0][1],x=c[0]+(R()-.5)*3;if(Math.abs(poly[1][0]-poly[0][0])>8)for(let f=1;f<Math.floor(h/fh);f++)prop('esc',x,base+f*fh+.55,fz,s>0?0:Math.PI,1,f%2)}
 }
 // ---- landmarks (original massing inspired by the skyline)
 const marks=[{x:-170+130,z:-120,w:100,d:50,k:'spire'},{x:440,z:-600,w:52,d:52,k:'crown'},{x:-300,z:2000,w:62,d:56,k:'prism'},{x:-300,z:-1080,w:26,d:26,k:'needle'},{x:20-60,z:-1080,w:30,d:26,k:'needle2'},{x:300,z:-840,w:40,d:50,k:'slab'}];
 const hit=p=>{const c=cen(p);return marks.some(m=>p.some(q=>Math.abs(q[0]-m.x)<m.w/2+4&&Math.abs(q[1]-m.z)<m.d/2+4)||Math.abs(c[0]-m.x)<m.w/2+4&&Math.abs(c[1]-m.z)<m.d/2+4)};
 for(const m of marks){const g=geo(m.x,m.z),r=(w,d)=>rect(m.x-w/2,m.z-d/2,m.x+w/2,m.z+d/2),S=[.64,.59,.50],tier=(w,d,y0,y1,st=1,fh=3.8,col=S,bay=2.3)=>{const p=r(w,d);g.walls(p,y0,y1,st,90,bay,fh,col,{base:0});g.cap(p,y1,[10,40,20,40],[.7,.68,.64]);if(st<2)g.ring(p,y1-.8,y1+.1,.4,11,S);solid(p,y0-1,y1,{b:1})};
  if(m.k==='spire'){tier(100,50,.16,22.8);tier(76,44,22.8,79.8);tier(62,38,79.8,110.2);tier(48,34,110.2,281.2);tier(40,28,281.2,307.8);tier(30,22,307.8,323);tier(14,14,323,345,2,3.8,[.4,.4,.4]);const p=r(9,9);g.walls(p,345,372,12,0,1,1,[.6,.6,.62],{top:r(4,4)});solid(p,344,372);prop('mast',m.x,372,m.z,0,2.6)}
  if(m.k==='crown'){tier(52,52,.16,57);tier(42,42,57,117.8);tier(30,30,117.8,231.8,1,3.8,[.70,.68,.64]);let w=30,y=231.8;for(let i=0;i<6;i++){const w2=w*.80,p=r(w,w);g.walls(p,y,y+8.5,i%2?12:2,200,1.6,4.2,[.78,.79,.82],{top:r(w2+1,w2+1)});g.cap(r(w2+1,w2+1),y+8.5,[12,0,20,40],[.7,.7,.72]);solid(r((w+w2)/2,(w+w2)/2),y,y+8.5);w=w2;y+=8.5}g.walls(r(w,w),y,y+44,12,0,1,1,[.8,.81,.84],{top:r(.4,.4)});solid(r(w*.6,w*.6),y,y+30)}
  if(m.k==='prism'){tier(62,56,.16,42,2,4.2,[.35,.4,.44],1.5);const n=8,a=[],b=[];for(let i=0;i<n;i++){const t=i*Math.PI/4+Math.PI/8,q=t+0;a.push([m.x+Math.cos(q)*(i%4===0||i%4===3?34:31)*.92,m.z+Math.sin(q)*30]);b.push([m.x+Math.cos(q)*21,m.z+Math.sin(q)*21])}g.walls(a,42,405,2,120,1.5,4.2,[.36,.42,.47],{base:0,top:b});g.cap(b,405,[10,0,20,40],[.6,.6,.6]);const mid=t=>a.map((p,i)=>[p[0]+(b[i][0]-p[0])*t,p[1]+(b[i][1]-p[1])*t]);for(let i=0;i<8;i++)solid(mid((i+.5)/8),42+363*i/8-(i?0:1),42+363*(i+1)/8,{b:1});prop('mast',m.x,405,m.z,0,4)}
  if(m.k==='needle')tier(26,26,.16,418,3,4.4,[.80,.78,.74],6.4);
  if(m.k==='needle2'){tier(30,26,.16,250,2,4,[.4,.36,.3],1.6);tier(24,20,250,330,2,4,[.4,.36,.3],1.6);tier(18,14,330,388,2,4,[.4,.36,.3],1.6)}
  if(m.k==='slab'){tier(40,50,.16,18,2,4,[.2,.2,.2],1.5);tier(28,46,18,238,2,3.9,[.14,.13,.12],1.5)}}
 // ---- pads (raised sidewalks) and lots
 const pads=[],pad=(p,k)=>{if(p.length>2&&area(p)>60)pads.push({p,k})};
 const blocks=[];
 for(let i=0;i<AVE.length-1;i++)for(let k=Z0;k<Z1;k++){const x0=AVE[i][0]+AVE[i][1],x1=AVE[i+1][0]-AVE[i+1][1],z0=k*ST+swOf(k),z1=(k+1)*ST-swOf(k+1),mx=(x0+x1)/2,mz=(z0+z1)/2;
  if(mz<SHORE.n+20||mz>SHORE.s)continue;if(mx>PARK[0]&&mx<PARK[2]&&mz>PARK[1]&&mz<PARK[3])continue;
  let full=shoreClip(rect(x0,z0,x1,z1));if(full.length<3||area(full)<300)continue;
  const cut=mz>BW[0][1]&&mz<BW[1][1]?[1,-1]:[0];
  for(const s of cut){const p=s?clip(full,BW,s,BWH):full;if(p.length<3||area(p)<150)continue;pad(p,1);blocks.push(p);
   // lots
   const X0=x0+4.6,X1=x1-4.6,Z0_=z0+3.6,Z1_=z1-3.6,D=Z1_-Z0_,pk=peak(mx,mz);
   const plaza=R()<.03;if(plaza){for(let t=0;t<14;t++){const x=X0+R()*(X1-X0),z=Z0_+R()*D;if(inPoly(p,x,z,2))prop('tree',x,.16,z,R()*6,.7+R()*.5)}continue}
   let x=X0;while(x<X1-7){const big=R()<clamp(pk/130,.03,.75),end=x===X0;let w=big?26+R()*30:end?16+R()*10:(pk<14?6.5+R()*5:11+R()*15);if(X1-x-w<9)w=X1-x;
    const rows=big||end&&R()<.6||w>40?[[Z0_,Z1_]]:[[Z0_,Z0_+D*.46],[Z1_-D*.46,Z1_]];
    for(const[a,b]of rows){let q=rect(x,a,x+w-.02,b);q=shoreClip(q);if(q.length<3)continue;if(s)q=clip(q,BW,s,BWH+4.4);if(q.length<3||area(q)<45||hit(q))continue;
     if(R()<.012)continue; // empty lot
     const c=cen(q),P=peak(...c),v=R();let h=big?Math.max(34,P*(.55+.95*v*v)+20*R()):13+v*v*22+P*.32*(.4+R());const slim=Math.sqrt(area(q));h=Math.min(h,slim*8.5,300);
     let st=h>150?(R()<.62?2:1):h>55?[1,1,2,2,3,0][R()*6|0]:h>24?[0,0,0,1,3,3][R()*6|0]:R()<.6?0:4;if(w<9.5&&h<24)st=4;tower(q,h,st)}
    x+=w}
  }}
 // Broadway bow-tie screens
 {const bx=z=>BW[0][0]+(BW[1][0]-BW[0][0])*(z-BW[0][1])/(BW[1][1]-BW[0][1]);let id=0;for(const s of solids){if(!s.b||s.y1<30||s.y0>5)continue;const c=cen(s.poly);if(c[1]<-560||c[1]>-60)continue;if(Math.abs(c[0]-bx(c[1]))>62)continue;
   const t=[bx(c[1])-c[0]>0?1:-1];for(let i=0;i<s.poly.length;i++){let a=s.poly[i],b=s.poly[(i+1)%s.poly.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<9)continue;let nx=(b[1]-a[1])/L,nz=-(b[0]-a[0])/L;if(nx*(a[0]-c[0])+nz*(a[1]-c[1])<0){nx=-nx;nz=-nz}if(nx*t[0]<.3)continue;if((b[0]-a[0])*nz-(b[1]-a[1])*nx<0)[a,b]=[b,a];
    let y=7;while(y<Math.min(s.y1-8,62)){const hh=8+hash(id,3)*13,w=Math.min(L*.88,hh*(1.1+hash(id,9)));const m=(hash(id,5)-.5)*(L*.92-w),cx=(a[0]+b[0])/2+(b[0]-a[0])/L*m,cz=(a[1]+b[1])/2+(b[1]-a[1])/L*m,dx=(b[0]-a[0])/L*w/2,dz=(b[1]-a[1])/L*w/2,o=.55;const y1=Math.min(y+hh,s.y1-1);
     ads.push({v:[[cx-dx+nx*o,y,cz-dz+nz*o],[cx+dx+nx*o,y,cz+dz+nz*o],[cx+dx+nx*o,y1,cz+dz+nz*o],[cx-dx+nx*o,y1,cz-dz+nz*o]],n:[nx,0,nz],id:id});const g=geo(cx,cz),q=[[cx-dx*1.02,cz-dz*1.02],[cx+dx*1.02,cz+dz*1.02],[cx+dx*1.02+nx*.5,cz+dz*1.02+nz*.5],[cx-dx*1.02+nx*.5,cz-dz*1.02+nz*.5]];g.walls(q,y-.3,y1+.3,12,0,1,1,[.05,.05,.05]);g.cap(q,y1+.3,[12,0,20,40],[.05,.05,.05]);id++;y=y1+1.5+hash(id,2)*3}}}}
 // park
 pad(rect(PARK[0]-1,PARK[1]+swOf(0)*0+7.5,PARK[2]+1,PARK[3]-7.5),1);pad(rect(PARK[0]+4,PARK[1]+12.5,PARK[2]-4,PARK[3]-12.5),2);
 for(let i=0;i<1500;i++){const x=PARK[0]+9+R()*(PARK[2]-PARK[0]-18),z=PARK[1]+17+R()*(PARK[3]-PARK[1]-34);const w=Math.abs(Math.sin(x*.019+Math.sin(z*.013)*2.3)*26+Math.sin(z*.021)*9)*1.2;if(w<4)continue;const open=Math.sin(x*.016+1)*Math.sin(z*.011);if(open>.45&&R()<.93)continue;prop('tree',x,.3,z,R()*6,1+R()*.9)}
 for(let i=0;i<160;i++){const x=PARK[0]+9+R()*(PARK[2]-PARK[0]-18),z=PARK[1]+17+R()*(PARK[3]-PARK[1]-34);const w=Math.abs(Math.sin(x*.019+Math.sin(z*.013)*2.3)*26+Math.sin(z*.021)*9)*1.2;if(w>2.6&&w<4)prop(i%3?'bench':'plamp',x,.3,z,R()*6)}
 // street furniture
 const inB=(x,z)=>x>PARK[0]-2&&x<PARK[2]+2&&z>PARK[1]&&z<PARK[3];
 for(let i=1;i<AVE.length-1;i++)for(const s of[-1,1])for(let z=SHORE.n+20;z<SHORE.s;z+=20){const x=AVE[i][0]+s*(AVE[i][1]+.8);if(!onLand(x,z)||Math.abs(side(BW,[x,z]))<BWH+1&&z>BW[0][1]&&z<BW[1][1])continue;const m=((z%40)+40)%40;if(m===20)prop('lamp',x,.16,z,s>0?Math.PI:0);else{const k=Math.round(z/ST),d=Math.abs(z-k*ST);if(d>19){if(hash(i*7+s,z)<.4)prop('hydrant',x+s*.2,.16,z+4);else if(hash(i*7+s,z)<.75)prop('bin',x+s*.2,.16,z-3)}}}
 for(let k=Z0+1;k<Z1;k++){const z=k*ST,sw=swOf(k);for(let i=0;i<AVE.length-1;i++){for(let x=Math.ceil((AVE[i][0]+20)/20)*20;x<AVE[i+1][0]-22;x+=10)for(const s of[-1,1]){const Z=z+s*(sw+.8);if(!onLand(x,Z)||inB(x,Z)||x-AVE[i][0]<AVE[i][1]+9||AVE[i+1][0]-x<AVE[i+1][1]+9||Math.abs(side(BW,[x,Z]))<BWH+2&&z>BW[0][1]&&z<BW[1][1])continue;
    const m=((x%40)+40)%40;if(m===20)prop('lamp',x,.16,Z,s>0?Math.PI/2:-Math.PI/2);else if(hash(x+s,z)<.42)prop('tree',x,.16,Z+s*.5,hash(x,z)*6,.55+hash(z,x)*.35)}
   const X=AVE[i][0];if(i&&onLand(X,z)&&!inB(X,z-20)){const w=AVE[i][1];prop('sigN',X+w+.8,.16,z+sw+.8,0);prop('sigN',X-w-.8,.16,z-sw-.8,Math.PI);prop('sigE',X-w-.8,.16,z+sw+.8,0);prop('sigE',X+w+.8,.16,z-sw-.8,Math.PI)}}}
 // ---- the bridge
 {const zb=1040,x0=1180,x1=2160,g=geo(1600,zb),dk=36,box=(x,y,z,w,h,d,st=11,c=[.58,.50,.40])=>{g.box(x,y,z,w,h,d,st,c);solid(rect(x-w/2,z-d/2,x+w/2,z+d/2),y,y+h)};
  box((x0+x1)/2,dk-2.4,zb,x1-x0,2.4,26,12,[.30,.27,.24]);for(const s of[-1,1])box((x0+x1)/2,dk,zb+s*12.8,x1-x0,1.1,.35,12,[.35,.30,.26]);
  for(const x of[1420,1920]){for(const s of[-1,0,1])box(x,-4,zb+s*13.5,11,90,s?6.5:5.5);box(x,74,zb,11.4,12,33.6);box(x,86,zb,13,2.6,36)}
  for(let x=x0+20;x<x1;x+=60)if(Math.abs(x-1420)>70&&Math.abs(x-1920)>70&&(x<1330||x>2010))box(x,-4,zb,4,dk+1.4,18,13,[.5,.48,.45]);
  const cab=(x)=>{const a=x<1420?1420-x:x>1920?x-1920:null;if(a!=null)return 88-(88-dk-1)*Math.min(1,a/240);const t=(x-1670)/250;return dk+5+(88-dk-5)*t*t};
  for(const s of[-1,1])for(let x=x0;x<x1;x+=10){const y=cab(x),Y=cab(x+10),z=zb+s*12.8;for(const[n,o]of[[[0,0,1],.32],[[0,0,-1],-.32]])g.quad([x,y-.3,z+o],[x+10,Y-.3,z+o],[x+10,Y+.3,z+o],[x,y+.3,z+o],n,[0,0,1,0,1,1,0,1],[14,0,20,40],[.32,.30,.28]);g.quad([x,y+.3,z-.32],[x+10,Y+.3,z-.32],[x+10,Y+.3,z+.32],[x,y+.3,z+.32],[0,1,0],[0,0,1,0,1,1,0,1],[14,0,20,40],[.32,.30,.28]);if(y-dk>1.5)g.box(x,dk,z,.12,y-dk,.12,12,[.3,.3,.3])}
 }
 // far shores
 const far=[[1,2150,3500],[-1,-3500,-2150]];const R2=rng(5);for(const[s,a,b]of far)for(let z=-3300;z<3700;z+=74)for(let x=a+20;x<b;x+=70){if(R2()<.12)continue;const dn=Math.exp(-(((z-(s>0?1700:1900))/420)**2))*(Math.abs(x-(s>0?2300:-2300))<240?1:.1);const n=2;for(let i=0;i<n;i++){const w=16+R2()*30,d=18+R2()*34,h=8+R2()*16+dn*(20+R2()*130);const X=x+(i-.5)*34,Z=z+(R2()-.5)*18,p=rect(X-w/2,Z-d/2,X+w/2,Z+d/2),g=geo(Math.floor(X/1000)*1000+3,Math.floor(Z/1600)*1600+3+(s>0?.5:.25)),st=h>50?2:0;g.walls(p,-1,h,st,R2()*255|0,3.5,3.6,h>50?METAL[0]:BRICK[R2()*8|0]);g.cap(p,h,[10,0,20,40],[.6,.58,.55])}}
 // north shore
 for(let x=-1300;x<1500;x+=46)for(let z=-3300;z<-2640;z+=66){const w=26+R2()*12,h=12+R2()*34,p=rect(x,z,x+w,z+38),g=geo(Math.floor(x/1500)*1500+7,-4000);g.walls(p,-1,h,0,R2()*255|0,3.5,3.4,BRICK[R2()*8|0]);g.cap(p,h,[10,0,20,40],[.6,.58,.55])}
 return{chunks,solids,props,ads,pads,blocks}}
export function inPoly(p,x,z,m=0){const c=cen(p);for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.05)continue;let nx=(b[1]-a[1])/L,nz=-(b[0]-a[0])/L;if(nx*(a[0]-c[0])+nz*(a[1]-c[1])<0){nx=-nx;nz=-nz}if(nx*(x-a[0])+nz*(z-a[1])>-m)return false}return true}
// road plate + sidewalks + park, one mesh. aK: 0 road 1 sidewalk 2 park
export function groundMesh(pads,material){const P=[],N=[],K=[],I=[];const v=(x,y,z,n,k)=>{P.push(x,y,z);N.push(...n);K.push(k);return P.length/3-1};
 const face=(poly,y,k)=>{const b=P.length/3;for(const q of poly)v(q[0],y,q[1],[0,1,0],k);let ar=0;poly.forEach((a,i)=>{const c=poly[(i+1)%poly.length];ar+=a[0]*c[1]-c[0]*a[1]});for(let i=1;i<poly.length-1;i++)ar<0?I.push(b,b+i,b+i+1):I.push(b,b+i+1,b+i)};
 const skirt=(poly,y0,y1,k)=>{const c=cen(poly);poly.forEach((a,i)=>{let b=poly[(i+1)%poly.length];const L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.02)return;let n=[(b[1]-a[1])/L,0,-(b[0]-a[0])/L];if(n[0]*(a[0]-c[0])+n[2]*(a[1]-c[1])<0)n=n.map(x=>-x);if((b[0]-a[0])*n[2]-(b[1]-a[1])*n[0]<0)[a,b]=[b,a];const s=v(a[0],y0,a[1],n,k);v(b[0],y0,b[1],n,k);v(b[0],y1,b[1],n,k);v(a[0],y1,a[1],n,k);I.push(s,s+1,s+2,s,s+2,s+3)})};
 const isl=[[LIM.x0,SHORE.n],[LIM.x1,SHORE.n],[LIM.x1,SHORE.e[0][1]],[SHORE.e[1][0]+10,SHORE.s],[SHORE.w[1][0]+10,SHORE.s],[LIM.x0,SHORE.w[0][1]]];face(isl,0,0);skirt(isl,-5,0,1);
 for(const{p,k}of pads){const q=k===1?round(p,4):p,y=k===2?.3:.16;face(q,y,k);skirt(q,0,y,1)}
 for(const r of[rect(2150,-3400,3900,3900),rect(-3900,-3400,-2150,3900),rect(-1400,-3400,1600,-2620)]){face(r,-.6,1);skirt(r,-5,-.6,1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(P),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(N),3));g.setAttribute('aK',new THREE.BufferAttribute(new Float32Array(K),1));g.setIndex(I);const m=new THREE.Mesh(g,material);m.frustumCulled=false;return m}
function round(p,r){const o=[];for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length],l1=Math.hypot(a[0]-b[0],a[1]-b[1]),l2=Math.hypot(c[0]-b[0],c[1]-b[1]),q=Math.min(r,l1*.4,l2*.4),s=[b[0]+(a[0]-b[0])/l1*q,b[1]+(a[1]-b[1])/l1*q],e=[b[0]+(c[0]-b[0])/l2*q,b[1]+(c[1]-b[1])/l2*q];for(let t=0;t<=4;t++){const u=t/4;o.push([(1-u)**2*s[0]+2*u*(1-u)*b[0]+u*u*e[0],(1-u)**2*s[1]+2*u*(1-u)*b[1]+u*u*e[1]])}}return o}
export function aveTexture(){const d=new Float32Array(3000*4);for(let i=0;i<3000;i++){const x=i-1500+.5;let b=AVE[0];for(const a of AVE)if(Math.abs(a[0]-x)-a[1]<Math.abs(b[0]-x)-b[1])b=a;d[i*4]=b[0];d[i*4+1]=b[1]}const t=new THREE.DataTexture(d,3000,1,THREE.RGBAFormat,THREE.FloatType);t.needsUpdate=true;return t}

// ---- collision
export class World{constructor(solids){this.s=solids;this.C=32;this.g=new Map();solids.forEach((s,i)=>{for(let x=Math.floor(s.x0/this.C);x<=Math.floor(s.x1/this.C);x++)for(let z=Math.floor(s.z0/this.C);z<=Math.floor(s.z1/this.C);z++){const k=x*4096+z;let a=this.g.get(k);if(!a)this.g.set(k,a=[]);a.push(s)}});this.stamp=0}
 cell(x,z){return this.g.get(Math.floor(x/this.C)*4096+Math.floor(z/this.C))||[]}
 around(x,z,r,f){const st=++this.stamp,C=this.C;for(let i=Math.floor((x-r)/C);i<=Math.floor((x+r)/C);i++)for(let j=Math.floor((z-r)/C);j<=Math.floor((z+r)/C);j++){const a=this.g.get(i*4096+j);if(a)for(const s of a)if(s.m!==st){s.m=st;f(s)}}}
 // land height without buildings
 land(x,z){if(!onLand(x,z))return -3;for(const p of this.pads.get(Math.floor(x/80)*4096+Math.floor(z/80))||[])if(inPoly(p.p,x,z))return p.k===2?.3:.16;return 0}
 setPads(pads){this.pads=new Map();for(const p of pads){const xs=p.p.map(q=>q[0]),zs=p.p.map(q=>q[1]);for(let i=Math.floor(Math.min(...xs)/80);i<=Math.floor(Math.max(...xs)/80);i++)for(let j=Math.floor(Math.min(...zs)/80);j<=Math.floor(Math.max(...zs)/80);j++){const k=i*4096+j;let a=this.pads.get(k);if(!a)this.pads.set(k,a=[]);p.k===2?a.unshift(p):a.push(p)}}}
 floor(x,z,y,r=.3){let h=this.land(x,z);for(const s of this.cell(x,z))if(s.y1<=y+.6&&s.y1>h){let d=-1e9;for(const e of s.E)d=Math.max(d,e[0]*x+e[1]*z-e[2]);if(d<r)h=s.y1}return h}
 ray(o,d,max,out={}){out.t=max;out.hit=false;const C=this.C;
  if(d.y<0){const t=-o.y/d.y;if(t<out.t&&t>0){out.t=t;out.hit=true;out.nx=0;out.ny=1;out.nz=0;out.s=null}}
  let cx=Math.floor(o.x/C),cz=Math.floor(o.z/C);const sx=d.x>0?1:-1,sz=d.z>0?1:-1,ix=1/(Math.abs(d.x)+1e-9),iz=1/(Math.abs(d.z)+1e-9);let tx=((d.x>0?(cx+1)*C-o.x:o.x-cx*C))*ix,tz=((d.z>0?(cz+1)*C-o.z:o.z-cz*C))*iz;const st=++this.stamp;
  for(let n=0,t=0;n<200&&t<=out.t;n++){const a=this.g.get(cx*4096+cz);if(a)for(const s of a)if(s.m!==st){s.m=st;let t0=0,t1=out.t,nx=0,ny=0,nz=0;
     if(Math.abs(d.y)>1e-7){let a0=(s.y0-o.y)/d.y,a1=(s.y1-o.y)/d.y,f=-1;if(a0>a1){[a0,a1]=[a1,a0];f=1}if(a0>t0){t0=a0;ny=f}if(a1<t1)t1=a1}else if(o.y<s.y0||o.y>s.y1)continue;
     let ok=t0<=t1;for(const e of s.E){if(!ok)break;const dn=e[0]*d.x+e[1]*d.z,ds=e[2]-e[0]*o.x-e[1]*o.z;if(Math.abs(dn)<1e-7){if(ds<0)ok=false;continue}const q=ds/dn;if(dn<0){if(q>t0){t0=q;nx=e[0];ny=0;nz=e[1]}}else if(q<t1)t1=q;if(t0>t1)ok=false}
     if(ok&&t0>1e-4&&t0<out.t){out.t=t0;out.hit=true;out.nx=nx;out.ny=ny;out.nz=nz;out.s=s}}
   if(tx<tz){t=tx;tx+=C*ix;cx+=sx}else{t=tz;tz+=C*iz;cz+=sz}}
  return out}
}
