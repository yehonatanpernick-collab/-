// Shared GLSL. Distances: metres in materials, kilometres inside the atmosphere code.
export const CONST = `
#define PI 3.14159265359
#define sat(x) clamp(x,0.,1.)
const float RG=6360., RT=6460.;
const float EARTH=6360000.;
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 hash32(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
float remap(float v,float a,float b,float c,float d){ return c+(v-a)*(d-c)/(b-a); }
float pow5(float x){ float y=x*x; return y*y*x; }
vec2 octE(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); vec2 p=n.xz; if(n.y<0.) p=(1.-abs(p.yx))*vec2(p.x>=0.?1.:-1.,p.y>=0.?1.:-1.); return p*.5+.5; }
vec3 octD(vec2 e){ e=e*2.-1.; vec3 n=vec3(e.x,1.-abs(e.x)-abs(e.y),e.y); if(n.y<0.) n.xz=(1.-abs(n.zx))*vec2(n.x>=0.?1.:-1.,n.z>=0.?1.:-1.); return normalize(n); }
`;
// uAtm: x haze (mie density), y mie asymmetry, z ozone, w ground albedo
export const ATM = `
uniform vec4 uAtm;
const vec3 RAY=vec3(5.802,13.558,33.1)*1e-3, OZO=vec3(.650,1.881,.085)*1e-3;
void medium(float h,out vec3 sR,out float sM,out vec3 ext){ h=max(h,0.); float dR=exp(-h/8.),dM=exp(-h/1.2)*uAtm.x,dO=max(0.,1.-abs(h-25.)/15.); sR=RAY*dR; sM=3.996e-3*dM; ext=sR+vec3(4.44e-3*dM)+OZO*dO*uAtm.z; }
float phR(float c){ return .0596831*(1.+c*c); }
float phM(float c){ float g=uAtm.y,g2=g*g; return .1193662*((1.-g2)*(1.+c*c))/((2.+g2)*pow(max(1.+g2-2.*g*c,1e-4),1.5)); }
vec2 transUV(float h,float mu){ float r=RG+h; float H=sqrt((RT-RG)*(RT+RG)),rho=sqrt(max(0.,h*(h+2.*RG))); float rm=r*mu; float d=max(0.,-rm+sqrt(max(rm*rm+(RT-r)*(RT+r),0.))); float a=RT-r,b=rho+H; return vec2(.5/256.+(d-a)/(b-a)*(255./256.),.5/64.+rho/H*(63./64.)); }
float horizonCos(float h){ return -sqrt(max(0.,h*(h+2.*RG)))/(RG+h); }
`;
export const ATM_LUT = `
uniform sampler2D tTrans; uniform sampler2D tMulti;
vec3 sunT(float h,float mu){ h=max(h,0.0005); float v=smoothstep(-.009,.009,mu-horizonCos(h)); return texture(tTrans,transUV(h,mu)).rgb*v; }
vec3 multiS(float h,float mu){ return texture(tMulti,vec2(.5/32.+(mu*.5+.5)*(31./32.),.5/32.+sat(h/(RT-RG))*(31./32.))).rgb; }
`;
export const SKYVIEW = `
// sky-view mapping: azimuth relative to the sun, non-linear around the horizon
vec2 skyUV(vec3 d,vec3 sun,float h){ float r=RG+h; float b=acos(clamp(sqrt(max(0.,h*(h+2.*RG)))/r,0.,1.)); float zh=PI-b; float a=acos(clamp(d.y,-1.,1.)); float y; if(a<zh) y=.5*(1.-sqrt(max(0.,1.-a/zh))); else y=.5+.5*sqrt(max(0.,(a-zh)/max(b,1e-5)));
  vec2 dh=d.xz,sh=sun.xz; float c=dot(dh,sh)/max(length(dh)*length(sh),1e-6); float x=sqrt(sat(-c*.5+.5)); return vec2(.5/SKW+x*(1.-1./SKW),.5/SKH+y*(1.-1./SKH)); }
`.replace(/SKW/g, '192.').replace(/SKH/g, '108.');
// sky colour for any direction (without the sun disk)
export const SKY = `
uniform sampler2D tSky; uniform vec3 uSun; uniform float uCamKm;
vec3 skyCol(vec3 d){ return texture(tSky,skyUV(d,uSun,uCamKm)).rgb; }
`;
// terrain height: 16-bit integer texture, Catmull-Rom or bilinear
export const HEIGHT = `
uniform usampler2D tHeight; uniform vec3 uCam;
float hTex(ivec2 p){ p=clamp(p,ivec2(0),ivec2(4095)); return float(texelFetch(tHeight,p,0).r)*.075-600.; }
float hBil(vec2 xz){ vec2 f=(xz+32768.)/16.-.5; vec2 i=floor(f); f-=i; ivec2 p=ivec2(i); return mix(mix(hTex(p),hTex(p+ivec2(1,0)),f.x),mix(hTex(p+ivec2(0,1)),hTex(p+ivec2(1,1)),f.x),f.y); }
vec4 cw(float t){ float t2=t*t,t3=t2*t; return vec4(-.5*t3+t2-.5*t,1.5*t3-2.5*t2+1.,-1.5*t3+2.*t2+.5*t,.5*t3-.5*t2); }
float hCub(vec2 xz){ vec2 f=(xz+32768.)/16.-.5; vec2 i=floor(f); f-=i; ivec2 p=ivec2(i); vec4 wx=cw(f.x),wy=cw(f.y); float s=0.; for(int j=0;j<4;j++){ float r=0.; for(int k=0;k<4;k++) r+=wx[k]*hTex(p+ivec2(k-1,j-1)); s+=r*wy[j]; } return s; }
float curve(vec2 d){ return dot(d,d)*(.5/EARTH); }
`;
// normal map: slope-friendly encoding
export const NENC = `
vec2 nEnc(vec2 n){ return (1.25*n/(.25+abs(n)))*.5+.5; }
vec2 nDec(vec2 e){ e=e*2.-1.; return .25*e/(1.25-abs(e)); }
`;
// sun visibility helpers. tShad: near cascades (depth compare), tTSh: terrain shadow plane height, tCSh: cloud transmittance
export const SHADOW = `
uniform sampler2D tTSh; uniform sampler2D tCSh; uniform vec4 uCShO; // cloud shadow: origin xz, 1/size, strength
uniform sampler2DShadow tShad; uniform mat4 uShM[3]; uniform vec4 uShP; // x: texel, y: number of cascades
float terrShadow(vec3 wp){ vec2 uv=(wp.xz+32768.)/65536.; if(any(greaterThan(abs(uv-.5),vec2(.5)))) return 1.; vec2 s=texture(tTSh,uv).rg; return smoothstep(-s.y,s.y,wp.y-s.x+s.y*.35); }
float cloudShadow(vec3 wp){ vec2 p=wp.xz+uShSlant.xy*(wp.y-uShSlant.z); vec2 uv=(p-uCShO.xy)*uCShO.z+.5; vec2 e=smoothstep(.5,.44,abs(uv-.5)); return mix(1.,texture(tCSh,uv).r,uCShO.w*e.x*e.y*smoothstep(uClH.x+uClH.y*.7,uClH.x,wp.y)); }
uniform vec3 uShB; uniform vec4 uShS; // bias per map | map 0: metres per depth unit, metres per uv, aircraft depth
float pcfN(int i,vec3 c,float b,float rad){ float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853; float s=0.; for(int k=0;k<8;k++){ float r=sqrt((float(k)+.5)/8.)*rad*uShP.x,t=a+float(k)*2.39996323; vec2 u=clamp(c.xy+vec2(cos(t),sin(t))*r,.003,.997); s+=texture(tShad,vec3((u.x+float(i))/3.,u.y,c.z-b)); } return s*.125; }
float csm(vec3 rp,float ndl){ // rp: camera-relative position. map 0 holds only the player's aircraft, 1 and 2 the surroundings
  if(uShP.y<.5) return 1.; float s=1.; float k=1.+3.*(1.-ndl); vec3 c=(uShM[0]*vec4(rp,1.)).xyz*.5+.5; if(all(lessThan(abs(c.xy-.5),vec2(.497)))&&c.z>0.&&c.z<1.){ float dz=max(c.z-uShS.z,0.)*uShS.x; s=mix(1.,pcfN(0,c,uShB.x*k,clamp(1.5+dz*.0045/(uShS.y*uShP.x),1.5,26.)),smoothstep(1800.,500.,dz)); }
  for(int i=1;i<3;i++){ if(float(i)>=uShP.y) break; c=(uShM[i]*vec4(rp,1.)).xyz*.5+.5; vec2 e=abs(c.xy-.5); if(all(lessThan(e,vec2(.492)))&&c.z<1.&&c.z>0.){ float q=pcfN(i,c,(i==1?uShB.y:uShB.z)*k,1.6); float f=max(e.x,e.y); s=min(s,mix(q,1.,float(i)>=uShP.y-1.?smoothstep(.40,.49,f):0.)); break; } }
  return s; }
`.replace('uniform vec4 uCShO;', 'uniform vec4 uCShO; uniform vec3 uShSlant; uniform vec2 uClH;');
export const IRR = `
uniform sampler2D tIrr; // octahedral sky irradiance / PI
vec3 skyIrr(vec3 n){ return texture(tIrr,octE(n)*(15./16.)+.5/16.).rgb; }
`;

