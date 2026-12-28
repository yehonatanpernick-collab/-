// World: terrain, light, sky, forest, rocks, grass, snowfall, tracks in the snow.
import * as T from 'three';

export const SIZE = 4096, N = 1024, CELL = 4;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
const C = (r, g, b) => new T.Color(r, g, b);

// Every mountain has its own height map, light and forest.
export const BIOMES = {
  snow:  { min: -61.7219, max: 1272.4508, lake: null, trees: .10, treeline: 60, rocks: 1.0, grass: .35, sunAz: 2.35, sunEl: .30, sun: C(1.0, .80, .60), sunI: 5.2, zenith: C(.075, .19, .46), horizon: C(.62, .70, .82), glow: C(1.0, .62, .36), fog: .00016, fall: .006, cloud: .42, snowfall: .35, detail: 1.2, seed: 11 },
  tiger: { min: -8.686, max: 571.74, lake: -8.686, trees: 1.0, treeline: 210, rocks: .3, grass: .8, sunAz: .75, sunEl: .20, sun: C(1.0, .68, .42), sunI: 4.8, zenith: C(.10, .20, .42), horizon: C(.80, .70, .64), glow: C(1.0, .52, .24), fog: .00042, fall: .02, cloud: .5, snowfall: .55, detail: .8, seed: 22 },
  lynx:  { min: -.4718, max: 680.79, lake: -.4718, trees: .72, treeline: 230, rocks: .5, grass: .6, sunAz: 4.2, sunEl: .36, sun: C(1.0, .88, .74), sunI: 4.8, zenith: C(.10, .24, .52), horizon: C(.68, .77, .87), glow: C(1.0, .78, .55), fog: .00045, fall: .016, cloud: .6, snowfall: 1.0, detail: .9, seed: 33 },
  puma:  { min: -7.398, max: 1105.3, lake: -7.398, trees: .32, treeline: 130, rocks: .75, grass: 1.0, sunAz: 5.35, sunEl: .24, sun: C(1.0, .66, .38), sunI: 5.2, zenith: C(.085, .18, .44), horizon: C(.84, .68, .58), glow: C(1.0, .46, .20), fog: .00024, fall: .009, cloud: .38, snowfall: .18, detail: 1.0, seed: 44 },
  // deserts. desert: 1 stone desert with sandy wadis, 2 a sea of dunes
  caracal: { min: -2.803, max: 546.93, lake: null, desert: 1, sand: C(.66, .43, .25), trees: .15, treeline: 60, rocks: .8, grass: .55, sunAz: 1.2, sunEl: .27, sun: C(1.0, .74, .48), sunI: 5.0, zenith: C(.085, .20, .44), horizon: C(.80, .66, .53), glow: C(1.0, .56, .26), fog: .00022, fall: .010, cloud: .14, snowfall: 0, detail: .8, seed: 55 },
  leopard: { min: 1.8398, max: 682.8887, lake: null, desert: 1, sand: C(.70, .50, .33), trees: .20, treeline: 46, rocks: 1.0, grass: .4, sunAz: 4.4, sunEl: .30, sun: C(1.0, .70, .44), sunI: 5.0, zenith: C(.080, .19, .45), horizon: C(.82, .64, .54), glow: C(1.0, .50, .24), fog: .00024, fall: .010, cloud: .22, snowfall: 0, detail: .8, seed: 77 },
  cheetah: { min: -8.3451, max: 419.0587, lake: null, desert: 1, sand: C(.72, .53, .33), trees: .10, treeline: 40, rocks: .28, grass: .95, sunAz: .4, sunEl: .24, sun: C(1.0, .73, .46), sunI: 5.0, zenith: C(.090, .20, .43), horizon: C(.84, .70, .56), glow: C(1.0, .58, .28), fog: .00030, fall: .012, cloud: .30, snowfall: 0, detail: .5, seed: 88 },
  // rain forests: open rivers instead of ice, two kinds of trees and a green undergrowth
  jaguar:  { min: -3.4, max: 533.3415, lake: 0, jungle: 1, desert: 0, sand: C(.30, .33, .17), trees: .50, treeline: 420, rocks: .16, grass: .8, plants: .8, palms: .34, sunAz: 1.0, sunEl: .40, sun: C(1.0, .82, .58), sunI: 5.0, zenith: C(.095, .23, .47), horizon: C(.70, .74, .70), glow: C(1.0, .70, .40), fog: .00050, fall: .016, cloud: .50, snowfall: .10, detail: .7, seed: 101 },
  ocelot:  { min: -3.3934, max: 537.0472, lake: 0, jungle: 1, desert: 0, sand: C(.28, .33, .17), trees: .58, treeline: 460, rocks: .34, grass: .7, plants: 1, palms: .22, sunAz: 3.6, sunEl: .46, sun: C(1.0, .88, .68), sunI: 4.9, zenith: C(.10, .25, .50), horizon: C(.66, .75, .76), glow: C(.95, .74, .48), fog: .00075, fall: .014, cloud: .62, snowfall: .12, detail: .8, seed: 112 },
  clouded: { min: -3.3885, max: 546.3771, lake: 0, jungle: 1, desert: 0, sand: C(.30, .33, .18), trees: .52, treeline: 440, rocks: .5, grass: .75, plants: .9, palms: .12, sunAz: 5.2, sunEl: .36, sun: C(1.0, .78, .54), sunI: 4.9, zenith: C(.11, .22, .44), horizon: C(.76, .72, .68), glow: C(1.0, .62, .38), fog: .00085, fall: .013, cloud: .56, snowfall: .10, detail: .8, seed: 123 },
  sand:  { min: -17.379, max: 194.935, lake: null, desert: 2, sand: C(.74, .485, .27), trees: .035, treeline: 26, rocks: .05, grass: .8, sunAz: 2.6, sunEl: .25, sun: C(1.0, .72, .44), sunI: 5.0, zenith: C(.080, .19, .44), horizon: C(.84, .68, .52), glow: C(1.0, .54, .24), fog: .00026, fall: .012, cloud: .06, snowfall: 0, detail: .22, seed: 66 },
};

// what the hour does to the desert sky
export const DESERT = { noon: { horizon: C(.80, .76, .70), zenith: C(.075, .19, .48), glow: C(.60, .54, .42), sun: C(1.0, .95, .86) }, night: { horizon: C(.050, .060, .088) } };
// ... and to the damp air of the forest
export const JUNGLE = { noon: { horizon: C(.62, .74, .80), zenith: C(.075, .20, .48), el: .95 }, night: { horizon: C(.032, .058, .078), sunI: 1.4 } };
// The same mountain at another hour. Dawn is the light every mountain was designed for.
export const TIMES = {
  dawn: { name: 'זריחה', sight: 1 },
  noon: { name: 'צהריים', sight: 1.05, el: .78, sun: C(1.0, .955, .89), sunI: 4.3, expo: .86, zenith: C(.060, .175, .50), horizon: C(.56, .71, .90), glow: C(.55, .52, .46), cloud: .9 },
  night: { name: 'לילה', sight: .72, el: .52, sun: C(.62, .78, 1.0), sunI: 1.25, lum: .24, zenith: C(.0085, .019, .050), horizon: C(.034, .062, .115), glow: C(.045, .062, .095), cloud: .62, night: 1, expo: 2.6 },
};
// ---------- uniforms shared by every material ----------
export const U = {
  uTime: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: C(1, 1, 1) }, uZen: { value: C(0, 0, 0) }, uHor: { value: C(1, 1, 1) }, uGlow: { value: C(1, 1, 1) },
  uFog: { value: new T.Vector4(.0003, .01, 0, 0) }, uLM: { value: null }, uCloud: { value: .5 }, uWind: { value: new T.Vector2(1, 0) }, uCenter: { value: new T.Vector3() }, uSense: { value: 0 },
  tNoise: { value: null }, uDrift: { value: new T.Vector2() }, uStorm: { value: 0 }, uNight: { value: 0 }, uSand: { value: 0 }, uSandC: { value: C(1, 1, 1) }, uJun: { value: 0 }, uFall: { value: 0 },
};
const COMMON = /* glsl */`
uniform float uTime,uFall,uCloud,uSense,uStorm,uNight,uSand,uJun;uniform vec2 uDrift;uniform vec3 uSandC,uSun,uSunCol,uZen,uHor,uGlow,uCenter;uniform vec4 uFog;uniform sampler2D uLM,tNoise;uniform vec2 uWind;
`;
const FOG = /* glsl */`
vec3 hazeColor(vec3 v){float m=max(dot(v,uSun),0.);return mix(uHor,uZen*2.2+uHor*.13,.30*(1.-uStorm))*.86+uGlow*(.75*pow(m,8.)+.10*pow(m,2.));}
vec3 applyFog(vec3 c,vec3 wp){vec3 d=wp-cameraPosition;float L=length(d);vec3 v=d/L;float b=uFog.y,dy=d.y*b;float t=abs(dy)>1e-3?(1.-exp(-dy))/dy:1.;
 float od=uFog.x*L*exp(-max(cameraPosition.y-uFog.z,-20.)*b)*t+L*.000055;float f=1.-exp(-od);return mix(c,hazeColor(v),f);}
vec2 lightMap(vec3 wp){return texture2D(uLM,wp.xz/4096.+.5).rg;}
`;
// Adds haze, terrain-cast shadow and optional extra code to a built-in material.
export function patch(mat, o = {}) {
  mat.fog = false;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON + 'varying vec3 vWP;\n' + (o.vPars || ''))
      .replace('#include <fog_vertex>', `{vec4 wq=vec4(transformed,1.);
#ifdef USE_INSTANCING
wq=instanceMatrix*wq;
#endif
vWP=(modelMatrix*wq).xyz;}` + (o.vEnd || ''));
    if (o.vNormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vNormal);
    if (o.vBegin) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vBegin);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON + 'varying vec3 vWP;\nfloat qlod(sampler2D s,vec2 uv){vec2 z=vec2(textureSize(s,0)),a=dFdx(uv)*z,b=dFdy(uv)*z;return .5*log2(max(max(dot(a,a),dot(b,b)),1e-6));}\n' + FOG + (o.fPars || ''))
      .replace('#include <lights_fragment_begin>', 'vec2 gLM=lightMap(vWP);\n' + T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=gLM.r;'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.35,1.,gLM.g)*mix(vec3(1.),vec3(1.60,1.18,.80),uStorm*(1.-min(uSand,1.)));reflectedLight.indirectSpecular*=gLM.g*gLM.g;' + (o.fLit || ''))
      .replace('#include <tonemapping_fragment>', (o.fOut || '') + 'gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWP);');
    if (o.fColor) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', o.noMap ? o.fColor : '#include <map_fragment>\n' + o.fColor);
    if (o.fNormal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
    if (o.fRough) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.fRough);
  };
  const key = o.key || 'std'; mat.customProgramCacheKey = () => key;
  return mat;
}

