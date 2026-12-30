// World: terrain, light, sky, forest, rocks, grass, snowfall, tracks in the snow.
import * as T from 'three';
import { paint } from './ground.js';

export const SIZE = 4096, N = 1024, CELL = 4;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
const C = (r, g, b) => new T.Color(r, g, b);

// Every land has its own height map, light, sky and plants. land: how the ground materials mix (js/ground.js):
// cold [bare ground, dry grass], desert [sand, dry lake beds, dark stone pavement]. sky: the photograph for each hour (js/sky.js)
export const BIOMES = {
  snow:  { land: [.13, .10, 0], high: [60, 200, 4, .80, .80], min: -61.7219, max: 1272.4508, lake: null, trees: .24, treeline: 120, rocks: 1.0, grass: .35, sunAz: 2.35, sunEl: .30, sky: { dawn: 'canyon', noon: 'cumulus', dusk: 'fire' }, fog: .00018, fall: .006, snowfall: .35, detail: 1.2, seed: 11 },
  tiger: { land: [.10, .16, 0], high: [25, 110, 4, .80, .90], min: -8.686, max: 571.74, lake: -8.686, trees: 1.0, treeline: 210, rocks: .3, grass: .8, sunAz: .75, sunEl: .20, sky: { dawn: 'gold', noon: 'cumulus', dusk: 'shore' }, fog: .00046, fall: .02, snowfall: .55, detail: .8, seed: 22 },
  lynx:  { land: [.02, .10, 0], high: [25, 110, 4, .80, .90], min: -.4718, max: 680.79, lake: -.4718, trees: .72, treeline: 230, rocks: .5, grass: .6, sunAz: 4.2, sunEl: .36, sky: { dawn: 'flock', noon: 'cumulus', dusk: 'fire' }, fog: .00048, fall: .016, snowfall: 1.0, detail: .9, seed: 33 },
  puma:  { land: [.30, .22, 0], high: [35, 150, 4, .80, .80], min: -7.398, max: 1105.3, lake: -7.398, trees: .32, treeline: 130, rocks: .75, grass: 1.0, sunAz: 5.35, sunEl: .24, sky: { dawn: 'rose', noon: 'cumulus', dusk: 'fire' }, fog: .00026, fall: .009, snowfall: .18, detail: 1.0, seed: 44 },
  // deserts. desert: 1 stone desert with sandy wadis, 2 a sea of dunes
  caracal: { land: [-.12, .06, .8], mesa: [70, 330, 74], carve: [.40, 1.5, 21], min: -2.803, max: 546.93, lake: null, desert: 1, sand: C(.62, .45, .29), trees: .22, treeline: 60, rocks: .8, grass: .80, sunAz: 1.2, sunEl: .27, sky: { dawn: 'canyon', noon: 'clear', dusk: 'fire' }, fog: .00026, fall: .010, snowfall: 0, detail: .8, seed: 55 },
  leopard: { land: [-.26, 0, .6], mesa: [120, 520, 62], carve: [.40, 1.5, 21], min: 1.8398, max: 682.8887, lake: null, desert: 1, sand: C(.58, .41, .25), trees: .26, treeline: 46, rocks: 1.0, grass: .65, sunAz: 4.4, sunEl: .30, sky: { dawn: 'rose', noon: 'clear', dusk: 'fire' }, fog: .00026, fall: .010, snowfall: 0, detail: .8, seed: 77 },
  cheetah: { land: [-.02, .12, .5], mesa: [45, 210, 90], carve: [.35, 1.5, 21], min: -8.3451, max: 419.0587, lake: null, desert: 1, sand: C(.66, .49, .305), trees: .17, treeline: 40, rocks: .28, grass: 1.35, sunAz: .4, sunEl: .24, sky: { dawn: 'plain', noon: 'clear', dusk: 'fire' }, fog: .00034, fall: .012, snowfall: 0, detail: .5, seed: 88 },
  // rain forests: open rivers instead of ice, two kinds of trees and a green undergrowth
  jaguar:  { land: [0, 0, 0], min: -3.4, max: 533.3415, lake: 0, jungle: 1, desert: 0, sand: C(.30, .33, .17), trees: .50, treeline: 420, rocks: .16, grass: .8, plants: .8, palms: .34, sunAz: 1.0, sunEl: .40, sky: { dawn: 'gold', noon: 'tropic', dusk: 'fire' }, fog: .00100, fall: .018, snowfall: .10, detail: .7, seed: 101 },
  ocelot:  { land: [0, 0, 0], min: -3.3934, max: 537.0472, lake: 0, jungle: 1, desert: 0, sand: C(.28, .33, .17), trees: .58, treeline: 460, rocks: .34, grass: .7, plants: 1, palms: .22, sunAz: 3.6, sunEl: .46, sky: { dawn: 'flock', noon: 'tropic', dusk: 'shore' }, fog: .00115, fall: .016, snowfall: .12, detail: .8, seed: 112 },
  clouded: { land: [0, 0, 0], min: -3.3885, max: 546.3771, lake: 0, jungle: 1, desert: 0, sand: C(.30, .33, .18), trees: .52, treeline: 440, rocks: .5, grass: .75, plants: .9, palms: .12, sunAz: 5.2, sunEl: .36, sky: { dawn: 'rocky', noon: 'tropic', dusk: 'fire' }, fog: .00125, fall: .015, snowfall: .10, detail: .8, seed: 123 },
  sand:  { land: [.6, 0, 0], min: -17.379, max: 194.935, lake: null, desert: 2, sand: C(.72, .49, .285), trees: .035, treeline: 26, rocks: .05, grass: .8, sunAz: 3.75, sunEl: .25, sky: { dawn: 'dune', noon: 'clear', dusk: 'shore' }, fog: .00017, fall: .012, snowfall: 0, detail: .22, seed: 66 },
};

