// The ground: photo-scanned materials (tools/ground.py), five for every world, kept in two texture arrays.
// Loose stuff lies on top of hard ground: snow and sand fill the gaps first and the tallest stones stay bare.
import * as T from 'three';

// [picture, metres it covers, steepness of its bumps, mean colour of the picture, colour it gets here]
export const GROUND = {
  cold: [['powder', 2.4, .29, [.736, .862, .976], [.800, .822, .850]], ['crust', 5.2, .71, [.575, .582, .586], [.760, .790, .830]], ['scree', 2.7, 2.24, [.299, .224, .151], [.200, .184, .166]], ['crag', 9.0, 3.11, [.437, .295, .200], [.158, .155, .155]], ['straw', 2.3, 1.69, [.425, .304, .202], [.270, .208, .122]]],
  dry: [['ripple', 1.75, .64, [.541, .356, .186], [1, 1, 1]], ['gravel', 2.5, .91, [.312, .182, .084], [.74, .70, .68]], ['scree', 2.8, 2.24, [.299, .224, .151], [.62, .62, .64]], ['strata', 7.5, 1.14, [.210, .091, .034], [.80, .72, .64]], ['playa', 3.1, 2.43, [.634, .403, .226], [1.0, 1.02, 1.06]]],
  jungle: [['leaves', 1.9, 2.22, [.071, .047, .019], [.165, .112, .058]], ['moss', 2.4, 1.11, [.169, .111, .028], [.080, .112, .026]], ['mud', 2.8, 2.69, [.093, .073, .048], [.105, .078, .048]], ['mossrock', 6.5, 1.97, [.172, .122, .051], [.130, .125, .080]], ['creeper', 2.3, 2.27, [.139, .099, .038], [.092, .088, .034]]],
};

