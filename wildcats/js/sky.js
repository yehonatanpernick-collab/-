// Skies: photographs of real ones by day (tools/sky.py), a painted one with stars and northern light by night.
import * as T from 'three';
import { U, COMMON, FOG, PHOTO, REF } from './world.js';

const c = (r, g, b) => new T.Color(r, g, b);
// el: how high the sun stood in the photograph. hor + glow: the haze all around and towards the sun. zen: overhead.
// sun, I: colour and strength of the sunlight. shade: how strongly passing clouds darken the land.
export const SKIES = {
  alp: { el: 12.9, hor: c(.27, .385, .535), glow: c(1.05, .98, .80), zen: c(.14, .16, .23), sun: c(1, .835, .66), I: 6.6, shade: .55 },
  gold: { el: 8, hor: c(.30, .32, .345), glow: c(.95, .62, .30), zen: c(.16, .22, .32), sun: c(1, .76, .52), I: 6.2, shade: .45 },
  flock: { el: 16.4, hor: c(.30, .345, .365), glow: c(.75, .60, .40), zen: c(.15, .21, .28), sun: c(1, .86, .70), I: 6.4, shade: .5 },
  rocky: { el: 7.3, hor: c(.32, .43, .53), glow: c(1.1, .92, .66), zen: c(.16, .18, .23), sun: c(1, .79, .56), I: 6.4, shade: .55 },
  canyon: { el: 11.4, hor: c(.34, .345, .355), glow: c(1.22, .91, .48), zen: c(.12, .20, .27), sun: c(1, .82, .62), I: 7.0, shade: .28 },
  plain: { el: 7.7, hor: c(.31, .305, .31), glow: c(1.25, .92, .47), zen: c(.115, .20, .285), sun: c(1, .80, .58), I: 6.8, shade: .42 },
  dune: { el: 18.3, hor: c(.36, .47, .56), glow: c(1.2, 1.08, .88), zen: c(.084, .153, .32), sun: c(1, .81, .60), I: 7.0, shade: 0 },
  cumulus: { el: 47.9, hor: c(.30, .36, .47), glow: c(.8, .85, .95), zen: c(.29, .34, .48), sun: c(1, .955, .89), I: 7.0, shade: .6 },
  clear: { el: 42.9, hor: c(.34, .43, .56), glow: c(1.2, 1.12, 1.0), zen: c(.20, .27, .40), sun: c(1, .95, .87), I: 7.4, shade: .1 },
  // the coloured hours: a sky on fire, a violet morning, the sun on the horizon under a flock of clouds, a pearl grey one with gold at its foot
  fire: { el: 3.2, hor: c(.385, .29, .345), glow: c(1.24, .55, .10), zen: c(.25, .24, .40), sun: c(1, .56, .29), I: 7.6, shade: .30 },
  rose: { el: 4.2, hor: c(.385, .345, .455), glow: c(1.30, 1.10, .82), zen: c(.18, .21, .42), sun: c(1, .69, .50), I: 6.8, shade: .30 },
  shore: { el: 2, hor: c(.21, .27, .34), glow: c(.95, .42, .12), zen: c(.20, .30, .48), sun: c(1, .60, .33), I: 7.2, shade: .35 },
  pearl: { el: 2.5, hor: c(.31, .285, .32), glow: c(1.35, 1.12, .78), zen: c(.25, .27, .42), sun: c(1, .73, .50), I: 7.0, shade: .35 },
  tropic: { el: 43, hor: c(.31, .36, .36), glow: c(1.0, .90, .66), zen: c(.225, .255, .275), sun: c(1, .93, .80), I: 7.0, shade: .5 },
};