// The same land at another hour. The night has no photograph: its sky is painted from these colours.
// mist: how thick it lies in the low places and how fast it thins out upwards. lite, shad: the print of the film, lights and
// shadows. amb: how much of its own colour the light from the sky keeps, tint: the colour it gets besides, env: its strength. veil: glow of the air in front of the sun. blue: how far the eye loses the colours at night
export const TIMES = {
  dawn: { name: 'זריחה', sight: 1, mist: [.0030, .115], lite: C(1.05, 1.0, .93), shad: C(.94, .985, 1.08), amb: .95, env: .78, expo: .86, veil: .26 },
  noon: { name: 'צהריים', sight: 1.05, el: .78, expo: .63, mist: [0, .1], lite: C(1.02, 1.0, .97), shad: C(.97, 1.0, 1.05), amb: .70, veil: .24 },
  dusk: { name: 'שקיעה', sight: .92, low: 1, mist: [.0016, .10], lite: C(1.06, .99, .90), shad: C(.97, .95, 1.09), amb: 1, env: .82, expo: .90, veil: .34 },
  night: { name: 'לילה', sight: .72, el: .52, sun: C(.62, .78, 1.0), sunI: 1.25, lum: .24, zenith: C(.0085, .019, .050), horizon: C(.030, .055, .105), glow: C(.045, .062, .095), cloud: .3, night: 1, blue: .42, expo: 1.55, mist: [.0022, .11], lite: C(1, 1, 1), shad: C(1, 1, 1), amb: 1, veil: .3 },
};
// what differs over snow, which stays white where the sun strikes it and blue where it does not (white: how far the sun is from its own
// colour), in the dry air of the desert and in the damp air of the forest. key: how bright a view should look on the whole, in stops; the eye
// opens more than halfway to it in the shade of a mountain and closes a little on snow in full sun
export const COLD = { dawn: { amb: .38, tint: [.77, .97, 1.32], white: .15, mist: [.0016, .115], key: .2 }, noon: { amb: .5, tint: [.87, .98, 1.17], key: .25 }, dusk: { amb: .5, tint: [.85, .96, 1.22], white: .16, key: 0 }, night: { key: -1.8 } };
export const DESERT = { dawn: { amb: .7, tint: [.88, .98, 1.18], mist: [.0007, .06], key: -.3 }, noon: { key: -.2, expo: .60, lite: C(1.05, 1.0, .92) }, dusk: { amb: .7, tint: [.88, .97, 1.2], mist: [.0007, .05], key: -.7 }, night: { horizon: C(.040, .054, .088), cloud: .08, amb: .5, tint: [.72, .94, 1.4], sun: C(.62, .78, 1.0), blue: .35, lite: C(1.06, 1.0, .92), shad: C(.88, .97, 1.14), mist: [0, .1], key: -2.1 } };
export const JUNGLE = { dawn: { mist: [.0036, .10], env: 1, expo: .95, key: -1.5 }, noon: { el: .86, expo: .86, mist: [.0006, .09], key: -1.2 }, dusk: { mist: [.0030, .09], env: 1.05, expo: 1, key: -1.55 }, night: { horizon: C(.029, .052, .072), sunI: 1.4, mist: [.0040, .10], key: -2.75 } };
// ---------- uniforms shared by every material ----------
export const U = {
  uTime: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunV: { value: new T.Vector3(0, 1, 0) }, uMist: { value: new T.Vector4(0, .1, 0, 0) }, uSunCol: { value: C(1, 1, 1) }, uZen: { value: C(0, 0, 0) }, uHor: { value: C(1, 1, 1) }, uGlow: { value: C(1, 1, 1) },
  uFog: { value: new T.Vector4(.0003, .01, 0, 0) }, uLM: { value: null }, uCloud: { value: .5 }, uWind: { value: new T.Vector2(1, 0) }, uCenter: { value: new T.Vector3() }, uSense: { value: 0 },
  tNoise: { value: null }, uDrift: { value: new T.Vector2() }, uStorm: { value: 0 }, uNight: { value: 0 }, uSand: { value: 0 }, uSandC: { value: C(1, 1, 1) }, uJun: { value: 0 }, uFall: { value: 0 }, uAmbS: { value: 1 }, uAmbT: { value: C(1, 1, 1) }, uShade: { value: 0 }, uTS: { value: null }, uSR: { value: 38 },
};
// what still water mirrors: the last picture that was drawn (with its depth), and the photograph of the sky
export const REF = { tPrev: { value: null }, uPVP: { value: new T.Matrix4() }, uRefN: { value: 0 }, tSky: { value: null }, uPhoto: { value: 0 }, uSkyK: { value: .5 } };
export const PHOTO = /* glsl */`uniform float uPhoto,uSkyK;uniform sampler2D tSky;
vec3 photo(vec3 v){vec2 h=v.xz,s=uSun.xz;float a=atan(h.x*s.y-h.y*s.x,dot(h,s));vec3 c=textureLod(tSky,vec2(a*.15915494+.5,pow(max(asin(clamp(v.y,0.,1.))*.63661977,1e-5),uSkyK)),0.).rgb;c*=c;return 1.6*c/(1.-min(c,vec3(.955)));}
`;
export const COMMON = /* glsl */`
uniform float uTime,uFall,uAmbS,uShade,uCloud,uSense,uStorm,uNight,uSand,uJun;uniform vec2 uDrift;uniform vec3 uAmbT,uSandC,uSun,uSunV,uSunCol,uZen,uHor,uGlow,uCenter;uniform vec4 uFog,uMist;uniform sampler2D uLM,tNoise,uTS;uniform float uSR;uniform vec2 uWind;
`;
export const FOG = /* glsl */`
vec3 hazeColor(vec3 v){float m=max(dot(v,uSunV),0.),q=m*m;return uHor+uGlow*(.70*q*q*q+.30*q);}
// blue light scatters first: far ridges turn blue long before they fade away. In the low places lies mist, thick here and thin there
vec3 applyFog(vec3 c,vec3 wp){vec3 d=wp-cameraPosition;float L=length(d);vec3 v=d/L;float b=uFog.y,dy=d.y*b;float t=abs(dy)>1e-3?(1.-exp(-dy))/dy:1.;
 float od=uFog.x*L*exp(-max(cameraPosition.y-uFog.z,-20.)*b)*t+L*.000055,ml=0.;
 if(uMist.x>0.){float e=uMist.y,y0=cameraPosition.y-uMist.z,dm=max(d.y,-max(y0,0.)-12.)*e;ml=uMist.x*L*exp(-max(y0,-6.)*e)*(abs(dm)>1e-3?(1.-exp(-dm))/dm:1.)*smoothstep(4.,55.,L)*(.25+1.5*smoothstep(.32,.70,texture2D(tNoise,wp.xz/380.+uDrift*.0007).r));}
 vec3 f=1.-exp(-od*mix(vec3(.72,.95,1.35),vec3(1.),uStorm)-ml);return mix(c,hazeColor(v),f);}
// how much sun (x) and open sky (y) a place gets; clouds drift across the sun
vec2 lightMap(vec3 wp){vec2 l=texture2D(uLM,wp.xz/4096.+.5).rg;if(uShade>0.)l.x*=1.-uShade*smoothstep(.50,.66,texture2D(tNoise,(wp.xz-uSun.xz/max(uSun.y,.15)*wp.y)/1900.-uDrift*.0011).r);return l;}
`;
// the stock light loop, with the light map in it and the sunlight that arrives kept for leaves and snow to use
// Shadow edges: a smooth tent over 5x5 texels from nine filtered reads (3x3 from four when the radius is small).
// three.js turns its five reads by a random angle in every pixel, which shows as a fine mesh of dots along every shadow.
{
  const C = T.ShaderChunk, k = 'float getShadow( sampler2DShadow', s = C.shadowmap_pars_fragment, i = s.indexOf(k), j = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', i);
  if (i > 0 && j > i) C.shadowmap_pars_fragment = s.slice(0, i) + `float getShadow( sampler2DShadow m, vec2 size, float strength, float bias, float radius, vec4 c ) {
 c.xyz /= c.w;
 #ifdef USE_REVERSED_DEPTH_BUFFER
  c.z -= bias;
 #else
  c.z += bias;
 #endif
 if ( c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1. ) return 1.;
 vec2 q = c.xy * size, b = floor( q + .5 ), f = q + .5 - b, t = 1. / size; b = ( b - .5 ) * t; float r;
 #define SH( x, y ) texture( m, vec3( b + vec2( x, y ), c.z ) )
 if ( radius > 1. ) {
  vec3 u = vec3( 4. - 3. * f.x, 7., 1. + 3. * f.x ), v = vec3( 4. - 3. * f.y, 7., 1. + 3. * f.y ), x = vec3( ( 3. - 2. * f.x ) / u.x - 2., ( 3. + f.x ) / 7., f.x / u.z + 2. ) * t.x, y = vec3( ( 3. - 2. * f.y ) / v.x - 2., ( 3. + f.y ) / 7., f.y / v.z + 2. ) * t.y;
  r = ( v.x * ( u.x * SH( x.x, y.x ) + u.y * SH( x.y, y.x ) + u.z * SH( x.z, y.x ) ) + v.y * ( u.x * SH( x.x, y.y ) + u.y * SH( x.y, y.y ) + u.z * SH( x.z, y.y ) ) + v.z * ( u.x * SH( x.x, y.z ) + u.y * SH( x.y, y.z ) + u.z * SH( x.z, y.z ) ) ) / 144.;
 } else {
  vec2 u = vec2( 3. - 2. * f.x, 1. + 2. * f.x ), v = vec2( 3. - 2. * f.y, 1. + 2. * f.y ), x = vec2( ( 2. - f.x ) / u.x - 1., f.x / u.y + 1. ) * t.x, y = vec2( ( 2. - f.y ) / v.x - 1., f.y / v.y + 1. ) * t.y;
  r = ( v.x * ( u.x * SH( x.x, y.x ) + u.y * SH( x.y, y.x ) ) + v.y * ( u.x * SH( x.x, y.y ) + u.y * SH( x.y, y.y ) ) ) / 16.;
 }
 return mix( 1., r, strength );
}
` + s.slice(j);
}
const LIGHTS = (() => { const s = T.ShaderChunk.lights_fragment_begin, k = 'getDirectionalLightInfo( directionalLight, directLight );', i = s.indexOf(k) + k.length, j = s.indexOf('RE_Direct(', i); return s.slice(0, i) + 'directLight.color*=gLM.x;' + s.slice(i, j) + 'gSunL=directLight.color;' + s.slice(j); })();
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
      .replace('#include <lights_fragment_begin>', 'vec2 gLM=lightMap(vWP);vec3 gSunL=vec3(0.);\n' + LIGHTS)
      .replace('#include <lights_fragment_end>', 'irradiance=mix(vec3(dot(irradiance,vec3(.2126,.7152,.0722))),irradiance,uAmbS)*uAmbT;\n#include <lights_fragment_end>')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.35,1.,gLM.g)*mix(vec3(1.),vec3(1.60,1.18,.80),uStorm*(1.-min(uSand,1.)));reflectedLight.indirectSpecular*=gLM.g*gLM.g;' + (o.fLit || ''))
      .replace('#include <tonemapping_fragment>', (o.fOut || '') + 'gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWP);');
    if (o.fColor) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', o.noMap ? o.fColor : '#include <map_fragment>\n' + o.fColor);
    if (o.fNormal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
    if (o.fRough) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.fRough);
  };
  const key = o.key || 'std'; mat.customProgramCacheKey = () => key;
  return mat;
}

