// Shared GPU plumbing: material patching (cascaded shadows + aerial fog), procedural texture baker, atmosphere + volumetric cloud bake.
import * as THREE from 'three';
import {CSM} from '../vendor/CSM.js';
import {clamp,lerp,rng} from './util.js';

export const U={tDep:{value:null},uPx:{value:new THREE.Vector2(1,1)},uTime:{value:0},uSun:{value:new THREE.Vector3(0,1,0)},uFogCol:{value:new THREE.Color()},uFogSun:{value:new THREE.Color()},uFogDen:{value:.0003},uNoise:{value:null},uForest:{value:null},uCam:{value:new THREE.Vector3()},uSunCol:{value:new THREE.Color()},uLampK:{value:new THREE.Color(0,0,0)},uWet:{value:.3},uRain:{value:0},uWind:{value:1},uFr:{value:0},uShN:{value:new THREE.Vector2(6,10)}};
export const G={renderer:null,csm:null,scene:null,camera:null,q:null};

// Sun shadows that are sharp where things touch and soften with distance (levels with a temporal resolve; the lowest keeps the fixed filter).
// A few reads look for what blocks the light, its distance sets the width, a turning spiral of reads fills it and the resolve averages the grain away.
// shadowRadius carries shadow-map widths per metre; shG is the slope of the lit surface as the sun sees it, so wide filters do not shade flat ground.
{const k='shadowmap_pars_fragment',C=THREE.ShaderChunk,a=C[k].indexOf('float getShadow('),b=C[k].indexOf('\n\t}\n',C[k].indexOf('return',a))+4;
 C[k]=C[k].slice(0,a)+`#if defined(CSM_CASCADES)&&CSM_CASCADES>2
vec2 shG=vec2(0.);float shNoise(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFr*.61803);}
float getShadow(sampler2D m,vec2 ms,float si,float sb,float upm,vec4 sc){const float ZM=1499.;vec3 q=sc.xyz/sc.w;if(q.x<=0.||q.x>=1.||q.y<=0.||q.y>=1.||q.z>1.)return 1.;
#ifdef SH_LITE
 // leaves, grass and people: four reads are enough where the surface itself is this busy
 float tx=1./(ms.x*upm),w=max(tx*1.5,.06),ph=6.2832*shNoise(),s=0.;for(int i=0;i<4;i++){float f=float(i),a=f*2.39996+ph;s+=step(q.z+sb-3.3e-5,unpackRGBAToDepth(textureLod(m,q.xy+vec2(cos(a),sin(a))*sqrt((f+.5)*.25)*w*upm,0.)));}return mix(1.,s*.25,si);
#else
 float tx=1./(ms.x*upm),ph=6.2832*shNoise(),z0=q.z+sb-(abs(shG.x)+abs(shG.y))*.62*tx;
#ifdef SH_CAB
 // in the cabin all that shades is close by: one width, and every read goes into a clean edge
 float w=max(tx*1.3,.030),s=0.;for(int i=0;i<14;i++){float f=float(i),a=f*2.39996+ph;vec2 o=vec2(cos(a),sin(a))*sqrt((f+.5)/14.)*w;s+=step(z0+dot(o,shG),unpackRGBAToDepth(textureLod(m,q.xy+o*upm,0.)));}return mix(1.,s/14.,si);
#else
 float b=0.,n=0.,R=min(.85,tx*44.);
 // the search is densest in the middle, so a small part close by (a mirror, a wing post) is always found
 for(int i=0;i<uShN.x;i++){float f=float(i),a=f*2.39996+ph;vec2 o=vec2(cos(a),sin(a))*(f+.25)/float(uShN.x)*R;float d=z0+dot(o,shG)-unpackRGBAToDepth(textureLod(m,q.xy+o*upm,0.));if(d>0.){b+=d;n+=1.;}}
 if(n<.5)return 1.;float w=clamp(b/n*ZM*.030,tx*.9,R),s=0.;for(int i=0;i<uShN.y;i++){float f=float(i),a=f*2.39996-ph;vec2 o=vec2(cos(a),sin(a))*sqrt((f+.5)/float(uShN.y))*w;s+=step(z0+dot(o,shG),unpackRGBAToDepth(textureLod(m,q.xy+o*upm,0.)));}

 // where the filter is as wide as the search, the search reads count too
 float N=float(uShN.x),M=float(uShN.y),k=smoothstep(.6,1.,w/R);s=mix(s/M,(s+N-n)/(M+N),k);return mix(1.,mix(s,s*s*(3.-2.*s),.7),si);
#endif
#endif
}
#else
`+C[k].slice(a,b)+'\n#endif\n'+C[k].slice(b)}
const FOG_PV='varying vec3 vFogV;\n';
export const FOG_F=`varying vec3 vFogV;uniform vec3 uSun,uFogCol,uFogSun,uCam;uniform float uFogDen,uRain;
vec3 aerial(vec3 c){float fd=length(vFogV);vec3 rd=vFogV/max(fd,.001);const float b=.0042;float k=rd.y*b;float x=fd*k;
float ig=abs(x)<.001?fd:(1.-exp(-clamp(x,-6.,60.)))/k;float f=1.-exp(-uFogDen*exp(-max(uCam.y,0.)*b)*ig);
float g=max(dot(rd,uSun),0.);vec3 fc=mix(uFogCol,uFogSun,.75*pow(g,7.)+.25*pow(g,2.));return mix(c,fc,clamp(f,0.,1.));}\n`;
let serial=0;
// every lit material goes through here
// one broken pixel in the reflection probe would be blurred over the whole car, so none may leave a material
const BAD='{float q=dot(gl_FragColor.rgb,vec3(1.));if(!(q>=0.&&q<3e3))gl_FragColor.rgb=q>=3e3&&q<6e4?gl_FragColor.rgb*(3e3/q):vec3(0.);}';
export function setup(mat,key,patch,lit=true){
  let base=null;if(lit&&G.csm){G.csm.setupMaterial(mat);base=mat.onBeforeCompile}
  mat.onBeforeCompile=(sh,r)=>{if(base)base.call(mat,sh,r);
    for(const k of ['uSun','uFogCol','uFogSun','uFogDen','uCam','uTime','uRain','uWind','uFr','uShN'])sh.uniforms[k]=U[k];
    sh.vertexShader=FOG_PV+sh.vertexShader.replace('#include <fog_vertex>','vFogV=transpose(mat3(viewMatrix))*mvPosition.xyz;');
    sh.fragmentShader=FOG_F+'uniform float uTime,uFr;uniform ivec2 uShN;\n'+sh.fragmentShader.replace('#include <fog_fragment>',(mat.blending===THREE.AdditiveBlending?'':'gl_FragColor.rgb=aerial(gl_FragColor.rgb);')+BAD);
    if(/Standard|Physical/.test(mat.type))sh.fragmentShader=sh.fragmentShader.replace('#include <lights_physical_fragment>','roughnessFactor*=1.-.42*uRain;\n#include <lights_physical_fragment>');
    if(patch)patch(sh);
    // street-lamp pools: irradiance painted into the blue channel of the ground map, added to every lit surface
    if(lit&&!/ShaderMaterial/.test(mat.type)){const own=!/sampler2D[^;]*uForest/.test(sh.fragmentShader);sh.uniforms.uForest=U.uForest;sh.uniforms.uLampK=U.uLampK;sh.fragmentShader=(own?'uniform sampler2D uForest;':'')+'uniform vec3 uLampK;\n'+sh.fragmentShader.replace('#include <opaque_fragment>','if(uLampK.r>0.){vec3 lw=vFogV+uCam;float lm=texture2D(uForest,(lw.xz+vec2(1300.,1500.))/2600.).b;lm*=lm*1.25+.28;vec3 ln=transpose(mat3(viewMatrix))*normal;outgoingLight+=diffuseColor.rgb*uLampK*lm*(.32+.68*clamp(ln.y,0.,1.));}\n#include <opaque_fragment>')}
    mat.userData.shader=sh};
  const k=key||('m'+serial++);mat.customProgramCacheKey=()=>k;return mat}
