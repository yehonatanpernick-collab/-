// Building fronts: photographed walls, a handful of real building types per place, rooms behind the glass and sun shadows inside every recess.
import * as T from 'three';
import { DETAIL } from './ground.js';
// One row per building type. wall: 0-2 of PLACE.walls. win: 0 sliding, 1 French, 2 sash, 3 ribbon, 5 arched. x: margin beside the window, sill, head (metres in a 3 x 3.3 m bay).
// bal: share of buildings with balconies, bt: 1 recessed 2 projecting, per: every n-th bay, rail: 0 solid 1 bars 2 glass, sh: shutters beside the window, tr: 0 none 1 sill 2 sill and surround
const sty = (wall, win, x, sill, head, tint, o = {}) => ({ wall, win, x, sill, head, tint, bal: 0, bt: 1, per: 3, rail: 0, sh: 0, tr: 1, dark: 0, ...o });
export const STYLE = {
  telaviv: { glass: .3, tbl: [0, 0, 0, 1, 0, 3, 0, 2, 0, 1, 0, 3, 0, 1, 0, 2], st: [sty(0, 0, .62, .95, 2.5, [.62, .6, .555], { bal: .9, bt: 2, per: 3, rail: 0 }), sty(1, 0, .3, .32, 2.75, [.56, .52, .46], { bal: .95, bt: 2, per: 2, rail: 2, dark: 1 }), sty(2, 3, 0, 1, 2.35, [.44, .42, .385]), sty(0, 0, .7, .95, 2.45, [.58, .5, .385], { bal: .8, bt: 1, per: 3, rail: 1 })] },
  jerusalem: { glass: .04, tbl: [0, 0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 0, 1, 0, 2, 0], st: [sty(0, 5, .85, .95, 2.6, [.6, .5, .36], { bal: .35, bt: 2, per: 3, rail: 1, tr: 2 }), sty(1, 5, .9, .9, 2.65, [.57, .48, .35], { tr: 2 }), sty(2, 0, .7, .95, 2.45, [.62, .53, .4], { bal: .6, bt: 2, per: 3, rail: 0 })] },
  nyc: { glass: .34, tbl: [0, 1, 0, 2, 0, 1, 3, 0, 2, 0, 1, 0, 3, 0, 2, 1], st: [sty(0, 2, .88, .75, 2.55, [.2, .135, .09], { tr: 2 }), sty(1, 2, .9, .75, 2.55, [.31, .115, .07], { tr: 2 }), sty(2, 2, .72, .7, 2.6, [.5, .45, .37], { tr: 1, dark: 1 }), sty(0, 2, .8, .8, 2.5, [.4, .33, .24], { tr: 1, dark: 1 })] },
  paris: { glass: .05, tbl: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0], st: [sty(0, 1, .9, .3, 2.8, [.61, .55, .445], { bal: .95, bt: 2, per: 1, rail: 1, tr: 2 }), sty(1, 1, .95, .35, 2.7, [.66, .61, .51], { sh: 1, tr: 2 }), sty(2, 1, .95, .4, 2.65, [.3, .125, .075], { tr: 2 })] },
  london: { glass: .16, tbl: [0, 2, 0, 1, 0, 0, 2, 0, 1, 0, 2, 0, 0, 1, 0, 2], st: [sty(0, 2, .88, .7, 2.6, [.33, .25, .165], { tr: 2 }), sty(1, 2, .9, .7, 2.6, [.3, .12, .075], { tr: 2 }), sty(2, 2, .85, .6, 2.7, [.68, .66, .61], { bal: .3, bt: 2, per: 3, rail: 1, tr: 2 })] },
  dubai: { glass: .62, tbl: [0, 1, 0, 2, 0, 1, 0, 0, 2, 0, 1, 0, 2, 0, 1, 0], st: [sty(0, 0, .6, .6, 2.6, [.6, .5, .37], { bal: .7, bt: 1, per: 2, rail: 2, dark: 1 }), sty(1, 3, 0, .8, 2.5, [.6, .55, .47], { dark: 1 }), sty(2, 5, .8, .6, 2.7, [.6, .48, .33], { bal: .4, bt: 2, per: 3, rail: 1 })] },
  tokyo: { glass: .36, tbl: [0, 1, 2, 0, 3, 0, 1, 2, 0, 0, 3, 1, 0, 2, 0, 3], st: [sty(0, 0, .55, .9, 2.4, [.33, .3, .265], { bal: .95, bt: 2, per: 1, rail: 0 }), sty(1, 0, .5, .9, 2.4, [.42, .405, .38], { bal: .7, bt: 2, per: 1, rail: 1, dark: 1 }), sty(2, 0, .6, .95, 2.4, [.62, .6, .565], { bal: .8, bt: 2, per: 2, rail: 2 }), sty(0, 3, 0, .95, 2.35, [.5, .42, .32], {})] },
  rio: { glass: .28, tbl: [0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 3, 0, 1, 0, 2, 3], st: [sty(0, 0, .5, .6, 2.6, [.66, .63, .57], { bal: .95, bt: 2, per: 1, rail: 2, dark: 1 }), sty(1, 0, .6, .9, 2.5, [.6, .47, .33], { bal: .7, bt: 2, per: 3, rail: 1 }), sty(2, 3, 0, .8, 2.5, [.6, .56, .5], { dark: 1 }), sty(0, 1, .9, .3, 2.6, [.55, .3, .2], { sh: 1, tr: 2 })] },
  alps: { glass: 0, tbl: [0, 0, 1, 0, 0, 1, 0, 2, 0, 1, 0, 0, 1, 0, 2, 0], st: [sty(0, 2, .85, .85, 2.3, [.27, .15, .075], { bal: .8, bt: 2, per: 1, rail: 1, sh: 2, tr: 2 }), sty(1, 2, .9, .85, 2.3, [.105, .062, .037], { bal: .6, bt: 2, per: 1, rail: 1, sh: 2, tr: 2 }), sty(2, 2, .85, .85, 2.3, [.7, .67, .61], { sh: 2, tr: 2 })] },
  canyon: { glass: 0, tbl: [0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 2, 0], st: [sty(0, 2, .85, .9, 2.3, [.29, .18, .1], { tr: 2 }), sty(1, 2, .85, .9, 2.3, [.42, .31, .2], { tr: 1 }), sty(2, 0, .8, .95, 2.3, [.56, .4, .26], {})] },
};
// the same integer rules decide a building's type in the shader and for the 3D parts added near the player
export function styleOf(id, seed) { const C = STYLE[id], s = C.st[C.tbl[seed & 15]]; return { ...s, has: (seed * 7) % 16 < s.bal * 16, off: seed % 3 }; }
export const isGlass = (id, seed, kind, H) => kind === 1 && (H > 38 || (seed * 11) % 64 < STYLE[id].glass * 64) && !((id === 'paris' || id === 'jerusalem') && (seed * 11) % 64 > 20);

