// Shared foundation: quality tiers, global shader uniforms, world data, lighting/fog shader patches.
import * as THREE from 'three';
export { THREE };

export const S = 4096, N = 2048, HALF = S / 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- quality
export const TIERS = {
  low:    { name: 'נמוכה',  px: .8, shadow: 1024, grid: 64, blades: 20000, flowers: .4, twig: 256, atlas: 2048, lod0: 16, lod1: 50, far: 900,  shrub: 80,  ao: 0, msaa: 0, clouds: 3, second: 0, fps: 30 },
  medium: { name: 'בינונית', px: 1,  shadow: 1536, grid: 80, blades: 70000, flowers: .7, twig: 256, atlas: 4096, lod0: 25, lod1: 72, far: 1600, shrub: 130, ao: 1, msaa: 2, clouds: 4, second: 1, fps: 60 },
  high:   { name: 'גבוהה',  px: 1.25, shadow: 2048, grid: 96, blades: 130000, flowers: 1, twig: 512, atlas: 4096, lod0: 33, lod1: 98, far: 2600, shrub: 190, ao: 1, msaa: 4, clouds: 5, second: 1, fps: 60 },
  ultra:  { name: 'קיצונית', px: 1.6, shadow: 3072, grid: 112, blades: 240000, flowers: 1.5, twig: 512, atlas: 4096, lod0: 55, lod1: 150, far: 3500, shrub: 260, ao: 1, msaa: 4, clouds: 6, second: 1, fps: 60 },
};
export const Q = { ...TIERS.high, key: 'high' };
export function setQuality(k) { Object.assign(Q, TIERS[k], { key: k }); }

// ---------------------------------------------------------------- global uniforms (one object shared by every material)
const v3 = (...a) => new THREE.Vector3(...a);
export const U = {
  uTime: { value: 0 }, uSun: { value: v3(0, 1, 0) }, uSunCol: { value: v3(1, 1, 1) },
  uHor: { value: v3(.6, .7, .8) }, uHorSun: { value: v3(1, .8, .6) }, uZen: { value: v3(.2, .4, .8) },
  uFog: { value: .00006 }, uMist: { value: 0 }, uMistY: { value: -120 },
  uCam: { value: v3() }, uPl: { value: v3() }, uWind: { value: new THREE.Vector4(1, 0, .4, 0) },   // dir.xz, strength, phase
  uGreen: { value: 1 }, uBloom: { value: 1 }, uWet: { value: 0 }, uCloud: { value: .4 }, uCloudOff: { value: new THREE.Vector2() }, uFlow: { value: 1 },
  tH: { value: null }, tN: { value: null }, tFar: { value: null }, tFarN: { value: null }, tMask: { value: null }, tDet: { value: null }, tSh: { value: null }, tNoise: { value: null },
  uFarR: { value: new THREE.Vector3() },
};