// ---------- sky ----------
const SKY_FRAG = /* glsl */`
varying vec3 vDir;uniform float uDisc;${COMMON}
float n2(vec2 p){return texture2D(tNoise,p/64.).r;}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=w*n2(p);p=mat2(1.62,1.18,-1.18,1.62)*p+7.3;w*=.5;}return a;}
void main(){vec3 v=normalize(vDir);float y=max(v.y,0.),m=max(dot(v,uSun),0.);
 vec3 c=mix(uHor,uZen,1.-exp(-y*3.6));c+=uGlow*(.55*pow(m,5.)*exp(-y*2.2)+.35*pow(m,48.)+1.6*pow(m,700.));
 if(v.y>.015){vec2 p=v.xz/(v.y+.10)*1.35+uDrift*.004;float d=fbm(p*1.2);float cov=smoothstep(.62-uCloud*.32,.86-uCloud*.22,d);
  float l=fbm(p*1.2+normalize(uSun.xz+1e-4)*.16);float lit=clamp((d-l)*3.2+.55,0.,1.);
  vec3 cc=mix(mix(uZen,uHor,.62)*.85,uSunCol*1.12+uHor*.22,lit*.8+.12*pow(m,3.))+uGlow*pow(m,7.)*1.3*(1.-cov*.6);
  float ci=smoothstep(.45,.8,fbm(p*vec2(.35,1.7)+31.))*.28;c=mix(c,uHor*1.12+uGlow*pow(m,4.)*.5,ci*smoothstep(.02,.3,v.y));
  c=mix(c,cc,cov*smoothstep(.015,.16,v.y)*.92);}
 if(uNight>0.&&v.y>.0){
  // stars, the Milky Way and slow curtains of northern light
  float cl=1.-smoothstep(.0,.25,max(c.b-uHor.b*1.2,0.));vec3 a=abs(v);vec2 q=a.y>a.x&&a.y>a.z?v.xz/a.y:a.x>a.z?v.yz/a.x+3.7:v.xy/a.z+7.1;q*=95.;vec2 id=floor(q),f=fract(q)-.5;float r=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5),r2=fract(r*917.3);
  float st=step(.90,r)*smoothstep(.16*(.5+r2),.0,length(f-(vec2(r2,fract(r2*37.))-.5)*.6))*(.25+1.6*r2*r2*r2)*(.8+.2*sin(uTime*(1.+r2*3.)+r*90.));
  float mw=exp(-pow(dot(v,normalize(vec3(.55,.42,-.72)))*3.4,2.))*fbm(v.xz*5.+v.y*3.);
  vec2 ap=v.xz/(v.y+.28);float az=0.;vec3 au=vec3(0.);for(int i=0;i<3;i++){float k=float(i);float w=n2(ap*vec2(2.2,1.1)+vec2(k*9.1,uTime*.012))*2.-1.;float d=ap.y*.9+ap.x*.35*(k-1.)+w*1.15-.55+k*.75;float b=exp(-d*d*22.)*smoothstep(.25,.75,n2(ap*vec2(9.,.7)+vec2(uTime*.05,k*3.)))*(.55+.45*n2(ap*vec2(26.,.5)+uTime*.09));au+=b*mix(vec3(.05,.62,.34),vec3(.24,.16,.55),smoothstep(.30,.85,v.y+.08*k));}
  c+=(st*vec3(.8,.9,1.)+mw*vec3(.030,.036,.055))*smoothstep(.02,.2,v.y)*cl*uDisc+au*.30*smoothstep(.04,.24,v.y)*(1.-uStorm)*(1.-min(uSand,1.));
  float md=dot(v,uSun);c+=uDisc*smoothstep(.99965,.99974,md)*vec3(1.5,1.6,1.75)*(.72+.5*n2(v.xz*900.));}
 c+=uSunCol*uDisc*(1.-uNight)*(1.-uStorm)*smoothstep(.99990,.99996,dot(v,uSun))*60.;
 c=mix(c,uHor*.86+uGlow*(.75*pow(m,8.)+.10*pow(m,2.)),uStorm*.92);
 if(v.y<0.){vec3 g=uHor*.55+uSunCol*max(uSun.y,0.)*.55;g*=mix(vec3(1.),uSandC*1.15,min(uSand,1.));c=mix(uHor,g,smoothstep(0.,-.12,v.y));}
 gl_FragColor=vec4(c,1.);}`;
