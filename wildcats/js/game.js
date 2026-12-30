// טורפי הפסגות: game loop, controls, hunting rules, camera, interface.
import * as T from 'three';
import { GLTFLoader } from '../lib/addons/GLTFLoader.js';
import { U, BIOMES, TIMES, COLD, DESERT, JUNGLE, Terrain, Trail, Snow, noiseTexture, clamp, lerp, smooth, rng } from './world.js';
import { Cat, PreyFactory, PREY, SPECIES, strandTexture, angDiff, damp } from './animals.js';
import { Ground } from './ground.js';
import { Flora } from './flora.js';
import { Post } from './post.js';
import { Sky, SKIES } from './sky.js';
import { Birds } from './birds.js';
import { Audio } from './audio.js';

const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), qs = new URLSearchParams(location.search);
// where the browser blocks saved data, settings still survive a reload in the tab's own name
let tab = {}; try { if (window.name.startsWith('pk:')) tab = JSON.parse(window.name.slice(3)); } catch { }
const store = { get(k, d) { try { return localStorage.getItem('pk_' + k) ?? tab[k] ?? d; } catch { return tab[k] ?? d; } }, set(k, v) { tab[k] = v; try { window.name = 'pk:' + JSON.stringify(tab); } catch { } try { localStorage.setItem('pk_' + k, v); } catch { } } };
const TOUCH = matchMedia('(pointer:coarse)').matches || qs.has('touch'); if (TOUCH) document.body.classList.add('touch');

const QUAL = {
  low: { name: 'נמוכה', tex: 512, aniso: 2, mirror: 0, min: 1, scale: 1, msaa: 2, shells: 12, preyShells: 0, trees: 110, fine: 8, treeDist: 46, grid: 80, cover: 0.5, dense: 0.6, shadow: 1024, ao: 0, rays: 10, dof: 14, flakes: 1500 },
  mid: { name: 'בינונית', tex: 1024, aniso: 4, mirror: 16, min: 1, scale: 1.25, msaa: 2, shells: 18, preyShells: .7, trees: 240, fine: 18, treeDist: 70, grid: 112, cover: 0.75, dense: 0.85, shadow: 2048, ao: 8, rays: 16, dof: 22, flakes: 3000 },
  high: { name: 'גבוהה', tex: 1024, aniso: 8, mirror: 20, min: 1.25, scale: 1.5, msaa: 4, shells: 26, preyShells: 1, trees: 460, fine: 40, treeDist: 105, grid: 144, cover: 1, dense: 1, shadow: 4096, ao: 12, rays: 24, dof: 36, flakes: 5000 },
  ultra: { name: 'אולטרה', tex: 1024, aniso: 8, mirror: 24, min: 1.6, scale: 2, msaa: 4, shells: 38, preyShells: 1.5, trees: 800, fine: 80, treeDist: 150, grid: 176, cover: 1.3, dense: 1, shadow: 4096, ao: 18, rays: 36, dof: 48, flakes: 7000 },
};
if (TOUCH) QUAL.high.shadow = QUAL.ultra.shadow = 3072; // tablets and phones share their memory with everything else
const CATS = {
  snow: { name: 'נמר שלג', at: 'ההימלאיה', d: 'רוח הרפאים של ההרים. הזנב הארוך מאזן זינוקים אדירים בין המצוקים, והפרווה נעלמת בתוך הסלע.', s: { מהירות: .74, התגנבות: 1, זינוק: 1, עוצמה: .6 } },
  tiger: { name: 'טיגריס סיבירי', at: 'טייגת עמק האמור', d: 'הגדול בחתולים. מפיל אייל בוגר לבדו בלב היער הקפוא, אבל כל צעד שלו נשמע למרחוק.', s: { מהירות: .8, התגנבות: .55, זינוק: .66, עוצמה: 1 } },
  lynx: { name: 'שונר', at: 'יערות הצפון', d: 'כפות רחבות כנעלי שלג ואוזניים ששומעות ארנב מתחת לשלג. קטן, שקט ומהיר תגובה.', s: { מהירות: .7, התגנבות: .95, זינוק: .8, עוצמה: .42 } },
  puma: { name: 'פומה', at: 'הרי הרוקי', d: 'אריה ההרים של אמריקה. האצן המהיר בחבורה, עם סיבולת למרדף ארוך במדרונות פתוחים.', s: { מהירות: 1, התגנבות: .75, זינוק: .95, עוצמה: .72 } },
  caracal: { name: 'קרקל', at: 'המדבר הסלעי', d: 'חתול המדבר עם ציציות שחורות באוזניים. קופץ לגובה רב מהמקום ומארב בין שיטים וסלעים בוואדי.', s: { מהירות: .8, התגנבות: .88, זינוק: 1, עוצמה: .4 } },
  sand: { name: 'חתול חולות', at: 'ים הדיונות', d: 'הקטן בחבורה וצבעו כצבע החול. אוזניים ענקיות, כפות פרוותיות וצעד שלא נשמע.', s: { מהירות: .55, התגנבות: 1, זינוק: .7, עוצמה: .25 } },
  leopard: { name: 'נמר המדבר', at: 'קניוני מדבר יהודה', d: 'הנמר הקטן והבהיר של המדבר. מטפס במצוקים שאף אחד אחר לא מגיע אליהם, ומארב מעל שבילי היעלים.', s: { מהירות: .78, התגנבות: .95, זינוק: 1, עוצמה: .66 } },
  cheetah: { name: 'ברדלס סהרה', at: 'מישורי הסהרה', d: 'החיה המהירה ביבשה. אבל הוא מתעייף מהר, לכן התקרב בשקט ורק אז פתח בריצה.', s: { מהירות: 1, התגנבות: .7, זינוק: .7, עוצמה: .5 } },
  jaguar: { name: 'יגואר', at: 'יערות האמזונס', d: 'הנשיכה החזקה מכל החתולים. מארב על גדת הנהר, בין השרכים, ומפיל טרף כבד בזינוק אחד.', s: { מהירות: .75, התגנבות: .88, זינוק: .82, עוצמה: .95 } },
  ocelot: { name: 'אוצלוט', at: 'יער העננים', d: 'צייד קטן ומנומר עם עיניים ענקיות. נעלם בין העלים ועט על מכרסמים מהירים בסבך.', s: { מהירות: .66, התגנבות: 1, זינוק: .85, עוצמה: .35 } },
  clouded: { name: 'נמר ענן', at: 'יערות בורנאו', d: 'זנב ארוך במיוחד וניבים ארוכים לגודלו. שקט מאוד, ומזנק למרחק שמפתיע כל טרף.', s: { מהירות: .7, התגנבות: 1, זינוק: 1, עוצמה: .55 } },
};
// cats are grouped by the world they live in
const WORLDS = {
  cold: { name: 'הרים קרים', cats: ['snow', 'tiger', 'lynx', 'puma'], motto: 'אתה הטורף. החורף ארוך, הטרף ערני, והרוח מסגירה אותך.', goal: 'השלם חמישה צידים כדי לשרוד את החורף', lost: 'החורף הכריע', won: 'שרדת את החורף', land: 'ההר', big: 'ההר עוד גדול', edge: 'מעבר לרכס הזה אין טרף. חזור לעמק.', storm: 'סופת שלג מתקרבת.' },
  dry: { name: 'מדבר', cats: ['caracal', 'sand', 'leopard', 'cheetah'], motto: 'אתה הטורף. המדבר חם, הטרף ערני, והרוח מסגירה אותך.', goal: 'השלם חמישה צידים כדי לשרוד במדבר', lost: 'המדבר הכריע', won: 'שרדת במדבר', land: 'המדבר', big: 'המדבר עוד גדול', edge: 'אין טרף כל כך רחוק. חזור אל לב המדבר.', storm: 'סופת חול מתקרבת.' },
  jungle: { name: 'יער טרופי', cats: ['jaguar', 'ocelot', 'clouded'], motto: 'אתה הטורף. היער סבוך, הטרף ערני, והרוח מסגירה אותך.', goal: 'השלם חמישה צידים כדי לשרוד ביער', lost: 'היער הכריע', won: 'שרדת ביער', land: 'היער', big: 'היער עוד גדול', edge: 'אין טרף כל כך רחוק. חזור אל לב היער.', storm: 'גשם טרופי מתקרב.' },
};
const worldOf = k => Object.keys(WORLDS).find(w => WORLDS[w].cats.includes(k)), W_ = () => WORLDS[worldOf(kind)];
const GOAL = 5;

let auto = TOUCH ? 'low' : 'mid', qName = auto;
// pick a starting quality from the graphics chip
if (!TOUCH) try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); if (/swiftshader|llvmpipe|software|basic render/i.test(n)) auto = 'low'; else if (/rtx|radeon rx [6-9]\d{3}|apple m\d+ (pro|max|ultra)/i.test(n)) auto = 'high'; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { }
// sp: how long this device takes for one picture at the lowest quality, in ms: the part that is always there, and that of every million pixels
// q1: the look that fits it when the choice is left to the game, "quality:pixel scale". A quality picked by hand is drawn as sharp as the device can keep up with
const FIX = { low: 1, mid: 1.7, high: 4.5, ultra: 7 }, PIX = { low: 1, mid: 2, high: 2.4, ultra: 2.8 }, cost = (n, s) => { const [F, P] = String(store.get('sp', '')).split(',').map(Number); s = Math.min(Math.max(devicePixelRatio || 1, QUAL[n].min), s); return F * FIX[n] + P * PIX[n] * innerWidth * innerHeight / 1e6 * s * s; };
const q = {}, take = k => { const [n, x] = String(store.get('q1', auto)).split(':'); qName = QUAL[k] ? k : QUAL[n] ? n : auto; Object.assign(q, QUAL[qName]); if (QUAL[k]) q.scale = Math.max(q.scale, [2.5, 2.25, 2, 1.75, 1.5].find(s => cost(k, s) < 14) || 0); else if (+x > 0) q.scale = Math.min(+x, 2); return !!QUAL[k]; };
let chosen = take(qs.get('q') || store.get('q'));
let renderer; try { renderer = new T.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('lT').textContent = 'הדפדפן הזה לא תומך בגרפיקה תלת־ממדית (WebGL 2). נסה דפדפן מעודכן.'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.info.autoReset = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .08, 7000), snd = new Audio(); let post = new Post(renderer, q), resScale = 1;
const sun = new T.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); let SR; const shadowArea = () => { U.uSR.value = SR = q.shadow < 2048 ? 26 : 38; sun.shadow.radius = q.shadow < 2048 ? 1 : 2; Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: 260 }); sun.shadow.camera.updateProjectionMatrix(); }; shadowArea(); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target);
const sky = new Sky(renderer); scene.add(sky.mesh);

// ---------- loading ----------
const man = { need: 0, got: 0 }; const prog = () => { $('lB').style.width = Math.min(100, man.got / Math.max(man.need, 1) * 100) + '%'; };
const track = async p => { man.need++; const r = await p; man.got++; prog(); return r; };
const TL = new T.TextureLoader(), GL = new GLTFLoader();
// embedded textures go through <img>, which strict content policies allow, rather than fetch(blob:)
GL.register(parser => { parser.textureLoader = new T.TextureLoader(parser.options.manager); return { name: 'image_textures' }; });
// models are plain json (tools/pack.py), since a public link does not hand .glb or .bin files to visitors
const bytes = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
const packed = async n => { const r = await fetch(`assets/${n}.json`); if (!r.ok) throw new Error(`${n} ${r.status}`); const o = await r.json(); o.bin = bytes(o.bin); return o; };
const model = async n => {
  const { gltf, bin } = await packed(n), js = new TextEncoder().encode(JSON.stringify(gltf)), a = js.length + 3 & ~3, out = new Uint8Array(28 + a + bin.length), v = new DataView(out.buffer);
  [0x46546C67, 2, out.length, a, 0x4E4F534A].forEach((x, i) => v.setUint32(i * 4, x, true)); out.fill(32, 20, 20 + a); out.set(js, 20); v.setUint32(20 + a, bin.length, true); v.setUint32(24 + a, 0x004E4942, true); out.set(bin, 28 + a); return GL.parseAsync(out.buffer, 'assets/');
};
const tex = (n, srgb, rep) => track(TL.loadAsync(`assets/${n}.webp`).then(t => { if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; }));
const coats = {}, shapes = {}, preyG = {}, files = {}; let TX, terrain, ground, trail, flora, snow, birds, cat, factory, strand;
const loadShape = async k => shapes[k] ||= (await packed(k + '_body')).bin.buffer;
const loadCoat = async k => coats[k] ||= await tex(k, true).then(t => (t.flipY = false, t.needsUpdate = true, t));
// several animals may share one model and differ in coat
const loadPrey = async k => { if (preyG[k]) return; const { file, map } = PREY[k], [g, m] = await Promise.all([files[file] ||= track(model(file)), map ? tex(map, 1) : null]); if (m) { m.flipY = false; m.needsUpdate = true; } preyG[k] = { scene: g.scene, animations: g.animations, map: m }; };
// trees and plants that were modelled for the game earlier, next to the scanned ones (js/flora.js)
const olds = {}, old = n => olds[n === 'palm' ? 'jungle' : n] ||= (async () => {
  const w = n === 'acacia', [g, l, b] = await Promise.all([track(model(w ? 'acacia' : 'jungle')), tex(w ? 'acacia_leaf' : 'palmleaf', 1), tex(w ? 'acacia_bark' : 'palmbark', 1, 1)]), o = {}; g.scene.traverse(x => { if (x.isMesh) o[x.name] = x.geometry; }); for (const t of [l, b]) { t.flipY = false; t.needsUpdate = true; }
  return { trees: { [w ? 'acacia' : 'palm']: { leaves: w ? o.leaves : o.pa_leaves, trunk: w ? o.trunk : o.pa_trunk, map: l, bark: b, wide: w ? .95 : .40 } }, plants: o };
})();

