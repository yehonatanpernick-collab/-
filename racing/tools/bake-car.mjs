// Bakes the glTF "Car Concept" sample into game-ready LODs: merged per material, wheels re-centred on their hubs.
// usage: node bake-car.mjs CarConcept.glb assets/car.js   (needs @gltf-transform/*, meshoptimizer)
import {NodeIO,Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplifyPrimitive,quantize,prune,dedup,weldPrimitive} from '@gltf-transform/functions';
import fs from 'fs';
import {MeshoptSimplifier} from 'meshoptimizer';
const [,,src,out]=process.argv;
await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d=await io.read(src);
const mul=(a,b)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const inv=m=>{ // affine inverse
  const [a,b,c,,d1,e,f,,g,h,i,,x,y,z]=m,A=e*i-f*h,B=f*g-d1*i,C=d1*h-e*g,D=a*A+b*B+c*C;
  const n=[A/D,(c*h-b*i)/D,(b*f-c*e)/D,0,B/D,(a*i-c*g)/D,(c*d1-a*f)/D,0,C/D,(b*g-a*h)/D,(a*e-b*d1)/D,0,0,0,0,1];
  n[12]=-(n[0]*x+n[4]*y+n[8]*z);n[13]=-(n[1]*x+n[5]*y+n[9]*z);n[14]=-(n[2]*x+n[6]*y+n[10]*z);return n};
const canon=n=>({'Paint 1 Carmine':'paint','Paint 2 Carmine':'paint2','Glass':'glass','Mechanical':'mech','':'black','Floormat':'black','Panel Sides':'black','Hardware':'metal','Dashboard':'dash','License':'plate','Signallight':'signal','Brakelight':'brakelight','Headlight':'headlight','Mirror':'mirror','Brake':'caliper','Disc':'disc','Tireside':'tireside','Tiretread':'tiretread','Rim1':'rim1','Rim2':'rim2'})[n]??('int_'+n);
const groups={};// part -> material -> {p,n,u,i}
const steerUV=new Set(['tireside','tiretread','disc','plate']);
for(const node of d.getRoot().listNodes()){
  const mesh=node.getMesh();if(!mesh)continue;
  const name=node.getName();
  let part='body',w=node;while(w&&!/^Wheel(Front|Rear)[LR]$/.test(w.getName()))w=w.getParentNode();
  let M=node.getWorldMatrix();
  if(w){part=w.getName().replace('Wheel','wheel_');M=mul(inv(w.getWorldMatrix()),M);}
  if(/BrakePad/.test(name))part=part.replace('wheel_','cal_');
  if(/^InteriorSteering(Wheel|Handle|Cylinder|Emblem)/.test(name))part='steering';
  const det=M[0]*(M[5]*M[10]-M[6]*M[9])-M[4]*(M[1]*M[10]-M[2]*M[9])+M[8]*(M[1]*M[6]-M[2]*M[5]);
  const N=inv(M);
  for(const pr of mesh.listPrimitives()){
    const mat=canon(pr.getMaterial()?.getName()??'');
    const g=((groups[part]??={})[mat]??={p:[],n:[],u:[],i:[]});
    const P=pr.getAttribute('POSITION'),Q=pr.getAttribute('NORMAL'),U=pr.getAttribute('TEXCOORD_0'),I=pr.getIndices();
    const base=g.p.length/3,v=[],q=[],uv=[];
    for(let i=0;i<P.getCount();i++){
      P.getElement(i,v);Q.getElement(i,q);
      g.p.push(M[0]*v[0]+M[4]*v[1]+M[8]*v[2]+M[12],M[1]*v[0]+M[5]*v[1]+M[9]*v[2]+M[13],M[2]*v[0]+M[6]*v[1]+M[10]*v[2]+M[14]);
      let x=N[0]*q[0]+N[1]*q[1]+N[2]*q[2],y=N[4]*q[0]+N[5]*q[1]+N[6]*q[2],z=N[8]*q[0]+N[9]*q[1]+N[10]*q[2],l=Math.hypot(x,y,z)||1;
      g.n.push(x/l,y/l,z/l);
      if(U)U.getElement(i,uv);g.u.push(uv[0]||0,uv[1]||0);
    }
    const n=I?I.getCount():P.getCount();
    for(let k=0;k<n;k+=3){const a=[0,1,2].map(j=>base+(I?I.getScalar(k+j):k+j));det<0?g.i.push(a[0],a[2],a[1]):g.i.push(...a)}
  }
}
const o=new Document();o.createBuffer();const scene=o.createScene('car');const mats={};
let info=[];
function emit(lod,ratio,err,filter){
  const root=o.createNode('lod'+lod);scene.addChild(root);let tot=0;
  for(const part in groups){
    if(filter&&!filter(part))continue;
    const mesh=o.createMesh(part);
    for(const mat in groups[part]){
      if(lod==2&&/^int_|dash|metal|mirror/.test(mat))continue;
      const g=groups[part][mat];
      const pr=o.createPrimitive().setMaterial(mats[mat]??=o.createMaterial(mat));
      pr.setAttribute('POSITION',o.createAccessor().setType('VEC3').setArray(new Float32Array(g.p)));
      pr.setAttribute('NORMAL',o.createAccessor().setType('VEC3').setArray(new Float32Array(g.n)));
      if(steerUV.has(mat)&&lod<2)pr.setAttribute('TEXCOORD_0',o.createAccessor().setType('VEC2').setArray(new Float32Array(g.u)));
      pr.setIndices(o.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.i)));
      weldPrimitive(pr);
      const r=lod==0&&/paint/.test(mat)?1:ratio;
      if(r<1&&g.i.length>600)simplifyPrimitive(pr,{simplifier:MeshoptSimplifier,ratio:r,error:err,lockBorder:false});
      tot+=pr.getIndices().getCount()/3;mesh.addPrimitive(pr);
    }
    root.addChild(o.createNode(`lod${lod}_${part}`).setMesh(mesh));
    if(lod==0){let mn=[9,9,9],mx=[-9,-9,-9];for(const m in groups[part])groups[part][m].p.forEach((v,i)=>{mn[i%3]=Math.min(mn[i%3],v);mx[i%3]=Math.max(mx[i%3],v)});info.push([part,mn.map(x=>x.toFixed(2)).join(),mx.map(x=>x.toFixed(2)).join()].join('  '))}
  }
  console.log('lod',lod,tot|0);
}
emit(0,.6,.0008);emit(1,.13,.004);emit(2,.03,.02);
await o.transform(prune({keepAttributes:true}),dedup({propertyTypes:['Accessor']}),quantize({quantizePosition:14,quantizeNormal:10,quantizeTexcoord:12}));
// hub positions
const hubs={};for(const n of d.getRoot().listNodes())if(/^Wheel(Front|Rear)[LR]$/.test(n.getName()))hubs[n.getName()]=n.getWorldTranslation();
console.log(hubs);console.log(info.join('\n'));
const glb=Buffer.from(await io.writeBinary(o));
fs.writeFileSync(out,'// Baked car model (glb, base64). "Car Concept", Khronos glTF Sample Assets, CC BY 4.0. Generated by tools/bake-car.mjs\nexport default "'+glb.toString('base64')+'";\n');
