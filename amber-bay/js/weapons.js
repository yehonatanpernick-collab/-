// Weapon table, procedural weapon models and side-view icons drawn from the same parts.
import * as T from 'three';
import * as BGU from '../lib/utils/BufferGeometryUtils.js';

import { lampHook } from './materials.js';
import ICON from './icons.js';
export const RARITY = [
  { n: 'נפוץ', c: '#cfd8d5' }, { n: 'שכיח', c: '#7fd08a' }, { n: 'נדיר', c: '#59a8ff' }, { n: 'נדיר מאוד', c: '#c07bff' }, { n: 'אגדי', c: '#ffb43c' }];
export const CLASSES = ['ידיים וקרב מגע', 'אקדחים', 'תת־מקלעים', 'שוטגאנים', 'רובי סער', 'צלפים', 'נשק כבד', 'השלכה'];
// dmg per bullet, rate seconds between shots, spr spread (radians), car = damage to a vehicle's 100 hit points per bullet
export const W = {
  fists: { n: 'ידיים', cls: 0, dmg: 11, rate: .4, melee: 1.0, rar: 0 },
  knife: { n: 'סכין', cls: 0, dmg: 25, rate: .42, melee: 1.15, rar: 0, price: 150 },
  bat: { n: 'אלה', cls: 0, dmg: 24, rate: .55, melee: 1.5, rar: 0, price: 220, car: 3 },
  p9: { n: 'אקדח שחף 9', cls: 1, dmg: 24, rate: .17, mag: 12, spr: .011, range: 110, car: .8, ammo: 'pistol', price: 900, rar: 0, rec: .008, snd: 0 },
  p50: { n: 'אקדח כבד נשר', cls: 1, dmg: 62, rate: .36, mag: 7, spr: .009, range: 130, car: 2.2, ammo: 'pistol', price: 4200, rar: 2, rec: .026, snd: 3 },
  smg: { n: 'תת־מקלע צרעה', cls: 2, dmg: 17, rate: .078, mag: 30, spr: .024, range: 90, car: 1.1, ammo: 'smg', price: 3200, rar: 1, auto: 1, rec: .006, snd: 1 },
  pdw: { n: 'תת־מקלע סופר', cls: 2, dmg: 21, rate: .064, mag: 40, spr: .018, range: 110, car: 1.6, ammo: 'smg', price: 7500, rar: 2, auto: 1, rec: .005, snd: 1, long: 1 },
  sgp: { n: 'שוטגאן פטיש', cls: 3, dmg: 15, pel: 8, rate: .85, mag: 8, spr: .05, range: 45, car: 1.5, ammo: 'shell', price: 3800, rar: 1, rec: .045, long: 1, snd: 2 },
  sga: { n: 'שוטגאן אוטומטי רעם', cls: 3, dmg: 13, pel: 7, rate: .27, mag: 12, spr: .062, range: 42, car: 1.6, ammo: 'shell', price: 11500, rar: 3, auto: 1, rec: .03, long: 1, snd: 2 },
  ar: { n: 'רובה סער קדם', cls: 4, dmg: 32, rate: .1, mag: 30, spr: .015, range: 190, car: 3, ammo: 'rifle', price: 8200, rar: 2, auto: 1, rec: .009, long: 1, snd: 3 },
  arx: { n: 'רובה סער ארז', cls: 4, dmg: 38, rate: .085, mag: 40, spr: .009, range: 230, car: 3.9, ammo: 'rifle', price: 14500, rar: 3, auto: 1, rec: .006, long: 1, snd: 3, zoom: 34 },
  sn: { n: 'רובה צלפים עיט', cls: 5, dmg: 135, rate: 1.15, mag: 6, spr: .0012, range: 420, car: 16, ammo: 'sniper', price: 12000, rar: 2, rec: .05, long: 1, snd: 4, zoom: 13, scope: 1 },
  snx: { n: 'צלף כבד אנקור', cls: 5, dmg: 330, rate: .75, mag: 5, spr: .001, range: 520, car: 42, ammo: 'sniper', price: 26000, rar: 4, rec: .07, long: 1, snd: 4, zoom: 9, scope: 1 },
  gl: { n: 'מטול רימונים', cls: 6, rate: .7, mag: 6, proj: 'gl', ammo: 'gl', price: 19000, rar: 3, rec: .03, long: 1, snd: 5 },
  rpg: { n: 'אר־פי־ג׳י', cls: 6, rate: 1.4, mag: 1, proj: 'rocket', ammo: 'rocket', price: 32000, rar: 4, rec: .05, long: 1, snd: 6 },
  mini: { n: 'מיניגאן סופה', cls: 6, dmg: 28, rate: .042, mag: 250, spr: .026, range: 200, car: 3.4, ammo: 'mini', price: 48000, rar: 4, auto: 1, rec: .003, long: 1, snd: 1, hip: 1 },
  nade: { n: 'רימון רסס', cls: 7, rate: .8, thrown: 'nade', price: 450, rar: 1 },
  molo: { n: 'בקבוק תבערה', cls: 7, rate: .8, thrown: 'molo', price: 300, rar: 1 },
  c4: { n: 'מטען נצמד', cls: 7, rate: .7, thrown: 'c4', price: 900, rar: 2 }
};
export const AMMO = { pistol: { n: 'כדורי אקדח', max: 240, pack: 36, price: 60 }, smg: { n: 'כדורי תת־מקלע', max: 480, pack: 90, price: 150 }, shell: { n: 'פגזי שוטגאן', max: 100, pack: 16, price: 130 }, rifle: { n: 'כדורי רובה', max: 480, pack: 60, price: 220 }, sniper: { n: 'כדורי צלפים', max: 60, pack: 12, price: 400 }, gl: { n: 'רימוני מטול', max: 24, pack: 6, price: 900 }, rocket: { n: 'רקטות', max: 10, pack: 1, price: 700 }, mini: { n: 'שרשרת מיניגאן', max: 1000, pack: 250, price: 1200 } };
for (const k in W) W[k].id = k;
export const isGun = id => !!W[id]?.ammo;

