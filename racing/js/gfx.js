// Shared GPU plumbing: material patching (cascaded shadows + aerial fog), procedural texture baker, atmosphere + volumetric cloud bake.
import * as THREE from 'three';
import {CSM} from '../vendor/CSM.js';
import {clamp,lerp,rng} from './util.js';

export const U={uTime:{value:0},uSun:{value:new THREE.Vector3(0,1,0)},uFogCol:{value:new THREE.Color()},uFogSun:{value:new THREE.Color()},uFogDen:{value:.0003},uNoise:{value:null},uForest:{value:null},uCam:{value:new THREE.Vector3()},uSunCol:{value:new THREE.Color()},uLampK:{value:new THREE.Color(0,0,0)},uWet:{value:.3},uRain:{value:0},uWind:{value:1}};
export const G={renderer:null,csm:null,scene:null,camera:null,q:null};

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
    for(const k of ['uSun','uFogCol','uFogSun','uFogDen','uCam','uTime','uRain','uWind'])sh.uniforms[k]=U[k];
    sh.vertexShader=FOG_PV+sh.vertexShader.replace('#include <fog_vertex>','vFogV=transpose(mat3(viewMatrix))*mvPosition.xyz;');
    sh.fragmentShader=FOG_F+'uniform float uTime;\n'+sh.fragmentShader.replace('#include <fog_fragment>',(mat.blending===THREE.AdditiveBlending?'':'gl_FragColor.rgb=aerial(gl_FragColor.rgb);')+BAD);
    if(/Standard|Physical/.test(mat.type))sh.fragmentShader=sh.fragmentShader.replace('#include <lights_physical_fragment>','roughnessFactor*=1.-.42*uRain;\n#include <lights_physical_fragment>');
    if(patch)patch(sh);
    // street-lamp pools: irradiance painted into the blue channel of the ground map, added to every lit surface
    if(lit&&!/ShaderMaterial/.test(mat.type)){const own=!/sampler2D[^;]*uForest/.test(sh.fragmentShader);sh.uniforms.uForest=U.uForest;sh.uniforms.uLampK=U.uLampK;sh.fragmentShader=(own?'uniform sampler2D uForest;':'')+'uniform vec3 uLampK;\n'+sh.fragmentShader.replace('#include <opaque_fragment>','if(uLampK.r>0.){vec3 lw=vFogV+uCam;float lm=texture2D(uForest,(lw.xz+vec2(1300.,1500.))/2600.).b;lm*=lm*1.6+.25;vec3 ln=transpose(mat3(viewMatrix))*normal;outgoingLight+=diffuseColor.rgb*uLampK*lm*(.32+.68*clamp(ln.y,0.,1.));}\n#include <opaque_fragment>')}
    mat.userData.shader=sh};
  const k=key||('m'+serial++);mat.customProgramCacheKey=()=>k;return mat}
export function inject(sh,where,reps){for(const [a,b] of reps){if(!sh[where].includes(a))console.warn('inject miss',a);sh[where]=sh[where].replace(a,b)}}

const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));quad.frustumCulled=false;
const qs=new THREE.Scene();qs.add(quad);const qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
export const QV='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function blit(mat,rt){const r=G.renderer;quad.material=mat;r.setRenderTarget(rt||null);r.render(qs,qc)}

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
grass:{s:5.,body:`h=.08;col=mix(vec3(.030,.026,.014),vec3(.045,.042,.018),fb(p*14.,14.,4));ro=.95;
 for(int l=0;l<7;l++){float N=26.+float(l)*7.;vec2 q=p*N+float(l)*5.3;vec2 i=floor(q),f=q-i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 id=mod(i+g,N);vec2 r=h2(id+float(l)*91.),r2=h2(id+float(l)*91.+400.);
 float an=r.x*6.283;vec2 d=vec2(cos(an),sin(an))*(.45+.5*r2.x);vec2 o=g+h2(id+33.+float(l))*.9;vec2 w=f-o;float t=clamp(dot(w,d)/dot(d,d),0.,1.);float ds=length(w-d*t);float wd=.085*(1.-t*.85);
 float m=smoothstep(wd,wd*.45,ds);float hh=.18+float(l)*.085+t*.22;if(m>0.&&hh>h-.06){vec3 cc=mix(vec3(.045,.085,.014),vec3(.135,.185,.040),r2.y*r2.y);cc=mix(cc,vec3(.24,.20,.085),step(.88,r.y)*.8);cc*=.45+.75*t;col=mix(col,cc,m);h=mix(h,hh,m);}}}`},