export function inject(sh,where,reps){for(const [a,b] of reps){if(!sh[where].includes(a))console.warn('inject miss',a);sh[where]=sh[where].replace(a,b)}}

const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));quad.frustumCulled=false;
const qs=new THREE.Scene();qs.add(quad);const qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
export const QV='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function blit(mat,rt){const r=G.renderer;quad.material=mat;r.setRenderTarget(rt||null);r.render(qs,qc)}

// Light that passes through thin things: leaves, grass, cloth, skin. It uses the shadowed sun, so only what the sun really reaches glows.
// The material sets ssT (what colour gets through, and how much) before the lights run.
export const SSS=['#include <lights_physical_pars_fragment>',`#include <lights_physical_pars_fragment>
vec3 ssT=vec3(0.);
void RE_Direct_Sss(const in IncidentLight l,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 cn,const in PhysicalMaterial m,inout ReflectedLight r){RE_Direct_Physical(l,p,n,v,cn,m,r);
 float w=clamp(.45-.55*dot(n,l.direction),0.,1.),f=pow(clamp(dot(v,-normalize(l.direction+n*.22)),0.,1.),4.);r.directDiffuse+=l.color*ssT*(w*w*.42+f*1.25)*RECIPROCAL_PI;}
#undef RE_Direct
#define RE_Direct RE_Direct_Sss`];

