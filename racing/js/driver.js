// The driver, grown from smooth curves: helmet with visor, neck brace, race suit, belts, gloves round the wheel. No model files.
// Metres from the seat: x to the driver's left, y up, z ahead. The head is separate so it can look into the corner;
// the player's own driver also has separate arms, which follow the turning steering wheel.
import * as THREE from 'three';
import {Kit} from './world.js';
import {clamp,lerp,sstep} from './util.js';
const V=(...a)=>new THREE.Vector3(...a),sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const NECK=[0,.80,-.085];
// a patch over two parameters; it faces away from c, a point or a line that runs with v
function skin(k,f,nu,nv,c,paint){const e=1e-3,s=k.p.length/3,at=typeof c==='function'?c:()=>c;for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=i/nu,v=j/nv,p=f(u,v),o=sub(p,at(v));let n=crs(sub(f(u+e,v),f(u-e,v)),sub(f(u,Math.min(1,v+e)),f(u,Math.max(0,v-e)))),l=Math.hypot(...n);if(l<1e-12){n=o;l=Math.hypot(...n)||1}n=n.map(x=>x/l);if(dot(n,o)<0)n=n.map(x=>-x);paint?.(u,v);k.v(...p,...n)}
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=s+j*(nu+1)+i,b=a+1,d=a+nu+1,g=d+1,P=q=>[k.p[q*3],k.p[q*3+1],k.p[q*3+2]],n=[0,1,2].map(q=>k.n[a*3+q]+k.n[g*3+q]);dot(crs(sub(P(b),P(a)),sub(P(g),P(a))),n)>=0&&dot(crs(sub(P(g),P(a)),sub(P(d),P(a))),n)>=0?k.i.push(a,b,g,a,g,d):k.i.push(a,g,b,a,d,g)}}
// a limb along a curve; r is a list of radii, flat squeezes it sideways
function limb(k,pts,r,nu,nv,paint,flat=1){const c=new THREE.CatmullRomCurve3(pts.map(p=>V(...p))),seen=new Map();
  const fr=v=>{v=clamp(v,0,1);let f=seen.get(v);if(!f){const t=c.getTangent(v),x=V(1,0,0).addScaledVector(t,-t.x).normalize();seen.set(v,f=[c.getPoint(v),x,V().crossVectors(t,x)])}return f},rad=v=>{const q=clamp(v,0,1)*(r.length-1),i=Math.min(r.length-2,q|0);return lerp(r[i],r[i+1],sstep(0,1,q-i))};
  skin(k,(u,v)=>{const[p,x,y]=fr(v),a=u*6.28319,q=rad(v),cx=Math.cos(a)*q*flat,cy=Math.sin(a)*q;return[p.x+x.x*cx+y.x*cy,p.y+x.y*cx+y.y*cy,p.z+x.z*cx+y.z*cy]},nu,nv,v=>fr(v)[0].toArray(),paint)}
// the helmet's shell in the direction d, lifted by o: long at the back, a chin guard in front
const shell=(x,y,z,o=0)=>{const l=Math.hypot(x,y,z);x/=l;y/=l;z/=l;const f=sstep(.05,.95,z),w=sstep(.02,-.70,y),b=sstep(-.2,-.9,z)*sstep(.1,.6,y);return[x*(.124+o)*(1-.12*w*f),y*(.138+o)+.105,z*(.149+o)+f*w*.034-b*.006]};
const polar=(a,y,o)=>{const c=Math.sqrt(Math.max(0,1-y*y));return shell(Math.sin(a)*c,y,Math.cos(a)*c,o)};
const HC=[0,.105,0];
function head(q,ac,dk){const k=new Kit(),n=x=>Math.max(4,Math.round(x*q)),flat=(c,r,m)=>()=>k.set(c,r,m);
  const base=[0xf1efe9,.16,.0];k.set(...base);skin(k,(u,v)=>{const b=v*2.56,s=Math.sin(b);return shell(s*Math.sin(u*6.28319),Math.cos(b),s*Math.cos(u*6.28319))},n(40),n(26),HC,(u,v)=>v>.955?k.set(0x0b0c0e,.6):k.set(...base));
  // eye port: rubber seal, mirrored visor, strip along its top, screw on either side
  const port=(a,h,o,v0=0,v1=1)=>(u,v)=>{const s=u*2-1,t=lerp(v0,v1,v)*2-1;return polar(s*a,.085+t*h*(1-.42*Math.abs(s)**5),o)};
  k.set(0x08090a,.7);skin(k,port(1.44,.300,.0016),n(26),n(6),HC);k.set(0x20283e,.045,.85);skin(k,port(1.37,.262,.0042),n(26),n(8),HC);k.set(ac,.25,.1);skin(k,port(1.37,.262,.0054,.80,1),n(26),2,HC);
  for(const s of[-1,1]){k.set(0x8d9096,.28,.9);skin(k,(u,v)=>{const t=u*6.28319;return polar(s*(1.40+v*.12*Math.cos(t)),.10+v*.11*Math.sin(t),.0085-.002*v*v)},n(12),2,HC)}
  // paintwork: a band from the visor over the crown, two thin lines beside it, chin and neck in the car's colour, slots for air
  const band=(x0,x1,t0,t1,o)=>(u,v)=>{const t=lerp(t0,t1,v),x=lerp(x0,x1,u);return shell(x,Math.sin(t)*Math.sqrt(1-x*x),Math.cos(t)*Math.sqrt(1-x*x),o)};
  k.set(ac,.18,.15);skin(k,band(-.20,.20,.47,3.62,.0014),n(6),n(26),HC);for(const s of[-1,1]){k.set(dk,.2,.1);skin(k,band(s*.245,s*.295,.47,3.62,.0014),2,n(26),HC);
    k.set(ac,.18,.15);skin(k,(u,v)=>polar(s*lerp(1.62,2.86,u),lerp(-.46-.10*u,-.30+.42*u*u,v),.0014),n(12),n(4),HC);k.set(0x050506,.8);skin(k,(u,v)=>polar(s*lerp(.13,.40,u),lerp(-.545,-.485,v),.0022),3,1,HC);skin(k,(u,v)=>shell(s*lerp(.34,.42,u),.86-.05*v,lerp(.42,.12,v),.0022),1,3,HC)}
  k.set(dk,.2,.1);skin(k,(u,v)=>{const s=u*2-1;return polar(s*.95,lerp(-.70,-.40,v)+.16*s*s,.0012)},n(16),n(4),HC);return k}