const FRAG = /* glsl */`
varying vec3 vDir;uniform float uDisc;uniform vec3 uGnd;${COMMON}${FOG}${PHOTO}
float n2(vec2 p){return texture2D(tNoise,p/64.).r;}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=w*n2(p);p=mat2(1.62,1.18,-1.18,1.62)*p+7.3;w*=.5;}return a;}
vec3 night(vec3 v,float m){float y=max(v.y,0.);
 vec3 c=mix(uHor,uZen,1.-exp(-y*3.6))+uGlow*(.55*pow(m,5.)*exp(-y*2.2)+.35*pow(m,48.)+1.6*pow(m,700.));
 if(v.y>.015){vec2 p=v.xz/(v.y+.10)*1.35+uDrift*.004;float d=fbm(p*1.2);float cov=smoothstep(.62-uCloud*.32,.86-uCloud*.22,d);
  float l=fbm(p*1.2+normalize(uSun.xz+1e-4)*.16);float lit=clamp((d-l)*3.2+.55,0.,1.);
  vec3 cc=mix(mix(uZen,uHor,.62)*.85,uSunCol*1.12+uHor*.22,lit*.8+.12*pow(m,3.))+uGlow*pow(m,7.)*1.3*(1.-cov*.6);
  float ci=smoothstep(.45,.8,fbm(p*vec2(.35,1.7)+31.))*.28;c=mix(c,uHor*1.12+uGlow*pow(m,4.)*.5,ci*smoothstep(.02,.3,v.y));
  c=mix(c,cc,cov*smoothstep(.015,.16,v.y)*.92);
  // stars, the Milky Way and slow curtains of northern light
  float cl=1.-smoothstep(.0,.25,max(c.b-uHor.b*1.2,0.));vec3 a=abs(v);vec2 q=a.y>a.x&&a.y>a.z?v.xz/a.y:a.x>a.z?v.yz/a.x+3.7:v.xy/a.z+7.1;q*=95.;vec2 id=floor(q),f=fract(q)-.5;float r=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5),r2=fract(r*917.3);
  float st=step(.90,r)*smoothstep(.16*(.5+r2),.0,length(f-(vec2(r2,fract(r2*37.))-.5)*.6))*(.25+1.6*r2*r2*r2)*(.8+.2*sin(uTime*(1.+r2*3.)+r*90.));
  float mw=exp(-pow(dot(v,normalize(vec3(.55,.42,-.72)))*3.4,2.))*fbm(v.xz*5.+v.y*3.);
  vec2 ap=v.xz/(v.y+.28);vec3 au=vec3(0.);for(int i=0;i<3;i++){float k=float(i);float w=n2(ap*vec2(2.2,1.1)+vec2(k*9.1,uTime*.012))*2.-1.;float d=ap.y*.9+ap.x*.35*(k-1.)+w*1.15-.55+k*.75;float b=exp(-d*d*22.)*smoothstep(.25,.75,n2(ap*vec2(9.,.7)+vec2(uTime*.05,k*3.)))*(.55+.45*n2(ap*vec2(26.,.5)+uTime*.09));au+=b*mix(vec3(.05,.62,.34),vec3(.24,.16,.55),smoothstep(.30,.85,v.y+.08*k));}
  c+=(st*vec3(.8,.9,1.)+mw*vec3(.030,.036,.055))*smoothstep(.02,.2,v.y)*cl*uDisc+au*.30*smoothstep(.04,.24,v.y)*(1.-uStorm)*(1.-min(uSand,1.));
  float md=dot(v,uSun);c+=uDisc*smoothstep(.99965,.99974,md)*vec3(1.5,1.6,1.75)*(.72+.5*n2(v.xz*900.));}
 return c;}
void main(){vec3 v=normalize(vDir);float m=max(dot(v,uSun),0.);vec3 h=hazeColor(v),c;
 if(uPhoto>.5){c=photo(v);if(uDisc<.5)c=min(c,vec3(3.));c=mix(c,h,exp(-max(v.y,0.)*22.));}else c=night(v,m);
 c+=uSunCol*uDisc*uPhoto*(1.-uStorm)*smoothstep(.99986,.99994,dot(v,uSunV))*30.;
 c=mix(c,h,uStorm*.92);
 if(v.y<0.)c=mix(h,uDisc<.5?uGnd:h,smoothstep(0.,-.10,v.y));
 gl_FragColor=vec4(c,1.);}`;

export class Sky {
  constructor(renderer) {
    this.u = { ...U, uDisc: { value: 1 }, uPhoto: REF.uPhoto, uSkyK: REF.uSkyK, tSky: REF.tSky, uGnd: { value: c(0, 0, 0) } }; this.pics = new Map(); this.pm = new T.PMREMGenerator(renderer);
    this.mesh = new T.Mesh(new T.SphereGeometry(1, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;gl_Position.z*=.999999;}', fragmentShader: FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.keep = matchMedia('(pointer:coarse)').matches ? 1 : 3;
  }
  // photographs are fetched when first needed; only the last few stay in memory
  async load(name) {
    if (!name) return; let p = this.pics.get(name); this.pics.delete(name); p ||= new T.TextureLoader().loadAsync(`assets/sky_${name}.jpg`).then(t => { t.wrapS = T.RepeatWrapping; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; }).catch(e => { this.pics.delete(name); throw e; });
    this.pics.set(name, p); for (const [k, q] of this.pics) { if (this.pics.size <= this.keep) break; if (k !== name && k !== this.name) { this.pics.delete(k); q.then(t => t.dispose(), () => { }); } } return p;
  }
  // show a sky; el: the height of the sun over this land, which gently bends the photograph to fit. A sun that stood very low
  // in the photograph cannot rise all the way without pulling the clouds out of shape: returns where it is seen
  async set(name, el) { const s = SKIES[name]; let e = el * 57.2958; if (s) { this.u.tSky.value = await this.load(name); e = Math.min(e, 90 * (s.el / 90) ** (1 / 1.5)); this.u.uSkyK.value = .5 * Math.log(s.el / 90) / Math.log(e / 90); } this.u.uPhoto.value = s ? 1 : 0; this.name = name; return e / 57.2958; }
  // did the light really arrive? (a driver under load can lose a drawing, and the land would stay without light from the sky)
  lit(rt) { try { const b = new Uint16Array(4); this.pm._renderer.readRenderTargetPixels(rt, rt.width >> 1, rt.height >> 1, 1, 1, b, 2); return b[0] + b[1] + b[2] > 0; } catch { return true; } }
  // light from the whole sky and from the ground, for every surface
  light(scene, ground) { this.u.uGnd.value.copy(ground); this.u.uDisc.value = 0; const es = new T.Scene(), p = this.mesh.parent; es.add(this.mesh); let rt; for (let i = 0; i < 3; i++) { rt?.dispose(); rt = this.pm.fromScene(es, 0, .1, 100); if (this.lit(rt)) break; } this.rt?.dispose(); this.rt = rt; scene.environment = rt.texture; p?.add(this.mesh); this.u.uDisc.value = 1; }
}