export const NOISE=`
uvec2 pcg(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v;}
vec2 h2(vec2 p){return vec2(pcg(uvec2(ivec2(p)+ivec2(20000))))/4294967295.;}
float h1(vec2 p){return h2(p).x;}
float vn(vec2 p,float per){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);vec2 j=mod(i+1.,per);i=mod(i,per);
return mix(mix(h1(i),h1(vec2(j.x,i.y)),f.x),mix(h1(vec2(i.x,j.y)),h1(j),f.x),f.y);}
float fb(vec2 p,float per,int o){float a=.5,s=0.,n=0.;for(int i=0;i<o;i++){s+=a*vn(p+float(i)*17.,per);n+=a;p*=2.;per*=2.;a*=.5;}return s/n;}
float rg(vec2 p,float per,int o){float a=.5,s=0.,n=0.;for(int i=0;i<o;i++){float v=1.-abs(vn(p+float(i)*31.,per)*2.-1.);s+=a*v*v;n+=a;p*=2.;per*=2.;a*=.5;}return s/n;}
vec4 wo(vec2 p,float per){vec2 i=floor(p),f=p-i;float a=9.,b=9.;vec2 id=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 o=h2(c)*.86+.07;float d=length(g+o-f);if(d<a){b=a;a=d;id=c;}else if(d<b)b=d;}return vec4(a,b,h2(id+7.));}
`;
// each body writes: vec3 col (linear), float h (0..1), float ro
const TEX={
asphalt:{s:1.7,body:`vec4 a=wo(p*150.,150.),b=wo(p*88.+3.,88.),c=wo(p*260.,260.);
 float st=smoothstep(.52,.2,a.x),s2=smoothstep(.48,.16,b.x)*step(.45,b.z),s3=smoothstep(.5,.2,c.x);
 h=.25+.38*st*(.5+.5*a.w)+.4*s2+.12*s3;float bit=fb(p*9.,9.,4);
 vec3 bi=vec3(.030,.031,.033);vec3 sa=mix(vec3(.070,.069,.067),vec3(.15,.147,.14),a.z*a.z);vec3 sb=mix(vec3(.09,.088,.085),vec3(.19,.185,.175),b.w*b.w);
 col=mix(bi,sa,st*.85);col=mix(col,sb,s2*.8);col=mix(col,vec3(.06),s3*.2);col*=.8+.4*bit;ro=.82+.12*bit-.12*s2;`},
grass:{s:3.,body:`float so=fb(p*20.,20.,5),lit=fb(p*7.+3.,7.,4);h=.10+.10*so;col=mix(vec3(.034,.029,.016),vec3(.062,.052,.026),so);ro=.96;
 // short blades in nine layers, each a thin tapered stroke four to eight centimetres long; dry ones lie at the bottom
 for(int l=0;l<9;l++){float L=float(l),N=52.+L*7.;vec2 q=p*N+L*5.3,i=floor(q),f=q-i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),id=mod(i+g,N),r=h2(id+L*91.),r2=h2(id+L*91.+400.);
 float an=r.x*6.283;vec2 d=vec2(cos(an),sin(an))*(.55+.55*r2.x),o=g+h2(id+33.+L)*.9,w=f-o;float t=clamp(dot(w,d)/dot(d,d),0.,1.);vec2 e=w-d*t+vec2(-d.y,d.x)*.22*(r.y-.5)*4.*t*(1.-t);float ds=length(e),wd=.062*(1.-t*.8);
 float m=smoothstep(wd,wd*.35,ds),hh=.20+L*.066+t*.10;if(m>0.&&hh>h-.05){float dry=step(.80-.35*lit,r.y)*step(L,5.);vec3 cc=mix(vec3(.050,.088,.016),vec3(.118,.165,.036),r2.y);cc=mix(cc,mix(vec3(.21,.17,.085),vec3(.30,.255,.14),r2.x),dry*.85);cc*=.62+.050*L+.22*t;col=mix(col,cc,m);h=mix(h,hh,m);}}}`},
gravel:{s:2.,body:`float sd=fb(p*60.,60.,3);h=.08+.05*sd;col=vec3(.135,.115,.088)*(.6+.7*sd);ro=.93;for(int l=0;l<5;l++){float L=float(l),N=132.-L*22.;vec4 a=wo(p*N+L*3.7,N);float q=a.x+.05*(vn(p*N*4.,N*4.)-.5),m=smoothstep(.46,.40,q),hh=.18+.10*L+.16*sqrt(max(0.,1.-q*q*4.6));
 if(a.z>.20+.13*L&&hh>h){float k=fract(a.w*7.3);vec3 c=mix(vec3(.205,.180,.148),vec3(.395,.360,.310),k);c=mix(c,vec3(.150,.150,.155),step(.80,a.w));c=mix(c,vec3(.31,.205,.140),step(a.w,.10)*.7);c*=.86+.28*fb(p*220.,220.,2);col=mix(col,c*(.50+.55*smoothstep(.46,.25,q)),m);h=mix(h,hh,m);ro=mix(ro,.74+.20*k,m);}}`},
rock:{s:7.,body:`vec2 w=p+vec2(fb(p*4.+9.,4.,4)-.5,fb(p*4.,4.,4)-.5)*.10;float big=fb(w*3.,3.,3),r=rg(w*4.,4.,7),fine=fb(p*48.,48.,5),pit=fb(p*110.,110.,3);
 // layers of sediment, two sets of cracks that follow warped cells, and pitted grain
 float lay=vn(vec2(w.x*3.,w.y*18.),18.)*.6+vn(vec2(w.x*5.,w.y*41.),41.)*.4;vec4 c1=wo(w*5.+vec2(fb(p*9.,9.,4),fb(p*9.+5.,9.,4))*.55,5.),c2=wo(w*17.+fb(p*21.,21.,3)*.5,17.);float cr=mix(1.,smoothstep(0.,.050,c1.y-c1.x),smoothstep(.36,.56,fb(p*3.+11.,3.,4))),cr2=mix(1.,smoothstep(0.,.10,c2.y-c2.x),smoothstep(.45,.65,big));
 h=.16+.26*r+.17*lay+.16*c1.z+.10*(fine-.5)+.05*(pit-.5);h=clamp(h*(.70+.30*cr)*(.90+.10*cr2),0.,1.);
 col=mix(vec3(.105,.099,.090),vec3(.245,.232,.208),clamp(.15+.9*lay*.7+.35*(c1.w-.5)+.5*(fine-.4),0.,1.));col=mix(col,vec3(.235,.165,.100),smoothstep(.52,.80,fb(w*5.+4.,5.,5))*.55);col=mix(col,vec3(.30,.30,.27),smoothstep(.62,.72,fb(p*13.+7.,13.,4))*smoothstep(.35,.6,pit)*.55);
 col*=(.62+.62*fine)*(.80+.35*pit);col*=(.55+.45*cr)*(.82+.18*cr2);ro=.80+.16*fine;`},
wave:{s:1.,body:`float s=0.;for(int i=0;i<26;i++){float f=float(i);vec2 k=floor((h2(vec2(f,3.))-vec2(.5,.35))*vec2(20.,20.)*(1.+f*.10));float a=1./(1.5+length(k)*.55);s+=a*(1.-abs(sin(3.14159*(dot(k,p)+h1(vec2(f,9.))))))*1.;}
 h=clamp(s*.115+.22*fb(p*22.,22.,4)*.5,0.,1.);col=vec3(h);ro=h;`},
};
const texRT={};
// Re-running this at another size keeps the same texture objects, so materials need no change.
export function bakeTextures(){const out={},r=G.renderer,N=G.q.tex,an=Math.min(G.q.aniso,r.capabilities.getMaxAnisotropy());
  const mk=(n,id)=>{if(texRT[id]){const t=texRT[id];if(t.texture.anisotropy!==an){t.texture.anisotropy=an;t.dispose()}t.setSize(n,n);return t}const t=texRT[id]=new THREE.WebGLRenderTarget(n,n,{type:THREE.UnsignedByteType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});t.texture.wrapS=t.texture.wrapT=THREE.RepeatWrapping;t.texture.anisotropy=an;return t};
  for(const k in TEX){const n=k==='wave'?512:N,a=mk(n,k+'a'),b=mk(n,k+'n');
    const m=new THREE.ShaderMaterial({vertexShader:QV,fragmentShader:`varying vec2 vUv;${NOISE}void main(){vec2 p=vUv;vec3 col;float h,ro;${TEX[k].body}gl_FragColor=vec4(sqrt(clamp(col,0.,1.)),h);}`,depthTest:false,depthWrite:false});blit(m,a);
    const m2=new THREE.ShaderMaterial({uniforms:{t:{value:a.texture},px:{value:1/n},k:{value:{asphalt:1.6,grass:1.7,gravel:2.2,rock:6,wave:5}[k]}},vertexShader:QV,fragmentShader:`varying vec2 vUv;uniform sampler2D t;uniform float px,k;float H(vec2 o){return textureLod(t,vUv+o*px,0.).a;}
      void main(){vec2 g=vec2(H(vec2(-1,0))-H(vec2(1,0)),H(vec2(0,-1))-H(vec2(0,1)))*k;vec2 g2=vec2(H(vec2(-4,0))-H(vec2(4,0)),H(vec2(0,-4))-H(vec2(0,4)))*k*.35;vec3 n=normalize(vec3(g+g2,1.));float h=H(vec2(0));float av=0.;for(int i=0;i<12;i++){float a=float(i)*2.4;av+=H(vec2(cos(a),sin(a))*(2.+float(i)*.9));}av/=12.;
      gl_FragColor=vec4(n.xy*.5+.5,clamp(1.-(av-h)*2.2,0.,1.),h);}`,depthTest:false,depthWrite:false});blit(m2,b);m.dispose();m2.dispose();
    out[k]={a:a.texture,n:b.texture,s:1/TEX[k].s}}
  const nz=mk(512,'noise');const m=new THREE.ShaderMaterial({vertexShader:QV,fragmentShader:`varying vec2 vUv;${NOISE}void main(){vec2 p=vUv;gl_FragColor=vec4(fb(p*4.,4.,7),fb(p*16.+3.,16.,5),rg(p*6.,6.,6),h1(gl_FragCoord.xy));}`,depthTest:false});blit(m,nz);U.uNoise.value=nz.texture;m.dispose();r.setRenderTarget(null);return out}

