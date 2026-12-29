// Sky: single-scattering atmosphere, lit procedural clouds, stars & moon, sun light with 3 stable shadow cascades, image-based ambient.
import { THREE, U, Q, GLSL, fsMat, blit, clamp, lerp, smooth, hNear } from './core.js';
const ATM = /* glsl */`
const float Re=6360e3,Ra=6440e3;const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6);const vec3 bO=vec3(.65e-6,1.88e-6,.085e-6);
float rs(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
vec3 atmo(vec3 d,vec3 s,float turb){float bM=turb*4e-6;vec3 o=vec3(0.,Re+650.,0.);d.y=max(d.y,-.02);d=normalize(d);float L=rs(o,d,Ra),ds=L/20.;vec3 R=vec3(0.),M=vec3(0.);float oR=0.,oM=0.;
 for(int i=0;i<20;i++){vec3 p=o+d*(float(i)+.5)*ds;float h=length(p)-Re;float hr=exp(-h/8000.)*ds,hm=exp(-h/1200.)*ds;oR+=hr;oM+=hm;float l=rs(p,s,Ra),dl=l/6.,lR=0.,lM=0.;bool g=false;
  for(int j=0;j<6;j++){vec3 q=p+s*(float(j)+.5)*dl;float e=length(q)-Re;if(e<-200.){g=true;break;}lR+=exp(-e/8000.)*dl;lM+=exp(-e/1200.)*dl;}
  if(!g){vec3 t=exp(-((bR+bO)*(oR+lR)+bM*1.1*(oM+lM)));R+=t*hr;M+=t*hm;}}
 float m=dot(d,s),pR=.0597*(1.+m*m),g=.78,pM=.1194*(1.-g*g)*(1.+m*m)/((2.+g*g)*pow(1.+g*g-2.*g*m,1.5));
 vec3 ms=(bR*R*.0597*1.6+bM*M*.06);                                   // crude multiple scattering fill
 return 20.*(R*bR*pR+M*bM*pM+ms);}
`;
// CPU twin (few directions only)
function atmoCPU(d, s, turb) {
  const Re = 6360e3, Ra = 6440e3, bR = [5.8e-6, 13.5e-6, 33.1e-6], bO = [.65e-6, 1.88e-6, .085e-6], bM = turb * 4e-6, rs = (o, d, r) => { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - r * r, q = b * b - c; return q < 0 ? -1 : -b + Math.sqrt(q); };
  const o = [0, Re + 650, 0], L = rs(o, d, Ra), n = 16, ds = L / n; let oR = 0, oM = 0; const R = [0, 0, 0], M = [0, 0, 0];
  for (let i = 0; i < n; i++) { const p = o.map((v, k) => v + d[k] * (i + .5) * ds), h = Math.hypot(...p) - Re, hr = Math.exp(-h / 8e3) * ds, hm = Math.exp(-h / 1200) * ds; oR += hr; oM += hm; const l = rs(p, s, Ra), dl = l / 6; let lR = 0, lM = 0, g = 0; for (let j = 0; j < 6; j++) { const e = Math.hypot(...p.map((v, k) => v + s[k] * (j + .5) * dl)) - Re; if (e < -200) { g = 1; break; } lR += Math.exp(-e / 8e3) * dl; lM += Math.exp(-e / 1200) * dl; } if (!g) for (let c = 0; c < 3; c++) { const t = Math.exp(-((bR[c] + bO[c]) * (oR + lR) + bM * 1.1 * (oM + lM))); R[c] += t * hr; M[c] += t * hm; } }
  const m = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], pR = .0597 * (1 + m * m), g = .78, pM = .1194 * (1 - g * g) * (1 + m * m) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * m, 1.5));
  return [0, 1, 2].map(c => 20 * (R[c] * bR[c] * pR + M[c] * bM * Math.min(pM, 1.2) + bR[c] * R[c] * .0955 + bM * M[c] * .06));
}
function sunTrans(s, turb) { if (s[1] < -.03) return [0, 0, 0]; const Re = 6360e3, Ra = 6440e3, o = [0, Re + 650, 0], b = o[1] * s[1], L = -b + Math.sqrt(b * b - o[1] * o[1] + Ra * Ra); let a = 0, m = 0; const n = 24; for (let i = 0; i < n; i++) { const h = Math.hypot(s[0] * (i + .5) * L / n, o[1] + s[1] * (i + .5) * L / n, s[2] * (i + .5) * L / n) - Re; a += Math.exp(-h / 8e3) * L / n; m += Math.exp(-h / 1200) * L / n; } return [[5.8e-6, .65e-6], [13.5e-6, 1.88e-6], [33.1e-6, .085e-6]].map(([r, z]) => Math.exp(-(r * a + z * a + turb * 4.4e-6 * m))); }

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.turb = 2.2;
    this.lut = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.lut.texture.wrapS = THREE.RepeatWrapping;
    this.u = { uSunT: { value: new THREE.Vector3() }, uTurb: { value: 2.2 }, tLut: { value: this.lut.texture }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uNight: { value: 0 }, uPhase: { value: .5 }, uEnv: { value: 0 }, uBounce: { value: new THREE.Vector3() }, uSid: { value: 0 } };
    this.lutMat = fsMat(ATM + /* glsl */`uniform vec3 uSunT;uniform float uTurb;void main(){float a=(vUv.x-.5)*6.28318,v=vUv.y*2.-1.;float el=sign(v)*v*v*1.5708;vec3 d=vec3(cos(el)*sin(a),sin(el),cos(el)*cos(a));vec3 s=normalize(vec3(0.,uSunT.y,sqrt(max(0.,1.-uSunT.y*uSunT.y))));gl_FragColor=vec4(atmo(d,s,uTurb),1.);}`, this.u);
    const dome = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, toneMapped: false, uniforms: { ...U, ...this.u },
      vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;gl_Position.z=p.w*.999999;}',
      fragmentShader: /* glsl */`varying vec3 vD;uniform vec3 uSunT,uMoon,uBounce;uniform sampler2D tLut;uniform float uNight,uEnv,uPhase,uSid;` + GLSL + /* glsl */`
vec3 skyc(vec3 d){float a=atan(d.x,d.z)-atan(uSunT.x,uSunT.z);float el=asin(clamp(d.y,-1.,1.));float v=sign(el)*sqrt(abs(el)/1.5708);return texture2D(tLut,vec2(a/6.28318+.5,v*.5+.5)).rgb;}
float cden(vec2 p,float cv){vec4 a=texture2D(tNoise,p/14500.),b=texture2D(tNoise,p/3900.+.31),c=texture2D(tNoise,p/1300.+.7);float n=a.r*.50+b.g*.30+c.b*.12+texture2D(tNoise,p/420.).b*.08;return smoothstep(1.-cv*.72,1.32-cv*.72,n+.36);}
void main(){vec3 d=normalize(vD);vec3 c;
 if(d.y<0.&&uEnv>.5){c=mix(uHor*.6,uBounce,smoothstep(0.,-.12,d.y));gl_FragColor=vec4(c,1.);return;}
 c=skyc(d);float ms=dot(d,uSunT);
 // night: moonless sky glow, Milky Way and stars - no light pollution exists
 if(uNight>.001){vec3 q=d;float ca=cos(uSid),sa=sin(uSid);vec3 ax=normalize(vec3(0.,.526,-.85));q=q*ca+cross(ax,q)*sa+ax*dot(ax,q)*(1.-ca);
  float band=abs(dot(q,normalize(vec3(.75,.45,.48))));vec2 su=vec2(atan(q.x,q.z)*2.2,q.y*3.);vec4 mn=texture2D(tNoise,su*.19),m2=texture2D(tNoise,su*.55+.4);
  float mw=exp(-band*band*26.)*(.35+mn.r*1.2)*smoothstep(.30,.62,m2.g+.22-.25*exp(-band*band*220.));vec3 nt=vec3(.0011,.0016,.0032)+vec3(.0085,.0078,.0082)*mw;
  vec3 g=q*210.;vec3 id=floor(g);vec3 f=fract(g)-.5;float r=hash12(id.xy+id.z*17.3);float s2=smoothstep(.985-mw*.02,1.,r);float st=s2*s2*exp(-dot(f,f)*26.)*(.6+.4*sin(uTime*5.+r*900.));nt+=st*mix(vec3(1.,.8,.6),vec3(.7,.85,1.),hash12(id.zy))*.55;
  float md=dot(d,uMoon);float disc=smoothstep(.99996,.99998,md);vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoon)),my=cross(uMoon,mx);vec2 mp=vec2(dot(d,mx),dot(d,my))/.0066;float z=sqrt(max(0.,1.-dot(mp,mp)));float ph=(uPhase-.5)*6.28318;float lit=smoothstep(-.05,.25,dot(vec3(mp,z),vec3(sin(ph),0.,cos(ph))));
  nt*=1.-disc;nt+=disc*lit*vec3(.55,.52,.46)*(.7+.5*texture2D(tNoise,mp*.12+.3).r);nt+=vec3(.012,.014,.018)*pow(max(md,0.),90.);
  c+=nt*uNight*smoothstep(-.02,.15,d.y);}
 float sd=smoothstep(.999955,.999972,ms);vec3 sunv=uHorSun*0.+uSunCol; if(uEnv<.5)c+=sunv*sd*60.*step(.0,uSunT.y+.02);
 c=mix(c,airlight(d),.94*smoothstep(.72,1.,uCloud)*(1.-uNight));
 if(d.y>.015){float t=1500./(d.y+.045);vec2 p=uCam.xz*.6+d.xz*t+uCloudOff*1.;float den=cden(p,uCloud);float hz=smoothstep(.015,.13,d.y);
  if(den>.003){vec2 ld=normalize(uSun.xz+1e-4)*mix(520.,110.,clamp(uSun.y,0.,1.));float occ=0.;for(int i=1;i<=${Q.clouds};i++)occ+=cden(p+ld*float(i)*.55,uCloud);
   float tr=exp(-occ*${(3.4 / Q.clouds).toFixed(2)}),pw=1.-exp(-den*4.);float hg=.55+2.2*pow(max(dot(d,uSun),0.),18.)*(1.-den*.75);
   vec3 amb=mix(uZen,uHor,.45)*1.15+.0006;vec3 cl=uSunCol*(tr*(.55+.45*pw)*hg*.135)+amb*(.62+.38*(1.-den)); cl=mix(cl,cl*vec3(.60,.64,.70),smoothstep(.55,1.,uCloud)*den*.85);
   float al=1.-exp(-den*3.2);c=mix(c,mix(airlight(d),cl,exp(-t/52000.)),al*hz);}
  float ci=texture2D(tNoise,(d.xz/(d.y+.12))*vec2(.10,.27)+uCloudOff*.00002).g*texture2D(tNoise,d.xz/(d.y+.12)*.5).b;c+= (uSunCol*.03+uHor*.12)*smoothstep(.28,.55,ci)*hz*.55*(1.-uCloud);}
 gl_FragColor=vec4(c,1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), dome); this.dome.frustumCulled = false; this.dome.renderOrder = 10; scene.add(this.dome);
    this.envScene = new THREE.Scene(); const em = dome.clone(); em.uniforms = { ...dome.uniforms, uEnv: { value: 1 } }; em.vertexShader = 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'; const eb = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), em); eb.frustumCulled = false; this.envScene.add(eb);
    this.pm = new THREE.PMREMGenerator(renderer); this.env = null;
    // cascades
    this.L = [[13, 0], [48, 1], [190, 2]].map(([r, i]) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; const s = l.shadow; s.mapSize.set(Q.shadow, Q.shadow); s.camera.left = s.camera.bottom = -r; s.camera.right = s.camera.top = r; s.camera.near = 1; s.camera.far = 900; s.autoUpdate = false; s.bias = [-.00012, -.0002, -.0005][i]; s.normalBias = [.018, .05, .18][i]; s.radius = [2.2, 1.6, 1.2][i]; s.camera.updateProjectionMatrix(); l.userData.r = r; scene.add(l, l.target); return l; });
    this.frame = 0; this.last = null;
  }
  /** hour 0-24, doy 0-365. Real solar geometry at 31.77N */
  set(hour, doy, moonPhase) {
    const lat = 31.77 * Math.PI / 180, dec = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI * (doy + 10) / 365), H = (hour - 11.75) * 15 * Math.PI / 180;
    const dir = (H, dec) => { const y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), e = -Math.cos(dec) * Math.sin(H), n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H); return [e, y, -n]; };
    const s = dir(H, dec), m = dir(H - moonPhase * 2 * Math.PI, -dec * Math.cos(moonPhase * 6.283) * .9); this.sunY = s[1]; this.moonY = m[1]; this.u.uSunT.value.set(...s).normalize(); this.u.uMoon.value.set(...m).normalize(); this.u.uPhase.value = moonPhase; this.u.uSid.value = (hour / 24 + doy / 365) * 6.28318; this.u.uTurb.value = this.turb;
    const night = this.u.uNight.value = 1 - smooth(-.22, -.05, s[1]), cl = U.uCloud.value, over = smooth(.72, 1, cl);
    const tr = sunTrans(s, this.turb), day = smooth(-.035, .03, s[1]), full = .5 - .5 * Math.cos(moonPhase * 6.283);
    const E = 17; if (day > 0) { this.lit = s; U.uSunCol.value.set(...tr.map(t => t * E * day * (1 - over * .85))); } else { this.lit = m; const k = .11 * full * smooth(-.03, .12, m[1]) * smooth(-.04, -.13, s[1]) * (1 - over * .8); U.uSunCol.value.set(.75 * k, .88 * k, 1.1 * k); }
    let L = this.lit; if (L[1] < .035) L = [L[0], .035, L[2]]; U.uSun.value.set(...L).normalize();
    const az = Math.hypot(s[0], s[2]) || 1, sx = s[0] / az, sz = s[2] / az, N3 = [s[0], s[1], s[2]];
    const hz = atmoCPU([sz * .996, .09, -sx * .996], N3, this.turb), hs = atmoCPU([-sx * .996, .09, -sz * .996], N3, this.turb), zn = atmoCPU([.05, .998, 0], N3, this.turb), su = atmoCPU([sx * .99, .13, sz * .99], N3, this.turb);
    const ng = [.0014, .0019, .0036], g = a => a[0] * .3 + a[1] * .6 + a[2] * .1, mixG = (a, k) => a.map(v => lerp(v, g(a) * .9, k));
    let hor = mixG(hz.map((v, i) => (v + hs[i]) / 2 + ng[i] * night * (1 + full * 1.5)), over * .9), zen = mixG(zn.map((v, i) => v + ng[i] * .6 * night), over); if (over) zen = zen.map((v, i) => lerp(v, hor[i] * .75, over));
    U.uHor.value.set(...hor); U.uZen.value.set(...zen); U.uHorSun.value.set(...su.map((v, i) => Math.max(0, v - hor[i]) * (1 - over)));
    const amb = g(hor); const dl = Math.max(0, U.uSun.value.y); this.u.uBounce.value.set(...U.uSunCol.value.toArray().map((v, i) => (v * dl * .32 + hor[i] * 1.2) * [.13, .12, .07][i]));
    this.lum = amb; this.dl = dl;
    for (const l of this.L) l.color.setRGB(...U.uSunCol.value.toArray(), THREE.LinearSRGBColorSpace);
  }
  bakeEnv() { blit(this.r, this.lutMat, this.lut); const p = this.pm.fromScene(this.envScene, .02, .1, 50); if (this.env0) this.env0.dispose(); this.env0 = this.env; this.env = p; this.scene.environment = p.texture; this.scene.environmentIntensity = 1.5; }
  /** stable, texel-snapped cascades centred on the player */
  shadows(c, force) {
    const f = this.frame++, d = U.uSun.value; if (!this.up) { this.up = new THREE.Vector3(); this.rt = new THREE.Vector3(); this.p = new THREE.Vector3(); }
    this.L.forEach((l, i) => {
      if (!force && ((i === 1 && f % 2) || (i === 2 && f % 6 !== 3))) return; if (Math.max(U.uSunCol.value.x, U.uSunCol.value.y) < .002 && !force) return;
      const r = l.userData.r, tx = 2 * r / Q.shadow, ref = Math.abs(d.y) > .99 ? this.p.set(1, 0, 0) : this.p.set(0, 1, 0); this.rt.crossVectors(ref, d).normalize(); this.up.crossVectors(d, this.rt).normalize();
      const a = Math.round(c.dot(this.rt) / tx) * tx, b = Math.round(c.dot(this.up) / tx) * tx, e = c.dot(d); l.target.position.copy(this.rt).multiplyScalar(a).addScaledVector(this.up, b).addScaledVector(d, e); l.position.copy(l.target.position).addScaledVector(d, 450); l.shadow.camera.up.copy(Math.abs(d.y) > .99 ? this.rt : new THREE.Vector3(0, 1, 0)); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true;
    });
  }
}
