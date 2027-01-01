// Shared lighting for everything solid that stands in the world: buildings, airport structures, ships, trees.
import * as THREE from 'three';
import { pick, HEAD } from '../core.js';
import { CONST, ATM, ATM_LUT, SHADOW, IRR, PBR } from './glsl.js';
export const LNAMES = ['uAtm', 'tTrans', 'tMulti', 'uSun', 'uSunE', 'uMoon', 'uMoonE', 'uCam', 'uVP', 'tTSh', 'tCSh', 'uCShO', 'uShSlant', 'uClH', 'tShad', 'uShM', 'uShP', 'uShB', 'uShS', 'tIrr', 'tEnv', 'uEnvMip', 'tNoise', 'uLights', 'uTime', 'uWet', 'uSnowL', 'uLVP', 'uCamR'];
// world position -> camera-relative position on the curved planet
export const VLIB = HEAD + CONST + ATM + ATM_LUT + `
uniform vec3 uCam,uSun,uSunE,uMoon,uMoonE; uniform mat4 uVP;
vec3 toCam(vec3 w){ vec3 r=w-uCam; r.y-=dot(r.xz,r.xz)*(.5/EARTH); return r; }
void suns(float h,out vec3 s,out vec3 m){ float km=max(h,0.)*1e-3; s=uSunE*sunT(km,uSun.y); m=uMoonE*sunT(km,uMoon.y); }
`;
export const FLIB = HEAD + CONST + SHADOW + IRR + PBR + `
uniform sampler2D tNoise; uniform vec3 uSun,uMoon,uCam; uniform float uLights,uTime,uWet,uSnowL; in vec3 vRp; in vec3 vWp; in vec3 vSunC; in vec3 vMoonC;
float sunVis(vec3 N0,float ndl){ if(vSunC.r+vSunC.b<1e-5) return 0.; float s=terrShadow(vWp); if(s>0.) s*=cloudShadow(vWp); float d=length(vRp); if(s>.01&&d<uShP.z) s*=csm(vRp+N0*(.06+d*.0012),sat(ndl)); return s; }
vec3 lit(Surf s,vec3 V){ float sh=dot(s.Ng,uSun)>-.2?sunVis(s.Ng,dot(s.Ng,uSun)):0.; vec3 c=pbr(s,V,uSun,vSunC,sh,uMoon,vMoonC); c+=s.alb*(1.-s.metal)*(vSunC*max(uSun.y,0.)*.055+skyIrr(vec3(0.,1.,0.))*.10)*sat(.5-.5*s.Ng.y)*s.ao; return c; }
`;
export const solidMat = (vs, fs, names = [], extra = {}, opt = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...pick(...LNAMES, ...names), ...extra }, side: opt.side ?? THREE.FrontSide, defines: opt.defines || {} });
// depth-only twin for the shadow maps; vs must define `vec3 worldPos()`
export const shadowMat = (body, names = [], extra = {}, frag = 'out vec4 o; void main(){ o=vec4(0.); }', opt = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VLIB + body, fragmentShader: HEAD + frag, uniforms: { ...pick(...LNAMES, ...names), ...extra }, side: THREE.DoubleSide, defines: opt.defines || {} });
// axis-aligned box in world metres against the camera frustum
export const inView = (planes, P, x0, y0, z0, x1, y1, z1) => { const cx = (x0 + x1) / 2 - P.x, cz = (z0 + z1) / 2 - P.z, drop = (cx * cx + cz * cz) / 12720000, cy = (y0 + y1) / 2 - P.y - drop, ex = (x1 - x0) / 2, ey = (y1 - y0) / 2 + 4, ez = (z1 - z0) / 2; for (const p of planes) if (p.x * cx + p.y * cy + p.z * cz + p.w < -(Math.abs(p.x) * ex + Math.abs(p.y) * ey + Math.abs(p.z) * ez)) return false; return true; };