gravel:{s:3.,body:`h=.1;col=vec3(.11,.095,.075)*(.7+.6*fb(p*30.,30.,3));ro=.9;for(int l=0;l<4;l++){float N=70.-float(l)*14.;vec4 a=wo(p*N+float(l)*3.7,N);float m=smoothstep(.47,.38,a.x);float hh=.25+.17*float(l)*.8+(1.-a.x*2.)*.25;
 if(a.z>.25+.08*float(l)){vec3 c=mix(vec3(.22,.19,.15),vec3(.46,.42,.36),a.w);c=mix(c,vec3(.17,.17,.18),step(.8,a.z));c*=.8+.35*fb(p*180.,180.,2);col=mix(col,c*(.55+.55*smoothstep(.47,.2,a.x)),m);h=mix(h,hh,m);}}`},
rock:{s:14.,body:`vec2 w=p+.05*vec2(fb(p*5.,5.,4),fb(p*5.+9.,5.,4));float r=rg(w*vec2(4.,7.),1e5,1)*0.+rg(p*5.,5.,7);float st=fb(vec2(p.x*3.,p.y*24.)+0.,1e5,1)*0.+fb(p*vec2(4.,20.),20.,1)*0.;
 float lay=vn(vec2(p.x*4.,(p.y+.04*fb(p*4.,4.,4))*28.),28.);vec4 c1=wo(p*7.+fb(p*8.,8.,3)*.9,7.),c2=wo(p*19.,19.);float cr=smoothstep(.0,.10,c1.y-c1.x),cr2=smoothstep(0.,.12,c2.y-c2.x);
 h=clamp(.12+.45*r+.18*lay+.22*c1.z*cr+.05*c2.z,0.,1.)*(.55+.45*cr)*(.85+.15*cr2);float g=fb(p*60.,60.,4);
 col=mix(vec3(.16,.145,.125),vec3(.36,.335,.295),clamp(h*1.2-.15,0.,1.));col=mix(col,vec3(.33,.25,.165),smoothstep(.5,.78,fb(p*6.+4.,6.,4))*.55);col*=.65+.6*g;col*=.45+.55*cr;ro=.86;`},
wave:{s:1.,body:`float s=0.;for(int i=0;i<26;i++){float f=float(i);vec2 k=floor((h2(vec2(f,3.))-vec2(.5,.35))*vec2(20.,20.)*(1.+f*.10));float a=1./(1.5+length(k)*.55);s+=a*(1.-abs(sin(3.14159*(dot(k,p)+h1(vec2(f,9.))))))*1.;}
 h=clamp(s*.115+.22*fb(p*22.,22.,4)*.5,0.,1.);col=vec3(h);ro=h;`},
};
const texRT={};
// Re-running this at another size keeps the same texture objects, so materials need no change.
export function bakeTextures(){const out={},r=G.renderer,N=G.q.tex,an=Math.min(16,r.capabilities.getMaxAnisotropy());
  const mk=(n,id)=>{if(texRT[id]){texRT[id].setSize(n,n);return texRT[id]}const t=texRT[id]=new THREE.WebGLRenderTarget(n,n,{type:THREE.UnsignedByteType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});t.texture.wrapS=t.texture.wrapT=THREE.RepeatWrapping;t.texture.anisotropy=an;return t};
  for(const k in TEX){const n=k==='wave'?512:N,a=mk(n,k+'a'),b=mk(n,k+'n');
    const m=new THREE.ShaderMaterial({vertexShader:QV,fragmentShader:`varying vec2 vUv;${NOISE}void main(){vec2 p=vUv;vec3 col;float h,ro;${TEX[k].body}gl_FragColor=vec4(sqrt(clamp(col,0.,1.)),h);}`,depthTest:false,depthWrite:false});blit(m,a);
    const m2=new THREE.ShaderMaterial({uniforms:{t:{value:a.texture},px:{value:1/n},k:{value:{asphalt:1.6,grass:3.2,gravel:3.4,rock:9,wave:5}[k]}},vertexShader:QV,fragmentShader:`varying vec2 vUv;uniform sampler2D t;uniform float px,k;float H(vec2 o){return textureLod(t,vUv+o*px,0.).a;}
      void main(){vec2 g=vec2(H(vec2(-1,0))-H(vec2(1,0)),H(vec2(0,-1))-H(vec2(0,1)))*k;vec2 g2=vec2(H(vec2(-4,0))-H(vec2(4,0)),H(vec2(0,-4))-H(vec2(0,4)))*k*.35;vec3 n=normalize(vec3(g+g2,1.));float h=H(vec2(0));float av=0.;for(int i=0;i<12;i++){float a=float(i)*2.4;av+=H(vec2(cos(a),sin(a))*(2.+float(i)*.9));}av/=12.;
      gl_FragColor=vec4(n.xy*.5+.5,clamp(1.-(av-h)*2.2,0.,1.),h);}`,depthTest:false,depthWrite:false});blit(m2,b);m.dispose();m2.dispose();
    out[k]={a:a.texture,n:b.texture,s:1/TEX[k].s}}
  const nz=mk(512,'noise');const m=new THREE.ShaderMaterial({vertexShader:QV,fragmentShader:`varying vec2 vUv;${NOISE}void main(){vec2 p=vUv;gl_FragColor=vec4(fb(p*4.,4.,7),fb(p*16.+3.,16.,5),rg(p*6.,6.,6),h1(gl_FragCoord.xy));}`,depthTest:false});blit(m,nz);U.uNoise.value=nz.texture;m.dispose();r.setRenderTarget(null);return out}