// ---------- terrain ----------
const HGLSL = /* glsl */`
uniform sampler2D tH,tD,tG,tDG;uniform vec3 uHP; // lake, detail, -
vec4 bw(float t){float t2=t*t,t3=t2*t;return vec4(1.-3.*t+3.*t2-t3,4.-6.*t2+3.*t3,1.+3.*t+3.*t2-3.*t3,t3)/6.;}
float baseH(vec2 p){vec2 q=p/4.+512.;vec2 i=floor(q),f=q-i;vec4 a=bw(f.x),b=bw(f.y);float s=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=texelFetch(tH,clamp(ivec2(i)+ivec2(x-1,y-1),ivec2(0),ivec2(1023)),0).r*a[x]*b[y];return s;}
float detH(vec2 p){vec2 q=p*4.;vec2 i=floor(q),f=q-i;ivec2 a=ivec2(i)&255,b=(a+1)&255;return mix(mix(texelFetch(tD,a,0).r,texelFetch(tD,ivec2(b.x,a.y),0).r,f.x),mix(texelFetch(tD,ivec2(a.x,b.y),0).r,texelFetch(tD,b,0).r,f.x),f.y);}
`;
export class Terrain {
  constructor(q, ground) {
    this.q = q; this.ground = ground; this.group = new T.Group();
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
    this.u = { tH: { value: null }, tD: { value: this.tD }, tG: { value: null }, tDG: { value: this.tDG }, uHP: { value: new T.Vector3() }, tSnowN: { value: null }, tTrail: { value: null }, uTrail: { value: new T.Vector2() }, uLand: { value: new T.Vector4() }, tA: ground.tA, tB: ground.tB }; this.pool();
  }
  async load(name, b, tx) {
    this.b = b; const blob = await (await fetch(`assets/h_${name}.png`)).blob();
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0); const px = cx.getImageData(0, 0, N, N).data;
    const H = this.H = new Float32Array(N * N), F = this.flow = new Uint8Array(N * N), s = (b.max - b.min) / 65535;
    for (let i = 0; i < N * N; i++) { H[i] = b.min + ((px[i * 4] << 8) | px[i * 4 + 1]) * s; F[i] = px[i * 4 + 2]; }
    if (b.mesa) { this.mesa(b.seed, b.mesa); this.wear(b.mesa[0] * .5, 5, .12); } else if (b.jungle) this.wear(60, 4, .25); else if (b.high) { this.ease(...b.high); this.wear(b.high[0], 3, .45); }
    if (b.desert === 2) this.dunes(b.seed); else this.carve(b.seed, ...(b.carve || []));
    const G = this.G = new Float32Array(N * N * 2), hg = new Uint16Array(N * N * 4), hf = T.DataUtils.toHalfFloat, at = (x, y) => H[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
    for (let y = 0; y < N; y++)for (let x = 0; x < N; x++) {
      const i = y * N + x, gx = ((at(x + 1, y - 1) - at(x - 1, y - 1)) + 4 * (at(x + 1, y) - at(x - 1, y)) + (at(x + 1, y + 1) - at(x - 1, y + 1))) / 48, gy = ((at(x - 1, y + 1) - at(x - 1, y - 1)) + 4 * (at(x, y + 1) - at(x, y - 1)) + (at(x + 1, y + 1) - at(x + 1, y - 1))) / 48;
      G[i * 2] = gx; G[i * 2 + 1] = gy; hg[i * 4] = hf(gx); hg[i * 4 + 1] = hf(gy); hg[i * 4 + 2] = hf(F[i] / 255); hg[i * 4 + 3] = hf(H[i]);
    }
    for (const k of ['tH', 'tG']) this.u[k].value?.dispose();
    const t = new T.DataTexture(H, N, N, T.RedFormat, T.FloatType); t.needsUpdate = true; this.u.tH.value = t;
    const g = new T.DataTexture(hg, N, N, T.RGBAFormat, T.HalfFloatType); g.minFilter = T.LinearMipmapLinearFilter; g.magFilter = T.LinearFilter; g.generateMipmaps = true; g.anisotropy = 8; g.needsUpdate = true; this.u.tG.value = g;
    this.lake = b.lake; this.u.uHP.value.set(b.lake === null ? -9999 : b.lake, b.detail, 0);
    this.wet = !!b.jungle; this.water.visible = this.wet; this.water.position.y = b.lake || 0; this.u.tSnowN.value = tx.snow_n; this.u.uLand.value.set(...b.land, 0);
    const w = b.jungle ? 'jungle' : b.desert ? 'dry' : 'cold'; if (w !== this.world) { this.world = w; if (this.levels) this.rebuild(); else this.build(); }
  }
  // high mountains: the small teeth between the gullies melt into great faces, where snow can lie
  ease(lo, hi, r, k, tall) {
    const H = this.H; let A = Float32Array.from(H), B = new Float32Array(N * N);
    for (let n = 0; n < 3; n++) for (const d of [1, N]) {
      for (let u = 0; u < N; u++) { const o = d === 1 ? u * N : u; let s = A[o] * (r + 1); for (let x = 0; x < r; x++) s += A[o + x * d]; for (let x = 0; x < N; x++) { s += A[o + Math.min(x + r, N - 1) * d] - A[o + Math.max(x - r - 1, 0) * d]; B[o + x * d] = s / (2 * r + 1); } }
      [A, B] = [B, A];
    }
    for (let i = 0; i < N * N; i++) { const m = smooth(lo, hi, A[i]); if (m <= 0) continue; const h = H[i] + (A[i] - H[i]) * m * k; H[i] = h - Math.max(0, h - hi) * (1 - tall); }
  }
  // smaller dunes on the backs of the great ones: a long rise into the wind, a knife edge, a steep slide behind it.
  // Low parts of a ridge travel faster, which bends it into sickles
  dunes(seed) {
    const H = this.H, r = rng(seed * 13 + 7), S = 64, R = Float32Array.from({ length: S * S }, r), nz = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = i & 63, b = j & 63, c = a + 1 & 63, d = b + 1 & 63; return lerp(lerp(R[b * S + a], R[b * S + c], f), lerp(R[d * S + a], R[d * S + c], f), g); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = (x - 512) * CELL, b = (y - 512) * CELL; let h = 0;
      for (const [len, tall, o] of [[118, 8.5, 0], [47, 3.0, 21]]) {
        const m = smooth(.30, .72, nz(a / (len * 1.9) + o, b / (len * 1.9)) * .7 + nz(a / (len * .8) + 9, b / (len * .8) + o) * .3); if (m <= .01) continue;
        const f = ((a + b) * .7071 + (nz(a / (len * 1.5) + o + 5, b / (len * 1.5)) - .5) * len * 1.5 - (1 - m) * len * .42) / len, u = f - Math.floor(f), k = .80; h += tall * m * (u < k ? Math.pow(u / k, 1.5) : 1 - (u - k) / (1 - k));
      } H[y * N + x] += h;
    }
  }
  // wind and rain leave no needles standing: whatever is narrower than r cells to each side is worn down
  wear(lo, r, keep) {
    const H = this.H; let A = Float32Array.from(H), B = Float32Array.from(H);
    for (const s of [1, -1]) for (let k = 0; k < r; k++) {
      for (let y = 1; y < N - 1; y++) for (let i = y * N + 1, e = i + N - 2; i < e; i++) {
        let v = A[i] * s, w; if (H[i] < lo) { B[i] = A[i]; continue; }
        if ((w = A[i - 1] * s) < v) v = w; if ((w = A[i + 1] * s) < v) v = w; if ((w = A[i - N] * s) < v) v = w; if ((w = A[i + N] * s) < v) v = w;
        if (k & 1) { if ((w = A[i - N - 1] * s) < v) v = w; if ((w = A[i - N + 1] * s) < v) v = w; if ((w = A[i + N - 1] * s) < v) v = w; if ((w = A[i + N + 1] * s) < v) v = w; }
        B[i] = v * s;
      } [A, B] = [B, A];
    }
    for (let i = 0; i < N * N; i++) if (H[i] > A[i]) H[i] = A[i] + (H[i] - A[i]) * keep;
  }
  // desert mountains end in flat tops where hard rock lies over soft: heights are cut off at a slowly changing level
  mesa(seed, [lo, hi, wide]) {
    const H = this.H, r = rng(seed * 17 + 3), S = 64, R = Float32Array.from({ length: S * S }, r), nz = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = i & 63, b = j & 63, c = a + 1 & 63, d = b + 1 & 63; return lerp(lerp(R[b * S + a], R[b * S + c], f), lerp(R[d * S + a], R[d * S + c], f), g); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = H[i]; if (h < lo * .6) continue; const n = nz(x / wide, y / wide) * .62 + nz(x / wide * 2.7 + 9, y / wide * 2.7) * .38, cap = lo + (hi - lo) * smooth(.28, .74, n) + (nz(x * .09, y * .09) - .5) * 7, k = 16, d = clamp((h - cap) / k, -1, 1); H[i] = h < cap - k ? h : (d >= 1 ? cap : h - k * (d + 1) * (d + 1) / 4) + Math.max(0, h - cap) * .07; }
  }
  // steep faces get gullies, buttresses and ledges; meadows stay untouched
  carve(seed, gully = 1, step = 1, tall = 17) {
    const H = this.H, r = rng(seed * 31 + 5), S = 256, R = Float32Array.from({ length: S * S }, r), nz = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = i & 255, b = j & 255, c = a + 1 & 255, d = b + 1 & 255; return lerp(lerp(R[b * S + a], R[b * S + c], f), lerp(R[d * S + a], R[d * S + c], f), g); };
    const O = Float32Array.from(H); for (let y = 1; y < N - 1; y++)for (let x = 1; x < N - 1; x++) {
      const i = y * N + x, sl = Math.hypot(O[i + 1] - O[i - 1], O[i + N] - O[i - N]) / (2 * CELL), m = smooth(.55, 1.25, sl); if (m <= 0) continue;
      const wx = x + nz(x * .06, y * .06) * 9, wy = y + nz(x * .06 + 40, y * .06 + 9) * 9; let v = 0; for (const [f, a] of [[.045, 20], [.1, 11], [.21, 5.5], [.43, 2.4]]) { const n = 1 - Math.abs(2 * nz(wx * f, wy * f) - 1); v += (n * n - .33) * a; }
      const t = (O[i] + nz(x * .05, y * .05) * 34) / tall, u = t - Math.floor(t), ledge = (smooth(.12, .88, u) - u) * .88 * tall * step; H[i] = O[i] + m * (v * gully + ledge * smooth(.6, 1, sl));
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
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...REF, tG: this.u.tG, tSnowN: this.u.tSnowN, uHP: this.u.uHP, uRip: this.rip }, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: COMMON + FOG + PHOTO + /* glsl */`uniform sampler2D tG,tSnowN,tPrev;uniform mat4 uPVP;uniform int uRefN;uniform vec3 uHP;uniform vec4 uRip;varying vec3 vW;
// follows the mirrored ray through the last picture until it meets something; rays that meet nothing show what
// stands at their vanishing point: the far bank and the sky. a: how sure
float rim(vec2 u){vec2 f=smoothstep(vec2(0.),vec2(.10,.05),u)*(1.-smoothstep(vec2(.90,.88),vec2(1.),u));return f.x*f.y;}
vec4 mirror(vec3 p,vec3 r){float h=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),t=.40+.35*h,l=0.,g=1.+7.2/float(max(uRefN,1));
 for(int i=0;i<uRefN;i++){vec4 c=uPVP*vec4(p+r*t,1.);if(c.w<.05)break;vec2 u=c.xy/c.w*.5+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float d=c.w-textureLod(tPrev,u,0.).a;
  if(d>0.&&d<.5+(t-l)*1.3){float a=l,b=t,e=d;for(int k=0;k<5;k++){float m=(a+b)*.5;vec4 q=uPVP*vec4(p+r*m,1.);vec2 w=q.xy/q.w*.5+.5;float f=q.w-textureLod(tPrev,w,0.).a;if(f>0.){b=m;u=w;e=f;}else a=m;}
   if(e<.35+b*.05)return vec4(textureLod(tPrev,u,clamp(log2(1.+b*.16),.4,2.2)).rgb,rim(u));}
  l=t;t*=g;}
 vec4 c=uPVP*vec4(r,0.);if(c.w<.02)return vec4(0.);vec2 u=c.xy/c.w*.5+.5;vec4 s=textureLod(tPrev,clamp(u,0.,1.),1.6);return vec4(s.rgb,rim(clamp(u,0.,1.))*smoothstep(22.,48.,s.a));}
void main(){vec2 P=vW.xz;float dep=uHP.x-texture2D(tG,(P/4.+512.5)/1024.).a;if(dep<-.4)discard;vec2 lm=lightMap(vW);vec3 V=cameraPosition-vW;float D=length(V);V/=D;
 vec2 w1=texture2D(tSnowN,P/7.3+vec2(uTime*.010,uTime*.016)).xy,w2=texture2D(tSnowN,mat2(.8,.6,-.6,.8)*P/2.9-vec2(uTime*.021,-uTime*.012)).xy,w3=texture2D(tSnowN,P.yx/23.+uTime*.006).xy;
 vec2 n=(w1+w2*(.6+uStorm)+w3-(2.6+uStorm)*.5)*(.17+.16*uStorm);vec2 q=P-uRip.xy;float d=length(q)+.001;n+=q/d*sin(d*17.-uTime*8.)*exp(-d*1.1)*uRip.z*.30;
 vec3 N=normalize(vec3(-n.x,1.,-n.y));float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);
 vec3 sk=mix(uHor,uZen,1.-exp(-R.y*3.6))+uGlow*.35*pow(max(dot(R,uSun),0.),6.);if(uPhoto>.5)sk=mix(mix(photo(R),hazeColor(R),exp(-R.y*22.)),hazeColor(R),uStorm*.92);
 float az=atan(R.x,R.z);float wall=1.-smoothstep(.06,.34,R.y+(texture2D(tNoise,vec2(az*.63662,.3)).r-.5)*.30);
 vec3 amb=uHor*.55+uSunCol*(.25+1.1*max(uSun.y,0.)*lm.r);sk=mix(sk,mix(amb*vec3(.040,.066,.022)*2.6,uHor*.6,.18),wall*.80);
 vec4 mi=mirror(vW,normalize(reflect(-V,normalize(vec3(-n.x*.55,1.,-n.y*.55)))));
 sk+=uSunCol*lm.r*(1.-uStorm)*7.*pow(max(dot(R,uSun),0.),420.);sk=mix(sk,min(mi.rgb,vec3(6.)),mi.a);
 vec3 body=amb*mix(vec3(.105,.092,.045),vec3(.040,.052,.026),1.-exp(-max(dep,0.)*.9));float a=1.-exp(-max(dep,0.)*1.9);
 float al=1.-(1.-a)*(1.-F);vec3 c=(body*a*(1.-F)+sk*F)/max(al,.02);al*=smoothstep(-.02,.10,dep);gl_FragColor=vec4(applyFog(c,vW),al);}` });
    this.water = new T.Mesh(new T.PlaneGeometry(7000, 7000, 24, 24).rotateX(-Math.PI / 2), m); this.water.frustumCulled = false; this.water.visible = false; this.water.renderOrder = 12;
  }
  // sun visibility (R) and sky visibility (G) for the whole mountain, swept along the sun direction;
  // B, A: how far a place stands out above its surroundings
  light(sun, trees) {
    const H = this.H, S = new Float32Array(N * N).fill(-1e9), out = new Uint8Array(N * N * 4), ax = Math.abs(sun.x) > Math.abs(sun.z), hl = Math.hypot(sun.x, sun.z);
    const maj = ax ? sun.x : sun.z, min = ax ? sun.z : sun.x, sg = Math.sign(maj), sl = min / Math.abs(maj), drop = CELL * Math.hypot(1, sl) * sun.y / hl;
    const id = (a, b) => ax ? b * N + a : a * N + b;
    for (let k = 1; k < N; k++) { const a = sg > 0 ? N - 1 - k : k, p = a + sg; for (let b = 0; b < N; b++) { const w = clamp(b + sl, 0, N - 1.001), i = w | 0, f = w - i, u = id(p, i), v = id(p, Math.min(i + 1, N - 1)); S[id(a, b)] = Math.max(lerp(H[u], H[v], f), lerp(S[u], S[v], f)) - drop; } }
    // broad blur for ambient occlusion
    let A = Float32Array.from(H), B = new Float32Array(N * N); const rad = 9;
    for (const h of [1, 0]) { for (let y = 0; y < N; y++) { let s = 0; const g = (x) => h ? A[y * N + clamp(x, 0, N - 1)] : A[clamp(x, 0, N - 1) * N + y]; for (let x = -rad; x <= rad; x++)s += g(x); for (let x = 0; x < N; x++) { B[h ? y * N + x : x * N + y] = s / (2 * rad + 1); s += g(x + rad + 1) - g(x - rad); } } [A, B] = [B, A]; }
    for (let i = 0; i < N * N; i++) { out[i * 4] = 255 * smooth(-3.5, 2.5, H[i] - S[i]); out[i * 4 + 1] = 255 * clamp(1 - (A[i] - H[i]) / 42, .25, 1); out[i * 4 + 2] = clamp(128 + (H[i] - A[i]) * 16, 0, 255); }
    for (let y = 2; y < N - 2; y++)for (let x = 2; x < N - 2; x++) { const i = y * N + x; out[i * 4 + 3] = clamp(128 + (H[i] - (H[i - 2] + H[i + 2] + H[i - 2 * N] + H[i + 2 * N] + H[i - N - 1] + H[i - N + 1] + H[i + N - 1] + H[i + N + 1]) / 8) * 90, 0, 255); }
    for (const t of trees) { const i = Math.round(t.x / CELL + 512), j = Math.round(t.z / CELL + 512); if (i < 1 || j < 1 || i > N - 2 || j > N - 2) continue; for (const [a, b, w] of [[0, 0, .72], [1, 0, .9], [-1, 0, .9], [0, 1, .9], [0, -1, .9]]) { const e = ((j + b) * N + i + a) * 4 + 1; out[e] = this.wet ? Math.max(out[e] * w, Math.min(out[e], 165)) : out[e] * w; } }
    // soft penumbra on broken cliffs, where a 4 m grid would cut hard bright strips
    { const G = this.G, R = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) R[i] = out[i * 4]; for (let y = 3; y < N - 3; y++)for (let x = 3; x < N - 3; x++) { const i = y * N + x; if (Math.abs(G[i * 2]) + Math.abs(G[i * 2 + 1]) < .7) continue; let s = 0; for (let b = -3; b < 4; b++)for (let a = -3; a < 4; a++) s += R[i + b * N + a]; s /= 49; out[i * 4] = s * smooth(20, 150, s); } }
    const t = new T.DataTexture(out, N, N, T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; U.uLM.value?.dispose(); U.uLM.value = t; this.LM = out; this.shade(sun, trees);
  }
  // the shade of every tree on the land, for the distance where no real shadows are drawn. 2 m cells;
  // R: sunlight left on the ground, G: how close the crowns are overhead
  shade(sun, trees) {
    const S = 2048, A = this.ts ||= new Uint8Array(S * S * 2), hl = Math.hypot(sun.x, sun.z) || 1e-3, dx = -sun.x / hl, dz = -sun.z / hl, cot = Math.min(hl / sun.y, 7); for (let i = 0; i < A.length; i += 2) { A[i] = 255; A[i + 1] = 0; }
    for (const t of trees) {
      const rc = t.c, a = Math.hypot(rc, t.ch * cot), y0 = this.base(t.x, t.z); let L = t.cy * cot; for (let i = 0; i < 2; i++) L = clamp((t.cy + y0 - this.base(t.x + dx * L, t.z + dz * L)) * cot, 0, 190);
      const px = (t.x + dx * L) / 2 + 1024, pz = (t.z + dz * L) / 2 + 1024, ex = Math.hypot(a * dx, rc * dz) / 2, ez = Math.hypot(a * dz, rc * dx) / 2, x0 = Math.max(0, Math.ceil(px - ex)), x1 = Math.min(S - 1, px + ex), z1 = Math.min(S - 1, pz + ez), ka = 4 / (a * a), kr = 4 / (rc * rc);
      for (let z = Math.max(0, Math.ceil(pz - ez)); z <= z1; z++) for (let x = x0; x <= x1; x++) { const u = (x - px) * dx + (z - pz) * dz, v = (z - pz) * dx - (x - px) * dz, q = u * u * ka + v * v * kr; if (q < 1) { const i = (z * S + x) * 2; A[i] *= 1 - .80 * Math.min(1, (1 - q) * 1.8); } }
      const cx = t.x / 2 + 1024, cz = t.z / 2 + 1024, r = rc * .55 + .5; for (let z = Math.max(0, Math.ceil(cz - r)); z <= Math.min(S - 1, cz + r); z++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(S - 1, cx + r); x++) { const q = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r); if (q < 1) { const i = (z * S + x) * 2 + 1; A[i] = Math.min(255, A[i] + 230 * (1 - q)); } }
    }
    const W = this.wood ||= new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * 2 * S + x * 2) * 2 + 1; W[y * N + x] = (A[i] + A[i + 2] + A[i + 2 * S] + A[i + 2 * S + 2]) >> 2; }
    if (!U.uTS.value) { const t = U.uTS.value = new T.DataTexture(A, S, S, T.RGFormat); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; } U.uTS.value.needsUpdate = true;
  }
  sunAt(x, z) { const i = clamp(Math.round(z / CELL + 512), 0, N - 1) * N + clamp(Math.round(x / CELL + 512), 0, N - 1); return this.LM[i * 4] / 255; }

  rebuild() { for (const m of [...this.levels, this.rim]) { this.group.remove(m); m.material.dispose(); } this.levels[0].geometry.dispose(); this.rim.geometry.dispose(); this.build(); }
  build() {
    const lt = this.q.tex < 1024, look = paint(this.world, lt), c0 = .25, L = 8; this.levels = [];
    const grid = M => {
      const geo = new T.BufferGeometry(), p = [], ix = []; for (let y = 0; y <= M; y++)for (let x = 0; x <= M; x++)p.push(x - M / 2, 0, y - M / 2);
      for (let y = 0; y < M; y++)for (let x = 0; x < M; x++) { const a = y * (M + 1) + x, b = a + 1, c = a + M + 1, d = c + 1; if ((x + y) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
      geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(ix); return geo;
    }, geo = grid(this.q.grid);
    // squares around the cat, each twice as coarse as the one inside it, and last the rim: all the mountains out to the end of the map, always in place
    for (let k = 0; k <= L; k++) {
      const rim = k === L, M = rim ? 1e9 : this.q.grid, u = { uL: { value: new T.Vector4(0, 0, 32, 0) }, uHole: { value: new T.Vector4(1, 1, -1, -1) }, uM: { value: M / 2 }, uFar: { value: k > 3 ? 1 : k === 3 ? .5 : 0 } };
      const mat = patch(new T.MeshStandardMaterial({ roughness: .9, metalness: 0 }), {
        key: 'terrain_' + this.world + (lt ? '_l' : ''), uniforms: { ...this.u, ...u },
        vPars: HGLSL + 'uniform vec4 uL;uniform float uM;uniform float uFar;varying float vH;',
        vBegin: `vec2 gp=position.xz;float mo=smoothstep(.70,.94,max(abs(gp.x),abs(gp.y))/uM);vec2 od=gp-floor(gp*.5)*2.;vec2 wp=uL.xy+(gp-od*mo)*uL.z;
 float hb=baseH(wp);float k=uHP.x<-999.?1.:smoothstep(uHP.x+.02,uHP.x+1.6,hb);transformed=vec3(wp.x,hb+detH(wp)*.42*uHP.y*k*(1.-uFar*(uFar>.9?1.:2.*mo)),wp.y);vH=hb;`,
        fPars: look.pars, noMap: true, fColor: look.color, fRough: 'roughnessFactor=gRo;', fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', fLit: look.lit,
      });
      mat.defines = { ...mat.defines, uTR: '4096.0' };
      const m = new T.Mesh(rim ? grid(128) : geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.userData = { u, c: c0 * 2 ** k }; m.renderOrder = 10 + k; this.group.add(m); // the land comes last: whatever stands in front of it need not be painted
      if (rim) this.rim = m; else this.levels.push(m);
    }
  }
  update(p) {
    let prev = null; const M = this.q.grid;
    for (const m of this.levels) { const c = m.userData.c, s = 2 * c, x = Math.floor(p.x / s + .5) * s, z = Math.floor(p.z / s + .5) * s; m.userData.u.uL.value.set(x, z, c, 0); if (prev) m.userData.u.uHole.value.set(...prev); const h = M / 2 * c; const i = h - s; prev = [x - i, z - i, x + i, z + i]; }
    this.rim.userData.u.uHole.value.set(...prev);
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

// ---------- snowfall + bursts ----------
export class Snow {
  constructor(n) {
    const g = new T.BufferGeometry(), p = new Float32Array(n * 3), r = rng(9); for (let i = 0; i < n * 3; i++)p[i] = r(); g.setAttribute('position', new T.BufferAttribute(p, 3));
    this.u = { ...U, uAmt: { value: 1 }, uH: { value: 800 } };
    this.mesh = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: COMMON + `uniform float uAmt,uH;varying float vA,vF;void main(){vec3 B=vec3(34.,18.,34.);vF=uJun*step(.5,uNight)*(1.-uStorm);vec3 q=position*B;float s=fract(position.x*91.7);q.y-=uFall*(.7+s*.9)*(1.-.8*min(uSand,1.)*(1.-uJun));q.xz+=uDrift*(1.1+s)*(1.+1.6*min(uSand,1.)*(1.-uJun))*(1.-.6*uJun)+vec2(sin(uTime*.9+position.y*60.),cos(uTime*.8+position.x*70.))*.45;vec3 c=cameraPosition;q=mod(q-c+B*.5,B)-B*.5+c;vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;float d=-v.z;gl_PointSize=clamp((.008+.012*s)*(1.+uStorm*2.2*(1.-uJun))*(1.-.45*uJun*(1.-uStorm))*uH/d,1.,22.);vA=smoothstep(.4,1.6,d)*(1.-smoothstep(11.,17.,d))*(.8+.2*uStorm)*step(position.z,uAmt);if(vF>0.){gl_PointSize=clamp(.36*uH/d,5.,64.);vA=step(fract(position.y*57.3+s*13.1),.55)*smoothstep(1.2,3.,d)*(1.-smoothstep(13.,17.,d))*pow(.5+.5*sin(uTime*(.8+1.5*s)+position.x*310.),3.)*vF;if(vA<.01)gl_Position=vec4(2.,2.,2.,1.);}}`, fragmentShader: COMMON + `varying float vA,vF;void main(){float d=length(gl_PointCoord-.5);if(vF>0.){float g=exp(-d*d*260.),q=smoothstep(.5,.0,d);gl_FragColor=vec4(mix(vec3(.42,.72,.05),vec3(1.7,2.,.6),g)*(1.+3.*g),vA*(g+.22*q*q*q));return;}gl_FragColor=vec4(uHor*(.75+.55*uStorm)*mix(vec3(1.),vec3(1.0,.88,.72),min(uSand,1.))+uSunCol*.35,vA*smoothstep(.5,.12,d)*(1.-.55*min(uSand,1.)*(1.-uJun))*(1.+.25*uJun*uStorm));}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    // bursts
    const M = this.M = 1200; this.k = 0; const h = new T.BufferGeometry(); this.pos = new T.BufferAttribute(new Float32Array(M * 3), 3); this.vel = new T.BufferAttribute(new Float32Array(M * 3), 3); this.inf = new T.BufferAttribute(new Float32Array(M * 4).fill(-99), 4); h.setAttribute('position', this.pos); h.setAttribute('vel', this.vel); h.setAttribute('inf', this.inf);
    this.puffs = new T.Points(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: COMMON + `attribute vec3 vel;attribute vec4 inf;uniform float uH;varying float vA;varying float vK;varying vec2 vR;void main(){vR=fract(vec2(inf.z*91.7+inf.y*13.3,inf.z*57.1));float t=uTime-inf.x,L=inf.y;float k=t/L;vec3 q=position+vel*(1.-exp(-t*2.6))/2.6*1.6;q.y-=abs(inf.w-1.)<.5?-.12*t:(inf.w>1.5?7.:1.9)*t*t*.5;q.xz+=uWind*t*.35;vec4 v=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(inf.z*(1.+k*2.6)*uH/-v.z,uH*.4);vA=(k<0.||k>1.)?0.:(1.-k)*(1.-k*k)*smoothstep(0.,inf.w<.5?.012:.08,k)*smoothstep(.5,1.7,-v.z);vK=inf.w;if(vA<=0.)gl_Position=vec4(2.,2.,2.,1.);}`, fragmentShader: COMMON + `varying float vA,vK;varying vec2 vR;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);if(vK<.5)a=smoothstep(.5,.04,d)*(.30+.70*smoothstep(.0,.50,texture2D(tNoise,gl_PointCoord*.30+vR).r-.08-d*d))*(1.-.70*uJun);vec3 c=uHor*.62+uSunCol*.42;float y=smoothstep(.15,.85,gl_PointCoord.y);vec3 du=mix(uSandC,vec3(dot(uSandC,vec3(.3,.6,.1))),.12)*(1.-.72*uJun);if(vK<.5)c*=mix(mix(vec3(1.85),vec3(1.05,1.15,1.32),y),du*mix(2.35,1.35,y),min(uSand,1.));if(vK>1.5)c*=vK>2.5?mix(vec3(1.8),du*1.9,min(uSand,1.)):vec3(1.15);gl_FragColor=vec4(c,vA*a*(vK>1.5?.5:vK>.5?.13:.72));}` })); this.puffs.frustumCulled = false; this.puffs.renderOrder = 19;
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