export const GLSL = /* glsl */`
#define WS ${S.toFixed(1)}
#define WN ${N}
uniform float uTime,uFog,uMist,uMistY,uGreen,uBloom,uWet,uCloud,uFlow; uniform vec3 uSun,uSunCol,uHor,uHorSun,uZen,uCam,uPl,uFarR; uniform vec4 uWind; uniform vec2 uCloudOff;
uniform highp sampler2D tH,tFar; uniform sampler2D tN,tFarN,tMask,tDet,tSh,tNoise;
float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec2 hash22(vec2 p){vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.xx+p3.yz)*p3.zy);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float nearK(vec2 p){vec2 a=abs(p);return 1.-smoothstep(1850.,2036.,max(a.x,a.y));}
float hNear(vec2 p){vec2 t=(p/WS+.5)*float(WN)-.5;vec2 f=fract(t);ivec2 i=ivec2(floor(t)),m=ivec2(WN-1),z=ivec2(0);
 float a=texelFetch(tH,clamp(i,z,m),0).r,b=texelFetch(tH,clamp(i+ivec2(1,0),z,m),0).r,c=texelFetch(tH,clamp(i+ivec2(0,1),z,m),0).r,d=texelFetch(tH,clamp(i+ivec2(1,1),z,m),0).r;
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
vec4 bsp(float t){float t2=t*t,t3=t2*t;return vec4(1.-3.*t+3.*t2-t3,4.-6.*t2+3.*t3,1.+3.*t+3.*t2-3.*t3,t3)/6.;}
float hFar(vec2 p){vec2 t=(p/uFarR.x+.5)*uFarR.y-.5;vec2 f=fract(t);ivec2 i=ivec2(floor(t)),m=ivec2(int(uFarR.y)-1);vec4 wx=bsp(f.x),wy=bsp(f.y);float h=0.;
 for(int y=0;y<4;y++)for(int x=0;x<4;x++)h+=wx[x]*wy[y]*texelFetch(tFar,clamp(i+ivec2(x-1,y-1),ivec2(0),m),0).r;return h;}
float hWorld(vec2 p){float k=nearK(p);if(k>=1.)return hNear(p);if(k<=0.)return hFar(p);return mix(hFar(p),hNear(p),k);}
vec4 maskAt(vec2 p){return texture2D(tMask,p/WS+.5);}
float detAmp(vec4 m){return .045+.26*m.b;}
float groundH(vec2 p){float h=hWorld(p);return h+(textureLod(tDet,p/24.,0.).r)*detAmp(textureLod(tMask,p/WS+.5,0.));}
vec3 nWorld(vec2 p){float k=nearK(p);vec2 a=texture2D(tN,p/WS+.5).rg*2.-1.,b=texture2D(tFarN,p/uFarR.x+.5).rg*2.-1.;vec2 n=mix(b,a,k);return normalize(vec3(n.x,sqrt(max(.02,1.-dot(n,n))),n.y));}
float cloudShadow(vec2 p){vec2 q=(p+uCloudOff)/5200.;float n=texture2D(tNoise,q).r*.65+texture2D(tNoise,q*2.7).g*.35;return mix(1.,.38,smoothstep(1.02-uCloud*.72,1.22-uCloud*.72,n+.28)*smoothstep(.02,.3,uCloud))*mix(1.,.5,smoothstep(.75,1.,uCloud));}
float sunMask(vec3 p){vec2 u=p.xz/12000.+.5;float s=(u.x<0.||u.y<0.||u.x>1.||u.y>1.)?1.:texture2D(tSh,u).r;return s*cloudShadow(p.xz);}
vec3 airlight(vec3 d){float m=max(dot(d,uSun),0.);vec3 c=mix(uHor,uZen,clamp(d.y*1.6,0.,.55));return c+uHorSun*(pow(m,6.)*.45+pow(m,48.)*.5);}
vec3 aerial(vec3 col,vec3 wp){vec3 d=wp-uCam;float L=length(d);d/=max(L,1e-3);
 float b=uFog*exp(-max(uCam.y+150.,0.)/900.);float q=d.y*L/900.;q=abs(q)<1e-3?1e-3:clamp(q,-3.,20.);float od=b*L*(1.-exp(-q))/q;
 // valley mist: exponential layer hugging the wadi floor
 float mh=26.;float a0=exp(-clamp((uCam.y-uMistY)/mh,-2.,12.)),k=d.y*L/mh;k=abs(k)<1e-3?1e-3:k;float mi=uMist*a0*L*(1.-exp(-clamp(k,-5.,30.)))/k;
 vec3 ea=exp(-od*vec3(.75,.95,1.25)),A=airlight(d);float em=exp(-mi);vec3 hz=mix(uHor,uZen,.35),M=mix(vec3(dot(hz,vec3(.25,.55,.2))),hz,.35)*1.05+uHorSun*pow(max(dot(d,uSun),0.),5.)*.35;return (col*ea+A*(1.-ea))*em+M*(1.-em);}
`;