export function makeSky() {
  const u = { ...U, uDisc: { value: 1 } };
  const m = new T.Mesh(new T.SphereGeometry(1, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;gl_Position.z*=.999999;}', fragmentShader: SKY_FRAG }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}

// ---------- terrain ----------
const HGLSL = /* glsl */`
uniform sampler2D tH,tD,tG,tDG;uniform vec3 uHP; // lake, detail, -
vec4 bw(float t){float t2=t*t,t3=t2*t;return vec4(1.-3.*t+3.*t2-t3,4.-6.*t2+3.*t3,1.+3.*t+3.*t2-3.*t3,t3)/6.;}
float baseH(vec2 p){vec2 q=p/4.+512.;vec2 i=floor(q),f=q-i;vec4 a=bw(f.x),b=bw(f.y);float s=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=texelFetch(tH,clamp(ivec2(i)+ivec2(x-1,y-1),ivec2(0),ivec2(1023)),0).r*a[x]*b[y];return s;}
float detH(vec2 p){vec2 q=p*4.;vec2 i=floor(q),f=q-i;ivec2 a=ivec2(i)&255,b=(a+1)&255;return mix(mix(texelFetch(tD,a,0).r,texelFetch(tD,ivec2(b.x,a.y),0).r,f.x),mix(texelFetch(tD,ivec2(a.x,b.y),0).r,texelFetch(tD,b,0).r,f.x),f.y);}
`;
export class Terrain {
  constructor(q) {
    this.q = q; this.group = new T.Group();
    // periodic detail relief, 64 m tile, 25 cm cells
    const r = rng(77), D = this.D = new Float32Array(65536);
    for (const [n, a] of [[4, .55], [8, .34], [16, .2], [32, .1], [64, .035]]) {
      const g = Float32Array.from({ length: n * n }, () => r() * 2 - 1);
      for (let y = 0; y < 256; y++)for (let x = 0; x < 256; x++) {
        const u = x / 256 * n, v = y / 256 * n, i = u | 0, j = v | 0; let fx = u - i, fy = v - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const i1 = (i + 1) % n, j1 = (j + 1) % n;
        D[y * 256 + x] += a * lerp(lerp(g[j * n + i], g[j * n + i1], fx), lerp(g[j1 * n + i], g[j1 * n + i1], fx), fy);
      }
    }
    const tex = (d, w, f, ty, filt, wrap) => { const t = new T.DataTexture(d, w, w, f, ty); t.minFilter = t.magFilter = filt; t.wrapS = t.wrapT = wrap; t.needsUpdate = true; return t; };
    this.tD = tex(D, 256, T.RedFormat, T.FloatType, T.NearestFilter, T.RepeatWrapping);
    const dg = new Uint16Array(65536 * 4), hf = T.DataUtils.toHalfFloat;
    for (let y = 0; y < 256; y++)for (let x = 0; x < 256; x++) { const i = y * 256 + x; dg[i * 4] = hf((D[y * 256 + (x + 1 & 255)] - D[y * 256 + (x - 1 & 255)]) * 2); dg[i * 4 + 1] = hf((D[(y + 1 & 255) * 256 + x] - D[(y - 1 & 255) * 256 + x]) * 2); }
    this.tDG = tex(dg, 256, T.RGBAFormat, T.HalfFloatType, T.LinearFilter, T.RepeatWrapping); this.tDG.generateMipmaps = true; this.tDG.minFilter = T.LinearMipmapLinearFilter;
    this.u = { tH: { value: null }, tD: { value: this.tD }, tG: { value: null }, tDG: { value: this.tDG }, uHP: { value: new T.Vector3() }, tSnowN: { value: null }, tRock: { value: null }, tRockN: { value: null }, tTrail: { value: null }, uTrail: { value: new T.Vector2() }, tLit: { value: null } }; this.pool();
  }
  async load(name, b, tx) {
    this.b = b; const blob = await (await fetch(`assets/h_${name}.png`)).blob();
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0); const px = cx.getImageData(0, 0, N, N).data;
    const H = this.H = new Float32Array(N * N), F = this.flow = new Uint8Array(N * N), s = (b.max - b.min) / 65535;
    for (let i = 0; i < N * N; i++) { H[i] = b.min + ((px[i * 4] << 8) | px[i * 4 + 1]) * s; F[i] = px[i * 4 + 2]; }
    if (b.desert !== 2) this.carve(b.seed);
    const G = this.G = new Float32Array(N * N * 2), hg = new Uint16Array(N * N * 4), hf = T.DataUtils.toHalfFloat, at = (x, y) => H[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
    for (let y = 0; y < N; y++)for (let x = 0; x < N; x++) {
      const i = y * N + x, gx = ((at(x + 1, y - 1) - at(x - 1, y - 1)) + 4 * (at(x + 1, y) - at(x - 1, y)) + (at(x + 1, y + 1) - at(x - 1, y + 1))) / 48, gy = ((at(x - 1, y + 1) - at(x - 1, y - 1)) + 4 * (at(x, y + 1) - at(x, y - 1)) + (at(x + 1, y + 1) - at(x + 1, y - 1))) / 48;
      G[i * 2] = gx; G[i * 2 + 1] = gy; hg[i * 4] = hf(gx); hg[i * 4 + 1] = hf(gy); hg[i * 4 + 2] = hf(F[i] / 255); hg[i * 4 + 3] = hf(H[i]);
    }
    for (const k of ['tH', 'tG']) this.u[k].value?.dispose();
    const t = new T.DataTexture(H, N, N, T.RedFormat, T.FloatType); t.needsUpdate = true; this.u.tH.value = t;
    const g = new T.DataTexture(hg, N, N, T.RGBAFormat, T.HalfFloatType); g.minFilter = T.LinearMipmapLinearFilter; g.magFilter = T.LinearFilter; g.generateMipmaps = true; g.anisotropy = 8; g.needsUpdate = true; this.u.tG.value = g;
    this.lake = b.lake; this.u.uHP.value.set(b.lake === null ? -9999 : b.lake, b.detail, 0);
    this.wet = !!b.jungle; this.water.visible = this.wet; this.water.position.y = b.lake || 0; this.u.tLit.value = tx.litter || tx.rock; this.u.tSnowN.value = tx.snow_n; this.u.tRock.value = tx.rock; this.u.tRockN.value = tx.rock_n;
    if (!this.group.children.length) this.build();
  }
  // steep faces get gullies, buttresses and ledges; meadows stay untouched
  carve(seed) {
    const H = this.H, r = rng(seed * 31 + 5), S = 256, R = Float32Array.from({ length: S * S }, r), nz = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = i & 255, b = j & 255, c = a + 1 & 255, d = b + 1 & 255; return lerp(lerp(R[b * S + a], R[b * S + c], f), lerp(R[d * S + a], R[d * S + c], f), g); };
    const O = Float32Array.from(H); for (let y = 1; y < N - 1; y++)for (let x = 1; x < N - 1; x++) {
      const i = y * N + x, sl = Math.hypot(O[i + 1] - O[i - 1], O[i + N] - O[i - N]) / (2 * CELL), m = smooth(.55, 1.25, sl); if (m <= 0) continue;
      const wx = x + nz(x * .06, y * .06) * 9, wy = y + nz(x * .06 + 40, y * .06 + 9) * 9; let v = 0; for (const [f, a] of [[.045, 20], [.1, 11], [.21, 5.5], [.43, 2.4]]) { const n = 1 - Math.abs(2 * nz(wx * f, wy * f) - 1); v += (n * n - .33) * a; }
      const t = (O[i] + nz(x * .05, y * .05) * 34) / 17, u = t - Math.floor(t), ledge = (smooth(.12, .88, u) - u) * 15; H[i] = O[i] + m * (v + ledge * smooth(.6, 1, sl));
    }
  }
  base(x, z) {
    const q = x / CELL + 512, w = z / CELL + 512, i = Math.floor(q), j = Math.floor(w), f = q - i, g = w - j, H = this.H; let s = 0;
    const W = t => { const a = t * t, b = a * t; return [(1 - 3 * t + 3 * a - b) / 6, (4 - 6 * a + 3 * b) / 6, (1 + 3 * t + 3 * a - 3 * b) / 6, b / 6]; }, a = W(f), b = W(g);
    for (let y = 0; y < 4; y++) { const yy = clamp(j + y - 1, 0, N - 1) * N; for (let k = 0; k < 4; k++)s += H[yy + clamp(i + k - 1, 0, N - 1)] * a[k] * b[y]; } return s;
  }
  height(x, z) {
    const h = this.base(x, z), q = x * 4, w = z * 4, i = Math.floor(q), j = Math.floor(w), f = q - i, g = w - j, a = i & 255, b = j & 255, c = a + 1 & 255, d = b + 1 & 255, D = this.D;
    const n = lerp(lerp(D[b * 256 + a], D[b * 256 + c], f), lerp(D[d * 256 + a], D[d * 256 + c], f), g);
    return h + n * .42 * this.b.detail * (this.lake === null ? 1 : smooth(this.lake + .02, this.lake + 1.6, h));
  }
  grad(x, z, e = .6) { return [(this.height(x + e, z) - this.height(x - e, z)) / (2 * e), (this.height(x, z + e) - this.height(x, z - e)) / (2 * e)]; }
  slope(x, z) { const i = clamp(Math.round(z / CELL + 512), 0, N - 1) * N + clamp(Math.round(x / CELL + 512), 0, N - 1); return Math.hypot(this.G[i * 2], this.G[i * 2 + 1]); }
  onIce(x, z) { return !this.wet && this.lake !== null && this.base(x, z) < this.lake + .05; }

  // where a swimmer floats: the ground, or its body height below the surface
  float(x, z, d) { const h = this.height(x, z); return this.wet ? Math.max(h, this.lake - d) : h; }
  // open water: how deep it is, and which places walking animals keep away from
  depth(x, z) { return this.wet ? this.lake - this.height(x, z) : -9; }
  avoid(x, z) { return this.wet ? this.base(x, z) < this.lake + .1 : this.onIce(x, z); }
  // nobody walks into deep water: slide back along the bank to where the bottom is within reach
  ford(p, max) { let hit = 0; if (this.wet) for (let i = 0; i < 4; i++) { const d = this.lake - this.base(p.x, p.z) - max; if (d <= 0) break; const e = 2, gx = (this.base(p.x + e, p.z) - this.base(p.x - e, p.z)) / (2 * e), gz = (this.base(p.x, p.z + e) - this.base(p.x, p.z - e)) / (2 * e), g = gx * gx + gz * gz; if (g < 1e-6) break; const k = Math.min(d / g, 1.2 / Math.sqrt(g)); p.x += gx * k; p.z += gz * k; hit = 1; } return hit; }
  pool() {
    this.rip = { value: new T.Vector4() };
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, tG: this.u.tG, tSnowN: this.u.tSnowN, uHP: this.u.uHP, uRip: this.rip }, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: COMMON + FOG + /* glsl */`uniform sampler2D tG,tSnowN;uniform vec3 uHP;uniform vec4 uRip;varying vec3 vW;
void main(){vec2 P=vW.xz;float dep=uHP.x-texture2D(tG,(P/4.+512.5)/1024.).a;if(dep<-.4)discard;vec2 lm=lightMap(vW);vec3 V=cameraPosition-vW;float D=length(V);V/=D;
 vec2 w1=texture2D(tSnowN,P/7.3+vec2(uTime*.010,uTime*.016)).xy,w2=texture2D(tSnowN,mat2(.8,.6,-.6,.8)*P/2.9-vec2(uTime*.021,-uTime*.012)).xy,w3=texture2D(tSnowN,P.yx/23.+uTime*.006).xy;
 vec2 n=(w1+w2*(.6+uStorm)+w3-(2.6+uStorm)*.5)*(.17+.16*uStorm);vec2 q=P-uRip.xy;float d=length(q)+.001;n+=q/d*sin(d*17.-uTime*8.)*exp(-d*1.1)*uRip.z*.30;
 vec3 N=normalize(vec3(-n.x,1.,-n.y));float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);
 vec3 sk=mix(uHor,uZen,1.-exp(-R.y*3.6))+uGlow*.35*pow(max(dot(R,uSun),0.),6.);
 float az=atan(R.x,R.z);float wall=1.-smoothstep(.10,.34,R.y+(texture2D(tNoise,vec2(az*1.9,.3)).r-.5)*.42+(texture2D(tNoise,vec2(az*9.,.7)).g-.5)*.14);
 vec3 amb=uHor*.55+uSunCol*(.25+1.1*max(uSun.y,0.)*lm.r);sk=mix(sk,amb*vec3(.040,.066,.022)*2.2,wall*.85);
 sk+=uSunCol*lm.r*(1.-uStorm)*7.*pow(max(dot(R,uSun),0.),420.);
 vec3 body=amb*mix(vec3(.105,.092,.045),vec3(.040,.052,.026),1.-exp(-max(dep,0.)*.9));float a=1.-exp(-max(dep,0.)*1.9);
 float al=1.-(1.-a)*(1.-F);vec3 c=(body*a*(1.-F)+sk*F)/max(al,.02);al*=smoothstep(-.02,.10,dep);gl_FragColor=vec4(applyFog(c,vW),al);}` });
    this.water = new T.Mesh(new T.PlaneGeometry(7000, 7000, 24, 24).rotateX(-Math.PI / 2), m); this.water.frustumCulled = false; this.water.visible = false; this.water.renderOrder = 12;
  }
  // sun visibility (R) and sky visibility (G) for the whole mountain, swept along the sun direction
  light(sun, trees) {
    const H = this.H, S = new Float32Array(N * N).fill(-1e9), out = new Uint8Array(N * N * 4), ax = Math.abs(sun.x) > Math.abs(sun.z), hl = Math.hypot(sun.x, sun.z);
    const maj = ax ? sun.x : sun.z, min = ax ? sun.z : sun.x, sg = Math.sign(maj), sl = min / Math.abs(maj), drop = CELL * Math.hypot(1, sl) * sun.y / hl;
    const id = (a, b) => ax ? b * N + a : a * N + b;
    for (let k = 1; k < N; k++) { const a = sg > 0 ? N - 1 - k : k, p = a + sg; for (let b = 0; b < N; b++) { const w = clamp(b + sl, 0, N - 1.001), i = w | 0, f = w - i, u = id(p, i), v = id(p, Math.min(i + 1, N - 1)); S[id(a, b)] = Math.max(lerp(H[u], H[v], f), lerp(S[u], S[v], f)) - drop; } }
    // broad blur for ambient occlusion
    let A = Float32Array.from(H), B = new Float32Array(N * N); const rad = 9;
    for (const h of [1, 0]) { for (let y = 0; y < N; y++) { let s = 0; const g = (x) => h ? A[y * N + clamp(x, 0, N - 1)] : A[clamp(x, 0, N - 1) * N + y]; for (let x = -rad; x <= rad; x++)s += g(x); for (let x = 0; x < N; x++) { B[h ? y * N + x : x * N + y] = s / (2 * rad + 1); s += g(x + rad + 1) - g(x - rad); } } [A, B] = [B, A]; }
    for (let i = 0; i < N * N; i++) { out[i * 4] = 255 * smooth(-3.5, 2.5, H[i] - S[i]); out[i * 4 + 1] = 255 * clamp(1 - (A[i] - H[i]) / 42, .25, 1); }
    for (const t of trees) { const i = Math.round(t.x / CELL + 512), j = Math.round(t.z / CELL + 512); if (i < 1 || j < 1 || i > N - 2 || j > N - 2) continue; for (const [a, b, w] of [[0, 0, .72], [1, 0, .9], [-1, 0, .9], [0, 1, .9], [0, -1, .9]]) { const e = ((j + b) * N + i + a) * 4 + 1; out[e] = this.wet ? Math.max(out[e] * w, Math.min(out[e], 165)) : out[e] * w; } }
    // soft penumbra on broken cliffs, where a 4 m grid would cut hard bright strips
    { const G = this.G, R = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) R[i] = out[i * 4]; for (let y = 3; y < N - 3; y++)for (let x = 3; x < N - 3; x++) { const i = y * N + x; if (Math.abs(G[i * 2]) + Math.abs(G[i * 2 + 1]) < .7) continue; let s = 0; for (let b = -3; b < 4; b++)for (let a = -3; a < 4; a++) s += R[i + b * N + a]; s /= 49; out[i * 4] = s * smooth(20, 150, s); } }
    const t = new T.DataTexture(out, N, N, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; U.uLM.value?.dispose(); U.uLM.value = t; this.LM = out;
  }
  sunAt(x, z) { const i = clamp(Math.round(z / CELL + 512), 0, N - 1) * N + clamp(Math.round(x / CELL + 512), 0, N - 1); return this.LM[i * 4] / 255; }

  rebuild() { for (const m of this.levels) { this.group.remove(m); m.material.dispose(); } this.levels[0].geometry.dispose(); this.build(); }
  build() {
    const M = this.q.grid, c0 = .25, L = 8, geo = new T.BufferGeometry(), p = [], ix = [];
    for (let y = 0; y <= M; y++)for (let x = 0; x <= M; x++)p.push(x - M / 2, 0, y - M / 2);
    for (let y = 0; y < M; y++)for (let x = 0; x < M; x++) { const a = y * (M + 1) + x, b = a + 1, c = a + M + 1, d = c + 1; if ((x + y) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(ix); this.levels = [];
    for (let k = 0; k < L; k++) {
      const u = { uL: { value: new T.Vector4() }, uHole: { value: new T.Vector4(1, 1, -1, -1) }, uM: { value: M / 2 }, uFar: { value: k > 3 ? 1 : k === 3 ? .5 : 0 } };
      const mat = patch(new T.MeshStandardMaterial({ roughness: .9, metalness: 0 }), {
        key: 'terrain', uniforms: { ...this.u, ...u },
        vPars: HGLSL + 'uniform vec4 uL;uniform float uM;uniform float uFar;varying float vH;',
        vBegin: `vec2 gp=position.xz;float mo=smoothstep(.70,.94,max(abs(gp.x),abs(gp.y))/uM);vec2 od=gp-floor(gp*.5)*2.;vec2 wp=uL.xy+(gp-od*mo)*uL.z;
 float hb=baseH(wp);float k=uHP.x<-999.?1.:smoothstep(uHP.x+.02,uHP.x+1.6,hb);transformed=vec3(wp.x,hb+detH(wp)*.42*uHP.y*k*(1.-uFar*(uFar>.9?1.:2.*mo)),wp.y);vH=hb;`,
        fPars: `uniform sampler2D tLit,tG,tDG,tSnowN,tRock,tRockN,tTrail;uniform vec3 uHP;uniform vec4 uHole;uniform vec2 uTrail;varying float vH;vec3 gN;float gRock,gIce,gTr,gSp,gRo;
 float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 vec3 gX,gY;
 vec3 tri(sampler2D t,vec3 p,vec3 w,float s){vec3 a=gX*s,b=gY*s;return textureGrad(t,p.zy,a.zy,b.zy).rgb*w.x+textureGrad(t,p.xz,a.xz,b.xz).rgb*w.y+textureGrad(t,p.xy,a.xy,b.xy).rgb*w.z;}
 // bump direction in world space (xyz) and surface height (w)
 vec4 triN(vec3 p,vec3 w,vec3 x,vec3 y){vec3 a=textureGrad(tRockN,p.zy,x.zy,y.zy).rgb,b=textureGrad(tRockN,p.xz,x.xz,y.xz).rgb,c=textureGrad(tRockN,p.xy,x.xy,y.xy).rgb;a.xy=a.xy*2.-1.;b.xy=b.xy*2.-1.;c.xy=c.xy*2.-1.;return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.z*w.x+b.z*w.y+c.z*w.z);}`,
        noMap: true,
        fColor: /* glsl */`
 if(vWP.x>uHole.x&&vWP.x<uHole.z&&vWP.z>uHole.y&&vWP.z<uHole.w)discard;
 vec2 P=vWP.xz;float dist=length(vWP-cameraPosition);vec4 G=texture2D(tG,(P/4.+512.5)/1024.);vec2 g=G.rg;
 float shore=uHP.x<-999.?1.:smoothstep(uHP.x+.02,uHP.x+1.6,vH);gIce=uHP.x<-999.?0.:(1.-smoothstep(uHP.x+.01,uHP.x+.12,vH))*(1.-uJun);
 vec2 dg=texture2D(tDG,(P*4.+.5)/256.).rg*.42*uHP.y*shore;float nf=1.-smoothstep(120.,500.,dist);
 float slope=length(g);float n1=texture2D(tNoise,P/90.).r,n2=texture2D(tNoise,P/13.).g,n3=texture2D(tNoise,P/410.+.3).r;
 gRock=smoothstep(.62,.98,slope+(n1-.5)*.75+(n2-.5)*.42+(n3-.5)*.5-G.b*.22-uJun*.42);
 float sd=min(uSand,1.),erg=max(uSand-1.,0.);gRock*=1.-erg;
 g+=dg*mix(.25,1.,nf);
 // soft, wind-packed snow
 vec2 s1=texture2D(tSnowN,P/2.7).xy*2.-1.,s2=texture2D(tSnowN,mat2(.8,.6,-.6,.8)*P/9.3).xy*2.-1.;
 vec2 sn=s1*.42*(1.-smoothstep(25.,110.,dist))+s2*.55*(1.-smoothstep(90.,420.,dist));
 // ridges the wind has carved into the crust, in drifting patches
 float rip=smoothstep(.40,.68,n1*.55+n2*.45)*(1.-smoothstep(30.,120.,dist));if(rip>0.){vec2 wq=mat2(.86,.51,-.51,.86)*P;vec2 r0=texture2D(tSnowN,wq*vec2(1./2.1,1./11.)).xy*2.-1.;sn+=(r0*vec2(1.9,.5))*mat2(.86,.51,-.51,.86)*rip;}
 // desert: the wind writes ripples across every open stretch of sand
 float rp=0.,rh=0.;if(sd>0.){float far=length(fwidth(P));const vec2 rd=vec2(.80,.60);float wb=(texture2D(tNoise,P/37.).r-.5)*13.+(texture2D(tNoise,P/6.1).g-.5)*4.;
 float a=dot(P,rd)*31.+wb*2.2,b=dot(P,rd)*7.3+wb*.9;rp=(1.-uJun)*mix(smoothstep(.38,.62,n1*.5+n2*.5),1.,erg)*(1.-smoothstep(.34,.50,slope));float k1=rp*(1.-smoothstep(.03,.085,far)),k2=rp*(1.-smoothstep(.13,.36,far));
 sn=sn*.32*(1.-.5*erg)-rd*(cos(a+.6*sin(a))*.30*k1+cos(b)*.12*k2);rh=sin(a+.6*sin(a))*k1;}
 vec3 N0=normalize(vec3(-g.x,1.,-g.y)),w=pow(abs(N0),vec3(5.));w/=w.x+w.y+w.z;
 gX=dFdx(vWP);gY=dFdy(vWP);vec3 rN=N0,rc=vec3(0.);
 if(gRock>0.||slope>.85&&erg<.5){ // open snow skips all the rock work
 vec4 r1=triN(vWP/8.3,w,gX/8.3,gY/8.3),r2=triN(vWP.zyx/41.,w.zyx,gX.zyx/41.,gY.zyx/41.),r3=triN(vWP/190.,w,gX/190.,gY/190.);r2.xyz=r2.zyx;
 float fa=1.-smoothstep(60.,380.,dist);rN=normalize(N0+r1.xyz*.85*fa+r2.xyz*1.15+r3.xyz*1.0);
 rc=mix(tri(tRock,vWP/8.3,w,1./8.3),tri(tRock,vWP/41.,w,1./41.),mix(.72,.40,fa))*mix(vec3(1.),tri(tRock,vWP/190.,w,1./190.)*2.3,.55);rc=pow(rc,vec3(2.2));
 float lum=dot(rc,vec3(.33)),bed=texture2D(tNoise,vec2(P.x+P.y,vWP.y*5.)/520.).r;rc=mix(vec3(lum),rc,.65)*mix(vec3(.80,.90,1.04),vec3(1.16,1.02,.86),smoothstep(.35,.7,bed*.6+n3*.4))*(.9+.9*n1);
 if(uJun>0.){float mv=texture2D(tNoise,vec2(P.x+P.y,vWP.y*.55)/47.).g;rc=mix(vec3(lum),rc,.35)*vec3(1.05,1.03,.96)*(.75+.7*mv);rc=mix(rc,vec3(.075,.115,.032)*(.6+.9*n2),smoothstep(.40,.66,mv*.55+n1*.45)*.85);}else if(sd>0.){float st=texture2D(tNoise,vec2((P.x-P.y)/900.,vWP.y/21.+n3*.3)).g;rc=mix(vec3(dot(rc,vec3(.33))),rc,.8)*mix(vec3(1.55,1.02,.66),vec3(1.75,1.28,.92),smoothstep(.35,.65,st))*(.80+.5*st);}
 float cav=r2.w*.55+r3.w*.45;rc*=mix(.42,1.25,smoothstep(.25,.72,cav));
 // snow settles on every ledge the rock offers
 float ledge=smoothstep(.60,.80,rN.y+(n2-.5)*.22+(r2.w-.5)*.20+(n3-.5)*.18)*(1.-smoothstep(1.7,3.2,slope));
 gRock=clamp(max(gRock,smoothstep(.85+.35*uJun,1.2+.5*uJun,slope))*(1.-ledge*.96),0.,1.);gRock=smoothstep(.25,.75,gRock+(r1.w-.5)*.35*fa*step(.02,gRock));gRock*=1.-gIce;}
 // paw tracks
 vec2 tu=fract(P/64.);float inR=1.-smoothstep(26.,30.,max(abs(P.x-uTrail.x),abs(P.y-uTrail.y)));gTr=0.;vec2 tg=vec2(0.);
 if(inR>0.){float e=1./uTR;gTr=texture2D(tTrail,tu).r;tg=vec2(texture2D(tTrail,tu+vec2(e,0.)).r-texture2D(tTrail,tu-vec2(e,0.)).r,texture2D(tTrail,tu+vec2(0.,e)).r-texture2D(tTrail,tu-vec2(0.,e)).r)*inR*(1.-gIce*.85);gTr*=inR;}
 vec2 ng=g*(1.-.35*smoothstep(.7,1.4,slope))-sn*mix(1.,.12,gIce)*(1.-gRock)*.62-tg*3.2;
 gN=normalize(vec3(-ng.x,1.,-ng.y));gN=normalize(mix(gN,rN,gRock));
 vec3 snow=vec3(.90,.925,.955)*(.95+.07*n1);snow*=mix(vec3(1.),vec3(.90,.94,.985),rip*.8);
 if(sd>0.){float gr=texture2D(tNoise,P*1.37).g*.5+texture2D(tNoise,P.yx*3.1).r*.5;snow=uSandC*(.88+.22*n1+.10*(n2-.5))*mix(vec3(1.),vec3(1.06,.93,.82),smoothstep(.4,.7,n3))*(1.+.10*rh)*(1.+(gr-.5)*.42*(1.-smoothstep(2.,9.,dist)));
  // gravel and small stones between the sand sheets
  float gv=(1.-uJun)*(1.-erg)*smoothstep(.40,.60,n2*.55+(1.-n1)*.5)*(1.-smoothstep(60.,240.,dist)*.55);if(gv>0.){vec3 pb=pow(texture2D(tRock,P/1.9).rgb,vec3(2.2)),pn=texture2D(tRockN,P/1.9).rgb;snow=mix(snow,pb*vec3(1.45,1.08,.78)*1.25,gv*.62);ng+=(pn.xy*2.-1.)*gv*.55*(1.-smoothstep(8.,40.,dist));gN=normalize(mix(normalize(vec3(-ng.x,1.,-ng.y)),rN,gRock));}}
 float wetG=0.;if(uJun>0.){ // leaf litter, moss, the closed canopy seen from afar and muddy banks
  vec2 lp=mat2(.8,.6,-.6,.8)*P;vec3 lt=mix(texture2D(tLit,P/1.9).rgb,texture2D(tLit,lp/2.7+.37).rgb,smoothstep(.35,.65,n2));float gr=texture2D(tNoise,P*.9).g*.55+texture2D(tNoise,P.yx*2.7).r*.45;
  vec3 ms=mix(vec3(.052,.094,.018),vec3(.175,.245,.048),gr)*(.75+.5*n1);float mo=smoothstep(.40,.64,n1*.55+n3*.35+(gr-.5)*.35+(n2-.5)*.25+.05);snow=mix(lt*vec3(1.55,1.40,1.12)*(.72+.5*n1),ms,mo*.86);
  float cp=texture2D(tNoise,P/8.3).r;vec3 cn=mix(vec3(.026,.050,.012),vec3(.095,.135,.034),texture2D(tNoise,P/47.).g*.55+cp*.45)*(.45+1.1*cp);snow=mix(snow,cn,smoothstep(90.,380.,dist)*.92);
  wetG=1.-smoothstep(uHP.x+.05,uHP.x+.7+.9*n2,vH);snow=mix(snow,vec3(.170,.125,.075)*(.62+.6*n2)*(vH<uHP.x?.75:1.),wetG*.88);}
 snow=mix(snow,snow*mix(vec3(.66,.77,.95),vec3(.74,.70,.66),sd),clamp(gTr*.95+length(tg)*1.2,0.,.9)*(1.-gIce));
 float ck=texture2D(tNoise,P/7.).b,ck2=texture2D(tNoise,mat2(.7,.7,-.7,.7)*P/23.).b;float crack=max(smoothstep(.93,.985,ck),smoothstep(.95,.99,ck2));
 float dust=smoothstep(.42,.66,n1*.6+n2*.4);vec3 ice=mix(vec3(.10,.22,.30),vec3(.22,.38,.46),n2);ice=mix(ice,vec3(.72,.82,.88),crack*.55);ice=mix(ice,snow,dust*.92);
 vec3 col=mix(snow,rc,gRock);col=mix(col,ice,gIce);diffuseColor.rgb=col;
 // glittering crystals
 vec2 sp=P*38.;vec2 id=floor(sp);float r=h21(id);vec3 sv=normalize(cameraPosition-vWP);vec3 rnd=normalize(vec3(h21(id+3.1)-.5,.55,h21(id+7.7)-.5));gSp=step(.975,r)*smoothstep(.42,.12,length(fract(sp)-.5))*pow(max(dot(rnd,normalize(sv+uSun)),0.),90.)*(1.-smoothstep(5.,26.,dist))*(1.-gRock)*(1.-gIce*.8)*(1.-.93*sd)*(1.-uJun);
 gRo=mix(mix(.82-.38*wetG,.88,gRock),mix(.16,.8,dust),gIce);`,
        fRough: 'roughnessFactor=gRo;', fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);',
        fLit: `{float sh=reflectedLight.directDiffuse.b;vec3 V=normalize(cameraPosition-vWP);float back=pow(max(dot(-V,uSun),0.),4.);reflectedLight.directDiffuse+=uSunCol*gLM.r*back*.14*(1.-gRock)*(1.-gIce)*(1.-min(uSand,1.));reflectedLight.indirectDiffuse*=mix(vec3(1.),mix(vec3(.86,.96,1.12),mix(vec3(1.10,1.,.90),vec3(1.38,1.18,.76),uJun),min(uSand,1.)),1.-gRock);reflectedLight.directSpecular+=uSunCol*gSp*min(sh*3.,1.)*14.;}`,
      });
      mat.defines = { ...mat.defines, uTR: '4096.0' };
      const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.userData = { u, c: c0 * 2 ** k }; m.renderOrder = k; this.group.add(m); this.levels.push(m);
    }
  }
  update(p) {
    let prev = null; const M = this.q.grid;
    for (const m of this.levels) { const c = m.userData.c, s = 2 * c, x = Math.floor(p.x / s + .5) * s, z = Math.floor(p.z / s + .5) * s; m.userData.u.uL.value.set(x, z, c, 0); if (prev) m.userData.u.uHole.value.set(...prev); const h = M / 2 * c; const i = h - s; prev = [x - i, z - i, x + i, z + i]; }
  }
}