async function init() {
  U.tNoise.value = noiseTexture(); strand = strandTexture();
  const [cg, sn] = await Promise.all([track(model('cat')), tex('snow_n', 0, 1)]); TX = { snow_n: sn };
  ground = new Ground(renderer); terrain = new Terrain(q, ground); scene.add(terrain.group, terrain.water); trail = new Trail(renderer, 4096); terrain.u.tTrail.value = trail.rt.texture; flora = new Flora(q, renderer, ground); scene.add(flora.group); terrain.step = (x, z) => flora.step(x, z); snow = new Snow(7000); snow.mesh.geometry.setDrawRange(0, q.flakes); birds = new Birds(); scene.add(snow.mesh, snow.puffs, birds.mesh);
  cat = new Cat(cg, coats, strand, q, shapes); scene.add(cat.group); factory = new PreyFactory(preyG, strand, q);
}
let kind = store.get('cat', 'snow'); if (!CATS[kind]) kind = 'snow'; if (CATS[qs.get('cat')]) kind = qs.get('cat');
let B, hour = store.get('hour', 'dawn'); if (!TIMES[hour]) hour = 'dawn'; if (TIMES[qs.get('hour')]) hour = qs.get('hour'); let prey = [], herds = [], view = 0, mview = 0, busy = false; const spawn = V();

// where the light comes from and what it looks like
const _white = new T.Color(1, .965, .91), time = () => { const s = SKIES[B.sky[hour]], t = { ...TIMES[hour], ...(B.desert ? DESERT[hour] : B.jungle ? JUNGLE[hour] : COLD[hour]) }; return s ? { ...t, horizon: s.hor, zenith: s.zen, glow: s.glow, sun: t.white ? s.sun.clone().lerp(_white, t.white) : s.sun, sunI: s.I, shade: s.shade } : t; };
async function daylight(trees, at) {
    const t = time(); U.uSand.value = B.jungle ? 1 : B.desert || 0; U.uJun.value = B.jungle ? 1 : 0; if (B.sand) U.uSandC.value.copy(B.sand);
    // the sun comes through the lowest gap in the ridge line; over the dunes it shines across the crests
    const hz = (a, X = 0, Z = 0) => { let m = 0; const y = terrain.base(X, Z); for (let d = 60; d < 1900; d += 24) m = Math.max(m, Math.atan2(terrain.base(X + Math.sin(a) * d, Z + Math.cos(a) * d) - y, d)); return m; };
    let best = 9, az = 0; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.283, s = hz(a) + Math.abs(angDiff(a, B.sunAz)) * (B.desert === 2 ? .3 : .02); if (s < best) { best = s; az = a; } } const rise = Math.max(hz(az), at ? hz(az, at.x, at.z) : 0), e0 = t.el ? Math.max(t.el, rise + .12) : t.low ? clamp(rise + .06, .20, .5) : clamp(rise + .09, B.sunEl, .62); let el = e0;
    // between steep mountains a low sun leaves most of the hunting ground in the shade: there the hour is a little later
    if (!t.el) { const H = []; for (let i = 0; i < 140; i++) { const a = i * 2.39996, r = Math.sqrt((i + .5) / 140) * 620, x = Math.cos(a) * r, z = Math.sin(a) * r; if (terrain.slope(x, z) < .8) H.push(hz(az, x, z)); } H.sort((a, b) => a - b); el = Math.max(el, Math.min(H[Math.floor(H.length * .68)] + .01, t.low ? .40 : .48)); }
    const seen = await sky.set(B.sky[hour], el); U.uSunV.value.set(Math.sin(az) * Math.cos(seen), Math.sin(seen), Math.cos(az) * Math.cos(seen)); const S = U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); U.uZen.value.copy(t.zenith); U.uCloud.value = t.cloud ?? .3; U.uNight.value = t.night ?? 0; U.uAmbS.value = t.amb; U.uAmbT.value.setRGB(...(t.tint || [1, 1, 1]));
    U.uFog.value.set(B.fog, B.fall, terrain.base(0, 0), 0); U.uMist.value.set(t.mist[0], t.mist[1], terrain.base(0, 0), 0); sun.color.copy(t.sun); { const f = post.fin.uniforms; f.lite.value.setFromColor(t.lite); f.shad.value.setFromColor(t.shad); f.veil.value = t.veil; } post.fin.uniforms.exposure.value = 2.9 * (B.jungle ? t.night ? 1.9 : 1.50 : 1) * (t.expo ?? 1) * (Math.sin(e0) / Math.sin(el)) ** .6; post.fin.uniforms.punch.value = (B.jungle ? 1.56 : 1.7) - (t.night ? .25 : 0); post.fin.uniforms.key.value = t.key; post.fin.uniforms.blue.value = t.blue ?? 0; post.seen = -1; weather = 0; mood();
    terrain.light(S, trees);
    // the ground throws its own colour back up: white snow, warm sand, dark forest floor
    const up = _hc.copy(t.sun).multiplyScalar(t.sunI * Math.sin(el) * .26).add(_gc.copy(t.zenith).lerp(t.horizon, .4)); sky.light(scene, up.multiply(B.jungle ? _gc.setRGB(.07, .085, .035) : B.desert ? _gc.copy(B.sand).multiplyScalar(.8) : _gc.setRGB(.70, .73, .78)));
    return az;
}
// how a place looks in one direction: how much of the land in sight is lit and how much lies in shade, and how high it rises
function vista(x, z, a) {
  const eye = terrain.base(x, z) + 2.4; let lit = 0, dark = 0, top = -1;
  for (let i = -2; i < 3; i++) { const sx = Math.sin(a + i * .19), sz = Math.cos(a + i * .19); let e = -.24, m = -1; for (let d = 11; d < 900; d *= 1.13) { const X = x + sx * d, Z = z + sz * d, k = (terrain.base(X, Z) - eye) / d; if (k > e) { const w = Math.min(k - e, .12) * Math.min(1, d / 45); if (terrain.sunAt(X, Z) > .5) lit += w; else dark += w; e = m = k; } } top = Math.max(top, m); }
  return { shade: dark / (lit + dark + .01), top };
}
const land = () => B.jungle ? 'jungle' : B.desert ? 'dry' : 'cold';
// coats and animals of other cats leave the graphics memory
function tidy(k) {
  flora.rest(); for (const n in coats) if (n !== k) coats[n].dispose?.();
  const keep = new Set(), all = [], pics = (n, f) => { const g = preyG[n]; if (g.map) f(g.map); g.scene.traverse(o => { for (const m of [o.material].flat()) if (m) for (const x of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[x]) f(m[x]); }); }; for (const n in preyG) pics(n, t => (SPECIES[k].prey.includes(n) ? keep.add(t) : all.push(t))); for (const t of all) if (!keep.has(t)) t.dispose();
}
let tuned = false, face = 1;
async function setCat(k) {
  if (busy) return; busy = true; $('go').disabled = true; $('load').dataset.w = worldOf(k); $('load').classList.remove('hide'); $('lT').textContent = `בדרך אל ${CATS[k].name}…`; man.need = man.got = 0; prog(); await new Promise(r => setTimeout(r, 60));
  try {
    kind = k; store.set('cat', k); B = BIOMES[k]; await Promise.all([loadCoat(k), loadShape(k), ...SPECIES[k].prey.map(loadPrey), flora.load(land(), track, old), ground.load(land(), q.tex, track, q.aniso), track(terrain.load(k, B, TX))]); store.set('last_' + worldOf(k), k);
    const trees = flora.populate(terrain, B), az = await daylight(trees); tidy(k);
    // a sunny, open, fairly level place to begin, looking at the high ridges
    const r = rng(B.seed), dunes = []; let open = []; for (let i = 0; i < 900; i++) { const a = r() * 6.28, d = r() * 330, x = Math.cos(a) * d, z = Math.sin(a) * d, p = { x, z }; if (terrain.base(x, z) < (B.lake ?? -1e9) + 1) continue; const s = terrain.sunAt(x, z) * 3 - terrain.slope(x, z) * 5 - flora.cover(p, 5) * 4 - d * .002; if (B.desert === 2 && s > 2.1) dunes.push([x, z]); open.push([s, x, z]); }
    // where to look: peaks with sky above them. The hunt begins with the sun to one side ahead, for the portrait it stands to the right and a little behind the eye, so that it falls on the face and the flank
    const outlook = (x, z) => { const y = terrain.base(x, z) + 1, ridge = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 6.283; let m = 0; for (let d = 70; d < 1800; d += 34) m = Math.max(m, Math.atan2(terrain.base(x + Math.sin(a) * d, z + Math.cos(a) * d) - y, d)); return m; });
      return (turn, w, side = 0) => { let b = -99, v = 0; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.283; let m = 0, q = 0, top = 0; for (let j = -7; j < 8; j++) { const r = ridge[(i + j + 72) % 72]; m += r / 15; q += r * r / 15; top = Math.max(top, r); } const sc = -Math.abs(Math.abs(angDiff(a, az)) - turn) * w - Math.abs(m - .13) * 2.6 - Math.max(0, top - .25) * 3.5 + Math.sqrt(Math.max(0, q - m * m)) * 2.2 - (angDiff(az, a) > 0 ? side : 0); if (sc > b) { b = sc; v = a; } } return [v, b]; }; };
    open.sort((a, b) => b[0] - a[0]); let bs = -1e9, bv; for (const [s, x, z] of open.slice(0, B.jungle ? 1 : 70)) { const o = outlook(x, z), p = o(1.05, .5), m = o(1.75, .6, .5), run = Math.abs(terrain.base(x + Math.sin(p[0]) * 45, z + Math.cos(p[0]) * 45) - terrain.base(x, z)) / 45, sc = s * .35 + p[1] + m[1] - Math.max(0, run - .06) * 4; if (sc > bs) { bs = sc; view = p[0]; mview = m[0]; spawn.set(x, terrain.height(x, z), z); } }
    // among the dunes: where lit crests stand against slopes in shade
    if (dunes.length) { bv = -99; for (const [x, z] of dunes.slice(0, 120)) { let p = -9, m = -9, pa = 0, ma = 0; for (const rel of [-2.1, -1.7, -1.3, -.95, .95, 1.3, 1.7, 2.1]) { const v = vista(x, z, az + rel), sc = -Math.abs(v.shade - .42) * 2 + Math.min(v.top, .16) * 3; if (sc > p) { p = sc; pa = rel; } if (Math.abs(rel) > 1.5 && sc > m) { m = sc; ma = rel; } } if (p + m > bv) { bv = p + m; view = az + pa; mview = az + ma; spawn.set(x, terrain.height(x, z), z); } } }
    // a step aside when a bush or a trunk stands in the picture, between the eye and the cat or right before its nose
    { let bb = 1e9, bx = spawn.x, bz = spawn.z; for (let i = 0; i < 40; i++) { const R = i ? 1.5 + i * .22 : 0, a = i * 2.4, x = spawn.x + Math.cos(a) * R, z = spawn.z + Math.sin(a) * R; let s = R * .012 + terrain.slope(x, z) * .5 + (terrain.sunAt(x, z) < .5 ? .5 : 0) + flora.cover({ x, z }, 2.5); for (const v of [view, mview]) for (const [t, k] of [[0, .9], [.1, .35], [-.1, .35], [.24, .12], [-.24, .12]]) if (flora.blocked({ x, z }, { x: x + Math.sin(v + t) * 17, z: z + Math.cos(v + t) * 17 })) s += k; const Z = SPECIES[k].size, by = mview + Math.PI + (angDiff(az, mview) > 0 ? -.85 : .85); for (const [v, D] of [[view, [-3.2, -2.2, -1.5, -.9, -.3, .5, 1.2, 2, 3]], [mview, [-6 * Z, -4.5 * Z, -3 * Z, -2.1 * Z, -1.2 * Z, .8, 1.8]], [by, [-1.6 * Z, -.9 * Z, .5 * Z, 1 * Z, 1.5 * Z]]]) for (const d of D) { const q = { x: x + Math.sin(v) * d, z: z + Math.cos(v) * d }; s += Math.max(flora.thicket(q), Math.min(1, flora.step(q.x, q.z) * 5)); } if (s < bb - .02) { bb = s; bx = x; bz = z; } } spawn.set(bx, terrain.height(bx, bz), bz); }
    cat.set(k); if (lod) setLod(lod); cat.pos.copy(spawn); face = angDiff(az, mview) > 0 ? 1 : -1; cat.yaw = mview + Math.PI - .85 * face; cat.sp = 0; cat.vel.set(0, 0, 0); cat.stop(); cat.settle(); trail.clearAll(); clearPrey(); flora.last = null; birds.set(land(), terrain, spawn, view); menuUI();
    world(.016); for (let i = 0; i < 20; i++) cat.update(.05, terrain); measure(); state = 'menu'; setCam(1, true); warm(); if (!tuned) { tuned = true; await tune(); } post.fin.uniforms.fade.value = 0;
  } catch (e) { console.error(e); $('lT').textContent = 'הטעינה נכשלה. בדוק את החיבור ורענן את הדף.'; busy = false; return; }
  busy = false; $('go').disabled = false; $('load').classList.add('hide'); $('menu').classList.remove('hide');
}
const drop = p => { scene.remove(p.group); factory.free(p); };
function clearPrey() { for (const p of prey) drop(p); prey = []; herds = []; }

