import * as THREE from 'three';
import {G,U,setup,bakeTextures,Sky,makeCSM,retuneCSM,TIMES,tickShadows} from './gfx.js';
import {Track} from './track.js';
import {World} from './world.js';
import {Forest,Grass} from './flora.js';
import {loadCar,CarView,headMat,setEnv,carMats,setPools,setBeams,cabin} from './car.js';
import {Vehicle,SPECS,collide,REDLINE} from './physics.js';
import {dashV} from './dash.js';
import {Driver} from './ai.js';
import {Post} from './post.js';
import {Mirror,MU,tagMirror} from './mirror.js';
import {Particles,Skids} from './fx.js';
import {DriftScore,ZoneMarks,findZones} from './drift.js';
import {Weather,WEATHER} from './weather.js';
import {Sound} from './audio.js';
import {clamp,lerp,damp,wrapPi,fmtTime} from './util.js';
const $=i=>document.getElementById(i),P=new URLSearchParams(location.search);
const QUAL={
  low:{name:'נמוכה',rain:1800,cover:.12,taa:0,vol:0,fan:[-1,8,90],ssr:12,px:1.0,ss:1,probeS:128,smoke:0.35,msaa:0,shadow:1024,cascades:2,shadowFar:120,tex:512,aniso:4,sky:1024,grass:.2,grassFar:34,trees:.4,carNear:9,treeNear:55,treeHi:0,crowd:.35,terr:12,terrChunk:25,probe:0,ao:true,aoN:[1,3],mb:.20,mbN:7,bloomN:5,rays:0},
  medium:{name:'בינונית',rain:3500,cover:.3,taa:1,vol:12,fan:[4,16,130],ssr:14,px:1.0,ss:1,probeS:128,smoke:0.7,msaa:0,shadow:1536,shN:[6,9],cascades:3,shadowFar:180,tex:1024,aniso:8,sky:2048,grass:.45,grassFar:60,trees:.6,carNear:16,treeNear:70,treeHi:26,crowd:.7,terr:8,terrChunk:30,probe:1,mir:.45,mirAA:0,ao:true,aoN:[1,5],mb:.28,mbN:10,bloomN:6,rays:20},
  high:{name:'גבוהה',rain:5500,cover:.5,taa:1,vol:20,fan:[9,30,180],ssr:24,px:1.5,ss:1.1,probeS:256,smoke:1,msaa:2,shadow:2048,shN:[7,13],cascades:3,shadowFar:240,tex:1024,aniso:16,sky:3072,grass:.8,grassFar:80,trees:1,treeNear:105,treeHi:42,crowd:1,terr:6,terrChunk:40,probe:1,mir:.5,mirAA:2,ao:true,aoN:[2,5],mb:.32,mbN:13,bloomN:6,rays:32},
  ultra:{name:'אולטרה',rain:8000,cover:.7,taa:1,vol:32,fan:[18,50,260],ssr:36,px:2.0,ss:1.5,probeS:256,smoke:1.4,msaa:4,shadow:4096,shN:[10,20],cascades:3,shadowFar:320,tex:2048,aniso:16,sky:4096,grass:1.25,grassFar:100,trees:1.4,treeNear:150,treeHi:60,crowd:1,terr:6,terrChunk:40,probe:2,mir:.55,mirAA:4,ao:true,aoN:[3,6],mb:.36,mbN:18,bloomN:7,rays:48}};