// the sun's shadow maps as plain textures, for things that are not lit materials: smoke, dust, light shafts
export const SHU={s0:{value:null},s1:{value:null},s2:{value:null},m0:{value:new THREE.Matrix4()},m1:{value:new THREE.Matrix4()},m2:{value:new THREE.Matrix4()},uShOn:{value:0}};
export const SUNVIS=`#include <packing>
uniform sampler2D s0,s1,s2;uniform mat4 m0,m1,m2;uniform float uShOn;bool in1(vec3 q){return all(greaterThan(q,vec3(.004)))&&all(lessThan(q,vec3(.996)));}float cmp(sampler2D t,vec3 q){return step(q.z-.0004,unpackRGBAToDepth(texture2D(t,q.xy)));}
float sunAt(vec3 p){if(uShOn<.5)return 1.;vec4 w=vec4(p,1.);vec3 q=(m0*w).xyz;if(in1(q))return cmp(s0,q);q=(m1*w).xyz;if(in1(q))return cmp(s1,q);q=(m2*w).xyz;if(in1(q))return cmp(s2,q);return 1.;}
`;
// Smoke, rain, sparks and dust are drawn after the temporal resolve, straight onto the finished frame, and test themselves against its depth: how far the scene lies behind this fragment, in metres
export const LATE='uniform sampler2D tDep;uniform vec2 uPx;float behind(){return 1080./(9000.-texture2D(tDep,gl_FragCoord.xy*uPx).r*8999.88)-1./gl_FragCoord.w;}\n';
export function tickShadows(){const L=G.csm.lights,on=L[0].shadow.map?1:0;SHU.uShOn.value=on;if(on)for(let i=0;i<3;i++){const h=L[Math.min(i,L.length-1)].shadow;if(!h.map){SHU.uShOn.value=0;return}SHU['s'+i].value=h.map.texture;SHU['m'+i].value=h.matrix}}

