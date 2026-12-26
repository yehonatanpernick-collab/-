// Street races: drive onto a chequered marker, pay the stake, beat three rivals through the checkpoints. Entirely optional.
import * as T from 'three';
import { U, clamp, TAU, angDiff } from './core.js';
import * as L from './layout.js';
import { Car, cars, SPEC, randCol } from './vehicles.js';
import { chase, Field, police } from './police.js';
import { T_ } from './traffic.js';
import { pay, earn, inv } from './loot.js';
import { fx } from './fx.js';
export const race = { on: null, best: {}, wins: 0, msg: null, big: null, snd: null, cat: null };
// nodes of the street grid, [i, j]
export const TRACKS = [
  { id: 'boul', n: 'שדרות הענבר', fee: 500, win: 3500, cls: ['sedan', 'muscle', 'suv'], v: 25, k: [[2, 4], [6, 4], [6, 7], [2, 7], [2, 4]] },
  { id: 'old', n: 'סיבוב העיר העתיקה', fee: 800, win: 5500, cls: ['muscle', 'sport', 'muscle'], v: 28, k: [[7, 5], [9, 5], [9, 2], [7, 2], [5, 2], [5, 5], [7, 5]] },
  { id: 'coast', n: 'ספרינט החוף', fee: 1200, win: 8000, cls: ['sport', 'sport', 'muscle'], v: 33, k: [[9, 8], [5, 8], [1, 8], [1, 5], [5, 5], [5, 8]] },
  { id: 'grand', n: 'הגביע הגדול', fee: 2500, win: 16000, cls: ['sport', 'sport', 'sport'], v: 37, k: [[1, 3], [5, 3], [9, 3], [9, 7], [5, 7], [1, 7], [1, 3]] }
];
let sc, ring, gate, F = [new Field(), new Field(), new Field()]; const node = ([i, j]) => { const [x, z] = L.warp(L.GU[Math.min(i, L.NU - 1)], L.GV[Math.min(j, L.NV - 1)]); return { x, z, y: L.ground(x, z).y }; };
export function initRaces(scene) {
  sc = scene; const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#15181a'; g.fillRect(i * 8, j * 8, 8, 8); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.repeat.x = 3;
  const m = new T.MeshBasicMaterial({ map: t, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false }); ring = new T.CylinderGeometry(3.4, 3.4, .55, 40, 1, true); for (const q of TRACKS) { q.p = q.k.map(node); const a = q.p[0], b = q.p[1], l = Math.hypot(b.x - a.x, b.z - a.z), s = (b.x - a.x) / l, k = (b.z - a.z) / l; q.s = s; q.c = k; q.yaw = Math.atan2(s, k); q.x = a.x + s * 24; q.z = a.z + k * 24; q.y = L.ground(q.x, q.z).y; q.m = new T.Mesh(ring, m); q.m.position.set(q.x, q.y + .5, q.z); q.m.visible = false; sc.add(q.m); q.len = q.p.reduce((n, p, i) => i ? n + Math.hypot(p.x - q.p[i - 1].x, p.z - q.p[i - 1].z) : 0, 0); }
  gate = new T.Group(); const pm = new T.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: .5, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }); const cy = new T.Mesh(new T.CylinderGeometry(8, 8, 7, 48, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying float k;void main(){k=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float k;void main(){gl_FragColor=vec4(1.,.55,.08,pow(1.-k,1.8)*.55);}' })); cy.position.y = 3.4; const ar = new T.Mesh(new T.ConeGeometry(1.1, 2.4, 4), pm); ar.rotation.x = Math.PI / 2; ar.scale.y = 1; const h = new T.Group(); h.add(ar); h.position.y = 5; gate.add(cy, h); gate.h = h; gate.visible = false; sc.add(gate);
}
export const nearRace = (P, veh) => !race.on && !police.level && veh?.kind === 'car' && Math.abs(veh.speed) < 7 ? TRACKS.find(q => Math.hypot(q.x - veh.x, q.z - veh.z) < 4.6) || null : null;
export function startRace(q, veh) {
  if (!pay(q.fee)) return false; const r = race.on = { q, veh, i: 1, cd: 3.99, t: 0, ai: [], out: 0, pos: 4 }; for (const c of [...cars]) if (!c.player && !c.own && !c.show && Math.hypot(c.x - q.x, c.z - q.z) < 26) c.remove();
  const at = (k, s) => { const f = -k * 7.5, l = s * 1.9; return [q.x + q.s * f + q.c * l, q.z + q.c * f - q.s * l]; }; const [vx, vz] = at(1, -1); Object.assign(veh, { x: vx, z: vz, y: L.ground(vx, vz).y + .02, yaw: q.yaw, vx: 0, vz: 0, vy: 0, yr: 0 }); veh.tgt = veh.y;
  [[0, 1], [0, -1], [1, 1]].forEach(([k, s], i) => { const [x, z] = at(k, s), c = new Car(q.cls[i], x, z, q.yaw, randCol(q.cls[i])); c.keep = true; c.asleep = false; c.driver = 'race'; c.lights = true; r.ai.push({ c, i: 1, u: {}, v: q.v * (.93 + i * .05), d: 0 }); F[i].key = ''; }); race.msg?.(`${q.n}: מתחילים`, 2); return true;
}
export function endRace(how) { const r = race.on; if (!r) return; race.on = null; gate.visible = false; for (const a of r.ai) { const c = a.c; if (c.dead || c.player) continue; c.keep = false; if (c.driver === 'race') { c.driver = 'ai'; if (!c.path) c.driver = null; } }
  if (!how) return; const q = r.q, t = r.t; if (how === 'win' || how === 'end') { const b = race.best[q.id], rec = !b || t < b; if (rec) race.best[q.id] = +t.toFixed(1); const m = r.pos === 1 ? q.win : r.pos === 2 ? Math.round(q.win * .35) : 0; if (r.pos === 1) race.wins++; if (m) earn(m, 'מקום ' + r.pos); race.big?.(r.pos === 1 ? 'ניצחת!' : 'מקום ' + r.pos, `${clock(t)}${rec ? ' · שיא אישי' : ''}`); race.snd?.(r.pos === 1 ? 'cash' : 'alert'); } else { race.msg?.(how, 4); race.snd?.('empty'); } }
export const clock = t => `${t / 60 | 0}:${(t % 60).toFixed(1).padStart(4, 0)}`;
const left = (q, i, o) => { let d = Math.hypot(q.p[i].x - o.x, q.p[i].z - o.z); for (let k = i + 1; k < q.p.length; k++) d += Math.hypot(q.p[k].x - q.p[k - 1].x, q.p[k].z - q.p[k - 1].z); return d; };
let ft = 0; export function updateRaces(dt, P, veh, on) {
  for (const q of TRACKS) { const d = Math.hypot(q.x - P.x, q.z - P.z); q.m.visible = !race.on && d < 190; if (q.m.visible) { q.m.rotation.y = U.uTime.value * .6; q.m.position.y = q.y + .5 + Math.sin(U.uTime.value * 2) * .08; } }
  const r = race.on; if (!r || dt <= 0) return; const q = r.q; if (!on) { endRace('המרוץ בוטל'); return; }
  if (r.cd > 0) { const a = Math.ceil(r.cd - .99); r.cd -= dt; const b = Math.ceil(r.cd - .99); if (a !== b || r.cd <= 0) race.snd?.(b > 0 ? 'click' : 'alert'); race.msg?.(b > 0 ? String(b) : 'קדימה!', .6); if (r.cd > .99) { veh && (veh.vx = veh.vz = 0, veh.thr = 0, veh.hb = true); for (const a of r.ai) { a.c.thr = 0; a.c.hb = true; } } else r.cd = 0; }
  if (veh !== r.veh) { if ((r.out += dt) > 14) { endRace('יצאת מהמרוץ'); return; } if ((r.ow = (r.ow || 0) - dt) < 0) { r.ow = 1; race.msg?.(`לחזור לרכב: ${Math.ceil(14 - r.out)}`, 1.1); } } else r.out = 0; if (r.veh.blown || r.veh.dead || r.veh.sunk) { endRace('הרכב הושמד. סוף המרוץ'); return; } if (police.level > 2) { endRace('המשטרה פיזרה את המרוץ'); return; }
  if (r.cd > 0) return; r.t += dt; const me = r.veh; while (r.i < q.p.length && Math.hypot(q.p[r.i].x - me.x, q.p[r.i].z - me.z) < 14 && veh === me) { r.i++; race.snd?.('click'); } let pos = 1; const ml = r.i >= q.p.length ? 0 : left(q, r.i, me);
  ft -= dt; const up = ft < 0; if (up) ft = .5; r.ai.forEach((a, i) => { const c = a.c; if (a.done) { pos++; return; } if (c.dead || c.blown || c.driver !== 'race' || !cars.includes(c)) { a.dq = 1; return; } while (a.i < q.p.length && Math.hypot(q.p[a.i].x - c.x, q.p[a.i].z - c.z) < 15) { a.i++; F[i].key = ''; } if (a.i >= q.p.length) { a.done = 1; pos++; c.driver = 'ai'; c.keep = false; return; } const t = q.p[a.i]; if (up || !F[i].key) F[i].to(t); const l = left(q, a.i, c), gap = l - ml; if (l < ml) pos++; chase(a.u, c, t, false, 0, F[i], dt, a.v * clamp(1 + gap * .0016, .8, 1.16)); if (Math.abs(c.speed) < 1.5 && (a.st = (a.st || 0) + dt) > 9 && !T_.seen(c.x, c.z)) { a.st = 0; c.path = null; } else if (Math.abs(c.speed) > 3) a.st = 0; });
  r.pos = pos; if (r.i >= q.p.length) { endRace('end'); return; } const g = q.p[r.i], n = q.p[r.i + 1] || g; gate.visible = true; gate.position.set(g.x, g.y, g.z); gate.h.rotation.y = n === g ? U.uTime.value * 2 : Math.atan2(n.x - g.x, n.z - g.z); gate.h.position.y = 5 + Math.sin(U.uTime.value * 3) * .3; fx.glow.put(g.x, g.y + 5, g.z, 4, 1.4, .7, .1, .35);
}
export const raceHud = () => { const r = race.on; return r && !(r.cd > 0) ? `מקום ${r.pos}/${1 + r.ai.length} · ${Math.min(r.i, r.q.p.length - 1)}/${r.q.p.length - 1} · ${clock(r.t)}` : ''; };
export const raceMarks = () => race.on ? race.on.q.p[race.on.i] ? [['flag', race.on.q.p[race.on.i].x, race.on.q.p[race.on.i].z, 1], ...race.on.ai.filter(a => !a.done && !a.dq).map(a => ['mine', a.c.x, a.c.z])] : [] : TRACKS.map(q => ['flag', q.x, q.z]);
export const raceDump = () => ({ b: race.best, w: race.wins }); export function raceLoad(v) { race.best = {}; for (const q of TRACKS) if (+v?.b?.[q.id] > 5) race.best[q.id] = +v.b[q.id]; race.wins = clamp(v?.w | 0, 0, 1e6); }
