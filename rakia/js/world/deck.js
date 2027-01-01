// The flight deck, painted per pixel in ship metres (q.x forward, q.y to the right): non-skid coating, lines, wires, catapults, lifts, tie-downs, rubber.
// Every line is the exact share of the pixel it covers, so it is sharp under the wheels and does not shimmer from five kilometres away.
export const PAINT = `
float wd(float x){ return max(length(vec2(dFdx(x),dFdy(x))),1e-4); } // how much of x one pixel covers
float bx(float d,float h,float w){ return sat((d+h)/w+.5)-sat((d-h)/w+.5); } // band of half width h
float ins(float d,float w){ return sat(.5-d/w); } // inside of an edge
float dsh(float x,float P,float D,float w){ float a=(x-w*.5)/P,b=(x+w*.5)/P; return ((floor(b)-floor(a))*D+min(fract(b)*P,D)-min(fract(a)*P,D))/w; } // dashes of length D every P
`;
export const DECK = PAINT + `
uniform sampler2D tDig; const vec3 WHT=vec3(.66,.66,.63),AMB=vec3(.74,.33,.018),RED=vec3(.52,.030,.016);
float digit(vec2 p,float n,vec2 gx,vec2 gy){ if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 0.; return smoothstep(.36,.64,textureGrad(tDig,vec2((n+p.x)/10.,1.-p.y),gx,gy).r); }
// one steam track: from a to b
void track(vec2 q,vec2 a,vec2 b,float pw,vec4 n,inout vec3 c,inout float ro,inout float me){ vec2 d=b-a; float L=length(d); d/=L; vec2 r=q-a; float u=dot(r,d),v=r.y*d.x-r.x*d.y; if(u<-3.||u>L+2.||abs(v)>3.+pw)return; float wu=wd(u),wv=wd(v),in1=bx(u-L*.5,L*.5,wu); float m=bx(v,.72,wv)*in1;
  vec3 st=mix(vec3(.20,.185,.16),vec3(.115,.11,.105),n.g)*(.8+.4*n.r); st*=1.-.5*dsh(u,3.66,.06,wu)-.35*bx(abs(v)-.38,.02,wv); c=mix(c,st,m); ro=mix(ro,.42,m); me=mix(me,.55,m); c=mix(c,vec3(.006),bx(v,.055,wv)*in1); c=mix(c,vec3(.03),bx(v,1.5,wv)*in1*(1.-m)*.45*n.b);
  c=mix(c,WHT,(bx(abs(v)-.92,.07,wv)*in1+bx(abs(u),.14,wu)*bx(v,2.2,wv))*.85); c=mix(c,AMB,bx(u-3.2,.55,wu)*bx(v,.34,wv)); }
void shield(vec2 q,vec2 a,vec2 b,float dist,inout vec3 c,inout float ro){ vec2 d=normalize(b-a),p0=a-d*19.,r=q-p0; float u=dot(r,d),v=r.y*d.x-r.x*d.y; if(abs(u)>12.||abs(v)>9.)return; float wu=wd(u),wv=wd(v),k=bx(u,2.7,wu)*bx(v,5.6,wv); c=mix(c,vec3(.105,.085,.066)*(.75+.5*hash12(floor(vec2(u/1.35,v/1.87))+9.)),k); c*=1.-.55*k*max(dsh(u+.03,1.35,.06,wu),dsh(v+.03,1.867,.06,wv)); c=mix(c,RED,(bx(abs(u)-2.9,.13,wu)*bx(v,6.05,wv)+bx(abs(v)-5.9,.13,wv)*bx(u,3.,wu))*.9); c*=1.-.55*exp(-pow((u-7.)/4.,2.)-v*v*.10); }
float quad(vec2 q,float sc,float hs,float t0,float side){ float o=(q.y-t0)*side; return max(-o,abs(q.x-sc)-hs-.10*max(o,0.)); }
void lift(vec2 q,float d,float n,inout vec3 c){ if(d>1.5)return; float w=wd(d),ws=wd(q.x),wt=wd(q.y); c=mix(c,c*1.28+.006,ins(d,w)*.8); float e=bx(d+.55,.26,w); float st=mix(dsh(q.x,1.6,.8,ws),dsh(q.y,1.6,.8,wt),step(.5,abs(dFdx(d)*dFdy(q.x)-dFdy(d)*dFdx(q.x))/max(abs(dFdx(q.y)*dFdy(q.x)-dFdy(q.y)*dFdx(q.x)),1e-9)<.5?1.:0.)); c=mix(c,mix(RED,WHT,st),e*.9); c=mix(c,vec3(.004),bx(d,.07,w)); }
void hatch(vec2 q,vec2 o,vec2 h,inout vec3 c){ vec2 p=abs(q-o)-h; float d=max(p.x,p.y); if(d>.6)return; float w=wd(d); c=mix(c,c*1.35,ins(d,w)); c=mix(c,RED,bx(d+.16,.12,w)*.85); c=mix(c,vec3(.004),bx(d,.04,w)); }
void deck(vec2 q,float dist,inout Surf s){ float S=q.x,T=q.y,ws=wd(S),wt=wd(T),px=max(ws,wt),aT=abs(T); vec2 gx=dFdx(q),gy=dFdy(q);
  vec4 n0=texture(tNoise,q*.0137),n1=texture(tNoise,q*.081+.31),n2=texture(tNoise,q*.63+.17); float g=texture(tNoise,q*3.3).g,near=sat(1.25-px*45.);
  // coating: patches rolled on at different times, scuffed down to a lighter grey
  vec2 cl=floor((q+vec2(0.,3.))/vec2(12.2,6.1)); float h=hash12(cl+41.); vec3 c=mix(vec3(.034,.036,.040),vec3(.086,.085,.082),smoothstep(.34,.74,n0.r*.42+n1.g*.58)); c*=(.84+.30*h)*(.80+.40*n2.r); c=mix(c,vec3(.030,.031,.034),bx(T,8.2,wt)*.55); c*=mix(1.,.50+1.0*g,near);
  c*=1.-.45*max(dsh(S+.02,12.2,.04,ws),dsh(T+3.02,6.1,.04,wt)); float ro=.80-.14*n1.g,me=0.;
  { float rust=smoothstep(.70,.86,n1.r*.6+n2.b*.4); c=mix(c,vec3(.085,.046,.026),rust*.5); float oil=smoothstep(.62,.80,n1.b*.7+n0.g*.3); c*=1.-.5*oil; ro-=.22*oil; }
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
  { vec2 p=vec2(T-2.3,S-137.),k=vec2(4.6,10.5); float d=max(digit(p/k,0.,gx.yx*vec2(.1,-1.)/k,gy.yx*vec2(.1,-1.)/k),digit(p/k-vec2(1.,0.),7.,gx.yx*vec2(.1,-1.)/k,gy.yx*vec2(.1,-1.)/k)); p=vec2(T-15.2,S+148.); k=vec2(5.2,12.); d=max(d,max(digit(p/k,0.,gx.yx*vec2(.1,-1.)/k,gy.yx*vec2(.1,-1.)/k),digit(p/k-vec2(1.,0.),7.,gx.yx*vec2(.1,-1.)/k,gy.yx*vec2(.1,-1.)/k))); c=mix(c,WHT,d*wear*.95); }
  c*=mix(1.,.62,uWet); ro=mix(ro,.10+.5*smoothstep(.3,.7,n1.g),uWet*.85); s.alb=c; s.rough=clamp(ro-.05*(g-.5)*near,.08,1.); s.metal=me; s.N=normalize(s.N+vec3(g-.5,0.,n2.b-.5)*vec3(.20,0.,.12)*near*(1.-.8*uWet)); }
`;
