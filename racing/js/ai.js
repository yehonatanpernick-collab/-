// Rival drivers. They use the same car and the same inputs as the player, and slide through the corners for points.
import {clamp,damp,wrapPi} from './util.js';
export class Driver{
  constructor(car,skill,seed){this.car=car;this.skill=skill;this.stuck=0;this.next=0;this.t=0;this.key=0;this.lane=((seed*2.7)%3)-1.5;this.seed=seed;this.lim=1e9;this.inp={steer:0,throttle:0,brake:0,hand:false,tc:1,abs:1,assist:1.4,canReverse:true}}
  // waiting on the grid: wheels straight, own lane, no pedal work
  hold(){const I=this.inp;I.steer=this.key=0;I.throttle=0;I.brake=1;I.hand=false;this.stuck=0;this.lane=clamp(this.car.loc.d,-2.6,2.6);return{...I,canReverse:false}}
  update(dt,cars){const c=this.car,T=c.track,L=c.loc,I=this.inp,v=c.speed;this.t+=dt;
    if(this.t>=this.next){this.next=this.t+.10;const at=m=>T.w((L.i+Math.round(m/T.ds))%T.n);
      let want=this.lane;this.lim=1e9;for(const o of cars){if(o===c)continue;let ds=o.loc.s-L.s;if(ds>T.length/2)ds-=T.length;if(ds<-T.length/2)ds+=T.length;const dd=o.loc.d-L.d;if(ds>0&&ds<16&&Math.abs(dd)<3.4){if(o.speed<v+3)want=clamp(o.loc.d+(o.loc.d>0?-3.8:3.8),-4,4);if(ds<9)this.lim=Math.min(this.lim,o.speed-1+(ds-6)*.9)}else if(Math.abs(ds)<=6&&Math.abs(dd)<3.6)want=clamp(L.d-Math.sign(dd||1)*2.2,-4,4)}
      let bend=0;for(const m of[0,12,26,8+v*.9,8+v*1.5])bend=Math.max(bend,Math.abs(T.curv[at(m)]));const calm=c.sl<.2&&(v<9||bend<.0045);
      if(calm){
      const a=at(10+v*.75),chi=c.yaw+(c.vx>3?Math.atan2(c.vy,c.vx):0),e=wrapPi(Math.atan2(T.px[a]+T.nx[a]*want-c.x,T.pz[a]+T.nz[a]*want-c.z)-chi);const kv=T.curv[at(8+v*.9)],sl=c.sl>.4,corner=Math.abs(kv)>.0065||Math.abs(T.curv[L.i])>.0065;
      const go=!sl&&Math.abs(kv)>.0075&&v>11&&Math.sign(kv)===Math.sign(e)&&this.lim>1e8;I.hand=go;
      // grip driving is smooth and never asks for full lock; full lock is only for starting or holding a slide
      if(go)this.key=Math.sign(kv);else if(sl)this.key=corner?clamp(e*14,-1,1):c.beta<0?-1:1;else this.key=clamp(e*5-c.r*.30,-.5,.5);
      let vt=clamp(Math.sqrt(9.6*this.skill/Math.max(Math.abs(kv),.004)),11,38*this.skill);vt=Math.min(vt,this.lim);if(L.surf>=2)vt=Math.min(vt,20);I.throttle=v<vt?(sl&&!corner?.45:1):0;I.brake=v>vt+6&&!sl?1:0}else{
      const a=at(10+v*.75),chi=c.yaw+(c.vx>3?Math.atan2(c.vy,c.vx):0),e=wrapPi(Math.atan2(T.px[a]+T.nx[a]*want-c.x,T.pz[a]+T.nz[a]*want-c.z)-chi);const kv=T.curv[at(8+v*.9)],sl=c.sl>.4;
      this.key=clamp(e*(sl?14:18),-1,1);const go=!sl&&Math.abs(kv)>.0075&&v>11&&Math.sign(kv)===Math.sign(e)&&this.lim>1e8;I.hand=go;if(go)this.key=Math.sign(kv);
      let vt=clamp(Math.sqrt(9.6*this.skill/Math.max(Math.abs(kv),.004)),11,38*this.skill);vt=Math.min(vt,this.lim);if(L.surf>=2)vt=Math.min(vt,20);I.throttle=v<vt?1:0;I.brake=v>vt+6&&!sl?1:0}}
    I.steer=damp(I.steer,this.key,9,dt);
    if(Math.abs(wrapPi(c.yaw-L.yaw))>1.9||v<1.5)this.stuck+=dt;else this.stuck=0;return I}
}