const store={get(k,d){try{return JSON.parse(localStorage.getItem('rgp_'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('rgp_'+k,JSON.stringify(v))}catch{}}};
const opt=Object.assign({car:'gt',paint:0,time:'dusk',wx:'rain',laps:2,diff:1,qual:null,help:1,vol:.8,mute:false},(o=>o.wx?o:{...o,time:'dusk'})(store.get('opt',{})));for(const k of ['car','time','qual','wx'])if(P.get(k))opt[k]=P.get(k);
const PAINTS=[['אדום קרמין',0xa80812,0x0c0d10],['כחול ים',0x06408a,0xe9e6dc],['לבן פנינה',0xdedcd4,0x0c0d10],['שחור לילה',0x0c0d10,0xb80a14],['כתום שקיעה',0xd23c04,0x0c0d10],['ירוק מרוץ',0x07401f,0xe9d9a0],['כסף',0x8b9197,0x0b2a55]];
const DIFF=[['קל',.80,.30],['בינוני',.95,.50],['קשה',1.12,.85]];
const NAMES=['מוראלי','לינדקוויסט','אורן','טנאקה','דובואה'];
const RC=[[0x0a56a4,0xf2c418,1],[0xd2cfc6,0x0b2a6a,1],[0xe0a80c,0x0c0d10,2],[0x0b6a3a,0xe9e6dc,1],[0xc8480a,0x14161a,3],[0x6fd3dc,0x14161a,1],[0x6a1044,0xf2efe6,2]];
if(!(opt.laps>=1&&opt.laps<=3))opt.laps=2;if(!TIMES[opt.time])opt.time='dusk';if(!WEATHER[opt.wx])opt.wx='clear';
const S={mode:'load',cam:0,back:false,time:0,cut:true,flash:0,fps:60,scale:1,exp:1};let track,world,forest,grass,sky,post,parts,skids,marks,zones,wx,snd=new Sound(),cars=[],me,probe,mir,spot,renderer,scene,camera,playerView,wingView={};
const tickFrame=()=>new Promise(r=>P.has('fast')?setTimeout(r,0):requestAnimationFrame(()=>r()));
async function prog(f,t){$('bar').firstElementChild.style.width=(f*100).toFixed(1)+'%';if(t)$('lt').textContent=t;await tickFrame()}

function pickQuality(){if(QUAL[opt.qual])return opt.qual;const mob=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);let n='';try{const gl=renderer.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info');n=e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):''}catch{}if(mob)return'low';if(/SwiftShader|llvmpipe|Software/i.test(n))return'low';if(/RTX|RX [67]\d{3}|Apple M\d (Pro|Max|Ultra)|Apple M[2-9]/i.test(n))return'high';if(/Intel/i.test(n)&&!/Arc/i.test(n))return'low';return'medium'}

const quality=n=>({...QUAL[n],...(P.has('sm')?{shadow:+P.get('sh')||1024,tex:+P.get('tx')||512,sky:1024,ss:1,probeS:128}:{})});
function envCars(){setEnv([...carMats(),...cars.map(c=>c.view.paint)],sky.carEnv.texture,sky.carK)}
function makeMirror(){mir?.dispose();mir=G.q.mir?new Mirror():null;tagMirror(scene);for(const c of cars){c.mn=true;c.ml=[];c.view.root.traverse(o=>{if(o.isMesh&&o.layers.isEnabled(1)&&(o.material.customProgramCacheKey?.()||'')!=='emis')c.ml.push(o)})}}
function makeProbe(){if(probe){envCars();probe.rt.dispose();probe.out?.dispose();probe=null}if(!G.q.probe)return;const rt=new THREE.WebGLCubeRenderTarget(G.q.probeS,{type:THREE.HalfFloatType,generateMipmaps:false});const cc=new THREE.CubeCamera(.6,2500,rt);cc.coordinateSystem=renderer.coordinateSystem;cc.updateCoordinateSystem();probe={rt,cc,f:0,out:null}}
// Switches quality in place: only what differs between the two levels is rebuilt, the race state is untouched.
async function setQuality(n){if(S.busy||n===S.qn)return;const a=G.q,b=quality(n),H=(x,z,q)=>track.height(x,z,q),diff=(...k)=>k.some(x=>a[x]!==b[x]);lock(true);
  try{await tickFrame();G.q=b;S.qn=n;opt.qual=n;store.set('opt',opt);
    if(diff('tex','aniso')){bakeTextures();await tickFrame()}
    if(diff('shadow','cascades','shadowFar'))retuneCSM(b);
    if(diff('terr','terrChunk')){world.terrain(H,true);await tickFrame()}
    if(diff('trees','cover')){const old=forest;forest=new Forest(track,H,world.tex);old.dispose();await tickFrame()}
    if(diff('grass','grassFar')){grass.dispose();grass=new Grass(track);await tickFrame()}
    world.setCrowd();makeProbe();makeMirror();if(diff('sky'))await setTime(opt.time,tickFrame);
    post.dispose();post=new Post();S.scale=1;S.up=0;S.lod=0;TR.n=0;fast=0;
    resize();await warm(tickFrame)}
  catch(e){console.error(e)}
  lock(false);resize();frame(1/60)}
function lock(on){S.busy=on;for(const i of['menu','pause'])$(i).inert=on;$('busy').hidden=!on}
// Shaders depend on the target they draw to, and buffers upload on first draw. Do both here, with everything visible, so nothing is built mid-race.
async function warm(tick){const on=[];scene.traverse(o=>{if(!o.isLight&&!o.isCamera){on.push([o,o.visible,o.frustumCulled,o.count]);o.visible=true;o.frustumCulled=false;if(o.isInstancedMesh)o.count=Math.max(o.count,1)}});const roots=cars.map(c=>[c.view.root,c.view.root.visible]);for(const c of cars)c.view.root.visible=true;camera.updateMatrixWorld();G.csm.update();
  try{renderer.setRenderTarget(post.S);if(renderer.compileAsync&&!P.has('fast'))await Promise.race([renderer.compileAsync(scene,camera),new Promise(r=>setTimeout(r,20000))]);if(tick)await tick();for(const l of G.csm.lights)l.shadow.needsUpdate=true;if(probe){renderer.setRenderTarget(null);updateProbe(true)}renderer.setRenderTarget(post.S);renderer.render(scene,camera);post.prime();
    // one particle of each kind in front of the camera, and rain, petals and dust whatever the weather
    const lv=G.late.children.map(o=>[o,o.visible]),f=camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(9).add(camera.position);for(const k of[0,.5,1,2,3,3.3,3.6,4,5])parts.emit(k,f.x,f.y,f.z,0,1,0,.2,0,1,1);parts.update(.01);tickShadows();for(const[o]of lv)o.visible=true;renderer.setRenderTarget(post.B);renderer.render(G.late,camera);for(const[o,v]of lv)o.visible=v;parts.clear()}
  catch(e){console.warn(e)}finally{renderer.setRenderTarget(null);for(const[o,v,f,n]of on){o.visible=v;o.frustumCulled=f;if(o.isInstancedMesh)o.count=n}for(const[o,v]of roots)o.visible=v;S.cut=true}
  // a quick look from points around the lap, for shaders that depend on which detail level is showing
  if(P.has('nw'))return;
  try{const p0=camera.position.clone(),q0=camera.quaternion.clone();for(let k=0;k<10;k++){const i=Math.floor(k*track.n/10),j=track.w(i+12);camera.position.set(track.px[i],track.surfY(i,0)+2.2,track.pz[i]);camera.lookAt(track.px[j],track.surfY(j,0)+1,track.pz[j]);camera.updateMatrixWorld();forest.update(camera);grass.update(camera);world.look(camera.position);G.csm.update();for(const l of G.csm.lights)l.shadow.needsUpdate=true;renderer.setRenderTarget(post.S);renderer.render(scene,camera);if(tick&&k%3===2)await tick()}camera.position.copy(p0);camera.quaternion.copy(q0);camera.updateMatrixWorld()}catch(e){console.warn(e)}finally{renderer.setRenderTarget(null)}}
async function boot(){
  try{renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:false,powerPreference:'high-performance',stencil:false,depth:false})}catch(e){$('lt').textContent='הדפדפן או כרטיס המסך לא תומכים ב-WebGL2, שנדרש למשחק.';return}
  G.renderer=renderer;S.qn=pickQuality();G.q=quality(S.qn);
  renderer.toneMapping=THREE.NoToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.info.autoReset=false;
  scene=G.scene=new THREE.Scene();G.late=new THREE.Scene();scene.matrixWorldAutoUpdate=true;camera=G.camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.12,9000);
  await prog(.03,'מודד את המסלול');track=new Track();G.csm=makeCSM(G.q);
  await prog(.08,'יוצר אספלט, דשא וסלע');const tex=bakeTextures();
  await prog(.14,'מודל המכונית');await loadCar();
  await prog(.36,'מפסל גבעות וחוף');const H=(x,z,q)=>track.height(x,z,q);world=new World(track,tex);
  await prog(.40,'שותל יער');forest=new Forest(track,H,tex);
  await prog(.52);world.terrain(H);await prog(.60,'סולל את הכביש');world.road();world.barriers();world.sea();await prog(.66,'בונה יציעים');world.props(H);grass=new Grass(track);
  skids=new Skids();parts=new Particles(P.has('sm')?500:1500);zones=findZones(track);marks=new ZoneMarks(track,zones);wx=new Weather(track);
  spot=new THREE.SpotLight(0xe6efff,0,130,.50,.75,1.3);spot.position.set(0,.68,2.2);spot.target.position.set(0,-.9,24);
  buildCars();
  sky=new Sky();parts.bake(sky.n3);await prog(.72,'מחשב אטמוספירה ועננים');await setTime(opt.time,f=>prog(.72+.2*f));
  post=new Post();makeProbe();makeMirror();
  await prog(.94,'מכין שיידרים');resize();menu();S.last=performance.now();
  await warm(tickFrame);frame(1/60);
  await prog(1);if(P.has('test')){window.GAME={sky:()=>sky,parts:()=>parts,wx:()=>wx,probe:()=>probe,mir:()=>mir,zones:()=>zones,DriftScore,forest:()=>forest,scene:()=>scene,S,G,U,opt,track,cars:()=>cars,camera,step:sim,frame,start,menu,setTime,setQuality,rescale,quality:()=>G.q,renderer,THREE,world,post:()=>post,me:()=>me};$('load').hidden=true;window.READY=true;return}
  requestAnimationFrame(loop);setTimeout(()=>{$('load').style.opacity=0;setTimeout(()=>$('load').hidden=true,700)},150)}

function buildCars(){const specK=['gt','corsa','veloce','gt','corsa','veloce','gt'];cars=[];const pv=mkHero();me={v:new Vehicle(track,SPECS[opt.car]),view:pv,name:'אתה',me:true};cars.push(me);
  NAMES.forEach((n,i)=>{const v=new Vehicle(track,SPECS[specK[i]]);const [c,c2,l]=RC[i];const view=new CarView({color:c,c2,liv:l,num:[7,16,23,31,44,58,77][i]});cars.push({v,view,name:n,ai:new Driver(v,.95,i+1),color:c})});cars.forEach((c,i)=>{c.id=i;c.sc=new DriftScore()})}