// ---------- tracks: a 64 m wrap-around map of pressed snow ----------
export class Trail {
  constructor(r, res) {
    this.r = r; this.rt = new T.WebGLRenderTarget(res, res, { type: T.HalfFloatType, format: T.RedFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false }); this.q = []; this.last = null;
    this.cam = new T.OrthographicCamera(0, 1, 1, 0, -1, 1); this.sc = new T.Scene(); this.max = 160;
    const g = new T.PlaneGeometry(1, 1); this.mat = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      vertexShader: 'varying vec2 vU;varying float vK;attribute float aK;void main(){vU=uv*2.-1.;vK=aK;gl_Position=vec4((instanceMatrix*vec4(position,1.)).xy*2.-1.,0.,1.);}',
      fragmentShader: `varying vec2 vU;varying float vK;float b(vec2 p,vec2 c,vec2 r){return 1.-smoothstep(.55,1.,length((p-c)/r));}
      void main(){float v;if(vK<.5){v=b(vU,vec2(0.,-.22),vec2(.52,.42));v=max(v,b(vU,vec2(-.52,.22),vec2(.2,.27)));v=max(v,b(vU,vec2(-.19,.5),vec2(.2,.29)));v=max(v,b(vU,vec2(.19,.5),vec2(.2,.29)));v=max(v,b(vU,vec2(.52,.22),vec2(.2,.27)));v=max(v,.38*(1.-smoothstep(.4,1.,length(vU))));}
      else if(vK<1.5){v=max(b(vU,vec2(-.3,0.),vec2(.26,.8)),b(vU,vec2(.3,0.),vec2(.26,.8)));}else v=.42*(1.-smoothstep(.1,1.,length(vU)));gl_FragColor=vec4(v,0.,0.,1.);}` });
    this.im = new T.InstancedMesh(g, this.mat, this.max); this.im.frustumCulled = false; this.aK = new T.InstancedBufferAttribute(new Float32Array(this.max), 1); g.setAttribute('aK', this.aK); this.sc.add(this.im);
    this.cs = new T.Scene(); this.cm = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { r: { value: new T.Vector4() } }, vertexShader: 'uniform vec4 r;void main(){gl_Position=vec4((r.xy+(position.xy+.5)*r.zw)*2.-1.,0.,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(0.,0.,0.,1.);}' })); this.cm.frustumCulled = false; this.cs.add(this.cm);
  }
  // kind: 0 paw, 1 hoof, 2 soft body mark
  stamp(x, z, yaw, size, kind = 0) { if (this.q.length < 60) this.q.push([x, z, yaw, size, kind]); }
  clearAll() { this.last = null; this.q.length = 0; }
  rect(x, z, w, h) { const S = 64; let u = ((x / S) % 1 + 1) % 1, v = ((z / S) % 1 + 1) % 1; for (const du of [0, -1])for (const dv of [0, -1]) { this.cm.material.uniforms.r.value.set(u + du, v + dv, w / S, h / S); this.r.render(this.cs, this.cam); } }
  update(p) {
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt);
    if (!this.last || Math.hypot(p.x - this.last.x, p.z - this.last.z) > 20) { r.setClearColor(0, 1); r.clear(true, false, false); this.last = { x: p.x, z: p.z }; }
    else { const dx = p.x - this.last.x, dz = p.z - this.last.z; if (Math.abs(dx) > .5) { this.rect(dx > 0 ? this.last.x + 31 : p.x - 32, p.z - 32, Math.abs(dx) + 1, 64); this.last.x = p.x; } if (Math.abs(dz) > .5) { this.rect(p.x - 32, dz > 0 ? this.last.z + 31 : p.z - 32, 64, Math.abs(dz) + 1); this.last.z = p.z; } }
    if (this.q.length) {
      let n = 0; const m = new T.Matrix4(), S = 64;
      for (const [x, z, yaw, s, k] of this.q) {
        if (Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) > 29) continue; const u = ((x / S) % 1 + 1) % 1, v = ((z / S) % 1 + 1) % 1, e = s / S;
        for (const du of [-1, 0, 1])for (const dv of [-1, 0, 1]) { const a = u + du, b = v + dv; if (a < -e || b < -e || a > 1 + e || b > 1 + e || n >= this.max) continue; const c = Math.cos(yaw) * e, q = Math.sin(yaw) * e; m.set(c, q, 0, a, -q, c, 0, b, 0, 0, 1, 0, 0, 0, 0, 1); this.im.setMatrixAt(n, m); this.aK.array[n++] = k; }
      }
      this.q.length = 0; this.im.count = n; this.im.instanceMatrix.needsUpdate = true; this.aK.needsUpdate = true; if (n) r.render(this.sc, this.cam);
    }
    r.setRenderTarget(old); r.autoClear = ac;
  }
}

