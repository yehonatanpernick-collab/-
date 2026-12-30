// Circuit geometry and terrain height. Pure maths, no rendering (also runs in Node for tests).
// Frame: +x east, +z south (sea), y up. "left" normal n=(tz,-tx); lateral d>0 is left of travel; curvature>0 turns left.
import {clamp,lerp,sstep,vnoise,fbm,wrapPi} from './util.js';
export const HALF=6.5, FLAT=22;
const CP=[[-300,212,7],[-100,216,7],[110,212,8],[290,192,11],[402,122,16],[415,15,22],[345,-65,28],[240,-85,33],[165,-140,38],[172,-235,45],[262,-300,51],[292,-395,55],[210,-468,56],[70,-450,53],[-30,-372,47],[-62,-262,40],[-140,-185,34],[-250,-190,31],[-330,-262,32],[-430,-315,32],[-535,-268,28],[-572,-155,21],[-510,-50,16],[-520,62,11],[-545,150,8],[-480,206,7]];
const cr=(a,b,c,d,t)=>{const t2=t*t,t3=t2*t;return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3)};

// street lamps: [sample, lateral offset, has a post]
export function lampSpots(t){const o=[];for(let i=0;i<t.n-7;i+=14){const s=(i/14)%2?1:-1,st=t.w(i)>t.start-70&&t.w(i)<t.start+60;o.push([i,((s>0?t.wL:t.wR)[i]+1.6)*s,!st,s])}return o}
// floodlight towers on the outside of the big corners: [sample, lateral offset, side]
export function towerSpots(t){const o=[];let last=-99;for(let i=0;i<t.n;i++){const l=t.runL[i]>.95,r=t.runR[i]>.95;if((!l&&!r)||i-last<55||t.straight[i]>.1)continue;last=i;const s=l?1:-1;o.push([i,((l?t.wL:t.wR)[i]+6)*s,s])}return o}
// gates over the circuit
export function gateSpots(t){const o=[];let last=-999;for(let i=0;i<t.n;i++){if(t.straight[i]>.05||i-last<170)continue;let c=0;for(let j=-12;j<=12;j++)c=Math.max(c,Math.abs(t.curv[t.w(i+j)]));if(c<.0045){last=i;o.push(i)}}return o}
// grandstands on the outside of the corners: [first sample, last sample, side, rows]
const STANDS=[[298,352,-1,9],[398,446,-1,8],[584,624,1,8],[684,722,-1,9],[748,802,-1,8],[914,952,-1,9],[1036,1088,1,9],[1194,1246,-1,9],[1376,1414,1,8],[1492,1534,-1,8]];
export function standSpots(t){return STANDS.map(([a,b,s,rows])=>{let D=0;for(let i=a;i<=b;i++)D=Math.max(D,(s>0?t.wL:t.wR)[i]);return{a,b,s,rows,D:D+7.5}})}
export function inStand(t,i,d){for(const q of t.stands??=standSpots(t))if(i>=q.a-5&&i<=q.b+5&&d*q.s>q.D-5&&d*q.s<q.D+q.rows*.86+7)return true;for(const [a,b,s] of t.screens??=screenSpots(t))if(i>a-42&&i<a+6&&d*s>5&&d*s<b*s+10)return true;return false}

// big screens that show the race, turned towards the oncoming cars
export function screenSpots(t){return[0,1,4,7,9].map(k=>standSpots(t)[k]).map(q=>[t.w(q.b+11),(q.D+1.5)*q.s,q.s])}

