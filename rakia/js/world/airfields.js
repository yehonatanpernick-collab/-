// Airfield layouts in runway coordinates: s along the runway heading, t to the right of it (metres).
// The pavement is painted by the terrain shader, so it never flickers against the ground; buildings come from structures.js.
import * as THREE from 'three';
import { u } from '../core.js';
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
export const AIRF = `
uniform vec4 uAp[6]; uniform vec4 uAr[6]; uniform vec4 uPv[${MAXP}]; uniform vec4 uPk[${MAXP}]; uniform sampler2D tDig; uniform vec4 uRwN[6];
float abox(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float smn(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
// paints runways, taxiways and aprons; returns pavement coverage. em: light pools
float airfield(vec2 xz,vec2 lx,float dist,vec4 nf,vec4 nz,inout vec3 alb,inout float rough){
  int id=-1; float s=0.,t=0.; for(int i=0;i<6;i++){ vec2 d=xz-uAp[i].xy; float a=d.x*uAp[i].z-d.y*uAp[i].w,b=d.x*uAp[i].w+d.y*uAp[i].z; if(abs(a)<uAr[i].x+1500.&&abs(b)<1200.&&dot(d,d)<9e6){ id=i; s=a; t=b; } } if(id<0) return 0.;
  vec4 R=uAr[id]; float fw=max(fwidth(s)+fwidth(t),.01)*.6; vec2 q=vec2(s,t-R.z); float dr=abox(q,R.xy); float dt=1e5,dc=1e5; float line=1e5; float ck=-1.; vec2 cp=vec2(0.);
  for(int i=0;i<${MAXP};i++){ vec4 P=uPv[i]; vec4 K=uPk[i]; if(K.x<-.5)break; if(int(K.y+.5)!=id)continue; vec2 p=vec2(s,t)-P.xy; float d=abox(p,P.zw); if(K.x<.5){ dt=smn(dt,d,34.); bool al=P.z>P.w; float e=al?max(abs(p.y),abs(p.x)-P.z-8.):max(abs(p.x),abs(p.y)-P.w-4.); line=min(line,e); } else if(d<dc){ dc=d; ck=K.x; cp=p; } }
  dt=smn(dt,dr+1.,30.); float cov=0.; vec3 c; float n1=nf.g*.6+nf.b*.4; float big=R.w;
  // shoulders
  float sd=min(dr-7.*big,dt-3.); float shd=smoothstep(fw+1.5,-fw-1.5,sd+(nf.r-.5)*3.); alb=mix(alb,vec3(.13,.122,.105)*(.75+.5*nf.b),shd*.75);
  if(dc<1.){ float k=smoothstep(fw,-fw,dc); if(ck<1.5){ vec2 g=cp/7.5; vec2 cell=floor(g); vec2 f=abs(fract(g)-.5)*7.5; float h=hash12(cell+float(id)*17.); c=vec3(.33,.325,.31)*(.80+.28*h)*(.86+.28*n1); float jl=smoothstep(.05+fw,.05,3.75-max(f.x,f.y))*sat(1.4-fw*3.); c*=1.-.38*jl; c*=1.-.30*smoothstep(.60,.78,nz.g+(nf.r-.5)*.4); } else if(ck<2.5) c=vec3(.062,.062,.066)*(.8+.45*n1); else c=vec3(.30,.27,.22)*(.7+.6*nf.b);
    if(ck>1.5&&ck<2.5&&fw<.5){ vec2 g=vec2(fract(cp.x/2.6)*2.6,mod(cp.y+110.,17.)); float ln=smoothstep(.07+fw,.07,abs(g.x-1.3))*step(g.y,10.5)*step(.3,g.y); c=mix(c,vec3(.55),ln*.8); } alb=mix(alb,c,k); rough=mix(rough,.8,k); cov=max(cov,k); }
  if(dt<1.){ float k=smoothstep(fw,-fw,dt); c=vec3(.088,.088,.092)*(.80+.40*n1); float y=smoothstep(.09+fw,.09,line)*min(1.,.18/fw+.12); float ed=smoothstep(.09+fw,.09,abs(dt+1.))*step(4.,dr)*min(1.,.16/fw); c=mix(c,vec3(.62,.38,.03),max(y,ed*.8)*.85); alb=mix(alb,c,k); cov=max(cov,k); }
  // stand lines on aprons
  if(ck>.5&&ck<1.5&&dc<-3.&&fw<.6){ float pit=big>1.5?52.:22.; float a=abs(fract(cp.x/pit)-.5)*pit; float ln=smoothstep(.09+fw,.09,a)*step(abs(cp.y),uPv[0].w>0.?200.:200.); alb=mix(alb,vec3(.60,.37,.03),ln*.65); }
  if(dr<1.){ float k=smoothstep(fw,-fw,dr); c=vec3(.060,.060,.063)*(.80+.42*n1); float e=R.x-abs(s); float L=R.x; // e: distance from the nearer threshold
    c*=1.+.14*(hash12(floor(vec2(s/60.,(q.y+R.y)/(R.y*.5))))-.5); c*=1.-.3*smoothstep(.10+fw,.10,abs(fract(s/60.)-.5)*60.)*sat(1.-fw*2.);
    float rub=exp(-pow((e-L*.20-60.)/(L*.13),2.))*exp(-pow(abs(abs(q.y)-R.y*.20)/(R.y*.22),2.)); c=mix(c,vec3(.016),rub*(.50+.45*nf.r)*.85);
    float wl=0.,al=abs(q.y),W=R.y; wl=max(wl,smoothstep(fw,-fw,abs(al-(W-1.2))-.45)); // side stripes
    float us=s<0.?s+L:L-s; if(us>L*.055+44.){ float ds=fract((us-60.)/50.)*50.; wl=max(wl,smoothstep(fw,-fw,al-.23*max(1.,W/20.))*step(ds,30.)); }
    if(us>6.&&us<36.){ float g=W/6.5; float z=mod(al-W*.06,g); wl=max(wl,step(al,W*.90)*step(W*.06,al)*smoothstep(fw,-fw,abs(z-g*.5)-g*.27)); }
    float ap=L>1000.?400.:L>500.?230.:110.; if(L>300.) wl=max(wl,smoothstep(fw,-fw,abox(vec2(us-ap,al-W*.36),vec2(L>1000.?24.:13.,W*.105)))); if(L>1000.){ for(int i=0;i<3;i++){ float pz=150.+float(i)*150.; if(i==1)pz=620.; float cnt=i==0?3.:i==1?2.:1.; float z=mod(al-W*.30,3.1); wl=max(wl,smoothstep(fw,-fw,abs(us-pz)-11.)*step(W*.30,al)*step(al,W*.30+cnt*3.1)*smoothstep(fw,-fw,abs(z-1.55)-.95)); } }
    // numbers
    { float y0=46.,hh=L>1000.?15.:10.; vec2 p2=vec2(s<0.?q.y:-q.y,us-y0); if(p2.y>-1.&&p2.y<hh+1.&&abs(p2.x)<hh*.62){ float dg=p2.x<0.?(s<0.?uRwN[id].x:uRwN[id].z):(s<0.?uRwN[id].y:uRwN[id].w); vec2 uv=vec2((p2.x<0.?p2.x/(hh*.58)+1.:p2.x/(hh*.58)),p2.y/hh); if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) wl=max(wl,smoothstep(.35,.65,textureLod(tDig,vec2((dg+uv.x)/10.,1.-uv.y),clamp(log2(fw*128./hh),0.,6.)).r)); } }
    c=mix(c,vec3(.62,.62,.60)*(.72+.35*nf.b),wl*(1.-rub*.55)*.92); alb=mix(alb,c,k); rough=mix(rough,.7,k); cov=max(cov,k); }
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
  const c = document.createElement('canvas'); c.width = 640; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 640, 128); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 138px Arial, "Liberation Sans", sans-serif'; for (let i = 0; i < 10; i++) { x.save(); x.beginPath(); x.rect(i * 64, 0, 64, 128); x.clip(); x.translate(i * 64 + 32, 70); x.scale(0.74, 1.12); x.fillText(String(i), 0, 0); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; u('tDig', t);
  return world.fields;
}
// pavement test used by the physics: true on runway, taxiway or apron
export function onPavement(world, x, z) {
  for (const a of world.airports) { const dx = x - a.x, dz = z - a.z; if (dx * dx + dz * dz > 9e6) continue; const s = dx * a.ax + dz * a.az, t = dx * a.px + dz * a.pz, R = a.rw; if (Math.abs(s - R[0]) < R[2] + 2 && Math.abs(t - R[1]) < R[3] + 2) return 2; for (const p of a.pav) if (Math.abs(s - p[0]) < p[2] + 3 && Math.abs(t - p[1]) < p[3] + 3) return 1; } return 0;
}
