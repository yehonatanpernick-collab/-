import {clamp,lerp,damp,wrapPi} from './util.js';
export class Driver{
  constructor(car,skill,seed){this.car=car;this.skill=skill;this.off=0;this.offT=0;this.t=seed*7.3;this.stuck=0;this.inp={steer:0,throttle:0,brake:0,hand:false,tc:1,abs:1,assist:1,rate:16}}
  update(dt,cars,boost=1){const c=this.car,T=c.track,L=c.loc,v=Math.max(c.speed,1);this.t+=dt;
    // avoid traffic
    let want=0,limit=1e9;
    for(const o of cars){if(o===c)continue;let ds=o.loc.s-L.s;if(ds>T.length/2)ds-=T.length;if(ds<-T.length/2)ds+=T.length;
      const dd=o.loc.d-L.d;const closing=c.speed-o.speed;
      if(ds>0&&ds<8+Math.max(0,closing)*1.6+v*.12&&Math.abs(dd)<2.7){const room=o.loc.d>0?-1:1;want=o.loc.d+room*3.1-T.line[L.i];if(ds<7&&Math.abs(dd)<1.9)limit=Math.min(limit,o.speed-.3+(ds-5)*.8)}
      else if(Math.abs(ds)<5.2&&Math.abs(dd)<3.1)want=-Math.sign(dd||1)*2.2}
    this.offT=want||Math.sin(this.t*.13)*.35;this.off=damp(this.off,this.offT,want?1.5:.6,dt);
    const look=6+v*.30,ti=T.w((L.i+Math.round(look/T.ds))%T.n);const td=clamp(T.line[ti]+this.off,-5.3,5.3);
    const tx=T.px[ti]+T.nx[ti]*td-c.x,tz=T.pz[ti]+T.nz[ti]*td-c.z;const a=wrapPi(Math.atan2(tx,tz)-c.yaw);const dist=Math.hypot(tx,tz);
    const k=2*Math.sin(a)/dist;const des=Math.atan(2.78*k)+k*v*v*.0022;
    const mu=c.spec.mu,ay=mu*(9.81+c.spec.df*v*v),maxS=clamp(Math.atan(2.78*ay/Math.max(v*v,30))+.075,.05,.62);
    const I=this.inp;I.steer=clamp(des/maxS,-1,1);
    const j=T.w((L.i+Math.round(v*.16/T.ds))%T.n);let tv=T.vopt[j]*Math.min(this.skill*boost,.91*Math.sqrt(mu*(9.81+c.spec.df*v*v)/(1.5*(9.81+.0024*v*v))));const e=Math.abs(L.d-T.line[L.i]);if(e>2.5)tv*=.97;if(L.surf>=2)tv=Math.min(tv,34);tv=Math.min(tv,limit);
    const dv=tv-c.speed;I.throttle=clamp(dv*.6+.25,0,1);I.brake=dv<-.6?clamp(-dv*.32,0,1):0;if(I.brake>0)I.throttle=0;
    if(Math.abs(wrapPi(c.yaw-L.yaw))>1.9||c.speed<1.5)this.stuck+=dt;else this.stuck=0;
    return I}
}