const FS = `
${DETAIL}uniform vec4 stA[4],stB[4],stC[4];uniform vec3 stT[4],sunW;uniform float tbl[16];uniform sampler2D satI;uniform float ext,snow,gls,old,isr;varying vec3 vU;varying vec4 vA;varying vec3 vW,vNw;float gR,gM,gSh;vec3 gE,gNo;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float rc(vec2 p,vec2 a,vec2 b,vec2 w){vec2 q=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p));return q.x*q.y;} // soft rectangle in metres
float ra(vec2 p,vec2 a,vec2 b,vec2 w,float k){float m=rc(p,a,b,w);if(k>.5){float r=(b.x-a.x)*.5;vec2 c=vec2(a.x+r,b.y-r);if(p.y>c.y)m*=1.-smoothstep(r-w.x,r+w.x,length(p-c));}return m;} // with an arched head
// what you see through a pane: a furnished box room behind the wall
vec3 room(vec2 q,vec3 v,vec2 sz,float r,out float lit){vec3 o=vec3(q,0.),iv=1./(abs(v)+1e-4);vec3 t=(vec3(v.x>0.?sz.x:0.,v.y>0.?sz.y:0.,4.5)-o*vec3(1.,1.,0.))*sign(v+1e-5);t=abs(t)*iv;float k=min(t.x,min(t.y,t.z));vec3 h=o+v*k;
  vec3 wl=mix(vec3(.62,.56,.47),vec3(.5,.55,.58),step(.5,fract(r*7.)));wl=mix(wl,vec3(.55,.3,.22),step(.88,fract(r*13.)));vec3 c=t.y<=k+1e-4?(v.y>0.?vec3(.72):vec3(.3,.2,.13)):wl;
  if(t.z<=k+1e-4){float pic=rc(h.xy,sz*vec2(.3,.45),sz*vec2(.6,.75),vec2(.01));c=mix(c,vec3(.15,.2,.24)+.4*vec3(fract(r*31.),fract(r*57.),fract(r*17.)),pic*.8);if(h.y<1.)c*=mix(1.,.35,step(.25,fract(h.x*.4+r)));}
  lit=1.-.5*h.z/4.5;return c*(1.-.72*clamp(h.z/4.5,0.,1.));}`;
