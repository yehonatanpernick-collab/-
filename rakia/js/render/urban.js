// Street plan shared by the terrain shader and the building generator (see world/city.js for the JS twin).
// Every district: xz seed, rotation, type (0 centre, 1 mixed, 2 housing, 3 industry, 4 village).
export const MAXD = 28;
export const URBAN = `
uniform vec4 uDist[${MAXD}]; uniform int uDistN;
void district(vec2 p,out vec4 D,out float edge){ float a=1e9,b=1e9; D=uDist[0]; for(int i=0;i<${MAXD};i++){ if(i>=uDistN)break; float d=distance(p,uDist[i].xy); if(d<a){b=a;a=d;D=uDist[i];} else if(d<b)b=d; } edge=(b-a)*.5; }
vec2 blockSize(float t){ return t<.5?vec2(132.,96.):t<1.5?vec2(124.,88.):t<2.5?vec2(112.,70.):t<3.5?vec2(190.,140.):vec2(92.,74.); }
// returns distance to the nearest kerb (negative on the carriageway); q: coordinates inside the block
float streets(vec2 p,vec4 D,out vec2 cell,out vec2 q,out vec2 b,out vec2 along){ float c=cos(D.z),s=sin(D.z); vec2 r=p-D.xy; r=vec2(c*r.x+s*r.y,-s*r.x+c*r.y); if(D.w>3.5) r+=17.*sin(r.yx/vec2(83.,97.)); else if(D.w>1.5&&D.w<2.5) r+=12.*sin(r.yx/vec2(151.,133.)); b=blockSize(D.w); cell=floor(r/b); q=r-cell*b; vec2 w0=vec2(mod(cell.x,4.)<.5?11.:6.5,mod(cell.y,5.)<.5?11.:6.5),w1=vec2(mod(cell.x+1.,4.)<.5?11.:6.5,mod(cell.y+1.,5.)<.5?11.:6.5); if(D.w>1.5&&D.w<2.5){w0*=.62;w1*=.62;} if(D.w>3.5){w0*=.42;w1*=.42;} vec2 d0=q-w0,d1=b-q-w1; vec2 d=min(d0,d1); along=r; return min(d.x,d.y); }
vec3 urbanGround(vec2 xz,vec2 lx,float dist,vec4 nf,out vec4 e){ vec4 D; float ed; district(xz,D,ed); vec2 cell,q,b,al; float k=streets(xz,D,cell,q,b,al); if(ed<14.)k=min(k,ed-9.); float fw=max(fwidth(al.x)+fwidth(al.y),.02)*.7; vec2 hs=hash22(cell+D.xy*.01); 
  float road=smoothstep(fw,-fw,k); float ww=D.w>3.5?.7:D.w>1.5&&D.w<2.5?2.:3.4; float walk=smoothstep(ww+fw,ww-fw,k)*(1.-road); vec3 asp=vec3(.055,.056,.060)*(.78+.45*nf.g); 
  float fade=sat(1.3-fw*2.2); if(fade>.01&&ed>14.){ vec2 m=min(q,b-q); float a=min(m.x,m.y); bool vx=m.x<m.y; float L=vx?al.y:al.x; float inter=min(max(m.x,m.y),60.); float dash=step(.5,fract(L/9.)); float ln=smoothstep(.16+fw,.16,a)*dash; float cw=step(inter,16.)*step(11.5,inter)*step(.5,fract((vx?q.x:q.y)/1.1)); asp=mix(asp,vec3(.46),max(ln,cw)*fade*.75); }
  float ty=D.w; vec3 inb; float park=step(.93,hs.x)*step(ty,2.5); vec3 gr=mix(vec3(.075,.105,.035),vec3(.13,.14,.055),nf.r)*(.8+.4*nf.b); vec3 con=mix(vec3(.19,.185,.175),vec3(.27,.255,.235),hs.y)*(.82+.36*nf.b); if(ty<.5)inb=mix(con,gr,step(.8,nf.a)*.6); else if(ty<1.5)inb=mix(con*.9,gr,step(.52,nf.a+hs.y*.2-.1)); else if(ty<2.5)inb=mix(gr,con*.9,step(.66,nf.a)*.8); else if(ty<3.5)inb=mix(con*.8,asp*1.7,step(.5,nf.r)); else inb=mix(gr,vec3(.21,.18,.14),step(.6,nf.a)*.7); inb=mix(inb,gr,park);
  vec3 c=mix(inb,vec3(.25,.245,.235)*(.85+.3*nf.b),walk); c=mix(c,asp,road); e=vec4(0.,0.,0.,max(road,walk));
  // warm pools under street lights
  vec2 m=min(q,b-q); bool vx=m.x<m.y; float L=vx?al.y:al.x; float sp=ty<1.5?28.:36.; float u=abs(fract(L/sp)-.5)*sp; float pool=(.10+.90*exp(-u*u/64.))*exp(-max(k+3.,0.)*max(k+3.,0.)/26.)*step(ed>14.?-50.:0.,1.); float far=smoothstep(900.,5000.,dist); float avg=exp(-max(k,0.)/2.5)*.30; vec3 lc=hs.y>.35?vec3(1.,.50,.18):vec3(1.,.74,.48); e.rgb=lc*mix(pool,avg,far)*(hs.y>.35?1.:.62)*(ty<.5?.020:ty<1.5?.0135:ty<2.5?.0085:ty<3.5?.011:.006); return c; }
`;
