// Fictional paint schemes, computed per pixel from airframe-space position (x right, y up, z aft, metres),
// so edges stay razor sharp at any distance. Lettering comes from a small canvas atlas.
import * as THREE from 'three';
export const LIVERY = {
  // light trainer: white, navy belly sweep, orange line
  c172: `
  vec3 navy=vec3(.010,.032,.115),orange=vec3(.80,.145,.012),white=vec3(.78,.79,.80);
  float z=a.z,y=a.y; float ax=abs(a.x); s.alb=white; s.rough=.34; s.coat=1.; s.metal=0.;
  if(ax<.75&&y<.62&&z<5.4||z>3.4&&ax<.3){ float yc=-.20+.030*(z+2.1)+.016*max(z-.2,0.)*max(z-.2,0.); float w=.030+.016*sat((z+1.)*.3); float d=y-yc; s.alb=mix(s.alb,navy,ed(-d)); s.alb=mix(s.alb,orange,ed(w-abs(d-.055-w))); }
  if(z>3.3&&y>.13&&ax<.3){ float d=(z-3.98)-.52*(y-.2); s.alb=mix(s.alb,navy,ed(d-.10)); s.alb=mix(s.alb,orange,ed(.055-abs(d+.0))); s.alb=mix(s.alb,white,ed(.02-abs(d-.10))); }
  if(ax>1.&&y>.5){ float d=ax-4.55-(z-.3)*.25; s.alb=mix(s.alb,navy,ed(d-.13)); s.alb=mix(s.alb,orange,ed(.05-abs(d))); if(n.y<-.4)s.alb*=.97; }
  if(y<-.66){ s.alb=mix(white,navy,ed(-(y+.86+.10*sin(z*3.)))); s.alb=mix(s.alb,orange,ed(.012-abs(y+.845+.10*sin(z*3.)))); }
  float pl=0.; if(ax<.75&&y<.7){ pl=max(pl,ln(z+1.62,.004)); pl=max(pl,ln(z-2.35,.004)); pl=max(pl,ln(z-3.35,.004)); pl=max(pl,ln(y-.155,.003)*step(-1.6,z)*step(z,1.5)); } if(ax>.7&&y>.5){ pl=max(pl,ln(mod(ax,1.1)-.55,.003)); pl=max(pl,ln(z-.18,.003)); } grooves(s,pl);
  rivet(s,ax>.7&&y>.5?vec2(a.x,mod(z,.34)-.17):vec2(z,mod(y+.02,.26)-.13),.055);
  if(ax<.75&&z>1.2&&z<3.9&&abs(n.x)>.3) s.alb=decalS(s.alb,a,n,vec4(2.05,.135,3.25,.305),0);
  if(z>4.2&&ax<.2&&y>.55) s.alb=decalS(s.alb,a,n,vec4(4.72,.62,5.32,1.16),1);
  if(y>.7&&ax>1.5&&n.y<-.3) s.alb=decal(s.alb,vec2(a.x,-z),vec4(-4.2,-.62,-2.4,-.14),0);`,
  // racing warbird: mirror aluminium, scarlet nose and tail
  p51: `
  vec3 red=vec3(.56,.012,.010),gold=vec3(.86,.50,.03),white=vec3(.80); float z=a.z,y=a.y,ax=abs(a.x);
  vec2 pc=ax>.72?vec2(floor((z+3.)/.52),floor(ax/.86)+40.):vec2(floor((z+3.)/.74),floor((y+2.)/.42)); float h=hash12(pc+.37),h2=hash12(pc*1.7+9.1); float m=texture(tNoise,a.zy*.9+a.x).r; s.alb=vec3(.905,.912,.915)*mix(.86,1.,h); s.metal=1.; s.rough=mix(.13,.27,h2)+.10*(m-.45); s.coat=0.;
  float pnt=0.; vec3 pc2=red; if(z<-1.55&&ax<.8){ float d=-(z+2.02)-.10*abs(sin(atan(y+.15,ax)*5.))*1.; pnt=ed(d); pc2=mix(gold,red,ed(d-.035)); } if(y>.20&&z<-.42&&n.y>.55&&ax<.30&&pnt<.5){ pnt=1.; pc2=vec3(.018,.021,.018); }
  if(z>4.7&&y>.86&&ax<.3){ float d=y-1.30+.30*(z-5.35); pnt=max(pnt,ed(d)); pc2=mix(gold,red,ed(d-.03)); } if(z>5.60&&ax<.16){ vec2 q=floor(vec2(z*5.5,y*5.5)); float ck=mod(q.x+q.y,2.); pnt=1.; pc2=mix(white,red,ck); }
  if(ax>4.72){ pnt=1.; pc2=mix(gold,red,ed(ax-4.79)); } if(ax>.5&&ax<2.2&&z>4.3&&y>.4){ float d=ax-1.52; pnt=max(pnt,ed(d)); pc2=mix(gold,red,ed(d-.03)); }
  { vec2 q=vec2(z-2.98,y-.12); float r=length(q)-.37; if(ax<.7&&abs(n.x)>.35&&r<.06&&z>2.4){ pnt=max(pnt,ed(-r)); pc2=r>-.03?red:white; } } if(ax>2.7&&ax<4.4&&y<.3&&z<1.3){ vec2 q=vec2(ax-3.45,z-.36); float r=length(q)-.52; if(r<.06){ pnt=max(pnt,ed(-r)); pc2=r>-.04?red:white; } }
  s.alb=mix(s.alb,pc2,pnt); s.metal*=1.-pnt; s.rough=mix(s.rough,.32,pnt); s.coat=max(s.coat,pnt);
  if(ax<.7&&abs(n.x)>.35&&z>2.4&&z<3.6) s.alb=decalS(s.alb,a,n,vec4(2.70,-.13,3.26,.37),0);
  if(ax>2.7&&ax<4.4&&z<1.3&&y<.3){ vec2 q=vec2(n.y>0.?a.x:-a.x,-z); s.alb=decal(s.alb,q,a.x*(n.y>0.?1.:-1.)>0.?vec4(3.07,-.69,3.83,-.03):vec4(-3.83,-.69,-3.07,-.03),0); }
  if(ax<.7&&abs(n.x)>.3&&z>-.9&&z<.6) s.alb=decalS(s.alb,a,n,vec4(-.62,.17,.50,.40),1);
  // exhaust stain behind the stacks
  if(ax<.75&&z>-1.6&&z<1.8&&abs(n.x)>.3){ float e=exp(-pow((y+.02+.05*(z+1.6))/.10,2.))*smoothstep(-1.7,-1.3,z)*smoothstep(1.8,-.9,z)*(.5+.6*m); s.alb=mix(s.alb,vec3(.05,.045,.04),e*.55); s.rough=mix(s.rough,.6,e*.6); }`,
  // business jet: pearl over midnight, copper pinstripes
  miljet: `
  vec3 mid=vec3(.008,.014,.034),cop=vec3(.72,.30,.13),pearl=vec3(.76,.75,.72); float z=a.z,y=a.y,ax=abs(a.x); s.alb=pearl; s.rough=.26; s.coat=1.; s.metal=0.; bool nac=z>4.4&&ax<.64&&y>.76&&y<2.03&&!(abs(n.x)>.8&&ax<.16);
  if(nac){ float d=z-5.55+.35*(y-1.4); s.alb=mix(pearl,mid,ed(d)); s.metal=.35*ed(d); s.alb=mix(s.alb,cop,ed(.018-abs(d+.07))); if(z<4.62){ s.alb=vec3(.87); s.metal=1.; s.rough=.16; s.coat=0.; } if(z>6.95){ float h=sat((z-6.95)/.75); s.alb=mix(vec3(.50,.47,.45),mix(vec3(.42,.30,.22),vec3(.20,.22,.34),h),.6); s.metal=1.; s.rough=.30; s.coat=0.; grooves(s,ln(mod(z,.16)-.08,.004)*.7); } grooves(s,ln(z-5.2,.004)); }
  else if(z>3.2&&y>1.05&&ax<.45){ float d=(z-5.05)-.55*(y-1.2); s.alb=mix(s.alb,mid,ed(d)); s.metal=mix(s.metal,.35,ed(d)); s.alb=mix(s.alb,cop,max(ed(.022-abs(d+.06)),ed(.009-abs(d+.13)))); grooves(s,ln(y-2.05,.004)); }
  else if(ax<1.3&&y>-1.3){ float yc=-.42+.012*(z+8.)+.0125*max(z+1.,0.)*max(z+1.,0.); float d=y-yc; s.alb=mix(s.alb,mid,ed(-d)); s.alb=mix(s.alb,cop,ed(.016-abs(d-.045))); s.alb=mix(s.alb,cop,ed(.007-abs(d-.095))); s.metal=mix(0.,.35,ed(-d)); float pl=max(ln(mod(z+.4,2.15)-1.07,.003),ln(y-.74,.003)*step(-5.5,z)); if(a.x<0.){ float w=rbox(vec2(z+4.55,y-.10),vec2(.36,.62),.12); pl=max(pl,1.-sat(abs(w)/(.004+fw(w)))); } grooves(s,pl*.8); rivet(s,vec2(z,mod(y,.31)-.15),.07); }
  else if(ax>1.05&&y<.2&&z<4.2){ s.alb=mix(vec3(.50,.51,.52),vec3(.60),step(0.,n.y)); s.rough=.30; s.coat=.7; float le=z-(-4.3+(ax-1.)*.62); if(le<.30){ s.alb=vec3(.86); s.metal=ed(.22-le); s.alb=mix(vec3(.60),vec3(.86),s.metal); s.rough=mix(.3,.18,s.metal); s.coat*=1.-s.metal; } float d=ax-6.9; s.alb=mix(s.alb,mid,ed(d)); s.metal*=1.-ed(d); s.alb=mix(s.alb,cop,ed(.03-abs(d+.07))); grooves(s,max(ln(mod(ax,1.5)-.75,.003),ln(mod(z-ax*.62,1.1)-.5,.003))*.7); }
  else if(z>4.5){ s.alb=mix(vec3(.58),mid,ed(ax-2.55)); s.alb=mix(s.alb,cop,ed(.025-abs(ax-2.48))); }
  if(ax<1.3&&abs(n.x)>.5&&z>3.0&&z<6.4&&y<.9) s.alb=decalS(s.alb,a,n,vec4(2.55,.30,4.15,.54),0);
  if(z>5.2&&y>2.&&ax<.3) s.alb=decalS(s.alb,a,n,vec4(5.85,2.35,7.0,3.5),1);`,
  // stealth fighter: the author's panel map, warmer grey, tail flash
  f35: `
  float z=a.z,y=a.y,ax=abs(a.x); s.alb=pow(tx,vec3(.88))*vec3(1.22,1.20,1.18)*1.32; s.metal=.25; s.rough=clamp(s.rough*.85,.34,.62); s.coat=0.; float m=texture(tNoise,a.xz*.21+y*.1).r; s.alb*=.90+.22*m;
  if(z>3.2&&y>.5&&ax>.9){ float d=(y-1.56)+.0*z; vec3 g=vec3(.70,.30,.02); s.alb=mix(s.alb,g,ed(.085-abs(d))*.92); s.alb=mix(s.alb,vec3(.02,.022,.026),max(ed(.012-abs(d-.105)),ed(.012-abs(d+.105)))); s.alb=decalS(s.alb,a,n,vec4(4.30,.78,5.65,1.36),0); }
  if(ax<1.3&&z<-5.2&&z>-7.&&abs(n.x)>.3) s.alb=decalS(s.alb,a,n,vec4(-6.35,-.42,-5.65,-.16),1);`,
  // airliner: windows, doors, titles, sunset tail
  b789: `
  vec3 white=vec3(.80,.81,.82),teal=vec3(.004,.085,.115),coral=vec3(.90,.17,.055),sun=vec3(.95,.52,.08); float z=a.z,y=a.y,ax=abs(a.x); bool fus=ax<3.25&&y>-2.5&&y<4.9; bool tail=ax<.75&&y>3.6&&z>16.;
  s.alb=white; s.rough=.24; s.coat=1.; s.metal=0.;
  if(tail){ float t=sat((y-4.2)/8.2); float d=(z-20.6)-.60*(y-4.4); vec3 g=mix(teal,mix(vec3(.16,.05,.20),coral,smoothstep(.15,.55,t)),smoothstep(0.,.42,t)); g=mix(g,sun,smoothstep(.62,1.,t)); float w=sin(y*1.1+z*.35)*.35; s.alb=mix(white,g,ed(d-1.1+w)); s.alb=mix(s.alb,sun,ed(.10-abs(d-.80+w))); }
  else if(fus){ float yb=-.55+.010*max(z-2.,0.)*max(z-2.,0.)*.55; float d=y-yb; if(z>2.){ float k=smoothstep(2.,26.,z); s.alb=mix(s.alb,mix(teal,coral,smoothstep(8.,25.,z)*.9),ed(-d)*step(.0,z-2.)); s.alb=mix(s.alb,sun,ed(.07*k-abs(d-.13))); } s.alb=mix(s.alb,vec3(.50,.53,.55),ed(-.70-y)*step(z,2.)*1.); if(z<=2.)s.alb=mix(s.alb,teal,ed(.05-abs(y+.66)));
    // cabin windows and doors
    if(abs(n.x)>.45&&z>-25.2&&z<24.5){ float door=1e9; vec2 dc=vec2(0.); for(int i=0;i<4;i++){ float zc=i==0?-24.7:i==1?-13.45:i==2?3.15:18.55; float q=abs(z-zc); if(q<door){door=q;dc=vec2(z-zc,y-2.08);} }
      if(door>1.0&&z>-23.4){ float zz=(fract(z/.57)-.5)*.57; float w=rbox(vec2(zz,y-2.27),vec2(.135,.225),.12); s.alb=mix(s.alb,vec3(.55),ed(-w+.03)*.8); float g=ed(-w); s.alb=mix(s.alb,vec3(.012,.014,.018),g); s.rough=mix(s.rough,.06,g); float lit=step(.35,hash12(vec2(floor(z/.57),a.x>0.?1.:2.))); em+=vec3(1.,.72,.42)*g*lit*uLights*.42; }
      float w=rbox(dc,vec2(.53,.95),.16); grooves(s,max(0.,1.-abs(w)/(.018+fw(w)*.7))); w=rbox(dc-vec2(0.,.27),vec2(.10,.14),.08); s.alb=mix(s.alb,vec3(.012),ed(-w)); } 
    float pl=max(ln(mod(z+1.2,4.9)-2.45,.006),max(ln(y-3.05,.005),ln(y-.62,.005))*.7); grooves(s,pl*.55); }
  else if(ax>2.5&&z>-12.&&z<12.6){ s.alb=vec3(.46,.48,.50); s.rough=.30; s.metal=.15; s.coat=.6; if(n.y>.3){ float pl=max(ln(mod(ax,2.6)-1.3,.006),ln(mod(z-ax*.48,1.25)-.6,.005)); grooves(s,pl*.6); } float t=ax-25.5; s.alb=mix(s.alb,coral,ed(t)); s.alb=mix(s.alb,sun,ed(.18-abs(t+.2))); }
  else if(z>20.){ s.alb=vec3(.52,.54,.56); s.coat=.6; }
  if(fus&&abs(n.x)>.35&&z<-2.) s.alb=decalS(s.alb,a,n,vec4(-22.6,2.86,-12.0,4.12),0);
  if(fus&&abs(n.x)>.5&&z>14.&&z<23.) s.alb=decalS(s.alb,a,n,vec4(19.9,2.62,22.9,3.06),2);
  if(tail&&y>5.5) s.alb=decalS(s.alb,a,n,vec4(24.4,6.5,28.6,10.7),1);`,
  nacelle: `
  vec3 teal=vec3(.004,.085,.115),coral=vec3(.90,.17,.055),white=vec3(.80,.81,.82); float z=a.z; s.alb=white; s.rough=.24; s.coat=1.; s.metal=0.; float d=z+6.1-.35*sin((a.y+.6)*1.2); s.alb=mix(s.alb,teal,ed(d)); s.alb=mix(s.alb,coral,ed(.09-abs(d+.16))); grooves(s,max(ln(z+7.35,.008),ln(z+5.6,.008))*.7); if(z<-8.4){ s.alb=vec3(.86); s.metal=1.; s.rough=.17; s.coat=0.; } if(abs(n.x)>.5) s.alb=decalS(s.alb,a,n,vec4(-7.6,-1.05,-6.5,.05),1);`,
};
// shared helpers; `em` and `tx` are provided by the caller
export const LIV_LIB = `
uniform sampler2D tDec; uniform vec4 uDecR[3];
float fw(float x){ return max(fwidth(x),1e-5); }
float ed(float d){ float w=max(fwidth(d),1e-5)*.75; return smoothstep(-w,w,d); }
float ln(float d,float w){ float f=max(fwidth(d),1e-5); if(f>.5)return 0.; return sat(1.-max(abs(d)-w,0.)/f)*min(1.,2.*w/f+.12); }
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec3 dtap(vec3 c,vec2 u,int i){ vec2 dx=dFdx(u),dy=dFdy(u); if(any(greaterThan(abs(u-.5),vec2(.5))))return c; vec4 R=uDecR[i]; vec2 k=R.zw-R.xy; vec4 t=textureGrad(tDec,vec2(mix(R.x,R.z,u.x),mix(R.w,R.y,u.y)),vec2(dx.x,-dx.y)*k,vec2(dy.x,-dy.y)*k); return c*(1.-t.a)+t.rgb; }
// flat lettering: p inside the region r (x0,y0,x1,y1)
vec3 decal(vec3 c,vec2 p,vec4 r,int i){ return dtap(c,(p-r.xy)/(r.zw-r.xy),i); }
// lettering on the sides: r is (z0,y0,z1,y1); reads left to right from both sides
vec3 decalS(vec3 c,vec3 a,vec3 n,vec4 r,int i){ float u=(a.z-r.x)/(r.z-r.x); return dtap(c,vec2(n.x<0.?u:1.-u,(a.y-r.y)/(r.w-r.y)),i); }
`;
// ---- lettering and emblems ----
const bird = (x, cx, cy, s, col) => { x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = col; x.beginPath(); x.moveTo(-50, 8); x.bezierCurveTo(-30, -22, -12, -22, 0, -4); x.bezierCurveTo(10, -30, 34, -44, 58, -46); x.bezierCurveTo(38, -34, 24, -16, 16, 6); x.bezierCurveTo(10, 20, -6, 24, -16, 18); x.bezierCurveTo(-24, 12, -34, 8, -50, 8); x.fill(); x.restore(); };
const text = (x, t, cx, cy, w, h, font, col, ls = 0) => { x.save(); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = /[֐-׿]/.test(t) ? 'rtl' : 'ltr'; if ('letterSpacing' in x) x.letterSpacing = ls + 'px'; let s = h; x.font = `${font.replace('$', s)}`; const m = x.measureText(t).width; const k = Math.min(1, w / m); x.translate(cx, cy); x.scale(k, 1); x.fillText(t, 0, h * 0.04); x.restore(); };
const DRAW = {
  c172: x => { text(x, 'RK-101', 512, 128, 980, 236, '800 italic $px "Heebo", Arial, sans-serif', '#0b1f4a', 6); bird(x, 256, 384, 4.1, '#ffffff'); },
  p51: x => { x.save(); x.translate(512, 0); x.scale(3.5, 1); x.translate(-512, 0); text(x, '7', 512, 130, 900, 270, '900 italic $px "Heebo", Arial, sans-serif', '#b00c0a'); x.restore(); text(x, 'נץ הכסף', 256, 384, 480, 190, '900 $px "Heebo", Arial, sans-serif', '#b00c0a'); },
  miljet: x => { text(x, 'RK-SIS', 512, 128, 960, 200, '500 $px "Heebo", Arial, sans-serif', '#d99a72', 26); bird(x, 256, 400, 4.1, '#d08a5e'); },
  f35: x => { text(x, '303', 512, 128, 960, 250, '900 $px "Heebo", Arial, sans-serif', '#15181c', 10); text(x, 'עיט', 256, 384, 470, 230, '900 $px "Heebo", Arial, sans-serif', '#15181c'); },
  b789: x => { text(x, 'רקיע', 512, 128, 1000, 262, '800 $px "Heebo", Arial, sans-serif', '#063b4c', 4); bird(x, 256, 404, 4.3, '#ffffff'); text(x, 'RK-789', 768, 384, 480, 120, '600 $px "Heebo", Arial, sans-serif', '#063b4c', 4); },
};
export function decalTexture(r, key) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); DRAW[key](x);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.premultiplyAlpha = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t;
}
export const DEC_RECTS = [new THREE.Vector4(0, 0, 1, 0.5), new THREE.Vector4(0, 0.5, 0.5, 1), new THREE.Vector4(0.5, 0.5, 1, 1)];
