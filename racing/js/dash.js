// The lit display behind the steering wheel: rev lights, gear, speed, place, lap, throttle and brake. Drawn by its shader from one small sheet of letters,
// so nothing is sent to the graphics card while driving.
import * as THREE from 'three';
import {U,setup,inject} from './gfx.js';
export const dashV={a:{value:new THREE.Vector4()},b:{value:new THREE.Vector4()},k:{value:1}}; // a: revs 0..1, gear, km/h, place; b: throttle, brake, lap
function sheet(){const c=document.createElement('canvas');c.width=768;c.height=128;const g=c.getContext('2d'),t=new THREE.CanvasTexture(c);t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;const draw=()=>{g.fillStyle='#000';g.fillRect(0,0,768,128);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';
  g.font='italic 900 74px Rubik,"Arial Black",Arial,sans-serif';[...'0123456789NR'].forEach((t,i)=>g.fillText(t,i*64+31,43,60));g.font='700 34px Rubik,Arial,sans-serif';['KM/H','POS','LAP'].forEach((t,i)=>g.fillText(t,i*128+64,106,122));t.needsUpdate=true};
  draw();document.fonts?.load('italic 900 74px Rubik','0123').then(f=>f.length&&draw(),()=>{});return t}
export function dash(){const m=setup(new THREE.MeshStandardMaterial({color:0x040506,roughness:.16,metalness:0,envMapIntensity:.35}),'dash',sh=>{Object.assign(sh.uniforms,{dA:dashV.a,dB:dashV.b,dK:dashV.k,dT:{value:sheet()}});
    inject(sh,'vertexShader',[['#include <common>','#include <common>\nvarying vec2 vD;'],['#include <begin_vertex>','#include <begin_vertex>\nvD=uv;']]);
    inject(sh,'fragmentShader',[['#include <common>',`#include <common>
varying vec2 vD;uniform vec4 dA,dB;uniform float dK;uniform sampler2D dT;
float dg(vec2 p,vec2 o,vec2 s,float n){p=(p-o)/s;if(p.x<=0.||p.x>=1.||p.y<=0.||p.y>=1.)return 0.;return texture2D(dT,vec2((n+p.x)/12.,.336+p.y*.664)).r;}
float dw(vec2 p,vec2 o,vec2 s,float n){p=(p-o)/s;if(p.x<=0.||p.x>=1.||p.y<=0.||p.y>=1.)return 0.;return texture2D(dT,vec2((n+p.x)/6.,p.y*.33)).r;}
float d3(vec2 p,vec2 o,vec2 s,float v){v=floor(v+.5);float r=dg(p,o+vec2(s.x*2.,0.),s,mod(v,10.));if(v>9.)r+=dg(p,o+vec2(s.x,0.),s,mod(floor(v/10.),10.));if(v>99.)r+=dg(p,o,s,mod(floor(v/100.),10.));return r;}
float bx(vec2 p,vec2 a,vec2 b){vec2 w=fwidth(p)*.7+1e-5,q=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p));return q.x*q.y;}`],
      ['#include <emissivemap_fragment>',`{vec2 p=vec2(vD.x*1.72,vD.y);vec3 c=vec3(.010,.013,.020)*(.5+p.y);const vec3 W=vec3(.92,.95,1.),O=vec3(1.,.52,.12),S=vec3(.30,.36,.46);
        // rev lights: green, amber, red; all blue when it is time to change up
        float x=(p.x-.11)/1.50,i=floor(x*15.),on=step(i+.5,dA.x*15.),ov=step(.945,dA.x),bl=step(.5,fract(uTime*9.));vec2 l=vec2((fract(x*15.)-.5)*.1,p.y-.885);float d=1.-smoothstep(.030,.030+fwidth(p.y)*1.4,length(l));
        if(x>0.&&x<1.){vec3 h=i<7.?vec3(.06,1.,.18):i<11.?vec3(1.,.50,.03):vec3(1.,.05,.04);h=mix(h,vec3(.12,.35,1.),ov);c+=d*h*mix(.035,1.9,max(on*(1.-ov),ov*bl));}
        c+=O*1.25*dg(p,vec2(.67,.20),vec2(.38,.56),dA.y);c+=W*.95*d3(p,vec2(.085,.36),vec2(.170,.30),dA.z);c+=S*dw(p,vec2(.17,.21),vec2(.34,.13),0.);
        c+=W*.8*dg(p,vec2(1.36,.52),vec2(.15,.24),dA.w)+S*dw(p,vec2(1.06,.57),vec2(.30,.12),1.);c+=W*.8*dg(p,vec2(1.36,.24),vec2(.15,.24),dB.z)+S*dw(p,vec2(1.06,.29),vec2(.30,.12),2.);
        c+=S*.35*(bx(p,vec2(.625,.20),vec2(.629,.76))+bx(p,vec2(1.055,.20),vec2(1.059,.76))+bx(p,vec2(.10,.085),vec2(1.62,.125)));c+=vec3(.08,1.,.25)*bx(p,vec2(.86,.085),vec2(.86+.76*dB.x,.125))+vec3(1.,.08,.05)*bx(p,vec2(.86-.76*dB.y,.085),vec2(.86,.125));
        vec2 e=abs(vD-.5)*vec2(1.72,1.)-vec2(.80,.44);float fr=length(max(e,0.))-.045;c*=1.-smoothstep(-.012,0.,fr);c*=.93+.07*sin(vD.y*380.);totalEmissiveRadiance+=c*dK;}`]])});
  // a shallow box with the screen on the side that faces the driver
  const g=new THREE.PlaneGeometry(.150,.0872);g.rotateY(Math.PI);g.rotateX(.30);g.translate(.3835,.7345,.487);const o=new THREE.Mesh(g,m);o.receiveShadow=true;return o}
