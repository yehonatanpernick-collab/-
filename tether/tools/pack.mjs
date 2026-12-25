// Packs the cars (Sketchfab, CC BY), hero, pedestrians and motion into compact files.
// usage: node pack.mjs <raw json dir> <cars dir> <out dir>   (needs @gltf-transform/*, meshoptimizer, sharp)
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptSimplifier as MS} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
const [raw,cars,out]=process.argv.slice(2);await MS.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
// one binary: JSON header + typed arrays
class Pack{constructor(){this.h={};this.b=[];this.o=0}
 add(k,arr,item){const u=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength);const pad=(4-u.length%4)%4;this.h[k]=[arr.constructor.name,this.o,arr.length,item];this.b.push(u,Buffer.alloc(pad));this.o+=u.length+pad}
 meta(k,v){this.h[k]=v}
 save(f){let j=Buffer.from(JSON.stringify(this.h));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const n=Buffer.alloc(4);n.writeUInt32LE(j.length);fs.writeFileSync(f,Buffer.concat([n,j,...this.b]));console.log(f,fs.statSync(f).size)}}
const i16=(a,s)=>Int16Array.from(a,x=>Math.max(-32767,Math.min(32767,Math.round(x*s))));
const i8=a=>Int8Array.from(a,x=>Math.max(-127,Math.min(127,Math.round(x*127))));
const compact=(idx,n)=>{const m=new Int32Array(n).fill(-1);let c=0;const o=idx.map(i=>m[i]<0?(m[i]=c++):m[i]);const src=new Uint32Array(c);m.forEach((v,i)=>{if(v>=0)src[v]=i});return{idx:o,src}};
const pick=(a,src,k)=>{const o=new Float32Array(src.length*k);src.forEach((s,i)=>{for(let j=0;j<k;j++)o[i*k+j]=a[s*k+j]});return o};
// ---- cars. Atlas cells, 4x2 of 512: 0,1 body(2x2 at 0..1) | 2 bottomGT 3 tyre / 6 lights 7 bottomLT
const CELL={body:[0,0,.5,1],gt:[.5,0,.25,.5],tyre:[.75,0,.25,.5],lights:[.5,.5,.25,.5],lt:[.75,.5,.25,.5]};
const P=new Pack(),tex={};
for(const n of ['taxi','sedan','wagon','modern']){
 const d=await io.read(`${cars}/car_${n}/m.glb`);const pos=[],nor=[],uv=[],mat=[],idx=[];let front=0;
 const T=(m,k)=>{if(!tex[k]&&m.getBaseColorTexture())tex[k]=Buffer.from(m.getBaseColorTexture().getImage())};
 for(const node of d.getRoot().listNodes()){const me=node.getMesh();if(!me)continue;const M=node.getWorldMatrix();
  for(const p of me.listPrimitives()){const m=p.getMaterial(),mn=m.getName();if(/Interior|badges/i.test(mn)||/Suspension|_Inner_|_inner/.test(node.getName())&&!/Bumper|Front_Plate/.test(node.getName()))continue;
   let c,id;if(/Bodymat/i.test(mn)){c='body';id=0;if(n==='taxi')T(m,'body')}else if(/Transp/.test(mn)){c='lights';id=/Headlight/i.test(node.getName())?3:/Tail/i.test(node.getName())?2:1}
   else if(/Lights/.test(mn)){c='lights';id=/Head/i.test(node.getName())?3:2;T(m,'lights')}else if(/Tire/.test(mn)){c='tyre';id=5;T(m,'tyre')}else if(/BOTTOM_LT/.test(mn)){c='lt';id=4;T(m,'lt')}else if(/BOTTOM_GT/.test(mn)){c='gt';id=4;T(m,'gt')}else {c=null;id=6}
   const A=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),U=p.getAttribute('TEXCOORD_0'),e=[],base=pos.length/3;
   for(let i=0;i<A.getCount();i++){A.getElement(i,e);const[x,y,z]=e;const X=M[0]*x+M[4]*y+M[8]*z+M[12],Y=M[1]*x+M[5]*y+M[9]*z+M[13],Z=M[2]*x+M[6]*y+M[10]*z+M[14];pos.push(X,Y,Z);if(id===3&&/Headlights_Glass/.test(node.getName()))front+=X;
    N.getElement(i,e);const a=M[0]*e[0]+M[4]*e[1]+M[8]*e[2],b=M[1]*e[0]+M[5]*e[1]+M[9]*e[2],g=M[2]*e[0]+M[6]*e[1]+M[10]*e[2],l=Math.hypot(a,b,g)||1;nor.push(a/l,b/l,g/l);
    U.getElement(i,e);const C=c&&CELL[c],q=v=>Math.min(.995,Math.max(.005,v-Math.floor(v-1e-6)));C?uv.push(C[0]+q(e[0])*C[2],C[1]+q(e[1])*C[3]):uv.push(.99,.99);mat.push(id)}
   for(const i of p.getIndices().getArray())idx.push(base+i)}}
 let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];pos.forEach((v,i)=>{lo[i%3]=Math.min(lo[i%3],v);hi[i%3]=Math.max(hi[i%3],v)});
 const s=front>=0?1:-1; // forward -> +Z
 for(let i=0;i<pos.length;i+=3){const x=(pos[i]-(lo[0]+hi[0])/2)*s,z=(pos[i+2]-(lo[2]+hi[2])/2)*s;pos[i]=-z;pos[i+1]-=lo[1];pos[i+2]=x;const a=nor[i]*s,b=nor[i+2]*s;nor[i]=-b;nor[i+2]=a}
 P.meta(n,{size:[hi[2]-lo[2],hi[1]-lo[1],hi[0]-lo[0]]});
 const fp=new Float32Array(pos),fi=new Uint32Array(idx),at=new Float32Array(pos.length/3*4);mat.forEach((m,i)=>{at[i*4]=nor[i*3];at[i*4+1]=nor[i*3+1];at[i*4+2]=nor[i*3+2];at[i*4+3]=m*2});
 [[7500,.02],[1100,.2]].forEach(([t,er],L)=>{let r;
  if(L===0)r=MS.simplifyWithAttributes(fi,fp,3,at,4,[.3,.3,.3,1],null,t*3,er,[])[0];
  else{ // weld by position so the hull can collapse
   const map=new Map(),w=fi.map(i=>{const k=[0,1,2].map(j=>Math.round(fp[i*3+j]*200)).join()+mat[i];if(!map.has(k))map.set(k,i);return map.get(k)});r=MS.simplifyWithAttributes(w,fp,3,at,4,[.05,.05,.05,.6],null,t*3,er,['Prune'])[0];if(r.length>t*4)r=MS.simplifySloppy(w,fp,3,null,t*3,.3)[0]}
  const c=compact(r,mat.length);console.log(n,'lod',L,c.idx.length/3,'tris',c.src.length,'verts');
  P.add(`${n}${L}_p`,i16(pick(pos,c.src,3),8000),3);P.add(`${n}${L}_n`,i8(pick(nor,c.src,3)),3);P.add(`${n}${L}_u`,Uint16Array.from(pick(uv,c.src,2),x=>x*65535),2);P.add(`${n}${L}_m`,Uint8Array.from(pick(mat,c.src,1)),1);P.add(`${n}${L}_i`,Uint16Array.from(c.idx),1)})}