function mkHero(){const view=new CarView({hero:true,color:PAINTS[opt.paint][1],c2:PAINTS[opt.paint][2],liv:3,num:1});view.body.add(spot,spot.target);return view}
function applyCar(){me.v.spec=SPECS[opt.car];me.view.setPaint(PAINTS[opt.paint][1],PAINTS[opt.paint][2]);me.color=PAINTS[opt.paint][1]}
async function setTime(id,tick){const t=await sky.set(id,tick,opt.wx);S.exp=t.exp;dashV.k.value=.9/t.exp;wx.set(opt.wx,t);world.weather(opt.wx);const n=t.head;world.night(Math.min(1,t.lamp/7),t.exp);marks.k.value=t.gain?1.1:.75;spot.intensity=n?(t.gain?620:420):0;headMat().emissiveIntensity=n?26:7;for(const c of cars)c.view.night=n;setPools(t.gain?1:n?.45:0);setBeams(n?(opt.wx==='fog'?.34:opt.wx==='rain'?.20:.05)*(t.gain?.6:1.3):0);if(probe)probe.out=null;envCars();S.cut=true;G.csm.updateFrustums()}
function grid(){cars.forEach((c,i)=>{const slot=c.me?cars.length-1:i-1;const d=slot%2===0?2.6:-2.6;c.v.reset(track.start,0);const s=track.start*track.ds-9-slot*8+.1;c.v.reset(Math.round(s/track.ds),d);c.prog=-9-slot*8;c.lastS=c.v.loc.s;c.laps=[];c.lapT=0;c.fin=null;c.best=null;c.maxLap=0;c.sc.reset();if(c.ai){c.sc.k=DIFF[opt.diff][2];c.ai.skill=DIFF[opt.diff][1]*(1+.02*(2-slot));c.ai.stuck=0;c.ai.next=c.ai.t=0}});rank();skids.clear();parts.clear()}
function menu(){me.sc.k=1;S.mode='menu';S.t=0;$('menu').hidden=false;$('hud').hidden=true;$('res').hidden=true;$('pause').hidden=true;$('touch').hidden=true;grid();me.v.reset(track.start-14,0);world.setLights(0);S.cut=true;S.cineT=0;me.ai=null}
function start(){snd.init();me.ai=null;pop('');applyCar();grid();S.mode='count';S.t=0;S.time=0;S.paused=false;S.lit=0;$('menu').hidden=true;$('res').hidden=true;$('pause').hidden=true;$('hud').hidden=false;$('touch').hidden=!S.touch;document.body.classList.toggle('touch',!!S.touch);S.cut=true;S.go=5.2+Math.random()*1.2;store.set('opt',opt);msg('');buildBoard()}
let msgT=0;function msg(t,d=0,sub){$('msg').textContent=t;$('sub').textContent=sub||'';msgT=d}

// ---------- input
const K={};addEventListener('keydown',e=>{if(/^(Arrow|Space)/.test(e.code)&&S.mode!=='menu'&&!S.paused&&$('res').hidden)e.preventDefault();if(e.repeat)return;K[e.code]=1;S.kb=1;
  if(S.mode==='race'||S.mode==='count'){if(e.code==='KeyC')nextCam();if(e.code==='KeyR')respawn(me);if(e.code==='Escape'||e.code==='KeyP')pause(!S.paused);if(e.code==='KeyQ'||e.code==='KeyE'){me.v.auto=false;S.man=4;if(me.v.setGear(me.v.gear+(e.code==='KeyE'?1:-1)))snd.shift()}}
  if(e.code==='KeyM')sound({mute:!opt.mute})});
// one place for the sound switch and the volume: every button and slider shows the same state
function sound(o){Object.assign(opt,o);if(!(opt.vol>=0&&opt.vol<=1))opt.vol=.8;if(o&&!opt.mute&&!opt.vol)opt.vol=.8;snd.vol=opt.mute?0:opt.vol;for(const b of document.querySelectorAll('[data-snd]')){b.setAttribute('aria-pressed',!opt.mute);b.title=opt.mute?'להפעיל את הצליל':'לכבות את הצליל'}for(const id of['vol','vol2']){const i=$(id),v=opt.mute?0:Math.round(opt.vol*100);i.value=v;i.nextElementSibling.textContent=v+'%'}if(o)store.set('opt',opt)}
addEventListener('keyup',e=>K[e.code]=0);addEventListener('blur',()=>{for(const k in K)K[k]=0;if(S.mode==='race'&&!P.has('test'))pause(true)});
const T={};for(const [id,k] of [['tl','l'],['tr','r'],['tg','g'],['tb','b'],['th','h']]){const b=$(id),on=v=>e=>{e.preventDefault();T[k]=v;b.classList.toggle('on',!!v)};b.addEventListener('pointerdown',on(1));for(const x of ['pointerup','pointercancel','pointerleave'])b.addEventListener(x,on(0))}
S.touch=matchMedia('(pointer:coarse)').matches&&!matchMedia('(any-pointer:fine)').matches;
function nextCam(){S.cam=(S.cam+1)%4;S.cut=true}
let padPrev=[];function input(dt){const I=me.inp??={steer:0,throttle:0,brake:0,hand:false,tc:1,abs:1,assist:1,canReverse:true,st:0};let s=(K.ArrowLeft||K.KeyA||T.l?1:0)-(K.ArrowRight||K.KeyD||T.r?1:0),t=K.ArrowUp||K.KeyW||T.g?1:0,b=K.ArrowDown||K.KeyS||T.b?1:0,h=!!(K.Space||T.h);
  const rate=s===0?7:(Math.sign(s)!==Math.sign(I.st)?9:lerp(5,2.9,clamp(me.v.speed/60,0,1)));I.st+=clamp(s-I.st,-rate*dt,rate*dt);let st=I.st;
  let gp=null;try{gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.connected)}catch{}if(gp){const x=gp.axes[0]||0,a=Math.abs(x);if(a>.08)st=-Math.sign(x)*Math.pow((a-.08)/.92,1.5);t=Math.max(t,gp.buttons[7]?.value||0);b=Math.max(b,gp.buttons[6]?.value||0);h=h||gp.buttons[0]?.pressed;const p=gp.buttons.map(x=>x.pressed),hit=i=>p[i]&&!padPrev[i];if(hit(3))nextCam();if(hit(1))respawn(me);if(hit(9))pause(!S.paused);if(hit(5)||hit(4)){me.v.auto=false;S.man=4;me.v.setGear(me.v.gear+(p[5]?1:-1))}padPrev=p;S.back=!!K.KeyB||p[2]}else S.back=!!K.KeyB;
  I.steer=st;I.throttle=t;I.brake=b;I.hand=h;const A=opt.help;I.tc=A>0?1:0;I.abs=A>0?1:0;I.assist=[.6,1,1.5][A];if(S.man>0&&(S.man-=dt)<=0)me.v.auto=true;
  if(A===2&&me.v.speed>12&&me.v.sl<.2&&!h){const j=track.w((me.v.loc.i+Math.round(me.v.speed*.2/track.ds))%track.n),ov=me.v.speed-track.vopt[j]*1.12;if(ov>0){I.throttle=Math.min(I.throttle,clamp(1-ov*.3,0,1));if(ov>2)I.brake=Math.max(I.brake,clamp(ov*.12,0,.9))}}return I}
function pause(p){if(S.busy||S.mode!=='race'&&S.mode!=='count')return;S.paused=p;$('pause').hidden=!p}
function respawn(c){c.sc.chain=0;c.sc.mult=1;const L=c.v.loc,i=L.i;c.v.reset(i,clamp(track.line[i],-3,3),c.me?8:12);c.v.gear=2;if(c.me){S.flash=1;S.cut=true}c.lastS=c.v.loc.s;if(c.ai)c.ai.stuck=0}