function noise3D(N=64){const d=new Uint8Array(N*N*N*2),R=rng(5);
  const perl=(per)=>{const g=new Float32Array(per**3);for(let i=0;i<g.length;i++)g[i]=R();return(x,y,z)=>{x*=per;y*=per;z*=per;const i=x|0,j=y|0,k=z|0,a=(i+1)%per,b=(j+1)%per,c=(k+1)%per;let u=x-i,v=y-j,w=z-k;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);const q=(i,j,k)=>g[(k*per+j)*per+i];return lerp(lerp(lerp(q(i,j,k),q(a,j,k),u),lerp(q(i,b,k),q(a,b,k),u),v),lerp(lerp(q(i,j,c),q(a,j,c),u),lerp(q(i,b,c),q(a,b,c),u),v),w)}};
  const worl=(per)=>{const g=new Float32Array(per**3*3);for(let i=0;i<g.length;i++)g[i]=R();return(x,y,z)=>{x*=per;y*=per;z*=per;const i=x|0,j=y|0,k=z|0;let m=9;for(let c=-1;c<=1;c++)for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const o=((((k+c+per)%per)*per+(j+b+per)%per)*per+(i+a+per)%per)*3;const dx=i+a+g[o]-x,dy=j+b+g[o+1]-y,dz=k+c+g[o+2]-z,q=dx*dx+dy*dy+dz*dz;if(q<m)m=q}return 1-Math.min(1,Math.sqrt(m))}};
  const p=[perl(4),perl(8),perl(16),perl(32)],w=[worl(4),worl(8),worl(16)];let o=0;
  for(let k=0;k<N;k++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=i/N,y=j/N,z=k/N;const f=p[0](x,y,z)*.5+p[1](x,y,z)*.28+p[2](x,y,z)*.15+p[3](x,y,z)*.07;const a=w[0](x,y,z),b=w[1](x,y,z),c=w[2](x,y,z);
    d[o++]=clamp((f*.55+a*.5)*255*.98,0,255);d[o++]=clamp((a*.35+b*.4+c*.25)*255*1.15,0,255)}
  const t=new THREE.Data3DTexture(d,N,N,N);t.format=THREE.RGFormat;t.minFilter=t.magFilter=THREE.LinearFilter;t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.unpackAlignment=1;t.needsUpdate=true;return t}