// parts: b = box, c = cylinder along the barrel. [kind, z, y, length, height|radius, width, material, tilt]
const P = {
  knife: [['b', -.02, 0, .12, .03, .022, 'b'], ['b', .05, 0, .012, .05, .03, 's'], ['b', .15, .004, .19, .032, .005, 's']],
  bat: [['l', 0, 0, [[0, -.13], [.024, -.128], [.024, -.108], [.0145, -.1], [.015, .1], [.02, .3], [.031, .48], [.0335, .6], [.03, .66], [.018, .685], [0, .69]], 0, 0, 'w'], ['l', 0, 0, [[.0165, -.09], [.0168, .1]], 0, 0, 'b']],
  p9: [['b', .065, .05, .185, .034, .028, 'd'], ['b', -.005, -.005, .042, .105, .026, 'b', .22], ['b', .06, .026, .13, .016, .024, 'b'], ['b', .05, .006, .05, .006, .008, 'b'], ['b', .148, .071, .008, .008, .006, 's']],
  p50: [['b', .09, .056, .25, .046, .034, 's'], ['b', -.005, -.005, .05, .115, .032, 'b', .22], ['b', .08, .026, .17, .02, .03, 's'], ['c', .225, .056, .03, .013, 0, 'd'], ['b', .055, .002, .055, .007, .01, 's']],
  smg: [['b', .06, .05, .27, .06, .042, 'd'], ['b', 0, -.01, .042, .1, .032, 'b', .15], ['b', .09, -.06, .036, .2, .024, 'd', .06], ['c', .24, .052, .1, .012, 0, 'd'], ['b', -.17, .055, .2, .012, .02, 's'], ['b', -.27, .025, .014, .08, .028, 'b']],
  pdw: [['b', .06, .05, .34, .07, .045, 'b'], ['b', 0, -.015, .042, .1, .032, 'b', .15], ['b', .13, -.055, .04, .15, .026, 'd'], ['c', .3, .054, .16, .017, 0, 'd'], ['b', -.2, .035, .2, .055, .03, 'b'], ['b', .06, .1, .1, .03, .026, 'd'], ['b', .2, .015, .03, .07, .028, 'b']],
  sgp: [['b', .05, .045, .24, .055, .04, 'd'], ['c', .43, .06, .56, .014, 0, 'd'], ['c', .38, .032, .4, .013, 0, 'd'], ['b', .33, .032, .17, .042, .045, 'w'], ['b', -.03, .012, .1, .05, .034, 'w', .35], ['b', -.2, .005, .28, .075, .036, 'w', .1]],
  sga: [['b', .08, .05, .36, .075, .05, 'b'], ['c', .42, .06, .36, .017, 0, 'd'], ['b', .3, .045, .18, .055, .05, 'o'], ['c', .15, -.045, .06, .065, 0, 'd'], ['b', 0, -.015, .042, .1, .034, 'b', .2], ['b', -.22, .03, .24, .075, .04, 'o'], ['b', .08, .105, .22, .012, .02, 'd']],
  ar: [['b', .08, .05, .32, .06, .042, 'd'], ['b', .32, .056, .2, .046, .044, 'w'], ['c', .52, .062, .28, .011, 0, 'd'], ['b', .6, .088, .02, .05, .008, 'd'], ['b', .13, -.055, .05, .17, .028, 'd', -.28], ['b', 0, -.02, .042, .1, .032, 'w', .25], ['b', -.2, .015, .27, .07, .036, 'w', .13]],
  arx: [['b', .1, .055, .38, .07, .046, 't'], ['b', .36, .06, .24, .05, .044, 'b'], ['c', .56, .064, .24, .012, 0, 'd'], ['c', .69, .064, .07, .018, 0, 'd'], ['b', .13, -.05, .045, .17, .028, 'b', -.1], ['b', 0, -.015, .042, .1, .032, 'b', .22], ['b', -.2, .035, .24, .08, .036, 't'], ['c', .1, .125, .16, .022, 0, 'b'], ['b', .1, .1, .1, .02, .018, 'd'], ['b', .38, .01, .03, .07, .028, 'b']],
  sn: [['b', .08, .045, .34, .055, .042, 'w'], ['b', .33, .036, .24, .042, .04, 'w'], ['c', .56, .06, .66, .012, 0, 'd'], ['b', -.18, .005, .3, .085, .038, 'w', .1], ['b', -.02, -.02, .04, .08, .03, 'w', .4], ['c', .08, .125, .3, .02, 0, 'b'], ['c', .245, .125, .06, .03, 0, 'b'], ['b', .04, .095, .03, .035, .016, 'd'], ['b', .14, .095, .03, .035, .016, 'd'], ['b', .1, .005, .07, .05, .026, 'd']],
  snx: [['b', .12, .055, .5, .08, .05, 'o'], ['c', .68, .066, .72, .017, 0, 'd'], ['b', 1.06, .066, .11, .05, .055, 'd'], ['b', -.22, .03, .22, .1, .045, 'o'], ['b', 0, -.02, .045, .11, .034, 'b', .22], ['b', .16, -.045, .1, .12, .034, 'd'], ['c', .12, .15, .34, .024, 0, 'b'], ['c', .31, .15, .07, .036, 0, 'b'], ['b', .06, .11, .03, .04, .018, 'd'], ['b', .2, .11, .03, .04, .018, 'd'], ['b', .5, -.02, .02, .15, .02, 'd', .5]],
  gl: [['b', .02, .05, .16, .07, .05, 'd'], ['c', .14, .035, .12, .07, 0, 'o'], ['c', .36, .06, .34, .026, 0, 'd'], ['b', 0, -.02, .042, .1, .032, 'b', .22], ['b', -.2, .02, .28, .065, .036, 'b', .08], ['b', .32, .0, .03, .09, .03, 'b']],
  rpg: [['c', .12, .1, 1.1, .034, 0, 'o'], ['c', -.44, .1, .16, .058, 0, 'w'], ['c', .1, .1, .3, .046, 0, 'w'], ['b', 0, 0, .042, .12, .032, 'b', .2], ['b', .2, .02, .04, .1, .03, 'w', .1], ['l', 0, .1, [[.03, .66], [.028, .74], [.05, .8], [.056, .86], [.05, .92], [.03, 1.0], [.014, 1.06], [.012, 1.09], [0, 1.09]], 0, 0, 'g'], ['b', .08, .17, .1, .05, .02, 'd']],
  mini: [['b', .1, .0, .3, .16, .14, 'd'], ['c', .5, 0, .6, .013, 0, 's'], ['c', .5, .04, .6, .013, .035, 's'], ['c', .5, .04, .6, .013, -.035, 's'], ['c', .5, -.04, .6, .013, .035, 's'], ['c', .5, -.04, .6, .013, -.035, 's'], ['c', .78, 0, .03, .07, 0, 'd'], ['c', .3, 0, .06, .08, 0, 'd'], ['b', .02, .13, .2, .03, .03, 'b'], ['b', .1, -.14, .2, .16, .13, 'o']],
  nade: [['l', 0, 0, [[0, -.045], [.02, -.042], [.032, -.028], [.036, -.005], [.034, .015], [.026, .032], [.016, .04], [.016, .05]], 0, 0, 'o'], ['c', .058, .0, .02, .013, 0, 's'], ['b', .02, .034, .085, .004, .012, 's', -.12], ['b', .064, .012, .012, .03, .012, 's']],
  molo: [['l', 0, 0, [[0, -.075], [.034, -.075], [.036, -.068], [.036, .055], [.03, .078], [.0145, .1], [.013, .17], [.0155, .172], [.0155, .182]], 0, 0, 'v'], ['c', .2, 0, .05, .013, 0, 'c'], ['b', .19, .02, .05, .03, .018, 'c', .5], ['c', -.005, 0, .06, .0365, 0, 'c']],
  c4: [['b', 0, 0, .15, .045, .1, 'c'], ['b', -.045, .002, .03, .05, .104, 'd'], ['b', .045, .002, .03, .05, .104, 'd'], ['b', 0, .033, .07, .02, .055, 'b'], ['c', .02, .048, .012, .006, .012, 's']]
};
const COL = { d: '#23272b', b: '#17191b', s: '#8d959a', w: '#6b3f20', o: '#4c5638', t: '#a08a62', g: '#4f5b2f', v: '#3f7a48', c: '#d8cdb4', glass: '#203a4c' };
const TIP = {"p9":[0.159,0.056],"p50":[0.211,0.061],"smg":[0.272,0.064],"pdw":[0.39,0.021],"sgp":[0.776,0.116],"sga":[0.649,0.092],"ar":[0.628,0.098],"arx":[0.622,0.087],"sn":[0.933,0.075],"snx":[1.137,0.134],"mini":[1.079,-0.058]}; // muzzle: [forward, up] from the grip
const mats = {}; const mat = k => mats[k] ||= lampHook(new T.MeshStandardMaterial({ color: COL[k], envMapIntensity: 1.25, roughness: { d: .4, b: .7, s: .28, w: .6, o: .7, t: .65, g: .6, v: .15, c: .9, glass: .06 }[k], metalness: { d: .75, s: .9 }[k] ?? .05 }));
const protos = {};
export function setGuns(g) { for (const n of [...g.children]) { n.traverse(m => { if (m.isMesh) { m.material = mat(m.material.name); m.castShadow = true; } }); const r = protos[n.name] = new T.Group(); r.add(n); } }
export function weaponMesh(id) {
  if (!P[id]) return null; if (!protos[id]) {
    const by = {}; for (const [k, z, y, len, h, w, m, rot = 0] of P[id]) { let g; if (k === 'b') { g = new T.BoxGeometry(w, h, len); g.rotateX(rot); g.translate(0, y, z); } else if (k === 'l') { g = new T.LatheGeometry(len.map(p => new T.Vector2(...p)), 18); g.rotateX(Math.PI / 2); g.translate(0, y, z); } else { g = new T.CylinderGeometry(h, h, len, h > .03 ? 14 : 8); g.rotateX(Math.PI / 2); g.translate(w, y, z); } (by[m] ||= []).push(g); }
    const r = protos[id] = new T.Group(); for (const m in by) { const e = new T.Mesh(BGU.mergeGeometries(by[m]), mat(m)); e.castShadow = true; r.add(e); }
  } return protos[id].clone();
}
const ends = (k, z, len) => k === 'l' ? [len[0][1], len[len.length - 1][1]] : [z - len / 2, z + len / 2];
export const tipOf = id => { if (TIP[id]) return TIP[id][0]; let t = .1; for (const [k, z, , len] of P[id] || []) t = Math.max(t, ends(k, z, len)[1]); return t; };
export const tipY = id => TIP[id]?.[1] ?? (id === 'rpg' ? .1 : .06);
const TINT = { d: '#dfe9e6', b: '#b4c4c0', s: '#ffffff', w: '#dba676', o: '#b6c795', t: '#e6d2a2', g: '#b6c795', v: '#8fd8a0', c: '#fff' };
export function icon(id) { // side-view silhouette, barrel to the left
  if (id === 'fists') return '<svg viewBox="0 0 60 40" aria-hidden="true"><path d="M14 14h24a7 7 0 0 1 7 7v7a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8z" fill="#dfe9e6"/><path d="M20 14v9M27 14v9M34 14v9" stroke="#24484a" stroke-width="2"/><path d="M14 22h13a4 4 0 0 1 0 8H16" fill="#dfe9e6" stroke="#24484a" stroke-width="2"/></svg>';
  if (ICON[id]) { const [w, h, u] = ICON[id]; return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><image href="${u}" width="${w}" height="${h}"/></svg>`; }
  let a = 9, b = -9, c = 9, d = -9; const el = P[id].flatMap(p => p[0] !== 'l' ? [p] : p[3].slice(1).map((q, i) => { const o = p[3][i]; return ['c', (q[1] + o[1]) / 2, p[2], Math.max(.004, Math.abs(q[1] - o[1])), Math.max(q[0], o[0]), 0, p[6]]; })).map(([k, z, y, len, h, w, m, rot = 0]) => { const H = k === 'c' ? h * 2 : h, r = Math.abs(rot), ex = (len * Math.cos(r) + H * Math.sin(r)) / 2, ey = (H * Math.cos(r) + len * Math.sin(r)) / 2; a = Math.min(a, -z - ex); b = Math.max(b, -z + ex); c = Math.min(c, -y - ey); d = Math.max(d, -y + ey); return `<rect x="${(-z - len / 2).toFixed(3)}" y="${(-y - H / 2).toFixed(3)}" width="${len}" height="${H.toFixed(3)}" fill="${TINT[m]}" transform="rotate(${(-rot * 57.3).toFixed(1)} ${-z} ${-y})"/>`; }).join('');
  return `<svg viewBox="${a.toFixed(3)} ${c.toFixed(3)} ${(b - a).toFixed(3)} ${(d - c).toFixed(3)}" aria-hidden="true">${el}</svg>`;
}
// weapon carried by non-player characters; rarer guns are rarer
export function roll(list) { let s = 0; for (const [, w] of list) s += w; let r = Math.random() * s; for (const [k, w] of list) if ((r -= w) < 0) return k; return list[0][0]; }
export const GANG_ARMS = [['fists', 26], ['bat', 15], ['knife', 15], ['p9', 26], ['smg', 9], ['sgp', 6], ['p50', 3], ['ar', 2.4], ['molo', 2], ['pdw', 1], ['sga', .5], ['sn', .5], ['gl', .15], ['rpg', .15]];