// ---------- race logic
const LTH=()=>track.length;
const pts=c=>c.sc.total+c.sc.chain*c.sc.mult;
function rank(){S.order=[...cars].sort((a,b)=>pts(b)-pts(a)||a.id-b.id);S.order.forEach((c,i)=>c.pos=i+1)}
function sim(dt){
  if(S.paused)return;S.t+=dt;
  if(S.mode==='menu')return;
  const racing=S.mode==='race'||S.mode==='done';
  if(S.mode==='count'){const n=clamp(Math.floor(S.t-.6),0,5);if(n!==S.lit){S.lit=n;world.setLights(n);if(n)snd.beep(520,.16)}if(S.t>S.go){S.mode='race';S.time=0;world.setLights(0,true);snd.beep(1040,.6);msg('צא!',1.1)}}
  if(racing)S.time+=dt;
  for(const c of cars){let I;if(c.me&&S.mode!=='done'){I=input(dt);if(S.mode==='count')I={...I,brake:1,throttle:0,canReverse:false}}else{if(c.me&&!c.ai)c.ai=new Driver(c.v,.9,3);I=S.mode==='count'||(!c.me&&S.time<.08+(c.id*7%5)*.05)?c.ai.hold():c.ai.update(dt,cars.map(q=>q.v));if(c.ai.stuck>3.5&&racing)respawn(c)}
    c.v.draft=0;for(const o of cars){if(o===c)continue;let ds=o.v.loc.s-c.v.loc.s;if(ds<-LTH()/2)ds+=LTH();if(ds>3&&ds<26&&Math.abs(o.v.loc.d-c.v.loc.d)<1.6)c.v.draft=Math.max(c.v.draft,1-ds/26)}
    const g=c.v.gear;const h0=c.v.hit;if(S.mode==='count'){const r=c.v.rpm;c.v.step(dt,I);if(c.me){const t=(K.ArrowUp||K.KeyW||T.g)?1:0;c.v.rpm=damp(r,t?6800+Math.sin(S.t*31)*350:1100,6,dt);c.v.thr=t}}else c.v.step(dt,I);
    if(c.v.gear!==g&&g>0&&S.mode==='race'&&c.v.speed>8){const a=c.v.yaw,n=c.v.gear<g?5:3;const vx=Math.sin(a)*c.v.vx+Math.cos(a)*c.v.vy,vz=Math.cos(a)*c.v.vx-Math.sin(a)*c.v.vy;for(let q=0;q<n;q++){const o=q%2?.14:-.14,l=2.36;parts.emit(4,c.v.x-Math.sin(a)*l+Math.cos(a)*o,c.v.y+.50,c.v.z-Math.cos(a)*l-Math.sin(a)*o,vx,.05,vz,.13+Math.random()*.05,.05,.05+Math.random()*.06,1)}}
    if(c.me){if(c.v.gear!==g){snd.shift();if(c.v.gear<g&&g>2)snd.pop()}if(c.v.hit>.2&&h0<=.05){snd.hit(c.v.hitImp);S.shake=Math.min(1,c.v.hitImp*.12)}}
    if(c.v.hit>.2&&c.v.speed>6)sparks(c.v,c.v.loc.d>0?1:-1,6)}
  if(racing){const vs=cars.map(c=>c.v);for(const c of cars){if(c.fin)continue;const e=c.sc.update(dt,c.v,zones,vs);if(!e)continue;if(e[0]==='zone')marks.hit(c.sc.z);if(!c.me)continue;
      if(e[0]==='zone'){pop('קליפינג! +'+e[1],1);snd.beep(880,.12);setTimeout(()=>snd.beep(1320,.16),70)}else if(e[0]==='bank'){pop('\u200e+'+fmtN(e[1])+(e[1]>9000?' · מטורף!':e[1]>4500?' · מצוין!':e[1]>1800?' · יפה!':''),1);snd.beep(e[1]>4500?990:740,.22)}else{pop('הדריפט אבד',2);snd.burst(300,.3,.3,'lowpass',90)}}}
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)collide(cars[i].v,cars[j].v,(k,x,z)=>{if((i===0||j===0)&&k>.8&&!(S.cd>S.t)){S.cd=S.t+.25;snd.hit(k);S.shake=Math.min(1,k*.1)}if(k>2)for(let q=0;q<14;q++)parts.emit(2,x,cars[i].v.y+.5,z,(Math.random()-.5)*8+Math.sin(cars[i].v.yaw)*cars[i].v.vx*.7,2+Math.random()*3,(Math.random()-.5)*8+Math.cos(cars[i].v.yaw)*cars[i].v.vx*.7,.007+Math.random()*.006,0,.3+Math.random()*.5,1,cars[i].v.y)});
  if(racing)for(const c of cars){let d=c.v.loc.s-c.lastS;if(d<-LTH()/2)d+=LTH();else if(d>LTH()/2)d-=LTH();c.lastS=c.v.loc.s;const p0=c.prog;c.prog+=d;if(!c.fin)c.lapT+=dt;const l=Math.floor(c.prog/LTH());if(!c.fin&&l>c.maxLap||(l===0&&p0<0&&c.prog>=0&&!c.started)){if(l===0){c.started=true}else{c.maxLap=l;c.laps.push(c.lapT);const bst=c.best==null||c.lapT<c.best;if(bst)c.best=c.lapT;if(c.me&&!c.fin&&l<opt.laps)msg(l===opt.laps-1?'הקפה אחרונה':'',2);c.lapT=0}
        if(l>=opt.laps&&!c.fin){c.fin=S.time;c.sc.bank();if(c.me){rank();finish()}}}}
  if(racing)rank();effects(dt);
  if(S.mode==='race'&&me.v.speed>6&&Math.abs(wrapPi(me.v.yaw-me.v.loc.yaw))>2&&me.v.vx>3)msg('',.3,'כיוון הפוך');
  if(msgT>0&&(msgT-=dt)<=0)msg('')}
