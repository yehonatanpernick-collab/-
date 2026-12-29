// Terrain: one geomorphing clipmap mesh over real SRTM relief, layered limestone / terra-rossa / grass / litter / pebble ground. Streams & springs.
import { THREE, U, Q, W, S, N, HALF, GLSL, hook, vtx, fsMat, blit, clamp, lerp, smooth, tex, ground, hNear } from './core.js';

export async function loadImage(url) { const b = await (await fetch(url)).blob(); return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
/** vertical strip image -> texture array */
export async function strip(url, layers, srgb, size) {
  const im = await loadImage(url), w = size || im.width, c = new OffscreenCanvas(w, w), g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(w * w * 4 * layers), s = im.width;
  for (let i = 0; i < layers; i++) { g.drawImage(im, 0, i * s, s, s, 0, 0, w, w); d.set(g.getImageData(0, 0, w, w).data, i * w * w * 4); }
  const t = new THREE.DataArrayTexture(d, w, w, layers); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Q.key === 'low' ? 2 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; im.close(); return t;
}
const BASE = .36, LEVELS = 11;
export const T = { gD: { value: null }, gN: { value: null } };

export async function buildTerrain(scene) {
  const low = Q.key === 'low' ? 512 : 1024; [T.gD.value, T.gN.value] = await Promise.all([strip('assets/ground_d.webp', 5, true, low), strip('assets/ground_n.webp', 5, false, low)]);
  const n = Q.grid, h = n / 2, v = [], idx = []; let k = 0;                     // 4 private vertices per cell so whole cells can collapse
  for (let L = 0; L < LEVELS; L++) for (let z = -h; z < h; z++) for (let x = -h; x < h; x++) {
    if (L && x >= -h / 2 + 1 && x < h / 2 - 1 && z >= -h / 2 + 1 && z < h / 2 - 1) continue;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) v.push(x + a, L * 4 + a + b * 2, z + b);
    if ((x + z) & 1) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); else idx.push(k, k + 2, k + 3, k, k + 3, k + 1); k += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  const nrm = new Float32Array(v.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const m = hook(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), sh => {
    vtx(sh, /* glsl */`
#define GN ${n.toFixed(1)}
varying float vLv;
vec2 lvC(float s){return floor(uCam.xz/(2.*s))*2.*s;}`, /* glsl */`
 float L=floor(position.y/4.),cr=position.y-L*4.,s=${BASE}*exp2(L);vec2 gp=position.xz,c=lvC(s);vec2 cell=gp-vec2(mod(cr,2.),floor(cr/2.));
 bool dead=false; if(L>.5){vec2 o=floor((lvC(s*.5)-c)/s+.5); vec2 q=floor(cell-o+.5); dead=q.x>=-GN*.25&&q.x<GN*.25&&q.y>=-GN*.25&&q.y<GN*.25;}
 vec2 wp=c+gp*s; float dm=max(abs(wp.x-uCam.x),abs(wp.y-uCam.z))/(GN*.5*s); float mk=smoothstep(.74,.95,dm); if(max(abs(gp.x),abs(gp.y))>GN*.5-1.5)mk=1.;
 vec2 od=mod(gp,2.); wp-=od*s*mk; float y=hWorld(wp);
 if(L<4.5){vec4 mm=textureLod(tMask,wp/WS+.5,0.);y+=textureLod(tDet,wp/24.,0.).r*detAmp(mm)*(1.-smoothstep(60.,110.,distance(wp,uCam.xz)));}
 vLv=L; vec3 transformed=vec3(wp.x,y,wp.y); if(dead)transformed=vec3(0./0.);`);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n if(dead)gl_Position=vec4(2.,2.,2.,1.);').replace('transformed=vec3(0./0.)', 'transformed=vec3(0.)');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', /* glsl */`
uniform highp sampler2DArray gD,gN; varying float vLv; vec3 gNw; float gR,gAO;
vec3 LC[5]; vec3 LN[5];
void lay(int i,vec2 uv,vec2 uv2,float m){ vec3 c=texture(gD,vec3(uv,float(i))).rgb,n=texture(gN,vec3(uv,float(i))).rgb;
 #if ${Q.second}
 vec3 c2=texture(gD,vec3(uv2,float(i))).rgb,n2=texture(gN,vec3(uv2,float(i))).rgb; c=mix(c,c2,m);n=mix(n,n2,m);
 #endif
 LC[i]=c;LN[i]=n;}
void groundShade(vec3 p,inout vec4 col){
 vec2 w=p.xz; vec4 M=maskAt(w); float nk=nearK(w); float dist=distance(p,uCam); vec3 N0=nWorld(w); float d1=1.-smoothstep(50.,110.,dist);
 vec2 dg=texture2D(tDet,w/24.).gb*detAmp(M)*d1; N0=normalize(N0+vec3(-dg.x,0.,-dg.y));
 vec4 n1=texture2D(tNoise,w/310.),n2=texture2D(tNoise,w/47.+.37),n3=texture2D(tNoise,w/9.3); float slope=1.-N0.y;
 // outside the baked square: same ecology rules, evaluated on the fly
 vec4 f1=texture2D(tNoise,w/1450.+.2); vec2 gd=N0.xz/max(length(N0.xz),.05); float fCan=smoothstep(.42,.66,.46-gd.y*.24*smoothstep(.02,.2,slope*3.)+(f1.r-.5)*.8+(n1.g-.5)*.35)*smoothstep(.62,.4,abs(n2.r-.35));
 M=mix(vec4(fCan*.9,.1,.12+slope,f1.g),M,nk);
 float far=smoothstep(${(Q.far * .8).toFixed(1)},${(Q.far).toFixed(1)},dist); 
 float s=mix(1./2.3,1./9.7,smoothstep(14.,60.,dist)); vec2 uv=w*s,uv2=mat2(.8,.6,-.6,.8)*w*s*.41+.3; float mm=smoothstep(.35,.65,n3.g);
 vec3 an=abs(N0); vec2 ruv=an.y>.72+(.1*(n3.b-.5))?uv:(an.x>an.z?p.zy*s:p.xy*s);
 lay(0,ruv,ruv*.37+.2,mm);lay(1,uv,uv2,mm);lay(2,uv,uv2,mm);lay(3,uv*1.3,uv2*1.3,mm);lay(4,uv,uv2,mm);
 float rockK=clamp(M.b*1.55+(n3.r-.5)*.9*smoothstep(.02,.25,M.b)+smoothstep(.16,.34,slope)*.9-.22,0.,1.2);
 float grassK=clamp(.74+(n2.g-.5)*1.1-(n3.g-.5)*.4-M.r*.35,0.,1.)*mix(.72,1.,uGreen);
 float stream=smoothstep(.62,.9,M.g);
 float wt[5];wt[0]=rockK*1.25;wt[1]=.5;wt[2]=grassK;wt[3]=smoothstep(.18,.75,M.r)*1.15;wt[4]=stream*1.5*smoothstep(.3,.6,n2.r+.25);
 float mx=0.;for(int i=0;i<5;i++){wt[i]=wt[i]*(.55+LN[i].b*.9);mx=max(mx,wt[i]);} float tot=0.;for(int i=0;i<5;i++){wt[i]=max(0.,wt[i]-mx+.18);tot+=wt[i];}
 // limestone greys with lichen; soils redder upslope; seasonal grass
 float lich=smoothstep(.5,.8,n3.a*.5+n3.b*.6);vec3 r0=LC[0]*mix(vec3(.80,.79,.77),vec3(.62,.62,.60),lich*.8);r0=mix(r0,r0*vec3(1.1,.92,.72),smoothstep(.55,.8,n2.b)*.5);LC[0]=r0*.92;
 LC[1]=mix(vec3(dot(LC[1],vec3(.32,.58,.10))),LC[1],.58);LC[1]=mix(LC[1]*vec3(.98,.95,.92),LC[1]*vec3(1.12,1.14,1.16),smoothstep(.45,.75,n1.r))*1.02;
 float gl=dot(LC[2],vec3(.3,.6,.1));vec3 gg=mix(vec3(.30,.38,.10),vec3(.23,.32,.075),n2.b)*(gl/.12)*.36+.008,gs=mix(vec3(.62,.50,.27),vec3(.50,.39,.21),n2.b)*(gl/.12)*.42+.03; LC[2]=mix(gs,gg,clamp(uGreen*1.25-(n2.r)*.35+M.g*.45,0.,1.));
 LC[3]=mix(vec3(dot(LC[3],vec3(.35,.5,.15))),LC[3],.46)*vec3(2.0,1.82,1.6);
 vec3 c=vec3(0.),nt=vec3(0.);for(int i=0;i<5;i++){float a=wt[i]/tot;c+=LC[i]*a;nt+=vec3(LN[i].rg*2.-1.,LN[i].b)*a;}
 // distance: shrub & grass cover seen from afar, spring flower drifts
 float cov=smoothstep(35.,${(Q.shrub * 1.1).toFixed(1)},dist); vec3 garr=mix(mix(vec3(.30,.255,.135),vec3(.24,.20,.12),n2.g),mix(vec3(.105,.135,.038),vec3(.075,.10,.034),n2.g),clamp(uGreen*1.15+M.g*.3,0.,1.));
 float shr=smoothstep(.45,.62,n3.b*.6+n3.g*.5)*(1.-M.r); garr=mix(garr,vec3(.052,.062,.028),shr*.55); c=mix(c,mix(garr,LC[0]*.9,clamp(rockK*.9,0.,.75)),cov*.72);
 float fl=uBloom*smoothstep(.52,.74,n1.b*.35+n2.r*.75)*(1.-M.r)*(1.-rockK*.6)*smoothstep(12.,60.,dist); c=mix(c,mix(vec3(.42,.035,.03),vec3(.50,.38,.05),smoothstep(.45,.6,n1.g)),fl*.26*smoothstep(.4,.7,n3.a));
 // stones, tussocks and dwarf shrubs that are too small to model at range: fine grain so slopes never look painted
 float gd2=smoothstep(16.,70.,dist)*(1.-smoothstep(900.,1800.,dist)); vec4 h1=texture2D(tNoise,w/2.9),h2=texture2D(tNoise,w/1.13+.3); float g1=h1.g*.55+h2.r*.45,tus=smoothstep(.50,.60,g1)*(1.-smoothstep(.55,.95,rockK)),sto=smoothstep(.585,.64,h2.g*.6+h1.r*.4)*smoothstep(.05,.45,rockK+n2.a*.25);
 c*=mix(1.,.62+.76*g1,gd2); c=mix(c,mix(vec3(.050,.060,.026),vec3(.105,.105,.060),h2.b),tus*.55*gd2*(1.-M.r)); c=mix(c,LC[0]*1.25,sto*.7*gd2); c*=1.-.45*gd2*smoothstep(.50,.62,h1.b*.6+h2.a*.4)*smoothstep(.35,.9,rockK);
 // shade of trees beyond the shadow maps
 {vec2 so=uSun.xz/max(uSun.y,.22);float ts=max(maskAt(w+so*1.6).r,maskAt(w+so*4.2).r*.8);c*=1.-.52*smoothstep(.22,.75,ts)*smoothstep(95.,150.,dist)*nk*(1.-uCloud*.5);}
 // forest seen from beyond the billboard range / outside the square
 float fk=max(far,1.-nk); vec4 cl=texture2D(tNoise,w/62.),cb=texture2D(tNoise,w/23.); float canopy=clamp(M.r*1.25-(1.-cl.b)*.35,0.,1.)*fk; vec3 cc=mix(vec3(.036,.052,.018),vec3(.075,.085,.032),cb.b)*mix(vec3(1.25,1.0,.9),vec3(1.),uGreen); c=mix(c,cc,smoothstep(.12,.45,canopy)*.95);
 N0=normalize(N0+vec3(cb.r-.5,0.,cb.g-.5)*canopy*1.5);
 // damp banks / rain
 float wet=clamp(uWet*.75+stream*.6*uFlow,0.,1.); c*=mix(1.,.55,wet); 
 float ao=mix(1.,.62,smoothstep(.0,.8,M.r)*(1.-fk));
 nt.xy*=mix(1.15,.35,smoothstep(8.,80.,dist)); vec3 T1=normalize(cross(N0,vec3(0.,0.,1.))),B1=cross(T1,N0); gNw=normalize(T1*nt.x-B1*nt.y+N0);
 gR=mix(.94,.42,wet*smoothstep(.3,.7,1.-nt.z*.8)); gAO=ao*mix(.72,1.,nt.z); gCan=M.r; col.rgb=c*mix(.8,1.,nt.z);
 // cheap far tree shade: push the canopy mask along the sun direction
 vec2 so=uSun.xz/max(uSun.y,.18)*3.2; float ts=maskAt(w-so*.0+so).r; gAO*=1.; treeSh=mix(1.,1.-.80*smoothstep(.10,.5,ts),smoothstep(120.,200.,dist)*nk);
}
#include <clipping_planes_pars_fragment>`).replace('vec3 gNw;', 'vec3 gNw; float treeSh=1.,gCan;')
      .replace('#include <map_fragment>', 'groundShade(vWPos,diffuseColor);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(gNw,0.)).xyz);vec3 nonPerturbedNormal=normal;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO;reflectedLight.indirectDiffuse+=diffuseColor.rgb*uSunCol*vec3(.95,1.,.62)*max(uSun.y,0.)*gCan*.045;reflectedLight.indirectSpecular*=gAO*mix(.06,.35,uWet);reflectedLight.directSpecular*=mix(.08,1.,uWet);reflectedLight.directDiffuse*=treeSh*mix(1.,gAO,.25);');
  }, T);
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); mesh.name = 'terrain'; return mesh;
}

