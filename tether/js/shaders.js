// One lighting model shared by every surface, so the whole city sits in the same light.
import * as THREE from 'three';
export const U={uSunDir:{value:new THREE.Vector3(0,1,0)},uSunCol:{value:new THREE.Vector3()},uSky:{value:null},uGround:{value:new THREE.Vector3()},
 uFar:{value:null},uFarM:{value:new THREE.Matrix4()},uNear:{value:null},uNearM:{value:new THREE.Matrix4()},uFogD:{value:.0002},uNight:{value:0},uTime:{value:0},uDepth:{value:0},
 uAlb:{value:null},uDet:{value:null},uAmb:{value:1},uHero:{value:new THREE.Vector3()}};
export const COMMON=/*glsl*/`
precision highp float;precision highp sampler2DArray;precision highp sampler2DShadow;
uniform vec3 uSunDir,uSunCol,uGround,uHero;uniform sampler2D uSky;uniform sampler2DShadow uFar,uNear;uniform mat4 uFarM,uNearM;
uniform float uFogD,uNight,uTime,uDepth,uAmb;uniform sampler2DArray uAlb,uDet;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec3 skyTex(vec3 d,float lod){float e=max(d.y,.0008);vec2 uv=vec2(atan(d.z,d.x)*.15915494,pow(asin(min(e,1.))*.63661977,.625));
 vec3 c=textureLod(uSky,uv,lod).rgb;c=pow(c,vec3(2.2));c=c/(1.004-min(c,vec3(.985)));return mix(uGround,c,smoothstep(-.12,.0,d.y));}
float shadowAt(vec3 P,vec3 N){
 vec3 q=P+N*.9;vec4 s=uFarM*vec4(q,1.);float f=1.;
 if(all(greaterThan(s.xyz,vec3(0.)))&&all(lessThan(s.xyz,vec3(1.)))){vec2 r=vec2(1./4096.,1./2048.);float a=h21(gl_FragCoord.xy)*6.283;vec2 e=vec2(cos(a),sin(a))*r*1.1,g=vec2(-e.y,e.x);
  f=(texture(uFar,vec3(s.xy+e,s.z))+texture(uFar,vec3(s.xy-e,s.z))+texture(uFar,vec3(s.xy+g*.6,s.z))+texture(uFar,vec3(s.xy-g*.6,s.z)))*.25;}
 vec4 n=uNearM*vec4(P+N*.05,1.);vec2 b=abs(n.xy-.5);float w=max(b.x,b.y);
 if(w<.5&&n.z>0.&&n.z<1.&&f>0.){vec2 r=vec2(.9/2048.);float k=0.;k+=texture(uNear,vec3(n.xy+r*vec2(1,.4),n.z));k+=texture(uNear,vec3(n.xy+r*vec2(-1,-.4),n.z));k+=texture(uNear,vec3(n.xy+r*vec2(-.4,1),n.z));k+=texture(uNear,vec3(n.xy+r*vec2(.4,-1),n.z));
  f*=mix(k*.25,1.,smoothstep(.42,.5,w));}
 return f;}
vec3 fogIt(vec3 c,vec3 P,vec3 V,float dist){float h=max(.0,(P.y+cameraPosition.y)*.5);float f=1.-exp(-dist*uFogD*(.25+.75*exp(-h*.006)));vec3 d=-V;d.y=max(d.y,.015)+.02;return mix(c,skyTex(normalize(d),4.),f);}
// GGX sun + sky irradiance + sky reflection
vec3 shade(vec3 P,vec3 N,vec3 V,vec3 alb,float ro,float me,float ao,float sh){
 vec3 L=uSunDir,H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02),nh=max(dot(N,H),0.),lh=max(dot(L,H),0.);
 float a=max(ro*ro,.02),a2=a*a,d=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*d*d),k=a*.5,G=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));
 vec3 F0=mix(vec3(.04),alb,me),F=F0+(1.-F0)*pow(1.-lh,5.);
 vec3 dif=alb*(1.-me);
 vec3 sun=uSunCol*nl*sh*(dif*.31831+F*min(D*G,40.));
 // street canyons see less sky the lower you are
 vec3 irr=skyTex(normalize(N+vec3(0.,.55,0.)),6.5)*uAmb;vec3 bounce=uGround*uAmb*(.35-.35*N.y)+uSunCol*.018*(1.-abs(N.y));
 // light bounced between facades, shop windows and lamps, strongest at street level
 vec3 st=(uSunCol*.030*(1.-uNight)+vec3(1.,.62,.34)*.34*uNight*(.65+.35*N.y))*exp(-max(P.y,0.)*mix(.018,.075,uNight));
 vec3 amb=dif*(irr+bounce+st)*ao;
 vec3 R=reflect(-V,N);vec3 Fr=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);
 vec3 spec=skyTex(normalize(vec3(R.x,R.y*.98+.02,R.z)),ro*7.)*Fr*ao*mix(1.,.55,ro);
 return sun+amb+spec;}
vec3 bump(vec3 N,vec3 T,vec3 B,vec2 n,float k){n=(n*2.-1.)*k;return normalize(N+T*n.x+B*n.y);}
`;
export const mat=(vs,fs,o={})=>{const{uniforms,...r}=o;return new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,uniforms:{...U,...uniforms},vertexShader:vs,fragmentShader:COMMON+'out vec4 oC;\n'+fs,...r})};