function sparks(v,s,n){const a=v.yaw,x=v.x+Math.cos(a)*s*1.05,z=v.z-Math.sin(a)*s*1.05;for(let i=0;i<n;i++)parts.emit(2,x+Math.sin(a)*(Math.random()*3-1),v.y+.35+Math.random()*.4,z+Math.cos(a)*(Math.random()*3-1),Math.sin(a)*v.vx*.75+(Math.random()-.5)*5,1+Math.random()*3.5,Math.cos(a)*v.vx*.75+(Math.random()-.5)*5,.006+Math.random()*.007,0,.3+Math.random()*.6,1,v.y)}
const fmtN=n=>Math.round(n).toLocaleString('en-US');let popT=0;function pop(t,k){const e=$('pop');e.textContent=t;e.className=k===2?'bad':'';popT=t?1.5:0;if(t&&e.animate)e.animate([{transform:'scale(1.35)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:160,easing:'ease-out'})}
let ea=0;function effects(dt){ea+=dt;const em=ea>1/45;if(em)ea=0;for(const c of cars){const v=c.v;if(c!==me&&Math.hypot(v.x-camera.position.x,v.z-camera.position.z)>130)continue;const s=Math.sin(v.yaw),k=Math.cos(v.yaw),L=v.loc,off=L.surf>=2;parts.at=L.s;const sl=clamp((v.slipR-.13)*6,0,1)*clamp(v.speed/8,0,1),lk=v.brk>.9&&v.speed>12?.35:0,sp=clamp(v.spinup*2,0,1);const sf=clamp((v.slipF-.15)*5,0,1)*clamp(v.speed/8,0,1);
    [[.85,1.36],[-.85,1.36],[.82,-1.34],[-.82,-1.34]].forEach(([l,f],w)=>{const x=v.x+s*f+k*l,z=v.z+k*f-s*l;const a=Math.max(w>1?Math.max(sl,sp):sf,lk);if(w>1||a>.05||skids.last[c.id*4+w]){const d=L.d+(l*(k*track.tz[L.i]+s*track.tx[L.i]));const y=track.surfY(L.i,d)+(v.y-track.surfY(L.i,L.d))*.5+.02;skids.add(c.id*4+w,x,y,z,k,-s,off?0:a*(U.uRain.value?.26:.66))}
      if(em&&w>1){const q=Math.max(sl,sp);if(!off&&q>.25&&Math.random()<G.q.smoke*(c.me?1:.55)*(U.uRain.value?.6:1)){const wx=s*v.vx+k*v.vy,wz=k*v.vx-s*v.vy;parts.emit(0,x,v.y+.25,z,wx*.36+(Math.random()-.5)*2.4,.6+Math.random()*1.1,wz*.36+(Math.random()-.5)*2.4,.45,2.6+Math.random()*2.4,1.5+Math.random()*1.5,q*(.26+.20*clamp(v.sl,0,1)))}if(!off&&U.uRain.value&&v.speed>9&&Math.random()<.55*Math.min(1,G.q.smoke+.3))parts.emit(.5,x,v.y+.1,z,(s*v.vx+k*v.vy)*.35+(Math.random()-.5)*1.6,1.3+Math.random()*1.9,(k*v.vx-s*v.vy)*.35+(Math.random()-.5)*1.6,.25,1.7+Math.random()*1.3,.6+Math.random()*.5,clamp(v.speed/36,.15,1)*.46);const R=Math.random,fx=s*v.vx+k*v.vy,fz=k*v.vx-s*v.vy;if(!off&&U.uRain.value&&v.speed>7)for(let j=0;j<2;j++)if(R()<G.q.smoke)parts.emit(5,x+(R()-.5)*.3,v.y+.05,z+(R()-.5)*.3,fx*.55+(R()-.5)*3.2,1.2+R()*2.8,fz*.55+(R()-.5)*3.2,.005+R()*.007,0,.3+R()*.4,.40,v.y);if(!off&&q>.5&&R()<.16)parts.emit(3.6,x,v.y+.05,z,fx*.6+(R()-.5)*2.5,.6+R()*1.8,fz*.6+(R()-.5)*2.5,.008+R()*.010,0,.5+R()*.4,1,v.y);if(off&&v.speed>6)for(let j=0;j<2;j++)if(R()<.75)parts.emit(L.surf===3?3:3.3,x+(R()-.5)*.3,v.y+.05,z+(R()-.5)*.3,fx*.5+(R()-.5)*3.4,1.2+R()*3.2,fz*.5+(R()-.5)*3.4,.009+R()*R()*.030,0,.6+R()*.6,1,v.y);if(off&&v.speed>7)parts.emit(1,x,v.y+.12,z,v.vx*s*.35+(Math.random()-.5)*2,.9+Math.random()*1.3,v.vx*k*.35+(Math.random()-.5)*2,.35,2.8,1+Math.random()*.9,L.surf===3?.55:.26)}})}}
function finish(){S.mode='done';S.t=0;S.cineT=0;const p=me.pos;msg(p===1?'ניצחון!':'מקום '+p,3.4,fmtN(me.sc.total)+' נקודות');pop('');const key='drift_'+opt.car+'_'+opt.laps,rec=store.get(key,0);S.rec=me.sc.total>rec;if(S.rec)store.set(key,me.sc.total);setTimeout(()=>{if(S.mode==='done')results()},P.has('test')?0:3600)}
// rivals still on track are credited at the rate they scored so far
function results(){const full=opt.laps*LTH(),end=c=>c.fin?c.sc.total:Math.round(pts(c)*full/Math.max(full*.3,c.prog));const rows=cars.map(c=>[c,end(c)]).sort((a,b)=>b[1]-a[1]);const p=rows.findIndex(r=>r[0].me)+1;$('hud').hidden=true;$('touch').hidden=true;$('res').hidden=false;$('rt').textContent=p===1?'ניצחת בתחרות הדריפט':'סיימת במקום '+p;$('rs').textContent=S.rec?'שיא אישי חדש עם המכונית הזו.':'השיא שלך עם המכונית הזו: '+fmtN(store.get('drift_'+opt.car+'_'+opt.laps,0));
  const tb=$('rtab'),line=(cells,cls,tag='td')=>{const r=document.createElement('tr');if(cls)r.className=cls;for(const x of cells){const d=document.createElement(tag);d.textContent=x;r.append(d)}return r};tb.replaceChildren(line(['','נהג','ניקוד','הדריפט הטוב ביותר'],'','th'),...rows.map(([c,t],i)=>line([i+1,c.name,fmtN(t),fmtN(c.sc.best)],c.me?'me':'')))}

// ---------- cameras
const cp=new THREE.Vector3(),ct=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),tv=new THREE.Vector3();let cYaw=0,cY=0,shx=0;
function cam(dt){const v=me.v,V=me.view,M=V.M;S.shake=damp(S.shake||0,0,5,dt);let fov=50;const menuM=S.mode==='menu';
  if(menuM||(S.mode==='done'&&S.t>3)||S.cine){S.cineT=(S.cineT||0)+dt;const t=S.cineT,a=menuM?(S.orbit??(2.55+Math.sin(t*.09)*.95)):V.yaw+Math.sin(t*.12)*2.4,tall=menuM&&innerWidth<=760&&innerHeight>innerWidth,r=tall?10.5:menuM?7.4+Math.sin(t*.13)*.5:8,h=menuM?1.15+.45*Math.sin(t*.11+1):1.7;const yw=menuM?V.yaw:0;cp.set(V.pos.x+Math.sin(yw+a)*r,V.pos.y+h,V.pos.z+Math.cos(yw+a)*r);const L=track.nearest(cp.x,cp.z);cp.y=Math.max(cp.y,track.surfY(L.i,L.d)+.45);ct.copy(V.pos);ct.y+=.55;if(menuM&&innerWidth>820){tv.set(Math.cos(yw+a),0,-Math.sin(yw+a));ct.addScaledVector(tv,1.35)}if(tall)ct.y-=3.5;fov=tall?54:menuM?38:42;camera.position.copy(cp);camera.lookAt(ct)}
  else{const b=S.back?-1:1,sp=v.speed;if(S.cut){cYaw=V.yaw;cY=v.y}
    if(S.cam<2){const vd=sp>6&&v.vx>0?clamp(Math.atan2(v.vy,v.vx),-1.1,1.1)*.78:0;cYaw+=wrapPi(V.yaw+vd-cYaw)*(1-Math.exp(-(7.5-2.5*v.sl)*dt));cY=damp(cY,v.y,9,dt);const D=(S.cam?9.6:7.3)+clamp(sp*.014,0,1.1)-clamp(v.ax*.02,-.35,.3)*-1,h=(S.cam?3.0:2.35);const a=S.back?V.yaw+Math.PI:cYaw;cp.set(V.pos.x-Math.sin(a)*D,cY+h,V.pos.z-Math.cos(a)*D);const L=track.nearest(cp.x,cp.z);cp.y=Math.max(cp.y,track.surfY(L.i,L.d)+.7);const la=4-1.6*v.sl;ct.set(V.pos.x+Math.sin(a)*la,cY+1.05+me.v.loc.grade*4*b,V.pos.z+Math.cos(a)*la);fov=50+clamp(sp/80,0,1)*13}
    else{const seat=S.cam===3&&!S.back,c=S.back?[0,1.42,-2.30]:seat?[.37,.912,.005]:[0,1.02,1.30],q=S.back?0:V.look*(seat?.55:.4);tv.set(...c).applyMatrix4(M);cp.copy(tv);if(seat)cp.y+=V.body.position.y;tv.set(Math.sin(q)*20,c[1]-(seat?.80:.05)-v.pitch*8*.5,c[2]+20*b*Math.cos(q)).applyMatrix4(M);ct.copy(tv);fov=58+clamp(sp/80,0,1)*10;const u=tv.setFromMatrixColumn(M,1);up.copy(u)}
    const n=U.uTime.value,k=(S.shake*.12+clamp(sp/85,0,1)**2*.007+v.rumble*.012);cp.x+=Math.sin(n*61)*k;cp.y+=Math.sin(n*73+1)*k;ct.x+=Math.sin(n*53+2)*k;camera.position.copy(cp);camera.up.copy(up);if(S.cam>1)camera.up.applyAxisAngle(tv.subVectors(ct,cp).normalize(),-v.roll*.5);camera.lookAt(ct);up.set(0,1,0);camera.up.copy(up)}
  if(Math.abs(camera.fov-fov)>.01){camera.fov=S.cut?fov:damp(camera.fov,fov,6,dt);camera.updateProjectionMatrix();G.csm.updateFrustums()}camera.updateMatrixWorld();U.uCam.value.copy(camera.position);{const dx=ct.x-cp.x,dz=ct.z-cp.z,l=Math.hypot(dx,dz)||1,inside=S.cam>1&&S.mode!=='menu';parts.mat.uniforms.uLook.value.set(dx/l,dz/l,1,inside?0:me.view.pos.distanceTo(camera.position))}}

function updateProbe(all){if(!probe)return;const p=probe,h=[me.view.root,skids.m,marks.m,...world.crowdMeshes(),...grass.chunks],vis=h.map(o=>o.visible);h.forEach(o=>o.visible=false);const sh=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;p.cc.position.copy(me.view.pos).y+=.75;p.cc.updateMatrixWorld(true);const n=all?6:1;const filt=()=>{const o=sky.pm.fromCubemap(p.rt.texture,p.out);if(!p.out){p.out=o;setEnv([me.view.paint],o.texture)}};if(!all&&p.due){p.due=false;filt()}else for(let i=0;i<n;i++){renderer.setRenderTarget(p.rt,p.f);renderer.clear();renderer.render(scene,p.cc.children[p.f]);p.f=(p.f+1)%6;if(p.f===0){if(all)filt();else p.due=true}}renderer.shadowMap.autoUpdate=sh;h.forEach((o,i)=>o.visible=vis[i]);renderer.setRenderTarget(null)}

// ---------- frame
// The road ahead as a plane, for the mirror camera. Rain, fog and damp nights only: on dry asphalt the cheaper screen-space pass is enough.
const mP=new THREE.Vector3(),mN=new THREE.Vector3(),mA=new THREE.Vector3(),mB=new THREE.Vector3();
function mirror(){const on=mir&&!(S.lod>1)&&(U.uRain.value>0||U.uWet.value>.5);MU.uMir.value=0;if(!on)return false;
  // far cars show up on the road only as their lights
  for(const c of cars){const p=c.view.pos,nr=Math.hypot(p.x-camera.position.x,p.z-camera.position.z)<(c.mn?62:54);if(nr!==c.mn){c.mn=nr;for(const o of c.ml)nr?o.layers.enable(1):o.layers.disable(1)}}
  const t=track,L=me.v.loc,v=(i,o)=>{const a=t.w((i|0)%t.n),b=t.w((a+1)%t.n),f=i-(i|0),d=clamp(L.d||0,-6,6);return o.set(lerp(t.px[a]+t.nx[a]*d,t.px[b]+t.nx[b]*d,f),lerp(t.surfY(a,d),t.surfY(b,d),f),lerp(t.pz[a]+t.nz[a]*d,t.pz[b]+t.nz[b]*d,f))};
  const i=((L.j||0)+(L.f||0))%t.n,k=t.w(i|0);v(i,mP);v((i+22/t.ds)%t.n,mA);mA.sub(mP);const sl=(t.slope[k]+t.slope[t.w((k+10)%t.n)])*.5;mB.set(t.nx[k],sl,t.nz[k]);mN.crossVectors(mA,mB).normalize();if(mN.y<0)mN.negate();mP.addScaledVector(mA,.25);
  const n=post.n||0;mir.render(scene,camera,mP,mN,G.q.taa?[((n*.7549)%1)-.5,((n*.5698)%1)-.5]:null);return MU.uMir.value>0}
function frame(dt){U.uTime.value+=dt;for(const c of cars){c.view.sync(c.v,camera,track,dt);c.view.root.visible=c.me||S.mode!=='menu'}cam(dt);const inside=S.mode!=='menu'&&S.cam>=2&&!S.back&&!(S.mode==='done'&&S.t>3);me.view.head.visible=me.view.band.visible=!inside;cabin(inside);{const v=me.v;dashV.a.value.set(v.rpm/REDLINE,v.gear<0?11:S.mode==='race'||S.mode==='done'?v.gear:10,v.speed*3.6,me.pos||1);dashV.b.value.set(v.thr,v.brk,Math.min(opt.laps,me.laps.length+1))}me.view.blob.visible=true;
  forest.update(camera);grass.update(camera);world.update(U.uTime.value);world.look(camera.position);world.scr.value=post.L.texture;wx.update(S.paused?0:dt,camera,S.cut,inside);{const u=parts.mat.uniforms,p=camera.position,V=me.view.pos,y=me.view.yaw,h=dt>0&&!S.cut&&S.pc?1/Math.max(dt,.004):0;S.pc??=p.clone();u.uCv.value.copy(p).sub(S.pc).multiplyScalar(h);if(u.uCv.value.lengthSq()>2e4)u.uCv.value.set(0,0,0);S.pc.copy(p);u.uTail.value.set(V.x-Math.sin(y)*2.3,V.y+.65,V.z-Math.cos(y)*2.3,me.v.brk>.05&&me.v.gear>=0?(sky.t.head?7:4):sky.t.head?1.3:.1)}parts.me=me.v.loc.s;parts.len=S.mode==='race'||S.mode==='count'?LTH():0;parts.update(S.paused?0:dt,camera.position);tickShadows();marks.update(dt);
renderer.info.reset();
  G.csm.update();S.fc=(S.fc||0)+1;{const every=[1,2,S.lod>1?6:4];G.csm.lights.forEach((l,i)=>{l.shadow.autoUpdate=false;if(S.cut||S.fresh||(S.fc+i)%every[i]===0)l.shadow.needsUpdate=true});S.fresh=S.cut}{if(probe){const at=probe.at??=new THREE.Vector3(1e9,0,0),far=at.distanceToSquared(me.view.pos)>900;at.copy(me.view.pos);if(!probe.out||far){renderer.setRenderTarget(null);renderer.shadowMap.needsUpdate=true;updateProbe(true)}else if(!S.paused&&!(S.lod>1)&&S.fc%(4-Math.min(2,G.q.probe+(G.q.px>1?1:0)))===0)updateProbe(false)}}
  const near=cars.filter(c=>c!==me).map(c=>[c,c.view.pos.distanceToSquared(camera.position)]).sort((a,b)=>a[1]-b[1]);
  S.flash=damp(S.flash,0,5,dt);const m=S.mode==='menu',mr=mirror();post.render(scene,camera,{mir:mr,exp:S.exp*(m?1.08:1),cut:S.cut,mb:clamp(1/60/Math.max(dt,.004),.4,1.6),cars:[me.view,...near.slice(0,3).map(x=>x[0].view)],dof:m?1:0,foc:6.5,flash:S.flash,gr:sky.t.gr,vol:sky.t.vol,lens:opt.wx==='rain'&&!inside&&!m?1:0,rays:(opt.wx==='clear'?.5:.6)*(G.q.vol?.5:1),speed:m?0:clamp(me.v.speed/85,0,1)**2});S.cut=false;
  if(!$('hud').hidden)hud();const nc=near[0];snd.update(dt,me.v,nc?{v:nc[0].v,d:Math.sqrt(nc[1])}:null,!S.paused&&!m&&S.mode!=='load',me.v.loc.i>track.start-80&&me.v.loc.i<track.start+70?1:Math.max(0,...world.fans.map(f=>1-Math.hypot(f.x-me.v.x,f.z-me.v.z)/90)),U.uRain.value,U.uWind.value)}
function resize(){const pr=Math.min(devicePixelRatio||1,G.q.px);S.w=Math.max(2,Math.round(innerWidth*pr));S.h=Math.max(2,Math.round(innerHeight*pr));renderer.setPixelRatio(1);renderer.setSize(S.w,S.h,false);rescale();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();G.csm.updateFrustums();S.cut=true}
// Adaptive resolution changes only the internal buffers. Resizing the canvas itself would clear it to black for a frame.
function rescale(){const k=S.scale*Math.max(1,G.q.ss/Math.min(devicePixelRatio||1,G.q.px));const w=Math.max(2,Math.round(S.w*k)),h=Math.max(2,Math.round(S.h*k));post.size(w,h);mir?.size(w,h)}
addEventListener('resize',()=>{if(!post||S.busy)return;resize();if(S.mode!=='load')frame(1/60)});
function loop(t){requestAnimationFrame(loop);const raw=(t-S.last)/1000;S.last=t;if(document.hidden||S.busy)return;const dt=clamp(raw,.001,.05);sim(dt);frame(dt);
  if(raw<1&&!S.paused)pace(raw);else TR.n=0}
// Frame pacing over two seconds. When it falls behind, detail goes first, in one step each, then resolution in a single jump sized to the shortfall.
const TR={a:new Float32Array(120),n:0};let fast=0;function pace(raw){TR.a[TR.n++]=raw;let sum=0;for(let i=0;i<TR.n;i++)sum+=TR.a[i];if((sum<2||TR.n<6)&&TR.n<120)return;const n=TR.n,b=Array.from(TR.a.subarray(0,n)).sort((x,y)=>x-y),avg=sum/n;TR.n=0;S.fps=1/avg;S.worst=b[n-1];if(opt.perf)$('fps').textContent=`${Math.round(S.fps)} FPS · ${Math.round(S.worst*1000)} ms max · ${post.w}×${post.h} · ${S.qn}${S.lod?' −'+S.lod:''}`;
  const steady=b[n*.92|0]-b[n*.08|0]<.004&&avg<.0215;// a 50 Hz screen running smoothly
  if(S.fps<53&&!steady){fast=0;if((S.lod||0)<2){S.lod=S.fps<38?2:(S.lod||0)+1;world.fanK=S.lod>1?.42:.65}else if(S.scale>.5){S.scale=clamp(S.scale*clamp(Math.sqrt(S.fps/60),.65,.9),.5,1);S.up=(S.up||0)+1;rescale()}}
  else if(S.fps>58.5&&S.scale<1&&(S.up||0)<2){if(++fast>8){S.scale=Math.min(1,S.scale*1.12);fast=0;rescale()}}else fast=0}

// ---------- HUD
const dg=$('dash').getContext('2d'),mg=$('map').getContext('2d'),ag=$('ang').getContext('2d');let mapBg=null;
function buildBoard(){}
let hc=0,dial=null;const layer=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));return c};
function hud(){hc++;const v=me.v,c=me.sc;if(hc%2){const g=dg;g.clearRect(0,0,540,420);const cx=300,cy=240,R=172,a0=Math.PI*.78,a1=Math.PI*1.98;const an=r=>lerp(a0,a1,r/9000);
  if(!dial||hc<400&&hc%60===1)dial=layer(540,420,g=>{g.lineCap='round';g.lineWidth=18;g.strokeStyle='rgba(27,16,32,.62)';g.beginPath();g.arc(cx,cy,R,a0,a1);g.stroke();g.strokeStyle='rgba(255,85,53,.8)';g.beginPath();g.arc(cx,cy,R,an(7700),a1);g.stroke();g.fillStyle='#fff6ec';g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=8;g.textAlign='center';g.textBaseline='middle';g.font='500 21px Rubik,sans-serif';for(let i=0;i<=9;i++){const a=an(i*1000);g.fillText(i,cx+Math.cos(a)*(R-34),cy+Math.sin(a)*(R-34))}g.font='500 22px Rubik,sans-serif';g.fillText('km/h',cx,cy+66)});
  g.drawImage(dial,0,0);const hot=v.rpm>7700;g.lineCap='round';g.lineWidth=18;g.strokeStyle=hot?'#ff4a3d':'#fff6ec';g.beginPath();g.arc(cx,cy,R,a0,an(v.rpm));g.stroke();g.fillStyle='#fff6ec';g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=8;g.textAlign='center';g.textBaseline='middle';
  g.font='italic 900 104px Rubik,sans-serif';g.fillText(Math.round(v.speed*3.6),cx+4,cy+6);g.font='italic 900 60px Rubik,sans-serif';g.fillStyle=hot?'#ff6a5d':'#ffc266';g.fillText(v.gear<0?'R':S.mode==='count'?'N':v.gear,cx,cy+122);
  const bar=(x,f,c)=>{g.fillStyle='rgba(27,16,32,.62)';g.fillRect(x,cy-20,12,170);g.fillStyle=c;g.fillRect(x,cy-20+170*(1-f),12,170*f)};bar(76,v.brk,'#ff5535');bar(96,v.thr,'#ffc266');g.shadowBlur=0}
  if(hc%4===2){if(!mapBg){const n=track.n;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<n;i+=8){x0=Math.min(x0,track.px[i]);x1=Math.max(x1,track.px[i]);z0=Math.min(z0,track.pz[i]);z1=Math.max(z1,track.pz[i])}const sc=Math.min(360/(x1-x0),300/(z1-z0)),X=x=>20+(x-x0)*sc,Y=z=>20+(z-z0)*sc;mapBg={X,Y,c:layer(400,340,g=>{g.lineJoin='round';for(const [w,c] of [[15,'rgba(27,16,32,.7)'],[7,'#fff6ec']]){g.lineWidth=w;g.strokeStyle=c;g.beginPath();for(let i=0;i<n;i+=6)g.lineTo(X(track.px[i]),Y(track.pz[i]));g.closePath();g.stroke()}
      for(const z of zones){if(!z.in)continue;g.strokeStyle='#19b4c4';g.lineWidth=7;g.beginPath();for(let i=z.i0;i<=z.i1;i++)g.lineTo(X(track.px[i]),Y(track.pz[i]));g.stroke()}
      const s=track.start;g.strokeStyle='#ff5535';g.lineWidth=5;g.beginPath();g.moveTo(X(track.px[s]-track.nx[s]*22),Y(track.pz[s]-track.nz[s]*22));g.lineTo(X(track.px[s]+track.nx[s]*22),Y(track.pz[s]+track.nz[s]*22));g.stroke()})}}
    const{X,Y}=mapBg;mg.clearRect(0,0,400,340);mg.drawImage(mapBg.c,0,0);for(let i=cars.length-1;i>=0;i--){const c=cars[i];mg.fillStyle=c.me?'#ff5535':c.css??='#'+new THREE.Color(c.color).getHexString();mg.strokeStyle=c.me?'#fff':'#111';mg.lineWidth=c.me?4:2.5;mg.beginPath();mg.arc(X(c.v.x),Y(c.v.z),c.me?10:7,0,7);mg.fill();mg.stroke()}}
  const live=c.chain>40;$('dr').classList.toggle('on',live);if(popT>0&&(popT-=1/60)<=0)$('pop').textContent='';
  if(live){$('chain').textContent=fmtN(c.chain);$('mult').textContent='×'+c.mult.toFixed(2).replace(/0$/,'');const bits=[];if(c.near)bits.push('טנדם ×1.5');const L=v.loc;if(c.on&&Math.min(L.wL-L.d,L.wR+L.d)<3.1)bits.push('צמוד לקיר ×1.35');$('bonus').textContent=bits.join(' · ')}
  if(!(hc%2)){const q=ag;q.clearRect(0,0,480,170);const cx=240,cy=330,R=262,A=x=>-Math.PI/2+x*.62;q.lineWidth=16;q.strokeStyle='rgba(27,16,32,.62)';q.beginPath();q.arc(cx,cy,R,A(-1),A(1));q.stroke();q.lineWidth=5;for(const[a,b,col]of[[-1,-.72,'#ff5535'],[-.72,-.3,'#ffc266'],[.3,.72,'#ffc266'],[.72,1,'#ff5535']]){q.strokeStyle=col;q.beginPath();q.arc(cx,cy,R,A(a),A(b));q.stroke()}
    const x=clamp(-(v.vx>2?v.beta:0)/1.2,-1,1);q.strokeStyle=c.on?'#fff':'rgba(255,255,255,.55)';q.lineWidth=18;q.beginPath();q.arc(cx,cy,R,A(Math.min(0,x)),A(Math.max(0,x)));q.stroke();q.fillStyle='#fff';q.shadowColor='rgba(0,0,0,.7)';q.shadowBlur=8;q.textAlign='center';q.font='italic 900 44px Rubik,sans-serif';q.fillText(Math.round(c.ang)+'°',cx+8,130);q.shadowBlur=0}
  if(hc%15===1){$('pos').innerHTML=`<b>${fmtN(c.total)}</b><span><em>מקום</em>${me.pos}/${cars.length}</span><span><em>הקפה</em>${clamp(Math.floor(me.prog/LTH())+1,1,opt.laps)}/${opt.laps}</span>`;
    $('board').replaceChildren(...S.order.map((c,i)=>{const r=document.createElement('div');if(c.me)r.className='me';const a=document.createElement('span'),b=document.createElement('i'),n=document.createElement('span'),t=document.createElement('span');a.textContent=i+1;b.style.background='#'+new THREE.Color(c.me?PAINTS[opt.paint][1]:c.color).getHexString();n.textContent=c.name;t.textContent=fmtN(pts(c));r.append(a,b,n,t);return r}))}}