// The wheel in the car: its centre, and how far its plane leans away from upright. Hands hold it at a quarter to three.
export const SEAT=[.37,-.03,-.20],WHEEL=[.3857,.6943,.2416],LEAN=.26,UP=.285,FORE=.252;
const sitz=new THREE.Matrix4().makeRotationX(LEAN).setPosition(...sub(WHEEL,SEAT)),Z=V(0,0,1),A=V(),B=V(),D=V(),E=V(),T=new THREE.Matrix4();
// both joints of one arm (s: 1 left, -1 right) for a wheel turned by a; up and fo are placed at shoulder and elbow
export function reach(s,a,up,fo){A.set(s*.176,.672,-.080);B.set(s*.150,-.012,-.092).applyMatrix4(T.makeRotationZ(a)).applyMatrix4(sitz);D.subVectors(B,A);const d=Math.min(D.length(),UP+FORE-.002),x=(UP*UP-FORE*FORE+d*d)/(2*d);D.normalize();E.set(s*.55,-1,-.15);E.addScaledVector(D,-E.dot(D)).normalize();
  E.multiplyScalar(Math.sqrt(Math.max(UP*UP-x*x,0))).addScaledVector(D,x).add(A);up.position.copy(A);up.quaternion.setFromUnitVectors(Z,D.subVectors(E,A).normalize());fo.position.copy(E);fo.quaternion.setFromUnitVectors(Z,D.subVectors(B,E).normalize())}
