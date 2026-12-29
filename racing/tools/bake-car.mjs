// Bakes "Race Car 01" (toddeppe, CC BY 4.0) into game LODs: scaled, merged per material, wheels centred on their hubs,
// small parts coloured per vertex, and the body texture reduced to a paint mask so the game applies its own colours and numbers.
// usage: node bake-car.mjs source.glb assets/car.js   (needs @gltf-transform/*, meshoptimizer, sharp)
import {NodeIO,Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {quantize,prune,dedup,weldPrimitive,simplifyPrimitive} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
const [,,src,out]=process.argv;
await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),d=await io.read(src);
const K=1.07,OY=.010,OZ=-.05;
const tex={};const raw=async t=>{if(!t)return null;return tex[t.getURI()||d.getRoot().listTextures().indexOf(t)]??=await sharp(t.getImage()).ensureAlpha().raw().toBuffer({resolveWithObject:true})};
const smp=(t,u,v)=>{const {data,info:{width:w,height:h}}=t;const x=Math.min(w-1,((u%1+1)%1)*w|0),y=Math.min(h-1,((v%1+1)%1)*h|0),o=(y*w+x)*4;return[data[o]/255,data[o+1]/255,data[o+2]/255,data[o+3]/255]};
const lin=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const PAINT=/^Body-(Body|Endplate|Mirrors|MirrorMounts|Fuel|FuelCover)$/,CARB=/^(Body-(Wing|WingGooseNeck|WingMount|Black|GrilleBlackPaint|Cowl)|Chassis-(Diffuser|Underbody|CarbonFiber))$/;
const cls=n=>PAINT.test(n)?'paint':CARB.test(n)?'carbon':/Grill(e)?$/.test(n)?'grille':/Glass.(SideWindow|RearWindow|WindScreen|HeadlightCover)$/.test(n)?'glass':/HeadLightGlass$/.test(n)?'headlight':/(LED|RedTailLight)$/.test(n)?'brakelight':/^Tire/.test(n)?'tire':'misc';
const groups={},hubs={};
const world=n=>{const M=n.getWorldMatrix(),P=n.getMesh().listPrimitives()[0].getAttribute('POSITION'),o=[],v=[];for(let i=0;i<P.getCount();i++){P.getElement(i,v);const w=[0,1,2].map(k=>M[k]*v[0]+M[4+k]*v[1]+M[8+k]*v[2]+M[12+k]);o.push([w[0]*K,(w[1]+OY)*K,w[2]*K+OZ])}return o};
const nodes=d.getRoot().listNodes().filter(n=>n.getMesh()).map(n=>({n,name:n.getParentNode().getName().replace(/_n3d_\d+$/,'').replace('Glass=','Glass-')}));
const SIDE={LF:'FrontL',LR:'RearL',RF:'FrontR',RR:'RearR'};
for(const {n,name} of nodes){const m=/^Tire_(..)$/.exec(name);if(!m)continue;const w=world(n),c=[0,1,2].map(k=>{const a=w.map(p=>p[k]);return(Math.min(...a)+Math.max(...a))/2});hubs[SIDE[m[1]]]=c.map(x=>+x.toFixed(4))}
for(const {n,name} of nodes){
  let part='body';const w=/^(?:Tire|Wheel)_(..)(?:_(.*))?$/.exec(name);if(w)part=(w[2]==='Caliper'?'cal_':'wheel_')+SIDE[w[1]];else if(/^Interior/.test(name))part='int';
  if(w&&w[1][0]==='R')continue;// right-hand wheels are mirrored at load time
  const o=w?hubs[SIDE[w[1]]]:[0,0,0],mat=cls(name),pr=n.getMesh().listPrimitives()[0],m=pr.getMaterial();
  const g=((groups[part]??={})[mat]??={p:[],n:[],u:[],c:[],m:[],i:[]});
  const M=n.getWorldMatrix(),P=world(n),Q=pr.getAttribute('NORMAL'),I=pr.getIndices(),uv=k=>pr.getAttribute('TEXCOORD_'+k)||pr.getAttribute('TEXCOORD_0');
  const bi=m.getBaseColorTextureInfo(),mi=m.getMetallicRoughnessTextureInfo(),ba=await raw(m.getBaseColorTexture()),mr=await raw(m.getMetallicRoughnessTexture());
  const u0=uv(0),ub=uv(bi?.getTexCoord()||0),um=uv(mi?.getTexCoord()||0),base=g.p.length/3,q=[],t=[];
  for(let i=0;i<P.length;i++){g.p.push(P[i][0]-o[0],P[i][1]-o[1],P[i][2]-o[2]);Q.getElement(i,q);const r=[0,1,2].map(k=>M[k]*q[0]+M[4+k]*q[1]+M[8+k]*q[2]),l=Math.hypot(...r)||1;g.n.push(r[0]/l,r[1]/l,r[2]/l);
    u0.getElement(i,t);g.u.push(t[0],t[1]);if(mat==='misc'){let c=smp(ba,...ub.getElement(i,t)),s=smp(mr,...um.getElement(i,t));if(/Banner|Glass-Black/.test(name)){c=[.09,.09,.1];s=[1,.25,0]}const ao=.45+.55*s[0];g.c.push(...c.slice(0,3).map(x=>Math.round(255*Math.sqrt(lin(x)*ao))),Math.round(255*Math.max(.12,s[1])));g.m.push(Math.round(255*s[2]),0,0,255)}}
  for(let k=0;k<I.getCount();k++)g.i.push(base+I.getScalar(k));
}
const o=new Document();o.createBuffer();const scene=o.createScene('car'),mats={};
const RATE={0:{paint:[.55,.0008],headlight:[.4,.002],brakelight:[.5,.002],carbon:[.6,.001],int:[.2,.006],misc:[.55,.002],glass:[1],wheel:[.36,.004],cal:[.25,.006]},1:{headlight:[.04,.05],brakelight:[.12,.03],paint:[.17,.004],carbon:[.16,.006],int:[.012,.05],misc:[.10,.02],glass:[.25,.01],wheel:[.055,.02],cal:[.04,.03]},2:{headlight:[.02,.1],brakelight:[.05,.06],paint:[.04,.02],carbon:[.05,.03],misc:[.015,.06],glass:[.06,.04],wheel:[.014,.05]}};
for(const lod of [0,1,2]){const root=o.createNode('lod'+lod);scene.addChild(root);let tot=0;const log=[];
  for(const part in groups){const pk=part.split('_')[0];if(lod===2&&(pk==='int'||pk==='cal'))continue;const mesh=o.createMesh(part);
    for(const mat in groups[part]){const g=groups[part][mat];const A=(ty,arr,norm)=>o.createAccessor().setType(ty).setArray(arr).setNormalized(!!norm);
      const pr=o.createPrimitive().setMaterial(mats[mat]??=o.createMaterial(mat));pr.setAttribute('POSITION',A('VEC3',new Float32Array(g.p))).setAttribute('NORMAL',A('VEC3',new Float32Array(g.n)));
      if(mat==='paint')pr.setAttribute('TEXCOORD_0',A('VEC2',new Float32Array(g.u)));
      if(mat==='misc')pr.setAttribute('COLOR_0',A('VEC4',new Uint8Array(g.c),1)).setAttribute('COLOR_1',A('VEC4',new Uint8Array(g.m),1));
      pr.setIndices(A('SCALAR',new Uint32Array(g.i)));weldPrimitive(pr);
      const r=mat==='tire'?[lod?lod>1?.12:.4:1,.02]:RATE[lod][pk==='body'?mat:pk]||(lod?[.2,.03]:[1]);if(r[0]<1)simplifyPrimitive(pr,{simplifier:MeshoptSimplifier,ratio:r[0],error:r[1],lockBorder:false});
      const c=pr.getIndices().getCount()/3;if(!c)continue;log.push(part+'/'+mat+':'+c);tot+=c;mesh.addPrimitive(pr)}
    root.addChild(o.createNode(`lod${lod}_${part}`).setMesh(mesh))}
  console.log('lod',lod,tot,log.join(' '))}
