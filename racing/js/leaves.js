// Foliage pictures painted in code: a sprig of leaves, a cluster of blossom, a tuft of needles, a clump of grass. One small card then shows a dozen real leaves.
// Channels: r brightness of each leaf, g and b the way it is tilted, a where there is leaf at all.
import * as THREE from 'three';
import {G,QV,NOISE,blit} from './gfx.js';
export const COLS=4,ROWS=4;
export const CELL={broad:0,olive:1,sakura:2,bush:3,pine:4,cypress:6,solid:7,grass:8,meadow:9,reed:10,cluster:11,bough:12,drape:13};
// corner of a cell and its size, a little inside the edge so far mips do not bleed
export const cellUV=(k,u,v)=>{const m=.025;return[((k%COLS)+m+u*(1-2*m))/COLS,((k/COLS|0)+m+v*(1-2*m))/ROWS]};
export const SOLID=[(3+.5)/COLS,(1+.5)/ROWS];
let RT=null;
export function bakeFoliage(size=256){
  if(!RT){RT=new THREE.WebGLRenderTarget(size*COLS,size*ROWS,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});RT.texture.anisotropy=Math.min(4,G.renderer.capabilities.getMaxAnisotropy())}else if(RT.width===size*COLS)return RT.texture;else RT.setSize(size*COLS,size*ROWS);
  const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{px:{value:1/size}},vertexShader:QV,fragmentShader:`varying vec2 vUv;uniform float px;${NOISE}
    vec4 R;float r1(float a,float b){return h1(vec2(a,b));}
    void put(float a,float b,vec2 n){R.rgb=mix(R.rgb,vec3(b,clamp(n,-.95,.95)*.5+.5),a);R.a=max(R.a,a);}
    // pointed oval leaf from o along the angle an; it shades what lies under its edge
    void lf(vec2 q,vec2 o,float an,float ln,float wd,float s,float pw){vec2 d=vec2(sin(an),cos(an)),p=q-o,x=vec2(d.y,-d.x);float u=dot(p,d)/ln,v=dot(p,x)/(wd*.5);if(u<-.12||u>1.12||abs(v)>1.5)return;
      float w=pow(max(sin(3.14159*pow(clamp(u,0.,1.),pw)),0.),.8),e=(w-abs(v))*wd*.5/px,a=clamp(e+.5,0.,1.)*step(0.,u)*step(u,1.);R.r*=1.-.42*smoothstep(-7.,0.,e)*(1.-a);if(a<=0.)return;
      float rib=exp(-abs(v)*11.),ve=smoothstep(.70,1.,abs(sin((u*7.-abs(v)*1.7)*3.14159)))*(1.-rib);put(a,.34+.34*r1(s,3.)+.20*u-.20*exp(-u*7.)+.10*rib-.07*ve,(h2(vec2(s,9.))-.5)*1.3+x*sign(v)*.42*(1.-rib)+d*(u-.5)*.5);}
    // tapered line: twig, needle
    void ln(vec2 q,vec2 a,vec2 b,float w,float br,float t){vec2 d=b-a,p=q-a;float l=length(d),u=clamp(dot(p,d)/(l*l),0.,1.);vec2 o=p-d*u;float e=(w*(1.-t*u)-length(o))/px,k=clamp(e+.5,0.,1.);if(k>0.)put(k,br*(.72+.45*u),o/max(w,1e-4)*.7+d/l*.25);}
    void blossom(vec2 q,vec2 c,float r,float s){vec2 p=(q-c)/r;float rr=length(p);if(rr>1.3)return;float th=atan(p.y,p.x)/6.2832*5.+r1(s,1.)*5.,k=abs(fract(th)-.5)*2.,id=floor(th);float ed=.42+.58*sqrt(max(1.-k*k,0.))-.13*smoothstep(.20,0.,k),e=(ed-rr)*r/px,a=clamp(e+.5,0.,1.);R.r*=1.-.45*smoothstep(-6.,0.,e)*(1.-a);if(a<=0.)return;
      float b=.46+.16*r1(s,2.)+.24*rr-.10*smoothstep(.75,1.,k)-.30*exp(-rr*rr*22.)+.05*sin(k*24.);b=mix(b,.88,smoothstep(.05,.0,abs(rr-.24))*step(.5,fract(th*3.))*.8);put(a,b,p*.65+(h2(vec2(s,5.))-.5)*.7);}
    // a twig clothed in needles: a band whose rim is cut into points that lean forward
    void tw(vec2 q,vec2 a,vec2 b,float hw,float br,float s){vec2 d=b-a,p=q-a;float l=length(d);d/=l;vec2 x=vec2(d.y,-d.x);float u=dot(p,d),v=dot(p,x);if(u<-hw*.5||u>l+hw||abs(v)>hw)return;float t=clamp(u/l,0.,1.),w=hw*(1.-.40*t)*clamp((l+hw-u)/hw,0.,1.),e=abs(v)/max(w,1e-4),n=abs(fract((u-abs(v)*1.1)/(px*3.6)+s*3.7+step(0.,v)*.5)-.5)*2.,k=clamp((n-(e*1.5-.62))*2.6,0.,1.)*step(e,1.);
      R.r*=1.-.30*(1.-k)*step(e,1.);if(k>0.)put(k,br*(.55+.55*n)*(.78+.40*t)*(1.-.30*exp(-e*5.)),x*sign(v)*.55*e+d*.22);}
    // a side twig with its own twigs left and right
    void fan(vec2 q,vec2 o,float a,float l,float n,float hw,float sp,float br,float s){vec2 d=vec2(sin(a),cos(a)),p=q-o;if(abs(dot(p,vec2(d.y,-d.x)))>l*sp+hw*2.||dot(p,d)<-hw*2.||dot(p,d)>l*1.25+hw)return;ln(q,o,o+d*l*.7,.0045,.20,.5);
      for(float m=0.;m<n;m++){float u=(m+.7)/n;for(float h=-1.;h<2.;h+=2.){float g=r1(s*13.+m,h+7.),b=a+h*(.95-.40*u+(g-.5)*.3);tw(q,o+d*l*u*.97,o+d*l*u*.97+vec2(sin(b),cos(b))*l*sp*(1.-.62*u)*(.75+.45*g),hw,br*(.75+.45*g),s*7.+m*2.+h);}}tw(q,o+d*l*.12,o+d*l,hw*1.1,br*1.12,s);}
    void blades(vec2 q,float n,float hm,float w,float bn,float s){for(float i=0.;i<n;i++){float x=.05+.90*(i+r1(i,s))/n,h=hm*(.45+.55*r1(i,s+1.)),t=q.y/h;if(t>1.)continue;float b=(r1(i,s+2.)-.5)*bn,c=x+b*t*t+(.5-x)*.06*t,hw=w*(.75+.5*r1(i,s+4.))*pow(1.-t,.55),e=(hw-abs(q.x-c))/px,a=clamp(e+.5,0.,1.);R.r*=1.-.25*smoothstep(-4.,0.,e)*(1.-a);if(a>0.)put(a,(.16+.62*t)*(.75+.5*r1(i,s+5.))+.08*step(q.x,c),vec2(sign(q.x-c)*.45+b*1.2,.25));}}
    void main(){vec2 g=vUv*vec2(${COLS}.,${ROWS}.),c=floor(g),q=(fract(g)-.025)/.95;float k=c.x+c.y*${COLS}.;R=vec4(.42,.5,.5,0.);
      if(k<.5){ln(q,vec2(.5,0.),vec2(.52,.72),.011,.24,.6);for(float i=0.;i<13.;i++){float t=(i+.3)/13.,s=mod(i,2.)*2.-1.,l=(.40-.13*t)*(.85+.3*r1(i,1.));lf(q,vec2(.5+.02*sin(t*5.),t*.70+.03),s*(1.25-.75*t)+(r1(i,2.)-.5)*.5,l,l*(.50+.12*r1(i,4.)),i+1.,.80);}lf(q,vec2(.51,.69),.12,.30,.17,40.,.85);}
      else if(k<1.5){ln(q,vec2(.5,0.),vec2(.48,.80),.009,.26,.6);for(float i=0.;i<22.;i++){float t=(i+.3)/22.,s=mod(i,2.)*2.-1.,l=(.33-.10*t)*(.8+.4*r1(i,11.));lf(q,vec2(.5-.02*t,t*.78+.02),s*(.95-.45*t)+(r1(i,12.)-.5)*.5,l,l*.24,i+51.,.90);}lf(q,vec2(.48,.76),-.05,.23,.055,80.,.9);}
      else if(k<2.5){ln(q,vec2(.5,0.),vec2(.45,.75),.012,.20,.6);for(float i=0.;i<4.;i++)lf(q,vec2(.5,.15+.16*i),(mod(i,2.)*2.-1.)*1.0,.30,.12,i+91.,.85);for(float i=0.;i<17.;i++){float a=i*2.39996,r=.375*sqrt((i+.5)/17.);blossom(q,vec2(.5,.52)+vec2(cos(a),sin(a))*r+(h2(vec2(i,21.))-.5)*.05,.105+.03*r1(i,22.),i+100.);}}
      else if(k<3.5){for(float i=0.;i<4.;i++)ln(q,vec2(.5,0.),vec2(.2+.2*i,.80),.009,.24,.6);for(float i=0.;i<34.;i++){float a=i*2.39996,r=.40*sqrt((i+.5)/34.);vec2 o=vec2(.5,.50)+vec2(cos(a),sin(a))*r;o=mix(o,vec2(.5,.1),.12);lf(q,o,(o.x-.5)*2.6+(r1(i,31.)-.5)*1.6,.17+.05*r1(i,32.),.105+.03*r1(i,33.),i+130.,.95);}}
      else if(k<4.5){ln(q,vec2(.5,0.),vec2(.5,.35),.014,.24,.5);for(float i=0.;i<58.;i++){float t=r1(i,41.),a=(i/58.-.5)*2.7+(r1(i,42.)-.5)*.3;vec2 o=vec2(.5,.02+.26*t);ln(q,o,o+vec2(sin(a),cos(a))*(.62-.16*abs(a))*(.8+.3*r1(i,43.)),.0085,.32+.45*r1(i,44.),.8);}}
      else if(k<5.5)R.a=0.;
      else if(k<6.5){for(float i=0.;i<12.;i++){float t=(i+.3)/12.;for(float h=-1.;h<2.;h+=2.){float g=r1(i,h+141.);fan(q,vec2(.5+h*.015,t*.80),h*(.52-.22*t+.20*(g-.5)),(.46-.27*t)*(.75+.4*g),6.,.0155,.25,.40+.40*r1(i,h+145.),i*2.+h+130.);}}fan(q,vec2(.5,.20),.03,.76,9.,.0165,.18,.72,171.);}
      else if(k<7.5)R=vec4(.5,.5,.5,1.);
      else if(k<8.5)blades(q,38.,.92,.0135,.42,61.);
      else if(k<9.5){blades(q,22.,.62,.0125,.50,71.);blades(q,9.,1.05,.0085,.36,75.);for(float i=0.;i<9.;i++){float x=.05+.90*(i+r1(i,75.))/9.,h=1.05*(.45+.55*r1(i,76.)),b=(r1(i,77.)-.5)*.36;vec2 o=vec2(x+b*.8+(.5-x)*.05,h*.88);if(o.y<.80)for(float m=0.;m<8.;m++)lf(q,o+vec2(0.,m*.016-.03),(mod(m,2.)*2.-1.)*.45,.05,.017,i*9.+m+300.,.9);}}
      else if(k<10.5)blades(q,17.,.98,.0190,.70,81.);
      else if(k>12.5&&k<13.5){// the same branch from the side: twigs hanging from it like a curtain. The branch itself runs up the left edge
        for(float i=0.;i<17.;i++){float t=(i+.2)/17.,g=r1(i,121.),l=(.80*smoothstep(-.20,.26,t)*pow(1.-t,.60)+.05)*(.62+.42*g);fan(q,vec2(.02,t*.95),1.5708-(.16+.55*t+.22*(r1(i,122.)-.5)),l,6.,.0165,.30,.34+.34*r1(i,123.),i+60.);}ln(q,vec2(.02,0.),vec2(.02,1.),.014,.30,.6);for(float i=0.;i<9.;i++){float t=(i+.5)/9.;tw(q,vec2(.03,t*.9),vec2(.13,t*.9+.09),.018,.62,i+90.);}}
      else if(k>13.5)R=vec4(.42,.5,.5,0.);
      else if(k>11.5){// a whole conifer branch from above: a flat fan of side twigs, each with twigs of its own
        for(float i=0.;i<15.;i++){float t=(i+.35)/15.;for(float h=-1.;h<2.;h+=2.){float g=r1(i,h+101.),l=(.62*smoothstep(-.16,.30,t)*pow(1.-t,.82)+.05)*(.76+.32*g);fan(q,vec2(.5+.012*sin(t*9.),t*.93),h*(1.18-.62*t+.24*(r1(i,h+103.)-.5)),l,6.,.0165,.30,.44+.36*r1(i,h+105.),i*2.+h);}}ln(q,vec2(.5,0.),vec2(.5,.62),.011,.24,.6);tw(q,vec2(.5,.30),vec2(.5,1.),.022,.72,31.);}
      else{// a leafy branch end seen from a few steps away: many small leaves, light showing between them
        for(float i=0.;i<6.;i++)ln(q,vec2(.5,.02),vec2(.16+.136*i,.60+.25*r1(i,91.)),.007,.20,.6);
        for(float i=0.;i<96.;i++){float a=i*2.39996,r=.445*sqrt((i+.5)/96.)*(.86+.28*r1(i,92.));vec2 o=vec2(.5)+vec2(cos(a),sin(a))*r;if(r1(floor(o.x*6.)+7.*floor(o.y*6.),93.)<.16)continue;lf(q,o,(o.x-.5)*2.2+(r1(i,94.)-.5)*2.6,.125+.045*r1(i,95.),.062+.020*r1(i,96.),i+500.,.90);}}
      gl_FragColor=R;}`});blit(m,RT);m.dispose();G.renderer.setRenderTarget(null);return RT.texture}