// ---------------------------------------------------------------- mountain shadows, marched on the GPU
let shRT, shMat;
export function bakeSunShadow(renderer) {
  if (!shRT) {
    shRT = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    shMat = fsMat(/* glsl */`void main(){vec2 p=(vUv-.5)*12000.;float h=hWorld(p)+1.5,s=1.;vec2 d=normalize(uSun.xz+1e-5);float t=uSun.y/max(length(uSun.xz),1e-3);float x=9.;
      for(int i=0;i<44;i++){float r=h+t*x-hWorld(p+d*x);s=min(s,.5+r/(x*.022));if(s<0.)break;x*=1.135;if(x>4500.)break;} gl_FragColor=vec4(smoothstep(0.,1.,s)*smoothstep(-.02,.03,uSun.y));}`, {}, true);
  }
  U.tSh.value = null; blit(renderer, shMat, shRT); U.tSh.value = shRT.texture;
}

// ---------------------------------------------------------------- water
/** Living water. Three kinds share one surface: 0 side channel (runs in winter rains), 1 the Sorek, 2 spring pool, 3 perennial brook draped in its bed.
 *  Each stream point carries b = perennial base flow (0-1) fed by the untapped springs upstream. */
const lvlMain = (b, f) => f < .25 ? -9 : Math.max(-.46, lerp(-.62, .42, f)), lvlTrib = f => lerp(-.9, .10, smooth(.90, 1.1, f)), wob = (s, k) => Math.sin(s * .41 + k) * .34 + Math.sin(s * .173 + k * 2.1) * .55 + Math.sin(s * 1.07 + k) * .10;
export function buildWater(scene) {
  const pos = [], uv = [], idx = [], fl = []; let k = 0; W.brook = []; W.stream = [];
  W.meta.streams.forEach((s, si) => {
    const P = s.p, main = s.k === 'sorek'; let acc = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let tx = a[0] - b[0], tz = a[1] - b[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; if (i) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      W.stream.push([P[i][0], P[i][1], P[i][2], main ? 1 : 0, P[i][3]]); const w = main ? 6.5 : 1.3; for (const q of [-1, -.4, .4, 1]) { pos.push(P[i][0] - tz * w * q, P[i][2], P[i][1] + tx * w * q); uv.push(q, acc); fl.push(tx, tz, main ? 1 : 0, P[i][3]); }
      if (i) { for (let j = 0; j < 3; j++) { const o = k + j; idx.push(o - 4, o, o - 3, o - 3, o, o + 1); } } k += 4;
    }
    // the perennial thread of water: half a metre wide, winding inside its bed
    const C = []; for (let i = 0; i < P.length - 1; i++) { if (P[i][3] < .03 && P[i + 1][3] < .03) continue; const A = P[i], B = P[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(L / .6)); for (let j = 0; j < n; j++) { const t = j / n; C.push([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[3], B[3], t)]); } }
    if (C.length < 8) return; let d = 0; const D = C.map((c, i) => { const a = C[Math.max(0, i - 3)], b = C[Math.min(C.length - 1, i + 3)]; let tx = a[0] - b[0], tz = a[1] - b[1]; const l = Math.hypot(tx, tz) || 1; if (i) d += Math.hypot(c[0] - C[i - 1][0], c[1] - C[i - 1][1]); const m = wob(d, si) * (main ? 1.8 : .9) * Math.min(1, (C.length - i) / 12); return [c[0] - tz / l * m, c[1] + tx / l * m, c[2], tx / l, tz / l, d]; });
    // free surface: never climbs downstream (index 0 is the lowest end), pools up behind stones
    const g = D.map(c => ground(c[0], c[1])), y = g.slice(); for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] - .02); for (let i = 1; i < y.length; i++) y[i] = Math.min(y[i] + (main ? .07 : .035), g[i] + (main ? .20 : .13)); let first = 1;
    D.forEach((c, i) => { const [x, z, b, tx, tz, s0] = c, hw = (main ? .40 + 1.3 * b : .16 + .34 * b) * (1 + .28 * Math.sin(s0 * .9 + si) + .22 * Math.sin(s0 * .37)) * Math.min(1, i / 14 + .25), st = Math.max(0, (y[Math.min(y.length - 1, i + 1)] - y[Math.max(0, i - 1)]) / 1.2); W.brook.push([x, z, hw, y[i], b]);
      for (const q of [-2.1, -1, 0, 1, 2.1]) { const X = x - tz * hw * q, Z = z + tx * hw * q, G = ground(X, Z); pos.push(X, Math.abs(q) > 1.5 ? Math.min(y[i], G + (main ? .03 : .012)) : Math.abs(q) > .5 ? Math.max(Math.min(y[i], G + (main ? .055 : .02)), Math.min(G + (main ? .045 : .006), y[i] + .05)) : y[i], Z); uv.push(q, s0); fl.push(tx, tz, 3.04 + Math.min(.88, st * 1.6), b); }
      if (!first) for (let j = 0; j < 4; j++) { const o = k + j; idx.push(o - 5, o, o - 4, o - 4, o, o + 1); } first = 0; k += 5; });
  });
  for (const s of W.meta.springs) { const c = k; pos.push(s.x, s.y, s.z); uv.push(0, 0); fl.push(.01, .01, 2, 1); k++; const n = 28, r = s.r * 1.25; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; pos.push(s.x + Math.cos(a) * r, s.y, s.z + Math.sin(a) * r); uv.push(0, 0); fl.push(.01, .01, 2, 1); idx.push(c, k + (i + 1) % n, k + i); } k += n; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFl', new THREE.Float32BufferAttribute(fl, 4)); g.setIndex(idx); g.computeVertexNormals();
  const m = hook(new THREE.MeshStandardMaterial({ color: 0x0b1208, roughness: .04, metalness: 0, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.25 }), sh => {
    vtx(sh, 'attribute vec4 aFl;varying vec4 vFl;varying vec2 vSt;', /* glsl */`
      vec3 transformed=position; float lvl=aFl.z>1.5?0.:aFl.z>.5?max(-.46,mix(-.62,.42,uFlow)):mix(-.9,.10,smoothstep(.90,1.1,uFlow)); transformed.y+=lvl; vFl=aFl;vSt=uv; if(aFl.z>2.5)transformed.y+=min(.35,.0012*max(0.,distance(position,uCam)-12.));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `varying vec4 vFl;varying vec2 vSt;float wAl,dep,kB;
      vec3 wN(vec2 p){float sp=vFl.z>2.5?.7+vFl.z*.12:vFl.z>1.5?1.:.45+.6*uFlow;vec2 d=vFl.xy*sp;float sc=kB>.5?.42:1.;vec2 u1=(p-d*uTime*.9)/(2.6*sc),u2=(p-d*uTime*1.5+3.1)/(1.1*sc);float ml=log2(max(length(dFdx(p)),length(dFdy(p)))*256.+1e-4);vec2 a=textureLod(tNoise,u1,max(3.2,ml-log2(2.6*sc))).ba+textureLod(tNoise,u2,max(3.2,ml-log2(1.1*sc))).gb;a=(a-1.)*1.5+1.;vec2 q=(a-1.)*(kB>.5?.16+.45*fract(vFl.z):vFl.z>1.5?.045:.12+.22*uFlow);return normalize(vec3(q.x,1.,q.y));}\n#include <clipping_planes_pars_fragment>`)
      .replace('#include <map_fragment>', /* glsl */`kB=step(2.5,vFl.z); dep=vWPos.y-groundH(vWPos.xz); float edge=1.; vec4 fn=kB>.5?mix(textureLod(tNoise,(vWPos.xz-vFl.xy*uTime*1.1)/2.3,3.4),textureLod(tNoise,(vWPos.zx-vFl.yx*uTime*.8)/3.9,3.4),.5):mix(texture2D(tNoise,(vWPos.xz-vFl.xy*uTime*1.1)/7.7),texture2D(tNoise,(vWPos.zx-vFl.yx*uTime*.8)/13.1),.5);
        if(kB>.5){ float rag=(textureLod(tNoise,vWPos.xz/1.9,3.2).b-.5)*1.6,q=abs(vSt.x)+rag*.7,on=smoothstep(.03,.10,vFl.w); float inW=1.-smoothstep(.72,1.02,q); edge=max(inW,(1.-smoothstep(.9,2.05,q))*.62)*on; if(edge<.02)discard; dep=.015+.085*inW*(1.-.35*q*q); wAl=inW; }
        else { if(vFl.z>.5&&vFl.z<1.5)edge=smoothstep(.22,.42,uFlow); if(dep<.004||edge<.01)discard; }  // at low flow only the perennial thread is left in the Sorek bed
        float foam=vFl.z>1.5&&kB<.5?0.:kB>.5?smoothstep(.52,.66,fn.b*.5+fn.g*.5)*smoothstep(.12,.55,fract(vFl.z))*wAl*.7:smoothstep(.62,.80,fn.b*.55+fn.g*.45+uFlow*.04)*(.4+.6*fn.a)*smoothstep(.0,.25,.45-dep)*min(uFlow,1.)*.5;
        vec3 mud=mix(vec3(.030,.042,.026),vec3(.12,.085,.05),uFlow*uWet*.9); if(kB>.5)mud=vec3(.030,.030,.018); diffuseColor.rgb=mix(mud,vec3(.70),foam);
        diffuseColor.a=kB>.5?mix(.45,.60,wAl)*edge+foam*.45:clamp((1.-exp(-dep*2.6))*.92+foam*.6,.0,1.)*smoothstep(0.,.05,dep)*edge;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kB>.5?mix(.55,.13,wAl):.04;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(wN(vWPos.xz),0.)).xyz);vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=1.-.97*smoothstep(.65,.95,uCloud);')
      .replace('#include <opaque_fragment>', 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);diffuseColor.a=max(diffuseColor.a,fr*.9*(kB>.5?wAl:smoothstep(0.,.05,dep)*edge));\n#include <opaque_fragment>');
  });
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -24;
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'water'; scene.add(mesh);
  const cs = 32, H = W.bcell = new Map(); W.brook.forEach((b, i) => { const c = Math.floor(b[0] / cs) + ',' + Math.floor(b[1] / cs); let a = H.get(c); a || H.set(c, a = []); a.push(i); });
  return mesh;
}
/** nearest perennial brook: [distance to the thread, point] */
export function brookAt(x, z) { let d = 1e9, p = null; const a = Math.floor(x / 32), c = Math.floor(z / 32); for (let i = a - 1; i <= a + 1; i++) for (let j = c - 1; j <= c + 1; j++) { const l = W.bcell.get(i + ',' + j); if (l) for (const q of l) { const b = W.brook[q], e = (b[0] - x) ** 2 + (b[1] - z) ** 2; if (e < d) { d = e; p = b; } } } return [Math.sqrt(d), p]; }
/** water depth under a point, or 0 */
export function waterAt(x, z) {
  for (const s of W.meta.springs) if (Math.hypot(x - s.x, z - s.z) < s.r * 1.3) { const d = s.y - ground(x, z); if (d > .02) return d; }
  const [bd, bp] = brookAt(x, z); if (bp && bp[4] > .07 && bd < bp[2] + .12) return .07;
  let best = 1e9, b = null; for (const p of W.stream) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; b = p; } }
  if (best > 60) return 0; const f = U.uFlow.value, l = b[3] ? lvlMain(b[4], f) : lvlTrib(f); const d = b[2] + l - ground(x, z); return d > .02 ? d : 0;
}