export function noise3D(N=64){const d=new Uint8Array(N*N*N*2),R=rng(5);
  const perl=(per)=>{const g=new Float32Array(per**3);for(let i=0;i<g.length;i++)g[i]=R();return(x,y,z)=>{x*=per;y*=per;z*=per;const i=x|0,j=y|0,k=z|0,a=(i+1)%per,b=(j+1)%per,c=(k+1)%per;let u=x-i,v=y-j,w=z-k;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);const q=(i,j,k)=>g[(k*per+j)*per+i];return lerp(lerp(lerp(q(i,j,k),q(a,j,k),u),lerp(q(i,b,k),q(a,b,k),u),v),lerp(lerp(q(i,j,c),q(a,j,c),u),lerp(q(i,b,c),q(a,b,c),u),v),w)}};
  const worl=(per)=>{const g=new Float32Array(per**3*3);for(let i=0;i<g.length;i++)g[i]=R();return(x,y,z)=>{x*=per;y*=per;z*=per;const i=x|0,j=y|0,k=z|0;let m=9;for(let c=-1;c<=1;c++)for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const o=((((k+c+per)%per)*per+(j+b+per)%per)*per+(i+a+per)%per)*3;const dx=i+a+g[o]-x,dy=j+b+g[o+1]-y,dz=k+c+g[o+2]-z,q=dx*dx+dy*dy+dz*dz;if(q<m)m=q}return 1-Math.min(1,Math.sqrt(m))}};
  const p=[perl(4),perl(8),perl(16),perl(32)],w=[worl(4),worl(8),worl(16)];let o=0;
  for(let k=0;k<N;k++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i/N,y=j/N,z=k/N;const f=p[0](x,y,z)*.5+p[1](x,y,z)*.28+p[2](x,y,z)*.15+p[3](x,y,z)*.07;const a=w[0](x,y,z),b=w[1](x,y,z),c=w[2](x,y,z);
    d[o++]=clamp((f*.55+a*.5)*255*.98,0,255);d[o++]=clamp((a*.35+b*.4+c*.25)*255*1.15,0,255)}
  const t=new THREE.Data3DTexture(d,N,N,N);t.format=THREE.RGFormat;t.minFilter=t.magFilter=THREE.LinearFilter;t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.unpackAlignment=1;t.needsUpdate=true;return t}

export const TIMES={
  day:{name:'צהריים',el:38,az:222,cov:.42,fog:.00060,exp:.84,gr:[[-.010,.001,.014],[.030,.012,-.024],1.14],sun:22,env:1.15,vol:.0017,wet:.15,head:0,mie:.8,lamp:0,warm:1.15},
  golden:{name:'שעת הזהב',el:14,az:238,cov:.46,fog:.00080,exp:1.03,gd:1,gr:[[-.004,.001,.012],[.044,.014,-.040],1.12],sun:46,env:2.1,vol:.0026,wet:.22,head:0,mie:1.2,lamp:0,warm:1.55},
  dusk:{name:'שקיעה',el:7.5,az:246,cov:.50,fog:.00085,exp:1.62,sun:56,env:1.75,vol:.0060,dk:1,gr:[[-.006,.001,.016],[.036,.010,-.028],1.08],wet:.30,head:1,mie:1.2,lamp:7,warm:1.1},
  night:{name:'לילה',el:33,az:228,cov:.42,fog:.00085,exp:1.75,gr:[[-.010,.002,.026],[.030,.010,-.024],1.12],sun:5,env:4.2,vol:.013,wet:.6,head:1,mie:.8,lamp:15.5,warm:1,gain:[.020,.034,.066]},
};
const ATM=`
const float RE=6371e3,RA=6471e3;const vec3 BR=vec3(5.5e-6,13.0e-6,22.4e-6);uniform float uMie;
vec2 rsi(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;if(q<0.)return vec2(1e5,-1e5);q=sqrt(q);return vec2(-b-q,-b+q);}
const vec3 OZ=vec3(2.04e-6,4.97e-6,.21e-6);
vec3 atmo(vec3 rd,vec3 sd){vec3 o=vec3(0.,RE+60.,0.);float BM=8e-6*uMie;float tm=rsi(o,rd,RA).y;const int N=24;float dt=tm/float(N);float mu=dot(rd,sd),g=.76;
 float pr=.0596831*(1.+mu*mu),pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));vec3 R=vec3(0.),M=vec3(0.);float or=0.,om=0.;float t=0.;
 for(int i=0;i<N;i++){float t1=tm*pow(float(i+1)/float(N),2.),ds=t1-t;vec3 p=o+rd*(t+ds*.5);t=t1;float h=length(p)-RE;float hr=exp(-h/8e3)*ds,hm=exp(-h/1200.)*ds;or+=hr;om+=hm;float lt=rsi(p,sd,RA).y,ld=lt/8.,lr=0.,lm=0.;bool hit=false;
  for(int j=0;j<8;j++){vec3 q=p+sd*ld*(float(j)+.5);float hh=max(length(q)-RE,0.);lr+=exp(-hh/8e3)*ld;lm+=exp(-hh/1200.)*ld;}
  vec3 at=exp(-(BM*1.1*(om+lm)+BR*(or+lr)+OZ*(or+lr)));R+=hr*at;M+=hm*at;}
 return 22.*(pr*BR*R+pm*BM*M)+ 22.*(R*BR+M*BM)*.018;}`;
export function sunTransmit(dir,mie){const RE=6371e3;let lr=0,lm=0;const oy=RE+60,b=oy*dir.y,t=-b+Math.sqrt(b*b-oy*oy+6471e3**2),N=64;for(let i=0;i<N;i++){const s=(i+.5)/N*t,h=Math.max(0,Math.hypot(dir.x*s,oy+dir.y*s,dir.z*s)-RE);lr+=Math.exp(-h/8e3)*t/N;lm+=Math.exp(-h/1200)*t/N}
  return[5.5e-6+2.04e-6,13e-6+4.97e-6,22.4e-6+.21e-6].map(k=>Math.exp(-(k*lr+8e-6*mie*1.1*lm)))}