// ---------- interface ----------
const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`, FACES = Object.keys(CATS);
function menuUI() {
  const c = CATS[kind], cats = W_().cats; $('cats').innerHTML = cats.map(k => `<button data-k="${k}" aria-pressed="${k === kind}"><i style="background-position-x:${FACES.indexOf(k) * 10}%"></i>${CATS[k].name}</button>`).join('');
  $('worlds').innerHTML = Object.entries(WORLDS).map(([w, o]) => `<button data-w="${w}" aria-pressed="${o === W_()}">${icon(w)}${o.name}</button>`).join(''); $('motto').textContent = W_().motto;
  $('cA').textContent = c.at; $('cN').textContent = c.name; $('desc').innerHTML = `${c.d}<span>הטרף כאן: ${SPECIES[kind].prey.map(p => PREY[p].name).join(', ')}.</span>`;
  $('hours').innerHTML = Object.entries(TIMES).map(([k, t]) => `<button data-h="${k}" aria-pressed="${k === hour}">${icon(k)}${t.name}</button>`).join('');
  $('stats').innerHTML = Object.entries(c.s).map(([n, v]) => `<b>${n}</b><span><i style="width:${v * 100}%"></i></span>`).join('');
}
$('cats').onclick = e => { const k = e.target.dataset?.k; if (k && k !== kind) { snd.start(); setCat(k); } };
$('worlds').onclick = e => { const w = e.target.dataset?.w; if (!w || busy || w === worldOf(kind)) return; const c = store.get('last_' + w); snd.start(); setCat(WORLDS[w].cats.includes(c) ? c : WORLDS[w].cats[0]); };
$('hours').onclick = e => { const h = e.target.dataset?.h; if (!h || h === hour || busy || turning) return; turning = true; hour = h; store.set('hour', h); menuUI(); daylight(flora.trees, spawn).catch(e => console.error(e)).finally(() => { turning = false; renderer.shadowMap.needsUpdate = true; post.fin.uniforms.fade.value = .15; }); }; let turning = false;
const KEYS = TOUCH ? [['ג׳ויסטיק', 'תנועה'], ['גרירה', 'מבט'], ['התגנבות', 'גוף צמוד לקרקע'], ['ריצה', 'ספרינט'], ['זינוק', 'זינוק ואחיזה בטרף'], ['חושים', 'לראות את הטרף והרוח'], ['אכילה', 'ליד הטרף שנתפס']] : [['WASD', 'תנועה'], ['עכבר', 'מבט'], ['C', 'התגנבות'], ['Shift', 'ריצה'], ['רווח', 'זינוק, או לחיצה שמאלית'], ['Q', 'חושים: כל הטרף שבסביבה'], ['E', 'אכילה'], ['R', 'שאגה'], ['Esc', 'הפסקה'], ['גלגלת', 'מרחק מצלמה']];
$('keys').innerHTML = KEYS.map(([a, b]) => `<div><kbd>${a}</kbd>${b}</div>`).join('');
const qualUI = () => { $('qual').innerHTML = [['auto', chosen ? 'אוטומטית' : `אוטומטית (${QUAL[qName].name})`], ...Object.entries(QUAL).map(([k, v]) => [k, v.name])].map(([k, n]) => `<button data-q="${k}" aria-pressed="${k === (chosen ? qName : 'auto')}">${n}</button>`).join(''); }; qualUI();
// switch quality on the spot: the hunt, the animals and the camera stay exactly where they are
function setQuality(k) {
  chosen = take(k); store.set('q', chosen ? k : ''); resScale = 1; steady = false; was = flat = wait = 0; fr.length = 0;
  const f = post.fin.uniforms, n = new Post(renderer, q); for (const u of ['foc', 'dof', 'fade', 'hurt', 'exposure', 'punch', 'key', 'blue', 'veil', 'lite', 'shad']) n.fin.uniforms[u].value = f[u].value; post.dispose(); post = n;
  shadowArea(); sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; terrain.rebuild(); terrain.update(cam.position); flora.last = null; flora.update(cat.pos); mood(); setLod(0); factory.quality(prey); const l = ground.load(land(), q.tex, undefined, q.aniso).catch(e => console.error(e)); renderer.shadowMap.needsUpdate = true; qualUI(); draw(); return l;
}
$('qual').onclick = async e => { const k = e.target.dataset?.q; if (!k || !terrain || busy) return; setQuality(k); if (!store.get('sp')) await tune(); };
// How long does one picture take on this device? Measured once, behind the loading screen, for the picture as a whole and for its size.
// Then the best look that leaves the graphics chip room to breathe is chosen. adapt() still steps down later if the real game turns out heavier.
const LADDER = TOUCH ? ['high:2', 'mid:2', 'mid:1.5', 'mid:1.25', 'low:1.5', 'low:1.25', 'low:1'] : ['high:2', 'high:1.5', 'high:1.25', 'mid:1.5', 'mid:1.25', 'mid:1', 'low:1'];
async function tune() {
  if (store.get('sp') || document.hidden || qs.has('step') && !qs.has('bench')) return;
  const gl = renderer.getContext(), b = new Uint8Array(4), rest = () => new Promise(r => setTimeout(r, 30)), run = n => { const t = performance.now(); for (let i = 0; i < n; i++) { renderer.shadowMap.needsUpdate = true; draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); } return (performance.now() - t) / n; }, mp = () => renderer.domElement.width * renderer.domElement.height / 1e6;
  let F, P; if (qs.get('bench')) [F, P] = qs.get('bench').split(',').map(Number); else {
    run(2); await rest(); if (run(2) > 60) return; await rest(); const m = []; for (const s of [1, .5]) { resScale = s; run(3); await rest(); m.push([Math.min(run(6), run(6)), mp()]); await rest(); } resScale = 1;
    P = Math.max(.2, (m[0][0] - m[1][0]) / (m[0][1] - m[1][1])); F = Math.max(.3, m[0][0] - P * m[0][1]);
  }
  store.set('sp', [F / FIX[qName], P / PIX[qName]].map(v => v.toFixed(3)).join()); const was = qName + q.scale;
  store.set('q1', LADDER.find(c => { const [n, x] = c.split(':'); return cost(n, +x) < (TOUCH ? 9.5 : 10.5); }) || LADDER.at(-1)); take(chosen ? qName : ''); if (qName + q.scale !== was && !chosen) await setQuality('auto'); else { qualUI(); draw(); }
}
$('credits').innerHTML = 'מודלים תלת־ממדיים מ־Sketchfab, רישיון <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, בעיבוד למשחק: ' + [['Tiger rebuilt', 'kenchoo', '6b5d14b2de984ffcb00ee00e404ad208'], ['Eurasian Lynx - Standing 3D Model', 's8819296', '47fc38bfdc7b4a8b971c2ff917176de6'], ['Realistic Cheetah - Spotted Big Cat', 's8819296', '6903ae10e89a484aada8830b3215d2c2'], ['Jaguarsf', 'kenchoo', '194775ef066e41cf8f4e6f69608f3310'], ['Bengal cat', '3dYaroslav', '700819fd4fc749ab9aeef22fea18b030'], ['Puma Gray', 'Novaky', '90f0fd2c4ce24d05acce011256953ca5'], ['black panther', 'kenchoo', '7fca11c89cca4362a525c891a8345112'], ['Prowling Leopard 3D Model Free', 'rt699448', 'd02a9709556348968fef810684b4e3fa'], ['Camouflaged-leopard', 'eyork4633', '89b59872815b4a3295d6dc5b65d979e8'], ['Realistic Animated Elk', 'WildMesh_3D', '787834f9caa2474d9f1814b807c072d7'], ['Doe Animated', 'WildMesh_3D', '60fc44be35c44736a0fdcb816a89d903'], ['BigHorn Animated', 'WildMesh_3D', 'af8f7d0ad22e4bebbf14772e54a74523'], ['Hare (animated)', 'bluekiwi.dog', '948938cd237d49a9868662213fa05543'], ['Deer Animated Cel Shading', 'WildMesh_3D', 'f798cc7ee1214ddcb3417329636c4433'], ['Black Rat', 'Nestaeric', '3db3acb4140d4de8bd62a171212bad9c'], ['Acacia tree', 'evolveduk', 'bb14c2bb679b4d0bb1c578a27e2ddabf'], ['Capybara', 'Ear.Rodriguez', '95f171f43a9149438988de80c30eaf35'], ['Wild Boar - Male', 'Dakta.Grower.Nzl', '12f708036ee4452b96c0352acb1c6fbf'], ['Tropical Plants Pack M02P', 'MozzarellaARC', '2f093afb792742438f0f7ba7eaab90f0'], ['Tropical Plant monstera deliciosa', 'evolveduk', '2fa12ba0af5442c9af8f9bead1a7d020'], ['Banana Plant', 'evolveduk', '85695b82c7ba4b3497a663616cc3bf25'], ['Taro', 'The_Structure_World', '3c9390ddb8c04387afa22241ada26a7b']].map(([n, a, u]) => `<a href="https://sketchfab.com/3d-models/${u}"><bdi>${n}</bdi></a> מאת <bdi>${a}</bdi>`).join(', ') + '. שמיים, עצים, צמחים, אבנים וקרקע סרוקים: <a href="https://polyhaven.com">Poly Haven</a> ו־<a href="https://ambientcg.com">ambientCG</a> (CC0). גופנים: Frank Ruhl Libre ו־Assistant (<a href="assets/fonts-OFL.txt">SIL OFL</a>). מנוע: three.js (MIT).';
$('crB').onclick = () => { $('credits').hidden = !$('credits').hidden; };
// draw one frame of everything that can appear later, behind the loading screen: no shader or texture is left to load mid-hunt
function warm() {
  const L = SPECIES[kind].prey.flatMap(k => Array.from({ length: PREY[k].herd[1] * 2 }, () => factory.make(k))), f = V(); cam.getWorldDirection(f);
  L.forEach((p, i) => { const s = (i % 8 - 3.5) * .8, d = 5 + (i >> 3) * 2; p.place(cat.pos.x + f.x * d - f.z * s, cat.pos.z + f.z * d + f.x * s, terrain); scene.add(p.group); p.update(.016, terrain, flora, cam.position); p.group.visible = true; });
  for (let k = 0; k < 3; k++) trail.stamp(cat.pos.x, cat.pos.z, 0, .1, k); trail.update({ x: cat.pos.x + 60, z: cat.pos.z }); trail.stamp(cat.pos.x, cat.pos.z, 0, .1, 0); trail.update(cat.pos); trail.stamp(cat.pos.x, cat.pos.z, 0, .1, 0); trail.update({ x: cat.pos.x + 1, z: cat.pos.z + 1 });
  terrain.update(cam.position); flora.update(cat.pos); const g = Object.values(flora.im).filter(i => !i.count); for (const i of g) i.count = 1; snow.burst(cat.pos, 4, .1); for (let i = 0; i < 2; i++) { renderer.shadowMap.needsUpdate = true; draw(); } for (const i of g) i.count = 0; for (const p of L) drop(p); trail.clearAll(); flora.last = null; U.uCenter.value.copy(cat.pos);
}
let paused = false, how = false;
function pause(on, asHow) { if (on && state === 'over') return; paused = on; how = !!asHow; $('credits').hidden = true; $('keys').style.display = ''; $('pT').textContent = how ? 'מקשים והגדרות' : 'הפסקה'; $('pD').textContent = how ? 'צוד חמש פעמים לפני שהרעב מכריע אותך. התקרב נמוך, נגד הרוח, וזנק מטווח קצר.' : ''; $('res').textContent = how ? 'סגור' : 'המשך'; $('back').hidden = how; $('pause').classList.toggle('hide', !on); if (on) { held = false; document.exitPointerLock?.(); } keys.clear?.(); inp.pounce = false; }
$('how').onclick = () => pause(true, true); $('pz').onclick = () => pause(true);
$('res').onclick = () => { if (state === 'over') return begin(); const h = how; pause(false); if (!h) lock(); }; $('back').onclick = () => { $('pause').classList.add('hide'); paused = false; $('hud').classList.add('hide'); setCat(kind); };
const mute = () => { snd.mute(snd.on); $('mW').style.opacity = snd.on ? 1 : 0; }; $('mu').onclick = () => { mute(); $('mu').blur(); };
let msgT = 0; const say = (t, s = 4) => { $('msg').textContent = t; $('msg').style.opacity = 1; msgT = s; }; let bigT = 0; const big = (t, sub, s = 3) => { $('big').innerHTML = `${t}<small>${sub || ''}</small>`; $('big').style.opacity = 1; bigT = s; };
let actS = ''; const act = (k, t) => { const s = t ? (TOUCH ? t : `<kbd>${k}</kbd>${t}`) : ''; if (s === actS) return; actS = s; if (s) $('act').innerHTML = s; $('act').style.opacity = s ? 1 : 0; };

// ---------- input ----------
const keys = new Set(), inp = { x: 0, y: 0, run: false, crouch: false, sense: false, eat: false, pounce: false }; let cy = 0, cp = .11, zoom = 1, drag = null;
let freed = 0; const lock = () => { if (!TOUCH) try { $('c').requestPointerLock?.()?.catch?.(() => { }); } catch { } };
addEventListener('keydown', e => {
  if (e.repeat) { if (['Space', 'Tab'].includes(e.code)) e.preventDefault(); return; } keys.add(e.code); if (state !== 'play' && state !== 'over') return; if (['Space', 'ArrowUp', 'ArrowDown', 'KeyE', 'KeyQ', 'KeyR'].includes(e.code) && !paused) e.preventDefault();
  if ((e.code === 'Escape' || e.code === 'KeyP') && state === 'play') { const w = paused; pause(!w); if (w) lock(); } if (paused) return; if (e.code === 'Space') inp.pounce = true; if (e.code === 'KeyC') inp.crouch = !inp.crouch; if (e.code === 'KeyQ') G.senseT = 6; if (e.code === 'KeyR') roar(); if (e.code === 'KeyM') mute();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(true); });
$('c').addEventListener('mousedown', e => { if (state !== 'play' || paused || TOUCH) return; if (document.pointerLockElement) { if (e.button === 0) inp.pounce = true; } else { lock(); drag = [e.clientX, e.clientY, 0]; } }); $('c').addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mouseup', () => { if (drag && drag[2] < 6 && !document.pointerLockElement && noLock) inp.pounce = true; drag = null; }); let noLock = false, held = false; document.addEventListener('pointerlockerror', () => { noLock = !held; });
// the browser swallows Esc while the mouse is captured: losing the mouse is the pause request
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { held = true; noLock = false; drag = null; } else if (held) { held = false; if (state === 'play' && !paused) pause(true); } });
let mx = -1, my = 0; addEventListener('mouseout', e => { if (!e.relatedTarget) mx = -1; });
const turn = (dx, dy, k) => { cy -= dx * k; cp = clamp(cp + dy * k * .75, -.28, 1.0); lookT = 0; }; let lookT = 9;
addEventListener('mousemove', e => { if (TOUCH) return; if (state !== 'play' || paused) return; mx = e.clientX; my = e.clientY; if (document.pointerLockElement || noLock) { if (Math.abs(e.movementX) < 300) turn(e.movementX, e.movementY, .0023); if (drag) drag[2] = 0; } else if (drag) { turn(e.clientX - drag[0], e.clientY - drag[1], .005); drag[2] += Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]); drag[0] = e.clientX; drag[1] = e.clientY; } });
addEventListener('wheel', e => { zoom = clamp(zoom * (1 + Math.sign(e.deltaY) * .09), .6, 1.9); }, { passive: true });
if (TOUCH) {
  const st = $('stick'), kn = st.firstElementChild; let sid = null, lid = null, lx, ly, ox, oy;
  $('c').addEventListener('touchstart', e => { for (const t of e.changedTouches) { if (t.clientX < innerWidth * .42 && sid === null) { sid = t.identifier; ox = t.clientX; oy = t.clientY; st.style.left = clamp(ox - 64, 6, innerWidth) + 'px'; st.style.bottom = clamp(innerHeight - oy - 64, 6, innerHeight) + 'px'; } else if (lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; } } e.preventDefault(); }, { passive: false });
  $('c').addEventListener('touchmove', e => { for (const t of e.changedTouches) { if (t.identifier === sid) { let dx = (t.clientX - ox) / 50, dy = (t.clientY - oy) / 50, l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } inp.x = dx; inp.y = -dy; kn.style.transform = `translate(${dx * 42}px,${dy * 42}px)`; } else if (t.identifier === lid) { turn(t.clientX - lx, t.clientY - ly, .0062); lx = t.clientX; ly = t.clientY; } } e.preventDefault(); }, { passive: false });
  const end = e => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; inp.x = inp.y = 0; kn.style.transform = ''; } if (t.identifier === lid) lid = null; } }; $('c').addEventListener('touchend', end); $('c').addEventListener('touchcancel', end);
  const hold = (id, f, tog) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (tog) { inp[f] = !inp[f]; b.classList.toggle('on', inp[f]); } else inp[f] = true; }); if (!tog) for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (f !== 'pounce') inp[f] = false; }); };
  hold('tP', 'pounce'); hold('tR', 'run', 1); hold('tC', 'crouch', 1); hold('tE', 'eat'); hold('tS', 'sense', 1);
}

// ---------- game state ----------
let state = 'load', G = {}; const wind = { a: 1, s: 2.2 };
function begin() {
  snd.start(); clearPrey(); $('menu').classList.add('hide'); $('hud').classList.remove('hide'); $('pause').classList.add('hide'); paused = false; $('back').hidden = false;
  cat.pos.copy(spawn); cat.sp = 0; cat.vel.set(0, 0, 0); cat.stop(); cat.crouch = 0; cat.jawOpen = 0; cat.yaw = view; cat.yv = 0; cat.rear = 0; cat.settle(); camOff.set(0, 0, 0); cy = view; cp = .11; Object.assign(inp, { x: 0, y: 0, run: false, crouch: false, sense: false, eat: false, pounce: false }); document.querySelectorAll('.tb').forEach(b => b.classList.remove('on'));
  weather = 0; mood(); G = { hp: 100, food: 62, st: 1, kills: 0, pts: 0, t: 0, air: false, cd: 0, grab: null, slow: 1, slowT: 0, eatT: 0, tip: 0, seen: 0, noise: 0, heart: 0, tried: 0, miss: 0, won: false, kc: null, hurt: 0, breath: 1, edge: 0 }; wind.a = view + 2.6; state = 'play';
  for (let i = 0; i < 3; i++) herd(i === 0 ? 46 : 0); goalUI(); big(CATS[kind].name, W_().goal, 3.6); lock(); $('c').focus({ preventScroll: true });
}
$('go').onclick = () => { if (!busy) begin(); };
const goalUI = () => { $('gN').innerHTML = G.won ? icon('paw') + G.kills : Array.from({ length: GOAL }, (_, i) => icon('paw')).join(''); [...$('gN').children].forEach((e, i) => e.classList.toggle('on', G.won || i < G.kills)); $('gN').setAttribute('aria-label', G.won ? `${G.kills} צידים` : `${G.kills} מתוך ${GOAL} צידים`); $('gS').textContent = `${G.pts} נקודות, שיא ${Math.max(+store.get('best_' + kind, 0), G.pts)}`; };
function over(win) { state = 'over'; const b = Math.max(+store.get('best_' + kind, 0), G.pts); store.set('best_' + kind, b); held = false; document.exitPointerLock?.(); $('pT').textContent = W_().lost; $('keys').style.display = 'none'; $('pD').textContent = `${CATS[kind].name} צד ${G.kills} פעמים וצבר ${G.pts} נקודות. שיא: ${b}.`; $('res').textContent = 'נסה שוב'; $('back').hidden = false; setTimeout(() => { if (state === 'over') $('pause').classList.remove('hide'); }, 2600); }
function roar() { if (G.roarCd > 0 || G.air || G.grab || cat.over) return; G.roarCd = 5; cat.play('roar', 0, 2.55, 1); snd.roar(kind); for (const h of herds) for (const p of h.m) if (!p.dead && p.pos.distanceTo(cat.pos) < 130) scare(h); }

// ---------- prey ----------
// the last hunt: the strongest animal of a herd steps forward. It is bigger, warier and fights harder.
const lastHunt = () => G.kills === GOAL - 1 && !G.won;
const SMALL = new Set(['lynx', 'caracal', 'sand', 'leopard', 'ocelot', 'clouded']);
const chiefOf = () => SPECIES[kind].prey.find(n => PREY[n].big > 0) || SPECIES[kind].prey.find(n => PREY[n].chief), leads = k => PREY[k].big > 0 || k === chiefOf();
function crown() {
  if (!lastHunt() || herds.some(h => h.m.some(p => p.lead && !p.dead))) return;
  let best = null, bd = 1e9; for (const h of herds) { if (!h.live || !leads(h.k)) continue; const d = h.c.distanceTo(cat.pos); if (d > 45 && d < bd && h.m.every(p => p.state !== 'held')) { bd = d; best = h; } } if (!best) return;
  const p = best.m.find(p => !p.dead && p.scale === 1) || best.m.find(p => !p.dead); p.lead = true; p.scale = 1.16; p.group.scale.setScalar(1.16); if (!G.led) { G.led = true; say(p.P.big ? `הציד האחרון. מנהיג העדר, ${p.P.name} ענק, נראה במרחק ${Math.round(bd)} מטרים.` : `הציד האחרון. ${p.P.name} ענקית נראתה במרחק ${Math.round(bd)} מטרים.`, 6); }
}
const nameOf = p => p.lead ? (p.P.big ? 'מנהיג העדר' : `${p.P.name} ענקית`) : p.P.name;
function herd(dist) {
  const list = SPECIES[kind].prey, k = lastHunt() ? chiefOf() : Math.random() < .68 ? list[0] : list[1], P = PREY[k];
  for (let i = 0; i < 90; i++) {
    const a = dist ? view + (Math.random() - .5) * 1.1 : Math.random() * 6.283, d = dist ? dist + Math.random() * 30 : (Math.abs(angDiff(a, cy)) < .8 && i < 60 ? 130 : 72) + Math.random() * 35, x = cat.pos.x + Math.sin(a) * d, z = cat.pos.z + Math.cos(a) * d; if (Math.hypot(x, z) > 780 || terrain.slope(x, z) > .5 || terrain.avoid(x, z) || flora.cover({ x, z }, 3) > 0) continue;
    const h = { k, m: [], c: V(x, 0, z), t: 0, calm: 1, id: Math.random() }, n = P.herd[0] + Math.floor(Math.random() * (P.herd[1] - P.herd[0] + 1)); for (let j = 0; j < n; j++) { const p = factory.make(k), b = Math.random() * 6.28, r = 2 + Math.random() * (P.small ? 6 : 9); p.place(x + Math.cos(b) * r, z + Math.sin(b) * r, terrain); flora.collide(p.pos, P.r); p.herd = h; h.m.push(p); prey.push(p); scene.add(p.group); if (P.big > 0 && n > 1 && j === n - 1) { p.scale = .86; p.group.scale.setScalar(.86); } p.yv = 0; } herds.push(h); return h;
  } return null;
}
function scare(h) { for (const p of h.m) if (!p.dead && p.state !== 'held' && p.state !== 'flee') { p.state = 'flee'; p.run = 0; p.sus = 1; p.react = Math.random() * .35; p.head = null; } if (h.m[0] && !h.cry) { h.cry = 6; snd.bleat(PREY[h.k].voice, clamp(1 - h.c.distanceTo(cat.pos) / 160, .1, 1)); } }
function perceive(p, dt) {
  const dx = cat.pos.x - p.pos.x, dz = cat.pos.z - p.pos.z, d = Math.hypot(dx, dz), S = cat.S, P = p.P; if (d > 150) { p.sus = Math.max(0, p.sus - dt * .2); return d; }
  const facing = Math.cos(angDiff(Math.atan2(dx, dz), p.yaw)), cr = G.swim ? .8 : cat.crouch, /* only the head shows above the water */ still = cat.sp < .2, hard = (.70 + Math.min(G.kills, 6) * .08) * TIMES[hour].sight * (1 - .5 * weather);
  const range = (still ? lerp(46, 19, cr) : cat.sp > 6 ? 105 : lerp(60, 78, smooth(cat.S.walk, cat.S.trot, cat.sp))) * (1 - cr * .66) / Math.sqrt(S.stealth) * P.sense * (p.lead ? 1.18 : 1) * hard; let see = smooth(range, range * .22, d) * (facing > .1 ? 1 : facing > -.55 ? .55 : .08) * (p.state === 'graze' && p.sus < .3 ? .7 : 1.2); if (see > 0.01) { if (p.blk === undefined || (p.bt -= dt) < 0) { p.bt = .3 + Math.random() * .2; p.blk = flora.blocked(cat.pos, p.pos); } if (p.blk) see *= .06; see *= 1 - .55 * Math.max(flora.cover(cat.pos, 1.6), flora.thicket(cat.pos)) * (cr * .6 + .4); }
  const hear = smooth(1, .1, d / (6 + cat.sp * cat.sp * .42 * (1 - cr * .5) / S.stealth * hard)) * 1.1; const wd = Math.cos(angDiff(Math.atan2(-dx, -dz), wind.a)); p.scent = wd > .72 && d < 75; const smell = p.scent ? smooth(75, 18, d) * .42 * (1 - .6 * weather) / S.stealth : 0;
  const r = see * (.62 - .24 * cr) + hear + smell; p.sus = clamp(p.sus + (r > .02 ? r * (cat.sp < cat.S.trot ? .50 : 1) : -.17) * dt, 0, 1.05); if (d < 3.2 * (1 - cr * .45) && !p.blk) p.sus = Math.max(p.sus, p.sus + dt * 2.5); return d;
}
// turn with some weight: the turning speed itself eases in and out
function steer(b, to, max, dt) { b.yv = damp(b.yv || 0, clamp(angDiff(to, b.yaw) * 5, -max, max), 9, dt); b.yaw += b.yv * dt; }
function preyAI(dt) {
  let mx = 0, near = 1e9, tgt = null;
  for (const h of herds) {
    h.cry = Math.max(0, (h.cry || 0) - dt); let live = 0; const c = V(); for (const p of h.m) if (!p.dead) { live++; c.add(p.pos); } if (live) h.c.copy(c.divideScalar(live)); h.live = live;
    for (const p of h.m) {
      if (p.dead) { p.update(dt, terrain, flora, cam.position); if (p.eaten) { p.gone = (p.gone || 0) + dt * .12; } continue; }
      const P = p.P, d = perceive(p, dt); if (p.state !== 'flee' && p.state !== 'held') mx = Math.max(mx, p.sus); if (d < near && p.state !== 'held') { near = d; tgt = p; }
      if (p.state === 'held') { }
      else if (p.state === 'flee') {
        p.react -= dt; if (p.react < 0) {
          p.run += dt; const top = P.run * (p.run > 13 ? .72 : 1) * (p.hurtT > 0 ? .8 : 1); p.look = null; p.sp = p.sp > top ? Math.max(top, p.sp - dt * 5) : Math.min(top, p.sp + dt * 10);
          p.rt = (p.rt || 0) - dt; if (p.rt < 0) { // choose the best escape heading
            p.rt = .22; const away = Math.atan2(p.pos.x - cat.pos.x, p.pos.z - cat.pos.z); let b = -99, bh = away; for (let i = -5; i <= 5; i++) { const a = away + i * .28 + (P.big === 0 ? Math.sin(p.run * 3.1 + p.id) * .7 : 0), x = p.pos.x + Math.sin(a) * 11, z = p.pos.z + Math.cos(a) * 11; let s = Math.cos(i * .28) * 1.1 - terrain.slope(x, z) * 1.5 - Math.max(0, (terrain.base(x, z) - terrain.base(p.pos.x, p.pos.z)) / 11) * .8 - Math.abs(angDiff(a, p.yaw)) * .22; if (terrain.avoid(x, z)) s -= terrain.wet ? 2.2 : .5; if (Math.hypot(x, z) > 850) s -= 1.4 * Math.cos(a - Math.atan2(x, z)); if (flora.blocked(p.pos, { x, z })) s -= .7; for (const o of h.m) if (o !== p && !o.dead) { const q = Math.hypot(o.pos.x - x, o.pos.z - z); if (q < 3) s -= .3; } if (s > b) { b = s; bh = a; } } p.head = bh;
          }
          steer(p, p.head ?? p.yaw, 3.6, dt); if (p.camD < (P.big ? 130 : 60) && (p.dust = (p.dust || 0) - dt) < 0) { const f = p.camD > 60; p.dust = f ? .12 : .045; const b = Math.random() * p.sp * p.dust; snow.burst(V(p.pos.x - Math.sin(p.yaw) * b, p.pos.y + .06, p.pos.z - Math.cos(p.yaw) * b), 1, .7, (P.big ? .15 + .10 * P.size : .07) * (f ? 1.7 : 1), 1.1, { x: Math.sin(p.yaw) * p.sp * .10, z: Math.cos(p.yaw) * p.sp * .10 }, 0, P.big ? 1.5 : .9); }
          if (p.run > 9 && d > 95) { p.state = 'graze'; p.sus = .25; p.goal = null; p.timer = 5 + Math.random() * 5; p.home.copy(p.pos); }
        }
      } else {
        if (p.sus > 1 || (p.sus > .8 && d < 8)) { scare(h); if (!p.blk && d < 60) G.seen++; if (state === 'play' && d < 120 && !G.grab && !G.air && !G.kp) { G.miss++; if (G.miss <= 3) say(p.scent ? 'הריחו אותך. התקרב כשהרוח נושבת אליך.' : cat.crouch < .5 ? 'ראו אותך. התגנב נמוך יותר.' : 'הטרף ברח. חכה שיירגע ונסה שוב.', 4.5); } continue; }
        if (p.sus > .42) { p.sp = Math.max(0, p.sp - dt * 4); const a = Math.atan2(cat.pos.x - p.pos.x, cat.pos.z - p.pos.z); p.look = cat.pos; if (Math.abs(angDiff(a, p.yaw)) > 1.3) steer(p, a, .9, dt); p.state = 'alert'; }
        else {
          p.state = 'graze'; p.look = p.sus > .2 ? cat.pos : null; p.timer -= dt; if (p.timer < 0) { p.timer = 5 + Math.random() * 11; p.goal = Math.random() < .5 ? null : V(h.c.x + (Math.random() - .5) * 20, 0, h.c.z + (Math.random() - .5) * 20); if (p.goal && (terrain.slope(p.goal.x, p.goal.z) > .6 || terrain.avoid(p.goal.x, p.goal.z))) p.goal = null; }
          if (p.goal) { const a = Math.atan2(p.goal.x - p.pos.x, p.goal.z - p.pos.z), D = Math.hypot(p.goal.x - p.pos.x, p.goal.z - p.pos.z); steer(p, a, .9, dt); p.sp = damp(p.sp, P.walk * clamp(1.2 - Math.abs(angDiff(a, p.yaw)) * .6, .35, 1), 2.5, dt); if (D < 1) p.goal = null; } else p.sp = Math.max(0, p.sp - dt * (p.sp > 2 ? 4.5 : 1.8));
        }
      }
      p.hurtT = Math.max(0, (p.hurtT || 0) - dt); p.update(dt, terrain, flora, cam.position);
      if (p.sp > .3 && p.camD < 32 && P.big > 0) { p.td = (p.td || 0) + p.sp * dt; if (p.td > (p.sp > 5 ? .9 : .42)) { p.td = 0; p.tl = !p.tl; const s = p.tl ? .11 : -.11; trail.stamp(p.pos.x + Math.cos(p.yaw) * s, p.pos.z - Math.sin(p.yaw) * s, -p.yaw, .13, 1); } }
    }
  }
  crown();
  // herds that are gone make room for new ones
  for (let i = herds.length - 1; i >= 0; i--) { const h = herds[i]; if (h.c.distanceTo(cat.pos) > 260 && h.live && !h.m.some(p => (p.dead || p.state === 'held') && p.pos.distanceTo(cat.pos) < 160) || h.m.every(p => p.dead && (p.gone > 1 || p.pos.distanceTo(cat.pos) > 140))) { for (const p of h.m) { drop(p); prey.splice(prey.indexOf(p), 1); } herds.splice(i, 1); } }
  if (herds.filter(h => h.live).length < 3 && (G.spawn = (G.spawn || 0) - dt) < 0) { G.spawn = .6; herd(0); } return { mx, near, tgt };
}

// ---------- the player ----------
const sideOf = p => (cat.pos.x - p.pos.x) * Math.cos(p.yaw) - (cat.pos.z - p.pos.z) * Math.sin(p.yaw) < 0 ? -1 : 1;
function catchPrey(p) {
  G.air = false; cat.vel.set(0, 0, 0); snd.impact(); snow.burst(p.center(), 26, 2.6, .22, 1.3); G.hitT = .25; const need = p.P.big * (p.lead ? 1.25 : 1) / cat.S.power; p.sp = Math.min(p.sp, 5); p.look = null; G.vy = 0; p.herdScared = scare(p.herd); p.state = 'held';
  if (need < .5) kill(p); else { G.grab = { p, m: .32, t: 0, need: clamp(need, .5, 1.3), side: sideOf(p) }; cat.play('attack', .10, .22, .4, false, 12); snd.growl(kind); $('ring').style.opacity = 1; $('rT').textContent = TOUCH ? 'הקש זינוק מהר' : 'הקש רווח מהר'; }
}
function kill(p) {
  $('ring').style.opacity = 0; const side = G.grab?.side || sideOf(p), up = G.grab ? cat.rear : 0; G.grab = null; if (!up) letGo(); p.kill(); snd.growl(kind); snd.tone(48, .6, .8, 30); G.slowT = .55; G.kc = { a: p.P.big ? p.yaw + (Math.random() < .5 ? .5 : 2.6) * side : cat.yaw + 2.1, t: 0, p }; G.kills++; G.dropFrom = cat.pos.clone(); G.kp = { p, side, t: 0, up }; if (!up) cat.play('eat', .9, 2.0, 1.1); G.hold = 1.35;
  const stealthy = p.sus < 1 || p.run < 2.5, b = p.P.pts * (p.lead ? 2 : 1) + (stealthy ? 40 : 0); G.pts += b; p.food = p.P.food; goalUI(); big(nameOf(p), stealthy ? `מארב מושלם, ${b} נקודות` : `${b} נקודות`, 2.8); snow.burst(p.center(), 40, 3.2, .26, 1.1); body(p, _b); trail.stamp(_b.x, _b.z, 0, 1.5 * Math.max(.3, p.P.size), 2); msgT = 0; G.aim = null; store.set('best_' + kind, Math.max(+store.get('best_' + kind, 0), G.pts));
  if (G.kills === GOAL && !G.won) { G.won = true; setTimeout(() => { if (state === 'play') { big(W_().won, `${G.pts} נקודות. ${W_().land} שלך, המשך לצוד כרצונך.`, 7); goalUI(); } }, 4200); }
}
function pounce() {
  if (G.grab) { G.grab.m += .105 / G.grab.need; G.grab.tap = .12; cat.jawOpen = 1; if (Math.random() < .3) snd.growl(kind); return; } if (G.air || G.swim || G.cd > 0 || G.hold > 0 || G.st < .08) return; const S = cat.S, reach = 5.2 * S.leap * (.75 + S.size * .3); let sp = Math.max(cat.sp * 1.12, 6.2 * S.leap), up = 3.5 * Math.sqrt(S.leap); let best = null, bd = reach * 1.9;
  for (const p of prey) if (!p.dead) { const dx = p.pos.x - cat.pos.x, dz = p.pos.z - cat.pos.z, d = Math.hypot(dx, dz), a = Math.abs(angDiff(Math.atan2(dx, dz), cat.yaw)); if (d < bd && a < (d < 3 ? 1.5 : .85)) { best = p; bd = d; } }
  G.aim = best; if (best) { const tf = 2 * up / 13.5, fl = best.state === 'flee', bs = fl ? Math.min(best.P.run, best.sp + 5 * tf) : best.sp, px = best.pos.x + Math.sin(best.yaw) * bs * tf * .9, pz = best.pos.z + Math.cos(best.yaw) * bs * tf * .9, a = Math.atan2(px - cat.pos.x, pz - cat.pos.z), D = Math.hypot(px - cat.pos.x, pz - cat.pos.z); cat.yaw = a; sp = clamp(D / tf, 3, Math.max(reach / tf, cat.sp * 1.25, fl ? S.run * 1.1 : 0)); }
  { const tf = 2 * up / 13.5, D = sp * tf, dh = terrain.height(cat.pos.x + Math.sin(cat.yaw) * D, cat.pos.z + Math.cos(cat.yaw) * D) - cat.pos.y; up += clamp(dh / tf, -1.5, 5); }
  cat.vel.set(Math.sin(cat.yaw) * sp, up, Math.cos(cat.yaw) * sp); G.air = true; G.airT = 0; G.airN = 2 * up / 13.5; G.vy = up; cat.yv = 0; G.st = Math.max(0, G.st - .16); G.cd = .75; inp.crouch = false; $('tC')?.classList.remove('on'); cat.play('attack', 0, .26, 1, false, 15); cat.jawOpen = .8; snd.whoosh(); if (!SMALL.has(kind)) snd.growl(kind); snow.burst(cat.pos, 16, 1.7, .13 * S.size, 1.1);
}
const letGo = () => { for (const l of cat.legs) l.hold = null; };
function player(dt, info) {
  const S = cat.S, g = G; g.cd -= dt; g.roarCd = Math.max(0, (g.roarCd || 0) - dt); g.hold = Math.max(0, (g.hold || 0) - dt);
  let ix = inp.x, iy = inp.y; if (keys.has('KeyW') || keys.has('ArrowUp')) iy += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) iy -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1; let m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; m = 1; }
  let run = inp.run || keys.has('ShiftLeft') || keys.has('ShiftRight'); if (run && m > .3 && inp.crouch) { inp.crouch = false; $('tC').classList.remove('on'); } if (g.tired) { run = false; if (g.st > .28) g.tired = false; }
  if (inp.pounce) { inp.pounce = false; if (!g.grab && !g.air && cat.sp < 3 && !g.wind && g.cd <= 0 && !(g.hold > 0) && g.st >= .08) { g.wind = .11; } else if (!g.wind) pounce(); }
  if (g.wind) { g.wind -= dt; cat.dipV -= 26 * S.size * dt; if (g.wind <= 0) { g.wind = 0; pounce(); } }
  const old = cat.yaw; let target = 0;
  if (g.grab) {
    const b = g.grab, p = b.p; b.t += dt; b.m -= dt * .13; b.tap = Math.max(0, (b.tap || 0) - dt); p.sp = Math.max(.35, p.sp - dt * 7); p.yaw += Math.sin(b.t * 4.2) * dt * .9; p.pos.x += Math.sin(p.yaw) * p.sp * dt; p.pos.z += Math.cos(p.yaw) * p.sp * dt; flora.collide(p.pos, p.P.r); p.pos.y = terrain.height(p.pos.x, p.pos.z);
    // up on the hind legs, forepaws over the back, jaws at the neck
    const k = p.P.size * p.scale, sx = Math.cos(p.yaw) * b.side, sz = -Math.sin(p.yaw) * b.side, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), w = .20 * k + .74 * S.size; _t.set(p.pos.x + sx * w + fx * .10 * k, 0, p.pos.z + sz * w + fz * .10 * k); const e = 1 - Math.exp(-9 * dt); cat.pos.x += (_t.x - cat.pos.x) * e; cat.pos.z += (_t.z - cat.pos.z) * e; const gy = terrain.height(cat.pos.x, cat.pos.z); cat.pos.y = damp(cat.pos.y, gy, 9, dt); cat.yaw += angDiff(Math.atan2(-sx, -sz) + b.side * .22, cat.yaw) * e; cat.sp = 0; cat.rear = damp(cat.rear, clamp((1.30 * k - .62 * S.size) / S.size * .55, .12, .62) + Math.sin(b.t * 9) * .02, 7, dt);
    b.in = Math.min(1, (b.in || 0) + dt * 5); for (const n of [0, 1]) { const l = cat.legs[n], q = (n ? -1 : 1) * b.side * .16 * k; l.hold ||= V(); l.hold.set(p.pos.x + fx * (.18 * k + q) - sx * .10 * k, p.pos.y + 1.26 * k, p.pos.z + fz * (.18 * k + q) - sz * .10 * k); l.hk = smooth(0, 1, b.in); }
    cat.jawOpen = damp(cat.jawOpen, b.tap > 0 ? .75 : .3, 14, dt); if (Math.random() < dt * 14) snow.burst(p.pos, 3, 1.5, .16, 1);
    $('rC').style.strokeDashoffset = 402 * (1 - clamp(b.m, 0, 1)); if (b.m >= 1) kill(p); else if (b.m <= 0 || b.t > 7) { $('ring').style.opacity = 0; g.grab = null; p.state = 'flee'; p.react = 0; p.run = 0; p.sp = 4; p.hurtT = 9; letGo(); g.hp -= 14 * p.P.big + 4; g.hurt = 1; cat.stop(); g.cd = 1.2; snd.impact(); say('הטרף השתחרר ובעט. הוא פצוע ואיטי יותר, רדוף אחריו!', 4.5); }
    cat.update(dt, terrain, { loose: .2, neck: .25, head: .15 }); return;
  }
  if (g.kp && g.kp.up) { // still holding on while the prey goes down
    const q = g.kp, k = q.p.P.size * q.p.scale; q.p.body(_t); cat.rear = q.up * (1 - smooth(.10, .75, q.t)); for (const n of [0, 1]) { const l = cat.legs[n]; if (!l.hold) continue; const o = (n ? -1 : 1) * q.side * .16 * k + .18 * k; l.hold.set(_t.x + Math.sin(q.p.yaw) * (o + .25 * k), _t.y + .16 * k, _t.z + Math.cos(q.p.yaw) * (o + .25 * k)); l.hk = 1 - smooth(.25, .70, q.t); } if (q.t > .35 && cat.over?.k !== 'eat') cat.play('eat', 1.0, 2.0, 1, false, 6); if (q.t > .72) { q.up = 0; letGo(); } cat.jawOpen = .4; } else cat.rear = damp(cat.rear, 0, 6, dt);
  if (g.kp) { // drag the prey down: it falls towards the cat, the cat backs off as it falls
    const { p } = g.kp; g.kp.t += dt; const F = g.kp.side, sx = Math.cos(p.yaw) * F, sz = -Math.sin(p.yaw) * F, k = p.P.size, hare = p.P.big === 0, f = smooth(.15, 1.1, g.kp.t), w = hare ? 0 : lerp(.22 * k, (F > 0 ? .14 : .34) * k, f) + .72 * S.size, l = hare ? 0 : lerp(.50, .30, f) * k; body(p, _b); _t.set(_b.x + sx * w + Math.sin(p.yaw) * l, 0, _b.z + sz * w + Math.cos(p.yaw) * l); if (hare) { _t.x -= Math.sin(cat.yaw) * .66 * S.size; _t.z -= Math.cos(cat.yaw) * .66 * S.size; }
    const e = 1 - Math.exp(-7 * dt); cat.pos.x += (_t.x - cat.pos.x) * e; cat.pos.z += (_t.z - cat.pos.z) * e; cat.pos.y = damp(cat.pos.y, terrain.height(cat.pos.x, cat.pos.z), 12, dt); if (!hare) cat.yaw += angDiff(Math.atan2(-sx, -sz), cat.yaw) * e; if (g.kp.t > 1.7) g.kp = null;
  }
  // eating
  let carc = null, cd = 1e9; for (const p of prey) if (p.dead && !p.eaten) { const d = body(p, _b).distanceTo(cat.pos); if (d < cd) { cd = d; carc = p; } }
  const canEat = carc && cd < 1.6 + carc.P.size * .9 && !g.air && !(g.hold > 0); const eat = canEat && (inp.eat || keys.has('KeyE'));
  if (eat || (g.eating && canEat && m < .2)) {
    if (!g.eating) { g.eating = true; g.meal = carc; cat.play('eat', .9, 4.4, .8, true, 5); if (g.tip < 9) { say('כל ביס מחזיר שובע וחיים.', 3); g.tip = 9; } } cat.sp = damp(cat.sp, 0, 10, dt); const f = Math.min(dt * 9, carc.food); carc.food -= f; g.food = Math.min(100, g.food + f); g.hp = Math.min(100, g.hp + f * .6); body(carc, _b); const a = Math.atan2(_b.x - cat.pos.x, _b.z - cat.pos.z), D = (carc.P.big ? .20 * carc.P.size : 0) + .72 * S.size, mv = (cd - D) * Math.min(1, dt * 4); cat.pos.x += Math.sin(a) * mv; cat.pos.z += Math.cos(a) * mv; cat.pos.y = terrain.height(cat.pos.x, cat.pos.z); cat.yaw += angDiff(a, cat.yaw) * Math.min(1, dt * 5); cat.jawOpen = .35 + .35 * Math.sin(g.t * 11); if ((g.mt = (g.mt || 0) - dt) < 0) { g.mt = .28 + Math.random() * .2; snd.munch(); }
    if (carc.food <= 0 || g.food >= 100 && carc.food < 1) { carc.eaten = true; g.eating = false; cat.stop(); say(g.kills < GOAL ? `שבעת. ${W_().big}, חפש את הטרף הבא.` : 'שבעת.', 4); } if (g.food >= 100) { g.eating = false; carc.eaten = true; cat.stop(); }
  } else if (g.eating) { g.eating = false; cat.stop(); }
  act('E', canEat && !g.eating ? (TOUCH ? 'לחץ על אכילה' : 'אכול') : '');
  // locomotion
  if (!g.air) {
    let moved = false; const locked = g.eating || g.hold > 0 || (cat.over && cat.over.k === 'roar');
    if (cat.over && cat.over.k === 'roar') { cat.jawOpen = .22 * smooth(.2, .6, cat.over.t) * smooth(2.4, 1.6, cat.over.t); if (cat.over.done || m > .05 && cat.over.t > 1.3) cat.stop(); if (Math.random() < dt * 20) breath(1.4); } else if (cat.over && cat.over.k === 'eat' && !g.eating && !(g.hold > 0)) cat.stop(); else if (cat.over && cat.over.k === 'attack') cat.stop();
    if (m > .05 && !locked) {
      const wy = cy - Math.atan2(ix, iy), da = angDiff(wy, cat.yaw), rt = lerp(cat.sp < .5 ? 1.9 : 2.5, 2.1, clamp(cat.sp / S.run, 0, 1)); cat.yv = damp(cat.yv || 0, clamp(da * 6, -rt, rt), 11, dt); cat.yaw += cat.yv * dt; moved = true;
      const [gx, gz] = terrain.grad(cat.pos.x, cat.pos.z, 1), up = gx * Math.sin(cat.yaw) + gz * Math.cos(cat.yaw); target = (inp.crouch ? S.walk * .9 : run ? S.run : g.tired && (inp.run || keys.has('ShiftLeft')) ? S.trot : S.walk) * m * clamp(1 - up * .45, .25, 1.12) * clamp(1.25 - Math.abs(da) * .45, .3, 1); if (terrain.onIce(cat.pos.x, cat.pos.z)) target *= .8; const wd = terrain.depth(cat.pos.x, cat.pos.z); if (wd > 0) target = Math.min(target * (1 - .4 * smooth(0, .5 * S.size, wd)), lerp(S.run, 2.1 + S.size * .8, smooth(.2 * S.size, .7 * S.size, wd))); if (g.food < 12) target *= .85; if (up > 1.7) target = 0;
    }
    if (!moved) { cat.yv = damp(cat.yv || 0, 0, 10, dt); if (!g.eating && !g.kp) cat.yaw += cat.yv * dt; } cat.sp = target > cat.sp ? Math.min(target, cat.sp + S.accel * dt * (terrain.onIce(cat.pos.x, cat.pos.z) ? .4 : 1)) : Math.max(target, cat.sp - (target < .1 ? 11 : 8) * dt * (terrain.onIce(cat.pos.x, cat.pos.z) ? .35 : 1));
    const px = cat.pos.x, pz = cat.pos.z; cat.pos.x += Math.sin(cat.yaw) * cat.sp * dt; cat.pos.z += Math.cos(cat.yaw) * cat.sp * dt; const h = terrain.float(cat.pos.x, cat.pos.z, .68 * S.size); g.swim = h > terrain.height(cat.pos.x, cat.pos.z) + .02; if (g.swim) { inp.crouch = false; $('tC')?.classList.remove('on'); if ((g.pad = (g.pad || 0) - dt) < 0) { g.pad = .55; snd.step(.5, 4); if (cat.sp > .5) snow.burst(_t.set(cat.pos.x + Math.sin(cat.yaw) * .5 * S.size, terrain.lake + .02, cat.pos.z + Math.cos(cat.yaw) * .5 * S.size), 6, .7, .03, 1.6, null, 2, .6); } } cat.pos.y = damp(cat.pos.y, h, 26, dt); if (cat.pos.y < h - .15) cat.pos.y = h - .15; if (!g.eating && !g.kp) cat.jawOpen = damp(cat.jawOpen, cat.over?.k === 'roar' ? cat.jawOpen : cat.sp > S.trot * 1.3 || g.st < .3 ? .22 + .06 * Math.sin(g.t * 9) : 0, 6, dt);
    if (cat.sp < S.trot * 1.3 && !g.swim && !g.kp) flora.skirt(cat.pos, cat.yaw, .62 * S.size, .16 * S.size, .40 * S.size, dt * (cat.sp > .2 ? 5 : 2));
    const hit = flora.collide(cat.pos, .30 * S.size); if (hit && cat.sp > 5) cat.sp *= 1 - dt * 4;
    // walking straight into a trunk: slip around it instead of standing still
    if (hit && moved && (cat.pos.x - px) * Math.sin(cat.yaw) + (cat.pos.z - pz) * Math.cos(cat.yaw) < cat.sp * dt * .4) { const c = Math.cos(cat.yaw), s = Math.sin(cat.yaw); if (!(g.stuck > 0)) g.slip = hit.t === 2 ? Math.sign(Math.cos(hit.a) * c + Math.sin(hit.a) * s || 1) * (Math.abs(s * Math.cos(hit.a) - c * Math.sin(hit.a)) > .2 ? Math.sign(s * Math.cos(hit.a) - c * Math.sin(hit.a)) : (cat.pos.x - hit.x) * Math.cos(hit.a) - (cat.pos.z - hit.z) * Math.sin(hit.a) < 0 ? -1 : 1) : (cat.pos.x - hit.x) * c - (cat.pos.z - hit.z) * s < 0 ? -1 : 1; g.stuck = 1.2; } else g.stuck = (g.stuck || 0) - dt;
    if (hit && g.stuck > 0) { const v = Math.max(cat.sp, 1) * .8 * dt * g.slip; cat.pos.x += Math.cos(cat.yaw) * v; cat.pos.z -= Math.sin(cat.yaw) * v; }
  } else {
    g.airT += dt; cat.vel.y -= 13.5 * dt; g.vy = cat.vel.y; if (g.aim && !g.aim.dead) { const p = g.aim, dx = p.pos.x + Math.sin(p.yaw) * p.sp * .15 - cat.pos.x, dz = p.pos.z + Math.cos(p.yaw) * p.sp * .15 - cat.pos.z, D = Math.hypot(dx, dz), v = Math.hypot(cat.vel.x, cat.vel.z); if (D > .3 && Math.abs(angDiff(Math.atan2(dx, dz), cat.yaw)) < .9) { const k = Math.min(1, dt * 5), nv = Math.min(v + dt * (p.state === 'flee' ? 9 : 5), Math.max(v, S.run * (p.state === 'flee' ? 1.15 : .95))); cat.vel.x += (dx / D * nv - cat.vel.x) * k; cat.vel.z += (dz / D * nv - cat.vel.z) * k; cat.yaw = Math.atan2(cat.vel.x, cat.vel.z); } } cat.pos.addScaledVector(cat.vel, dt); if (flora.collide(cat.pos, .3 * S.size, .4)) { cat.vel.x *= .5; cat.vel.z *= .5; } const h = terrain.float(cat.pos.x, cat.pos.z, .68 * S.size);
    for (const p of prey) if (!p.dead) { const d = Math.hypot(p.pos.x - cat.pos.x - Math.sin(cat.yaw) * .45 * S.size, p.pos.z - cat.pos.z - Math.cos(cat.yaw) * .45 * S.size); if (d < p.P.r + .62 * S.size + .30 && Math.abs(cat.pos.y - p.pos.y) < 1.7) { catchPrey(p); cat.update(dt, terrain, { air: true, leap: .7 }); return; } }
    if (cat.pos.y <= h && g.airT > .08) { cat.pos.y = h; g.air = false; cat.sp = Math.hypot(cat.vel.x, cat.vel.z) * (m > .1 ? .8 : .5); cat.vel.set(0, 0, 0); cat.stop(); g.cd = .5; snow.burst(cat.pos, 18, 2, .15 * S.size, .9); snd.step(2.6); if (g.aim) { scare(g.aim.herd); g.aim = null; } }
  }
  const R = Math.hypot(cat.pos.x, cat.pos.z); if (R > 900) { const k = 900 / R; cat.pos.x *= k; cat.pos.z *= k; if ((g.edge -= dt) < 0) { say(W_().edge, 3); g.edge = 8; } }
  // stamina, hunger, health
  const sprint = cat.sp > S.trot * 1.25 && !g.air; g.st = clamp(g.st + (sprint ? -dt / (11 * S.stamina) : g.air ? 0 : dt / (cat.sp < .3 ? 5.5 : 9)), 0, 1); if (g.st <= 0) { if (!g.tired) say('נגמר הכוח. האט רגע והסדר נשימה.', 3); g.tired = true; }
  g.food = Math.max(0, g.food - dt * (sprint ? .30 : .11)); if (g.food <= 0) g.hp -= dt * 1.5; else if (g.food > 45) g.hp = Math.min(100, g.hp + dt * .7); if (g.food < 18 && !g.warn) { g.warn = 1; say('הרעב מחליש אותך. צוד עכשיו.', 5); } if (g.food > 30) g.warn = 0;
  if (g.hp <= 0 && state === 'play') { g.hp = 0; cat.stop(); cat.sp = 0; over(); }
  cat.crouch = damp(cat.crouch, inp.crouch && !g.air ? 1 : 0, 6, dt); cat.lean = damp(cat.lean, clamp(angDiff(cat.yaw, old) / Math.max(dt, .001) * cat.sp * .010, -.28, .28), 7, dt);
  cat.tgtLook = info.tgt && info.near < 55 && !g.eating ? info.tgt.center(_l) : null;
  cat.update(dt, terrain, { air: g.air, swim: g.swim && !g.air, vy: g.vy, leap: g.air ? clamp(g.airT / g.airN, 0, 1) : undefined, neck: g.kp && G.kc ? .2 : 0 });
  steps(dt); if ((g.breath -= dt) < 0) { g.breath = cat.sp > 6 ? .45 : 2.6 - (1 - g.st) * 1.8; breath(1); }
}
const _b = V(), body = (p, v) => { p.body(v); v.y = terrain.height(v.x, v.z); return v; };
const _t = V(), _l = V(), _m = V();
function steps() { const S = cat.S, wd = terrain.depth(cat.pos.x, cat.pos.z), ice = wd > .02 ? 4 : terrain.onIce(cat.pos.x, cat.pos.z) ? 1 : B.desert ? 2 : B.jungle ? 3 : 0; for (const l of cat.legs) if (l.step && cat.sp > .15) { trail.stamp(l.w.x, l.w.z, -cat.yaw, .105 * S.size * (l.front ? 1.1 : 1) + .012, 0); if (state === 'play') { snd.step((cat.crouch > .5 ? .35 : clamp(.5 + cat.sp * .1, .5, 1.7)) * (.6 + S.size * .4), ice); if (ice === 4) snow.burst(_b.set(l.w.x, terrain.lake + .02, l.w.z), cat.sp > 3 ? 14 : 4, .5 + cat.sp * .16, .025 + .02 * S.size, 2.2, { x: Math.sin(cat.yaw) * cat.sp * .2, z: Math.cos(cat.yaw) * cat.sp * .2 }, 2, .7); else if (cat.sp > 3) { const j = clamp((cat.sp - 3) / 5, 0, 1); snow.burst(l.w, 3 + j * 9 | 0, .35 + j + Math.max(0, cat.sp - 8) * .07, (.05 + .20 * j) * S.size + .02, .7 + j * .45, { x: Math.sin(cat.yaw) * cat.sp * (.12 + .10 * j), z: Math.cos(cat.yaw) * cat.sp * (.12 + .10 * j) }, 0, .8 + j * .7); if (j > .5) snow.burst(l.w, 7, 1.5, .012 + .012 * S.size, 1.5, { x: Math.sin(cat.yaw) * cat.sp * .16, z: Math.cos(cat.yaw) * cat.sp * .16 }, 3, .6); } } } if (cat.crouch > .6 && cat.sp > .3 && Math.random() < .25) trail.stamp(cat.pos.x, cat.pos.z, 0, .30 * S.size, 2); }
function breath(k) { if (B.desert || B.jungle) return; // no steam in warm air
  cat.mouth(_m); const s = cat.S.size, f = { x: Math.sin(cat.yaw), z: Math.cos(cat.yaw) }; _m.x += f.x * .22 * s; _m.z += f.z * .22 * s; snow.burst(_m, 5, .10 * k, .06 * s, .5, { x: f.x * .55 * k + f.x * cat.sp, z: f.z * .55 * k + f.z * cat.sp }, 1, 1.3); }

// ---------- camera ----------
const cPos = V(), cTgt = V(), camOff = V(), pose = { l: -1, r: 1, t: 1 }; let fov = 46, shake = 0; const KC = 2.4;
// how far the standing cat reaches to the left, to the right and upwards in its portrait
function measure() { const a = mview + Math.PI, c = Math.cos(a), n = -Math.sin(a), put = v => { v.sub(cat.pos); const x = v.x * c + v.z * n; pose.l = Math.min(pose.l, x); pose.r = Math.max(pose.r, x); pose.t = Math.max(pose.t, v.y); }; pose.l = pose.r = pose.t = 0; cat.group.updateMatrixWorld(true); for (const k in cat.B) put(cat.B[k].getWorldPosition(_m)); cat.mouth(_m); put(_m); }
function setCam(dt, snap) {
  const S = cat.S, s = S.size; let want, tgt, F = 48, dof = 0, foc = 4, mid = .42;
  if (state === 'menu') {
    const W = innerWidth, H = innerHeight, port = H > W, a = mview + Math.PI + Math.sin(U.uTime.value * .07) * .16, bx = i => $(i).getBoundingClientRect(), top = bx('worlds').bottom / H, tan = Math.tan((port ? 27.5 : 21) * Math.PI / 180), w = pose.r - pose.l + .30 * s, h = pose.t + (port ? .42 : .30) * s;
    // feet: where the paws stand, at: where the middle of the cat stands (parts of the picture)
    let D, feet, at = .5; if (port) { const low = bx('pick').top / H, room = Math.max(.2, low - top - .02); D = Math.max(h / (2 * tan * room), w / (2 * tan * W / H * .96)); feet = low - .012 - Math.max(0, room - h / (2 * tan * D)) * .35; }
    else { const l = bx('set').right / W, r = ($('cats').lastElementChild || $('cats')).getBoundingClientRect().left / W; at = clamp((l + r) / 2, .4, .6); feet = .70; D = Math.max(h / (2 * tan * .57), w / (2 * tan * W / H * clamp((r - l) * 1.4, .3, .56))); }
    const up = .55 * s + .04, sd = (pose.l + pose.r) / 2 - (at - .5) * 2 * tan * D * W / H, tilt = Math.atan((1 - 2 * feet) * tan) + Math.atan(up / D);
    tgt = V(cat.pos.x + Math.cos(a) * sd, cat.pos.y + up - Math.tan(tilt) * D, cat.pos.z - Math.sin(a) * sd); want = V(tgt.x + Math.sin(a) * D, cat.pos.y + up, tgt.z + Math.cos(a) * D); F = port ? 44 : 42; dof = .35; foc = D - .1; mid = port ? 1 - (feet + top) / 2 : .5;
  } else if (G.kc && G.kc.t < KC) {
    const k = G.kc; k.t += dt; if (k.t > 1.5 && (inp.x || inp.y || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE'].some(c => keys.has(c)))) k.t = KC; const p = body(k.p, _b), a = k.a + k.t * .16, D = 2.6 + k.p.P.size * 1.7; tgt = V((p.x + cat.pos.x) / 2, (p.y + cat.pos.y) / 2 + .5, (p.z + cat.pos.z) / 2); want = V(tgt.x + Math.sin(a) * D, tgt.y + .45, tgt.z + Math.cos(a) * D); F = 40; dof = .9; foc = D; if (!k.go) { k.go = 1; snap = true; } if (k.t >= KC) cy = Math.atan2(tgt.x - want.x, tgt.z - want.z);
  } else {
    lookT += dt; const v = clamp(cat.sp / S.run, 0, 1); if (lookT > 1.6 && cat.sp > 1.5 && !drag) { const a = angDiff(cat.yaw, cy); cy += a * (1 - Math.exp(-1.1 * dt)) * .8 * Math.max(0, Math.cos(a)) ** 2; } if (noLock && mx >= 0 && !paused && state === 'play') { const e = mx / innerWidth, w = e < .1 ? .1 - e : e > .9 ? .9 - e : 0; if (w) { cy += w * 22 * dt; lookT = 0; } } const cr = cat.crouch, D = (3.3 * s + .62) * zoom * (cam.aspect < 1 ? 1.4 : 1) * (1 - cr * .16) * (G.grab ? 1.25 : 1), e = cp + cr * .10 * (1 - smooth(.2, .7, cp)), sh = .20 * s; tgt = V(cat.pos.x - Math.cos(cy) * sh, cat.pos.y + (1.10 - cr * .26) * s + .05, cat.pos.z + Math.sin(cy) * sh); want = V(tgt.x - Math.sin(cy) * Math.cos(e) * D, tgt.y + Math.sin(e) * D, tgt.z - Math.cos(cy) * Math.cos(e) * D); tgt.x += Math.sin(cy) * 1.2 * s; tgt.z += Math.cos(cy) * 1.2 * s; F = 52 + v * v * 10 - cr * 4 + (G.air ? 4 : 0); foc = D + .4; dof = cr * .22 + inpS * .1;
    // a meal: step back and frame the cat together with what it eats, clear of the message line
    G.ek = damp(G.ek || 0, G.eating ? 1 : 0, 3, dt); if (G.ek > .01 && G.meal) { const p = body(G.meal, _b), k = G.ek * .5, x = (p.x - cat.pos.x) * k, z = (p.z - cat.pos.z) * k, bk = G.ek * (.5 + .45 * s); tgt.x += x; tgt.z += z; tgt.y -= .5 * s * G.ek; want.x += x - Math.sin(cy) * bk; want.z += z - Math.cos(cy) * bk; want.y += .25 * G.ek; }
  }
  const mn = (x, z) => Math.max(terrain.height(x, z), terrain.wet ? terrain.lake - .05 : -1e9) + .10 + .25 * S.size; want.y = Math.max(want.y, mn(want.x, want.z)); const sight = (a, y0, ts, up = 0) => { for (const t of ts) { const x = lerp(a.x, want.x, t), z = lerp(a.z, want.z, t), y = lerp(y0, want.y, t), h = mn(x, z) - .06 + up * t * t; if (y < h) want.y += (h - y) / t; } }; sight(tgt, state === 'menu' ? cat.pos.y + .5 * s : tgt.y, [.35, .6, .82]);
  if (state !== 'menu') { _m.copy(want); const sd = flora.aside(cat.pos, want, camOff); _m.x += sd[0]; _m.z += sd[1]; flora.collide(_m, .35, 0, 1); _m.sub(want).setY(0); camOff.lerp(_m, snap ? 1 : 1 - Math.exp(-7 * dt)); want.x += camOff.x; want.z += camOff.z; want.y = Math.max(want.y, mn(want.x, want.z), flora.over(cat.pos, cat.pos.y + .75 * s, want));
    // on steep ground no ridge may stand between the eye and the body of the cat, and the slope beside the eye stays out of the picture
    if (!(G.kc && G.kc.t < KC)) { const y0 = want.y, nx = Math.cos(cy) * .8, nz = -Math.sin(cy) * .8; want.y = Math.max(want.y, terrain.height(want.x + nx, want.z + nz) + .12, terrain.height(want.x - nx, want.z - nz) + .12); sight(cat.pos, cat.pos.y + .42 * s, [.22, .36, .5, .64, .78, .9], .30); want.y = Math.min(want.y, y0 + 2); } }
  if (snap) { cPos.copy(want); cTgt.copy(tgt); fov = F; } else { const k = state === 'menu' ? 3 : G.kc && G.kc.t < KC ? 4 : 13; if (k > 4 && !G.air) { const l = cat.sp * .5 / k; want.x += Math.sin(cat.yaw) * l; want.z += Math.cos(cat.yaw) * l; } /* a fast cat must not run away from the camera */ cPos.lerp(want, 1 - Math.exp(-k * dt)); cTgt.lerp(tgt, 1 - Math.exp(-(k + 5) * dt)); fov = damp(fov, F, 4, dt); }
  shake = damp(shake, G.grab ? .035 : G.air ? .004 : cat.sp > 8 ? .010 : 0, 6, dt); const t = U.uTime.value; cam.position.copy(cPos); cam.position.x += Math.sin(t * 31) * shake; cam.position.y += Math.sin(t * 37 + 1) * shake; cam.lookAt(cTgt); cam.fov = fov * (cam.aspect < 1 ? 1.25 : 1); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const u = post.fin.uniforms; u.foc.value = damp(u.foc.value, foc, snap ? 1e3 : 6, dt); u.dof.value = damp(u.dof.value, dof, snap ? 1e3 : 4, dt); post.eye.uniforms.mid.value = mid; state === 'menu' ? flora.uPose.value.set((pose.r - pose.l) / 2, .05) : flora.uPose.value.set(.42 * s, .30 * s);
}
let inpS = 0, trS = '';

// ---------- frame ----------
function world(dt) {
  U.uTime.value += dt; const t = U.uTime.value; U.uFall.value += dt * (B.jungle ? .10 + weather * 6 : 1); wind.a += Math.sin(t * .021) * dt * .02; const ws = (wind.s + weather * 5) * (1 + .3 * Math.sin(t * .4) + .2 * Math.sin(t * 1.13)); U.uWind.value.set(Math.sin(wind.a) * ws, Math.cos(wind.a) * ws); U.uDrift.value.addScaledVector(U.uWind.value, dt); U.uCenter.value.copy(cat.pos); if (terrain.wet) { const d = terrain.depth(cat.pos.x, cat.pos.z), r = terrain.rip.value; r.set(cat.pos.x, cat.pos.z, damp(r.z, d > .01 ? clamp(.3 + cat.sp * .35, 0, 1) : 0, 4, dt), 0); }
}
// Now and then a snowstorm crosses the mountain: the prey sees, hears and smells less, and so do you.
let weather = 0; const _hc = new T.Color(), _gc = new T.Color();
function sky2(dt) {
  const g = G; let to = 0; if (state === 'play') { g.next ??= 75 + Math.random() * 40; g.next -= dt; if (g.next < 0 && !g.storm && !g.grab) { g.storm = 38 + Math.random() * 14; say(W_().storm + ' הטרף רואה ושומע פחות, זה הזמן להתגנב.', 5.5); } if (g.storm) { g.storm -= dt; to = 1; if (g.storm <= 0) { g.storm = 0; g.next = 100 + Math.random() * 70; to = 0; say('הסופה נחלשת. הטרף שוב ערני.', 3.5); } } }
  const o = weather; weather += clamp(to - weather, -dt / 9, dt / 9); if (weather !== o) mood();
}
function mood() {
  const t = time(), dry = !!B.desert, wet = !!B.jungle, s = smooth(0, 1, weather); U.uStorm.value = s; U.uFog.value.x = lerp(B.fog, wet ? .0060 : .0085, s * s); U.uMist.value.x = t.mist[0] * (1 - s); { U.uShade.value = (t.shade ?? 0) * (1 - s); const h = U.uHor.value.copy(t.horizon), l = (h.r + h.g + h.b) / 3; h.lerp(wet ? _hc.setRGB(l * .74, l * .84, l * .82) : dry ? _hc.setRGB(l * (t.night ? 1.2 : 1.30), l * (t.night ? .95 : .90), l * (t.night ? .72 : .50)) : _hc.setRGB(l * (t.night ? .72 : .97), l, l * (t.night ? 1.35 : 1.05)), s * .85); } sun.intensity = t.sunI * (1 - .88 * s); scene.environmentIntensity = (wet ? t.night ? 2.6 : 1.75 : .95) * lerp(t.env ?? 1, 1.2, s); U.uGlow.value.copy(t.glow).multiplyScalar(1 - .75 * s); U.uSunCol.value.copy(t.sun).multiplyScalar((t.lum ?? 1) * (1 - .6 * s));
  snow.u.uAmt.value = lerp(B.snowfall, 1, s); snow.mesh.geometry.setDrawRange(0, Math.min(7000, Math.round(q.flakes * (1 + 3 * s))));
}
function hud(dt, info) {
  const g = G; $('bH').querySelector('i').style.width = g.hp + '%'; $('bF').querySelector('i').style.width = g.food + '%'; $('bS').querySelector('i').style.width = g.st * 100 + '%'; $('bS').style.opacity = g.st > .985 ? 0 : 1; $('bF').classList.toggle('low', g.food < 18); $('bH').classList.toggle('low', g.hp < 25);
  const s = clamp(info.mx, 0, 1); $('eye').style.opacity = s > .06 && bigT <= 0 ? 1 : 0; $('eR').setAttribute('y', 34 - 34 * s); $('eT').textContent = s > .75 ? 'כמעט נחשפת' : s > .42 ? 'הטרף דרוך' : 'חושד';
  const rel = angDiff(wind.a, cy); $('wA').setAttribute('transform', `rotate(${-rel * 57.3})`); const w = info.tgt && info.near < 150 ? Math.cos(angDiff(Math.atan2(info.tgt.pos.x - cat.pos.x, info.tgt.pos.z - cat.pos.z), wind.a)) : 0; $('wT').textContent = w > .72 ? 'הרוח מסגירה' : w < -.2 ? 'רוח טובה' : 'רוח';
  if (bigT > -.5 || g.grab) $('msg').style.opacity = 0; else { $('msg').style.opacity = msgT > 0 ? 1 : 0; msgT -= dt; } if ((bigT -= dt) < 0) $('big').style.opacity = 0;
  // the way to the nearest prey is always shown; the senses mark every animal around
  const M = $('marks'); while (M.children.length < 24) { const e = document.createElement('b'); e.innerHTML = '<i></i><span></span>'; M.append(e); } const t = info.tgt, W = innerWidth, H = innerHeight; let n = 0;
  if (t) { const a = angDiff(cy, Math.atan2(t.pos.x - cat.pos.x, t.pos.z - cat.pos.z)), s = `${nameOf(t)}, ${Math.round(info.near)} מ׳`; $('tA').setAttribute('transform', `rotate(${(a * 57.3).toFixed(1)})`); if (s !== trS) $('tT').textContent = trS = s; } $('track').style.opacity = t && !g.grab && !(g.kc && g.kc.t < KC) && !g.eating ? 1 : 0;
  const mark = (p, label, o) => { p.center(_m); const d = _m.distanceTo(cat.pos); _m.y += p.P.big ? 1 * p.P.size : .16 + p.P.size * .8; _m.project(cam); if (_m.z > 1 || Math.abs(_m.x) > .98 || Math.abs(_m.y) > .96 || n > 23) return; const e = M.children[n++], s = label ? `${Math.round(d)} מ׳` : ''; e.style.transform = `translate(${((_m.x * .5 + .5) * W).toFixed(1)}px,${((.5 - _m.y * .5) * H).toFixed(1)}px)`; e.style.opacity = o; if (e.s !== s) e.lastChild.textContent = e.s = s; };
  if (inpS > .1) { for (const h of herds) { let c = null, b = 260; for (const p of h.m) if (!p.dead) { const d = p.pos.distanceTo(cat.pos); if (d < b) { b = d; c = p; } } for (const p of h.m) if (!p.dead && (p === c || p.pos.distanceTo(cat.pos) < 260)) mark(p, p === c, inpS); } }
  else if (t && info.near > 7 && !g.grab && !g.air && !(g.kc && g.kc.t < KC)) mark(t, false, .8);
  if (g.led && !g.grab && inpS <= .1) for (const p of prey) if (p.lead && !p.dead && p !== t) mark(p, true, 1);
  for (; n < 24; n++) M.children[n].style.opacity = 0;
  // first steps
  const tips = [[2.8, () => TOUCH ? 'עקוב אחרי החץ למעלה אל הטרף. חושים מראים את כל העדרים.' : 'עקוב אחרי החץ למעלה אל הטרף. Q מראה את כל העדרים.'], [9, () => TOUCH ? 'הפעל התגנבות והתקרב לאט, נגד הרוח.' : 'לחץ C כדי להתגנב, והתקרב נגד הרוח.']]; if (g.tip < 2 && g.t > tips[g.tip][0]) { say(tips[g.tip][1](), 5.5); g.tip++; } if (g.tip === 2 && info.near < 13 && info.tgt && !info.tgt.dead) { say(TOUCH ? 'עכשיו! לחץ זינוק.' : 'עכשיו! לחץ רווח כדי לזנק.', 3.5); g.tip = 3; }
}
// long frames are simulated in short steps, so movement stays correct at any frame rate
function tick(dt) {
  if (state === 'load' || busy) return; dt = Math.min(dt, .14); const n = Math.max(1, Math.ceil(dt / .034)); if (!paused) for (let i = 0; i < n; i++) sim(dt / n, i === n - 1);
  const fd = post.fin.uniforms.fade; fd.value = Math.min(1, fd.value + dt * 1.6); draw();
}
function sim(dt, last) {
  {
    let sdt = dt; if (state !== 'menu') { if (G.slowT > 0) { G.slowT -= dt; G.slow = damp(G.slow, .28, 14, dt); } else G.slow = damp(G.slow, 1, 5, dt); sdt = dt * G.slow; }
    world(sdt); sky2(sdt); let info = { mx: 0, near: 1e9, tgt: null };
    if (state === 'play') { G.t += sdt; info = preyAI(sdt); player(sdt, info); inpS = damp(inpS, inp.sense || keys.has('KeyQ') || (G.senseT = (G.senseT || 0) - dt) > 0 ? 1 : 0, 8, dt); hud(dt, info); const near = smooth(45, 6, info.near) * (info.tgt && info.tgt.state !== 'flee' ? 1 : .5); snd.tension(near, cat.sp, weather, B.jungle, hour === 'night'); if (near > .25 && (G.heart -= dt) < 0) { G.heart = lerp(1.15, .55, near); snd.heart(); } }
    else if (state === 'over') { inpS = 0; cat.crouch = damp(cat.crouch, 1.25, 1.2, sdt); cat.jawOpen = 0; cat.sp = 0; cat.tgtLook = null; cat.update(sdt, terrain, { neck: .30, head: .25 }); preyAI(sdt); }
    else { cat.sp = 0; cat.tgtLook = Math.sin(U.uTime.value * .23) > -.35 ? _l.copy(cam.position) : null; cat.update(sdt, terrain); if ((G.breath = (G.breath || 1) - sdt) < 0) { G.breath = 3; breath(.8); } inpS = 0; }
    U.uSense.value = inpS; G.hurt = Math.max(0, (G.hurt || 0) - dt * .7); post.fin.uniforms.hurt.value = Math.max(G.hurt || 0, state === 'play' && G.hp < 30 ? (.35 + .15 * Math.sin(G.t * 4)) * (1 - G.hp / 30) + .1 : 0); setCam(dt);
    if (!last) return; trail.update(cat.pos); terrain.update(cam.position); flora.update(cat.pos); birds.update(dt, terrain, cat.pos);
    // keep the shadow map locked to its own texels so shadows never shimmer
    const f = V(); cam.getWorldDirection(f); f.y = 0; f.normalize(); const c = V().copy(cat.pos).addScaledVector(f, SR * .55), L = U.uSun.value, tx = 2 * SR / q.shadow, r = V(0, 1, 0).cross(L).normalize(), u = V().crossVectors(L, r), a = Math.round(c.dot(r) / tx) * tx - c.dot(r), b = Math.round(c.dot(u) / tx) * tx - c.dot(u); c.addScaledVector(r, a).addScaledVector(u, b); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(L, 130);
  }
}
function draw() {
  const pr = Math.min(Math.max(devicePixelRatio || 1, q.min), q.scale) * resScale, w = Math.max(2, Math.round(innerWidth * pr)), h = Math.max(2, Math.round(innerHeight * pr)); if (renderer.domElement.width !== w || renderer.domElement.height !== h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); } cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); post.size(w, h); snow.u.uH.value = h / (2 * Math.tan(cam.fov * Math.PI / 360)); renderer.info.reset(); post.render(scene, cam);
}
let last = 0, lod = 0, fr = [], wait = 0, was = 0, flat = 0, steady = false;
function setLod(n) { lod = n; cat.shells(n === 0 ? 1 : n === 1 ? .6 : .4); renderer.shadowMap.autoUpdate = n === 0; }
// Trade picture detail for a smooth frame rate. Every change costs a small pause, so changes are few, and
// steps that do not help (a display or battery saver that caps the rate) are taken back.
function adapt(dt) {
  if (steady || state === 'load' || busy || dt > .25 || document.hidden) { fr.length = 0; return; } fr.push(dt); if (fr.length < 60) return; fr.sort((a, b) => a - b); const m = fr[30]; fr.length = 0; if (wait-- > 0) return;
  if (was) { const helped = m < was * .94; was = 0; if (helped) flat = 0; else if (++flat >= 2) { resScale = 1; setLod(0); steady = true; return; } }
  if (chosen) { if (m > 1 / 38) { if (resScale > .7) { was = m; wait = 1; resScale = resScale > .9 ? .85 : .7; } else steady = true; } return; } // picked by hand: the look stays, only the number of pixels gives way
  if (m > 1 / 45) {
    was = m; wait = 1; const worst = resScale <= .55 && lod === 2;
    if (worst) { was = 0; steady = true; const n = { ultra: 'high', high: 'mid', mid: 'low' }[qName]; if (n) { store.set('q1', n); setQuality('auto'); } }
    else if (lod < 1) setLod(1); else if (resScale > .8) resScale = .75; else if (lod < 2) setLod(2); else resScale = .55;
  }
}
function loop(t) {
  requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; if (dt <= 0) return; if (lod && (odd = !odd)) renderer.shadowMap.needsUpdate = true; tick(dt); adapt(dt);
}
let odd = false;
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').classList.remove('hide'); $('lT').textContent = 'הגרפיקה נעצרה. רענן את הדף כדי להמשיך.'; });
window.__pk = { get G() { return G; }, get state() { return state; }, get cat() { return cat; }, get prey() { return prey; }, get herds() { return herds; }, terrain: () => terrain, flora: () => flora, birds: () => birds, storm(v) { weather = v; mood(); }, get weather() { return weather; }, renderer, cam, get post() { return post; }, U, setQuality, inp, keys, tick, draw, begin, setCat, catchPrey, scene, setCam, look(a, b) { cy = a; cp = b; lookT = 0; }, wind, hold: null };
(async () => { try { await init(); await setCat(kind); if (!qs.has('step')) requestAnimationFrame(t => { last = t; loop(t); }); window.__pk.ready = true; } catch (e) { console.error(e); $('lT').textContent = 'הטעינה נכשלה: ' + e.message; } })();