// ---------------------------------------------------------------- patch three's chunks once: sun = 3 player-centred shadow cascades + terrain + clouds
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vWPos;\n#endif\n';
C.fog_vertex = '#ifdef USE_FOG\nvWPos=(inverse(viewMatrix)*mvPosition).xyz;\n#endif\n';
C.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vWPos;\n' + GLSL + '\n#endif\n';
C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=aerial(gl_FragColor.rgb,vWPos);\n#endif\n';
C.lights_pars_begin = C.lights_pars_begin + /* glsl */`
#ifdef FOLIAGE
uniform float uTrans;
#endif
`;
{
  const src = C.lights_fragment_begin, a = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = src.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < 0) throw new Error('three.js light chunk changed');
  C.lights_fragment_begin = src.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
 { DirectionalLight dl=directionalLights[0]; getDirectionalLightInfo(dl,directLight);
   #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 2
   if(receiveShadow){ float sh=1.;
     vec3 c0=vDirectionalShadowCoord[0].xyz,c1=vDirectionalShadowCoord[1].xyz,c2=vDirectionalShadowCoord[2].xyz;
     float e0=max(abs(c0.x-.5),abs(c0.y-.5)),e1=max(abs(c1.x-.5),abs(c1.y-.5)),e2=max(abs(c2.x-.5),abs(c2.y-.5));
     DirectionalLightShadow s;
     if(e2<.495){s=directionalLightShadows[2];if(e1>.44)sh=mix(getShadow(directionalShadowMap[2],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[2]),1.,smoothstep(.40,.49,e2));}
     if(e1<.49&&e0>.44){s=directionalLightShadows[1];sh=mix(getShadow(directionalShadowMap[1],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[1]),sh,smoothstep(.44,.49,e1));}
     if(e0<.49){s=directionalLightShadows[0];sh=mix(getShadow(directionalShadowMap[0],s.shadowMapSize,1.,s.shadowBias,s.shadowRadius,vDirectionalShadowCoord[0]),sh,smoothstep(.44,.49,e0));}
     directLight.color*=sh; }
   #endif
   #ifdef USE_FOG
   directLight.color*=sunMask(vWPos);
   #endif
   #ifdef FOLIAGE
   { float back=saturate(dot(-geometryNormal,directLight.direction)*.6+.4); float vl=pow(saturate(dot(-directLight.direction,geometryViewDir)),5.);
     reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(.86,1.06,.34)*uTrans*fAO*(back*.15+vl*.26); }
   #endif
   RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
 }