export class Sky{
  constructor(){this.n3=noise3D();
    // the sky is one square HDR picture of the upper hemisphere (octahedral), ray-marched once per time of day
    this.mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{uSun:U.uSun,uMie:{value:1},nS:{value:56},n3:{value:this.n3},cov:{value:.5},sunC:{value:new THREE.Vector3()},amb:{value:new THREE.Vector3()},uNoise:U.uNoise,gain:{value:new THREE.Vector3(1,1,1)},dk:{value:0},gd:{value:0},ov:{value:0}},
      vertexShader:QV,
      fragmentShader:`precision highp sampler3D;varying vec2 vUv;uniform int nS;uniform vec3 uSun,sunC,amb,gain;uniform sampler3D n3;uniform float cov,dk,gd,ov;uniform sampler2D uNoise;${ATM}
const float H0=1500.,H1=3300.;
float den(vec3 p,bool det){float y=(p.y-H0)/(H1-H0);if(y<0.||y>1.)return 0.;float big=texture(uNoise,p.xz*.000024+.13).r;float c=cov+(big-.5)*.85;float b=texture(n3,p*vec3(.000125,.00017,.000125)).r;
 float pr=smoothstep(0.,.10,y)*smoothstep(1.,.25+.4*big,y);float d=b*pr-(1.-c)*.92;if(d<=0.)return 0.;if(det){float w=texture(n3,p*.00082).g;float w2=texture(n3,p*.0027).g;float w3=texture(n3,p*.0083).g;d-=(1.-w)*.17*(1.-d*2.)+(1.-w2)*.085+(1.-w3)*.045;}return clamp(d*3.2,0.,1.);}
float hg(float m,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){vec2 oq=vUv*2.-1.,op=vec2(oq.x+oq.y,oq.x-oq.y)*.5;vec3 rd=normalize(vec3(op.x,max(1.-abs(op.x)-abs(op.y),0.),op.y));rd.y=max(rd.y,.004);rd=normalize(rd);vec3 c=atmo(rd,uSun);
 float mu=dot(rd,uSun);
 // sunset: orange at the sun, red and magenta around it, violet overhead
 if(dk>0.){float az=dot(normalize(rd.xz),normalize(uSun.xz))*.5+.5,y=rd.y;vec3 g=mix(mix(vec3(.72,.31,.25),vec3(2.25,.60,.09),pow(az,2.4)),mix(vec3(.30,.16,.27),vec3(1.40,.27,.16),pow(az,2.)),smoothstep(.0,.15,y));g=mix(g,mix(vec3(.075,.080,.22),vec3(.27,.11,.33),pow(az,1.5)),smoothstep(.07,.38,y));g=mix(g,vec3(.030,.045,.165),smoothstep(.32,.95,y));g+=vec3(2.7,.74,.12)*pow(max(mu,0.),26.)+vec3(1.1,.26,.10)*pow(max(mu,0.),5.)*.6;c=mix(c,g*.85,dk);}
 // golden hour: warm haze along the horizon, strongest toward the sun
 if(gd>0.){float az=dot(normalize(rd.xz),normalize(uSun.xz))*.5+.5;c=c*vec3(1.20,1.02,.84)+vec3(1.05,.50,.13)*pow(az,3.)*exp(-rd.y*5.)+vec3(.24,.13,.05)*exp(-rd.y*7.)+vec3(1.5,.72,.20)*pow(max(mu,0.),24.);}
 if(ov>0.){float l=dot(c,vec3(.3,.5,.2));c=mix(c,mix(vec3(l),c,.35)*vec3(.86,.94,1.05)*.8,ov);}
 // cirrus
 if(rd.y>.02){vec2 q=rd.xz/rd.y*7.;float a=texture(uNoise,q*vec2(.012,.03)+.3).r,b=texture(uNoise,q*vec2(.035,.10)+a*.15).b;float ci=smoothstep(.45,.85,a)*smoothstep(.25,.8,b)*.55*smoothstep(.03,.2,rd.y);c=mix(c,sunC*(.16+.55*hg(mu,.7))+amb*.9,ci*.6);}
 if(rd.y>.015){float t0=H0/rd.y,t1=min(H1/rd.y,t0+16000.);int N=nS;float ds=(t1-t0)/float(N);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5);float t=t0+ds*j,T=1.;vec3 L=vec3(0.);float ph=mix(hg(mu,.62),hg(mu,-.18),.45)+.05*hg(mu,.93);float dpt=0.,dw=0.;
  for(int i=0;i<N;i++){vec3 p=rd*t;float q=den(p,true);if(q>.004){float o=0.;float ls=55.;vec3 s=p;for(int k=0;k<6;k++){s+=uSun*ls;o+=den(s,k<3)*ls;ls*=1.75;}
    float ext=.011*q;float bt=exp(-o*.011),be=bt*.72+exp(-o*.0028)*.26+exp(-o*.0007)*.07;float y=(p.y-H0)/(H1-H0);vec3 li=sunC*be*ph*5.2*(1.-.55*exp(-ext*ds*2.2))+amb*(.35+.75*y);
    float a=1.-exp(-ext*ds);L+=T*a*li;dpt+=t*T*a;dw+=T*a;T*=1.-a;if(T<.02)break;}t+=ds;}
  if(dw>0.){float dd=dpt/dw;float f=exp(-dd*.000028*(1.+uMie*.3));L=mix(c*(1.-T),L,f);}
  float hf=smoothstep(.015,.06,rd.y);c=mix(c,c*T+L,hf);}
 gl_FragColor=vec4(min(c,vec3(60.))*gain,1.);}`});
    this.pm=new THREE.PMREMGenerator(G.renderer);
    this.dome=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{sky:{value:null},uSun:U.uSun,sunC:this.mat.uniforms.sunC,uFogCol:U.uFogCol,uFogSun:U.uFogSun,uFogDen:U.uFogDen,uCam:U.uCam,disc:{value:1},star:{value:0},stK:{value:1},uNoise:U.uNoise},
      vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=p.xyww;}',
      fragmentShader:`varying vec3 vD;uniform sampler2D sky;vec3 skyAt(vec3 d){d.y=max(d.y,0.);d/=abs(d.x)+d.y+abs(d.z);return texture2D(sky,vec2(d.x+d.z,d.x-d.z)*.5+.5).rgb;}uniform vec3 uSun,sunC,uFogCol,uFogSun;uniform float disc,star,stK,uFogDen;uniform sampler2D uNoise;float sh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}void main(){vec3 d=normalize(vD),e=d;if(d.y>.02){vec2 q=d.xz/(d.y+.12);vec2 w=texture2D(uNoise,q*.42).rg+.5*texture2D(uNoise,q*1.7+.37).gr-.75;e=normalize(d+vec3(w.x,(w.x-w.y)*.4,w.y)*.020*smoothstep(.02,.14,d.y)*(1.-smoothstep(.90,.99,dot(d,uSun))));}vec3 c=skyAt(e)*mix(vec3(1.),vec3(.30,.29,.25),smoothstep(0.,-.12,d.y));if(star>0.){vec3 g=d*190.,i=floor(g);float q=sh(i);float s=step(.985,q)*smoothstep(.42,.0,length(fract(g)-.5))*fract(q*913.);c+=vec3(.8,.9,1.1)*s*1.6*stK*smoothstep(.05,.3,d.y)*smoothstep(.055,.02,c.g);}float m=dot(d,uSun);float occ=smoothstep(3.5,.6,dot(c,vec3(.33)))*0.+1.;
        c+=sunC*disc*mix(1.,.05,star)*(smoothstep(.99990,.99996,m)*55.+pow(max(m,0.),1800.)*1.8+pow(max(m,0.),220.)*.12)*occ;vec3 f=mix(uFogCol,uFogSun,.75*pow(max(m,0.),7.)+.25*pow(max(m,0.),2.));c=mix(c,f,max(smoothstep(.05,-.01,d.y)*.9,1.-exp(-uFogDen*83./max(d.y,.004))));gl_FragColor=vec4(c,1.);}`}));
    this.dome.frustumCulled=false;this.dome.renderOrder=-10;this.dome.layers.enable(1)}
  async set(id,tick,wx='clear'){const t=this.t={...TIMES[id]},r=G.renderer,D=Math.PI/180;const low=t.dk||t.warm>1.5;if(wx==='rain')Object.assign(t,{cov:low?.60:.74,sun:t.sun*(low?.55:.30),fog:.0019,vol:(t.vol||0)*.8,env:t.env*(low?1.1:1.25),exp:t.exp*1.05,head:1,lamp:Math.max(t.lamp,5)});if(wx==='fog')Object.assign(t,{cov:.42,sun:t.sun*(low?.42:.7),fog:.0115,vol:(t.vol||0)*2.2,env:t.env*.95,exp:t.exp*.94,head:1,lamp:Math.max(t.lamp,6)});
    U.uRain.value=wx==='rain'?1:0;U.uFogDen.value=t.fog;const el=t.el*D,az=t.az*D;U.uSun.value.set(Math.cos(el)*Math.sin(az),Math.sin(el),-Math.cos(el)*Math.cos(az)).normalize();
    const tr=sunTransmit(U.uSun.value,t.mie),m=this.mat.uniforms,gn=t.gain||[1,1,1];m.gain.value.set(...gn);this.dome.material.uniforms.star.value=t.gain?1:0;this.dome.material.uniforms.stK.value=wx==='rain'?0:wx==='fog'?.2:1;m.uMie.value=t.mie;m.dk.value=t.dk||0;m.gd.value=t.gd||0;m.ov.value=low||t.gain?0:wx==='rain'?.8:wx==='fog'?.5:0;m.cov.value=t.cov;m.sunC.value.set(tr[0],tr[1],tr[2]).multiplyScalar(5);if(t.dk)m.sunC.value.set(4.4,1.45,.42);
    const e=Math.sin(el);m.amb.value.set(.20,.30,.48).multiplyScalar(.25+1.1*Math.min(1,e*1.6)).add(new THREE.Vector3(tr[0],tr[1],tr[2]).multiplyScalar(.10));if(t.dk)m.amb.value.set(.13,.095,.19);
    const S=G.q.sky,Q=Math.max(1,S>>9);if(this.rt&&this.rt.width!==S){this.rt.dispose();this.rt=null}if(!this.rt)this.rt=new THREE.WebGLRenderTarget(S,S,{type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
    m.nS.value=S>3000?88:S>2000?72:56;const ac=r.autoClear,X=this.rt.texture;r.autoClear=false;this.rt.scissorTest=true;
    for(let i=0;i<Q*Q;i++){X.generateMipmaps=i===Q*Q-1;this.rt.scissor.set((i%Q)*S/Q,(i/Q|0)*S/Q,S/Q,S/Q);blit(this.mat,this.rt);if(tick&&(i%2||Q<3))await tick((i+1)/(Q*Q))}
    this.rt.scissorTest=false;X.generateMipmaps=true;r.autoClear=ac;this.dome.material.uniforms.sky.value=X;
    // probe horizon for fog colours
    const pr=new THREE.WebGLRenderTarget(4,1,{type:THREE.FloatType,depthBuffer:false});const s=U.uSun.value,h=new THREE.Vector3(s.x,0,s.z).normalize();
    const pm=new THREE.ShaderMaterial({vertexShader:QV,uniforms:{uSun:U.uSun,uMie:m.uMie,h:{value:h}},fragmentShader:`varying vec2 vUv;uniform vec3 uSun,h;${ATM}void main(){int i=int(gl_FragCoord.x);vec3 d=i==0?vec3(h.z,.05,-h.x):i==1?vec3(h.x,.06,h.z):i==2?vec3(-h.x,.06,-h.z):vec3(0.,1.,0.);gl_FragColor=vec4(atmo(normalize(d),uSun),1.);}`});blit(pm,pr);const b=new Float32Array(16);r.readRenderTargetPixels(pr,0,0,4,1,b);pr.dispose();r.setRenderTarget(null);
    const dim=.86;U.uFogCol.value.setRGB((b[0]*.5+b[8]*.5)*dim,(b[1]*.5+b[9]*.5)*dim,(b[2]*.5+b[10]*.5)*dim);U.uFogSun.value.setRGB(Math.min(b[4],2.4)*.52,Math.min(b[5],1.9)*.46,Math.min(b[6],1.5)*.40);if(t.dk){U.uFogCol.value.setRGB(.30,.165,.20);U.uFogSun.value.setRGB(1.25,.36,.10);if(wx==='fog'){U.uFogCol.value.setRGB(.33,.235,.245);U.uFogSun.value.setRGB(1.55,.62,.24)}}else if(t.gain&&wx!=='clear'){const k=wx==='fog'?3.2:1.3;U.uFogCol.value.setRGB(.026*k,.031*k,.046*k);U.uFogSun.value.setRGB(.034*k,.041*k,.058*k)}else if(!t.gain&&wx!=='clear'){for(const c of[U.uFogCol.value,U.uFogSun.value]){const l=c.r*.3+c.g*.5+c.b*.2;const k=low?.25:wx==='fog'?.40:.7;c.lerp(new THREE.Color(l*.93,l*.98,l*1.05),k)}}U.uWet.value=wx==='rain'?1:t.wet;if(t.gd){const a=U.uFogCol.value,b=U.uFogSun.value;a.r*=1.20;a.b*=.80;b.r*=1.22;b.g*=1.04;b.b*=.74}if(wx==='clear'||!t.gain)for(const c of[U.uFogCol.value,U.uFogSun.value]){c.r*=gn[0];c.g*=gn[1];c.b*=gn[2]}
    const wm=t.dk?[.95,.42,.15]:tr.map((x,i)=>x*[1,.94,.80][i]**((t.warm-1)*2.2));U.uSunCol.value.setRGB(...wm.map((x,i)=>x*(t.gain?gn[i]*3:1)));U.uLampK.value.setRGB(1,.70,.41).multiplyScalar(t.lamp);
    // lighting environment: clouds + sky, sun disc excluded (it is the directional light)
    const es=new THREE.Scene();const d2=this.dome.material.uniforms.disc.value;this.dome.material.uniforms.disc.value=0;es.add(this.dome);if(this.env)this.env.dispose();this.env=this.pm.fromScene(es,0,.1,200);
    // cars reflect asphalt and verge below the horizon, not more sky
    const lum=.10*(.35*Math.min(1,e*2)+.25)*(t.gain?.12:1),gr=new THREE.Mesh(new THREE.CylinderGeometry(60,60,.1,48),new THREE.MeshBasicMaterial({color:new THREE.Color(lum*1.05,lum,lum*.9)})),hd=new THREE.Mesh(new THREE.CylinderGeometry(59,59,5,48,1,true),new THREE.MeshBasicMaterial({color:new THREE.Color(lum*.7,lum*.9,lum*.4),side:THREE.BackSide}));gr.position.y=-1.2;hd.position.y=.6;es.add(gr,hd);if(this.carEnv)this.carEnv.dispose();this.carEnv=this.pm.fromScene(es,0,.1,200);this.carK=t.env*1.15;for(const m of[gr,hd]){m.geometry.dispose();m.material.dispose()}
    this.dome.material.uniforms.disc.value=1;G.scene.add(this.dome);G.scene.environment=this.env.texture;G.scene.environmentIntensity=t.env;
    for(const l of G.csm.lights){l.color.setRGB(...(t.gain?[.55,.75,1]:wm.map(x=>x/Math.max(...wm))));l.intensity=t.sun*Math.max(...tr)**.8}
    G.csm.lightDirection.copy(U.uSun.value).negate();return t}
}
export function makeCSM(q){const c=new CSM({maxFar:q.shadowFar,cascades:q.cascades,mode:'custom',customSplitsCallback:(n,near,far,out)=>{const f=n===3?[.055,.24,1]:n===2?[.12,1]:[1];f.forEach(x=>out.push(x))},parent:G.scene,shadowMapSize:q.shadow,lightDirection:new THREE.Vector3(0,-1,0),camera:G.camera,lightIntensity:3,lightMargin:380,lightFar:1500,lightNear:1,shadowBias:-.00012});
  c.fade=true;tuneLights(c);const uf=c.updateFrustums.bind(c);c.updateFrustums=()=>{uf();tuneLights(c)};return c}
const tuneLights=c=>(U.uShN.value.set(...(G.q.shN||[6,10])),c.lights).forEach((l,i)=>{const s=l.shadow,soft=c.cascades>2;s.normalBias=(soft?[.010,.030,.11]:[.018,.06,.22])[i]??.1;s.bias=soft?-.00003-.00002*i:-.00012;s.radius=soft?1/Math.max(1,s.camera.right-s.camera.left):[1.6,1.3,1][i]??1});
export function retuneCSM(q){const c=G.csm,old=c.lights,{color,intensity}=old[0];c.remove();c.lights=[];c.cascades=q.cascades;c.shadowMapSize=q.shadow;c.maxFar=q.shadowFar;c._createLights();tuneLights(c);for(const l of c.lights){l.color.copy(color);l.intensity=intensity}for(const l of old)l.dispose();
  c.shaders.forEach((_,m)=>{if(m.defines.CSM_CASCADES!==q.cascades){m.defines.CSM_CASCADES=q.cascades;m.needsUpdate=true}});c.updateFrustums()}
export function dropMaterial(m){G.csm.shaders.delete(m);m.dispose()}