export const TIMES={
  day:{name:'צהריים',el:38,az:222,cov:.42,fog:.00060,exp:.84,gr:[[-.010,.001,.014],[.030,.012,-.024],1.14],sun:22,env:1.15,vol:.0011,wet:.15,head:0,mie:.8,lamp:0,warm:1.15},
  golden:{name:'שעת הזהב',el:14,az:238,cov:.46,fog:.00080,exp:1.03,gd:1,gr:[[-.004,.001,.012],[.044,.014,-.040],1.12],sun:46,env:2.1,vol:.0008,wet:.22,head:0,mie:1.2,lamp:0,warm:1.55},
  dusk:{name:'שקיעה',el:7.5,az:246,cov:.50,fog:.00085,exp:1.62,sun:62,env:1.75,vol:.0042,dk:1,gr:[[-.006,.001,.016],[.036,.010,-.028],1.08],wet:.30,head:1,mie:1.2,lamp:7,warm:1.1},
  night:{name:'לילה',el:33,az:228,cov:.42,fog:.00085,exp:1.75,gr:[[-.010,.002,.026],[.030,.010,-.024],1.12],sun:5,env:4.2,vol:.010,wet:.6,head:1,mie:.8,lamp:17,warm:1,gain:[.020,.034,.066]},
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
    this.mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthTest:false,depthWrite:false,uniforms:{uSun:U.uSun,uMie:{value:1},n3:{value:this.n3},cov:{value:.5},sunC:{value:new THREE.Vector3()},amb:{value:new THREE.Vector3()},uNoise:U.uNoise,gain:{value:new THREE.Vector3(1,1,1)},dk:{value:0},gd:{value:0},ov:{value:0}},
      vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
      fragmentShader:`precision highp sampler3D;varying vec3 vD;uniform vec3 uSun,sunC,amb,gain;uniform sampler3D n3;uniform float cov,dk,gd,ov;uniform sampler2D uNoise;${ATM}
const float H0=1500.,H1=3300.;
float den(vec3 p,bool det){float y=(p.y-H0)/(H1-H0);if(y<0.||y>1.)return 0.;float big=texture(uNoise,p.xz*.000024+.13).r;float c=cov+(big-.5)*.85;float b=texture(n3,p*vec3(.000125,.00017,.000125)).r;
 float pr=smoothstep(0.,.10,y)*smoothstep(1.,.25+.4*big,y);float d=b*pr-(1.-c)*.92;if(d<=0.)return 0.;if(det){float w=texture(n3,p*.00082).g;float w2=texture(n3,p*.0027).g;d-=(.6*w2+.4*w)*.0+(1.-w)*.16*(1.-d*2.)+(1.-w2)*.07;}return clamp(d*3.2,0.,1.);}
float hg(float m,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){vec3 d=normalize(vD);vec3 rd=d;rd.y=max(rd.y,.004);rd=normalize(rd);vec3 c=atmo(rd,uSun);
 float mu=dot(rd,uSun);
 // sunset: orange at the sun, red and magenta around it, violet overhead
 if(dk>0.){float az=dot(normalize(rd.xz),normalize(uSun.xz))*.5+.5,y=rd.y;vec3 g=mix(mix(vec3(.72,.31,.25),vec3(2.25,.60,.09),pow(az,2.4)),mix(vec3(.30,.16,.27),vec3(1.40,.27,.16),pow(az,2.)),smoothstep(.0,.15,y));g=mix(g,mix(vec3(.075,.080,.22),vec3(.27,.11,.33),pow(az,1.5)),smoothstep(.07,.38,y));g=mix(g,vec3(.030,.045,.165),smoothstep(.32,.95,y));g+=vec3(2.7,.74,.12)*pow(max(mu,0.),26.)+vec3(1.1,.26,.10)*pow(max(mu,0.),5.)*.6;c=mix(c,g*.85,dk);}
 // golden hour: warm haze along the horizon, strongest toward the sun
 if(gd>0.){float az=dot(normalize(rd.xz),normalize(uSun.xz))*.5+.5;c=c*vec3(1.20,1.02,.84)+vec3(1.05,.50,.13)*pow(az,3.)*exp(-rd.y*5.)+vec3(.24,.13,.05)*exp(-rd.y*7.)+vec3(1.5,.72,.20)*pow(max(mu,0.),24.);}
 if(ov>0.){float l=dot(c,vec3(.3,.5,.2));c=mix(c,mix(vec3(l),c,.35)*vec3(.86,.94,1.05)*.8,ov);}
 // cirrus
 if(rd.y>.02){vec2 q=rd.xz/rd.y*7.;float a=texture(uNoise,q*vec2(.012,.03)+.3).r,b=texture(uNoise,q*vec2(.035,.10)+a*.15).b;float ci=smoothstep(.45,.85,a)*smoothstep(.25,.8,b)*.55*smoothstep(.03,.2,rd.y);c=mix(c,sunC*(.16+.55*hg(mu,.7))+amb*.9,ci*.6);}
 if(rd.y>.015){float t0=H0/rd.y,t1=min(H1/rd.y,t0+16000.);const int N=56;float ds=(t1-t0)/float(N);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5);float t=t0+ds*j,T=1.;vec3 L=vec3(0.);float ph=mix(hg(mu,.62),hg(mu,-.18),.45)+.05*hg(mu,.93);float dpt=0.,dw=0.;
  for(int i=0;i<N;i++){vec3 p=rd*t;float q=den(p,true);if(q>.004){float o=0.;float ls=55.;vec3 s=p;for(int k=0;k<6;k++){s+=uSun*ls;o+=den(s,k<3)*ls;ls*=1.75;}
    float ext=.011*q;float bt=exp(-o*.011),be=bt*.72+exp(-o*.0028)*.26+exp(-o*.0007)*.07;float y=(p.y-H0)/(H1-H0);vec3 li=sunC*be*ph*5.2*(1.-.55*exp(-ext*ds*2.2))+amb*(.35+.75*y);
    float a=1.-exp(-ext*ds);L+=T*a*li;dpt+=t*T*a;dw+=T*a;T*=1.-a;if(T<.02)break;}t+=ds;}
  if(dw>0.){float dd=dpt/dw;float f=exp(-dd*.000028*(1.+uMie*.3));L=mix(c*(1.-T),L,f);}
  float hf=smoothstep(.015,.06,rd.y);c=mix(c,c*T+L,hf);}
 if(d.y<0.)c=mix(c,c*vec3(.30,.29,.25),smoothstep(0.,-.12,d.y));
 gl_FragColor=vec4(min(c,vec3(60.))*gain,1.);}`});
    this.box=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),this.mat);this.box.frustumCulled=false;this.bs=new THREE.Scene();this.bs.add(this.box);
    this.pm=new THREE.PMREMGenerator(G.renderer);
    this.dome=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{sky:{value:null},uSun:U.uSun,sunC:this.mat.uniforms.sunC,uFogCol:U.uFogCol,uFogSun:U.uFogSun,uFogDen:U.uFogDen,uCam:U.uCam,disc:{value:1},star:{value:0},uNoise:U.uNoise},
      vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=p.xyww;}',
      fragmentShader:`varying vec3 vD;uniform samplerCube sky;uniform vec3 uSun,sunC,uFogCol,uFogSun;uniform float disc,star,uFogDen;uniform sampler2D uNoise;float sh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}void main(){vec3 d=normalize(vD),e=d;if(d.y>.02){vec2 q=d.xz/(d.y+.12);vec2 w=texture2D(uNoise,q*.42).rg+.5*texture2D(uNoise,q*1.7+.37).gr-.75;e=normalize(d+vec3(w.x,(w.x-w.y)*.4,w.y)*.055*smoothstep(.02,.14,d.y)*(1.-smoothstep(.90,.99,dot(d,uSun))));}vec3 c=textureCube(sky,e).rgb;if(star>0.){vec3 g=d*190.,i=floor(g);float q=sh(i);float s=step(.985,q)*smoothstep(.42,.0,length(fract(g)-.5))*fract(q*913.);c+=vec3(.8,.9,1.1)*s*1.6*smoothstep(.05,.3,d.y)*smoothstep(.055,.02,c.g);}float m=dot(d,uSun);float occ=smoothstep(3.5,.6,dot(c,vec3(.33)))*0.+1.;
        c+=sunC*disc*mix(1.,.05,star)*(smoothstep(.99990,.99996,m)*55.+pow(max(m,0.),1800.)*1.8+pow(max(m,0.),220.)*.12)*occ;vec3 f=mix(uFogCol,uFogSun,.75*pow(max(m,0.),7.)+.25*pow(max(m,0.),2.));c=mix(c,f,max(smoothstep(.05,-.01,d.y)*.9,1.-exp(-uFogDen*83./max(d.y,.004))));gl_FragColor=vec4(c,1.);}`}));
    this.dome.frustumCulled=false;this.dome.renderOrder=-10}
  async set(id,tick,wx='clear'){const t=this.t={...TIMES[id]},r=G.renderer,D=Math.PI/180;const low=t.dk||t.warm>1.5;if(wx==='rain')Object.assign(t,{cov:low?.60:.74,sun:t.sun*(low?.55:.30),fog:.0019,vol:(t.vol||0)*.8,env:t.env*(low?1.1:1.25),exp:t.exp*1.05,head:1,lamp:Math.max(t.lamp,5)});if(wx==='fog')Object.assign(t,{cov:.42,sun:t.sun*(low?.42:.7),fog:.0115,vol:(t.vol||0)*2.2,env:t.env*.95,exp:t.exp*.94,head:1,lamp:Math.max(t.lamp,6)});
    U.uRain.value=wx==='rain'?1:0;U.uFogDen.value=t.fog;const el=t.el*D,az=t.az*D;U.uSun.value.set(Math.cos(el)*Math.sin(az),Math.sin(el),-Math.cos(el)*Math.cos(az)).normalize();
    const tr=sunTransmit(U.uSun.value,t.mie),m=this.mat.uniforms,gn=t.gain||[1,1,1];m.gain.value.set(...gn);this.dome.material.uniforms.star.value=t.gain?1:0;m.uMie.value=t.mie;m.dk.value=t.dk||0;m.gd.value=t.gd||0;m.ov.value=low||t.gain?0:wx==='rain'?.8:wx==='fog'?.5:0;m.cov.value=t.cov;m.sunC.value.set(tr[0],tr[1],tr[2]).multiplyScalar(5);if(t.dk)m.sunC.value.set(4.4,1.45,.42);
    const e=Math.sin(el);m.amb.value.set(.20,.30,.48).multiplyScalar(.25+1.1*Math.min(1,e*1.6)).add(new THREE.Vector3(tr[0],tr[1],tr[2]).multiplyScalar(.10));if(t.dk)m.amb.value.set(.13,.095,.19);
    const S=G.q.sky;if(this.rt&&this.rt.width!==S){this.rt.dispose();this.rt=null}if(!this.rt){this.rt=new THREE.WebGLCubeRenderTarget(S,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});}
    const cc=new THREE.CubeCamera(.1,10,this.rt);cc.coordinateSystem=r.coordinateSystem;cc.updateCoordinateSystem();cc.updateMatrixWorld(true);const ac=r.autoClear;r.autoClear=false;
    this.rt.scissorTest=true;const Q=S>300?2:1;const gm=this.rt.texture.generateMipmaps;
    for(let f=0;f<6;f++){for(let i=0;i<Q*Q;i++){this.rt.texture.generateMipmaps=gm&&f===5&&i===Q*Q-1;this.rt.scissor.set((i%Q)*S/Q,(i/Q|0)*S/Q,S/Q,S/Q);r.setRenderTarget(this.rt,f);r.render(this.bs,cc.children[f]);if(tick)await tick((f*Q*Q+i+1)/(6*Q*Q))}}
    this.rt.scissorTest=false;this.rt.texture.generateMipmaps=gm;r.autoClear=ac;this.dome.material.uniforms.sky.value=this.rt.texture;
    // probe horizon for fog colours
    const pr=new THREE.WebGLRenderTarget(4,1,{type:THREE.FloatType,depthBuffer:false});const s=U.uSun.value,h=new THREE.Vector3(s.x,0,s.z).normalize();
    const pm=new THREE.ShaderMaterial({vertexShader:QV,uniforms:{uSun:U.uSun,uMie:m.uMie,h:{value:h}},fragmentShader:`varying vec2 vUv;uniform vec3 uSun,h;${ATM}void main(){int i=int(gl_FragCoord.x);vec3 d=i==0?vec3(h.z,.05,-h.x):i==1?vec3(h.x,.06,h.z):i==2?vec3(-h.x,.06,-h.z):vec3(0.,1.,0.);gl_FragColor=vec4(atmo(normalize(d),uSun),1.);}`});blit(pm,pr);const b=new Float32Array(16);r.readRenderTargetPixels(pr,0,0,4,1,b);pr.dispose();r.setRenderTarget(null);
    const dim=.86;U.uFogCol.value.setRGB((b[0]*.5+b[8]*.5)*dim,(b[1]*.5+b[9]*.5)*dim,(b[2]*.5+b[10]*.5)*dim);U.uFogSun.value.setRGB(Math.min(b[4],2.4)*.52,Math.min(b[5],1.9)*.46,Math.min(b[6],1.5)*.40);if(t.dk){U.uFogCol.value.setRGB(.30,.165,.20);U.uFogSun.value.setRGB(1.25,.36,.10);if(wx==='fog'){U.uFogCol.value.setRGB(.33,.235,.245);U.uFogSun.value.setRGB(1.55,.62,.24)}}else if(t.gain&&wx!=='clear'){const k=wx==='fog'?3.2:1.3;U.uFogCol.value.setRGB(.026*k,.031*k,.046*k);U.uFogSun.value.setRGB(.034*k,.041*k,.058*k)}else if(!t.gain&&wx!=='clear'){for(const c of[U.uFogCol.value,U.uFogSun.value]){const l=c.r*.3+c.g*.5+c.b*.2;const k=low?.25:wx==='fog'?.40:.7;c.lerp(new THREE.Color(l*.93,l*.98,l*1.05),k)}}U.uWet.value=wx==='rain'?1:t.wet;if(t.gd){const a=U.uFogCol.value,b=U.uFogSun.value;a.r*=1.20;a.b*=.80;b.r*=1.22;b.g*=1.04;b.b*=.74}if(wx==='clear'||!t.gain)for(const c of[U.uFogCol.value,U.uFogSun.value]){c.r*=gn[0];c.g*=gn[1];c.b*=gn[2]}
    const wm=t.dk?[.95,.42,.15]:tr.map((x,i)=>x*[1,.94,.80][i]**((t.warm-1)*2.2));U.uSunCol.value.setRGB(...wm.map((x,i)=>x*(t.gain?gn[i]*3:1)));U.uLampK.value.setRGB(1,.66,.34).multiplyScalar(t.lamp);
    // lighting environment: clouds + sky, sun disc excluded (it is the directional light)
    const es=new THREE.Scene();const d2=this.dome.material.uniforms.disc.value;this.dome.material.uniforms.disc.value=0;es.add(this.dome);if(this.env)this.env.dispose();this.env=this.pm.fromScene(es,0,.1,200);
    // cars reflect asphalt and verge below the horizon, not more sky
    const lum=.10*(.35*Math.min(1,e*2)+.25)*(t.gain?.12:1),gr=new THREE.Mesh(new THREE.CylinderGeometry(60,60,.1,48),new THREE.MeshBasicMaterial({color:new THREE.Color(lum*1.05,lum,lum*.9)})),hd=new THREE.Mesh(new THREE.CylinderGeometry(59,59,5,48,1,true),new THREE.MeshBasicMaterial({color:new THREE.Color(lum*.7,lum*.9,lum*.4),side:THREE.BackSide}));gr.position.y=-1.2;hd.position.y=.6;es.add(gr,hd);if(this.carEnv)this.carEnv.dispose();this.carEnv=this.pm.fromScene(es,0,.1,200);this.carK=t.env*1.15;for(const m of[gr,hd]){m.geometry.dispose();m.material.dispose()}
    this.dome.material.uniforms.disc.value=1;G.scene.add(this.dome);G.scene.environment=this.env.texture;G.scene.environmentIntensity=t.env;
    for(const l of G.csm.lights){l.color.setRGB(...(t.gain?[.55,.75,1]:wm.map(x=>x/Math.max(...wm))));l.intensity=t.sun*Math.max(...tr)**.8}
    G.csm.lightDirection.copy(U.uSun.value).negate();return t}
}
export function makeCSM(q){const c=new CSM({maxFar:q.shadowFar,cascades:q.cascades,mode:'custom',customSplitsCallback:(n,near,far,out)=>{const f=n===3?[.055,.24,1]:n===2?[.12,1]:[1];f.forEach(x=>out.push(x))},parent:G.scene,shadowMapSize:q.shadow,lightDirection:new THREE.Vector3(0,-1,0),camera:G.camera,lightIntensity:3,lightMargin:380,lightFar:1500,lightNear:1,shadowBias:-.00012});
  c.fade=true;tuneLights(c);return c}
const tuneLights=c=>c.lights.forEach((l,i)=>{l.shadow.normalBias=[.018,.06,.22][i]??.1;l.shadow.radius=[1.6,1.3,1][i]??1});
export function retuneCSM(q){const c=G.csm,old=c.lights,{color,intensity}=old[0];c.remove();c.lights=[];c.cascades=q.cascades;c.shadowMapSize=q.shadow;c.maxFar=q.shadowFar;c._createLights();tuneLights(c);for(const l of c.lights){l.color.copy(color);l.intensity=intensity}for(const l of old)l.dispose();
  c.shaders.forEach((_,m)=>{if(m.defines.CSM_CASCADES!==q.cascades){m.defines.CSM_CASCADES=q.cascades;m.needsUpdate=true}});c.updateFrustums()}
export function dropMaterial(m){G.csm.shaders.delete(m);m.dispose()}