#endif
` + src.slice(b);
}

/** Attach the global uniforms + optional shader edits to a material. edit(shader) may do string replacement. */
let hookId = 0;
export function hook(mat, edit, extra = {}) {
  mat.fog = true; const id = 'h' + (hookId++);
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, extra); if (edit) edit(sh); };
  mat.customProgramCacheKey = () => id; return mat;
}
export const V_HEAD = GLSL;   // vertex shaders that need world lookups include this through "#include <common>"
export function vtx(sh, decl, afterBegin, normal) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL + decl);
  if (normal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', normal);
  if (afterBegin) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', afterBegin);
}

// ---------------------------------------------------------------- world data
export const W = { h: null, far: null, m: null, det: null, meta: null, plants: null };
async function gun(url, onb) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const buf = await r.arrayBuffer(); onb && onb(buf.byteLength);
  const u8 = new Uint8Array(buf); if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;      // host already inflated it
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
function undelta(buf, n, lo, hi) {
  const b = new Uint8Array(buf), M = n * n, q = new Uint16Array(M), out = new Float32Array(M);
  for (let i = 0; i < M; i++) q[i] = b[i] | b[M + i] << 8;
  for (let y = 1; y < n; y++) for (let x = 0; x < n; x++) q[y * n + x] += q[(y - 1) * n + x];
  for (let y = 0; y < n; y++) for (let x = 1; x < n; x++) q[y * n + x] += q[y * n + x - 1];
  const k = (hi - lo) / 65535; for (let i = 0; i < M; i++) out[i] = lo + q[i] * k; return out;
}
export const tex = (data, w, h, fmt, type, o = {}) => { const t = new THREE.DataTexture(data, w, h, fmt, type); t.internalFormat = o.internal || null; t.wrapS = t.wrapT = o.wrap || THREE.ClampToEdgeWrapping; t.minFilter = o.min || THREE.NearestFilter; t.magFilter = o.mag || (o.min ? THREE.LinearFilter : THREE.NearestFilter); t.generateMipmaps = !!o.mips; t.anisotropy = o.aniso || 1; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
function normals(h, n, cell) {
  const o = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) { const y0 = Math.max(0, y - 1) * n, y1 = Math.min(n - 1, y + 1) * n; for (let x = 0; x < n; x++) { const x0 = Math.max(0, x - 1), x1 = Math.min(n - 1, x + 1), dx = (h[y * n + x1] - h[y * n + x0]) / ((x1 - x0) * cell), dz = (h[y1 + x] - h[y0 + x]) / ((y1 - y0) / n * cell), l = 1 / Math.sqrt(1 + dx * dx + dz * dz), i = (y * n + x) * 4; o[i] = (-dx * l * .5 + .5) * 255; o[i + 1] = (-dz * l * .5 + .5) * 255; o[i + 2] = l * 255; o[i + 3] = 255; } }
  return o;
}
/** periodic value-noise fbm, tileable */
export function tileNoise(n, base, oct, seed, gain = .5) {
  const o = new Float32Array(n * n); let amp = 1, f = base, tot = 0;
  for (let k = 0; k < oct; k++) {
    const r = rng(seed + k * 77), g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < n; y++) { const v = y / n * f, iy = v | 0, fy = v - iy, sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), a = iy * f, b = (iy + 1) % f * f; for (let x = 0; x < n; x++) { const u = x / n * f, ix = u | 0, fx = u - ix, sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), c = (ix + 1) % f; o[y * n + x] += amp * lerp(lerp(g[a + ix], g[a + c], sx), lerp(g[b + ix], g[b + c], sx), sy); } }
    tot += amp; amp *= gain; f *= 2; if (f > n) break;
  }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
export async function loadWorld(onBytes) {
  const meta = await (await fetch('assets/world.json')).json(); W.meta = meta;
  const [h, f, m, p] = await Promise.all(['height', 'far', 'masks', 'plants'].map(n => gun(`assets/${n}.bin`, onBytes)));
  W.h = undelta(h, N, meta.lo, meta.hi); W.far = undelta(f, meta.farN, meta.flo, meta.fhi); W.plants = p;
  const pl = new Uint8Array(m), M = 1024 * 1024; W.m = new Uint8Array(M * 4); for (let i = 0; i < M; i++) for (let c = 0; c < 4; c++) W.m[i * 4 + c] = pl[c * M + i];
  U.uFarR.value.set(meta.farSize, meta.farN, 0);
  U.tH.value = tex(W.h, N, N, THREE.RedFormat, THREE.FloatType); U.tFar.value = tex(W.far, meta.farN, meta.farN, THREE.RedFormat, THREE.FloatType);
  const lin = { min: THREE.LinearMipmapLinearFilter, mips: true, aniso: 8 };
  U.tN.value = tex(normals(W.h, N, S / N), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, lin);
  U.tFarN.value = tex(normals(W.far, meta.farN, meta.farSize / meta.farN), meta.farN, meta.farN, THREE.RGBAFormat, THREE.UnsignedByteType, lin);
  U.tMask.value = tex(W.m, 1024, 1024, THREE.RGBAFormat, THREE.UnsignedByteType, lin);
  const D = 256, d = tileNoise(D, 5, 5, 5, .52), hf = new Uint16Array(D * D * 4); W.det = d;
  for (let i = 0; i < d.length; i++) d[i] = (d[i] - .5) * 2;
  const g = 24 / D * 2, H = THREE.DataUtils.toHalfFloat; for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { const i = y * D + x; hf[i * 4] = H(d[i]); hf[i * 4 + 1] = H((d[y * D + (x + 1) % D] - d[y * D + (x + D - 1) % D]) / g); hf[i * 4 + 2] = H((d[(y + 1) % D * D + x] - d[(y + D - 1) % D * D + x]) / g); }
  U.tDet.value = tex(hf, D, D, THREE.RGBAFormat, THREE.HalfFloatType, { min: THREE.LinearFilter, wrap: THREE.RepeatWrapping });
  const n1 = tileNoise(512, 4, 7, 11, .55), n2 = tileNoise(512, 8, 6, 23, .6), n3 = tileNoise(512, 32, 4, 31), n4 = tileNoise(512, 128, 2, 41), nn = new Uint8Array(512 * 512 * 4);
  const st = a => { let lo = 1, hi = 0; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return v => (v - lo) / (hi - lo) * 255; }; const s = [st(n1), st(n2), st(n3), st(n4)];
  for (let i = 0; i < n1.length; i++) { nn[i * 4] = s[0](n1[i]); nn[i * 4 + 1] = s[1](n2[i]); nn[i * 4 + 2] = s[2](n3[i]); nn[i * 4 + 3] = s[3](n4[i]); }
  U.tNoise.value = tex(nn, 512, 512, THREE.RGBAFormat, THREE.UnsignedByteType, { min: THREE.LinearMipmapLinearFilter, mips: true, wrap: THREE.RepeatWrapping });
}
// ---------------------------------------------------------------- CPU terrain queries (mirror the GLSL)
export function hNear(x, z) {
  let u = clamp((x / S + .5) * N - .5, 0, N - 1.001), v = clamp((z / S + .5) * N - .5, 0, N - 1.001); const i = u | 0, j = v | 0; u -= i; v -= j; const o = j * N + i, h = W.h;
  return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + N] * (1 - u) + h[o + N + 1] * u) * v;
}
export function mask(x, z, c) {                                       // 0 canopy, 1 wet, 2 rock, 3 glade
  let u = clamp((x / S + .5) * 1024 - .5, 0, 1022.99), v = clamp((z / S + .5) * 1024 - .5, 0, 1022.99); const i = u | 0, j = v | 0; u -= i; v -= j; const o = (j * 1024 + i) * 4 + c, m = W.m;
  return ((m[o] * (1 - u) + m[o + 4] * u) * (1 - v) + (m[o + 4096] * (1 - u) + m[o + 4100] * u) * v) / 255;
}
export function ground(x, z) {
  const D = 256; let u = (x / 24 * D - .5), v = (z / 24 * D - .5); const fu = Math.floor(u), fv = Math.floor(v), i = (fu % D + D) % D, j = (fv % D + D) % D, a = u - fu, b = v - fv, i1 = (i + 1) % D, j1 = (j + 1) % D, d = W.det;
  return hNear(x, z) + ((d[j * D + i] * (1 - a) + d[j * D + i1] * a) * (1 - b) + (d[j1 * D + i] * (1 - a) + d[j1 * D + i1] * a) * b) * (.045 + .26 * mask(x, z, 2));
}
export function gnormal(x, z, out = new THREE.Vector3(), e = .7) { return out.set(hNear(x - e, z) - hNear(x + e, z), 2 * e, hNear(x, z - e) - hNear(x, z + e)).normalize(); }
/** line of sight over the terrain */
export function sees(ax, ay, az, bx, by, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.min(24, 3 + d / 6 | 0); for (let i = 1; i < n; i++) { const t = i / n; if (hNear(lerp(ax, bx, t), lerp(az, bz, t)) > lerp(ay, by, t)) return false; } return true; }

// ---------------------------------------------------------------- fullscreen helper
const fsTri = new THREE.BufferGeometry(); fsTri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.Camera(), fsScene = new THREE.Scene(), fsMesh = new THREE.Mesh(fsTri); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
export const FSV = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export function fsMat(frag, uniforms = {}, world = false) { return new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 vUv;\n' + (world ? GLSL : '') + frag, uniforms: { ...(world ? U : {}), ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false }); }
export function blit(renderer, mat, target) { fsMesh.material = mat; const o = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); renderer.setRenderTarget(o); }
