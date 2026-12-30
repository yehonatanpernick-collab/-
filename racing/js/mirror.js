// Planar reflections: the scene is drawn once more from below the road, and the wet surface looks itself up in that picture.
import * as THREE from 'three';
import {G,U,QV,blit} from './gfx.js';
export const MU={uMir:{value:0},tMir:{value:null},tMirD:{value:null},tMirS:{value:null},uMvp:{value:new THREE.Matrix4()},uMip:{value:new THREE.Matrix4()}};
// The reflected ray is followed to the surface it meets in the picture. A few steps settle on it, so bends in the road, slopes and ripples all shift the image the right way.
// The micro-roughness of the asphalt spreads it into long upright streaks: sharp where a tyre touches the road, softer the further away the thing is.
// rg: width of the core, tk: how much goes into the long faint tail, which is read from the smeared copy made below.
export const MIRROR=`uniform float uMir;uniform sampler2D tMir,tMirD,tMirS;uniform mat4 uMvp,uMip;
float mdep(vec2 u,vec3 P,vec3 R){float z=textureLod(tMirD,u,0.).r;vec4 s=uMip*vec4(vec3(u,z)*2.-1.,1.);return clamp(dot(s.xyz/s.w-P,R),.12,900.);}
vec4 mirror(vec3 P,vec3 N,float rg,float tk){vec3 V=normalize(P-uCam),R=reflect(V,N);R.y=max(R.y,.012);R=normalize(R);float t=16.;vec2 u=vec2(-1.);
 for(int i=0;i<4;i++){vec4 h=uMvp*vec4(P+R*t,1.);if(h.w<=0.)return vec4(0.);u=h.xy/h.w*.5+.5;t=mix(t,mdep(clamp(u,.001,.999),P,R),i==0?1.:.8);}
 float D=length(P-uCam),gz=clamp(dot(N,-V),.03,1.),rv=rg*t/(t+D),j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588238,vec2(.06711056,.00583715)))),j2=fract(j*7.31+uFr*.618);
 vec3 s=vec3(0.);float w=0.;for(int i=0;i<7;i++){float f=(float(i)+j)/7.*2.-1.;f*=.35+.65*abs(f);float g=exp(-f*f*2.6);vec2 q=u+vec2((fract(j2+float(i)*.618)-.5)*(.16+gz)*rv,f*rv);if(q.y<0.||q.y>1.)continue;vec3 c=textureLod(tMir,q,0.).rgb;g/=1.+.12*max(c.r,max(c.g,c.b));s+=c*g;w+=g;}
 vec2 e=smoothstep(vec2(0.),vec2(.05,.02),u)*smoothstep(vec2(0.),vec2(.05,.06),1.-u);if(w<=0.)return vec4(0.);return vec4(mix(s/w,textureLod(tMirS,u,0.).rgb,tk*smoothstep(.0,.30,t/(t+D))),e.x*e.y);}
`;
// the smear: first the picture is squeezed to 48 rows, then every row collects its neighbours with weights that fall off slowly, like the glint of a rough film of water
const ROWS=48,pass=f=>new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null}},vertexShader:QV,fragmentShader:'varying vec2 vUv;uniform sampler2D t;void main(){vec3 s=vec3(0.);float w=0.;'+f+'gl_FragColor=vec4(s/w,1.);}'});
const squeeze=pass(`for(int i=0;i<4;i++){vec3 c=min(textureLod(t,vUv+vec2(0.,(float(i)-1.5)/${ROWS*4}.),0.).rgb,vec3(60.));float g=1./(1.+.02*max(c.r,max(c.g,c.b)));s+=c*g;w+=g;}`);
const smear=pass(`for(int i=-11;i<=11;i++){float f=float(i)/12.,o=float(i)*1.6/${ROWS}.,y=vUv.y+o,g=(1.-f*f)/(1.+o*o*170.);if(y<0.||y>1.)continue;s+=textureLod(t,vec2(vUv.x,y),0.).rgb*g;w+=g;}`);
const SKIP=/^(road|kerb|surf|grass|sea|skid|zones|cabin|blob|redpool|pool|rimblur)/;
// what the road can see: everything that stands on the ground, except the heaviest instanced clutter
export function tagMirror(root){root.traverse(o=>{if(o.isLight)o.layers.enable(1);else if(o.isMesh&&!o.userData.noMir){const k=o.material.customProgramCacheKey?.()||'';if(o.userData.mir||!(SKIP.test(k)||k==='kit'&&o.isInstancedMesh||/^\w+\(/.test(k)||/onBefore/.test(k)))o.layers.enable(1)}})}
const _n=new THREE.Vector3(),_x=new THREE.Vector3(),_y=new THREE.Vector3(),_z=new THREE.Vector3(),_p=new THREE.Vector3(),_g=new THREE.Vector3(),keep=new THREE.Vector3();
export class Mirror{
  constructor(){const c=this.cam=new THREE.PerspectiveCamera();c.matrixAutoUpdate=c.matrixWorldAutoUpdate=false;c.layers.set(1);this.rt=null}
  size(w,h){const k=G.q.mir,a=Math.max(2,Math.round(w*k)),b=Math.max(2,Math.round(h*k*.62));if(this.rt&&this.rt.width===a&&this.rt.height===b)return;this.dispose();const d=new THREE.DepthTexture(a,b,THREE.UnsignedIntType);this.rt=new THREE.WebGLRenderTarget(a,b,{type:THREE.HalfFloatType,depthTexture:d,samples:G.q.mirAA||0});MU.tMir.value=this.rt.texture;MU.tMirD.value=d;this.sm=[0,1].map(()=>new THREE.WebGLRenderTarget(Math.max(2,a>>1),ROWS,{type:THREE.HalfFloatType,depthBuffer:false}));MU.tMirS.value=this.sm[1].texture}
  // p0, n: the road in front of the car as a plane
  render(scene,cam,p0,n,j){const c=this.cam,r=G.renderer,rf=v=>v.addScaledVector(_n,-2*v.dot(_n));_n.copy(n);
    cam.matrixWorld.extractBasis(_x,_y,_z);_g.copy(_z).negate();rf(_x).negate();rf(_y);rf(_z);const h=_p.copy(cam.position).sub(p0).dot(_n);if(h<.05){MU.uMir.value=0;return}_p.copy(cam.position).addScaledVector(_n,-2*h);
    c.near=cam.near;c.far=cam.far;c.matrixWorld.makeBasis(_x,_y,_z).setPosition(_p);c.matrixWorldInverse.copy(c.matrixWorld).invert();c.position.copy(_p);
    // only the rows of the picture the road can use: from the bottom up to a little above its horizon
    const P=cam.projectionMatrix.elements,E=c.projectionMatrix.elements;_g.addScaledVector(_n,-_g.dot(_n)).normalize().transformDirection(cam.matrixWorldInverse);const top=Math.min(1,Math.max(-.5,P[5]*_g.y/Math.max(-_g.z,.05)+.16)),a=2/(top+1),b=a-1;c.projectionMatrix.copy(cam.projectionMatrix);
    for(let i=0;i<4;i++)E[i*4+1]=P[i*4+1]*a+P[i*4+3]*b;if(j){E[8]+=j[0]*2/this.rt.width;E[9]+=j[1]*2/this.rt.height}
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();MU.uMvp.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);MU.uMip.value.copy(MU.uMvp.value).invert();
    MU.uMir.value=0;keep.copy(U.uCam.value);U.uCam.value.copy(_p);const s=r.shadowMap.autoUpdate;r.shadowMap.autoUpdate=false;r.setRenderTarget(this.rt);r.render(scene,c);squeeze.uniforms.t.value=this.rt.texture;blit(squeeze,this.sm[0]);smear.uniforms.t.value=this.sm[0].texture;blit(smear,this.sm[1]);r.setRenderTarget(null);r.shadowMap.autoUpdate=s;U.uCam.value.copy(keep);MU.uMir.value=1}
  dispose(){if(this.rt){this.rt.depthTexture.dispose();this.rt.dispose();this.rt=null;for(const t of this.sm)t.dispose()}MU.uMir.value=0;MU.tMir.value=MU.tMirD.value=MU.tMirS.value=null}
}
