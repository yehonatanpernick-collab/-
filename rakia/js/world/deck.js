// The flight deck, painted per pixel in ship metres (q.x forward, q.y to the right): non-skid coating, lines, wires, catapults, lifts, tie-downs, rubber.
// Every line is the exact share of the pixel it covers, so it is sharp under the wheels and does not shimmer from five kilometres away.
export const PAINT = `
float wd(float x){ return max(length(vec2(dFdx(x),dFdy(x))),1e-4); } // how much of x one pixel covers
float bx(float d,float h,float w){ return sat((d+h)/w+.5)-sat((d-h)/w+.5); } // band of half width h
float ins(float d,float w){ return sat(.5-d/w); } // inside of an edge
float abox(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float near0(float x,float P){ return abs(fract(x/P+.5)-.5)*P; } // distance to the nearest multiple of P
// a parked car from above over the ground colour c; p: metres across and along, h: its random number
vec3 carC(float h){ return h<.30?vec3(.66,.66,.64):h<.50?vec3(.33,.34,.35):h<.68?vec3(.028,.029,.033):h<.77?vec3(.045,.085,.18):h<.84?vec3(.24,.022,.018):h<.93?vec3(.13,.135,.14):vec3(.27,.235,.175); }
vec3 car2(vec3 c,vec2 p,float h,float w){ float d=abox(p,vec2(.66,1.96))-.24; vec3 k=carC(h); c*=1.-.72*ins(d-.22,w+.12); float g=max(ins(abs(p.y-.85)-.34,w)*ins(abs(p.x)-.70,w),ins(abs(p.y+1.45)-.22,w)*ins(abs(p.x)-.66,w)); g=max(g,ins(abs(abs(p.x)-.80)-.07,w)*ins(abs(p.y+.3)-1.1,w)); k=mix(k*(1.-.22*ins(.03-abs(p.y-1.25),w)),vec3(.02,.025,.03),g*.92); return mix(c,k,ins(d,w)); }
// the same car with a body: v and s lead to the eye and to the sun, metres per metre of height
float cB(vec2 p){ return abox(p,vec2(.64,1.92))-.26; } float cC(vec2 p){ return abox(p+vec2(0.,.30),vec2(.52,1.00))-.20; }
vec3 car3(vec3 c,vec2 p,float h,float w,vec2 v,vec2 s){ if(abox(p,vec2(4.,5.))>0.)return c; if(w>.45)return car2(c,p,h,w); v*=min(1.,2.6/max(length(v),.01)); s*=min(1.,2.6/max(length(s),.01)); vec3 k=carC(h); c*=1.-.62*max(ins(cB(p+s*.45),w+.08),ins(cB(p+s*1.05),w+.08)); c*=1.-.6*ins(cB(p)-.15,w+.15); float wh=max(ins(cB(p+v*.16),w),ins(cB(p+v*.34),w)); c=mix(c,vec3(.016),wh); c=mix(c,k*.62,max(ins(cB(p+v*.5),w),ins(cB(p+v*.68),w))); c=mix(c,k*(1.-.25*ins(.03-abs(p.y+v.y*.86-1.1),w)),ins(cB(p+v*.86),w)); c=mix(c,vec3(.018,.023,.030),max(ins(cC(p+v*1.02),w),ins(cC(p+v*1.24),w))); return mix(c,k*1.04,ins(cC(p+v*1.42)+.13,w)); }
float dsh(float x,float P,float D,float w){ float a=(x-w*.5)/P,b=(x+w*.5)/P; return ((floor(b)-floor(a))*D+min(fract(b)*P,D)-min(fract(a)*P,D))/w; } // dashes of length D every P
`;
export const DECK = PAINT + `
uniform sampler2D tDig; const vec3 WHT=vec3(.66,.66,.63),AMB=vec3(.74,.33,.018),RED=vec3(.52,.030,.016);
float digit(vec2 p,float n,float H,float w){ vec2 q=p/(H*1.185); if(abs(q.x)>.25||abs(q.y)>.5)return 0.; return sat(.5+(textureLod(tDig,vec2((n+.5+q.x*2.)/10.,.5-q.y),0.).r-.5)*H*.111/min(w,H*.07)); }
// one steam track: from a to b
void track(vec2 q,vec2 a,vec2 b,float pw,vec4 n,inout vec3 c,inout float ro,inout float me){ vec2 d=b-a; float L=length(d); d/=L; vec2 r=q-a; float u=dot(r,d),v=r.y*d.x-r.x*d.y; if(u<-3.||u>L+2.||abs(v)>3.+pw)return; float wu=wd(u),wv=wd(v),in1=bx(u-L*.5,L*.5,wu); float m=bx(v,.72,wv)*in1;
  vec3 st=mix(vec3(.20,.185,.16),vec3(.115,.11,.105),n.g)*(.8+.4*n.r); st*=1.-.5*dsh(u,3.66,.06,wu)-.35*bx(abs(v)-.38,.02,wv); c=mix(c,st,m); ro=mix(ro,.42,m); me=mix(me,.55,m); c=mix(c,vec3(.006),bx(v,.055,wv)*in1); c=mix(c,vec3(.03),bx(v,1.5,wv)*in1*(1.-m)*.45*n.b);
  c=mix(c,WHT,(bx(abs(v)-.92,.07,wv)*in1+bx(abs(u),.14,wu)*bx(v,2.2,wv))*.85); c=mix(c,AMB,bx(u-3.2,.55,wu)*bx(v,.34,wv)); }
void shield(vec2 q,vec2 a,vec2 b,float dist,inout vec3 c,inout float ro){ vec2 d=normalize(b-a),p0=a-d*19.,r=q-p0; float u=dot(r,d),v=r.y*d.x-r.x*d.y; if(abs(u)>12.||abs(v)>9.)return; float wu=wd(u),wv=wd(v),k=bx(u,2.7,wu)*bx(v,5.6,wv); c=mix(c,vec3(.105,.085,.066)*(.75+.5*hash12(floor(vec2(u/1.35,v/1.87))+9.)),k); c*=1.-.55*k*max(dsh(u+.03,1.35,.06,wu),dsh(v+.03,1.867,.06,wv)); c=mix(c,RED,(bx(abs(u)-2.9,.13,wu)*bx(v,6.05,wv)+bx(abs(v)-5.9,.13,wv)*bx(u,3.,wu))*.9); c*=1.-.55*exp(-pow((u-7.)/4.,2.)-v*v*.10); }
float quad(vec2 q,float sc,float hs,float t0,float side){ float o=(q.y-t0)*side; return max(-o,abs(q.x-sc)-hs-.10*max(o,0.)); }
void lift(vec2 q,float d,float n,inout vec3 c){ if(d>1.5)return; float w=wd(d),ws=wd(q.x),wt=wd(q.y); c=mix(c,c*1.28+.006,ins(d,w)*.8); float e=bx(d+.55,.26,w); float st=mix(dsh(q.x,1.6,.8,ws),dsh(q.y,1.6,.8,wt),step(.5,abs(dFdx(d)*dFdy(q.x)-dFdy(d)*dFdx(q.x))/max(abs(dFdx(q.y)*dFdy(q.x)-dFdy(q.y)*dFdx(q.x)),1e-9)<.5?1.:0.)); c=mix(c,mix(RED,WHT,st),e*.9); c=mix(c,vec3(.004),bx(d,.07,w)); }
void hatch(vec2 q,vec2 o,vec2 h,inout vec3 c){ vec2 p=abs(q-o)-h; float d=max(p.x,p.y); if(d>.6)return; float w=wd(d); c=mix(c,c*1.35,ins(d,w)); c=mix(c,RED,bx(d+.16,.12,w)*.85); c=mix(c,vec3(.004),bx(d,.04,w)); }
// sides and island: haze grey plates. The scanned picture only tells where the openings and the orange rafts are (sc: how much it counts here).
void hull(vec3 p,vec3 N,vec3 av,float sc,inout Surf s){ vec3 t=s.alb; float l=dot(t,vec3(.34,.5,.16)),la=max(dot(av,vec3(.34,.5,.16)),.02),mx=max(t.r,max(t.g,t.b)),up=abs(N.y); vec2 q=up>.7?p.zx:vec2(abs(N.x)>abs(N.z)?p.z:p.x,p.y); float wx=wd(q.x),wy=wd(q.y);
  vec4 n=texture(tNoise,q*.019),n2=texture(tNoise,vec2(q.x*.11,q.y*.006)+.3),n3=texture(tNoise,q*.33); vec3 c=vec3(.222,.238,.252)*(.95+.10*hash12(floor(q/vec2(7.3,2.45))+3.))*(.90+.20*n.g); c*=1.-.30*sat(bx(near0(q.x,7.3),.022,wx)+bx(near0(q.y,2.45),.022,wy));
  if(up<.7){ float pt=smoothstep(.46,.72,n.b); c=mix(c,vec3(.175,.088,.045),.34*pt*smoothstep(.56,.80,n2.g)*(.4+.9*n3.g)); c*=1.-.13*smoothstep(.45,.80,n2.r)*(.4+pt); if(p.y<19.){ c=mix(c,c*1.10+.018,smoothstep(6.,2.,p.y)*n3.r); c=mix(c,vec3(.016,.017,.019),ins(p.y-1.5,wy)); c=mix(c,vec3(.19,.030,.022),ins(p.y+.1,wy)); } }
  float r=l/la,dp=smoothstep(.060,.018,l)*sc; c*=mix(1.,clamp(r,.45,1.2),.45*sc); c=mix(c,vec3(.012,.013,.015),max(dp,.7*smoothstep(.50,.16,r)*sc)); s.rough=.60-.12*n3.g; s.metal=0.; if(p.y>27.&&dp>.5){ s.rough=.08; s.coat=.8; }
  s.alb=mix(c,t,smoothstep(.40,.62,(t.r-t.g)/max(mx,.01))*step(.10,mx)*sc); }
// her number on both sides of the island, where the scan carries another one
vec2 isleQ(vec3 p,vec3 N){ return N.x<0.?vec2(p.z-87.4,p.y-24.9):vec2(88.4-p.z,p.y-25.6); }
void isle(vec3 p,vec3 N,inout Surf s){ vec2 q=isleQ(p,N); float w=max(wd(q.x),wd(q.y)),d=max(digit(q+vec2(1.55,0.),0.,4.9,w),digit(q-vec2(1.55,0.),7.,4.9,w)),k=max(digit(q+vec2(1.37,.16),0.,4.9,w),digit(q-vec2(1.73,-.16),7.,4.9,w)); s.alb=mix(mix(s.alb,vec3(.035),k*.8),WHT,d); }
void deck(vec2 q,float dist,inout Surf s){ float S=q.x,T=q.y,ws=wd(S),wt=wd(T),px=max(ws,wt),aT=abs(T);
  vec4 n0=texture(tNoise,q*.0137),n1=texture(tNoise,q*.081+.31),n2=texture(tNoise,q*.63+.17); float g=texture(tNoise,q*3.3).g,near=sat(1.25-px*45.);
  // coating: patches rolled on at different times, scuffed down to a lighter grey
  vec2 cl=floor((q+vec2(0.,3.))/vec2(12.2,6.1)); float h=hash12(cl+41.); vec4 ns=texture(tNoise,vec2(S*.0052,T*.097)); vec3 c=mix(vec3(.040,.042,.046),vec3(.076,.076,.075),smoothstep(.22,.80,n0.r*.36+n1.g*.20+ns.r*.44)); c*=(.92+.15*h)*(.90+.20*n2.r)*(.90+.20*ns.b); c=mix(c,vec3(.030,.031,.034),bx(T,8.2,wt)*.55); c*=mix(1.,.50+1.0*g,near);
  c*=1.-.45*max(dsh(S+.02,12.2,.04,ws),dsh(T+3.02,6.1,.04,wt)); float ro=.80-.14*n1.g,me=0.;
  { float rust=smoothstep(.70,.86,n1.r*.6+n2.b*.4); c=mix(c,vec3(.085,.046,.026),rust*.5); float oil=smoothstep(.56,.90,n1.b*.7+n0.g*.3); c*=1.-.34*oil; ro-=.22*oil; }
  // rubber and hook scrapes where everybody touches down
  { float z=exp(-pow((S+86.)/42.,2.)),sk=texture(tNoise,vec2(S*.0045,T*.23)).g*.6+texture(tNoise,vec2(S*.011+.4,T*.61)).r*.4; c=mix(c,vec3(.013),z*exp(-T*T*.030)*smoothstep(.34,.70,sk)*.88); c=mix(c,vec3(.16,.155,.15),z*exp(-T*T*.10)*smoothstep(.70,.82,texture(tNoise,vec2(S*.006+.7,T*1.9)).r)*.35); }
  float wear=1.-.62*smoothstep(.50,.74,n1.b*.45+n2.g*.55); wear*=mix(1.,.72+.5*g,near);
  // tie-downs: a cross set into a ring, every 1.83 m
  if(px<.075){ vec2 k=(fract(q/1.83)-.5)*1.83; float r=length(k),w=px; float a=bx(r-.085,.022,w)+ins(r-.07,w)*.35; c=mix(c,vec3(.12,.115,.11),a*.8); c=mix(c,vec3(.004),ins(r-.062,w)*(1.-max(bx(k.x,.012,ws),bx(k.y,.012,wt)))*.9); }
  // lifts and hatches
  lift(q,quad(q,-63.3,11.,23.2,1.),1.,c); lift(q,quad(q,11.,11.,22.6,1.),2.,c); lift(q,quad(q,-105.,11.,-14.6,-1.),3.,c);
  hatch(q,vec2(-42.6,28.),vec2(1.8,3.3),c); hatch(q,vec2(-11.6,28.8),vec2(1.6,3.3),c); hatch(q,vec2(28.8,27.8),vec2(1.8,3.3),c); hatch(q,vec2(-107.4,35.),vec2(1.8,3.4),c); hatch(q,vec2(58.8,34.4),vec2(1.8,3.3),c);
  // shields and steam tracks: two at the bow, two at the waist
  shield(q,vec2(56.,0.),vec2(162.,0.),dist,c,ro); shield(q,vec2(57.,19.),vec2(162.,11.6),dist,c,ro); shield(q,vec2(-37.,-17.6),vec2(66.,-24.8),dist,c,ro); shield(q,vec2(-52.,-29.4),vec2(52.,-29.4),dist,c,ro);
  track(q,vec2(56.,0.),vec2(162.,0.),0.,n2,c,ro,me); track(q,vec2(57.,19.),vec2(162.,11.6),0.,n2,c,ro,me); track(q,vec2(-37.,-17.6),vec2(66.,-24.8),0.,n2,c,ro,me); track(q,vec2(-52.,-29.4),vec2(52.,-29.4),0.,n2,c,ro,me);
  // the landing strip: edge lines with ladder marks, an amber and white centre line, bars at the stern
  float in1=bx(S+9.,149.,ws); float a=bx(aT-8.6,.44,wt)*in1; a=max(a,bx(aT-10.7,.12,wt)*in1); a=max(a,bx(aT-9.65,1.05,wt)*dsh(S+158.,24.4,1.2,ws)*in1); a=max(a,bx(S+157.6,.60,ws)*bx(T,8.9,wt)); a=max(a,bx(S+150.,4.6,ws)*bx(T,7.4,wt)*dsh(T+7.25,2.1,1.2,wt)); c=mix(c,WHT,a*wear*.95); ro=mix(ro,.6,a*wear);
  a=bx(T,.42,wt)*bx(S+50.,92.,ws); c=mix(c,mix(AMB,WHT,dsh(S+142.,18.3,9.15,ws)),a*wear*.97);
  // foul lines, red and white; beyond them the jets are parked
  a=bx(T-14.1,.21,wt)*bx(S+36.,104.,ws)+bx(T+13.2,.21,wt)*bx(S+92.,48.,ws); c=mix(c,mix(RED,WHT,dsh(S,2.4,1.2,ws)),a*wear*.95); a=bx(T-15.0,.06,wt)*bx(S+36.,104.,ws)*dsh(S,1.2,.7,ws); c=mix(c,WHT,a*wear);
  // four wires, raised a hand above the coating, and the sheaves at their ends
  for(int i=0;i<4;i++){ float x=S+112.-float(i)*12.2; if(abs(x)>3.)continue; c*=1.-.45*bx(x,.34,ws)*bx(T,13.,wt); c*=1.-.6*bx(x+.11,.045,ws)*bx(T,14.,wt); float k=bx(x,.026,ws)*bx(T,14.,wt); c=mix(c,vec3(.17,.165,.16)*(.6+.8*dsh(T,.09,.05,wt)),k); me=mix(me,.7,k); float b=bx(x,.55,ws)*bx(aT-14.9,.95,wt); c=mix(c,mix(vec3(.13,.125,.12),AMB,dsh(S+T,.5,.25,ws+wt)*bx(aT-14.9,.95,wt)*(1.-bx(aT-14.9,.72,wt))),b); }
  // spots for the parked jets
  for(int i=0;i<6;i++){ vec2 o=vec2(-39.+float(i)*15.5,31.5); if(i>1)o.x+=10.; vec2 p=q-o; if(abs(p.x)>9.||abs(p.y)>10.)continue; float u=(p.x-p.y)*.7071,v=(p.x+p.y)*.7071; c=mix(c,AMB,(bx(v,.07,wd(v))*bx(u+1.,6.,wd(u))+bx(u-5.,.07,wd(u))*bx(v,1.1,wd(v)))*wear*.8); }
  // her number at the bow and at the stern, read by whoever lands
  { float d=max(digit(vec2(T-4.5,S-142.),0.,10.,px),digit(vec2(T-10.1,S-142.),7.,10.,px)); d=max(d,max(digit(vec2(T-18.,S+142.),0.,12.,px),digit(vec2(T-24.6,S+142.),7.,12.,px))); c=mix(c,WHT,d*wear*.95); }
  c*=mix(1.,.62,uWet); ro=mix(ro,.10+.5*smoothstep(.3,.7,n1.g),uWet*.85); s.alb=c; s.rough=clamp(ro-.05*(g-.5)*near,.08,1.); s.metal=me; s.N=normalize(s.N+vec3(g-.5,0.,n2.b-.5)*vec3(.20,0.,.12)*near*(1.-.8*uWet)); }
`;