export class Ground {
  constructor(renderer) { this.r = renderer; this.tA = { value: null }; this.tB = { value: null }; this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new T.Scene(); this.sc.add(this.quad); this.cam = new T.Camera(); }
  async load(world, size, track = p => p, aniso = 8) {
    const key = [world, size, aniso].join(); if (this.key === key) return; this.key = key; const TL = new T.TextureLoader(), L = GROUND[world], get = async n => { const t = await TL.loadAsync(`assets/${n}.webp`); await t.image.decode?.().catch(() => { }); return t; };
    const P = await Promise.all(L.flatMap(([n]) => [track(get('g_' + n)), track(get(`g_${n}_n`))])); if (this.key !== key) { for (const t of P) t.dispose(); return; }
    const r = this.r, o = { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: aniso }, A = new T.WebGLArrayRenderTarget(size, size, 5, { ...o, colorSpace: T.SRGBColorSpace }), B = new T.WebGLArrayRenderTarget(size, size, 5, { ...o, anisotropy: Math.max(1, aniso >> 1) });
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, z: { value: 1024 / size } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D a,b;uniform float k,z;
float g(ivec2 p){return texelFetch(b,p,0).r;}
vec4 one(ivec2 p){vec4 c=texelFetch(a,p,0);return k<.5?vec4(c.rgb,g(p+ivec2(0,512))):vec4(g(p+ivec2(0,2560)),g(p+ivec2(0,1536)),g(p/2),g(p/2+ivec2(512,0)));}
void main(){ivec2 p=ivec2(gl_FragCoord.xy)*int(z);vec4 s=one(p);if(z>1.5)s=(s+one(p+ivec2(1,0))+one(p+ivec2(0,1))+one(p+1))*.25;gl_FragColor=s;}` }), u = m.uniforms, old = r.getRenderTarget(), ac = r.autoClear;
    this.quad.material = m; r.autoClear = false;
    for (const [k, rt] of [[0, A], [1, B]]) for (let i = 0; i < 5; i++) { const c = P[i * 2], n = P[i * 2 + 1]; c.colorSpace = T.SRGBColorSpace; c.generateMipmaps = n.generateMipmaps = false; c.minFilter = n.minFilter = T.LinearFilter; u.a.value = c; u.b.value = n; u.k.value = k; rt.texture.generateMipmaps = i === 4; r.setRenderTarget(rt, i); r.render(this.sc, this.cam); }
    r.setRenderTarget(old); r.autoClear = ac; for (const t of P) t.dispose(); m.dispose(); this.A?.dispose(); this.B?.dispose(); this.A = A; this.B = B; this.tA.value = A.texture; this.tB.value = B.texture;
  }
}

const f = x => { const s = String(+x.toFixed(4)); return s.includes('.') ? s : s + '.'; }, v3 = a => `vec3(${a.map(f)})`;
// the code that paints the land of one world
export function paint(world, light) {
  const L = GROUND[world], W = { cold: 0, dry: 1, jungle: 2 }[world], sum = a => a[0] * .2126 + a[1] * .7152 + a[2] * .0722;
  const pars = `#define W ${W}
precision highp sampler2DArray;uniform sampler2DArray tA,tB;uniform sampler2D tG,tDG,tTrail;uniform vec3 uHP;uniform vec4 uHole,uLand;uniform vec2 uTrail;varying float vH;
const float LS[5]=float[5](${L.map(l => f(l[1]))}),LK[5]=float[5](${L.map(l => f(l[2]))});const vec3 LC[5]=vec3[5](${L.map(l => v3(l[4].map((c, i) => c / l[3][i])))}),LT[5]=vec3[5](${L.map(l => v3(l[4]))});
vec3 gN,gX,gY;float gNear,gFar;float gRock,gIce,gTr,gSp,gRo,gAO,gWr,gWt;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
struct Mat{vec3 c;float h;vec2 g;float o,r;}; // colour, height, slope, occlusion, roughness
// one material. Two shifted copies of the picture are swapped by a slow noise k, so no repeat ever shows
// far away only its mean colour is left, and there is nothing to look up
Mat lay(int i,vec2 p,vec2 dx,vec2 dy,float k){
 if(gFar>=1.)return Mat(LT[i],.5,vec2(0.),1.,.9);
 float s=LS[i];p/=s;dx/=s;dy/=s;float l=k*8.,j=floor(l),t=smoothstep(.36,.64,l-j);vec4 c=vec4(0.),n=vec4(.5,.5,1.,.9);bool nb=gNear>0.;
 if(t<.99){vec3 q=vec3(p+sin(vec2(3.,7.)*j),float(i));c=textureGrad(tA,q,dx,dy);if(nb)n=textureGrad(tB,q,dx,dy);}
 if(t>.01){vec3 q=vec3(p+sin(vec2(3.,7.)*(j+1.)),float(i));vec4 e=textureGrad(tA,q,dx,dy);t=t<.99?smoothstep(.25,.75,t+(e.a-c.a)*.6):1.;c=mix(c,e,t);if(nb)n=mix(n,textureGrad(tB,q,dx,dy),t);}
 return Mat(mix(c.rgb*LC[i],LT[i],gFar),mix(c.a,.5,gFar),(n.xy*2.-1.)*LK[i],n.z,n.w);}
Mat blend(Mat a,Mat b,float t){return Mat(mix(a.c,b.c,t),mix(a.h,b.h,t),mix(a.g,b.g,t),mix(a.o,b.o,t),mix(a.r,b.r,t));}
// b shows through a where t is high, tallest parts first
Mat over(Mat a,Mat b,float t){return blend(a,b,smoothstep(.35,.65,t+(b.h-a.h)*.45*(1.-abs(2.*t-1.))));}
// a cliff: the rock picture projected from three sides. n: bump direction in the world, w: hollows
void face(vec3 p,vec3 a,vec3 b,vec3 w,float s,out vec4 c,out vec4 n){p/=s;a/=s;b/=s;c=n=vec4(0.);vec3 q;vec4 t;
 w*=step(.10,w);w/=w.x+w.y+w.z;
 if(w.x>0.){q=vec3(p.zy,3.);c+=w.x*textureGrad(tA,q,a.zy,b.zy);t=textureGrad(tB,q,a.zy,b.zy);n+=w.x*vec4(0.,t.y*2.-1.,t.x*2.-1.,t.z);}
 if(w.y>0.){q=vec3(p.xz,3.);c+=w.y*textureGrad(tA,q,a.xz,b.xz);t=textureGrad(tB,q,a.xz,b.xz);n+=w.y*vec4(t.x*2.-1.,0.,t.y*2.-1.,t.z);}
 if(w.z>0.){q=vec3(p.xy,3.);c+=w.z*textureGrad(tA,q,a.xy,b.xy);t=textureGrad(tB,q,a.xy,b.xy);n+=w.z*vec4(t.x*2.-1.,t.y*2.-1.,0.,t.z);}
 n.xyz*=LK[3];}
`;
  const color = /* glsl */`
 gX=dFdx(vWP);gY=dFdy(vWP);
 if(vWP.x>uHole.x&&vWP.x<uHole.z&&vWP.z>uHole.y&&vWP.z<uHole.w)discard;
 vec2 P=vWP.xz,dx=gX.xz,dy=gY.xz;float dist=length(vWP-cameraPosition);vec4 G=texture2D(tG,(P/4.+512.5)/1024.),L=texture2D(uLM,P/4096.+.5);vec2 g=G.rg;
 float cvx=(L.b-.502)*2.,cvf=(L.a-.502)*2.; // ridges +, hollows -: over 70 m and over 16 m
 float shore=uHP.x<-999.?1.:smoothstep(uHP.x+.02,uHP.x+1.6,vH);
 vec2 dg=texture2D(tDG,(P*4.+.5)/256.).rg*.42*uHP.y*shore;float nf=1.-smoothstep(120.,500.,dist),slope=length(g);
 float n1=texture2D(tNoise,P/90.).r,n2=texture2D(tNoise,P/13.).g,n3=texture2D(tNoise,P/410.+.3).r,kt=texture2D(tNoise,P/61.+.17).r,near=1.-smoothstep(25.,130.,dist);gNear=near;gFar=smoothstep(240.,360.,dist);
 g+=dg*mix(.25,1.,nf);gRo=.9;gAO=1.;gSp=gTr=gIce=gWr=gWt=0.;
 // ---- where rock breaks through; the higher up, the more snow clings to it
 ${W === 0 ? 'float hi=smoothstep(90.,400.,vWP.y);' : 'const float hi=0.;'}
 gRock=smoothstep(.62,.98,slope+(n1-.5)*.75+(n2-.5)*.42+(n3-.5)*.5-G.b*.22-hi*.26${W === 2 ? '-.42' : ''}+max(cvf,0.)*.25${W === 0 ? '+max(cvx,0.)*.55*smoothstep(.10,.35,slope)' : ''});
${W === 1 ? ' float erg=max(uSand-1.,0.);gRock*=1.-erg;' : ' const float erg=0.;'}
 vec3 N0=normalize(vec3(-g.x,1.,-g.y)),w=pow(abs(N0),vec3(6.));w/=w.x+w.y+w.z;vec3 rN=N0,rc=vec3(0.);float rO=1.;
 if(gRock>0.||slope>.85&&erg<.5){vec4 c1=vec4(LT[3]/LC[3],.5),c2,c3,b1=vec4(0.,0.,0.,1.),b2,b3;float fa=1.-smoothstep(50.,340.,dist);if(fa>0.)face(vWP,gX,gY,w,LS[3],c1,b1);face(vWP.zyx,gX.zyx,gY.zyx,w.zyx,37.,c2,b2);${light ? 'c3=c2;b3=vec4(0.)' : 'face(vWP,gX,gY,w,173.,c3,b3)'};b2.xyz=b2.zyx;
  rN=normalize(N0+${W === 0 ? 'b1.xyz*.42*fa+b2.xyz*.42+b3.xyz*.30' : 'b1.xyz*.80*fa+b2.xyz*.85+b3.xyz*.62'});
  rc=mix(c1.rgb,c2.rgb,mix(.66,.36,fa))*LC[3]*mix(1.,lum(c3.rgb)*${f(1 / sum(L[3][3]))},.60);float l=lum(rc),cav=c2.a*.5+c3.a*.5;
#if W==0
  float bed=texture2D(tNoise,vec2(P.x+P.y,vWP.y*5.)/520.).r;rc=mix(vec3(l),rc,.42)*mix(vec3(.80,.87,.98),vec3(1.10,1.0,.88),smoothstep(.35,.7,bed*.35+n3*.65))*(.66+.72*n1);
#elif W==1
  float st=texture2D(tNoise,vec2((P.x-P.y)/900.,vWP.y/21.+n3*.3)).g,s2=texture2D(tNoise,vec2((P.x+P.y)/1500.,vWP.y/83.+.4)).r;rc=mix(vec3(l),rc,.62)*uSandC*mix(vec3(1.02,.84,.70),vec3(1.62,1.52,1.44),smoothstep(.30,.68,st*.6+s2*.4))*(.80+.42*n1);
#else
  float mv=texture2D(tNoise,vec2(P.x+P.y,vWP.y*.55)/47.).g;rc=mix(vec3(l),rc,.75)*(.62+.75*mv);rc=mix(rc,vec3(.060,.082,.022)*(.6+.9*n2),smoothstep(.40,.66,mv*.55+n1*.45)*.62);
#endif
  rc*=mix(.40,1.22,smoothstep(.22,.74,cav));rO=mix(1.,b1.w,fa)*mix(.55,1.,smoothstep(.15,.6,cav));
  // whatever is loose settles on every ledge the rock offers
  float ledge=smoothstep(.60,.80,rN.y+hi*${W === 0 ? '.27' : '.17'}+(n2-.5)*.22+(cav-.5)*${W === 0 ? '-.12' : '.20'}+(n3-.5)*.18)*(1.-smoothstep(1.7+hi*.8,3.2+hi*.9,slope));
  gRock=clamp(max(gRock,smoothstep(${W === 2 ? '1.2,1.7' : '.85,1.2'},slope))*(1.-ledge*.96),0.,1.);gRock=smoothstep(.25,.75,gRock+(c1.a-.5)*.45*fa*step(.02,gRock));}
 // ---- paw tracks
 vec2 tu=fract(P/64.),tg=vec2(0.);float inR=1.-smoothstep(26.,30.,max(abs(P.x-uTrail.x),abs(P.y-uTrail.y)));
 if(inR>0.){float e=1./uTR;gTr=texture2D(tTrail,tu).r*inR;tg=vec2(texture2D(tTrail,tu+vec2(e,0.)).r-texture2D(tTrail,tu-vec2(e,0.)).r,texture2D(tTrail,tu+vec2(0.,e)).r-texture2D(tTrail,tu-vec2(0.,e)).r)*inR;}
 vec3 col;vec2 bump=vec2(0.);
#if W==0
 // ---- snow: scoured off the ridges by the wind, deep in the hollows
 gIce=uHP.x<-999.?0.:1.-smoothstep(uHP.x+.01,uHP.x+.12,vH);gRock*=1.-gIce;
 float bare=uLand.x+cvx*.45+cvf*.55+(n1-.5)*1.05+(n2-.5)*.62+(n3-.5)*.55+slope*.42+texture2D(uTS,P/4096.+.5).g*.30,deep=(1.18-1.35*smoothstep(.28,1.05,bare))*shore+(1.-shore)*1.2;
 float hard=smoothstep(.36,.66,n1*.5+(1.-n3)*.3+n2*.2+cvx*.35); // wind crust, or soft powder
 const mat2 M=mat2(.86,.51,-.51,.86);Mat a=lay(0,P,dx,dy,kt),b=${light ? 'a' : 'lay(1,M*P,M*dx,M*dy,kt);b.g=b.g*M'};
 float fw=1.-smoothstep(60.,130.,dist);vec2 sg=a.g*mix(1.35,.75,hard)*near+b.g*mix(.42,1.25,hard)*fw;
 vec3 snow=mix(a.c,b.c,hard)*(.955+.06*n1);snow*=mix(vec3(1.),vec3(.88,.925,.975),(1.-smoothstep(.30,.62,b.h))*hard*.55*near);
 // grains and crumbs right before the eye
 float nk=1.-smoothstep(3.,15.,dist);if(nk>0.){vec2 m1=texture2D(tNoise,P*1.9).rg-.5,m2=texture2D(tNoise,P.yx*5.3+.4).rg-.5;sg+=(m1*.55+m2*.65)*nk*.6;snow*=1.+(m1.x+m2.y)*.13*nk;}
 float so=mix(1.,mix(a.o,b.o,hard),.5*near);float cov=1.;bump=sg;col=snow;gAO=so;gRo=mix(.86,.60,hard);
 if(deep<1.06&&gRock<.98){Mat s=lay(2,P,dx,dy,kt);float gs=smoothstep(.42,.62,n2*.45+(1.-n1)*.35+n3*.25-slope*.5+uLand.y);if(gs>.01)s=over(s,lay(4,P,dx,dy,kt),gs);
  float far=1.-near,rb=texture2D(tNoise,P/5.3).g*.6+texture2D(tNoise,P.yx/23.).r*.4,d=deep-s.h*.92+(rb-.5)*.95*far;s.c*=mix(1.,.45+1.0*rb,far);cov=smoothstep(-.05-.30*far,.09+.34*far,d);s.c*=mix(.62,1.,smoothstep(0.,.40,-d))*(.82+.4*n1);
  col=mix(s.c,snow,cov);bump=mix(s.g*.85*near,sg,cov)-normalize(s.g+1e-4)*0.;gAO=mix(s.o,so,cov);gRo=mix(.92,gRo,cov);}
 gWr=cov*(1.-gRock)*(1.-gIce);
 col=mix(col,col*vec3(.70,.79,.94),clamp(gTr*.9+length(tg)*1.2,0.,.85)*cov*(1.-gIce));
 if(gIce>0.){float ck=texture2D(tNoise,P/7.).b,ck2=texture2D(tNoise,mat2(.7,.7,-.7,.7)*P/23.).b,crack=max(smoothstep(.93,.985,ck),smoothstep(.95,.99,ck2)),dust=smoothstep(.42,.66,n1*.6+n2*.4+(b.h-.5)*.35);vec3 ice=mix(vec3(.070,.165,.225),vec3(.17,.315,.38),n2);ice=mix(ice,vec3(.72,.82,.88),crack*.55);ice=mix(ice,snow,dust*.94);col=mix(col,ice,gIce);bump*=mix(1.,mix(.10,.9,dust),gIce);gRo=mix(gRo,mix(.10,.8,dust),gIce);}
 // glittering crystals
 if(dist<80.){float lv=max(0.,ceil(log2(dist/7.))),ps=38.*exp2(-lv);vec2 sp=P*ps,id=floor(sp)+lv*61.;float r=h21(id),rd=clamp(length(dx)*ps*1.3,.10,.42);vec3 rnd=normalize(vec3(h21(id+3.1)-.5,.55,h21(id+7.7)-.5));gSp=step(.945,r)*smoothstep(rd,rd*.3,length(fract(sp)-.5))*pow(max(dot(rnd,normalize(normalize(cameraPosition-vWP)+uSun)),0.),70.)*(1.-smoothstep(30.,80.,dist))*(1.-gRock)*cov*(1.-gIce*.8);}
#elif W==1
 // ---- sand: sheets and ripples in the open, stones and dark pavement where the wind sweeps it away
 float warp=(texture2D(tNoise,P/37.).r-.5)*2.4;const mat2 M=mat2(.80,.60,-.60,.80);vec2 q=M*P+vec2(0.,warp);Mat a=lay(0,q,M*dx,M*dy,kt);a.g=a.g*M;
 float open_=mix(smoothstep(.34,.60,n1*.5+n2*.35+G.b*.3),1.,erg)*(1.-smoothstep(.34,.50,slope)),rip=open_*(1.-smoothstep(14.,70.,dist)*.7);
 // broad waves of the sand itself
 float wv=dot(P,vec2(.80,.60))*.95+(n1-.5)*16.+(n2-.5)*5.;vec2 wg=-vec2(.80,.60)*cos(wv)*.055*open_*(1.-smoothstep(60.,260.,dist));
 float gr=texture2D(tNoise,P*1.37).g*.5+texture2D(tNoise,P.yx*3.1).r*.5;
 vec3 sand=uSandC*mix(vec3(1.),a.c,.55*rip)*(.90+.20*n1)*mix(vec3(1.04,1.02,1.),vec3(1.05,.93,.82),smoothstep(.4,.7,n3))*(1.+(gr-.5)*.30*(1.-smoothstep(2.,9.,dist)));
 bump=a.g*mix(.18,.85,rip)*near+wg;col=sand;gAO=mix(1.,a.o,.6*near);gRo=.92;float cov=1.;
 float deep=erg>.5?1.4:.62+uLand.x+G.b*.55-cvx*.45-cvf*.5+(n1-.5)*1.25+(n2-.5)*.75+(n3-.5)*.55-slope*.55;
 if(deep<1.04&&gRock<.98){float ty=smoothstep(.40,.62,n2*.5+(1.-n1)*.3+slope*.5+cvx*.3);Mat s=lay(1,P,dx,dy,kt);if(ty>.01)s=over(s,lay(2,P,dx,dy,kt),ty);
  // dry lake beds: flat ground at the bottom of the valleys
  float pl=smoothstep(.55,.72,n3*.55+(1.-n1)*.35+uLand.y-slope*3.-max(cvx,0.)*.8)*(1.-smoothstep(.04,.12,slope));if(pl>.01)s=over(s,lay(4,P,dx,dy,kt),pl);
  vec3 dark=mix(vec3(1.),vec3(.78,.70,.66),smoothstep(.42,.70,n3*.5+n1*.5)*uLand.z*(1.-pl));s.c*=uSandC*dark*(.85+.3*n2);
  float far=1.-near,d=deep-s.h*.95+.02;cov=smoothstep(-.06-.32*far,.10+.34*far,d);col=mix(s.c,sand,cov);bump=mix(s.g*mix(.95,.55,pl)*near,bump,cov);gAO=mix(s.o,gAO,cov);gRo=mix(.88,gRo,cov);}
 col=mix(col,col*vec3(.72,.68,.65),clamp(gTr*.9+length(tg)*1.2,0.,.8)*cov);tg*=mix(.3,1.,cov);gWr=.35*cov*(1.-gRock);
#else
 // ---- forest floor: leaf litter, moss, creepers on bare soil and mud along the river
 float m1=smoothstep(.53,.70,n1*.5+n3*.25+n2*.32-cvf*.2),m2=smoothstep(.50,.66,(1.-n1)*.45+n2*.4+n3*.2);
 Mat a=lay(0,P,dx,dy,kt);if(m1>.01)a=over(a,lay(1,P,dx,dy,kt),m1*.92);if(m2>.01)a=over(a,lay(4,P,dx,dy,kt),m2*.85);
 float wet=1.-smoothstep(uHP.x+.05,uHP.x+.8+1.1*n2,vH);if(wet>.01){a=over(a,lay(2,P,dx,dy,kt),wet);a.c*=mix(1.,vH<uHP.x?.55:.72,wet);a.r=mix(a.r,.30,wet);gWt=wet;}
 col=a.c*(.70+.62*n1);bump=a.g*.9*near;gAO=mix(1.,a.o,near);gRo=mix(a.r*.92,.5,uStorm*.6);col*=1.-.32*uStorm;
 float cp=texture2D(tNoise,P/8.3).r;vec3 cn=mix(vec3(.024,.042,.011),vec3(.082,.112,.030),texture2D(tNoise,P/47.).g*.55+cp*.45)*(.45+1.1*cp);col=mix(col,cn,smoothstep(110.,420.,dist)*.92);
 col=mix(col,col*vec3(.70,.66,.62),clamp(gTr*.9+length(tg)*1.2,0.,.75));tg*=.7;
#endif
 col=mix(col,rc,gRock);diffuseColor.rgb=col;gAO=mix(gAO,rO,gRock);gRo=mix(gRo,.86,gRock);
 vec2 ng=g*(1.-.35*smoothstep(.7,1.4,slope))-(bump+tg*3.2*(1.-gIce*.85))*(1.-gRock);
 gN=normalize(vec3(-ng.x,1.,-ng.y));gN=normalize(mix(gN,rN,gRock));`;
  // light that spreads inside snow and thin sand, glitter, and shade between the stones
  const lit = `reflectedLight.directSpecular*=${[.8, .45, .30][W]};{float fs=mix(1.,texture2D(uTS,vWP.xz/4096.+.5).r,smoothstep(uSR*.95,uSR*1.5,distance(vWP.xz,uCenter.xz)));reflectedLight.directDiffuse*=fs;reflectedLight.directSpecular*=fs;gSunL*=fs;}
{reflectedLight.indirectDiffuse*=gAO${W === 2 ? '*vec3(1.05,1.04,.80)' : ''};reflectedLight.indirectSpecular*=gAO${W === 2 ? '*mix(vec3(.16,.20,.12),vec3(1.),max(max(gWt,uStorm*.6),uNight*.75))' : ''};reflectedLight.directDiffuse*=mix(1.,gAO,.35);float nl=dot(normalize((vec4(normal,0.)*viewMatrix).xyz),uSun);
reflectedLight.directDiffuse+=gSunL*diffuseColor.rgb*RECIPROCAL_PI*max(0.,(nl+.32)/1.32-max(nl,0.))*.55*gWr;${W === 0 ? 'reflectedLight.directSpecular+=gSunL*gSp*5.;' : ''}}`;
  return { pars, color, lit };
}