// ---------- forest, rocks, logs, grass ----------
const SNOWTOP = `float sy=normalize(vWN).y;float sno=texture2D(tNoise,vWP.xz/3.3+vWP.y*.11).g;`;
// weathered boulders: round off the blocky scan and break up its outline
function boulder(g) {
  if (g.userData.round) return; g.userData.round = 1; g.computeBoundingBox(); const P = g.attributes.position, N = g.attributes.normal, c = g.boundingBox.getCenter(new T.Vector3()), h = g.boundingBox.getSize(new T.Vector3()).multiplyScalar(.5), v = new T.Vector3(), n = new T.Vector3(), d = new T.Vector3();
  const w = p => Math.sin(p.x * 3.1 + p.y * 1.7 + 1) * .5 + Math.sin(p.z * 4.3 - p.x * 2.2 + 2.6) * .32 + Math.sin(p.y * 6.1 + p.z * 5.2) * .18;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).sub(c).divide(h); const r = v.length() || 1; d.copy(v).divideScalar(r); const k = .58, R = (1.02 + .20 * w(d)) * (1 - .22 * Math.max(0, d.y)); v.multiplyScalar(1 - k + k * R / r);
    n.fromBufferAttribute(N, i).lerp(d, .5).normalize(); v.multiply(h).add(c); P.setXYZ(i, v.x, v.y, v.z); N.setXYZ(i, n.x, n.y, n.z);
  } P.needsUpdate = N.needsUpdate = true; g.computeBoundingSphere();
}
export class Flora {
  constructor(q, tx, geo, renderer) {
    this.q = q; this.group = new T.Group(); this.items = []; this.grid = new Map(); this.renderer = renderer;
    const vN = 'varying vec3 vWN;', eN = `{vec3 qn=objectNormal;
#ifdef USE_INSTANCING
qn=mat3(instanceMatrix)*qn;
#endif
vWN=normalize(mat3(modelMatrix)*qn);}`;
    const wind = `vec4 ip=instanceMatrix[3];float sw=position.y*position.y;transformed.xz+=(uWind*.012*sin(uTime*.9+ip.x*.3+ip.z*.2)+vec2(sin(uTime*2.3+position.x*30.+ip.x),cos(uTime*2.+position.z*30.))*.0016)*sw*2.;`;
    const leafC = `diffuseColor.a*=1.+max(0.,qlod(map,vMapUv))*.30; ${SNOWTOP} float lum=dot(diffuseColor.rgb,vec3(.33));float sn_=smoothstep(.40,.66,sno*.42+texture2D(tNoise,vWP.zx/1.9+vWP.y*.23).r*.34+lum*.55+vLoc.y*.08+uSnowy);
 float dp=smoothstep(0.,.9,length(vLoc.xz)*4.2);diffuseColor.rgb*=mix(.35,1.05,dp);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),sn_*.80*smoothstep(.05,.5,dp)*(1.-min(uSand,1.)));if(uJun>0.)diffuseColor.rgb*=mix(vec3(.62,.80,.60),vec3(1.22,1.12,.92),texture2D(tNoise,vWP.xz/61.).r)*(.80+.4*texture2D(tNoise,vWP.xz/3.1+vWP.y*.2).g);`;
    const snowy = { uSnowy: { value: .06 } };
    const leafM = map => patch(new T.MeshStandardMaterial({ map, side: T.DoubleSide, alphaTest: .42, alphaToCoverage: true, roughness: .85 }), { key: 'leaf', uniforms: snowy, vPars: vN + 'varying vec3 vLoc;', vBegin: 'vLoc=position;' + wind + `
{float sz=length(instanceMatrix[1].xyz);vec2 A=uCenter.xz,B=cameraPosition.xz,D=B-A;float t=clamp(dot(ip.xz-A,D)/max(dot(D,D),.01),0.,1.),d=distance(ip.xz,A+D*t)/(sz*.30*length(instanceMatrix[0].xyz)/sz+.6);
 float low=1.-smoothstep(1.6,3.4,ip.y+position.y*sz-max(cameraPosition.y,uCenter.y+.6));transformed.xz*=1.-low*(1.-smoothstep(.75,1.25,d))*step(D.x*D.x+D.y*D.y,400.);}`, vEnd: eN, fPars: vN + 'varying vec3 vLoc;uniform float uSnowy;', fColor: leafC, fNormal: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', fLit: 'reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*gLM.r*pow(max(dot(normalize(vWP-cameraPosition),uSun),0.),3.)*.22;' });
    const trunkM = map => patch(new T.MeshStandardMaterial({ map, roughness: .95 }), { key: 'trunk', vPars: vN, vBegin: wind, vEnd: eN, fPars: vN, fColor: `${SNOWTOP} diffuseColor.rgb*=.8;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.86,.92),smoothstep(.62,.80,texture2D(tNoise,vec2(vWP.x+vWP.z,vWP.y*.6)*.9).g*.6+sno*.4)*.6*(1.-min(uSand,1.)));if(uSand>0.)diffuseColor.rgb*=1.45;if(uJun>0.)diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.070,.110,.028)*(.5+sno),smoothstep(.42,.66,sno*.6+texture2D(tNoise,vec2(vWP.x+vWP.z,vWP.y*.35)*.4).r*.45)*.8);` });
    const rockC = `vec3 aw=pow(abs(normalize(vWN)),vec3(4.));aw/=aw.x+aw.y+aw.z;vec3 rk=texture2D(tRock,vWP.zy/3.).rgb*aw.x+texture2D(tRock,vWP.xz/3.).rgb*aw.y+texture2D(tRock,vWP.xy/3.).rgb*aw.z;rk=pow(rk,vec3(2.2));diffuseColor.rgb=mix(diffuseColor.rgb*.62,rk*1.15,.55)*vec3(1.03,.97,.91);${SNOWTOP}
 float st=smoothstep(.42,.66,sy+(sno-.5)*.75);if(uJun>0.){diffuseColor.rgb*=.72;st=smoothstep(.30,.62,sy*.7+(sno-.5)*1.1+.12)*.92;}else if(uSand>0.){diffuseColor.rgb*=vec3(1.38,1.02,.72);st*=.55*smoothstep(.55,.9,sy);}diffuseColor.rgb=mix(diffuseColor.rgb,uJun>0.?vec3(.078,.120,.030)*(.45+1.1*sno):uSand>0.?uSandC*.95:vec3(.86,.89,.93),st);gSt=st*(1.-.5*uJun);`;
    this.mRock = patch(new T.MeshStandardMaterial({ map: tx.crag, normalMap: tx.crag_n, normalScale: new T.Vector2(1.3, 1.3), roughness: .9 }), { key: 'rock', uniforms: { tRock: { value: tx.rock } }, vPars: vN, vEnd: eN, fPars: vN + 'uniform sampler2D tRock;float gSt;', fColor: rockC, fNormal: 'normal=normalize(mix(normal,normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz),gSt*.8));' });
    this.mLog = patch(new T.MeshStandardMaterial({ map: tx.log, roughness: .95 }), { key: 'log', vPars: vN, vEnd: eN, fPars: vN, fColor: `${SNOWTOP}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.93),smoothstep(.45,.7,sy+(sno-.5)*.6)*(1.-min(uSand,1.)));if(uJun>0.)diffuseColor.rgb=mix(min(diffuseColor.rgb,vec3(.13,.105,.075)),vec3(.078,.125,.030)*(.4+1.1*sno),smoothstep(.35,.7,sy*.7+(sno-.4)));else if(uSand>0.)diffuseColor.rgb*=vec3(1.5,1.3,1.1);` });
    const mk = (g, m, n, cast = true) => { const i = new T.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = cast; i.receiveShadow = true; this.group.add(i); return i; }; this.mk = mk;
    boulder(geo.crag); boulder(geo.cragLo);
    this.im = { rock: mk(geo.crag, this.mRock, 500), rockLo: mk(geo.cragLo, this.mRock, 2600, false), log: mk(geo.log, this.mLog, 60) };
    this.kits = { spruce: { geo, map: tx.branch, bark: tx.bark, wide: .36, trunk: 0x4a3a2e } }; this.slots = []; this.leafM = leafM; this.trunkM = trunkM; this.uNear = { value: q.treeDist }; this.use(['spruce']);
    // grass tufts
    const gp = [], gi = [], r = rng(5); for (let b = 0; b < 17; b++) { const a = r() * 6.28, d = r() * .10, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .16 + r() * .30, l = (r() * .55 + .12) * h, ca = Math.cos(a), sa = Math.sin(a), w = .0052; let k = gp.length / 3; for (let s = 0; s <= 5; s++) { const t = s / 5, bx = x + ca * l * t * t, bz = z + sa * l * t * t, y = h * t * (1 - .15 * t), ww = w * (1 - t * .85); gp.push(bx - sa * ww, y, bz + ca * ww, bx + sa * ww, y, bz - ca * ww); } for (let s = 0; s < 5; s++)gi.push(k + s * 2, k + s * 2 + 1, k + s * 2 + 2, k + s * 2 + 1, k + s * 2 + 3, k + s * 2 + 2); }
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new T.Float32BufferAttribute(gp.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); gg.setIndex(gi);
    this.mGrass = patch(new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .8 }), { key: 'grass', uniforms: { uCat: { value: new T.Vector3() } }, vPars: 'varying float vY;uniform vec3 uCat;', vBegin: `vY=position.y;vec4 ip=instanceMatrix[3];float b=position.y*position.y*1.7;vec2 aw=ip.xz-uCenter.xz;float dd=length(aw);vec2 bn=uWind*(.035+.03*sin(uTime*1.7+ip.x*.6+ip.z*.4))+vec2(sin(uTime*3.1+ip.x*9.),cos(uTime*2.7+ip.z*9.))*.025+aw/(dd+.01)*(1.-smoothstep(.2,1.1,dd))*.55;float bl=length(bn);bn*=min(1.,.6/max(bl,.001));transformed.xz+=bn*b;transformed.y*=1.-.45*dot(bn,bn)*min(b/.3,1.);transformed*=smoothstep(.9,2.4,distance(cameraPosition,ip.xyz));`, fPars: 'varying float vY;', fColor: 'diffuseColor.rgb=mix(vec3(.20,.14,.075),vec3(.62,.47,.26),smoothstep(0.,.45,vY));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.88,.92),smoothstep(.62,.8,texture2D(tNoise,vWP.xz*1.7+vWP.y).r)*.7*(1.-min(uSand,1.)));if(uJun>0.)diffuseColor.rgb=mix(vec3(.020,.042,.010),mix(vec3(.105,.190,.035),vec3(.20,.24,.06),texture2D(tNoise,vWP.xz/9.).r),smoothstep(0.,.42,vY));else if(uSand>0.)diffuseColor.rgb*=vec3(1.12,1.02,.80);', fNormal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);', fLit: 'reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*gLM.r*pow(max(dot(normalize(vWP-cameraPosition),uSun),0.),2.)*.5;' });
    this.im.grass = mk(gg, this.mGrass, 5200, false);
  }
  // every world has its own trees (the rain forest has two kinds): swap crowns, bark and the far pictures
  use(names) {
    names.forEach((name, i) => {
      const k = this.kits[name], n = i ? '2' : ''; k.shot ||= this.photo(k); let s = this.slots[i];
      if (!s) { s = this.slots[i] = { leaf: this.leafM(k.map), trunk: this.trunkM(k.bark), imp: this.impM(k.shot) }; this.im['leaf' + n] = this.mk(k.geo.leaves, s.leaf, 620); this.im['trunk' + n] = this.mk(k.geo.trunk, s.trunk, 620); const m = this.im['imp' + n] = new T.InstancedMesh(k.plane, s.imp, 9000); m.frustumCulled = false; m.count = 0; this.group.add(m); }
      this.im['leaf' + n].geometry = k.geo.leaves; this.im['trunk' + n].geometry = k.geo.trunk; this.im['imp' + n].geometry = k.plane; s.leaf.map = k.map; s.trunk.map = k.bark; s.imp.map = k.shot;
    });
    if (this.slots[1]) for (const n of ['leaf2', 'trunk2', 'imp2']) this.im[n].visible = names.length > 1;
  }
  // ferns, bananas, monsteras and taros: low plants that hide a stalking cat
  undergrowth(geo, map) {
    const m = patch(new T.MeshStandardMaterial({ map, side: T.DoubleSide, alphaTest: .4, alphaToCoverage: true, roughness: .62 }), {
      key: 'plant', uniforms: { uFar: this.uFar = { value: 40 } }, vPars: 'uniform float uFar;varying float vY;varying vec3 vWN;', vBegin: `vY=position.y;vec4 ip=instanceMatrix[3];float sz=length(instanceMatrix[1].xyz);vec2 aw=ip.xz-uCenter.xz;float dd=length(aw);
 transformed.xz+=(uWind*.016*sin(uTime*1.3+ip.x*.5+ip.z*.4)+vec2(sin(uTime*2.1+ip.x*3.+position.x*4.),cos(uTime*1.9+ip.z*3.+position.z*4.))*.010)*position.y*position.y*(1.+uStorm)/max(sz,.5);
 vec2 A=uCenter.xz,B=cameraPosition.xz,Dv=B-A;float t=clamp(dot(ip.xz-A,Dv)/max(dot(Dv,Dv),.01),0.,1.),dl=distance(ip.xz,A+Dv*t);float clr=mix(1.,smoothstep(.55,1.35,dl/(.45+.60*sz)),smoothstep(.02,.16,t)*step(dot(Dv,Dv),500.));
 transformed*=clr*(1.-smoothstep(uFar*.86,uFar,dd));transformed.y*=1.-.35*(1.-smoothstep(.2,1.,dd));`,
      vEnd: `{vec3 qn=objectNormal;
#ifdef USE_INSTANCING
qn=mat3(instanceMatrix)*qn;
#endif
vWN=normalize(qn);}`, fPars: 'varying float vY;varying vec3 vWN;', fColor: 'diffuseColor.a*=1.+max(0.,qlod(map,vMapUv))*.3;diffuseColor.rgb*=mix(.30,1.,smoothstep(0.,.55,vY))*mix(vec3(.78,.88,.70),vec3(1.12,1.06,.95),texture2D(tNoise,vWP.xz/11.).r);',
      fNormal: 'normal=normalize(mix(normal,(viewMatrix*vec4(normalize(vWN+vec3(0.,.9,0.)),0.)).xyz,.55));', fLit: 'reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.2,.5)*uSunCol*gLM.r*pow(max(dot(normalize(vWP-cameraPosition),uSun),0.),2.)*.30;'
    });
    this.plants = ['fern', 'monstera', 'taro', 'banana'].map(k => this.im['p_' + k] = this.mk(geo[k], m, 700));
  }
  // the plant that grows in one cell of a jittered world grid, always the same one
  plantAt(i, j) {
    const key = i * 65536 + j, c = this.pc; let o = c.get(key); if (o !== undefined) return o; let h = Math.imul(i, 668265263) + Math.imul(j, 374761393) + this.b.seed; h = Math.imul(h ^ h >>> 13, 1274126177); h = (h ^ h >>> 16) >>> 0; const a = (h & 1023) / 1023, b = (h >>> 10 & 1023) / 1023, d = (h >>> 20 & 1023) / 1023, g = 2.4, x = (i + a) * g, z = (j + b) * g, t = this.ter; o = null;
    const dn = Math.sin(x * .055 + this.b.seed) * Math.cos(z * .062) + Math.sin(x * .17 + z * .13) * .55; if (d < this.b.plants * smooth(-1.0, .7, dn) * .9 && Math.hypot(x, z) < 1000) { const y = t.height(x, z), lk = this.b.lake ?? -1e9; if (y > lk + .25 && t.slope(x, z) < .8) {
      const near = y < lk + 1.3, u = (a * 7.3 + b * 3.1 + d * 5.7) % 1, k = near ? u < .55 ? 2 : u < .7 ? 3 : 0 : u < .70 ? 0 : u < .85 ? 1 : u < .93 ? 2 : 3, s = [.45 + b * .5, .8 + b * .8, .9 + b * 1.0, 2.0 + b * 1.7][k], e = (a + b) * 9; o = { x, y, z, k, s, r: s * [1.15, .5, .7, .45][k], m: new T.Matrix4().compose(new T.Vector3(x, y - .04, z), new T.Quaternion().setFromEuler(new T.Euler((a - .5) * .2, e, (b - .5) * .2)), new T.Vector3(s, s * (.85 + a * .3), s)) }; } }
    c.set(key, o); return o;
  }
  setPlants(p) {
    if (!this.b.plants) return; if (this.pc.size > 30000) this.pc.clear(); const R = this.q.plantDist, g = 2.4, L = [], i0 = Math.floor((p.x - R) / g), i1 = Math.floor((p.x + R) / g), j0 = Math.floor((p.z - R) / g), j1 = Math.floor((p.z + R) / g);
    for (let i = i0; i <= i1; i++)for (let j = j0; j <= j1; j++) { const o = this.plantAt(i, j); if (!o) continue; o.d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (o.d < R * R) L.push(o); }
    L.sort((a, b) => a.d - b.d); this.uFar.value = L.length > this.q.plants ? Math.sqrt(L[this.q.plants].d) : R; L.length = Math.min(L.length, this.q.plants); this.plants.forEach((im, k) => this.put('p_' + ['fern', 'monstera', 'taro', 'banana'][k], L.filter(o => o.k === k)));
  }
  photo(k) {
    // photograph the real tree once, use the picture for everything far away
    const r = this.renderer, sc = new T.Scene(), rt = new T.WebGLRenderTarget(k.wide > .5 ? 1024 : 512, 1024, { samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 4 }); rt.texture.colorSpace = T.NoColorSpace;
    const leaf = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { m: { value: k.map }, n: U.tNoise, dry: { value: k.dry ? 1 : 0 } }, vertexShader: 'varying vec2 u;varying vec3 p;void main(){u=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D m,n;uniform float dry;varying vec2 u;varying vec3 p;void main(){vec4 c=texture2D(m,u);if(c.a<.4)discard;float dp=smoothstep(0.,.9,length(p.xz)*4.2);c.rgb*=mix(.35,1.05,dp);float s=smoothstep(.38,.72,texture2D(n,p.xz*4.+p.y*1.7).g*.75+texture2D(n,p.zx*14.).r*.35+p.y*.1+.06);c.rgb=mix(c.rgb,vec3(.80,.85,.92),s*.86*smoothstep(.02,.4,dp)*(1.-dry));gl_FragColor=vec4(sqrt(c.rgb),1.);}' });
    const tr = new T.MeshBasicMaterial({ color: k.trunk }); sc.add(new T.Mesh(k.geo.leaves, leaf), new T.Mesh(k.geo.trunk, tr)); const cam = new T.OrthographicCamera(-k.wide, k.wide, 1.03, -.03, .1, 10); cam.position.z = 3;
    const cc = new T.Color(); r.getClearColor(cc); const ca = r.getClearAlpha(); r.setClearColor(k.edge || (k.dry ? 0x4a4a22 : 0x1b2016), 0); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.setRenderTarget(null); r.setClearColor(cc, ca);
    k.plane = new T.PlaneGeometry(2 * k.wide, 1.06); k.plane.translate(0, .5, 0); return rt.texture;
  }
  impM(map) {
    return patch(new T.MeshStandardMaterial({ map, alphaTest: .35, alphaToCoverage: true, roughness: .9 }), {
      key: 'imp', uniforms: { uNear: this.uNear }, vPars: 'uniform float uNear;varying vec3 vWN;varying float vD;', vBegin: `vec4 ip=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);vec2 tc=normalize(cameraPosition.xz-ip.xz);float yw=atan(tc.x,tc.y);float c_=cos(yw),s_=sin(yw);transformed.xz=vec2(position.x*c_,-position.x*s_);vD=distance(uCenter.xz,ip.xz);if(vD<uNear-7.)transformed*=0.;vWN=normalize(vec3(tc.x,.55,tc.y)+vec3(c_,0.,-s_)*(position.x*3.2));`,
      fPars: 'varying vec3 vWN;varying float vD;', noMap: true, fColor: 'vec4 im=texture2D(map,vMapUv);diffuseColor.a=im.a*(1.+max(0.,qlod(map,vMapUv))*.25);diffuseColor.rgb=im.rgb*im.rgb/max(im.a*im.a,.05);', fNormal: 'normal=normalize((viewMatrix*vec4(vWN,0.)).xyz);'
    });
  }
  key(x, z) { return (Math.floor(x / 16) + 512) * 1024 + Math.floor(z / 16) + 512; }
  populate(ter, b) {
    this.ter = ter; this.b = b; const wet = !!b.jungle; this.use(b.jungle ? ['great', 'palm'] : b.desert ? ['acacia'] : ['spruce']); (this.pc ||= new Map()).clear(); if (this.plants) for (const p of this.plants) { p.visible = wet; p.count = 0; } const dry = !!b.desert, r = rng(b.seed * 97 + 1), its = this.items = []; this.grid.clear(); this.last = null;
    const nz = (x, z) => { const a = Math.sin(x * .011 + b.seed) * Math.cos(z * .013 - b.seed) + Math.sin(x * .031 + z * .017) * .6 + Math.sin(z * .043 - x * .021 + 2) * .4; return a; };
    const free = (x, z, d) => { for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(x + i * 16, z + j * 16)) || []) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (d + o.r * .6) ** 2) return false; return true; };
    const put = o => { o.y = ter.height(o.x, o.z); its.push(o); const k = this.key(o.x, o.z); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(o); };
    const cnt = [0, 0], lake = b.lake ?? -1e9, tries = wet ? 60000 : 26000;
    for (let i = 0; i < tries; i++) {
      const R = 1500 * (wet ? r() ** .66 : Math.sqrt(r())), a = r() * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, u = r(), v = r(), h = ter.base(x, z), sl = ter.slope(x, z);
      if (h < lake + .7 || sl > .85 || R < 9 || R > 120 && [[14, 0], [-14, 0], [0, 14], [0, -14]].some(([i, j]) => ter.slope(x + i, z + j) > .8)) continue; const tl = b.treeline * (.8 + .4 * v); if (h - Math.max(lake, b.min) > tl + 60 * nz(x, z) * .3) continue;
      if (u > b.trees * smooth(-1.3, .9, nz(x, z) + (b.trees - .5)) * (R < 60 ? wet ? .8 : .45 : 1)) continue; const pm = wet && r() < b.palms; if (!free(x, z, wet && !pm ? 4.6 : 2.2)) continue;
      if (wet) { if ((cnt[+pm]++) > 8900) continue; const s = pm ? (v < .4 ? 2.2 + r() * 2 : 5 + r() * 5.5) : v < .12 ? 7 + r() * 5 : 17 + r() * 15; put({ t: 0, k: pm ? 1 : 0, x, z, s, a: r() * 6.28, r: pm ? .10 + s * .016 : .12 + s * .038, w: pm ? .9 + r() * .3 : .85 + r() * .4, soft: pm && s < 4.2 }); continue; }
      const s = dry ? (v < .45 ? 1.1 + r() * 1.3 : 3.6 + r() * 3.6) : v < .22 ? 2 + r() * 4 : 8 + r() * 11; put({ t: 0, x, z, s, a: r() * 6.28, r: dry ? .08 + s * .022 : .12 + s * .017, w: .85 + r() * .4, soft: s < (dry ? 3 : 6) });
    }
    for (let i = 0; i < 5200 * b.rocks; i++) {
      const R = 1100 * Math.sqrt(r()), a = r() * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, sl = ter.slope(x, z), u = r(); if (ter.base(x, z) < lake + .4 || R < 10) continue; if (u > .12 + sl * 1.1) continue;
      const big = r() < .10, s = big ? 3.5 + r() * 6 : .35 + r() ** 2 * 2.6; if (!free(x, z, s * .5)) continue; put({ t: 1, x, z, s, a: r() * 6.28, tx: (r() - .5) * 2.4, tz: (r() - .5) * 2.4, r: s * .40, w: .8 + r() * .7 });
    }
    for (let i = 0; i < (dry ? 60 : wet ? 260 : 160) * b.trees; i++) { const R = 30 + 600 * r(), a = r() * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R; if (ter.base(x, z) < lake + .7 || ter.slope(x, z) > .4 || !free(x, z, 3)) continue; put({ t: 2, x, z, s: 2.4 + r() * 2.5, a: r() * 6.28, r: .5, w: 1 }); }
    // far billboards
    const m = new T.Matrix4(); this.slots.forEach((_, i) => { const im = this.im[i ? 'imp2' : 'imp']; let n = 0; for (const o of its) if (o.t === 0 && (o.k || 0) === i && n < 9000) { m.makeScale(o.s * o.w, o.s, o.s * o.w).setPosition(o.x, o.y - .15, o.z); im.setMatrixAt(n++, m); } im.count = n; im.instanceMatrix.needsUpdate = true; });
    for (const o of its) o.m = this.mat(o, new T.Matrix4()); this.rocks = its.filter(o => o.t !== 0); this.trees = its.filter(o => o.t === 0); this.lastR = this.job = null;
    return its.filter(o => o.t === 0);
  }
  mat(o, m) { const q = new T.Quaternion().setFromEuler(new T.Euler(o.tx || 0, o.a, o.tz || 0)); return m.compose(new T.Vector3(o.x, o.y + (o.t === 1 ? o.s * .06 : o.t === 2 ? .12 : -.15), o.z), q, o.t === 1 ? new T.Vector3(o.s * o.w, o.s, o.s * o.w) : new T.Vector3(o.s * o.w, o.s, o.s * o.w)); }
  // everything around the cat is refreshed in small portions, never all in one frame
  update(p) {
    const far = (l, d) => !l || Math.hypot(p.x - l.x, p.z - l.z) >= d, jump = far(this.last, 40), at = { x: p.x, z: p.z };
    if (jump) { this.last = this.lastR = at; this.setTrees(p); this.setRocks(p); this.setPlants(p); this.job = null; this.grassJob(p); this.grassStep(1e9); return; }
    if (this.job) { this.grassStep(700); return; }
    if (far(this.lastR, 12)) { this.lastR = at; this.setRocks(p); return; } if (this.b.plants && far(this.lastP, 5)) { this.lastP = at; this.setPlants(p); return; }
    if (far(this.last, 4)) { this.last = at; this.setTrees(p); this.grassJob(p); }
  }
  put(k, L) { const i = this.im[k], a = i.instanceMatrix.array, n = Math.min(L.length, i.instanceMatrix.count); for (let j = 0; j < n; j++) a.set(L[j].m.elements, j * 16); i.count = n; i.instanceMatrix.clearUpdateRanges(); i.instanceMatrix.addUpdateRange(0, n * 16); i.instanceMatrix.needsUpdate = true; }
  setTrees(p) {
    const D = this.q.treeDist, L = []; for (const o of this.trees) { const d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (d < D * D) { o.d = d; L.push(o); } } L.sort((a, b) => a.d - b.d);
    this.uNear.value = L.length > this.q.trees ? Math.sqrt(L[this.q.trees].d) : D; L.length = Math.min(L.length, this.q.trees); const A = L.filter(o => !o.k); this.put('leaf', A); this.put('trunk', A); if (this.slots[1]) { const B = L.filter(o => o.k); this.put('leaf2', B); this.put('trunk2', B); }
  }
  setRocks(p) {
    const hi = [], lo = [], lg = []; for (const o of this.rocks) { const d = o.d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (o.t === 2) { if (d < 165 ** 2) lg.push(o); } else if (d < 82 * 82 || o.s > 3.4 && d < 200 ** 2) hi.push(o); else if (d < 572 ** 2) lo.push(o); }
    const s = (a, b) => a.d - b.d; if (hi.length > 500) lo.push(...hi.sort(s).splice(500)); if (lo.length > 2600) lo.sort(s); if (lg.length > 60) lg.sort(s); this.put('rock', hi); this.put('rockLo', lo); this.put('log', lg);
  }
  // grass on a jittered world grid
  grassJob(p) { const g = 1.15, R = this.q.grassDist, K = Math.ceil(2 * R / g); this.job = { x: p.x, z: p.z, R, g, K, i0: Math.floor((p.x - R) / g), j0: Math.floor((p.z - R) / g), k: 0, n: 0, buf: this.gBuf ||= new Float32Array(this.im.grass.instanceMatrix.array.length) }; }
  grassStep(max) {
    const J = this.job, { R, g, K } = J, im = this.im.grass, cap = Math.min(im.instanceMatrix.count, this.q.grass), lake = this.b.lake ?? -1e9, mm = this.ter;
    for (let c = 0; c < max && J.k < K * K && J.n < cap; c++, J.k++) {
      const i = J.i0 + (J.k / K | 0), j = J.j0 + J.k % K; let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); h = (h ^ h >>> 16) >>> 0; const a = (h & 1023) / 1023, b = (h >>> 10 & 1023) / 1023, c1 = (h >>> 20 & 1023) / 1023, x = (i + a) * g, z = (j + b) * g;
      if ((x - J.x) ** 2 + (z - J.z) ** 2 > R * R) continue; const dn = Math.sin(x * .09 + 1.3) * Math.cos(z * .11) + Math.sin(x * .27 + z * .19) * .5 + .15; if (c1 > (this.b.jungle ? this.b.grass * smooth(-1.1, .5, dn) : this.b.grass * smooth(-.1, 1, dn) * .8)) continue; const y = mm.height(x, z); if (y < lake + .35 || mm.slope(x, z) > .6) continue;
      const k = (.7 + b * 1.1) * (this.b.desert === 2 ? .62 : 1), s = Math.sin(a * 6.28) * k, e = Math.cos(a * 6.28) * k; J.buf.set([e, 0, -s, 0, 0, k, 0, 0, s, 0, e, 0, x, y - .04, z, 1], J.n++ * 16);
    }
    if (J.k >= K * K || J.n >= cap) { im.instanceMatrix.array.set(J.buf.subarray(0, J.n * 16)); im.count = J.n; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, J.n * 16); im.instanceMatrix.needsUpdate = true; this.job = null; }
  }
  // push a circle out of trunks and boulders; returns true when touching
  collide(p, rad, skipLow = 0) {
    let hit = null; for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(p.x + i * 16, p.z + j * 16)) || []) {
      if (o.t === 2) { // a fallen trunk is long and thin
        if (skipLow && o.y + .25 < p.y + skipLow) continue; const ax = Math.cos(o.a), az = -Math.sin(o.a), t = clamp((p.x - o.x) * ax + (p.z - o.z) * az, -o.s * .47, o.s * .47), dx = p.x - o.x - ax * t, dz = p.z - o.z - az * t, d = Math.hypot(dx, dz), R = o.s * .075 + rad; if (d < R && d > 1e-4) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); hit = o; } continue;
      }
      if (o.t === 1 && o.s < .5 || o.soft) continue; if (skipLow && o.t === 1 && o.y + o.s * .5 < p.y + skipLow) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), R = o.r + rad; if (d < R && d > 1e-4) { p.x = o.x + dx / d * R; p.z = o.z + dz / d * R; hit = o; }
    } return hit;
  }
  cover(p, d = 2.2) { let c = 0; for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(p.x + i * 16, p.z + j * 16)) || []) { const q = Math.hypot(p.x - o.x, p.z - o.z) - o.r; if (q < d) c = Math.max(c, 1 - q / d); } return c; }
  // leaves to hide in
  thicket(p) { if (!this.b.plants) return 0; let c = 0; const g = 2.4, i = Math.floor(p.x / g), j = Math.floor(p.z / g); for (let a = -1; a < 2; a++)for (let b = -1; b < 2; b++) { const o = this.plantAt(i + a, j + b); if (o) c = Math.max(c, 1 - Math.max(0, Math.hypot(p.x - o.x, p.z - o.z) - o.r * .5) / 1.3); } return c; }
  // how far the camera end of the line a-b has to slide sideways for a clear view of a; keep: side to prefer
  aside(a, b, keep) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L; let best = 0; const k = Math.sign(keep.x * nx + keep.z * nz);
    for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(a.x + i * 16, a.z + j * 16)) || []) {
      if (o.t === 2 || o.t === 1 && (o.s < 1.2 || o.y + o.s * .45 < Math.min(a.y, b.y)) || o.soft) continue; const u = (o.x - a.x) * dx / L + (o.z - a.z) * dz / L; if (u < .5 || u > L + .3) continue;
      const p = (o.x - a.x) * nx + (o.z - a.z) * nz, R = o.r + .32; if (Math.abs(p) >= R) continue; const sd = Math.abs(p) < R * .8 && k ? k : p > 0 ? -1 : 1, e = (p + sd * R) * L / Math.max(u, L * .3); if (Math.abs(e) > Math.abs(best)) best = e;
    }
    best = clamp(best, -2.6, 2.6); return [nx * best, nz * best];
  }
  // is a trunk or boulder standing between two points?
  blocked(a, b) { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.ceil(L / 8), seen = new Set(); for (let k = 0; k <= n; k++) { const x = a.x + dx * k / n, z = a.z + dz * k / n; for (const o of this.grid.get(this.key(x, z)) || []) { if (seen.has(o) || o.t === 2 || o.t === 1 && o.s < 1.6) continue; seen.add(o); const t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / (L * L); if (t < .02 || t > .97) continue; const px = a.x + dx * t - o.x, pz = a.z + dz * t - o.z; if (px * px + pz * pz < (o.r * 1.1) ** 2) return true; } } return false; }
}

