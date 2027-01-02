// Airfield layouts in runway coordinates: s along the runway heading, t to the right of it (metres).
// The pavement is painted by the terrain shader, so it never flickers against the ground; buildings come from structures.js.
import * as THREE from 'three';
import { u } from '../core.js';
import { PAINT } from './deck.js';
// rw: [s, t, half length, half width]; pav: [s, t, half s, half t, kind] kind 0 taxiway, 1 concrete apron, 2 dark asphalt, 3 gravel
export const LAYOUT = {
  nova: { name: 'נובה בינלאומי', code: 'NVA', rw: [0, -420, 1750, 24], ils: 1, big: 1, pav: [[0, -190, 1762, 11.5, 0], [1745, -305, 14, 126, 0], [-1745, -305, 14, 126, 0], [820, -305, 13, 126, 0], [-820, -305, 13, 126, 0], [0, -305, 13, 126, 0], [-600, -130, 12, 72, 0], [120, -130, 12, 72, 0], [800, -130, 12, 72, 0], [60, 140, 1010, 205, 1], [1330, 130, 270, 190, 1], [-1290, 120, 260, 170, 1], [60, 620, 420, 110, 2], [60, 492, 700, 12, 2]] },
  desert: { name: 'מצפה אודם', code: 'ODM', rw: [0, -150, 1420, 23], ils: 1, big: 1, pav: [[0, 0, 1430, 10, 0], [1412, -75, 12, 84, 0], [-1412, -75, 12, 84, 0], [0, -75, 12, 84, 0], [0, 40, 12, 40, 0], [60, 170, 620, 105, 1]] },
  alpine: { name: 'שן לבנה', code: 'ALP', rw: [0, -28, 560, 13], pav: [[-380, 12, 10, 42, 0], [-430, 52, 110, 28, 1]] },
  coral: { name: 'אי האלמוג', code: 'CRL', rw: [0, -10, 680, 14], pav: [[520, 24, 9, 22, 0], [520, 42, 90, 18, 1]] },
  valley: { name: 'עמק השמש', code: 'SHM', rw: [0, -60, 610, 14], pav: [[0, 18, 560, 6, 0], [590, -18, 8, 42, 0], [-590, -18, 8, 42, 0], [40, 60, 8, 44, 0], [40, 102, 300, 34, 1]] },
  fjord: { name: 'מדף הנשר', code: 'NSH', rw: [0, -10, 335, 11], pav: [[285, 14, 46, 26, 1]] },
};
export const MAXP = 40;
export const AIRF = PAINT + `
uniform vec4 uAp[6]; uniform vec4 uAr[6]; uniform vec4 uPv[${MAXP}]; uniform vec4 uPk[${MAXP}]; uniform sampler2D tDig; uniform vec4 uRwN[6];
const vec3 YEL=vec3(.66,.36,.015),PWHT=vec3(.62,.62,.59);
float abox(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float smn(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float near0(float x,float P){ return abs(fract(x/P+.5)-.5)*P; } // distance to the nearest multiple of P
float digit(vec2 p,float n,float H,float w){ vec2 q=p/(H*1.185); if(abs(q.x)>.25||abs(q.y)>.5)return 0.; return sat(.5+(textureLod(tDig,vec2((n+.5+q.x*2.)/10.,.5-q.y),0.).r-.5)*H*.111/min(w,H*.07)); }
// paints runways, taxiways and aprons; returns pavement coverage. rp: position from the camera, gx gy: its change from pixel to pixel
float airfield(vec2 rp,vec2 gx,vec2 gy,vec4 nf,vec4 nz,inout vec3 alb,inout float rough){
  int id=-1; float s=0.,t=0.; vec2 A=vec2(1.,0.); for(int i=0;i<6;i++){ vec2 d=rp+(uCam.xz-uAp[i].xy); float a=d.x*uAp[i].z-d.y*uAp[i].w,b=d.x*uAp[i].w+d.y*uAp[i].z; if(abs(a)<uAr[i].x+1500.&&abs(b)<1200.&&dot(d,d)<9e6){ id=i; s=a; t=b; A=uAp[i].zw; } } if(id<0) return 0.;
  vec4 R=uAr[id]; float ws=max(length(vec2(gx.x*A.x-gx.y*A.y,gy.x*A.x-gy.y*A.y)),1e-4),wt=max(length(vec2(gx.x*A.y+gx.y*A.x,gy.x*A.y+gy.y*A.x)),1e-4),fw=max(ws,wt); float big=R.w,L=R.x,W=R.y,tq=t-R.z,al=abs(tq),us=L-abs(s),sg=sign(R.z+1.)*-1.; vec2 st=vec2(s,t);
  float dr=abox(vec2(s,tq),vec2(L,W)),dt=1e5,dc=1e5,ck=-1.,tp=0.,yl=0.,bk=0.,hold=0.; vec2 cp=vec2(0.),ch=vec2(0.); bool has=false;
  for(int i=0;i<${MAXP};i++){ vec4 P=uPv[i],K=uPk[i]; if(K.x<-.5)break; if(int(K.y+.5)!=id)continue; vec2 p=st-P.xy; float d=abox(p,P.zw);
    if(K.x<.5){ dt=smn(dt,d,34.); bool lg=P.z>P.w; float e=lg?p.y:p.x,we=lg?wt:ws,en=lg?P.z+8.-abs(p.x):1.; if(lg){ tp=P.y; has=true; } else { float o=P.y>R.z?1.:-1.,u=(t-R.z)*o,v=has?(tp-t)*o:1e5,r=big>.5?26.:13.; en=min(u,v)+.0; en=en<0.||abs(p.y)>P.w+1.?-1.:1.; if(u<r&&u>0.&&abs(p.x)<r){ float q=length(vec2(abs(p.x),u)-r)-r; yl=max(yl,bx(q,.15,fw)); bk=max(bk,bx(q,.34,fw)); } if(v<r&&v>0.&&abs(p.x)<r){ float q=length(vec2(abs(p.x),v)-r)-r; yl=max(yl,bx(q,.15,fw)); bk=max(bk,bx(q,.34,fw)); }
        u-=W+(big>.5?46.:22.); if(abs(u)<3.&&abs(p.x)<P.z+14.){ hold=max(hold,bx(u,.15,wt)+bx(u-.6,.15,wt)+(bx(u-1.2,.15,wt)+bx(u-1.8,.15,wt))*dsh(p.x,1.8,.9,ws)); bk=max(bk,bx(u-.9,1.35,wt)); } }
      if(en>0.){ yl=max(yl,bx(e,.15,we)); bk=max(bk,bx(e,.34,we)); } }
    else if(d<dc){ dc=d; ck=K.x; cp=p; ch=P.zw; } }
  dt=smn(dt,dr+1.,30.); float cov=0.; vec3 c; vec4 a1=texture(tNoise,st*.031),a2=texture(tNoise,st*.23+.37),a3=texture(tNoise,st*1.1+.71); float n1=nf.g*.5+a1.r*.5,tear=(a2.g-.5)*.9+(nf.r-.5)*1.4;
  // worn earth and gravel beside the pavement, then the paved shoulder
  float sd=min(dr-9.*big,min(dt-4.,dc-1.5)); float shd=smoothstep(1.3+fw,-1.3-fw,sd+tear*1.6); alb=mix(alb,mix(vec3(.20,.175,.13),vec3(.13,.118,.09),n1)*(.65+.7*a2.r),shd*.82);
  if(big>.5){ float k=ins(min(dr-7.5,dt-3.2)+tear*.25,fw); c=vec3(.072,.069,.064)*(.72+.5*n1)*(.8+.4*a2.r); alb=mix(alb,c,k); rough=mix(rough,.85,k); cov=max(cov,k);
    float b=abs(s)-L; if(b>0.&&b<64.&&al<W){ float k2=ins(max(b-62.,al-W),fw); c=vec3(.058,.057,.056)*(.72+.5*n1); float u=b-al; c=mix(c,YEL,bx(near0(u-7.,15.),.64,length(vec2(ws,wt)))*.85*(1.-.5*smoothstep(.5,.7,a2.b))); alb=mix(alb,c,k2); cov=max(cov,k2); } }
  // aprons: concrete slabs, oil, tyre marks, stand lines
  if(dc<1.){ float k=ins(dc,fw);
    if(ck<1.5){ vec2 g=cp/7.5,ce=floor(g); float h=hash12(ce+float(id)*17.),j=max(bx(near0(cp.x,7.5),.035,ws),bx(near0(cp.y,7.5),.035,wt)); c=vec3(.300,.294,.279)*(.94+.12*h)*(.86+.28*hash12(floor(cp/vec2(37.5,30.))+float(id)*5.))*(.80+.26*n1)*(.90+.20*a3.r); c*=h>.965?1.14:1.; c*=1.-.60*j; c*=1.-.30*smoothstep(.60,.80,a1.b*.62+a2.g*.38); float tr=texture(tNoise,vec2(cp.x*.19,cp.y*.006)).g; c*=1.-.34*smoothstep(.56,.72,tr)*smoothstep(.35,.6,nf.b); rough=mix(rough,.82,k);
      if(dc<-4.){ float pit=big>.5?62.:22.,x=near0(cp.x,pit),y=abs(fract(cp.y/104.)-.5)*104.; if(big<.5){ float l=bx(x,.10,ws)*step(abs(cp.y),ch.y-8.); c=mix(c,c*.5,bx(x,.22,ws)*step(abs(cp.y),ch.y-8.)*.6); c=mix(c,YEL,l*.9); } float e2=-dc-7.; c=mix(c,PWHT,bx(e2,.10,fw)*.8); c=mix(c,PWHT,bx(e2-7.,.10,fw)*dsh(abs(cp.x)>abs(cp.y)*ch.x/ch.y?cp.y:cp.x,6.,3.,min(ws,wt))*.8); c=mix(c,vec3(.55,.03,.02),bx(e2-8.2,.12,fw)*.85);
        if(id==0&&ch.x>600.){ float pd=near0(s-60.,340.),al2=170.-pd,ts=min(abs(t-215.),abs(t-285.)),in1=step(-455.,s)*step(s,575.)*ins(t-300.,fw); // the three piers: lead-in lines from the alleys between them to every stand, stop bars, safety boxes
          float ln=bx(al2,.15,ws)*step(-10.,t)*in1+bx(t+10.,.15,wt)*step(-880.,s)*step(s,1000.)+bx(ts,.15,wt)*ins(31.-pd,ws)*in1*step(al2,140.)*step(30.,al2); { float u=al2,v=ts; if(u<30.&&v<30.&&u>0.&&pd>90.){ float q=length(vec2(u,v)-30.)-30.; ln=max(ln,bx(q,.15,fw)*in1*step(abs(t-250.),65.)); } } ln+=bx(pd-33.5,.25,ws)*bx(ts,2.4,wt)*in1;
          c=mix(c,vec3(.03),sat(bx(al2,.4,ws)*step(-10.,t)*in1+bx(t+10.,.4,wt)*step(-880.,s)*step(s,1000.)+bx(ts,.4,wt)*ins(31.-pd,ws)*in1*step(30.,al2))*.5); c=mix(c,YEL,sat(ln)*.95);
          float bd=abox(vec2(pd-60.,ts),vec2(33.5,32.5)); c=mix(c,PWHT,bx(bd,.10,fw)*step(.2,fract((s+t)/3.))*in1*step(190.-9.,t)*.85); c=mix(c,vec3(.016),.5*ins(length(vec2(pd-62.,ts-9.5)*vec2(.7,1.))-2.2-2.*a2.r,fw)*in1*step(150.,t)); } } }
    else if(ck<2.5){ c=vec3(.060,.060,.063)*(.70+.5*n1)*(.85+.3*a2.r); vec2 g=vec2(cp.x,mod(cp.y+110.,17.)); if(ch.y>40.){ float ln=bx(near0(g.x,2.6),.055,ws)*step(g.y,10.5)+bx(g.y-5.2,.055,wt); c=mix(c,PWHT,ln*.8);
        if(g.y<10.4){ float rw=step(5.2,g.y); vec2 ix=vec2(floor(g.x/2.6),floor((cp.y+110.)/17.)*2.+rw); float h=hash12(ix+3.),h2=hash12(ix.yx*1.7+11.); if(h<.80-.45*smoothstep(.45,.6,a1.g)){ vec2 p=vec2((fract(g.x/2.6)-.5)*2.6+(h2-.5)*.22,(g.y-2.6-5.2*rw)*(h2>.3?1.:-1.)); float d=abox(p,vec2(.68,2.0))-.24; // parked cars
          vec3 pc=h2<.28?vec3(.72,.72,.70):h2<.46?vec3(.36,.37,.38):h2<.64?vec3(.025,.026,.03):h2<.74?vec3(.05,.10,.22):h2<.84?vec3(.34,.025,.02):h2<.92?vec3(.12,.125,.13):vec3(.30,.26,.19); c*=1.-.72*ins(d-.22,fw+.12); float gl=max(ins(abs(p.y-.85)-.34,fw)*ins(abs(p.x)-.70,fw),ins(abs(p.y+1.45)-.22,fw)*ins(abs(p.x)-.66,fw)); gl=max(gl,ins(abs(abs(p.x)-.80)-.07,fw)*ins(abs(p.y+.3)-1.1,fw)); pc=mix(pc*(1.-.22*ins(.03-abs(p.y-1.25),fw)),vec3(.02,.025,.03),gl*.92); c=mix(c,pc,ins(d,fw)); } } } else { c=mix(c,YEL,bx(cp.y,.09,wt)*dsh(cp.x,9.,5.,ws)); c=mix(c,PWHT,bx(abs(cp.y)-ch.y+.5,.08,wt)*.8); } rough=mix(rough,.84,k); }
    else c=mix(vec3(.30,.27,.22),vec3(.22,.19,.15),n1)*(.65+.7*a2.r);
    alb=mix(alb,c,k); cov=max(cov,k); }
  // taxiways
  if(dt<1.){ float k=ins(dt+tear*(1.-big)*.25,fw); c=vec3(.086,.085,.084)*(.72+.46*n1)*(.86+.28*a2.r); c*=1.-.30*bx(near0(t+s,46.),.04,fw); c=mix(c,vec3(.03),.38*smoothstep(.45,.7,a1.a)*smoothstep(.35,.6,nf.b)); bk*=step(3.,dr+3.); c=mix(c,vec3(.018),bk*.75); float ed=bx(dt+1.1,.075,fw)+bx(dt+1.45,.075,fw); ed*=step(5.,dr); float wr=1.-.40*smoothstep(.52,.74,a3.g*.6+a2.g*.4); c=mix(c,YEL,max(max(yl,ed*.9),hold)*wr*.95); alb=mix(alb,c,k); rough=mix(rough,.8,k); cov=max(cov,k); }
  // lines from the runway onto the taxiway run on over its edge, so they are kept for below
  if(dr<1.){ float k=ins(dr+tear*(1.-big)*.25,fw); float ln=3.9,tn=hash12(vec2(floor(tq/ln+.5),floor(s/210.))+float(id)*7.);
    c=vec3(.083,.081,.080)*(.84+.30*tn)*(.74+.34*n1)*(.86+.28*a2.r); c*=1.-.42*bx(near0(tq+ln*.5,ln),.03,wt); c*=1.-.34*bx(near0(s,60.),.05,ws);
    { vec2 g=vec2(s/27.,(tq+W)/(ln*2.)),ce=floor(g); float h=hash12(ce+float(id)*31.); if(h>.84){ vec2 p=(fract(g)-.5)*vec2(27.,ln*2.),b=vec2(5.+40.*(h-.84),ln*.92); float d=abox(p,b); c=mix(c,c*(h>.93?.62:1.28),ins(d,fw)); c*=1.-.5*bx(d,.05,fw); } }
    float lg=L>1000.?1.:0.,rz=mix(120.,390.,lg),rw=mix(70.,230.,lg),gt=mix(1.5,4.4,lg); float z=exp(-pow((us-rz)/rw,2.)),sk=texture(tNoise,vec2(s*.0027,tq*.29)).g*.6+texture(tNoise,vec2(s*.0083+.4,tq*.83)).r*.4; float rub=z*min(1.,exp(-pow((al-gt)/(gt*.55),2.))+.45*exp(-pow(tq/(gt*.7),2.)))*smoothstep(.30,.62,sk); c=mix(c,vec3(.015,.015,.016),rub*.90);
    c*=1.-.25*smoothstep(W-3.,W,al)*a1.g;
    float wl=bx(al-(W-1.2),.45,wt); if(us>L*.055+44.) wl=max(wl,bx(tq,.23*max(1.,W/20.),wt)*dsh(us-60.,50.,30.,ws));
    wl=max(wl,bx(us-21.,15.,ws)*bx(al-W*.48,W*.42,wt)*dsh(al-W*.06,W/6.5,W/6.5*.56,wt));
    float ap=L>1000.?400.:L>500.?230.:110.; if(L>300.) wl=max(wl,bx(us-ap,L>1000.?24.:13.,ws)*bx(al-W*.36,W*.105,wt)); if(L>1000.) for(int i=0;i<3;i++){ float pz=i==1?620.:150.+float(i)*150.,n=i==0?3.:i==1?2.:1.; wl=max(wl,bx(us-pz,11.,ws)*bx(al-W*.30-n*1.55,n*1.55,wt)*dsh(al-W*.30,3.1,1.9,wt)); }
    { float H=L>1000.?15.:L>500.?10.:8.; vec2 p=vec2(s<0.?tq:-tq,us-46.-H*.5); if(abs(p.y)<H*.6&&abs(p.x)<H*.7){ float sx=p.x<0.?-1.:1.; wl=max(wl,digit(p-vec2(sx*H*.31,0.),p.x<0.?(s<0.?uRwN[id].x:uRwN[id].z):(s<0.?uRwN[id].y:uRwN[id].w),H,fw)); } }
    float wr=1.-.42*smoothstep(.50,.72,a3.g*.62+a2.g*.38)-.10*a1.b; c=mix(c,PWHT*(.84+.26*a2.b),wl*wr*(1.-rub*.62)); float y2=yl*step(.5,ins(-(al-.6),.01)); c=mix(c,YEL,yl*.85*step(.3,al)*(1.-wl)*wr);
    alb=mix(alb,c,k); rough=mix(rough,.72-.16*rub,k); cov=max(cov,k); }
  return cov; }
`;
export function setupAirfields(world, eng) {
  const ap = [], ar = [], pv = [], pk = [], rn = []; world.fields = {};
  world.airports.forEach((a, i) => {
    const L = LAYOUT[a.id], R = L.rw; Object.assign(a, L, { index: i }); world.fields[a.id] = a; ap.push(new THREE.Vector4(a.x, a.z, a.ax, -a.az)); ar.push(new THREE.Vector4(R[2], R[3], R[1], L.big ? 1 : 0.4)); const h = Math.round(a.hdg / 10) || 36, o = ((h + 17) % 36) + 1; rn.push(new THREE.Vector4(Math.floor(h / 10), h % 10, Math.floor(o / 10), o % 10)); a.num = [h, o];
    for (const p of L.pav) { pv.push(new THREE.Vector4(p[0], p[1], p[2], p[3])); pk.push(new THREE.Vector4(p[4], i, 0, 0)); }
    // helpers: runway coordinates <-> world
    a.at = (s, t, h = 0) => ({ x: a.x + a.ax * s + a.px * t, y: a.y + a.slope * s + h, z: a.z + a.az * s + a.pz * t }); a.local = (x, z) => { const dx = x - a.x, dz = z - a.z; return [dx * a.ax + dz * a.az, dx * a.px + dz * a.pz]; };
    a.end = k => { const s = k ? R[2] : -R[2]; return { ...a.at(s, R[1]), hdg: (a.hdg + (k ? 180 : 0)) % 360, up: a.slope * (k ? -1 : 1) }; };
  });
  while (pv.length < MAXP) { pv.push(new THREE.Vector4()); pk.push(new THREE.Vector4(-1, 0, 0, 0)); }
  u('uAp', ap); u('uAr', ar); u('uPv', pv); u('uPk', pk); u('uRwN', rn);
  u('tDig', digits());
  return world.fields;
}
// The painted numerals as distances from their outline, so they stay sharp under the wheels: ten cells of 128 x 256, outline at one half, 12 texels to either side.
function digits() {
  const w = 1280, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = '900 290px Arial, "Liberation Sans", sans-serif';
  for (let i = 0; i < 10; i++) { const m = x.measureText(String(i)), a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent, l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, W = i === 1 ? 62 : 104; x.save(); x.translate(i * 128 + 64, 128); x.scale(W / (l + r), 216 / (a + d)); x.fillText(String(i), (l - r) / 2, (a - d) / 2); x.restore(); }
  const px = x.getImageData(0, 0, w, h).data, INF = 1e9, edt = f => { // squared distance to the nearest set pixel, rows then columns
    const N = Math.max(w, h), v = new Int32Array(N), z = new Float64Array(N + 1), g = new Float64Array(N), line = (o, n, st) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < n; q++) g[q] = f[o + q * st]; for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; f[o + q * st] = (q - p) * (q - p) + g[p]; } };
    for (let i = 0; i < w; i++) line(i, h, w); for (let j = 0; j < h; j++) line(j * w, w, 1); return f; };
  const A = new Float64Array(w * h), B = new Float64Array(w * h), o = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { const a = px[i * 4] / 255; A[i] = a >= 1 ? 0 : a <= 0 ? INF : Math.max(0, 0.5 - a) ** 2; B[i] = a <= 0 ? 0 : a >= 1 ? INF : Math.max(0, a - 0.5) ** 2; } edt(A); edt(B);
  for (let i = 0; i < w * h; i++) o[i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (Math.sqrt(B[i]) - Math.sqrt(A[i])) / 24))); const t = new THREE.DataTexture(o, w, h, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// pavement test used by the physics: true on runway, taxiway or apron
export function onPavement(world, x, z) {
  for (const a of world.airports) { const dx = x - a.x, dz = z - a.z; if (dx * dx + dz * dz > 9e6) continue; const s = dx * a.ax + dz * a.az, t = dx * a.px + dz * a.pz, R = a.rw; if (Math.abs(s - R[0]) < R[2] + 2 && Math.abs(t - R[1]) < R[3] + 2) return 2; for (const p of a.pav) if (Math.abs(s - p[0]) < p[2] + 3 && Math.abs(t - p[1]) < p[3] + 3) return 1; } return 0;
}