await o.transform(prune({keepAttributes:true}),dedup({propertyTypes:['Accessor']}),quantize({quantizePosition:14,quantizeNormal:10,quantizeTexcoord:12}));
// paint mask: R = main colour, G = ambient occlusion and panel gaps, B = bare carbon. Race numbers and logos are painted out.
const body=d.getRoot().listMaterials().find(m=>m.getName()==='BODY'),bc=await raw(body.getBaseColorTexture()),br=await raw(body.getMetallicRoughnessTexture()),N=bc.info.width,mk=Buffer.alloc(N*N*3);
const OFF=[[.315,.105,.395,.185],[.623,.148,.695,.195],[.595,.405,.650,.475],[.660,.490,.690,.535],[.818,.722,.895,.805]];
for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=(y*N+x)*4,u=x/N,v=y/N;const [r,g,b]=[bc.data[k],bc.data[k+1],bc.data[k+2]];const j=((y*br.info.height/N|0)*br.info.width+(x*br.info.width/N|0))*4;let a=Math.min(1,Math.max(0,(g-b)/150));if(OFF.some(q=>u>q[0]&&u<q[2]&&v>q[1]&&v<q[3]))a=0;const q=(y*N+x)*3;mk[q]=a*255;mk[q+1]=br.data[j];mk[q+2]=br.data[j+2]>128?255:0}
const mask=await sharp(mk,{raw:{width:N,height:N,channels:3}}).resize(1024,1024).webp({quality:86}).toBuffer();
const glb=Buffer.from(await io.writeBinary(o));console.log('glb',glb.length,'mask',mask.length,N,hubs);
fs.writeFileSync(out,`// Baked car. "Race Car 01" by toddeppe (sketchfab.com/toddeppe), CC BY 4.0, modified. Generated by tools/bake-car.mjs\nexport const hubs=${JSON.stringify(hubs)};\nexport const mask="data:image/webp;base64,${mask.toString('base64')}";\nexport default "${glb.toString('base64')}";\n`);