export class Track{
  constructor(){
    const pts=[],m=CP.length,g=k=>CP[((k%m)+m)%m];
    for(let i=0;i<m;i++)for(let k=0;k<60;k++){const t=k/60;pts.push([0,1,2].map(j=>cr(g(i-1)[j],g(i)[j],g(i+1)[j],g(i+2)[j],t)))}
    const cum=[0];for(let i=1;i<=pts.length;i++){const a=pts[i-1],b=pts[i%pts.length];cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]))}
    const L=this.length=cum[pts.length],n=this.n=Math.round(L/2),ds=this.ds=L/n;
    const F=()=>new Float32Array(n);
    Object.assign(this,{px:F(),py:F(),pz:F(),tx:F(),tz:F(),nx:F(),nz:F(),yaw:F(),curv:F(),slope:F(),grade:F(),wL:F(),wR:F(),runL:F(),runR:F(),line:F(),lineCurv:F(),vopt:F(),kerbL:F(),kerbR:F(),straight:F(),brake:F()});
    let k=0;
    for(let i=0;i<n;i++){const s=i*ds;while(cum[k+1]<s)k++;const t=(s-cum[k])/(cum[k+1]-cum[k]),a=pts[k],b=pts[(k+1)%pts.length];
      this.px[i]=lerp(a[0],b[0],t);this.pz[i]=lerp(a[1],b[1],t);this.py[i]=lerp(a[2],b[2],t)}
    this.smooth(this.px,3,6);this.smooth(this.pz,3,6);this.smooth(this.py,12,6);
    for(let i=0;i<n;i++){const a=this.w(i-1),b=this.w(i+1);let x=this.px[b]-this.px[a],z=this.pz[b]-this.pz[a];const l=Math.hypot(x,z);x/=l;z/=l;
      this.tx[i]=x;this.tz[i]=z;this.nx[i]=z;this.nz[i]=-x;this.yaw[i]=Math.atan2(x,z);this.grade[i]=(this.py[b]-this.py[a])/l}
    for(let i=0;i<n;i++)this.curv[i]=wrapPi(this.yaw[this.w(i+2)]-this.yaw[this.w(i-2)])/(4*ds);
    this.smooth(this.curv,4,3);
    for(let i=0;i<n;i++)this.slope[i]=-clamp(this.curv[i]*3.2,-.065,.065);
    this.smooth(this.slope,8,3);
    // barriers, run-off, kerbs
    for(let i=0;i<n;i++){let cl=0,cr2=0;for(let j=-14;j<=34;j++){const c=this.curv[this.w(i-j)],q=1-Math.abs(j-10)/30;if(c>0)cr2=Math.max(cr2,c*q);else cl=Math.max(cl,-c*q)}
      this.runR[i]=sstep(.006,.014,cr2);this.runL[i]=sstep(.006,.014,cl);
      this.wR[i]=10.5+7*this.runR[i];this.wL[i]=10.5+7*this.runL[i];
      const s=i*ds;const st=1-sstep(500,560,Math.min(Math.abs(s-190),L-Math.abs(s-190))*1.8);this.straight[i]=st;
      this.wL[i]=lerp(this.wL[i],9.2,st);this.wR[i]=lerp(this.wR[i],9.2,st);
      let e=0;for(let j=-10;j<=10;j++)e=Math.max(e,Math.abs(this.curv[this.w(i+j)])*(1-Math.abs(j)/14));
      const c=this.curv[i];this.kerbL[i]=sstep(.005,.010,c>0?e:0);this.kerbR[i]=sstep(.005,.010,c<0?e:0);
      // exit kerb on the outside
      const c2=this.curv[this.w(i-14)];if(Math.abs(c2)>.010&&Math.abs(c)<Math.abs(c2)*.95){c2>0?this.kerbR[i]=1:this.kerbL[i]=1}}
    for(const a of [this.wL,this.wR])this.smooth(a,8,3);for(const a of [this.kerbL,this.kerbR])this.smooth(a,3,2);
    this.raceLine();
    // coarse arrays for nearest-point queries
    this.start=this.w(Math.round(300/ds)); // start/finish line
  }
  w(i){const n=this.n;return i<0?i+n:i>=n?i-n:i}
  smooth(a,r,it){const n=a.length,b=new Float32Array(n);while(it--){let s=0;for(let j=-r;j<=r;j++)s+=a[(j+n)%n];for(let i=0;i<n;i++){b[i]=s/(2*r+1);s+=a[(i+r+1)%n]-a[(i-r+n)%n]}a.set(b)}}
  raceLine(){const{n,ds,px,pz,nx,nz,line}=this,lim=4.9,o=new Float64Array(n);
    for(const [st,it] of [[24,260],[12,400],[6,500],[3,400],[1,60]])for(let q=0;q<it;q++)for(let i=0;i<n;i++){
      const P=(k)=>{const j=((i+k)%n+n)%n;return[px[j]+nx[j]*o[j],pz[j]+nz[j]*o[j]]};
      const a=P(-st),b=P(st),c=P(-2*st),d=P(2*st);
      const X=(4*(a[0]+b[0])-c[0]-d[0])/6,Z=(4*(a[1]+b[1])-c[1]-d[1])/6;
      const t=(X-px[i])*nx[i]+(Z-pz[i])*nz[i];o[i]=clamp(o[i]+(t-o[i])*.6,-lim,lim)}
    line.set(o);this.smooth(line,4,2);
    const k=this.lineCurv,yaw=i=>{const a=this.w(i-1),b=this.w(i+1);return Math.atan2(px[b]+nx[b]*line[b]-px[a]-nx[a]*line[a],pz[b]+nz[b]*line[b]-pz[a]-nz[a]*line[a])};
    for(let i=0;i<n;i++)k[i]=wrapPi(yaw(this.w(i+2))-yaw(this.w(i-2)))/(4*ds);this.smooth(k,3,2);
    const v=this.vopt;for(let i=0;i<n;i++){const c=Math.abs(k[i])+1e-5;const mu=1.40*9.81,df=.0034;v[i]=Math.min(92,Math.sqrt(mu/Math.max(c-df,1e-4)))}
    for(let q=0;q<2;q++)for(let i=n-1;i>=0;i--){const j=this.w(i+1);v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*ds*(10.5+.0012*v[j]*v[j]+this.grade[i]*9.8)))}
    const raw=Float32Array.from(v);
    for(let q=0;q<2;q++)for(let i=0;i<n;i++){const j=this.w(i-1);v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*ds*Math.min(9,460/Math.max(v[j],8)-.0011*v[j]*v[j]/2)))}
    for(let i=0;i<n;i++){const a=(v[this.w(i+3)]-v[i]);this.brake[i]=clamp(-a/1.2,0,1)}this.smooth(this.brake,5,2)}
  surfY(i,d){return this.py[i]+clamp(d,-8,8)*this.slope[i]-Math.max(0,Math.abs(d)-8)*.03}
  // nearest sample by local walk from hint (car queries); returns fractional position
  locate(x,z,hint,out){const{n,px,pz,tx,tz,nx,nz,ds}=this;let i=hint|0;
    const D=j=>(x-px[j])**2+(z-pz[j])**2;let b=D(i);
    for(let k=0;k<n;k++){const a=this.w(i+1),c=this.w(i-1),da=D(a),dc=D(c);if(da<b&&da<=dc){i=a;b=da}else if(dc<b){i=c;b=dc}else break}
    let al=(x-px[i])*tx[i]+(z-pz[i])*tz[i];let j=i,f=al/ds;if(f<0){j=this.w(i-1);f+=1}f=clamp(f,0,.9999);const e=this.w(j+1);
    const L=a=>a[j]+(a[e]-a[j])*f;out.i=i;out.j=j;out.f=f;out.s=(j+f)*ds;
    const X=L(px),Z=L(pz),NX=L(nx),NZ=L(nz);out.d=(x-X)*NX+(z-Z)*NZ;out.nx=NX;out.nz=NZ;out.yaw=this.yaw[j]+wrapPi(this.yaw[e]-this.yaw[j])*f;
    out.wL=L(this.wL);out.wR=L(this.wR);out.y=this.surfY(j,out.d)*(1-f)+this.surfY(e,out.d)*f;out.grade=L(this.grade);out.slope=Math.abs(out.d)<8?L(this.slope):-Math.sign(out.d)*.03;
    const ad=Math.abs(out.d),kb=out.d>0?L(this.kerbL):L(this.kerbR);
    out.surf=ad<HALF?0:(ad<HALF+1.15&&kb>.3)?1:((out.d>0?L(this.runL):L(this.runR))>.5&&ad>8.6?3:2);return out}
  nearest(x,z){const{n,px,pz}=this;let b=1e18,bi=0;for(let i=0;i<n;i+=6){const d=(x-px[i])**2+(z-pz[i])**2;if(d<b){b=d;bi=i}}
    let i0=bi;for(let k=-6;k<=6;k++){const i=this.w(i0+k),d=(x-px[i])**2+(z-pz[i])**2;if(d<b){b=d;bi=i}}
    return{i:bi,dist:Math.sqrt(b),d:(x-px[bi])*this.nx[bi]+(z-pz[bi])*this.nz[bi]}}
  coastZ(x){return 268+16*Math.sin(x*.0071)+26*(vnoise(x*.012,3.3)-.5)+sstep(480,1100,Math.abs(x))*110*Math.sin(x*.0023+.6)}
  height(x,z,q){q=q||this.nearest(x,z);const{n,px,py,pz}=this,nd=q.dist;
    let sw=0,sy=0;for(let i=0;i<n;i+=24){const d=(x-px[i])**2+(z-pz[i])**2+900;const w=1/(d*d);sw+=w;sy+=w*py[i]}
    let h=sy/sw;const st=this.straight[q.i];
    h+=sstep(26,170,nd)*(fbm(x*.011+7,z*.011,5)-.42)*34;
    const north=sstep(-120,-1300,z),far=sstep(620,1900,Math.hypot(x+60,(z+100)*1.05))*sstep(500,-300,z);
    const m=Math.max(north,far);h+=m*(fbm(x*.0021+3.1,z*.0021+1.7,4)-.40)*44*sstep(60,420,nd);// low rolling land: the horizon belongs to the sky
    h+=sstep(60,300,nd)*sstep(150,-150,z)*fbm(x*.0042,z*.0042+9,4)*15;
    const t=z-this.coastZ(x);const cl=sstep(-26,34,t);
    h=lerp(h,-3-Math.max(0,t)*.16-6*fbm(x*.03,z*.03,3),cl);if(t>-60&&t<40)h+=(vnoise(x*.09,z*.09)-.5)*5*sstep(-60,-20,t)*(1-sstep(5,40,t));
    const w1=FLAT+st*26,w2=w1+44;const k=sstep(w1,w2,nd);
    if(k<1)h=lerp(this.surfY(q.i,q.d)-(st*Math.max(0,Math.min(nd,50)-22)*-.02),h,k);return h}
}