// a sleeve along z with round ends and folds in the cloth where it bends
function sleeve(k,L,r,fold,nu,nv,paint){const c=new THREE.SplineCurve(r.map(p=>new THREE.Vector2(...p)));skin(k,(u,v)=>{const p=c.getPoint(clamp(v,0,1)),a=u*6.28319,w=1+.030*fold(p.x/L)*Math.sin(p.x*150+1.7*Math.cos(a+1)+a)*sstep(.015,.04,p.y),q=Math.max(p.y,0)*w;return[Math.cos(a)*q,Math.sin(a)*q,p.x]},nu,nv,v=>[0,0,clamp(c.getPoint(clamp(v,0,1)).x,.03,L-.03)],(u,v)=>paint(c.getPoint(v).x/L))}
function parts(k,q,ac){const n=x=>Math.max(5,Math.round(x*q)),suit=()=>k.set(0x1b1d23,.78);return{
  up:()=>sleeve(k,UP,[[-.055,0],[-.040,.044],[0,.062],[.08,.060],[.20,.050],[UP,.049],[UP+.034,.034],[UP+.048,0]],t=>.35+sstep(.55,1,t),n(16),n(26),t=>t<.46?k.set(ac,.72):t<.54?k.set(0xe8e4da,.75):suit()),
  fo:()=>sleeve(k,FORE,[[-.048,0],[-.034,.034],[0,.049],[.07,.049],[.17,.040],[FORE-.010,.034],[FORE+.012,.030],[FORE+.028,0]],t=>1-sstep(.1,.6,t)*.7,n(16),n(26),t=>t>.80?k.set(ac,.72):suit()),
  // glove: back of the hand, four fingers closed round the grip, thumb along it, cuff
  hand:s=>{const P=[s*.140,.002,-.036];skin(k,(u,v)=>{const a=u*6.28319,b=v*3.14159,m=Math.sin(b);return[P[0]+m*Math.cos(a)*.020+s*.004*Math.cos(b),P[1]+Math.cos(b)*.044,P[2]+m*Math.sin(a)*.034]},n(14),n(10),P,(u,v)=>v>.25&&v<.75&&Math.cos(u*6.28319)*s>.2?k.set(ac,.7):k.set(0x101114,.75));
    k.set(0x101114,.75);for(let f=0;f<4;f++){const y=-.034+f*.0215,p=[];for(let j=0;j<5;j++){const a=-.75+j*.95;p.push([s*(.128+Math.cos(a)*(j<4?.031:.027)),y-.003*j,Math.sin(a)*(j<4?.029:.025)])}limb(k,p,[.0120,.0118,.0112,.0104,.0070],n(8),n(12))}
    limb(k,[[s*.140,.012,-.050],[s*.118,.042,-.030],[s*.106,.066,-.012]],[.0140,.0125,.0080],n(8),n(7));k.set(ac,.7);limb(k,[[s*.1535,-.0155,-.121],[s*.1522,-.014,-.112],[s*.1505,-.012,-.094],[s*.1455,-.006,-.062],[s*.141,0,-.040]],[.001,.024,.0325,.0310,.0240],n(14),n(12),null,.90)}}}
function body(q,ac,dk,arms){const k=new Kit(),n=x=>Math.max(4,Math.round(x*q)),suit=0x1b1d23;
  // trunk: rings of height, half width, half depth, z
  const R=[[.36,.165,.115,-.10],[.50,.178,.126,-.095],[.61,.196,.126,-.09],[.68,.196,.108,-.09],[.725,.150,.086,-.09],[.752,.078,.070,-.088],[.80,.058,.060,-.085],[.88,.056,.058,-.08]],ring=v=>{const t=clamp(v,0,1)*(R.length-1),i=Math.min(R.length-2,t|0),f=t-i,A=R[Math.max(0,i-1)],B=R[i],C=R[i+1],D=R[Math.min(R.length-1,i+2)];return B.map((b,j)=>.5*(2*b+(C[j]-A[j])*f+(2*A[j]-5*b+4*C[j]-D[j])*f*f+(3*b-A[j]-3*C[j]+D[j])*f*f*f))},pw=x=>Math.sign(x)*Math.abs(x)**.85;
  const trunk=(u,v)=>{const[y,w,d,z]=ring(v),a=u*6.28319;return[pw(Math.cos(a))*w,y,z+pw(Math.sin(a))*d]};
  skin(k,trunk,n(26),n(22),v=>{const[y,,,z]=ring(v);return[0,y,z]},(u,v)=>v>.70?k.set(0x0a0a0c,.9):v>.44&&v<.60?k.set(ac,.72):k.set(suit,.78));
  for(const s of[-1,1]){
    limb(k,[[s*.095,.41,-.02],[s*.128,.50,.32],[s*.125,.44,.55],[s*.10,.26,.85]],[.088,.074,.060,.048],n(12),n(14),()=>k.set(suit,.8));
    // shoulder belt: from behind the seat over the shoulder down to the buckle
    k.set(0xd9d4c7,.62);const B=new THREE.CatmullRomCurve3([V(s*.070,.700,-.225),V(s*.082,.778,-.160),V(s*.092,.772,-.040),V(s*.086,.672,.050),V(s*.058,.550,.054),V(s*.026,.455,.044)]);skin(k,(u,v)=>{const p=B.getPoint(clamp(v,0,1));return[p.x+(u-.5)*.046,p.y+(s*(u-.5)<0?.006:-.004),p.z]},2,n(20),v=>{const p=B.getPoint(clamp(v,0,1));return[p.x,p.y-.08,p.z-.08]});
    k.set(0xd9d4c7,.62);skin(k,(u,v)=>[s*lerp(.02,.18,v),.445+(u-.5)*.046-.03*v,.034-.06*v*v],1,4,[0,.44,-.2])}
  k.set(0xb9bcc2,.3,.9);skin(k,(u,v)=>{const a=u*6.28319;return[v*.034*Math.cos(a),.452+v*.034*Math.sin(a),.046-.006*v*v]},n(12),2,[0,.45,-.1]);
  // neck brace: a stiff yoke behind the neck and down over the collarbones
  k.set(0x0d0e11,.32,.3);limb(k,[[-.098,.690,.030],[-.100,.752,-.050],[-.078,.812,-.150],[0,.842,-.182],[.078,.812,-.150],[.100,.752,-.050],[.098,.690,.030]],[.012,.020,.024,.026,.024,.020,.012],n(9),n(26),null,1.25);
  k.set(0xc9ccd2,.5);for(const s of[-1,1])limb(k,[[s*.062,.835,-.172],[s*.100,.862,-.150],[s*.118,.900,-.100]],[.006,.005,.006],5,4);
  // the other cars' drivers keep still: their arms belong to the body
  if(arms){const p=parts(k,q,ac),u=new THREE.Object3D(),f=new THREE.Object3D();for(const s of[-1,1]){reach(s,0,u,f);u.updateMatrix();f.updateMatrix();k.M.copy(u.matrix);p.up();k.M.copy(f.matrix);p.fo();k.M.copy(sitz);p.hand(s)}}
  return k}
