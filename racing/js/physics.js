// Vehicle dynamics: bicycle model with saturating tyres, friction circle, load transfer, gearbox, assists.
import {clamp,lerp,damp,wrapPi} from './util.js';
// ang: comfortable drift angle (rad), rg: rear grip while sliding, kick: how eagerly the tail steps out
export const SPECS={
  gt:   {name:'VELA GT',      desc:'מאוזנת, קלה לשליטה בהחלקה', mass:1340,power:520e3,mu:1.42,df:.0014,drag:.55,brake:1.0, ang:.56,rg:.86,kick:1.0},
  veloce:{name:'VELA Veloce', desc:'הרבה כוח, זוויות ענקיות',    mass:1300,power:640e3,mu:1.36,df:.0010,drag:.50,brake:.96,ang:.70,rg:.80,kick:1.25},
  corsa:{name:'VELA Corsa',   desc:'אחיזה גבוהה, דריפט מהיר',   mass:1240,power:560e3,mu:1.54,df:.0024,drag:.62,brake:1.08,ang:.48,rg:.92,kick:.85},
};
export const GEARS=[0,3.30,2.25,1.68,1.32,1.08,.90,.76],FINAL=3.75,WR=.384,IDLE=950,REDLINE=8400;
const A=1.40,B=1.38,G=9.81,HS=1/240;
export class Vehicle{
  constructor(track,spec){this.track=track;this.spec=spec;this.drift=true;this.loc={};this.reset(0,0)}
  reset(i,d,v=0){const t=this.track;i=t.w(((i%t.n)+t.n)%t.n);this.x=t.px[i]+t.nx[i]*d;this.z=t.pz[i]+t.nz[i]*d;this.yaw=t.yaw[i];this.vx=v;this.vy=0;this.r=0;this.steer=0;
    this.gear=1;this.rpm=IDLE;this.shift=0;this.thr=0;this.brk=0;this.ax=0;this.ay=0;this.pitch=0;this.roll=0;this.pv=0;this.rv=0;this.heave=0;this.spin=[0,0,0,0];this.wheelV=v;this.slipR=0;this.slipF=0;this.hit=0;this.hitImp=0;this.acc=0;this.rumble=0;this.auto=true;this.spinup=0;this.sl=0;this.beta=0;this.draft=0;this.held=0;this.flow=0;
    t.locate(this.x,this.z,i,this.loc);this.px=this.x;this.pz=this.z;this.pyaw=this.yaw;this.y=this.loc.y;this.tick=0}
  get speed(){return Math.hypot(this.vx,this.vy)}
  setGear(g){g=clamp(g,-1,7);if(g===this.gear)return false;this.gear=g;this.shift=.09;return true}
  // input: {steer -1..1 (+left), throttle, brake, hand, tc, abs, assist}
  step(dt,inp){this.acc+=dt;let k=0;while(this.acc>=HS&&k++<40){this.px=this.x;this.pz=this.z;this.pyaw=this.yaw;this.sub(HS,inp);this.acc-=HS}if(this.acc>HS)this.acc=0}
  sub(dt,inp){
    const sp=this.spec,L=this.loc,v=Math.abs(this.vx),vt=this.speed,off=L.surf>=2;
    const surfMu=[1,.94,.62,.52][L.surf];const mu=sp.mu*surfMu;
    // steering: limited to useful slip angle, plus gentle countersteer help
    const down=sp.df*vt*vt,ayMax=mu*(G+down);
    const maxS=clamp(Math.atan(2.78*ayMax/Math.max(vt*vt,30))+.075,.05,.62);
    const beta=v>4?Math.atan2(this.vy,v):0;const as=inp.assist??1,dm=this.drift&&this.vx>5;this.beta=this.vx>3?Math.atan2(this.vy,this.vx):0;
    // sl: 0 gripping, 1 sliding; hysteresis comes from the slip angle itself
    const sl=this.sl=dm?clamp((Math.abs(this.beta)-.10)/.14,0,1)*clamp((vt-5)/4,0,1):0,dir=this.beta<0?1:-1,into=inp.steer*dir;
    let tgt=inp.steer*maxS+(inp.assist??1)*clamp(beta*.75,-.35,.35);if(sl>0){const cs=clamp(this.beta*1.02+inp.steer*.26,-.92,.92);tgt=lerp(tgt,cs,sl*clamp(as,0,1))}tgt=clamp(tgt,-.92,.92);
    // power-over needs a held wheel, so a quick correction never throws the tail out; right after a slide it comes easily, for linking
    this.held=Math.abs(inp.steer)>.55?this.held+dt:0;this.flow=sl>.5?.55:Math.max(0,this.flow-dt);
    this.steer=damp(this.steer,tgt,inp.rate??13,dt);
    this.thr=damp(this.thr,inp.throttle,16,dt);this.brk=damp(this.brk,inp.brake,20,dt);
    // gearbox
    const ratio=this.gear<0?3.2*FINAL:GEARS[this.gear]*FINAL;let wr=v/WR*ratio*9.549;
    if(this.shift>0)this.shift-=dt;
    if(this.auto&&this.shift<=0&&this.gear>0){if(wr>REDLINE*.965&&this.gear<7)this.setGear(this.gear+1);else if(this.gear>1&&v/WR*GEARS[this.gear-1]*FINAL*9.549<REDLINE*(this.brk>.2?.86:.66))this.setGear(this.gear-1)}
    // reverse
    if(this.auto){if(this.gear>0&&inp.brake>.5&&this.vx<.6&&inp.canReverse){this.gear=-1}else if(this.gear<0&&inp.throttle>.3&&this.vx>-1.2){this.gear=1}}
    let thr=this.thr,brk=this.brk;if(this.gear<0&&this.auto){const t=thr;thr=brk;brk=t}
    // loads
    const m=sp.mass,Wt=m*(G+down),lt=m*this.ax*.42/(A+B);
    const Ff=Math.max(400,Wt*B/(A+B)-lt),Fr=Math.max(400,Wt*A/(A+B)+lt);
    // longitudinal
    const rn=clamp(wr/REDLINE,.12,1.05),tq=clamp(.72+1.1*rn-.85*rn*rn,.3,1.02);
    let drive=0;if(this.shift<=0&&wr<REDLINE*1.02){const P=sp.power*thr*Math.min(1,rn*1.35)*tq;drive=Math.min(P/Math.max(v,4),13500*GEARS[Math.max(1,Math.abs(this.gear))]/3.3*1.25*thr)}
    if(this.gear<0)drive=-Math.min(drive,5200)*(v<9?1:0);
    const Df=mu*Ff,kick=dm&&!sl&&this.thr>.8&&this.held>(this.flow>0?.04:.42)&&vt>9&&vt<46?.80-.08*sp.kick:1,Dr=mu*Fr*(inp.hand?(dm?.42:.62):lerp(kick,sp.rg,sl));
    // traction control: leave the rear tyres the grip they already spend on cornering
    const q=Math.sin(1.45*Math.atan(11.5*Math.abs(Math.atan2(this.vy-B*this.r,Math.max(v,3))))),tcap=Dr*.93*((inp.tc??1)>0&&!inp.hand&&v>8&&!sl&&kick===1?Math.sqrt(1-.85*q*q):1);
    const dem=Math.abs(drive);let spin=0;if(dem>tcap){spin=clamp(dem/Dr-.93,0,1.2);if((inp.tc??1)>0){drive=Math.sign(drive)*tcap;spin*=.25}else drive=Math.sign(drive)*Dr}
    this.spinup=damp(this.spinup,Math.max(v<18?spin:spin*.4,sl*thr*.9),10,dt);
    const Bt=brk*m*14.5*sp.brake;let bf=Math.min(Bt*.6,Df*(inp.abs===0?1:.96)),br=Math.min(Bt*.4,Dr*(inp.abs===0?1:.9));if(inp.hand)br=Dr*.8;
    const sgn=this.vx>.05?1:this.vx<-.05?-1:0;
    let Fxf=-bf*sgn,Fxr=drive-br*sgn;
    // lateral
    const vlo=Math.max(v,3);const af=Math.atan2(this.vy+A*this.r,vlo)-this.steer*(this.vx<-.5?-1:1),ar=Math.atan2(this.vy-B*this.r,vlo);
    const tyre=(a,D)=>-D*Math.sin(1.45*Math.atan(11.5*a));
    const cf=Math.sqrt(Math.max(.06,1-(Fxf/Df)**2)),cr=Math.sqrt(Math.max(.10,1-(Fxr/Dr)**2));
    let Fyf=tyre(af,Df)*cf,Fyr=tyre(ar,Dr*1.06)*cr;const low=clamp(v/3,0,1);
    this.slipF=Math.abs(af);this.slipR=Math.abs(ar);
    const roll=(off?[0,0,.055,.16][L.surf]:.013)*m*G*clamp(vt/2,0,1),drag=sp.drag*(1-this.draft*.32)*vt*vt+roll+(thr<.05&&this.gear>0?m*.55*clamp(v/10,0,1):0);
    const hdg=wrapPi(this.yaw-L.yaw),gx=-G*L.grade*Math.cos(hdg)*m;
    const Fx=Fxr+Fxf*Math.cos(this.steer)-Fyf*Math.sin(this.steer)-drag*(vt>.01?this.vx/vt:0)+gx*(vt>.5||thr>.1?1:0);
    const Fy=Fyr+Fyf*Math.cos(this.steer)-drag*(vt>.01?this.vy/vt:0)-m*G*L.slope*Math.cos(hdg)*-1*0;
    const ax=Fx/m,ay=Fy/m;
    this.vx+=(ax+this.vy*this.r)*dt;this.vy+=(ay-this.vx*this.r)*dt;
    this.r+=(A*Fyf*Math.cos(this.steer)-B*Fyr)/(m*1.75)*dt;this.r*=1-(.9+as*1.4)*(1-sl)*dt;
    if(dm){const w=vt>1?(ay*this.vx-ax*this.vy)/(vt*vt):0;// turn rate of the velocity vector
      if(sl>0){const T=this.track,ah=T.curv?T.curv[T.w(L.i+Math.round(vt*.30/T.ds))]:0,bend=clamp(ah*dir/.0085,0,1);
        // Angle: the wheel sets it. In a bend the throttle alone keeps a medium angle; on a straight a free wheel brings the car back in line.
        const keep=Math.max(into,0,bend*.62*this.thr),a=clamp(into<-.05?sp.ang*(.45*bend+.35+1.35*into):sp.ang*(keep<.02?-.12:.34+.80*keep)*(.80+.20*this.thr)+(inp.hand?.20:0),-.5,1.05);
        // Path: the wheel also sets how tight the arc is, and the driving aid leans it toward the line of the road and away from the wall.
        let ay2=(into>0?lerp(5.2,13.2,into):lerp(5.2,-5,-into))*Math.min(1,surfMu*1.05)*(sp.mu/1.42)*(keep<.02?.25:1),wd=dir*ay2/Math.max(vt,6);
        if(T.curv){const chi=wrapPi(this.yaw+this.beta-L.yaw),sh=clamp(as*.42*(1-.45*Math.abs(into)),0,.7);let wt=ah*vt-chi*1.5-clamp(L.d*.035,-.16,.16);wd=lerp(wd,wt,sh);
          const vl=vt*Math.sin(chi),gap=vl>0?L.wL-L.d:L.wR+L.d,soon=gap-1.9-Math.abs(vl)*.55;if(soon<0)wd-=Math.sign(vl)*Math.min(.55,-soon*.16)*clamp(as,0,1.2)}
        wd=clamp(wd,-15.5*surfMu/Math.max(vt,6),15.5*surfMu/Math.max(vt,6));
        const f=sl*.92,dth=(wd-w)*f*dt,c0=Math.cos(dth),s0=Math.sin(dth),x0=this.vx;this.vx=x0*c0-this.vy*s0;this.vy=x0*s0+this.vy*c0;
        const want=w+(wd-w)*f+(into<-.05?4.3:3.4)*(this.beta+dir*a);
        this.r=damp(this.r,clamp(want,-3.1,3.1),(3+6*as)*sl,dt)}
      if((inp.hand||kick<1)&&Math.abs(inp.steer)>.2&&sl<.9)this.r+=inp.steer*(inp.hand?8.5:3.2)*sp.kick*clamp(vt/14,0,1)*(1-sl*.8)*dt}
    if(low<1){const kr=this.vx*Math.tan(this.steer)/(A+B);this.r=lerp(kr,this.r,low);this.vy=lerp(kr*B,this.vy,Math.max(low,1-20*dt))}
    if(brk>.1&&Math.abs(this.vx)<.25&&Math.abs(drive)<500){this.vx=0;this.vy*=.9}
    this.ax=damp(this.ax,ax,14,dt);this.ay=damp(this.ay,ay+0,14,dt);
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    this.x+=(s*this.vx+c*this.vy)*dt;this.z+=(c*this.vx-s*this.vy)*dt;this.yaw=wrapPi(this.yaw+this.r*dt);
    this.track.locate(this.x,this.z,L.i,L);this.walls();
    // body springs (visual)
    const pt=clamp(-this.ax*.0034,-.045,.045),rt=clamp(this.ay*.0042,-.06,.06);
    this.pv+=((pt-this.pitch)*170-this.pv*15)*dt;this.pitch+=this.pv*dt;this.rv+=((rt-this.roll)*170-this.rv*15)*dt;this.roll+=this.rv*dt;
    this.rumble=damp(this.rumble,L.surf===1?1:off?.7:0,12,dt)*clamp(vt/8,0,1);
    if(sl>0)wr=Math.max(wr,REDLINE*(.55+.36*this.thr)*sl);const tr=IDLE+(this.spinup>.1&&v<14?2600*thr:0)+ (v<5?thr*3200:0);this.rpm=damp(this.rpm,clamp(Math.max(wr,tr),IDLE,REDLINE*1.01),this.shift>0?9:22,dt);
    this.wheelV=this.vx+(this.spinup*13)*(this.gear<0?-1:1);
    for(let i=0;i<4;i++)this.spin[i]+=((i<2?this.vx*(1):inp.hand?0:this.wheelV)/WR)*dt;
    if(this.hit>0)this.hit-=dt;
  }
  walls(){const L=this.loc,h=wrapPi(this.yaw-L.yaw),s=Math.sin(h),c=Math.cos(h);
    // corner extents in track lateral axis (left +)
    let mx=-1e9,mn=1e9,ax=0,an=0;for(const [f,l] of [[2.25,1.02],[2.25,-1.02],[-1.95,1.02],[-1.95,-1.02]]){const d=L.d+f*s+l*c;if(d>mx){mx=d;ax=f}if(d<mn){mn=d;an=f}}
    const over=mx>L.wL?mx-L.wL:mn<-L.wR?mn+L.wR:0;if(!over)return;
    const arm=over>0?ax:an;this.x-=L.nx*over;this.z-=L.nz*over;
    // lateral velocity in track frame
    let vl=this.vx*s+this.vy*c,vf=this.vx*c-this.vy*s;const into=over>0?vl:-vl;
    if(into>0){this.hitImp=into;if(into>.6)this.hit=.25;vl=-vl*.22;const fr=Math.min(.35,.02+into*.018);vf*=1-fr*(into>1?1:.06);
      this.vx=vf*c+vl*s;this.vy=vl*c-vf*s;this.r=this.r*.5-Math.sign(over)*Math.sign(arm)*Math.min(1.2,into*.16)*Math.abs(c)}
    this.track.locate(this.x,this.z,L.i,L)}
}
// pairwise car contact: two discs per car
export function collide(a,b,cb){const dx=b.x-a.x,dz=b.z-a.z;if(dx*dx+dz*dz>30)return;
  for(const oa of [1.35,0,-1.1])for(const ob of [1.35,0,-1.1]){
    const sa=Math.sin(a.yaw),ca=Math.cos(a.yaw),sb=Math.sin(b.yaw),cb2=Math.cos(b.yaw);
    const ax=a.x+sa*oa,az=a.z+ca*oa,bx=b.x+sb*ob,bz=b.z+cb2*ob;let nx=bx-ax,nz=bz-az;const d=Math.hypot(nx,nz)||.01,o=2.08-d;if(o<=0)continue;nx/=d;nz/=d;
    a.x-=nx*o*.5;a.z-=nz*o*.5;b.x+=nx*o*.5;b.z+=nz*o*.5;
    const va=[sa*a.vx+ca*a.vy,ca*a.vx-sa*a.vy],vb=[sb*b.vx+cb2*b.vy,cb2*b.vx-sb*b.vy];const rel=(vb[0]-va[0])*nx+(vb[1]-va[1])*nz;
    if(rel<0){const j=-rel*.62;va[0]-=nx*j;va[1]-=nz*j;vb[0]+=nx*j;vb[1]+=nz*j;
      a.vx=sa*va[0]+ca*va[1];a.vy=ca*va[0]-sa*va[1];b.vx=sb*vb[0]+cb2*vb[1];b.vy=cb2*vb[0]-sb*vb[1];
      a.r+=clamp((nx*ca-nz*sa)*-oa*j*.10,-.6,.6);b.r+=clamp((nx*cb2-nz*sb)*ob*j*.10,-.6,.6);if(cb)cb(-rel,(ax+bx)/2,(az+bz)/2)}}
}
