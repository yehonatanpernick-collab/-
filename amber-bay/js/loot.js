// Money, inventory, pickups on the ground, hidden weapon crates, and the saved game.
import * as T from 'three';
import { G, U, clamp, lerp, TAU } from './core.js';
import * as L from './layout.js';
import { world, inside } from './world.js';
import { W, AMMO, RARITY, weaponMesh, isGun, roll } from './weapons.js';
import { fx } from './fx.js';
export const inv = { cash: 0, bank: 0, mods: {}, armor: 0, meds: 0, guns: {}, ammo: {}, cur: 'fists', last: {}, stats: {} }; // guns: id -> rounds in magazine (count for thrown weapons, 1 for melee)
export const Lt = { feed: null, sound: null, onArm: null };
export const freshStats = () => ({ earned: 0, spent: 0, kills: 0, cops: 0, cars: 0, stars: 0, busted: 0, died: 0, km: 0, shots: 0, time: 0 });
export function reset() { inv.cash = 0; inv.bank = 0; inv.mods = {}; inv.armor = 0; inv.meds = 0; inv.guns = { fists: 1 }; inv.ammo = {}; inv.cur = 'fists'; inv.last = {}; inv.stats = freshStats(); } reset();
export function load(s) { reset(); if (!s) return; const num = (v, m) => clamp(Math.floor(+v || 0), 0, m); inv.cash = num(s.cash, 1e9); inv.bank = num(s.bank, 1e9); for (const k in s.mods || {}) if (W[k] && s.mods[k]) { const m = {}; for (const q of ['sil', 'mag', 'grip', 'opt']) if (s.mods[k][q]) m[q] = 1; inv.mods[k] = m; } inv.armor = num(s.armor, 100); inv.meds = num(s.meds, 5); for (const k in s.guns || {}) if (W[k]) inv.guns[k] = num(s.guns[k], 999); for (const k in s.ammo || {}) if (AMMO[k]) inv.ammo[k] = num(s.ammo[k], AMMO[k].max); for (const k in inv.stats) inv.stats[k] = +s.stats?.[k] || 0; inv.cur = W[s.cur] && inv.guns[s.cur] ? s.cur : 'fists'; }
export const dump = () => ({ cash: inv.cash, bank: inv.bank, mods: inv.mods, armor: Math.round(inv.armor), meds: inv.meds, guns: inv.guns, ammo: inv.ammo, cur: inv.cur, stats: inv.stats });
export const has = id => id === 'fists' || (inv.guns[id] !== undefined && (!W[id].thrown || inv.guns[id] > 0));
export const funds = () => inv.cash + inv.bank;
export function pay(n) { if (funds() < n) return false; const a = Math.min(inv.cash, n); inv.cash -= a; inv.bank -= n - a; inv.stats.spent += n; return true; }
// ---------- weapon attachments: a fitted gun behaves like its own model
const fit = {}; export const MODS = { sil: { n: 'משתיק קול', s: 'יריות שקטות. עוברים ושבים כמעט לא שומעים', p: 1800, z: [1, 2, 4, 5] }, mag: { n: 'מחסנית מוגדלת', s: 'חצי מחסנית יותר', p: 1400, z: [1, 2, 3, 4, 5] }, grip: { n: 'ידית יציבה', s: 'שליש פחות רתע ופיזור', p: 1100, z: [2, 3, 4] }, opt: { n: 'כוונת טלסקופית', s: 'זום קרוב בכיוון', p: 2200, z: [2, 4] } };
export function gun(id) { const w = W[id], m = inv.mods[id]; if (!m) return w; const k = id + (m.sil ? 's' : '') + (m.mag ? 'm' : '') + (m.grip ? 'g' : '') + (m.opt ? 'o' : ''); return fit[k] ||= { ...w, mag: m.mag ? Math.ceil(w.mag * 1.5) : w.mag, spr: w.spr * (m.grip ? .67 : 1), rec: w.rec * (m.grip ? .67 : 1), sil: m.sil, zoom: m.opt && !w.scope ? 26 : w.zoom, snd: m.sil ? 7 : w.snd }; }
export function earn(n, label) { n = Math.round(n); inv.cash += n; inv.stats.earned += n; Lt.feed?.(`<b class="g" dir="ltr">+$${n.toLocaleString('en')}</b>${label ? ' ' + label : ''}`, 'cash'); Lt.sound?.('cash'); }
export function addAmmo(type, n) { const m = AMMO[type].max, a = inv.ammo[type] || 0, k = Math.min(m - a, n); inv.ammo[type] = a + k; return k; }
export function give(id, rounds, quiet) { // returns false when nothing could be taken
  const w = W[id]; if (w.thrown) { const a = inv.guns[id] || 0; if (a >= 20) return false; inv.guns[id] = Math.min(20, a + (rounds ?? 1)); if (!quiet) Lt.feed?.(`${w.n} ×${rounds ?? 1}`, id); return true; }
  if (!w.ammo) { if (inv.guns[id]) return false; inv.guns[id] = 1; if (!quiet) Lt.feed?.(w.n, id); Lt.onArm?.(id); return true; }
  const n = rounds ?? w.mag * 2; if (inv.guns[id] === undefined) { inv.guns[id] = Math.min(w.mag, n); addAmmo(w.ammo, Math.max(0, n - w.mag)); if (!quiet) Lt.feed?.(`<span style="color:${RARITY[w.rar].c}">${w.n}</span> · ${RARITY[w.rar].n}`, id); Lt.onArm?.(id); return true; }
  const k = addAmmo(w.ammo, n); if (k && !quiet) Lt.feed?.(`+${k} ${AMMO[w.ammo].n}`, id); return k > 0;
}
// ---------- things lying on the ground
export const picks = []; let scene, box = {}; const TTL = 130;
export function initLoot(sc) {
  scene = sc; const m = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .7, ...o }), G1 = (...p) => { const g = new T.Group(); for (const [w, h, d, x, y, z, k] of p) { const b = new T.Mesh(new T.BoxGeometry(w, h, d), k); b.position.set(x, y, z); b.castShadow = true; g.add(b); } return g; };
  const red = m(0xc4211c, { emissive: 0x5a0a08 }), wh = m(0xf1efe8); box.med = G1([.36, .24, .16, 0, 0, 0, wh], [.17, .055, .17, 0, 0, 0, red], [.055, .17, .17, 0, 0, 0, red], [.12, .04, .05, 0, .14, 0, m(0x333333)]);
  const gr = m(0x3f7d4c), bd = m(0xd9d2b8); box.cash = G1([.17, .05, .08, 0, 0, 0, gr], [.04, .054, .084, 0, 0, 0, bd], [.17, .05, .08, .02, .052, .03, gr], [.04, .054, .084, .02, .052, .03, bd]);
  const nv = m(0x1d2a38), st = m(0x0d1115); box.armor = G1([.38, .42, .14, 0, 0, 0, nv], [.09, .14, .13, .13, .26, 0, nv], [.09, .14, .13, -.13, .26, 0, nv], [.3, .1, .16, 0, -.08, 0, st], [.3, .08, .16, 0, .08, 0, st]);
}
const colr = { cash: [.25, 1.1, .35], med: [1.2, .35, .3], armor: [.3, .6, 1.4] }, _c = new T.Color();
export function drop(k, x, z, y, o = {}) { // k: cash | med | armor | weapon id
  const a = Math.random() * TAU, r = o.still ? 0 : .5 + Math.random() * .55; const p = { k, x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, n: o.n, t: 0, ttl: o.ttl ?? TTL, still: o.still, spot: o.spot, age: 0 }; p.y = L.ground(p.x, p.z, (y ?? 1e9) + 1).y; if (p.y < -.6) p.y = -.1; const w = W[k]; p.mesh = w ? weaponMesh(k) : box[k].clone(); if (!p.mesh) return null; if (w) { p.mesh.scale.setScalar(k === 'p9' || w.thrown ? 1.7 : w.cls < 2 ? 1.5 : 1.15); _c.set(RARITY[w.rar].c); p.c = [_c.r * 1.3, _c.g * 1.3, _c.b * 1.3]; } else p.c = colr[k]; p.mesh.visible = false; scene.add(p.mesh); picks.push(p); if (picks.length > 70) { const i = picks.findIndex(q => !q.spot); if (i >= 0) kill(i); } return p;
}
function kill(i) { const p = picks[i]; scene.remove(p.mesh); picks.splice(i, 1); if (p.spot) { p.spot.p = null; p.spot.t = p.spot.re; } }
export function clearPicks() { for (let i = picks.length - 1; i >= 0; i--) if (!picks[i].spot) kill(i); }
function take(p) {
  if (p.k === 'cash') { earn(p.n); return true; } if (p.k === 'med') { if (inv.meds >= 5) return false; inv.meds++; Lt.feed?.('ערכת עזרה ראשונה', 'med'); Lt.sound?.('pick'); return true; } if (p.k === 'armor') { if (inv.armor >= 100) return false; inv.armor = Math.min(100, inv.armor + (p.n || 50)); Lt.feed?.('אפוד מגן', 'armor'); Lt.sound?.('pick'); return true; } if (give(p.k, p.n)) { Lt.sound?.('pick'); return true; } return false;
}
// what a dead person leaves behind: always money, their weapon, sometimes medicine or a vest
export function lootOf(p, src) {
  const { x, z, y } = p, k = p.gang !== undefined ? 2.6 : p.cop ? 1.6 : 1; drop('cash', x, z, y, { n: Math.round((p.cash || 30 + Math.random() * 60) * k) }); const w = W[p.wep]; if (w && p.wep !== 'fists') drop(p.wep, x, z, y, { n: w.thrown ? 1 + (Math.random() * 3 | 0) : w.ammo ? Math.ceil(w.mag * (.5 + Math.random() * 1.1)) : 1 });
  if (Math.random() < (p.swat ? .3 : p.cop || p.gang !== undefined ? .22 : .13)) drop('med', x, z, y); if (Math.random() < (p.swat ? .4 : p.cop ? .16 : p.gang !== undefined ? .1 : .02)) drop('armor', x, z, y, { n: p.swat ? 75 : 40 }); if (p.swat && Math.random() < .25) drop('nade', x, z, y, { n: 2 });
}
// ---------- hidden spots that refill
export const spots = [];
export function initSpots() {
  const add = (x, z, k, re = 420, n) => spots.push({ x, z, k, re, n, t: 0, p: null }), P = L.PORT, city = (u, v) => L.warp(u, v); let i = 0; const R = [['sn', 700], ['arx', 800], ['gl', 1100], ['rpg', 1500], ['snx', 1500], ['mini', 2000], ['sga', 800], ['pdw', 500], ['p50', 420], ['ar', 600]];
  const cand = []; for (const [x, y, z] of world.pads) cand.push([x + 6.5, z + 6.5]); cand.push([P.x0 + 14, P.z1 - 8], [P.x1 - 12, P.z0 + 12], [P.x1 - 14, P.z1 - 9]); for (const r of L.roads) for (const f of [.3, .55, .8]) { const q = Math.floor(lerp(r.from, r.to, f)); cand.push([r.pts[q][0] + r.nx[q] * 9, r.pts[q][1] + r.nz[q] * 9]); } for (const id of L.parks) { const [a, b] = id.split(',').map(Number), q = L.blockRect(a, b); cand.push(city((q[0] + q[1]) / 2 + 9, (q[2] + q[3]) / 2)); }
  const ok = cand.filter(([x, z]) => { const g = L.ground(x, z); return g.y > .4 && !inside(x, g.y + .5, z, .5); }); for (const [k, re] of R) { if (!ok.length) break; const [x, z] = ok.splice((i++ * 7 + 3) % ok.length, 1)[0]; add(x, z, k, re); } for (const [x, z] of ok) add(x, z, ['med', 'nade', 'armor', 'molo'][i++ % 4], 300, 3);
  for (const x of [-430, -210, 40, 260, 480]) add(x, L.coastS(x) - 24, i++ % 2 ? 'med' : 'bat', 240);
}
export function updateLoot(dt, P, veh, on) {
  for (const s of spots) { if (s.p) continue; if ((s.t -= dt) < 0 && Math.hypot(s.x - P.x, s.z - P.z) < 170) s.p = drop(s.k, s.x, s.z, undefined, { still: 1, spot: s, n: s.n, ttl: 1e9 }); }
  for (let i = picks.length - 1; i >= 0; i--) { const p = picks[i]; p.age += dt; const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz); if (p.age > p.ttl || p.spot && d > 230) { const s = p.spot; kill(i); if (s) s.t = 0; continue; } p.mesh.visible = d < 90; if (d > 90) continue;
    if (on && p.age > .5 && d < (veh ? 4.2 : 1.35) && Math.abs(P.y - p.y) < 2.2 && (!veh || p.k === 'cash')) { if (take(p)) { kill(i); continue; } } else if (on && p.k === 'cash' && p.age > .7 && d < 3.6 && !veh) { p.x += dx / d * dt * 7; p.z += dz / d * dt * 7; }
    const y = p.y + .52 + Math.sin(U.uTime.value * 2.4 + p.x) * .06; p.mesh.position.set(p.x, y, p.z); p.mesh.rotation.set(0, U.uTime.value * 1.5 + p.z, 0); const k = .42 + .1 * Math.sin(U.uTime.value * 4 + p.x); fx.glow.put(p.x, y, p.z, p.k === 'cash' ? .34 : .62, p.c[0], p.c[1], p.c[2], k * (p.ttl - p.age < 12 ? .5 + .5 * Math.sin(p.age * 9) : 1)); }
}