const MAIN = `{
float S=floor(vA.x+.5),sd=S/255.,ky=floor(vA.y+.5),kd=mod(ky,16.),tp=floor(vA.z+.5),H=floor(vA.w+.5),Hf=H+(ky-kd)/256.;if(H>254.5)Hf=1e4;gR=.9;gM=0.;gE=vec3(0.);gSh=1.;gNo=normalize(vNw);vec3 c;
vec3 V=vW-cameraPosition;float dist=length(V);V/=max(dist,.001);float nr=1.-smoothstep(50.,170.,dist);
int si=int(tbl[int(mod(S,16.))]+.5);vec4 A=stA[si],B=stB[si],C=stC[si];int wl=int(A.x+7.5);float wt=A.y;
float b1=mod(S*13.,32.)/32.,b2=mod(S*5.,11.)/11.; // stable per-building dice
vec3 tint=stT[si]*(.8+.36*b1);tint=mix(tint,tint*vec3(1.05,.98,.9),b2);
if(tp<.5||(tp>2.5&&tp<3.5)){
  vec3 Tn=normalize(vec3(-gNo.z,0.,gNo.x));vec2 U=vU.xy,ux=dFdx(U),uy=dFdy(U);{float q=dot(dFdx(vW),Tn)*ux.x+dot(dFdy(vW),Tn)*uy.x;if(q<0.)Tn=-Tn;}
  float fc=dot(V,gNo);vec3 v=vec3(dot(V,Tn),V.y,max(.02,abs(fc)));vec3 L=vec3(dot(sunW,Tn),sunW.y,dot(sunW,gNo)*(fc>0.?-1.:1.));bool lt=L.z>.03;vec2 Ls=lt?L.xy/L.z:vec2(0.);
  bool gable=tp>2.5;
  bool com=kd>.5&&kd<1.5,glass=com&&!gable&&(H>38.||mod(S*11.,64.)<gls*64.)&&!(old>.5&&mod(S*11.,64.)>20.);vec2 cs=glass?vec2(1.5,3.6):vec2(3.,3.3);vec2 g=U/cs,id=floor(g),p=(g-id)*cs,w=fwidth(U)*.6+1e-4;
  float lod=smoothstep(.3,.85,max(w.x/cs.x,w.y/cs.y)*1.5);float r=h2(id+sd*91.),on=step(.66,h2(id*1.7+sd*17.));
  // ---- wall: the photo carries courses, joints and grain; the building brings its own colour, rain streaks and grime
  vec2 wu=vec2(U.x+S*2.3,-U.y),wx=vec2(ux.x,-ux.y),wy=vec2(uy.x,-uy.y);if(gable){vec2 gg=vec2(dot(vW,Tn),-vW.y);wu=gg;wx=dFdx(gg);wy=dFdy(gg);}
  bool base=snow>.5&&U.y<3.25&&!gable;if(base){wl=9;tint=vec3(.66,.63,.57)*(.9+.2*b1);} // chalets stand on a plastered ground floor
  vec3 ph=dG(wl,wu,wx,wy),pn=nG(wl,wu,wx,wy);float big=vn(U*vec2(.17,.11)+S),stk=vn(vec2(U.x*3.1+S,U.y*.16)),fin=vn(U*1.9+S);
  vec3 wc2=tint*mix(vec3(1.),ph,.92)*(.84+.3*big)*(1.-.2*stk*stk*smoothstep(.35,.8,big+.25*fin));float top=Hf-U.y;
  wc2*=mix(.74,1.,smoothstep(.1,1.6,U.y+.6*fin));wc2*=mix(1.,.82,(1.-smoothstep(.0,2.2,top+fin))*stk);
  gNo=normalize(gNo+(Tn*(pn.x*2.-1.)+vec3(0.,pn.y*2.-1.,0.))*(.95*(1.-smoothstep(40.,160.,dist))));gR=pn.b;
  vec3 tr=mix(tint,vec3(dot(tint,vec3(.33))),.3)*(1.25-.35*dot(tint,vec3(.33)))+.07; // dressed stone or painted trim
  if(gable){c=wc2;if(snow>.5&&vU.z>2.1){ // a pair of windows under the ridge of a chalet
    vec2 g=vec2(abs(vU.x),vU.y),w=fwidth(vU.xy)*.6+1e-4;float fr=rc(g,vec2(.1,.25),vec2(1.1,1.6),w),gl=rc(g,vec2(.18,.33),vec2(1.02,1.52),w)*(1.-rc(vec2(g.x,.5),vec2(.575,0.),vec2(.625,1.),vec2(w.x,.01)))*(1.-rc(vec2(.5,g.y),vec2(0.,1.),vec2(1.,1.04),vec2(.01,w.y))),sh=rc(g,vec2(1.14,.25),vec2(1.62,1.6),w);
    c=mix(c,vec3(.68,.66,.6),fr);c=mix(c,mix(vec3(.05,.12,.06),vec3(.22,.05,.03),step(.5,b1))*(.75+.25*smoothstep(.2,.5,abs(fract(g.y*11.)-.5))),sh);c=mix(c,vec3(.03,.036,.04)+.1*r*r,gl);gR=mix(gR,.06,gl);gE=vec3(1.,.67,.36)*step(.5,b2)*gl*.5*atmNight.x;gNo=normalize(mix(gNo,vNw,max(gl,fr)));}}
  else{
  bool shop=U.y<4.&&com&&H>7.;bool has=mod(S*7.,16.)<B.y*16.;float per=C.x,bt=B.z;
  bool bay=!glass&&!base&&H>6.&&id.y>.5&&has&&mod(id.x+mod(S,3.),per)<.5&&id.y*3.3+2.7<=Hf-1.;if(old>.5&&per<1.5)bay=bay&&(id.y==1.||id.y==2.||id.y==5.);bool logg=bay&&bt<1.5,balc=bay&&bt>1.5;
  vec2 a,b;float dp=.2;vec2 P0=p;float arch=wt>4.5&&!bay?1.:0.;float ht=3.3;
  if(shop){float X=mod(U.x,6.);P0=vec2(X,U.y);a=vec2(.3,.4);b=vec2(5.7,2.95);dp=.35;r=h2(vec2(floor(U.x/6.),sd));arch=0.;}
  else if(glass){a=vec2(.04,.0);b=vec2(1.46,3.6);dp=.07;}
  else if(logg){a=vec2(.06,.12);b=vec2(2.94,3.02);dp=1.3;}
  else if(balc){float q=min(A.z,.55);a=vec2(q,.14);b=vec2(3.-q,min(B.x+.02,2.6));if(old>.5){a.x=A.z;b.x=3.-A.z;b.y=B.x;}}
  else{float j=(b1-.5)*.24;if(wt>2.5&&wt<3.5)j=0.;a=vec2(A.z+j,A.w);b=vec2(3.-A.z-j,B.x);if(wt>2.5&&wt<3.5){a.x=-1.;b.x=4.;}}
  float ground=(!shop&&id.y<.5&&!glass)?1.:0.;bool door=ground>.5&&mod(id.x,7.)==mod(S,7.);if(door){a=vec2(.95,.05);b=vec2(2.05,2.45);dp=.35;arch=arch;}
  float open=step(.04,U.y)*((shop||glass)?step(shop?.5:.9,top):step(id.y*3.3+b.y,Hf-mix(.6,.2,snow)))*step(4.2,H+step(.5,snow)*4.);if(U.x<.02||U.x>vU.z-.02)open=0.;
  float hole=ra(P0,a,b,w,arch)*open;float avg=glass?.8:logg?.5:shop?.7:clamp((b.x-a.x)/3.,0.,1.)*(b.y-a.y)/3.3;
  vec2 q=P0+v.xy/v.z*dp;q=mix(P0,q,nr);float in1=ra(q,a,b,w,arch); // step into the recess along the view ray
  float shd=lt?ra(q+Ls*dp*in1+Ls*dp*(1.-in1)*.5,a-vec2(0.,.0),b,w+.012,arch):1.; // and back out towards the sun
  vec3 win;float wr=.06,wm=0.;vec3 em=vec3(0.);float il=1.;vec3 rm;
  float wf=C.z>.5?step(.3,b2):step(.72,b2);vec3 fr=mix(vec3(.72,.71,.68),vec3(.045,.047,.05),wf);if(wl==7&&snow>.5)fr=vec3(.3,.17,.08);if(isr>.5&&wf<.5)fr=vec3(.66,.64,.6);
  if(glass){vec3 ti=mix(vec3(.085,.14,.175),vec3(.2,.18,.15),step(.7,fract(sd*5.)));ti=mix(ti,vec3(.11,.17,.145),step(.85,fract(sd*3.)));rm=room(p,v,cs,r,il)*.55;
    float sp=1.-smoothstep(.75,.75+w.y,p.y);float mu=1.-rc(p,vec2(.035,.0),vec2(1.465,3.6),w);float fl=1.-smoothstep(.07,.07+w.y,abs(p.y-.78));
    win=mix(ti*(.75+.5*r),rm*ti*3.,.32*(1.-sp)*nr);win=mix(win,ti*.7,sp);win=mix(win,vec3(.32,.33,.34)*(.5+sd),max(mu,fl)*(1.-lod)*step(.3,fract(sd*41.)));wm=.82*(1.-max(mu,fl)*.5);wr=.045+.05*r;em=rm*on*(1.-sp)*2.1;hole=open;in1=1.;shd=1.;
    vec2 tl=vec2(h2(id+.3),h2(id+.7))-.5;gNo=normalize(normalize(vNw)+(Tn*tl.x+vec3(0.,tl.y,0.))*.03*nr);
    if(U.y<4.2){wm*=.3;win=mix(win,rm*.9,.5*(1.-mu));}}
  else{vec2 c0=a,c1=b;if(logg){c0=vec2(.3,.12);c1=vec2(2.7,2.45);}float gi=ra(q,c0+.055,c1-.055,w,arch),cx=(c0.x+c1.x)*.5,bar=0.;
    if(shop)bar=rc(vec2(mod(q.x,1.9),.5),vec2(0.),vec2(.05,1.),vec2(w.x,.01));
    else if(door)bar=max(step(q.y,1.)*.0,rc(vec2(q.x,.5),vec2(cx-.03,0.),vec2(cx+.03,1.),vec2(w.x,.01)));
    else if(wt>2.5&&wt<3.5&&!bay){float m=abs(fract(q.x/1.5+.5)-.5)*1.5;bar=1.-smoothstep(.03,.03+w.x,m);}
    else{if(wt<1.5||wt>4.5||bay||fract(sd*19.)>.5)bar=rc(vec2(q.x,.5),vec2(cx-.032,0.),vec2(cx+.032,1.),vec2(w.x,.01));
      if(wt>.5&&!bay||wt==1.){float y1=wt<1.5?mix(c0.y,c1.y,.7):wt<2.5?mix(c0.y,c1.y,.5):c1.y-(c1.x-c0.x)*.5;bar=max(bar,rc(vec2(.5,q.y),vec2(0.,y1-.028),vec2(1.,y1+.028),vec2(.01,w.y)));if(wt<1.5){float y2=mix(c0.y,c1.y,.35);bar=max(bar,rc(vec2(.5,q.y),vec2(0.,y2-.014),vec2(1.,y2+.014),vec2(.01,w.y)));}}}
    float ge=gi*(1.-bar);rm=room(q,v,shop?vec2(6.,4.):cs,r,il);
    if(shop)rm*=.9+.9*vec3(h2(floor(q*vec2(1.6,1.3))+r),h2(floor(q*vec2(1.6,1.3))+r+2.),h2(floor(q*vec2(1.6,1.3))+r+5.))*step(.35,q.y)*(1.-step(2.1,q.y));
    // blinds, curtains or roller shutters, each window to its own height
    float bl=step(.42,h2(id+sd*33.))*((shop||door)?0.:1.),bh=mix(a.y,b.y,1.-.8*h2(id*3.1+sd)),cu=bl*smoothstep(bh-w.y,bh+w.y,q.y),ext1=isr;vec3 cl=mix(vec3(.66,.63,.56),vec3(.42,.43,.43),r);float sl=.82+.18*mix(smoothstep(.15,.45,abs(fract(q.y*14.)-.5)*2.),.6,smoothstep(.01,.03,w.y));
    rm=mix(rm,cl*.42,cu*(1.-ext1));vec3 gl=mix(vec3(.022,.028,.03),rm,.55);win=mix(fr*.85,gl,ge);wr=mix(.45,.045,ge);wm=ge*.12;
    if(ext1>.5){float k=cu*gi;win=mix(win,cl*sl,k);wr=mix(wr,.6,k);wm*=1.-k;}
    if(door){win=mix(vec3(.05,.035,.025)+.1*vec3(h2(vec2(S,1.)),h2(vec2(S,2.)),h2(vec2(S,3.))),gl,ge*step(1.1,q.y)*.9);}
    if(ge>.5){vec2 tl=vec2(h2(id+.3),h2(id+.7))-.5;gNo=normalize(normalize(vNw)+(Tn*tl.x+vec3(0.,tl.y,0.))*.05*nr);}
    if(logg){vec3 bw=tint*.9;win=mix(bw,win,rc(q,c0,c1,w));wr=mix(.9,wr,rc(q,c0,c1,w));if(lt)shd=ra(q+Ls*dp,a,b,w+.03,0.);}
    em=rm*on*ge*(shop?1.9:1.5)*mix(1.,.4,cu);if(shop)em=rm*ge*1.8;
    vec3 rv=mix(tint*1.02,wc2,.6);win=mix(rv,win,in1);wr=mix(.9,wr,in1);wm*=in1;em*=in1;
    win*=mix(1.,mix(.5,1.,smoothstep(0.,dp*1.1+.1,b.y-q.y))*mix(.72,1.,smoothstep(0.,dp*.8+.06,min(q.x-a.x,b.x-q.x))),nr*.85); // sky is hidden deep in the recess
    if(logg||balc&&nr<.01){float ry=p.y-.12;float gls2=step(1.5,C.y),so=step(C.y,.5);float rl=(1.-step(1.02,ry))*step(0.,ry);float bars=max(step(.55,fract(p.x*8.))*(1.-smoothstep(.1,.35,w.x*8.))+.45*smoothstep(.1,.35,w.x*8.),step(.96,ry));
      vec3 rcx=gls2>.5?mix(win,vec3(.3,.38,.4),.45):so>.5?tint*.95:mix(win,fr*.6,bars);if(gls2>.5&&ry>.97)rcx=vec3(.6);win=mix(win,rcx,rl);wr=mix(wr,gls2>.5?.15:.85,rl*max(gls2,so));em*=1.-rl*(so>.5?1.:.4);if(so>.5)shd=mix(shd,1.,rl);}
  }
  float q0=hole*(1.-lod)+avg*lod*open;vec3 avc=glass?win:mix(vec3(.05,.06,.07),vec3(.22,.21,.19),r*.45);
  // ---- trim: sills, surrounds, floor lines, cornice, all throwing small shadows
  c=wc2;float ws=1.;vec2 S1=Ls*.09,S2=Ls*.34;
  if(!glass&&!shop){
    if(C.w>.5&&!bay&&!door&&!(wt>2.5&&wt<3.5)){vec2 s0=vec2(a.x-.12,a.y-.1),s1=vec2(b.x+.12,a.y);float sl=rc(p,s0,s1,w)*open;c=mix(c,tr,sl*(1.-lod));if(lt)ws*=1.-.9*rc(p+S1,s0,s1,w+.01)*(1.-sl)*open*nr*(1.-hole);c*=1.-.3*rc(p,vec2(a.x+.02,a.y-.95),vec2(b.x-.02,a.y-.1),vec2(.1,.3))*stk*open*(1.-lod);}
    if(C.w>1.5&&!bay||door){float su=ra(p,a-vec2(.15,door?.0:.02),b+vec2(.15,wt<2.5&&wt>1.5?.26:.15),w,arch)*(1.-ra(p,a,b,w,arch))*open;c=mix(c,tr,su*(1.-lod));}
    if(B.w>.5&&!bay&&!door&&ground<.5){float o=B.w>1.5?.02:.0,sw=(b.x-a.x)*.5-.03;float s0=rc(p,vec2(a.x-sw-o,a.y),vec2(a.x-o,b.y),w)+rc(p,vec2(b.x+o,a.y),vec2(b.x+sw+o,b.y),w);s0*=open*(1.-lod);vec3 sc=B.w>1.5?mix(vec3(.05,.12,.06),vec3(.16,.06,.03),step(.5,b1)):mix(vec3(.55,.54,.5),vec3(.2,.27,.3),step(.6,b1));float lv=.75+.25*mix(smoothstep(.2,.5,abs(fract(p.y*11.)-.5)),.6,smoothstep(.015,.04,w.y));c=mix(c,sc*lv,s0);}
    if(old>.5||wt>.5&&wt<2.5){float fl=rc(vec2(.5,p.y),vec2(0.,-.02),vec2(1.,id.y==1.?.24:.11),vec2(.01,w.y))*step(.5,id.y)*open;c=mix(c,tr,fl*.75*(1.-lod));if(lt)ws*=1.-.8*(1.-fl)*rc(vec2(.5,p.y-3.3+Ls.y*.12),vec2(0.,-.02),vec2(1.,.2),vec2(.01,w.y+.01))*step(.5,1.-step(Hf-1.2,U.y))*nr*.6;}
    float q2=top;float cn=rc(vec2(.5,q2),vec2(0.,-.08),vec2(1.,.34),vec2(.01,w.y))*step(5.5,Hf)*(1.-snow);c=mix(c,tr,cn*.8);if(lt&&Hf>5.5&&snow<.5)ws*=1.-.85*step(.34,q2)*(1.-smoothstep(.34+S2.y-.02,.34+S2.y+.03+w.y,q2));
    if(old>.5&&ground>.5){float ru=1.-smoothstep(.03,.045+w.y,abs(fract(U.y/.48)-.5)*.48-.0);c*=1.-.35*smoothstep(.225,.24,abs(fract(U.y/.48)-.5)*.48)*(1.-lod)*(1.-hole);}
  }
  if(wl==9&&false)c=c;
  c=mix(c,mix(win,avc,lod),q0);gR=mix(gR,mix(wr,.2,lod*.6),q0);gM=mix(0.,wm*(1.-lod*.3),q0);gSh=mix(ws,mix(1.,shd,nr),q0);
  if(shop){vec3 sc=.1+.75*vec3(h2(vec2(r,1.)),h2(vec2(r,2.)),h2(vec2(r,3.)));sc=mix(sc,vec3(dot(sc,vec3(.33))),.45);float X=P0.x;float bd=rc(vec2(X,U.y),vec2(.2,3.05),vec2(5.8,3.7),w);
    vec3 sg=sc*.55;c=mix(c,sg,bd);gR=mix(gR,.5,bd);gM*=1.-bd;gSh=mix(gSh,1.,bd);em=mix(em,sg*1.1,bd);q0=max(q0,bd);}
  vec3 lc=mix(vec3(1.,.67,.36),vec3(.86,.93,1.),step(.72,h2(id.yy+sd))*(glass?1.:.3));
  vec3 eL=mix(em*lc*1.25,lc*on*.3*(glass?.7:.55),lod);gE=eL*q0*atmNight.x*(.3+.6*r);
  }
}else if(tp<1.5){vec2 Q=vW.xz,gx=dFdx(Q),gy=dFdy(Q);vec3 s=texture2D(satI,(Q+ext)/(2.*ext)).rgb;float l=dot(s,vec3(.33));vec3 k=dG(5,Q*.55,gx*.55,gy*.55);float dm=1.-smoothstep(120.,600.,dist);
  c=mix(mix(vec3(l),s,.55)*.95,vec3(.24,.232,.215)*(.7+.9*b1),.45);c*=mix(vec3(1.),k,dm)*(.72+.5*vn(Q*.23+S)*vn(Q*.9));vec3 t=nG(5,Q*.55,gx*.55,gy*.55)*2.-1.;gNo=normalize(gNo+vec3(t.x,0.,-t.y)*dm);if(snow>.5&&vW.y>2500.)c=vec3(.8);}
else if(tp<2.5){vec2 Q=vU.xy,gx=dFdx(Q),gy=dFdy(Q);Q.x+=S*3.1;c=lm[10].yzw*dG(10,vec2(Q.x,-Q.y),vec2(gx.x,-gx.y),vec2(gy.x,-gy.y))*(.7+.55*b1)*(.8+.4*vn(Q*.5));vec3 t=nG(10,vec2(Q.x,-Q.y),vec2(gx.x,-gx.y),vec2(gy.x,-gy.y));gR=mix(.6,t.b,.6);t=t*2.-1.;vec3 Tn=normalize(vec3(-gNo.z,1e-4,gNo.x)),Bn=cross(Tn,gNo);if(Bn.y<0.)Bn=-Bn;{float q=dot(dFdx(vW),Tn)*gx.x+dot(dFdy(vW),Tn)*gy.x;if(q<0.)Tn=-Tn;}gNo=normalize(gNo+(Tn*t.x+Bn*t.y)*(1.-smoothstep(60.,250.,dist)));if(snow>.5&&vW.y>2300.)c=mix(c,vec3(.8),.8);}
else if(tp>4.5){ // zinc mansard with dormer windows
  vec2 U=vU.xy,w=fwidth(U)*.6+1e-4;float X=mod(U.x,3.),lod=smoothstep(.3,.85,w.x/3.*1.5);vec3 zn=vec3(.235,.255,.285)*(.8+.35*b1)*(.85+.3*vn(U*vec2(1.3,.25)+S));float sm=1.-smoothstep(.02,.02+w.x,abs(fract(U.x/.5)-.5)*.5-.0);c=zn*(1.-.3*(1.-smoothstep(.0,.03+w.x,abs(fract(U.x/.5+.5)-.5)*.5))*(1.-lod));gR=.42;gM=.35;
  float fr=rc(vec2(X,U.y),vec2(.85,.45),vec2(2.15,2.45),w)*(1.-lod),gl=rc(vec2(X,U.y),vec2(1.02,.6),vec2(1.98,2.2),w)*(1.-lod)*(1.-rc(vec2(X,.5),vec2(1.47,0.),vec2(1.53,1.),vec2(w.x,.01)));float r=h2(vec2(floor(U.x/3.),S));
  c=mix(c,vec3(.62,.6,.55),fr);c=mix(c,vec3(.03,.036,.04)+.12*r*r,gl);gR=mix(gR,mix(.7,.06,gl),fr);gM*=1.-fr;gE=vec3(1.,.7,.4)*step(.6,r)*gl*.5*atmNight.x;gNo=normalize(mix(gNo,normalize(vec3(gNo.x,0.,gNo.z)),fr));}
else{float lv=step(.35,fract(vW.y*5.));c=vec3(.36,.355,.34)*(.7+.5*b1)*(abs(vNw.y)<.5?mix(.9,.55+.45*lv,1.-smoothstep(.1,.5,fwidth(vW.y)*5.)):1.);gR=.6;}
diffuseColor.rgb=c;if(atmNight.y>.5)gR*=.7;}`;

