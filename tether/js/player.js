// Movement: run, charged leap, pendulum swing, wall run and crawl, line launch, grab and throw, ground slam.
import * as THREE from 'three';import {clamp,damp,smooth} from './util.js';
const V=THREE.Vector3,Q=THREE.Quaternion,UP=new V(0,1,0),G=21,R=.42;
const a1=new V(),a2=new V(),a3=new V(),a4=new V(),q1=new Q(),q2=new Q(),m1=new THREE.Matrix4(),hitR={};
const basis=(f,u,o)=>{a1.copy(u).normalize();a2.copy(f).addScaledVector(a1,-f.dot(a1)).normalize();a3.crossVectors(a1,a2);return o.setFromRotationMatrix(m1.makeBasis(a3,a1,a2))};
export class Player{
 constructor(world,body,fx,traffic,crowd,snd){Object.assign(this,{w:world,b:body,fx,tr:traffic,cr:crowd,snd});this.p=new V();this.v=new V();this.st='air';this.yaw=0;this.cy=0;this.cp=-.12;this.face=new V(0,0,1);this.up=new V(0,1,0);this.side=1;this.lines=[];this.t=0;this.idleLook=9;this.charge=0;this.land=9;this.air=0;this.zipCd=0;this.camD=5;this.cam=new V();this.fov=60;this.shake=0;this.roll=0;this.throwT=9;this.trick=0;this.trickA=0;this.q=new Q();this.safe=new V();this.cf=new V();this.cr_=new V();this.mv=new V();this.tgt=null;this.lead=new V();this.dip=0;this.phase=0;this.slam=false;this.boost=0}
 place(x,y,z,yaw){this.p.set(x,y,z);this.safe.copy(this.p);this.v.set(0,0,0);this.yaw=this.cy=yaw;this.face.set(Math.sin(yaw),0,Math.cos(yaw));this.st='ground';this.rope=null}
 frame(){const c=Math.cos(this.cp);this.cf.set(Math.sin(this.cy)*c,Math.sin(this.cp),Math.cos(this.cy)*c);this.cr_.set(-Math.cos(this.cy),0,Math.sin(this.cy))}
 ray(o,d,m){return this.w.ray(o,d,m,hitR)}
 // ---- where can a line hold?
 anchor(){const o=a4.copy(this.p);o.y+=1.4;const sp=Math.hypot(this.v.x,this.v.z);let hx=this.mv.x,hz=this.mv.z;if(Math.hypot(hx,hz)<.2){if(sp>6){hx=this.v.x;hz=this.v.z}else{hx=this.cf.x;hz=this.cf.z}}const base=Math.atan2(hx,hz);let best=null,bs=-1e9;const d=new V();
  for(const el of[.55,.8,1.05])for(const y of[.25,.5,.8,1.15,1.5])for(const s of[1,-1]){const a=base+y*s,c=Math.cos(el);d.set(Math.sin(a)*c,Math.sin(el),Math.cos(a)*c);const h=this.ray(o,d,95);if(!h.hit||!h.s||h.t<9)continue;const px=o.x+d.x*h.t,py=o.y+d.y*h.t,pz=o.z+d.z*h.t,fw=(px-o.x)*Math.sin(base)+(pz-o.z)*Math.cos(base),up=py-o.y;const sc=-Math.abs(up-34)*.03-Math.abs(fw-24)*.035-y*.35+(s===-this.side?.35:0);if(sc>bs){bs=sc;best={p:new V(px,py,pz),s}}}
  if(best)return best;
  // rooftops near by: catch the closest edge that is still above
  let bd=1e9;this.w.around(o.x,o.z,150,s=>{const top=s.par||s.y1;if(top<o.y+9)return;for(const e of s.poly){const dx=e[0]-o.x,dz=e[1]-o.z,L=Math.hypot(dx,dz);const f=(dx*Math.sin(base)+dz*Math.cos(base))/(L+1);const y=Math.min(top,o.y+Math.max(14,L*.9));if(y<Math.max(o.y+9,s.y0))continue;const c=L-f*60;if(L<150&&f>-.2&&c<bd){bd=c;best={p:new V(e[0],y,e[1]),s:(dx*Math.cos(base)-dz*Math.sin(base))>0?1:-1}}}});
  return best}
 swing(first){const a=this.anchor();if(!a){ // nothing tall enough: spring onward instead
   const h=this.p.y-this.w.floor(this.p.x,this.p.z,this.p.y);if(first&&h<1){this.v.y=15;this.v.addScaledVector(this.face,9);this.leap();this.p.y+=.05;this.zipCd=.25;this.snd.whoosh();return true}if(h<30&&this.v.y<4)this.dash();return false}
  const L=a.p.distanceTo(a4.copy(this.p).setY(this.p.y+1.4));this.side=a.s;this.rope={p:a.p,L:clamp(L*.94,8,90),t:0};this.lines.push({a:a.p,hand:this.side,t:0,live:true});this.st='swing';this.snd.web();if(first&&this.p.y-this.w.floor(this.p.x,this.p.z,this.p.y)<1){this.v.y=Math.max(this.v.y,11);this.v.addScaledVector(this.face,5)}return true}
 cut(){if(this.rope){this.rope=null;for(const l of this.lines)if(l.live&&!l.car)l.live=false}}
 leap(){this.st='air';this.air=0;this.cut()}
 // ---- point to launch to
 target(){this.frame();const o=a4.copy(this.cam),d=new V().copy(this.cf);d.y+=.06;d.normalize();let best=null,bs=.93;const h=this.ray(o,d,150);let wall=null;if(h.hit&&h.s&&h.t>this.camD+6)wall={p:new V(o.x+d.x*h.t,o.y+d.y*h.t,o.z+d.z*h.t),n:new V(h.nx,h.ny,h.nz),s:h.s,top:h.ny>.5};
  const self=this.p;this.w.around(self.x+this.cf.x*50,self.z+this.cf.z*50,75,s=>{const y=s.par||s.y1;if(!s.b||y>self.y+80||y<self.y-60)return;for(let i=0;i<s.poly.length;i++){const a=s.poly[i],b=s.poly[(i+1)%s.poly.length];for(const t of[.08,.5,.92]){const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;a1.set(x-o.x,y-o.y,z-o.z);const L=a1.length();if(L>125||(x-self.x)**2+(y-self.y)**2+(z-self.z)**2<110)continue;const c=a1.dot(d)/L-(L*.0003);if(c>bs){a2.copy(a1).divideScalar(L);const q=this.w.ray(o,a2,L-1.6,{});if(q.hit)continue;bs=c;best={p:new V(x,y,z),s,top:true,edge:true}}}}});
  this.tgt=best||wall;return this.tgt}
 zip(){if(this.zipCd>0)return;const t=this.tgt;if(t){this.cut();this.st='zip';this.z={...t,t:0};this.zipCd=.35;for(const s of[1,-1])this.lines.push({a:t.p.clone(),hand:s,t:0,live:true,zip:true});this.snd.web();this.v.multiplyScalar(.4)}else this.dash()}
 dash(){if(this.zipCd>0||this.st==='ground')return;this.zipCd=.7;const d=Math.hypot(this.mv.x,this.mv.z)>.2?a1.copy(this.mv).setY(0).normalize():a1.copy(this.cf).setY(0).normalize();this.v.x=d.x*Math.max(26,Math.hypot(this.v.x,this.v.z)+5);this.v.z=d.z*Math.max(26,Math.hypot(this.v.x,this.v.z)+5);this.v.y=Math.max(this.v.y,8);for(const s of[1,-1]){const e=this.p.clone().addScaledVector(d,34).add(a2.set(s*6*d.z,14,-s*6*d.x));this.lines.push({a:e,hand:s,t:0,live:false})}this.snd.web();this.boost=.35}
 grab(){if(this.held){const c=this.held;this.held=null;c.mode='dyn';c.still=0;const d=a1.copy(this.cf);d.y=Math.max(d.y+.16,-.35);d.normalize();c.v.copy(d).multiplyScalar(46).addScaledVector(this.v,.5);c.w.set((Math.random()-.5)*9,(Math.random()-.5)*5,(Math.random()-.5)*9);for(const l of this.lines)if(l.car)l.live=false;this.throwT=0;this.snd.whoosh();this.shake=.2;return}
  const c=this.cand;if(!c)return;this.tr.loose(c);c.mode='held';this.held=c;c.w.set((Math.random()-.5)*3,(Math.random()-.5)*3,(Math.random()-.5)*3);this.lines.push({car:c,hand:-1,t:0,live:true});this.lines.push({car:c,hand:-1,t:0,live:true,o:1});this.snd.web();this.throwT=0}
 smash(){if(this.st==='ground'){this.boom(18,16);this.slamT=0}else if(!this.slam){this.cut();if(this.st==='wall')this.off(6,2);this.st='air';this.slam=true;this.v.x*=.3;this.v.z*=.3;this.v.y=8}}
 boom(r,pw){const c=a4.copy(this.p);const n=this.tr.blast(c,r,pw,1);this.fx.ring(c,r);this.cr.scare(c,45);this.shake=.9;this.snd.boom(1);return n}
 off(out,up){const n=this.wall.n;this.p.addScaledVector(n,.5);this.p.y-=.5;this.v.set(n.x*out,up,n.z*out);this.face.copy(n);this.leap()}
 enter(s,n){this.cut();this.st='wall';this.wall={s,n:n.clone()};this.wf=new V(0,1,0);const vt=a1.copy(this.v).addScaledVector(n,-this.v.dot(n));this.wv=vt.clone();this.wv.y=Math.max(this.wv.y,Math.min(14,this.v.length()*.45));let d=1e9;for(const e of s.E)if(Math.abs(e[0]-n.x)+Math.abs(e[1]-n.z)<.01)d=this.p.x*e[0]+this.p.z*e[1]-e[2];this.p.addScaledVector(n,.04-d);this.p.y+=.7;this.wt=0;this.slam=false;this.snd.step(1)}
 // ---- one physics step
 step(dt,I){const p=this.p,v=this.v;this.t+=dt;this.frame();this.zipCd-=dt;this.land+=dt;this.throwT+=dt;this.boost=Math.max(0,this.boost-dt);const m=Math.min(1,Math.hypot(I.mx,I.my));
  this.mv.set(this.cr_.x*I.mx+Math.sin(this.cy)*I.my,0,this.cr_.z*I.mx+Math.cos(this.cy)*I.my);
  if(I.jumpDown){this.charge=.001}
  if(this.st==='ground'){
   if(this.charge>0&&I.jump)this.charge+=dt;const cr=this.charge>.18;
   const tv=m<.05?0:cr?3:m<.55?1.6+m*2:I.sprint||m>.92?11.5:6.5;const acc=this.land<.25?18:46;a1.copy(this.mv);if(m>.05)a1.normalize();const cs=Math.hypot(v.x,v.z);const T=Math.max(tv,cs>12?cs-9*dt*3:0);v.x+=clamp(a1.x*T-v.x,-acc*dt,acc*dt);v.z+=clamp(a1.z*T-v.z,-acc*dt,acc*dt);v.y=0;if(m>.05)this.face.lerp(a1,1-Math.exp(-12*dt)).normalize();
   if(this.charge>0&&I.jumpUp){const k=clamp((this.charge-.12)/.75,0,1);v.y=10+k*27;v.addScaledVector(this.face,m>.1?3+k*7:k*2);this.charge=0;this.leap();p.y+=.05;this.snd.whoosh();if(k>.5){this.fx.puff(p,14);this.shake=.25}}
   else if(I.swingDown&&this.swing(true)){}
   else{const oy=p.y;p.addScaledVector(v,dt);this.walls(dt,I,m);if(this.st!=='ground')return;const f=this.w.floor(p.x,p.z,p.y+.7);if(oy-f>.75){this.st='air';this.air=0}else{p.y=damp(p.y,f,24,dt);if(Math.abs(p.y-f)<.02)p.y=f;if(f>-1)this.safe.copy(p)}}
   return}
  if(this.st==='wall'){this.onWall(dt,I,m);return}
  if(this.st==='zip'){const z=this.z;z.t+=dt;const d=a1.copy(z.p).sub(p);if(!z.edge)d.y-=.6;const L=d.length();const sp=Math.min(72,26+z.t*90);d.divideScalar(L||1);v.copy(d).multiplyScalar(sp);if(d.x*d.x+d.z*d.z>.01)this.face.set(d.x,0,d.z).normalize();
   if(I.jumpDown&&L<26&&z.t>.12)z.launch=true;
   if(L<sp*dt+.7||z.t>3.2){this.lines.forEach(l=>{if(l.zip)l.live=false});if(z.launch){p.copy(z.p);v.set(d.x*30,20,d.z*30);p.y+=.4;this.leap();this.trick=1;this.trickA=0;this.snd.whoosh()}else if(z.top){p.copy(z.p);if(z.edge){let dx=0,dz=0;for(const e of z.s.E){const q=e[0]*p.x+e[1]*p.z-e[2];if(q>-.3){dx-=e[0]*.2;dz-=e[1]*.2}}p.x+=dx;p.z+=dz}v.set(0,0,0);this.st='ground';this.perch=true;this.land=.1;this.snd.step(1)}else{p.copy(z.p).addScaledVector(z.n,.3);this.enter(z.s,z.n)}this.charge=0;return}
   const py=p.y;p.addScaledVector(v,dt);if(p.y<this.w.land(p.x,p.z)+.05)p.y=this.w.land(p.x,p.z)+.05;return}
  // airborne
  this.air+=dt;this.perch=false;const py=p.y;
  if(this.st==='swing'){const r=this.rope;r.t+=dt;v.y-=G*dt;if(m>.05){const k=this.mv.dot(v)>0?9:13;v.x+=this.mv.x*k*dt;v.z+=this.mv.z*k*dt}
   const hs=Math.hypot(v.x,v.z);if(v.y<3&&hs<44&&hs>.5){const k=15*dt/hs;v.x+=v.x*k;v.z+=v.z*k}else if(hs<=.5)v.addScaledVector(this.face,8*dt);
   const gy=this.w.floor(p.x+v.x*.35,p.z+v.z*.35,p.y+1);if(r.p.y-r.L<gy+3.2)r.L=Math.max(5,r.L-Math.max(16,(gy+3.2-(r.p.y-r.L))*3)*dt);else r.L=Math.max(9,r.L-2.2*dt);
   if(hs>8){a2.set(v.x/hs,0,v.z/hs);const h=this.w.ray(a3.copy(p).setY(p.y+1),a2,hs*.95+4,hitR);if(h.hit&&h.s&&Math.abs(h.ny)<.5&&(h.s.par||h.s.y1)>p.y+4){const vn=v.x*h.nx+v.z*h.nz,k=(1-h.t/(hs*.95+4))*4.2*dt;const tx=v.x-vn*h.nx,tz=v.z-vn*h.nz,tl=Math.hypot(tx,tz)||1;v.x-=h.nx*vn*k;v.z-=h.nz*vn*k;v.x+=tx/tl*-vn*k*.9;v.z+=tz/tl*-vn*k*.9}}
   p.addScaledVector(v,dt);const d=a1.copy(p).setY(p.y+1.4).sub(r.p),L=d.length();if(L>r.L){d.divideScalar(L);p.addScaledVector(d,-(L-r.L)*Math.min(1,dt*22));const vr=v.dot(d);if(vr>0){const s0=v.length();v.addScaledVector(d,-vr);const s1=v.length();if(s1>4)v.multiplyScalar(Math.min(1.25,(s0*.75+s1*.25)/s1))}}
   const ax=r.p.x-p.x,az=r.p.z-p.z,past=ax*v.x+az*v.z<0;
   if(I.swingUp||!I.swing){const k=v.y>0?1:.2;v.y+=5.5*k;v.multiplyScalar(1+.06*k);this.leap();if(v.y>13&&Math.random()<.75){this.trick=Math.random()<.5?1:2;this.trickA=0}}
   else if(past&&r.t>.5&&(v.y<2.5&&p.y+1.4>r.p.y-r.L*.75||Math.hypot(ax,az)>r.L*.72)){this.cut();v.y+=5;if(!this.swing(false))this.st='air'}
   else if(I.jumpDown){v.y+=13;this.leap();this.charge=0;this.trick=1;this.trickA=0;this.snd.whoosh()}
   const S=v.length();if(S>58)v.multiplyScalar(58/S);if(hs>1){a1.set(v.x,0,v.z).normalize();this.face.lerp(a1,1-Math.exp(-7*dt)).normalize()}
  }else{const dv=I.dive&&v.y<6;v.y-=(this.slam?58:dv?34:v.y>0&&!I.jump?G*1.05:G)*dt;const lim=this.slam?85:dv?78:54;if(v.y<-lim)v.y=-lim;if(m>.05){const hs=Math.hypot(v.x,v.z),k=17;v.x+=this.mv.x*k*dt;v.z+=this.mv.z*k*dt;const h2=Math.hypot(v.x,v.z),mx=Math.max(17,hs);if(h2>mx){v.x*=mx/h2;v.z*=mx/h2}}
   const hs=Math.hypot(v.x,v.z);if(hs>30)v.multiplyScalar(1-.12*dt);if(m>.1||hs>5){a1.set(v.x,0,v.z).addScaledVector(this.mv,4);if(a1.lengthSq()>.5)this.face.lerp(a1.normalize(),1-Math.exp(-5*dt)).normalize()}
   if((I.swingDown||I.swing&&this.air>.12)&&!this.slam)this.swing(false)&&(this.trick=0);else if(I.jumpDown&&this.air>.1){this.dash();this.charge=0}
   p.addScaledVector(v,dt)}
  if(this.trick){this.trickA+=dt*(this.trick===1?8.4:7);if(this.trickA>Math.PI*2){this.trick=0;this.trickA=0}}
  // landing before walls, using last frame's height so fast dives can't tunnel
  const f=this.w.floor(p.x,p.z,Math.max(py,p.y));if(p.y<=f&&v.y<=0){if(f<-1){this.splash();return}const imp=-v.y;p.y=f;this.cut();this.st='ground';this.trick=0;this.trickA=0;this.charge=0;if(this.slam){this.slam=false;this.boom(clamp(9+imp*.22,10,24),clamp(9+imp*.22,11,24));this.slamT=0;this.land=0;v.set(0,0,0)}else{if(imp>16){this.land=0;this.shake=Math.min(.7,imp*.014);this.fx.puff(p,imp>30?26:10);this.snd.boom(.25);v.x*=.55;v.z*=.55;if(imp>42){this.tr.blast(p,8,8);this.fx.ring(p,8)}}else{this.land=.12;this.snd.step(.8)}}v.y=0;return}
  this.walls(dt,I,m);if(p.y<-2.4)this.splash()}
 splash(){this.fx.splash(this.p);this.snd.boom(.3);this.cut();this.p.copy(this.safe);this.p.y+=.2;this.v.set(0,0,0);this.st='ground';this.dip=1}
 walls(dt,I,m){const p=this.p,v=this.v;let W=null,wn=null;this.w.around(p.x,p.z,1.5,s=>{const top=s.y1;if(p.y>top-.45||p.y+1.75<s.y0)return;let d=-1e9,b;for(const e of s.E){const q=e[0]*p.x+e[1]*p.z-e[2];if(q>d){d=q;b=e}}if(d>=R)return;if(d<-3.5)return;
    if(this.st==='ground'&&(s.par||top)-p.y<1.3)return;p.x+=b[0]*(R-d);p.z+=b[1]*(R-d);const vn=v.x*b[0]+v.z*b[1];a2.set(b[0],0,b[1]);if(vn<0){const into=-(this.mv.x*b[0]+this.mv.z*b[1]);const head=top-p.y;const spd=Math.hypot(v.x,v.z)+.1;if((this.st==='swing'||I.swing)&&-vn<spd*.8){v.x-=vn*1.25*b[0];v.z-=vn*1.25*b[1];const k=Math.min(1.25,spd/(Math.hypot(v.x,v.z)+.1));v.x*=k;v.z*=k}else if(!this.slam&&head>1.6&&!I.dive&&(into>.35||this.st!=='ground'&&(-vn>5||into>.1))){W=s;wn=a2.clone()}else{v.x-=vn*b[0];v.z-=vn*b[1]}}});
  if(W)this.enter(W,wn)}
 onWall(dt,I,m){const p=this.p,w=this.wall,n=w.n;this.wt+=dt;const S=a1.set(-n.z,0,n.x);let sx=0,sy=0;const cn=-(this.cf.x*n.x+this.cf.z*n.z),cs=this.cf.x*S.x+this.cf.z*S.z,rs=this.cr_.x*S.x+this.cr_.z*S.z,rn=-(this.cr_.x*n.x+this.cr_.z*n.z);
  sy=I.my;sx=I.mx*rs*1.0;if(cn<.55){sx+=I.my*cs*(1-Math.max(0,cn));sy=I.my*(cn>-.3?.45+.55*Math.max(0,cn):.6)}const L=Math.hypot(sx,sy);const run=m>.72&&!I.crawl;const sp=L<.05?0:run?13.5:3.4;const tx=L>.05?sx/L*sp:0,ty=L>.05?sy/L*sp:0;const k=run?26:16;const vs=this.wv.dot(S);const ns=vs+clamp(tx-vs,-k*dt,k*dt);this.wv.y+=clamp(ty-this.wv.y,-k*dt,k*dt);const vy=this.wv.y;this.wv.copy(S).multiplyScalar(ns);this.wv.y=vy;
  p.addScaledVector(this.wv,dt);
  let d=-1e9,b;for(const e of w.s.E){const q=e[0]*p.x+e[1]*p.z-e[2];if(q>d){d=q;b=e}}if(d>-3){if(b[0]*n.x+b[1]*n.z<.999){const o=S.dot(this.wv);n.set(b[0],0,b[1]);this.wv.set(-n.z*o,vy,n.x*o)}p.x+=b[0]*(.04-d);p.z+=b[1]*(.04-d)}
  // another building in the way: step onto it
  this.w.around(p.x,p.z,1,s=>{if(s===w.s||p.y>s.y1-.3||p.y<s.y0)return;let d=-1e9,b;for(const e of s.E){const q=e[0]*p.x+e[1]*p.z-e[2];if(q>d){d=q;b=e}}if(d<.02&&d>-2){const vn=this.wv.x*b[0]+this.wv.z*b[1];if(b[0]*n.x+b[1]*n.z>.9){w.s=s;p.x+=b[0]*(.04-d);p.z+=b[1]*(.04-d)}else if(vn<0){p.x+=b[0]*(.04-d);p.z+=b[1]*(.04-d);const y=this.wv.y;w.s=s;n.set(b[0],0,b[1]);this.wv.set(0,y,0)}}});
  this.v.copy(this.wv);if(this.wv.length()>1.5){a2.copy(this.wv).normalize();this.wf=(this.wf||new V(0,1,0)).lerp(a2,1-Math.exp(-10*dt)).normalize()}else this.wf=this.wf||new V(0,1,0);
  const top=w.s.par||w.s.y1;if(p.y>top-.1){p.addScaledVector(n,-.35);p.y=top+.02;this.v.set(-n.x*3,run?8.5:0,-n.z*3);if(run){this.leap();this.trick=1;this.trickA=0}else this.st='ground';this.face.set(-n.x,0,-n.z);this.perch=!run;this.charge=0;return}
  const fl=this.w.land(p.x+n.x*.5,p.z+n.z*.5);if(p.y<fl+.35&&this.wv.y<0||p.y<w.s.y0){p.addScaledVector(n,.5);p.y=Math.max(p.y,fl);this.st=p.y<fl+.4?'ground':'air';this.face.copy(n);return}
  if(this.charge>0&&I.jump)this.charge+=dt;
  if(I.dive){this.off(3,0);return}if(I.swingDown){this.off(9,8);this.swing(false);return}
  if(this.charge>0&&I.jumpUp){const k=clamp((this.charge-.12)/.7,0,1);const up=this.wv.y>6?1:0;this.off(8+k*12,10+k*16+up*4);this.charge=0;this.trick=2;this.trickA=0;this.snd.whoosh()}}
 // ---- per frame: input, substeps, pose, camera
 update(dt,I,camera){this.idleLook+=dt;if(I.lx||I.ly){this.cy-=I.lx;this.cp=clamp(this.cp-I.ly,-1.35,1.2);this.idleLook=0}
  const n=Math.min(4,Math.ceil(dt/.0125));for(let i=0;i<n;i++){this.step(dt/n,I);I.jumpDown=I.jumpUp=I.swingDown=I.swingUp=false}
  if(I.zipDown)this.zip();if(I.grabDown)this.grab();if(I.smashDown)this.smash();I.zipDown=I.grabDown=I.smashDown=false;
  const p=this.p;if(p.x>2120){p.x=2120;this.v.x=-6}if(this.held){const c=this.held;const t=a1.copy(p).addScaledVector(this.cf,7.5);t.y=p.y+(this.st==='ground'?5.2:3.5)+Math.max(0,this.cf.y)*4;const d=t.sub(c.p);const L=d.length();if(L>70||c.p.y<-3){this.held=null;c.mode='dyn';this.lines.forEach(l=>{if(l.car)l.live=false})}else{c.v.lerp(d.multiplyScalar(6.5).clampLength(0,65).add(this.v),1-Math.exp(-9*dt));c.w.multiplyScalar(1-.6*dt)}}
  this.pick=(this.pick||0)-dt;if(this.pick<0){this.pick=.1;this.cand=this.held?null:this.tr.pick(a4.copy(p).setY(p.y+1.4),a1.copy(this.cf),48,.86);this.target()}
  this.animate(dt,I);this.camera(dt,I,camera)}
 animate(dt,I){const b=this.b,p=this.p,v=this.v,hs=Math.hypot(v.x,v.z);let up=a4.set(0,1,0),k=11,f=this.face,pivot=.95;const st=this.st;const qd=q2;let extra=0;
  if(st==='ground'){const m=hs;if(this.slamT!==undefined&&(this.slamT+=dt)<.55){b.pose('land');k=20}else if(this.land<.38&&m<9){b.pose('land');k=18}else if(this.charge>.18&&I.jump){b.pose('crouch');k=9}else if(m<.35){b.pose(this.perch?'perch':'idle');const s=Math.sin(this.t*1.9)*.018;b.tgt[b.ix.Spine2].multiply(q1.setFromAxisAngle(a1.set(1,0,0),s));b.tgt[b.ix.LeftArm].multiply(q1.setFromAxisAngle(a1.set(0,0,1),s*.7));k=8}
    else{this.perch=false;const c=m<2.7?'walk':m<5?'jog':'run',sp=b.clips[c].speed,cyc=b.clips[c].dur;const rate=m/(sp*cyc)/(m>5?1+(m-5)*.095:1);this.phase+=dt*rate;b.dropT=0;const y=b.sample(c,this.phase,b.tgt);b.dropT=-y;k=26;a1.copy(f).multiplyScalar(clamp((m-4)*.010,0,.09));up.add(a1);const turn=this.mv.dot(a1.set(f.z,0,-f.x));up.addScaledVector(a1,turn*.25);const t=Math.floor(this.phase*2);if(t!==this.ft){this.ft=t;this.snd.step(clamp(m/14,.15,.7))}}
    if(this.held&&this.throwT>.05){b.pose('lift',m<.35?1:.55)}}
  else if(st==='wall'){const s=this.wv.length();up.copy(this.wall.n);f=this.wf;pivot=0;if(s>5){this.phase+=dt*s/(b.clips.run.speed*b.clips.run.dur)/1.75;b.dropT=0;b.dropT=-b.sample('run',this.phase,b.tgt);k=26;up.addScaledVector(f,.22);const t=Math.floor(this.phase*2);if(t!==this.ft){this.ft=t;this.snd.step(.5)}}else{this.phase+=dt*s*.42;const w=.5+.5*Math.sin(this.phase*Math.PI*2);b.pose('crawlA');b.pose('crawlA_m',w);k=14}}
  else if(st==='swing'){const r=this.rope;const d=a1.copy(r.p).sub(p).normalize();const fw=d.x*f.x+d.z*f.z;up.lerp(d,.72).normalize();const sfx=this.side>0?'_m':'';const w=smooth(.15,-.45,fw);b.pose('swing'+sfx);b.pose('swingB'+sfx,w);k=7;pivot=1.35}
  else if(st==='zip'){b.pose('zip');k=16;up.addScaledVector(a1.copy(v).normalize(),.5);if(v.y>25)up.set(0,1,0).addScaledVector(f,-.1)}
  else{const vy=v.y;if(this.slam){b.pose('slam');k=14}else if(this.trick){b.pose(this.trick===1?'tuck':'star');k=13;extra=this.trickA}else if(this.boost>0){b.pose('zip');k=16}else if(vy>5){b.pose('jump');k=9}else{const dv=smooth(-20,-34,vy)*1;b.pose('fall');const s=Math.sin(this.t*7)*.10;b.tgt[b.ix.LeftArm].multiply(q1.setFromAxisAngle(a1.set(0,0,1),s));b.tgt[b.ix.RightArm].multiply(q1.setFromAxisAngle(a1.set(0,0,1),-s));if(dv>0||I.dive)b.pose('dive',I.dive?1:dv);k=6;const pitch=I.dive&&vy<2?2.55:smooth(-8,-34,vy)*2.5;up.set(0,Math.cos(pitch),0).addScaledVector(f,Math.sin(pitch))}}
  if(this.throwT<.32&&!this.held){b.pose('throw',st==='ground'?1:.75);k=24;if(st==='ground')f=a1.set(this.cf.x,0,this.cf.z).normalize()}
  basis(f,up,qd);this.q.slerp(qd,1-Math.exp(-(st==='wall'?14:10)*dt));b.apply(dt,k);
  const g=b.g;g.quaternion.copy(this.q);if(extra){g.quaternion.multiply(q1.setFromAxisAngle(this.trick===1?a1.set(1,0,0):a1.set(.25,1,.1).normalize(),this.trick===1?extra:-extra));pivot=.95}
  this.pv=damp(this.pv??.95,pivot,12,dt);g.position.copy(p);g.position.y+=this.pv;g.position.sub(a1.set(0,this.pv,0).applyQuaternion(g.quaternion));if(st==='wall')g.position.addScaledVector(this.wall.n,.0);
  if(st==='swing'){b.g.updateMatrixWorld(true);b.aim(this.side,a1.copy(this.rope.p).sub(b.hand(this.side,a2)).normalize(),Math.min(1,this.rope.t*8))}else if(this.held){b.aim(-1,a1.copy(this.held.p).sub(b.hand(-1,a2)).normalize(),.85)}
  b.g.updateMatrixWorld(true);for(const l of this.lines){l.t+=dt;if(!l.live)l.d=(l.d||0)+dt}this.lines=this.lines.filter(l=>l.live||l.d<.7)}
 camera(dt,I,cam){const v=this.v,p=this.p,sp=v.length(),hs=Math.hypot(v.x,v.z);
  if(this.idleLook>.9&&hs>4&&this.st!=='wall'){let d=Math.atan2(v.x,v.z)-this.cy;d=Math.atan2(Math.sin(d),Math.cos(d));if(Math.abs(d)<2.5)this.cy+=d*(1-Math.exp(-(this.st==='swing'?1.5:.9)*dt));const tp=this.st==='ground'?-.12:clamp(-.10+v.y*.006,-.75,.14);this.cp=damp(this.cp,tp,1.2,dt)}
  if(this.st==='wall'&&this.idleLook>.9){const n=this.wall.n;let d=Math.atan2(-n.x,-n.z)-this.cy;d=Math.atan2(Math.sin(d),Math.cos(d));this.cy+=d*(1-Math.exp(-.9*dt));this.cp=damp(this.cp,this.wv.y>4?.35:.1,1.2,dt)}
  this.frame();const por=cam.aspect<.8;const want=(por?5.6:4.7)+Math.min(3.4,sp*.07)+(this.held?3:0);const h=1.55+(this.st==='wall'?.1:0);const o=a4.copy(p);o.y+=h;if(this.st==='wall')o.addScaledVector(this.wall.n,.6);this.fl=this.fl||o.clone();const lag=this.st==='ground'?20:26;this.fl.x=damp(this.fl.x,o.x,lag,dt);this.fl.y=damp(this.fl.y,o.y,lag*.7,dt);this.fl.z=damp(this.fl.z,o.z,lag,dt);if(this.fl.distanceTo(o)>4)this.fl.lerp(o,.4);if(this.dip>0){this.fl.copy(o);this.dip=0}
  const back=a1.copy(this.cf).negate();const side=por?.12:.55;const r=this.w.ray(this.fl,back,want+.4,{});let D=r.hit?Math.max(.9,r.t-.35):want;const gl=this.w.land(this.fl.x+back.x*D,this.fl.z+back.z*D)+.35;this.camD=D<this.camD?damp(this.camD,D,30,dt):damp(this.camD,D,3.5,dt);if(D<this.camD-.6)this.camD=D+.3;
  this.cam.copy(this.fl).addScaledVector(back,this.camD).addScaledVector(this.cr_,side*Math.min(1,this.camD/4));if(this.cam.y<gl)this.cam.y=gl;this.shake=Math.max(0,this.shake-dt*1.7);const s=this.shake*this.shake*.35,t=this.t*38;this.cam.x+=Math.sin(t)*s;this.cam.y+=Math.sin(t*1.3+2)*s;this.cam.z+=Math.sin(t*.9+4)*s;
  cam.position.copy(this.cam);const lk=a2.copy(this.cam).add(this.cf);let lat=0;if(this.st==='swing')lat=clamp((v.x*this.cr_.x+v.z*this.cr_.z)*.006-this.side*.03,-.16,.16);this.roll=damp(this.roll,lat,3,dt);cam.up.set(0,1,0).addScaledVector(this.cr_,this.roll);cam.lookAt(lk);
  this.fov=damp(this.fov,(por?68:58)+clamp(sp-8,0,55)*.42,4,dt);if(Math.abs(cam.fov-this.fov)>.02){cam.fov=this.fov;cam.updateProjectionMatrix()}}}