P.save(out+'/cars.bin');toJson('cars');
const im=async(k,s)=>sharp(tex[k]).flatten({background:'#fff'}).resize(s,s).toBuffer();
await sharp({create:{width:2048,height:1024,channels:3,background:'#fff'}}).composite([{input:await im('body',1024),left:0,top:0},{input:await im('gt',512),left:1024,top:0},{input:await im('tyre',512),left:1536,top:0},{input:await im('lights',512),left:1024,top:512},{input:await im('lt',512),left:1536,top:512}]).jpeg({quality:86}).toFile(out+'/cars.jpg');
// ---- people
const Q=new Pack(),mo=JSON.parse(fs.readFileSync(raw+'/motion.json'));
for(const n of ['hero','pedm','pedf']){const b=JSON.parse(fs.readFileSync(`${raw}/${n}.json`));let r=new Uint32Array(b.idx),nv=b.pos.length/3;
 if(n!=='hero'){const at=new Float32Array(nv*1);for(let i=0;i<nv;i++)at[i]=b.ext[i*3];r=MS.simplifyWithAttributes(r,new Float32Array(b.pos),3,at,1,[.25],null,1500*3,.1,['Prune'])[0]}
 const c=compact(r,nv);console.log(n,c.idx.length/3,c.src.length);
 Q.meta(n,{names:b.names,par:b.par,head:b.head});Q.add(n+'_p',i16(pick(b.pos,c.src,3),16000),3);Q.add(n+'_n',i8(pick(b.nor,c.src,3)),3);Q.add(n+'_e',i16(pick(b.ext,c.src,3),8000),3);
 Q.add(n+'_si',Uint8Array.from(pick(b.si,c.src,4)),4);Q.add(n+'_sw',Uint8Array.from(pick(b.sw,c.src,4),x=>Math.round(x*255)),4);Q.add(n+'_i',Uint16Array.from(c.idx),1)}
for(const k of ['walk','run','jog']){const{q,...m}=mo[k];Q.meta(k,m);Q.add(k+'_q',i16(q,32767),4)}
Q.save(out+'/people.bin');toJson('people');

// the game loads each pack as base64 in a JSON array of one string
function toJson(n){fs.writeFileSync(out+`/${n}.json`,JSON.stringify([fs.readFileSync(out+`/${n}.bin`).toString('base64')]));fs.unlinkSync(out+`/${n}.bin`)}