export function facade(W) {
  const m = new T.MeshStandardMaterial({ roughness: .9, side: T.DoubleSide, shadowSide: T.BackSide }), id = W.id, C = STYLE[id], U = W.tu, st = [0, 1, 2, 3].map(i => C.st[i] || C.st[0]);
  const u = { stA: { value: st.map(s => new T.Vector4(s.wall, s.win, s.x, s.sill)) }, stB: { value: st.map(s => new T.Vector4(s.head, s.bal, s.bt, s.sh)) }, stC: { value: st.map(s => new T.Vector4(s.per, s.rail, s.dark, s.tr)) }, stT: { value: st.map(s => new T.Vector3(...s.tint)) }, tbl: { value: C.tbl },
    satI: U.satI, dtD: U.dtD, dtN: U.dtN, lm: U.lm, sunW: U.sunW, ext: { value: W.IN }, snow: { value: id === 'alps' ? 1 : 0 }, gls: { value: C.glass }, old: { value: id === 'paris' || id === 'jerusalem' ? 1 : 0 }, isr: { value: id === 'telaviv' || id === 'jerusalem' || id === 'rio' ? 1 : 0 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fuv;attribute vec4 fa;varying vec3 vU;varying vec4 vA;varying vec3 vW,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=fuv;vA=fa;vW=position;vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FS).replace('#include <map_fragment>', MAIN)
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('*=atmShadow(', '*=gSh*atmShadow('))
      .replace('#include <normal_fragment_maps>', '{vec3 n9=normalize((viewMatrix*vec4(gNo,0.)).xyz);normal=dot(n9,normalize(vViewPosition))<-.25?-n9:n9;}')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE;'); };
  m.customProgramCacheKey = () => 'facade3'; return m;
}