// Takes the triangles whose corners all pass the test out of a mesh, into a mesh of their own (in the frame of M).
// whole: only parts that lie inside with every triangle, nothing is cut off a larger one.
export function takeOut(g,test,M=new THREE.Matrix4(),whole=false){const P=g.attributes.position,I=g.index.array,n=P.count,q=new Float32Array(n*3),own=new Uint8Array(n),rest=[],idx=[],to=new Map(),v=V();
  for(let i=0;i<n;i++){v.fromBufferAttribute(P,i).applyMatrix4(M);v.toArray(q,i*3);own[i]=test(v,i)?1:0}
  if(whole){const id=i=>Math.round(q[i*3]*5e3)+'_'+Math.round(q[i*3+1]*5e3)+'_'+Math.round(q[i*3+2]*5e3),out=new Set(),T=[];for(let i=0;i<I.length;i+=3){const t=[I[i],I[i+1],I[i+2]],k=t.filter(j=>own[j]);if(k.length===3)T.push([t,t.map(id)]);else for(const j of k)out.add(id(j))}
    for(let more=true;more;){more=false;for(const[t,k]of T)if(own[t[0]]&&k.some(x=>out.has(x))){for(const x of k)out.add(x);for(const j of t)own[j]=0;more=true}}for(let i=0;i<n;i++)if(own[i]&&out.has(id(i)))own[i]=0}
  for(let i=0;i<I.length;i+=3){const a=I[i],b=I[i+1],c=I[i+2];if(own[a]&&own[b]&&own[c])for(const j of[a,b,c]){if(!to.has(j))to.set(j,to.size);idx.push(to.get(j))}else rest.push(a,b,c)}
  const w=new THREE.BufferGeometry(),src=[...to.keys()],put=(k,a)=>w.setAttribute(k,new THREE.BufferAttribute(new Float32Array(src.flatMap(i=>[a[i*3],a[i*3+1],a[i*3+2]])),3));put('position',q);for(const k of['normal','color','aM'])put(k,g.attributes[k].array);
  w.attributes.normal.applyNormalMatrix(new THREE.Matrix3().setFromMatrix4(M));w.setIndex(idx);w.computeBoundingSphere();g.setIndex(new THREE.BufferAttribute(new Uint32Array(rest),1));return w}
// The steering wheel leaves the cabin's mesh for its own frame (x left, y up in its plane, z away from the driver), so that it can turn.
export const takeWheel=g=>takeOut(g,v=>Math.abs(v.x)<.166&&Math.abs(v.y)<.118&&v.z>-.056&&v.z<.043,new THREE.Matrix4().makeRotationX(LEAN).setPosition(...WHEEL).invert());
const cache=new Map();
export function driverGeo(color,second,hero){const key=[color,second,hero].join();if(cache.has(key))return cache.get(key);
  // whichever of the car's two colours is the stronger one goes on helmet and suit
  const c=new THREE.Color(color),d=new THREE.Color(second??0xffffff),sat=x=>Math.max(x.r,x.g,x.b)-Math.min(x.r,x.g,x.b),a=sat(c)>=sat(d)?c:d,ac=(sat(a)>.08?a:new THREE.Color(0xc8161c)).getHex(),q=hero?1:.55;
  const geo=k=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(k.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(k.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(k.c,3));g.setAttribute('aM',new THREE.Float32BufferAttribute(k.m,3));g.setIndex(k.i);g.computeBoundingSphere();return g};
  const o={body:geo(body(q,ac,0x14161c,!hero)),head:geo(head(q,ac,0x14161c))};if(hero){const mk=f=>{const k=new Kit();f(parts(k,q,ac));return geo(k)};o.up=mk(p=>p.up());o.fo=mk(p=>p.fo());o.hands=mk(p=>{p.hand(1);p.hand(-1)})}cache.set(key,o);return o}