// ---------- menu wiring
const ic=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`,CLOUD='<path d="M7 14.5a3.8 3.8 0 0 1 .4-7.5 5 5 0 0 1 9.3 1.2A3.2 3.2 0 0 1 17 14.5z"/>',ICON={clear:ic('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'),rain:ic(CLOUD+'<path d="m8 17.5-1 3M12.5 17.5l-1 3M17 17.5l-1 3"/>'),fog:ic('<path d="M4 8h12M8 12h12M4 16h9M16 16h4"/>')};
function tab(id){for(const t of['car','track','set']){const on=t===id;$('t-'+t).setAttribute('aria-selected',on);$('t-'+t).tabIndex=on?0:-1;$('p-'+t).hidden=!on}}
function seg(id,items,cur,fn){const el=$(id);const draw=c=>{el.replaceChildren(...items.map(([v,t])=>{const b=document.createElement('button');b.innerHTML=ICON[v]||'';b.append(t);b.dataset.v=v;b.setAttribute('aria-pressed',v===c);b.onclick=()=>{draw(v);fn(v)};return b}))};draw(cur)}
function wire(){const setQ=v=>setQuality(v).then(drawQ),drawQ=()=>{for(const id of['qual','qual2'])seg(id,Object.entries(QUAL).map(([k,q])=>[k,q.name]),S.qn,setQ)};drawQ();const cs=$('cars');const dc=()=>{cs.replaceChildren(...Object.entries(SPECS).map(([k,s])=>{const b=document.createElement('button');b.setAttribute('aria-pressed',k===opt.car);b.innerHTML=`<b dir="ltr">${s.name}</b><small>${s.desc}</small><div class="st"><span>זווית<i style="--w:${{gt:74,veloce:98,corsa:60}[k]}%"></i></span><span>אחיזה<i style="--w:${{gt:76,veloce:60,corsa:97}[k]}%"></i></span></div>`;b.onclick=()=>{opt.car=k;applyCar();dc();store.set('opt',opt)};return b}))};dc();
  const pt=$('paint');const dp=()=>{pt.replaceChildren(...PAINTS.map(([n,c],i)=>{const b=document.createElement('button');b.title=n;b.setAttribute('aria-label',n);b.setAttribute('aria-pressed',i===opt.paint);b.style.background='#'+new THREE.Color(c).getHexString();b.onclick=()=>{opt.paint=i;applyCar();dp();store.set('opt',opt)};return b}))};dp();
  seg('time',Object.entries(TIMES).map(([k,t])=>[k,t.name]),opt.time,async v=>{if(S.busy)return;opt.time=v;store.set('opt',opt);lock(true);await setTime(v,()=>tickFrame());lock(false);frame(1/60)});
  seg('wx',Object.entries(WEATHER),opt.wx,async v=>{if(S.busy)return;opt.wx=v;store.set('opt',opt);lock(true);await setTime(opt.time,()=>tickFrame());lock(false);frame(1/60)});
  const perf=v=>{opt.perf=v;$('fps').hidden=!v;$('fps').textContent='…'};perf(!!opt.perf);seg('perf',[[false,'כבוי'],[true,'מוצג']],opt.perf,v=>{perf(v);store.set('opt',opt)});
  seg('laps',[[1,'1'],[2,'2'],[3,'3']],opt.laps,v=>{opt.laps=v;store.set('opt',opt)});seg('diff',DIFF.map((d,i)=>[i,d[0]]),opt.diff,v=>{opt.diff=v;store.set('opt',opt)});seg('help',[[0,'מקצוען'],[1,'רגיל'],[2,'קל']],opt.help,v=>{opt.help=v;store.set('opt',opt)});
  $('go').onclick=()=>{if(!S.busy)start()};$('resume').onclick=()=>pause(false);$('restart').onclick=$('again').onclick=start;$('quit').onclick=$('back').onclick=()=>{S.paused=false;menu()};const tool=(b,f)=>b.onclick=()=>{b.blur();f()};// a focused button would also take the handbrake key
  tool($('tp'),()=>pause(true));tool($('tc'),nextCam);for(const b of document.querySelectorAll('[data-snd]'))tool(b,()=>sound({mute:!opt.mute}));for(const id of['vol','vol2'])$(id).oninput=e=>{const v=e.target.value/100;sound(v?{vol:v,mute:false}:{mute:true})};sound();
  const T3=['car','track','set'];T3.forEach((t,i)=>{$('t-'+t).onclick=()=>tab(t);$('t-'+t).onkeydown=e=>{const d=e.key==='ArrowLeft'?1:e.key==='ArrowRight'?-1:0;if(d){const n=T3[(i+d+3)%3];tab(n);$('t-'+n).focus()}}});tab('car');
  let dx=null;$('c').addEventListener('pointerdown',e=>{dx=e.clientX});addEventListener('pointerup',()=>dx=null);$('c').addEventListener('pointermove',e=>{if(dx!=null&&S.mode==='menu'){S.orbit=(S.orbit??(2.55+Math.sin((S.cineT||0)*.09)*.95))-(e.clientX-dx)*.008;dx=e.clientX}})}
boot().then(wire).catch(e=>{console.error(e);$('lt').textContent='הטעינה נכשלה: '+e.message;window.FAIL=String(e.stack||e)});
