import * as THREE from 'three';
export const V3=THREE.Vector3,clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
export const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
export function rng(s){s|=0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const hash=(x,y=0)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
export async function fetchBuf(url,on){const r=await fetch(url);if(!r.ok)throw Error(url+' '+r.status);if(!r.body)return r.arrayBuffer();
 const rd=r.body.getReader(),parts=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;on?.(value.length)}
 const o=new Uint8Array(n);let k=0;for(const p of parts){o.set(p,k);k+=p.length}return o.buffer}
// reader for the files written by tools/pack.mjs
export function unpack(buf){const n=new DataView(buf).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),o={};
 const T={Int16Array,Int8Array,Uint8Array,Uint16Array,Float32Array};
 for(const k in h){const e=h[k];o[k]=Array.isArray(e)&&T[e[0]]?new T[e[0]](buf.slice(4+n+e[1],4+n+e[1]+e[2]*T[e[0]].BYTES_PER_ELEMENT)):e}return o}
export const toF=(a,s)=>Float32Array.from(a,x=>x/s);
export async function image(buf){const b=new Blob([buf],{type:'image/jpeg'});
 return new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=URL.createObjectURL(b)})}
export function layers(img,size,out=size){const n=img.height/img.width,c=document.createElement('canvas');c.width=out;c.height=out;const g=c.getContext('2d',{willReadFrequently:true}),d=new Uint8Array(out*out*4*n);
 for(let i=0;i<n;i++){g.drawImage(img,0,i*size,size,size,0,0,out,out);d.set(g.getImageData(0,0,out,out).data,i*out*out*4)}
 const t=new THREE.DataArrayTexture(d,out,out,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t}