// ------------------------------------------------------------------ buildings
export const facade=sign=>mat(/*glsl*/`
in vec4 aS;in vec4 aC;out vec3 vP,vN,vC;out vec2 vUv;flat out vec4 vS;out float vA;
void main(){vP=position;vN=normal;vUv=uv;vS=aS;vC=aC.rgb;vA=aC.a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,/*glsl*/`
in vec3 vP,vN,vC;in vec2 vUv;flat in vec4 vS;in float vA;uniform sampler2D uSign;
float bx(vec2 f,vec2 lo,vec2 hi,vec2 a){vec2 s=smoothstep(lo-a,lo+a,f)*(1.-smoothstep(hi-a,hi+a,f));return s.x*s.y;}
void main(){if(uDepth>.5){oC=vec4(1);return;}
 vec3 N=normalize(vN),W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist;float st=vS.x,seed=vS.y/255.;vec3 em=vec3(0);vec3 col;
 vec3 T=abs(N.y)>.9?vec3(1,0,0):normalize(cross(vec3(0,1,0),N)),B=cross(N,T);
 float canyon=mix(.42,1.,smoothstep(0.,70.,vP.y));
 if(st>9.5){ // plain surfaces: 10 roof, 11 stone trim, 12 metal, 13 concrete, 14 painted steel
  float ly=st<10.5?4.:st<11.5?1.:st<12.5?7.:2.;vec2 q=vUv/(st<10.5?3.5:st<11.5?4.:3.);
  vec3 al=texture(uAlb,vec3(q,ly)).rgb,de=texture(uDet,vec3(q,ly)).rgb;al=al*al*vC;
  if(st<10.5){al*=.55+.6*vnoise(vP.xz*.13+seed*70.);float pud=smoothstep(.62,.7,vnoise(vP.xz*.09+seed*31.));al*=1.-.45*pud;de.b=mix(de.b,.12,pud);de.rg=mix(de.rg,vec2(.5),pud);}
  col=shade(vP,bump(N,T,B,de.rg,.8),V,al,st>11.5&&st<12.5?.38:de.b,st>11.5&&st<12.5?.75:0.,mix(canyon,1.,.4)*vA,shadowAt(vP,N));
 }else{
  vec2 c=vec2(vS.z/20.,vS.w/40.),id=floor(vUv),f=(vUv-id)*c,m=vUv*c,aa=max(fwidth(vUv)*c*.75,vec2(1e-4));
  float big=max(aa.x/c.x,aa.y/c.y),far=smoothstep(.16,.5,big);
  bool glassy=st>1.5&&st<2.5;float hs=h11(seed*91.7+3.);float shop=step(id.y,.5)*step(st,3.5);
  // window rectangle inside the bay
  vec2 lo,hi;float rec=.24;
  if(st<.5){lo=vec2(.5-.21-.05*hs,.24);hi=vec2(.5+.21+.05*hs,.80);}          // brick, punched windows
  else if(st<1.5){lo=vec2(.24,.17);hi=vec2(.76,.84);rec=.34;}                  // limestone tower
  else if(glassy){lo=vec2(.02,.012);hi=vec2(.98,mix(.988,.80,step(.5,hs)));rec=.05;} // curtain wall
  else if(st<3.5){lo=vec2(.07,.22);hi=vec2(.93,.86);rec=.30;}                  // ribbon windows
  else{lo=vec2(.27,.18);hi=vec2(.73,.80);rec=.2;}                              // town house
  if(shop>.5){lo=vec2(.05,.10);hi=vec2(.95,.74);rec=.35;}
  lo*=c;hi*=c;
  vec3 vt=vec3(dot(V,T),V.y,max(dot(V,N),.06));vec2 off=-vt.xy/vt.z;
  float w1=bx(f,lo,hi,aa);vec2 g=f+off*rec*(1.-far);float w2=bx(g,lo,hi,aa*1.2);float gl=w1*w2,rv=w1*(1.-w2);
  // wall
  float ly=st<.5||st>3.5?0.:st<1.5?1.:st<2.5?7.:2.;vec2 q=ly<.5?m/vec2(1.9,1.75):ly<1.5?m/vec2(3.4,3.):m/3.;
  vec3 al=texture(uAlb,vec3(q,ly)).rgb,de=texture(uDet,vec3(q,ly)).rgb;al=al*al*vC*1.35;
  float dirt=vnoise(vec2(m.x*.35+seed*50.,m.y*.05))*.5+vnoise(vec2(m.x*1.7,m.y*.09+seed*9.))*.3;al*=1.08-.42*dirt;al*=mix(.62,1.,smoothstep(0.,2.2,vP.y));
  float sill=bx(f,vec2(lo.x-.12,lo.y-.17),vec2(hi.x+.12,lo.y),aa)*(glassy||shop>.5?0.:1.),lint=bx(f,vec2(lo.x-.1,hi.y),vec2(hi.x+.1,hi.y+.24),aa)*(st<.5||st>3.5?1.:0.);
  float tr=max(sill,lint*step(.35,hs));al=mix(al,vec3(.50,.47,.42)*mix(1.,.6,dirt),tr);
  float under=bx(f,vec2(lo.x-.12,lo.y-.42),vec2(hi.x+.12,lo.y-.17),aa+.05)*(glassy?0.:.35);
  vec3 Nw=bump(N,T,B,de.rg,mix(.9,0.,far));if(tr>.5)Nw=normalize(N+B*.25*sill);
  if(st>.5&&st<1.5){float pier=abs(f.x/c.x-.5);al*=mix(.78,1.,smoothstep(.27,.33,pier));Nw=normalize(Nw+T*(smoothstep(.27,.30,pier)-smoothstep(.30,.34,pier))*sign(.5-f.x/c.x)*.5*(1.-far));}
  float sh=shadowAt(vP,N);float ao=canyon*vA;
  if(rv>.01){float e=clamp(length(max(max(lo-g,g-hi),0.))/rec,0.,1.);al*=1.-.45*rv*e;ao*=1.-.5*rv;}
  col=shade(vP,Nw,V,al,glassy?.4:de.b,glassy?.5:0.,ao*(1.-under),sh*(1.-rv*.55));
  // recess casts a soft edge onto the glass
  if(gl>.002){
   float r1=h21(id+seed*311.),r2=h21(id.yx*1.7+seed*77.),r3=h21(floor(vec2(id.x/3.,id.y))+seed*19.);
   vec2 ws=hi-lo,wu=(g-lo)/ws;
   // window frame and glazing bars
   float bar=0.;vec2 ed=min(g-lo,hi-g);bar=1.-smoothstep(.05,.05+aa.x*2.,min(ed.x,ed.y));
   if(!glassy&&shop<.5){bar=max(bar,1.-smoothstep(.028,.028+aa.y*1.5,abs(g.y-mix(lo.y,hi.y,.52))));if(ws.x>1.5)bar=max(bar,1.-smoothstep(.03,.03+aa.x*1.5,abs(abs(g.x-(lo.x+hi.x)*.5)-(ws.x>2.6?ws.x*.17:0.))));}
   if(shop>.5)bar=max(bar,1.-smoothstep(.04,.04+aa.x*1.5,abs(g.x-mix(lo.x,hi.x,.33+.3*floor(r1*2.)))));
   bar*=1.-far;
   // room behind the glass
   float rd=shop>.5?7.:4.5;vec3 ro=vec3(g/c,0.),dr=vec3(off/c,1./rd);vec3 iv=1./(abs(dr)+1e-4);vec3 tt=vec3((dr.x>0.?1.-ro.x:ro.x)*iv.x,(dr.y>0.?1.-ro.y:ro.y)*iv.y,iv.z);
   float t=min(tt.x,min(tt.y,tt.z));vec3 hp=ro+dr*t;vec3 pal=mix(vec3(.62,.55,.45),mix(vec3(.45,.5,.55),vec3(.7,.66,.6),r2),step(.4,r3));
   vec3 room=t==tt.z?pal*(.55+.45*step(.5,h21(floor(hp.xy*vec2(5.,4.))+id*7.))):t==tt.y?(dr.y>0.?vec3(.8):vec3(.24,.18,.13)):pal*.8;
   if(t==tt.z&&hp.y<.38)room*=.35+.4*h21(floor(hp.xx*9.)+id);
   float lit=step(1.-mix(glassy?.20:.10,glassy?.50:.36,uNight),r3*.55+r1*.45+.08);if(shop>.5)lit=step(.12,r3);
   vec3 warm=mix(vec3(1.,.66,.34),vec3(.86,.93,1.),step(.62,h21(vec2(seed*9.,id.y)))*(glassy?1.:.35));
   float lamp=t==tt.y&&dr.y>0.?2.2*smoothstep(.32,.2,abs(fract(hp.x*2.)-.5)):.0;
   float dayl=mix(.10,.0,uNight);vec3 inn=room*(dayl+lit*warm*(shop>.5?mix(.55,1.1,uNight):mix(.30,.75,uNight))*(1.-hp.z*.45))+lit*warm*lamp*mix(.5,1.,uNight);
   float bl=step(.45,r2)*(shop>.5?0.:1.);float bh=1.-fract(r2*7.3)*.75;if(bl>.5&&wu.y>bh){float sl=.75+.25*sin(g.y*110.)*(1.-smoothstep(.0,.03,aa.y));vec3 bc=mix(vec3(.62,.6,.55),vec3(.5,.46,.4),r1)*sl;inn=bc*(skyTex(N,6.)*.18*ao+lit*warm*.45*mix(.3,1.,uNight));}
   if(shop>.5&&t!=tt.y){ // stocked shelves, or a plain wall with framed pictures
    vec2 sq=vec2(t==tt.x?hp.z*rd:hp.x*c.x,hp.y*c.y);float dt=clamp((max(aa.x,aa.y)*(1.+hp.z*2.)-.03)*9.,0.,1.);float kind=h21(vec2(floor(id.x/2.),seed*41.));vec3 g3=vec3(.5);
    if(kind<.6){float rh=.46;vec2 ce=vec2(floor(sq.x/.19),floor(sq.y/rh)),fr=fract(sq/vec2(.19,rh));float h0=h21(ce+id*13.);float it=step(fr.y,.30+.55*h0)*step(.08,fr.x)*step(.07,fr.y);vec3 ic=.5+.5*cos(6.283*(h21(ce.yx+id*3.)*.8+kind*3.+vec3(0.,.33,.6)));g3=mix(vec3(.16,.12,.09),mix(vec3(dot(ic,vec3(.33))),ic,.55)*mix(vec3(dot(ic,vec3(.33))),ic,.55)+.05,it);g3=mix(g3,vec3(.75),step(fr.y,.07));g3=mix(g3,vec3(.36,.32,.28),dt);if(sq.y>2.6)g3=pal*.8;}
    else{vec2 ce=floor(sq/vec2(1.7,9.)),fr=vec2(fract(sq.x/1.7)*1.7-.85,sq.y-1.9);float b=max(abs(fr.x)-.42,abs(fr.y)-.5);g3=pal*(.55+.25*hp.y);if(b<0.)g3=b>-.05?vec3(.03):.5+.5*cos(6.283*(h21(ce+id)+fr.y*.35+vec3(0.,.2,.45)));if(sq.y<.95)g3=mix(vec3(.10,.07,.05),pal*.5,step(.9,sq.y));}
    inn=g3*(dayl*1.4+lit*warm*mix(.55,1.05,uNight)*(.45+.75*hp.y)*(1.-hp.z*.35));}
   // reflection: sky, the buildings across the street, and slightly uneven panes
   vec3 Ng=normalize(N+T*(r1-.5)*.022+B*(r2-.5)*.022+(T*(vnoise(m*.7)-.5)+B*(vnoise(m*.7+9.)-.5))*.012);
   vec3 R=reflect(-V,Ng);vec3 sk=skyTex(vec3(R.x,abs(R.y),R.z),glassy?0.:1.);
   float az=atan(R.z,R.x)*9.+dot(vP.xz,vec2(.011,.013));float bi=floor(az);float top=mix(.62,-.12,smoothstep(0.,210.,vP.y+h11(bi)*60.-20.))*(.35+.9*h11(bi+seed*3.));
   float occ=1.-smoothstep(top-.008,top+.008,R.y);vec2 rw=vec2(fract(az*7.),fract(R.y*34.));float rwin=step(.3,rw.x)*step(.35,rw.y);float rl=step(.72-.25*uNight,h21(vec2(floor(az*7.),floor(R.y*34.))));
   vec3 bcol=mix(vec3(.30,.23,.18),vec3(.34,.35,.37),h11(bi+7.))*skyTex(vec3(0.,1.,0.),6.)*uAmb*.62*mix(1.,.45,rwin)+rwin*rl*vec3(1.,.7,.4)*mix(.03,.5,uNight);
   float side=smoothstep(-.1,.6,dot(vec3(R.x,0.,R.z),-uSunDir));bcol+=uSunCol*.05*side*smoothstep(.0,.3,R.y);
   sk=mix(sk,bcol,occ*(R.y<0.?1.:1.));if(R.y<0.)sk=mix(bcol,uGround*.5,smoothstep(0.,-.3,R.y));
   float nv=max(dot(N,V),0.);float F0=glassy?mix(.16,.42,hs):.06;float F=F0+(1.-F0)*pow(1.-nv,5.);
   vec3 tint=glassy?mix(vec3(.72,.86,.92),mix(vec3(.95,.86,.72),vec3(.7,.92,.86),step(.5,seed)),step(.6,h11(seed*17.))):vec3(1);
   vec3 HH=normalize(uSunDir+V);float sp=pow(max(dot(Ng,HH),0.),1800.)*60.;
   vec3 gc=inn*(1.-F)*mix(vec3(1),tint*.6,glassy?1.:0.)+sk*F*tint+uSunCol*sp*sh*F;
   vec3 frc=shade(vP,N,V,glassy?vec3(.10):mix(vec3(.55),vec3(.05,.06,.06),step(.5,hs)),.45,.3,ao,sh);
   gc=mix(gc,frc,bar);
   // far away: the same energy without the detail
   col=mix(col,gc,gl);
  }
  if(shop>.5){ // fascia with a sign
   float sid=floor(id.x/2.);float sg=bx(vec2(fract(vUv.x/2.)*2.*c.x,f.y),vec2(.12,c.y*.77),vec2(2.*c.x-.12,c.y*.93),aa);float hh=h21(vec2(sid,seed*99.));
   vec3 sc=.5+.5*cos(6.283*(hh*1.3+vec3(0.,.33,.6)));sc=mix(sc,vec3(.9),.25);float wx=fract(vUv.x/2.)*2.*c.x;float lh=c.y*.125;vec2 lu=vec2((wx-c.x)/(lh*8.)+.5,(f.y-c.y*.85)/lh+.5);float sn=floor(h21(vec2(sid*3.7,seed*57.))*32.);float let=0.;if(lu.x>0.&&lu.x<1.&&lu.y>0.&&lu.y<1.)let=textureLod(uSign,(vec2(mod(sn,2.),floor(sn/2.))+lu)/vec2(2.,16.),log2(max(1.,max(aa.x,aa.y)*64./lh))).r;
   col=mix(col,sc*sc*.25*(.25+uAmb*.3)+sc*mix(.02,.35,uNight),sg*step(.25,hh));col+=let*sg*step(.25,hh)*vec3(1.,.95,.85)*mix(.35,1.5,uNight);}
 }
 // street light washing up the lowest floors at night
 if(abs(N.y)<.5)col+=vC*vec3(1.,.62,.32)*uNight*.10*exp(-vP.y*.13);
 oC=vec4(fogIt(col+em,vP,V,dist),1.);}`,{uniforms:{uSign:{value:sign}}});

// ------------------------------------------------------------------ streets, sidewalks, park
export const ground=(ave,parkRect)=>mat(/*glsl*/`
in float aK;out vec3 vP,vN;out float vK;void main(){vP=position;vN=normal;vK=aK;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,/*glsl*/`
in vec3 vP,vN;in float vK;uniform sampler2D uAve;uniform vec4 uPark;
float ln(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}
void main(){if(uDepth>.5){oC=vec4(1);return;}
 vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist,N=normalize(vN);vec2 p=vP.xz;vec2 fw=fwidth(p);float a=max(max(fw.x,fw.y),.01);
 vec2 av=texelFetch(uAve,ivec2(clamp(p.x+1500.,0.,2999.),0),0).xy;float dx=p.x-av.x,hw=av.y;float zi=floor(p.y/80.+.5),dz=p.y-zi*80.;float sw=mod(zi,8.)<.5?12.:7.5;
 float ro,wet=0.;vec3 al;vec2 nn;float ao=.62;
 if(vK<.5){ // asphalt
  vec3 A=texture(uAlb,vec3(p/4.,3.)).rgb,D=texture(uDet,vec3(p/4.,3.)).rgb;vec3 A2=texture(uAlb,vec3(p.yx/23.,3.)).rgb;al=A*A*(.55+A2.r*1.35);ro=D.b;nn=D.rg;
  bool onA=abs(dx)<hw,onS=abs(dz)<sw;float wear=.55+.45*smoothstep(.3,.6,vnoise(p*1.9)+.35*vnoise(p*7.));
  vec3 wh=vec3(.62),ye=vec3(.62,.38,.05);float mk=0.;vec3 mc=wh;
  float lx=abs(dx),lz=abs(dz);
  if(onA&&!(lz<sw+5.5)){ // lanes
   float lane=3.4;float k=abs(fract(dx/lane+.5)-.5)*lane;float dash=step(fract(p.y/9.),.36);float edge=hw-3.1;
   mk=ln(k,.07,a)*dash*step(lx,edge-1.);mk=max(mk,ln(lx-edge,.07,a));al*=1.-.16*smoothstep(.9,.2,abs(abs(fract(dx/lane)-.5)*lane-.8)); // tyre tracks
  }else if(onS&&!onA&&!(lx<hw+5.5)){mk=ln(dz,.06,a)*step(fract(p.x/7.),.4)*(sw>10.?0.:1.);if(sw>10.){mk=ln(lz-.18,.06,a);mc=ye;}mk=max(mk,ln(lz-(sw-2.6),.05,a));}
  // crosswalks and stop lines
  if(onA&&lz>sw+1.&&lz<sw+4.2)mk=max(mk,smoothstep(.25-a,.25+a,abs(fract(dx/1.25)-.5))*1.),mc=wh;
  if(onS&&lx>hw+1.&&lx<hw+4.2)mk=max(mk,smoothstep(.25-a,.25+a,abs(fract(dz/1.25)-.5))),mc=wh;
  if(onA&&lz>sw+5.2&&lz<sw+5.65)mk=1.,mc=wh;if(onS&&!onA&&lx>hw+5.2&&lx<hw+5.65)mk=1.,mc=wh;
  al=mix(al,mc,clamp(mk,0.,1.)*wear*.85);
  // patches, manholes, puddles
  vec2 pc=floor(p/7.);float pr=h21(pc);vec2 pf=fract(p/7.);if(pr>.86){float b=step(.12,pf.x)*step(pf.x,.62)*step(.2,pf.y)*step(pf.y,.85);al*=1.-.3*b;}
  vec2 mh=fract(p/vec2(17.,23.))*vec2(17.,23.)-vec2(6.,9.);float md=length(mh);if(md<.42){al=vec3(.055)*(1.+.8*step(.5,fract(mh.x*7.))*step(.5,fract(mh.y*7.)));ro=.45;}
  wet=smoothstep(.65,.75,vnoise(p*.11)+.18*vnoise(p*.8)-.10+.10*smoothstep(1.5,0.,hw-lx));
  ao=.55;
 }else if(vK<1.5){vec3 A=texture(uAlb,vec3(p/3.,5.)).rgb,D=texture(uDet,vec3(p/3.,5.)).rgb;al=A*A*(.8+.4*vnoise(p*.08));ro=D.b;nn=D.rg;if(abs(N.y)<.5){al*=.8;nn=vec2(.5);}wet=smoothstep(.72,.8,vnoise(p*.2+40.))*.7;ao=.6;}
 else{ // park
  vec3 A=texture(uAlb,vec3(p/5.,6.)).rgb,A2=texture(uAlb,vec3(p/31.,6.)).rgb,D=texture(uDet,vec3(p/5.,6.)).rgb;al=A*A*(.5+1.7*A2.g);ro=.95;nn=mix(vec2(.5),D.rg,.42);ao=.95;
  float w=abs(sin(p.x*.019+sin(p.y*.013)*2.3)*26.+sin(p.y*.021)*9.)*1.2;float path=1.-smoothstep(2.2,2.5+a,w);vec3 C=texture(uAlb,vec3(p/3.,2.)).rgb;al=mix(al,C*C*vec3(.62,.56,.47),path);}
 wet*=step(.9,N.y);ro=mix(ro,.05,wet);nn=mix(nn,vec2(.5),wet);al*=1.-.55*wet;
 float nk=(vK<.5?.55:.85)*(1.-smoothstep(20.,120.,dist));vec3 Nn=abs(N.y)>.5?normalize(vec3((nn.x*2.-1.)*nk,1.,-(nn.y*2.-1.)*nk)):N;
 float sh=shadowAt(vP,N);vec3 c=shade(vP,Nn,V,al,ro,0.,ao,sh);
 if(wet>.01&&vK<1.5){ // the facades across the street, mirrored in standing water
  vec3 Rr=reflect(-V,vec3(0,1,0));bool av2=abs(dx)<hw+6.;float lat=av2?Rr.x:Rr.z,o=av2?dx:dz,wd=(av2?hw:sw)+6.;float t=(wd-o*sign(lat))/max(abs(lat),.02);float hh=Rr.y*t,al2=av2?p.y+Rr.z*t:p.x+Rr.x*t;float cell=floor(al2/27.),r=h21(vec2(cell,sign(lat)+zi*0.));float H=22.+100.*r*r;float oc=1.-smoothstep(H-1.,H+1.,hh);
  vec2 wf=fract(vec2(al2/2.6,hh/3.6));float wn=step(.28,wf.x)*step(wf.x,.75)*step(.25,wf.y)*step(wf.y,.8);float li=step(.75-.3*uNight,h21(floor(vec2(al2/2.6,hh/3.6))));
  vec3 bc=mix(vec3(.24,.17,.13),vec3(.30,.31,.32),h11(cell+3.))*skyTex(vec3(0,1,0),6.)*uAmb*.6*(1.-.6*wn)+wn*li*vec3(1.,.72,.42)*mix(.05,.7,uNight);if(hh<4.)bc=vec3(1.,.75,.5)*mix(.12,.7,uNight);
  float F=.04+.96*pow(1.-max(V.y,.02),5.);c=mix(c,al*skyTex(vec3(0,1,0),6.)*.4+bc*F*.8,wet*oc);}
 if(uNight>.01){ // sodium street lamps, 40 m apart on both kerbs, and shop windows
  vec2 l1=vec2(abs(dx)-hw-.8,(fract(p.y/40.)-.5)*40.),l2=vec2((fract(p.x/40.)-.5)*40.,abs(dz)-sw-.8);float g1=30./(30.+dot(l1,l1)*2.2),g2=30./(30.+dot(l2,l2)*2.2);
  float g=max(g1*g1,g2*g2*.8);if(vK>1.5)g*=.15;c+=al*vec3(1.,.63,.32)*g*uNight*2.9;c+=wet*vec3(1.,.6,.3)*g*.2*uNight;}
 oC=vec4(fogIt(c,vP,V,dist),1.);}`,{uniforms:{uAve:{value:ave},uPark:{value:parkRect}}});

export const water=()=>mat(/*glsl*/`out vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,/*glsl*/`
in vec3 vP;vec2 wv(vec2 p,float t){vec2 g=vec2(0);float a=1.;for(int i=0;i<5;i++){float an=float(i)*1.9+.4;vec2 d=vec2(cos(an),sin(an));float f=.10*pow(1.9,float(i));float ph=dot(p,d)*f+t*(.8+.35*float(i))+vnoise(p*f*.35)*4.;g+=d*cos(ph)*a*.055;a*=.82;}return g;}
void main(){if(uDepth>.5){oC=vec4(1);return;}vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist;vec2 g=wv(vP.xz,uTime)*mix(1.,.28,smoothstep(50.,1500.,dist));g+=(vec2(vnoise(vP.xz*2.2+uTime),vnoise(vP.xz*2.2-uTime+9.))-.5)*.16*exp(-dist*.012);
 vec3 N=normalize(vec3(g.x,1.,g.y));float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 c=mix(vec3(.012,.030,.034)*skyTex(vec3(0,1,0),6.)*2.5,skyTex(R,1.5),F);
 float sh=shadowAt(vP,vec3(0,1,0));vec3 H=normalize(uSunDir+V);c+=uSunCol*pow(max(dot(N,H),0.),420.)*9.*sh*F*4.;oC=vec4(fogIt(c,vP,V,dist),1.);}`);

export const skyDome=()=>mat(/*glsl*/`out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,/*glsl*/`
in vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=skyTex(vec3(d.x,max(d.y,.004),d.z),0.);float m=dot(d,uSunDir);float cl=smoothstep(2.6,.6,dot(c,vec3(.33)));
 float r=uNight>.5?.99985:.99994;c+=uSunCol*smoothstep(r,r+.00004,m)*(uNight>.5?14.:60.)*mix(.25,1.,cl)+uSunCol*(pow(max(m,0.),900.)*.35+pow(max(m,0.),60.)*.03)*(uNight>.5?.6:1.);oC=vec4(c,1.);}`,{side:THREE.BackSide,depthWrite:false,depthFunc:THREE.LessEqualDepth});

// ------------------------------------------------------------------ generic instanced props: colour in aC (rgb), roughness in aC.a, optional night glow aG
export const prop=(o={})=>mat(/*glsl*/`
in vec4 aC;in float aG;out vec3 vP,vN;out vec4 vC;out float vG;
void main(){vec4 w=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
 w=instanceMatrix*w;n=mat3(instanceMatrix)*n;
#endif
 w=modelMatrix*w;vP=w.xyz;vN=normalize(mat3(modelMatrix)*n);vC=aC;vG=aG;
#ifdef USE_INSTANCING_COLOR
 vC.rgb*=instanceColor;
#endif
 gl_Position=projectionMatrix*viewMatrix*w;}`,/*glsl*/`
in vec3 vP,vN;in vec4 vC;in float vG;void main(){if(uDepth>.5){oC=vec4(1);return;}vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist,N=normalize(vN);if(!gl_FrontFacing)N=-N;
 float n=vnoise(vP.xz*3.+vP.y*2.)*.25+.85;vec3 c=shade(vP,N,V,vC.rgb*n,vC.a,vC.a<.4?.6:0.,mix(.55,1.,smoothstep(0.,60.,vP.y)),shadowAt(vP,N));
 float phase=mod(uTime,24.);vec3 g=vec3(1.,.72,.42)*uNight*9.;if(vG>1.5){bool ns=vG<4.5;float k=mod(vG-2.,3.);float p2=ns?phase:mod(phase+10.,24.);float s=ns?(p2<12.?2.:p2<14.?1.:0.):(p2<8.?2.:p2<10.?1.:0.);g=k==s?(s<.5?vec3(4.,.15,.08):s<1.5?vec3(4.,2.,.1):vec3(.1,3.4,1.2)):vec3(0);}
 c+=g*step(.5,vG);oC=vec4(fogIt(c,vP,V,dist),1.);}`,{side:THREE.DoubleSide,...o});

export const leaves=tex=>mat(/*glsl*/`
in float aR;out vec3 vP,vN,vI;out vec2 vUv;uniform float uTime;
void main(){vec4 w=instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vUv=uv;w.xyz+=vec3(sin(uTime*1.3+w.x+w.y),0.,cos(uTime*1.1+w.z))*.05*aR;vP=w.xyz;vI=instanceColor;gl_Position=projectionMatrix*viewMatrix*w;}`,/*glsl*/`
in vec3 vP,vN,vI;in vec2 vUv;uniform sampler2D uT;void main(){vec4 t=texture(uT,vUv);if(t.a<.42)discard;if(uDepth>.5){oC=vec4(1);return;}if(distance(cameraPosition,vP)<1.5+3.*h21(gl_FragCoord.xy))discard;
 vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist,N=normalize(vN);vec3 al=t.rgb*vI;float sh=shadowAt(vP,N);float ao=mix(.45,1.,smoothstep(2.5,9.,vP.y))*.9;
 vec3 c=shade(vP,N,V,al,.7,0.,ao,sh);c+=al*al*uSunCol*sh*.45*pow(max(dot(-V,uSunDir),0.),2.)*vec3(1.1,1.,.4);oC=vec4(fogIt(c,vP,V,dist),1.);}`,{side:THREE.DoubleSide,uniforms:{uT:{value:tex}},defines:{USE_INSTANCING_COLOR:''}});

export const cars=tex=>mat(/*glsl*/`
in float aM;in vec4 aI;out vec3 vP,vN,vL,vCol;out vec2 vUv;flat out float vM;flat out vec4 vI;
void main(){vec4 w=instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vL=position;vP=w.xyz;vUv=uv;vM=aM;vI=aI;vCol=instanceColor;gl_Position=projectionMatrix*viewMatrix*w;}`,/*glsl*/`
in vec3 vP,vN,vL,vCol;in vec2 vUv;flat in float vM;flat in vec4 vI;uniform sampler2D uT;
void main(){if(uDepth>.5){oC=vec4(1);return;}vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist,N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 t=texture(uT,vUv).rgb;t*=t;float sh=shadowAt(vP,N);vec3 c;float ao=mix(.25,.75,smoothstep(.0,.9,vL.y))*mix(.75,1.,smoothstep(0.,60.,vP.y));
 if(vM<.5){vec3 al=vI.x>.5?t*vec3(1.05,.95,.8):vCol;float fl=h21(floor(vL.zy*260.));c=shade(vP,N,V,al,.42,.25,ao,sh);vec3 cc=skyTex(reflect(-V,N),.6);float F=.05+.95*pow(1.-max(dot(N,V),0.),5.);cc*=mix(.35,1.,smoothstep(-.05,.35,reflect(-V,N).y));c=c*(1.-F*.6)+cc*F*ao*1.3;c+=uSunCol*sh*pow(max(dot(N,normalize(uSunDir+V)),0.),900.)*4.;c*=.97+.06*fl;
  float d=smoothstep(.35,.0,vL.y)*.35;c=mix(c,c*.55,d);}
 else if(vM<1.5){vec3 R=reflect(-V,N);float F=.09+.91*pow(1.-max(dot(N,V),0.),5.);c=vec3(.012,.014,.016)*2.*uAmb+skyTex(R,.4)*F*mix(.3,1.,smoothstep(-.05,.4,R.y))+uSunCol*sh*pow(max(dot(N,normalize(uSunDir+V)),0.),1400.)*10.;}
 else if(vM<2.5){c=shade(vP,N,V,t*.9+vec3(.09,.0,.0),.2,0.,ao,sh)+vec3(1.,.03,.015)*(vI.y*6.+uNight*1.6)*vI.w;}
 else if(vM<3.5){c=shade(vP,N,V,t+.25,.12,.5,ao,sh)+vec3(1.,.93,.8)*(uNight*14.+.5)*vI.w*smoothstep(1.5,2.,vL.z);}
 else{c=shade(vP,N,V,vM>5.5?vec3(.5):t,vM>4.5?.7:.5,vM>4.5?0.:.2,ao*.8,sh);}
 oC=vec4(fogIt(c,vP,V,dist),1.);}`,{side:THREE.DoubleSide,uniforms:{uT:{value:tex}},defines:{USE_INSTANCING_COLOR:''}});

// ------------------------------------------------------------------ the hero's suit: painted from limb coordinates (arm 0-3, leg 0-3)
export const suit=()=>mat(/*glsl*/`
#include <common>
#include <skinning_pars_vertex>
in vec3 aE;out vec3 vP,vN,vB,vBN,vE;
void main(){vec3 transformed=position,objectNormal=normal;vB=position;vBN=normal;vE=aE;
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*objectNormal);gl_Position=projectionMatrix*viewMatrix*w;}`,/*glsl*/`
in vec3 vP,vN,vB,vBN,vE;
float ln(float d,float w){float a=fwidth(d)+1e-5;return 1.-smoothstep(w,w+a*1.5,abs(d));}
float hexd(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.8660254)),p.x);}
vec3 hx(vec2 p){vec2 s=vec2(1.,1.7320508);vec2 a=p-(floor(p/s)+.5)*s,b=p-(floor((p-s*.5)/s)+1.)*s;vec2 g=dot(a,a)<dot(b,b)?a:b;return vec3(g,.5-hexd(g));}
void main(){if(uDepth>.5){oC=vec4(1);return;}
 vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist,N=normalize(vN),bn=normalize(vBN);float arm=vE.x,leg=vE.y,hd=vE.z;float x=vB.x,y=vB.y,ax=abs(x);
 vec3 graph=vec3(.028,.031,.037),bone=vec3(.66,.63,.57),hot=vec3(.95,.23,.03);vec3 al=graph;float ro=.52,me=0.,glow=0.;float seam=0.,armor=0.;
 vec3 ab=abs(bn);vec2 q=ab.x>ab.z&&ab.x>ab.y?vB.zy:ab.y>ab.z?vB.xz:vB.xy;vec3 h=hx(q*165.);float fade=1.-smoothstep(3.,14.,dist);
 bool torso=arm<.001&&leg<.12&&hd<.3;
 // shoulder yoke and chest plate edge
 float yoke=y-(1.405-.30*ax+(vB.z<0.?-.10+.55*ax:0.));
 if(torso||(arm>0.&&arm<.34)){float k=arm>0.?.34-arm:yoke;if(k>0.){al=bone;armor=1.;ro=.38;}seam=max(seam,arm>0.?ln(arm-.34,.012):ln(yoke,.003));
  if(torso){float s=ln(ax-(.055+.12*smoothstep(1.0,1.35,y)),.0022)*step(y,1.40);seam=max(seam,s);float side=ax-(.105+.03*sin((y-.95)*9.));if(side>0.&&y>1.02&&yoke<-.004){al=mix(graph,vec3(.012),.6);ro=.75;}
   // emblem: a plumb line and its anchor
   if(vB.z>0.){float e=max(ln(x,.0035)*step(1.19,y)*step(y,1.36),ln(length(vec2(x,y-1.175))-.016,.0035));e=max(e,ln(y-1.36+ax*.55,.0035)*step(ax,.062));glow=max(glow,e);}
   else{float e=ln(x,.004)*step(1.02,y)*step(y,1.39);e=max(e,ln(y-1.33+ax*.7,.004)*step(ax,.10));e=max(e,ln(y-1.24+ax*.7,.004)*step(ax,.07));e=max(e,ln(y-1.15+ax*.7,.004)*step(ax,.04));glow=max(glow,e);}}}
 if(arm>1.3&&arm<1.99){al=bone;armor=1.;ro=.35;seam=max(seam,ln(arm-1.56,.01)+ln(arm-1.80,.01));if(arm>1.58&&arm<1.78){al=vec3(.05);me=.7;ro=.3;}glow=max(glow,ln(arm-1.68,.02));}
 if(arm>1.99){al=vec3(.02);ro=.62;}
 seam=max(seam,ln(arm-.93,.006)*step(.01,arm));
 if(leg>1.40){al=bone;armor=1.;ro=.38;if(leg>1.95){al=vec3(.045);ro=.5;}seam=max(seam,ln(leg-1.62,.01)+ln(leg-1.95,.012));glow=max(glow,ln(leg-1.45,.012));}
 if(leg>.86&&leg<1.17&&bn.z>.25){al=vec3(.07);armor=1.;me=.5;ro=.34;}
 if(leg>.12&&leg<.86){float s=bn.x*sign(x);if(s>.55){al=vec3(.012);ro=.75;}seam=max(seam,ln(s-.55,.012));}
 // belt
 float by=y-.985;if(arm<.001&&abs(by)<.03&&hd<.1){al=vec3(.06);me=.75;ro=.3;armor=1.;seam=max(seam,ln(fract(atan(vB.x,vB.z)*3.)-.5,.03));}
 // helmet: dark shell, one-piece visor
 if(hd>.35){float t=smoothstep(.35,.5,hd);vec3 c=vB-vec3(0.,1.69,.03);al=mix(al,vec3(.03,.033,.04),t);ro=.27;me=.15;armor=1.;float vz=atan(ax,vB.z+.02);float vy=vB.y-1.695+.028*vz*vz*.0-.012*vz;float vis=step(vz,1.12)*step(abs(vy),.021-.010*vz);
  float jaw=vB.y-1.625+vz*.02;if(jaw<0.&&vz<1.5){al=bone;ro=.4;}seam=max(seam,ln(jaw,.0018)*step(vz,1.5));seam=max(seam,ln(ax-.028,.0016)*step(1.74,vB.y));if(vis>.5){al=vec3(.9,.35,.05)*.2;ro=.06;me=.9;glow=max(glow,.55+.45*step(abs(abs(vy)-.017+.010*vz),.0025));}}
 { // soft collar between yoke and helmet
  float ck=step(ax,.10)*step(arm,.01)*smoothstep(0.,.003,y-1.484-8.*ax*ax+.10*max(vB.z,0.))*(1.-smoothstep(1.575,1.578,y));if(ck>.5&&hd<.99){al=graph*.7;ro=.7;armor=0.;glow=0.;seam=0.;}}
 // surface
 if(armor<.5){vec2 g=h.xy;float e=smoothstep(.0,.12,h.z);N=normalize(N+(dFdx(vP)*g.x+dFdy(vP)*g.y)*0.);al*=mix(1.,mix(.45,1.25,e),fade);ro=mix(ro,ro+.12*(1.-e),fade);}
 else{float w=vnoise(q*90.)*.5+vnoise(q*330.)*.5;al*=.9+.14*w;ro+=.10*w;float sc=smoothstep(.985,1.,vnoise(q*vec2(700.,60.)));al*=1.-.25*sc*fade;}
 seam=clamp(seam,0.,1.);al*=1.-.85*seam;ro=mix(ro,.8,seam);
 float ao=mix(.6,1.,smoothstep(-.6,.6,N.y))*mix(.7,1.,smoothstep(0.,60.,vP.y));float sh=shadowAt(vP+uSunDir*.03,N);
 vec3 c=shade(vP,N,V,al,ro,me,ao,sh);float rim=pow(1.-max(dot(N,V),0.),4.);c+=skyTex(normalize(N+vec3(0,.3,0)),4.)*rim*.35*uAmb;
 c+=hot*glow*mix(1.5,3.2,uNight)*(1.-seam*.2);oC=vec4(fogIt(c,vP,V,dist),1.);}`);

export const people=(tex,nv,nf,nose)=>mat(/*glsl*/`
in float aId;in float aR;in vec4 aA;in vec4 aB;uniform highp sampler2D uV;out vec3 vP,vN;flat out vec4 vA,vB;out float vR;out float vY;out vec3 vL;
void main(){float f=fract(aA.x)*float(NF);float a=floor(f),t=f-a;int i=int(aId);vec3 p=mix(texelFetch(uV,ivec2(i,int(a)*2),0).xyz,texelFetch(uV,ivec2(i,int(mod(a+1.,float(NF)))*2),0).xyz,t),n=texelFetch(uV,ivec2(i,int(a)*2+1),0).xyz;
 vec4 w=instanceMatrix*vec4(p,1.);vP=w.xyz;vN=normalize(mat3(instanceMatrix)*n);vA=aA;vB=aB;vR=aR;vY=p.y;vL=position;gl_Position=projectionMatrix*viewMatrix*w;}`,/*glsl*/`
in vec3 vP,vN;flat in vec4 vA,vB;in float vR;in float vY;in vec3 vL;uniform float uNose;
vec3 pal(float h){float k=floor(h*10.);return k<1.?vec3(.02,.022,.03):k<2.?vec3(.55,.53,.5):k<3.?vec3(.03,.05,.13):k<4.?vec3(.16,.15,.14):k<5.?vec3(.28,.03,.03):k<6.?vec3(.07,.10,.06):k<7.?vec3(.38,.27,.15):k<8.?vec3(.10,.16,.25):k<9.?vec3(.62,.44,.08):vec3(.05);}
void main(){if(uDepth>.5){oC=vec4(1);return;}vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist,N=normalize(vN);
 float ax=abs(vL.x),fy=vL.y-uNose;float rg=ax<.14&&fy>-.10?(vR>2.?4.:vR>.9&&fy<-.07?1.:0.):vR; // head is skin or hair, nothing between
 vec3 al=rg<.5?mix(vec3(.62,.40,.29),vec3(.10,.05,.03),vB.z):rg<1.5?pal(vA.y):rg<2.5?mix(vec3(.03,.045,.09),mix(vec3(.02),vec3(.22,.18,.13),step(.7,vA.z)),step(.5,vA.z)):rg<3.5?mix(vec3(.02),vec3(.6),step(.6,vB.x)):mix(vec3(.02,.014,.01),vec3(.28,.17,.07),vB.y*vB.y);
 if(rg<.5&&fy>-.11&&vL.z>.03){ // face
  float ey=length(vec2(ax-.031,(fy-.038)*1.9));al*=1.-.35*smoothstep(.030,.012,ey);if(ey<.0125)al=ey<.0062?vec3(.015):vec3(.55);
  float br=abs(fy-.060+.25*abs(ax-.034));if(br<.0045&&ax>.013&&ax<.052)al=mix(vec3(.02,.014,.01),vec3(.2,.12,.06),vB.y*vB.y);
  float mo=abs(fy+.040);if(ax<.024&&mo<.008)al=mix(al*vec3(.85,.5,.48),vec3(.05,.015,.012),step(mo,.0016));al*=1.-.3*smoothstep(.012,.0,abs(fy+.008))*step(ax,.014);al=mix(al,al*vec3(1.12,.9,.86),smoothstep(.03,.0,length(vec2(ax-.045,fy+.005))));}
 else if(rg>3.5)al*=.55+.9*vnoise(vec2(atan(vL.x,vL.z)*38.,vL.y*22.));
 else if(rg>.5&&rg<1.5){float s=fract(vA.y*7.3+vB.z*3.);float cu=uNose-.09; // open jackets, short sleeves, stripes, zips
  if(s<.35){float op=.016+.05*smoothstep(cu-.45,cu,vL.y);if(vL.z>.0&&ax<op)al=mix(vec3(.6),pal(fract(vA.y+.37)),step(.5,vB.x));else if(vL.z>0.&&ax<op+.008)al*=.4;}
  else if(s<.55){if(ax>.33)al=mix(vec3(.62,.40,.29),vec3(.10,.05,.03),vB.z);}
  else if(s<.7)al=mix(al,vec3(.6),step(.5,fract(vL.y*14.))*step(ax,.25));
  else if(vL.z>0.){if(ax<.004)al=vec3(.4);if(abs(vL.y-cu+.33)<.004&&ax>.05&&ax<.13)al*=.35;}
  al*=.82+.3*vnoise(vL.xy*vec2(26.,17.)+vB.z*20.);}
 else if(rg>1.5&&rg<2.5){al*=.8+.35*vnoise(vL.zy*vec2(22.,13.)+vB.x*9.);if(vL.y>uNose-.665&&vL.y<uNose-.63)al=vec3(.03);}
 float ao=.6*mix(.55,1.,smoothstep(0.,1.2,vY));vec3 c=shade(vP,N,V,al,.75,0.,ao,shadowAt(vP,N));oC=vec4(fogIt(c,vP,V,dist),1.);}`,{uniforms:{uV:{value:tex},uNose:{value:nose}},defines:{NF:nf}});

export const ads=tex=>mat(/*glsl*/`out vec3 vP,vN;out vec2 vUv;in float aId;flat out float vI;void main(){vP=position;vN=normal;vUv=uv;vI=aId;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,/*glsl*/`
in vec3 vP,vN;in vec2 vUv;flat in float vI;uniform sampler2D uT;void main(){if(uDepth>.5){oC=vec4(1);return;}vec3 W=cameraPosition-vP;float dist=length(W);vec3 V=W/dist;
 float tt=uTime*.12+vI*.37;float k=floor(tt)+vI*3.;float w=smoothstep(.0,.06,fract(tt));vec2 u=vUv;float g=mod(k,12.),p=mod(k+11.,12.);float s=step(u.x,w);float id=mix(p,g,s);vec2 uv=(vec2(mod(id,4.),floor(id/4.))+clamp(u,.004,.996))/vec2(4.,3.);vec3 t=texture(uT,uv).rgb;t*=t;
 vec2 px=fract(vUv*vec2(220.,130.));float led=mix(1.,.55+.9*smoothstep(.5,.2,length(px-.5)),1.-smoothstep(12.,45.,dist));vec3 c=t*led*mix(1.5,2.6,uNight)*(1.+.25*sin(uTime*2.+vUv.y*6.+vI))+skyTex(reflect(-V,vN),3.)*.03;oC=vec4(fogIt(c,vP,V,dist),1.);}`,{side:THREE.DoubleSide,uniforms:{uT:{value:tex}}});

// soft contact shadow under anything standing on the street
export const blob=()=>mat(/*glsl*/`out vec2 vU;out vec3 vP;void main(){vU=position.xz;vec4 w=instanceMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,/*glsl*/`
in vec2 vU;in vec3 vP;void main(){vec2 q=abs(vU);float d=length(max(q-vec2(.55),0.))/.45;oC=vec4(vec3(0.),smoothstep(1.,0.,d)*.78);}`,{transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