// physically based shading shared by aircraft, buildings and ships
export const PBR = `
uniform samplerCube tEnv; uniform float uEnvMip;
vec3 envSpec(vec3 R,float r){ return textureLod(tEnv,R,sqrt(r)*uEnvMip*.92).rgb; }
vec2 envB(float r,float nv){ vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; return vec2(-1.04,1.04)*a+q.zw; }
float ggx(float a,float nh){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float visS(float a,float nl,float nv){ float k=a*.5; return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
struct Surf{ vec3 alb; float metal; float rough; float coat; float ao; vec3 N; vec3 Ng; };
vec3 pbr(Surf s,vec3 V,vec3 L,vec3 sunC,float sh,vec3 moon,vec3 moonC){ float nv=max(dot(s.N,V),.001),r=clamp(s.rough,.04,1.),a=r*r; vec3 f0=mix(vec3(.04),s.alb,s.metal),dif=s.alb*(1.-s.metal); vec3 c=vec3(0.); float nl=sat(dot(s.N,L)); if(nl>0.&&sh>0.){ vec3 H=normalize(V+L); float nh=sat(dot(s.N,H)),vh=sat(dot(V,H)); vec3 F=f0+(1.-f0)*pow5(1.-vh); c=(dif*(1.-F)/PI+min(F*ggx(a,nh)*visS(a,nl,nv),vec3(40.)))*sunC*nl*sh; }
  c+=dif*moonC*sat(dot(s.N,moon))/PI; vec2 ab=envB(r,nv); float so=sat(pow(nv+s.ao,exp2(-16.*r-1.))-1.+s.ao); c+=dif*skyIrr(s.N)*s.ao+envSpec(reflect(-V,s.N),r)*(f0*ab.x+ab.y)*so;
  if(s.coat>0.){ float nc=max(dot(s.Ng,V),.001); float F=(.04+.96*pow5(1.-nc))*s.coat; c*=1.-F; c+=envSpec(reflect(-V,s.Ng),.03)*F*so; float ng=sat(dot(s.Ng,L)); if(ng>0.){ vec3 H=normalize(V+L); float nh=sat(dot(s.Ng,H)); c+=sunC*sh*ng*min(ggx(.012,nh)*visS(.012,ng,nc),900.)*(.04+.96*pow5(1.-sat(dot(V,H))))*s.coat; } }
  return c; }
`;