// ---------- snowfall + bursts ----------
export class Snow {
  constructor(n) {
    const g = new T.BufferGeometry(), p = new Float32Array(n * 3), r = rng(9); for (let i = 0; i < n * 3; i++)p[i] = r(); g.setAttribute('position', new T.BufferAttribute(p, 3));
    this.u = { ...U, uAmt: { value: 1 }, uH: { value: 800 } };
    this.mesh = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: COMMON + `uniform float uAmt,uH;varying float vA;void main(){vec3 B=vec3(34.,18.,34.);vec3 q=position*B;float s=fract(position.x*91.7);q.y-=uFall*(.7+s*.9)*(1.-.8*min(uSand,1.)*(1.-uJun));q.xz+=uDrift*(1.1+s)*(1.+1.6*min(uSand,1.)*(1.-uJun))*(1.-.6*uJun)+vec2(sin(uTime*.9+position.y*60.),cos(uTime*.8+position.x*70.))*.45;vec3 c=cameraPosition;q=mod(q-c+B*.5,B)-B*.5+c;vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;float d=-v.z;gl_PointSize=clamp((.008+.012*s)*(1.+uStorm*2.2*(1.-uJun))*(1.-.45*uJun*(1.-uStorm))*uH/d,1.,22.);vA=smoothstep(.4,1.6,d)*(1.-smoothstep(11.,17.,d))*(.8+.2*uStorm)*step(position.z,uAmt);}`, fragmentShader: COMMON + `varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uHor*(.75+.55*uStorm)*mix(vec3(1.),vec3(1.0,.88,.72),min(uSand,1.))+uSunCol*.35,vA*smoothstep(.5,.12,d)*(1.-.55*min(uSand,1.)*(1.-uJun))*(1.+.25*uJun*uStorm));}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    // bursts
    const M = this.M = 1200; this.k = 0; const h = new T.BufferGeometry(); this.pos = new T.BufferAttribute(new Float32Array(M * 3), 3); this.vel = new T.BufferAttribute(new Float32Array(M * 3), 3); this.inf = new T.BufferAttribute(new Float32Array(M * 4).fill(-99), 4); h.setAttribute('position', this.pos); h.setAttribute('vel', this.vel); h.setAttribute('inf', this.inf);
    this.puffs = new T.Points(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: COMMON + `attribute vec3 vel;attribute vec4 inf;uniform float uH;varying float vA;varying float vK;void main(){float t=uTime-inf.x,L=inf.y;float k=t/L;vec3 q=position+vel*(1.-exp(-t*2.6))/2.6*1.6;q.y-=abs(inf.w-1.)<.5?-.12*t:(inf.w>1.5?7.:1.9)*t*t*.5;q.xz+=uWind*t*.35;vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(inf.z*(1.+k*2.6)*uH/-v.z,uH*.4);vA=(k<0.||k>1.)?0.:(1.-k)*(1.-k)*smoothstep(0.,.08,k);vK=inf.w;if(vA<=0.)gl_Position=vec4(2.,2.,2.,1.);}`, fragmentShader: COMMON + `varying float vA,vK;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);vec3 c=uHor*.62+uSunCol*.42;if(vK<.5)c*=mix(mix(vec3(1.12),vec3(.62,.72,.88),smoothstep(.15,.85,gl_PointCoord.y)),uSandC*mix(1.35,.8,smoothstep(.15,.85,gl_PointCoord.y)),min(uSand,1.));if(vK>1.5)c*=1.15;gl_FragColor=vec4(c,vA*a*(vK>1.5?.5:vK>.5?.13:.55-.2*min(uSand,1.)));}` })); this.puffs.frustumCulled = false; this.puffs.renderOrder = 19;
  }
  burst(p, n, sp, size = .05, up = 1, dir = null, breath = 0, life = .9) { for (let i = 0; i < n; i++) { const k = this.k = (this.k + 1) % this.M, a = Math.random() * 6.28, s = sp * (.3 + Math.random()); this.pos.setXYZ(k, p.x + Math.cos(a) * size, p.y, p.z + Math.sin(a) * size); this.vel.setXYZ(k, (dir ? dir.x : 0) + Math.cos(a) * s, up * sp * (.3 + Math.random()), (dir ? dir.z : 0) + Math.sin(a) * s); this.inf.setXYZW(k, U.uTime.value, life * (.6 + Math.random() * .7), size * (.6 + Math.random()), breath); } this.pos.needsUpdate = this.vel.needsUpdate = this.inf.needsUpdate = true; }
}

export function noiseTexture() {
  // R,G: tiling fbm; B: tiling crack (cell edge) pattern
  const S = 256, d = new Uint8Array(S * S * 4), r = rng(1234), f = [0, 1].map(() => { const a = new Float32Array(S * S); let w = .5; for (let n = 8; n <= 128; n *= 2, w *= .55) { const g = Float32Array.from({ length: n * n }, r); for (let y = 0; y < S; y++)for (let x = 0; x < S; x++) { const u = x / S * n, v = y / S * n, i = u | 0, j = v | 0; let p = u - i, q = v - j; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q); const I = (i + 1) % n, J = (j + 1) % n; a[y * S + x] += w * lerp(lerp(g[j * n + i], g[j * n + I], p), lerp(g[J * n + i], g[J * n + I], p), q); } } let mn = 9, mx = -9; for (const v of a) { mn = Math.min(mn, v); mx = Math.max(mx, v); } return a.map(v => (v - mn) / (mx - mn)); });
  const P = Array.from({ length: 36 }, (_, i) => [(i % 6 + r()) / 6, ((i / 6 | 0) + r()) / 6]);
  for (let y = 0; y < S; y++)for (let x = 0; x < S; x++) { let a = 9, b = 9; for (const [px, py] of P) { let dx = Math.abs(x / S - px + (f[0][y * S + x] - .5) * .05), dy = Math.abs(y / S - py); dx = Math.min(dx, Math.abs(1 - dx)); dy = Math.min(dy, 1 - dy); const e = Math.hypot(dx, dy); if (e < a) { b = a; a = e; } else if (e < b) b = e; } const i = (y * S + x) * 4; d[i] = f[0][y * S + x] * 255; d[i + 1] = f[1][y * S + x] * 255; d[i + 2] = 255 * clamp(1 - (b - a) * 9, 0, 1); d[i + 3] = 255; }
  const t = new T.DataTexture(d, S, S); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
