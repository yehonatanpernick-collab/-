// The living community: gazelle herd, predators that hunt by sight, scent and cover, deer, boar, bear and birds.
import { THREE, U, W, clamp, lerp, smooth, damp, angDiff, rng, ground, hNear, mask, sees } from './core.js';
import { make, SPEC } from './rig.js';
const R = rng(20260101), rnd = (a, b) => a + (b - a) * R(), pick = a => a[R() * a.length | 0], hyp = Math.hypot;
export const LIMIT = 1900;
export const KIND = {
  gazelle: { max: 17.5, acc: 9, turn: 3.4, hp: 100, rad: .28, see: 110 },
  wolf: { max: 15.2, acc: 6, turn: 2.8, rad: .3, sta: 34, charge: 48, bite: 30, prowl: 2.6, reach: 1.25, night: .75, hunt: 1, tint: [1.12, 1.0, .84] },
  leopard: { max: 16.4, acc: 11, turn: 3.2, rad: .3, sta: 6.5, charge: 21, bite: 62, prowl: .85, reach: 1.3, night: .8, hunt: 1, cover: 1, tint: [1.08, 1.0, .86] },
  lion: { max: 15.6, acc: 9, turn: 2.6, rad: .45, sta: 8, charge: 34, bite: 90, prowl: 1.1, reach: 1.7, night: 1, hunt: 1, tint: [1, .98, .92] },
  jackal: { max: 12.5, acc: 7, turn: 3.4, rad: .2, sta: 16, charge: 16, bite: 7, prowl: 1.9, reach: .8, night: .6, hunt: 1, fawns: 1 },
  boar: { max: 10.5, acc: 6, turn: 2.6, rad: .4, see: 40, wander: .9, graze: 1, flock: 1 }, bear: { max: 11, acc: 5, turn: 1.9, rad: .55, see: 60, wander: 1.0, graze: 1 },
  fallow: { max: 15, acc: 7, turn: 3, rad: .33, see: 85, wander: 1.1, graze: 1, flock: 1, shy: 26 }, elk: { max: 15, acc: 6, turn: 2.4, rad: .45, see: 90, wander: 1.2, graze: 1, flock: 1, shy: 24 },
};
export class World {                                                     // shared context for every brain
  constructor(scene, plants) { this.scene = scene; this.plants = plants; this.all = []; this.birds = []; this.player = null; this.hour = 7; this.night = 0; this.month = 2; this.wind = [1, 0]; this.onAlarm = () => { }; this.onSound = () => { }; this.onKill = () => { }; this.onBite = () => { }; this.alarmT = 0; this.herd = { x: 0, z: 0, flee: 0, fx: 0, fz: 0, rest: 0 }; this.carc = null; this.time = 0; }
  gaz() { return this.all.filter(a => a.kind === 'gazelle' && !a.dead); }
}
export class Agent {
  constructor(w, kind, x, z, o = {}) {
    this.w = w; this.kind = kind; this.k = KIND[kind]; this.x = x; this.z = z; this.yaw = rnd(0, 6.28); this.speed = 0; this.y = ground(x, z); this.air = 0; this.vy = 0; this.airT = 0; this.airDur = 1; this.airMode = 'jump'; this.want = { yaw: this.yaw, sp: 0 }; this.st = 'calm'; this.t = rnd(0, 3); this.th = R() * .3; this.graze = 0; this.lie = 0; this.alert = 0; this.lookAt = null; this.hp = 100; this.sta = 1; this.dead = false; this.rate = 0; this.age = 1; Object.assign(this, o);
    this.rig = make(kind); const s = this.scale || rnd(.95, 1.04); this.rig.root.scale.setScalar(s); w.scene.add(this.rig.root); if (this.k.tint) this.rig.tint(...this.k.tint); if (kind === 'gazelle') { if (this.sex === 'm') { this.rig.horns(this.hornK || .88); this.rig.tint(.90, .84, .78); } else if (this.age < 1) { this.rig.fawn(); this.rig.tint(.98, .93, .86); } else { const v = rnd(.90, 1); this.rig.tint(v, v * .96, v * .90); } } if (kind === 'elk') this.rig.tint(.86, .72, .60); this.s = { x, z, yaw: this.yaw, speed: 0 }; this.acc = 0; this.vis = true; this.step(0.016, null);
  }
  remove() { this.gone = true; this.w.scene.remove(this.rig.root); }
  dist(o) { return hyp(o.x - this.x, o.z - this.z); }
  /** choose a heading near the goal that avoids thickets, cliffs, boulders and the edge of the range */
  steer(yaw, sp) {
    const L = 3 + sp * .75; let best = 1e9, by = yaw; for (const o of [0, .35, -.35, .75, -.75, 1.25, -1.25, 1.9, -1.9]) { const a = yaw + o, nx = this.x + Math.sin(a) * L, nz = this.z + Math.cos(a) * L; const h = hNear(nx, nz) - hNear(this.x, this.z), sl = h / L; let c = Math.abs(o) * .55 + Math.abs(angDiff(this.yaw, a)) * .12; c += mask(nx, nz, 0) * (this.k.cover || this.kind === 'jackal' ? -.15 : sp > 5 ? .9 : .4); c += Math.max(0, Math.abs(sl) - .45) * 5 + Math.max(0, sl) * .3; const e = Math.max(Math.abs(nx), Math.abs(nz)); if (e > LIMIT) c += (e - LIMIT) * .2 + 1; let b = 0; this.w.plants.near(nx, nz, 2.2, (i, d) => { b++; }); c += Math.min(4, b) * (sp > 5 ? .16 : .10); if (c < best) { best = c; by = a; } } return by;
  }
  go(yaw, sp) { const n = this.w.time; if (!this.sN || n > this.sN || Math.abs(angDiff(this.sY, yaw)) > .7) { this.sO = angDiff(yaw, this.steer(yaw, sp)); this.sY = yaw; this.sN = n + .16 + R() * .1; } this.want.yaw = yaw + this.sO; this.want.sp = sp; }
  to(x, z, sp) { this.go(Math.atan2(x - this.x, z - this.z), sp); }
  jump(vy = 3.5, mode = 'jump') { if (this.air > 0 || this.vy) return; this.vy = vy; this.airMode = mode; this.airT = 0; this.airDur = 2 * vy / 9.81; this.y = ground(this.x, this.z); this.air = .02; }
  move(dt) {
    const k = this.k, w = this.want, fw = (this.age < 1 ? .82 : 1); const d = angDiff(this.yaw, w.yaw), tr = k.turn * lerp(1, .62, clamp(this.speed / 15)); const dy = clamp(d * 6, -tr, tr); this.yawRate = dy; if (!this.air) this.yaw += dy * dt; const gy0 = ground(this.x, this.z), sl = (ground(this.x + Math.sin(this.yaw) * .8, this.z + Math.cos(this.yaw) * .8) - gy0) / .8; let ts = Math.min(w.sp, k.max * fw * (this.limp || 1)); if (Math.abs(d) > .7) ts *= .55; ts *= 1 - clamp(sl, 0, 1.1) * .42; if (sl < -.7) ts = Math.min(ts, 7);
    this.speed += clamp(ts - this.speed, -k.acc * 1.5 * dt, k.acc * dt); if (this.speed < .02) this.speed = 0;
    this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt; const p = this; if (this.air < .5) this.w.plants.collide(p, k.rad); const e = LIMIT + 60; this.x = clamp(this.x, -e, e); this.z = clamp(this.z, -e, e);
    const g = ground(this.x, this.z); if (this.air > 0 || this.vy) { this.vy -= 9.81 * dt; this.y += this.vy * dt; this.airT = clamp(this.airT + dt / this.airDur); if (this.y <= g && this.vy < 0) { this.y = g; this.vy = 0; this.air = 0; this.landed = true; } else this.air = Math.max(.02, this.y - g); } else { if (this.speed > 5 && this.y - g > .30) { this.vy = -.2; this.air = this.y - g; this.airDur = .5; this.airT = .45; this.airMode = 'jump'; } else this.y = g; }
  }
  step(dt, cam) {
    const s = this.s, d = cam ? hyp(cam.x - this.x, cam.z - this.z) : 0; this.camD = d; this.acc += dt; const lim = d < 60 ? 0 : d < 160 ? .03 : d < 400 ? .06 : 1.5; const vis = d < 650; if (vis !== this.vis) { this.vis = vis; this.rig.root.visible = vis; if (vis && this.rig.settle) this.rig.settle(this.x, this.z, this.yaw); } if (this.acc < lim) return; const t = Math.min(.1, this.acc); this.acc = 0; if (!vis) return;
    const sh = d < 90; if (sh !== this.sh) { this.sh = sh; this.rig.root.traverse(o => { if (o.isMesh) o.castShadow = sh; }); }
    s.x = this.x; s.z = this.z; s.yaw = this.yaw; s.speed = this.speed; s.yawRate = this.yawRate || 0; s.air = this.air; s.airT = this.airT; s.airMode = this.airMode; s.graze = this.graze; s.lie = this.lie; s.alert = this.alert; s.dead = this.dead; s.drink = this.drink; s.howl = this.howl; s.stalk = this.st === 'stalk'; s.mouth = this.mouth || 0; s.chew = this.chew; s.wag = this.wag; let ly = 0, lp = 0; if (this.lookAt && !this.graze) { const o = this.lookAt; ly = angDiff(this.yaw, Math.atan2(o.x - this.x, o.z - this.z)); if (Math.abs(ly) > 2.1) ly = 0; lp = clamp(Math.atan2((o.y ?? ground(o.x, o.z)) + .3 - (this.y + .8), Math.max(1.5, this.dist(o))), -.5, .5); } s.lookYaw = ly; s.lookPitch = lp; this.rig.update(t, s);
  }
}
// ---------------------------------------------------------------- shared perception
const upwind = (w, a, src) => { const dx = a.x - src.x, dz = a.z - src.z, l = hyp(dx, dz) || 1; return (dx * w.wind[0] + dz * w.wind[1]) / l; };   // 1: scent of src blows straight to a
export function threatFor(w, a, bonus = 1) {
  let best = null, bs = 0; for (const p of w.all) { if (p.dead || p.gone || !(p.k.hunt) || (p.k.fawns && a.age >= 1)) continue; const d = p.dist(a); if (d > 190) continue; const hot = p.st === 'chase', st = p.st === 'stalk'; let r = hot ? 150 : st ? (p.k.cover ? 17 : 38) : 62; r *= bonus * lerp(1, .68, w.night) * (1 - .45 * mask(p.x, p.z, 0)); if (a.graze > .5) r *= .72; if (a.lie > .5) r *= .7; const smell = Math.max(0, upwind(w, a, p)); r = Math.max(r, smell * smell * (p.k.cover ? 60 : 95)); if (p.st === 'feed' || p.st === 'rest') r *= .5; if (d < r && (smell > .5 || d < 14 || sees(a.x, a.y + .9, a.z, p.x, p.y + .6, p.z))) { const s = (hot ? 3 : 1) * (1 - d / 200); if (s > bs) { bs = s; best = p; } } } return best;
}
// ---------------------------------------------------------------- brains
function gazelleBrain(a, dt) {
  const w = a.w, H = w.herd, P = w.player; a.t -= dt; a.th -= dt; a.wag = a.st === 'flee' || (a.graze > .5 && (a.wagT = (a.wagT || 0) + dt) % 7 < 1.4);
  if (a.th <= 0) {
    a.th = .3 + R() * .2; const t = threatFor(w, a); if (t) { const d = t.dist(a), hot = t.st === 'chase' || d < (t.k.fawns ? 9 : 34); a.src = t; if (hot) { if (a.st !== 'flee') { a.st = 'flee'; a.t = rnd(5, 8); a.stot = R() < .5 && d > 22 ? 3 + (R() * 3 | 0) : 0; w.onAlarm(a, t, true); } a.t = Math.max(a.t, 4); } else if (a.st !== 'flee' && a.st !== 'alert') { a.st = 'alert'; a.t = rnd(3, 6); w.onAlarm(a, t, false); } }
    if (a.st !== 'flee' && w.time > (a.im || 0)) { for (const b of w.all) if (b.kind === 'gazelle' && b !== a && !b.dead && (b.st === 'flee' || (b.isPlayer && b.speed > 9)) && b.dist(a) < 34) { a.st = 'flee'; a.t = rnd(3.5, 6); a.src = b.src || null; a.fol = b; break; } }
  }
  if (a.hidden) { a.graze = 0; a.lie = 1; a.want.sp = 0; if (a.st === 'flee' && a.src && a.src.dist(a) < 3) a.hidden = false; else return; }
  if (a.st === 'flee') {
    a.graze = 0; a.lie = 0; a.alert = 0; a.lookAt = null; let fx = 0, fz = 0; for (const p of w.all) if (p.k.hunt && !p.dead) { const d = p.dist(a); if (d < 170) { const k = (p.st === 'chase' ? 2.4 : 1) / (d + 4); fx += (a.x - p.x) / d * k; fz += (a.z - p.z) / d * k; } } const l0 = hyp(fx, fz); if (l0) { fx /= l0; fz /= l0; } else { const s = a.fol && !a.fol.dead ? a.fol : null; if (s) { fx = Math.sin(s.yaw); fz = Math.cos(s.yaw); } else { fx = Math.sin(a.yaw); fz = Math.cos(a.yaw); } }
    let cx = 0, cz = 0, n = 0; for (const b of w.all) if (b.kind === 'gazelle' && b !== a && !b.dead) { const d = b.dist(a); if (d < 60) { cx += b.x; cz += b.z; n++; if (d < 2.2) { fx += (a.x - b.x) / (d + .1) * .5; fz += (a.z - b.z) / (d + .1) * .5; } } } if (n) { fx += clamp((cx / n - a.x) / 45, -.5, .5); fz += clamp((cz / n - a.z) / 45, -.5, .5); } fx += Math.sin(a.yaw) * .4; fz += Math.cos(a.yaw) * .4;
    const near = a.src && !a.src.dead ? a.src.dist(a) : 60; if (a.th > .25 || !a.fy) a.fy = Math.atan2(fx, fz); a.go(a.fy, a.stot > 0 ? 5 : near < 45 ? 17.5 : 12.5); if (a.stot > 0 && !a.air && a.speed > 2.5) { a.jump(3.3, 'stot'); a.stot--; } else if (!a.stot && !a.air && a.speed > 9 && R() < dt * .5) a.jump(3.1);
    if (a.t <= 0) { if (near < 60 && a.src && a.src.st === 'chase') a.t = 2; else { a.st = 'alert'; a.t = rnd(4, 8); a.fol = null; a.im = w.time + 14; H.x = lerp(H.x, a.x, .25); H.z = lerp(H.z, a.z, .25); } } return;
  }
  if (a.st === 'alert') { a.graze = 0; a.lie = 0; a.alert = 1; a.want.sp = 0; a.lookAt = a.src; if (a.src) { const y = Math.atan2(a.src.x - a.x, a.src.z - a.z); if (Math.abs(angDiff(a.yaw, y)) > 1.6) { a.want.yaw = y; a.want.sp = .3; } } if (a.t <= 0) { a.st = 'calm'; a.src = null; a.t = 0; } return; }
  // calm: graze in bouts, look up, drift with the herd, ruminate lying at noon and at night
  a.alert = damp(a.alert, 0, 2, dt); const mom = a.mother && !a.mother.dead ? a.mother : null, cx = mom ? mom.x : H.x, cz = mom ? mom.z : H.z, dh = hyp(cx - a.x, cz - a.z), sp0 = mom ? 5 : 17;
  if (dh > sp0 + 28) { a.lie = 0; a.graze = 0; a.act = 'move'; a.tx = cx + (a.x - cx) / dh * sp0 * .6; a.tz = cz + (a.z - cz) / dh * sp0 * .6; a.to(cx, cz, dh > 90 ? 6.5 : dh > 60 ? 3.3 : 1.7); a.t = 1; return; }
  if (a.t <= 0) {
    const rest = H.rest > .5 ? .65 : .04, r = R(); a.lookAt = null; a.act = r < rest ? 'rest' : r < rest + (1 - rest) * .62 ? 'graze' : r < rest + (1 - rest) * .8 ? 'look' : 'move'; a.t = a.act === 'rest' ? rnd(18, 40) : a.act === 'graze' ? rnd(5, 13) : a.act === 'look' ? rnd(2, 5) : rnd(2, 5); if (a.act === 'move') { const b = rnd(0, 6.28), q = R() * sp0; a.tx = cx + Math.sin(b) * q; a.tz = cz + Math.cos(b) * q; } if (a.act === 'look') a.lookAt = R() < .3 && P && P.dist(a) < 40 ? P : { x: a.x + rnd(-40, 40), z: a.z + rnd(-40, 40) }; a.nib = 0;
  }
  if (a.act === 'rest') { a.lie = 1; a.graze = 0; a.want.sp = 0; a.chew = true; } else { a.chew = false; a.lie = 0; if (a.act === 'graze') { a.nib += dt; const stepn = a.nib % 5 > 3.9; a.graze = 1; a.want.sp = stepn ? .45 : 0; if (stepn && R() < dt * 2) a.want.yaw = a.yaw + rnd(-.7, .7); } else if (a.act === 'move') { a.graze = 0; a.to(a.tx, a.tz, 1.15); if (hyp(a.tx - a.x, a.tz - a.z) < 1.5) a.t = 0; } else { a.graze = 0; a.want.sp = 0; } }
  for (const b of w.all) if (b !== a && b.kind === 'gazelle') { const d = b.dist(a); if (d < 1.1 && d > 0 && a.want.sp < .5 && !a.lie) { a.graze = 0; a.go(Math.atan2(a.x - b.x, a.z - b.z), .8); break; } }
}
function hunterBrain(a, dt) {
  const w = a.w, k = a.k, pk = a.pack || (a.pack = { m: [a], st: 'rest', t: rnd(20, 60), hx: a.x, hz: a.z }); a.t -= dt; a.th -= dt; a.mouth = a.st === 'chase' ? .5 : a.speed > 5 ? .35 : 0; const lead = pk.m.find(q => !q.dead) === a; if (lead) pk.t -= dt; a.graze = 0; a.howl = 0; a.alert = 0;
  const T = a.target; if (T && (T.gone || (T.dead && a.st !== 'feed'))) a.target = null;
  if (a.st === 'feed') { const c = w.carc; if (!c || c.gone) { a.st = 'roam'; pk.t = rnd(60, 120); return; } const d = a.dist(c); if (d > 1.1 + a.off * .2) a.to(c.x, c.z, d > 8 ? 4 : 1.2); else { a.want.sp = 0; a.want.yaw = Math.atan2(c.x - a.x, c.z - a.z); a.graze = 1; } if (lead && (c.t -= dt) <= 0) { for (const q of pk.m) q.st = 'roam'; pk.t = rnd(100, 200); w.eaten = c; } return; }
  if (a.st === 'chase') {
    a.lie = 0; if (!a.target) { a.st = 'roam'; return; } const t = a.target, d = a.dist(t); a.sta -= dt / k.sta; a.lookAt = t; if (a.stun > 0) { a.stun -= dt; a.want.sp = 1; return; } const lead2 = Math.min(1.1, d / 26), px = t.x + Math.sin(t.yaw) * t.speed * lead2 + Math.cos(t.yaw) * (a.side || 0) * Math.min(9, d * .3), pz = t.z + Math.cos(t.yaw) * t.speed * lead2 - Math.sin(t.yaw) * (a.side || 0) * Math.min(9, d * .3); a.to(px, pz, k.max * lerp(.72, 1, smooth(0, .35, a.sta)) * (a.tired || 1));
    if (d < 5 && k.cover && !a.air && a.speed > 9 && R() < dt * 4) a.jump(2.6);
    if (d < k.reach + .35 && Math.abs(t.y - a.y) < 1.1 && (t.air || 0) < .75) { a.stun = 1.5; w.onBite(a, t); }
    if (a.th <= 0) { a.th = .35; if (a.sta <= 0 || d > 150 || (k.cover && d > 38 && a.sta < .55)) { for (const q of pk.m) { q.st = 'roam'; q.target = null; } pk.t = rnd(70, 150); w.onSound('giveup', a); return; } if (d > 14 && !k.cover) { let b = t, bd = d; for (const g of w.all) if (g.kind === 'gazelle' && !g.dead && !g.hidden && (!k.fawns || g.age < 1)) { const e = g.dist(a) * (g.age < 1 ? .7 : 1); if (e < bd * .72) { b = g; bd = e; } } a.target = b; } } return;
  }
  if (a.st === 'stalk') {
    if (!a.target) { a.st = 'roam'; return; } const t = a.target, d = a.dist(t); a.lookAt = t; a.lie = 0; const ang = Math.atan2(t.x - a.x, t.z - a.z) + (a.side || 0) * clamp((d - 25) / 70, 0, .75), seen = t.st === 'flee' || t.st === 'alert' || t.speed > 8; a.go(ang, d > 120 ? Math.max(3, k.prowl * 1.4) : k.prowl); if (k.cover && d < 45 && (a.frz = (a.frz || 0) + dt) % 6 < 2) a.want.sp = 0;
    if (d < k.charge || (seen && d < k.charge * (k.cover ? 1.35 : 2.0))) { for (const q of pk.m) { q.st = 'chase'; q.sta = 1; q.target = q.target || t; q.stun = 0; } w.onAlarm(t, a, true); w.onSound('chase', a); } else if (d > 260 || (seen && k.cover && d > 45) || (lead && pk.t < -110)) { for (const q of pk.m) { q.st = 'roam'; q.target = null; } pk.t = rnd(40, 90); } return;
  }
  a.sta = Math.min(1, a.sta + dt / 45); a.lookAt = null; const act = Math.max(1 - k.night, w.night) * k.night + (1 - k.night);          // crepuscular / nocturnal
  if (a.st === 'rest') { a.lie = 1; a.want.sp = 0; const P = w.player; if (P && P.dist(a) < 14 && P.speed > 5) { a.lie = 0; a.lookAt = P; } if (lead && pk.t <= 0) { for (const q of pk.m) q.st = 'roam'; pk.t = rnd(20, 50); } return; }
  // roam
  a.lie = 0; if (lead) {
    if (pk.t <= 0) { const g = w.gaz().filter(g => !g.hidden && (!k.fawns || g.age < 1)); let b = null, bs = 1e9; for (const q of g) { const s = q.dist(a) * (q.age < 1 ? .7 : 1) * (q.isPlayer ? .92 : 1); if (s < bs) { bs = s; b = q; } } if (b && bs < 420 && R() < .5 + act * .5) { for (const q of pk.m) { q.st = 'stalk'; q.target = b; } pk.t = 0; if (a.kind === 'wolf') w.onSound('howl', a); return; } pk.t = rnd(15, 40); if (R() < .4 * (1 - act)) { for (const q of pk.m) q.st = 'rest'; pk.t = rnd(40, 90); return; } }
    if (a.t <= 0 || !a.tx || hyp(a.tx - a.x, a.tz - a.z) < 5) { a.t = rnd(12, 30); const g = w.herd, d = hyp(g.x - a.x, g.z - a.z), b = d > 380 ? Math.atan2(g.x - a.x, g.z - a.z) + rnd(-.5, .5) : d < 130 ? Math.atan2(a.x - g.x, a.z - g.z) + rnd(-.9, .9) : rnd(0, 6.28), q = rnd(40, 110); a.tx = clamp(a.x + Math.sin(b) * q, -LIMIT, LIMIT); a.tz = clamp(a.z + Math.cos(b) * q, -LIMIT, LIMIT); a.rs = a.kind === 'wolf' ? pick([1.4, 3.4, 3.4]) : 1.3; } a.to(a.tx, a.tz, a.rs);
  } else { const L = pk.m.find(q => !q.dead), o = a.off * 2.1; const tx = L.x - Math.sin(L.yaw) * o + Math.cos(L.yaw) * (a.off % 2 ? 1.3 : -1.1), tz = L.z - Math.cos(L.yaw) * o - Math.sin(L.yaw) * (a.off % 2 ? 1.3 : -1.1), d = hyp(tx - a.x, tz - a.z); if (d > 1.3) a.to(tx, tz, Math.min(k.max * .6, L.speed + d * .35)); else { a.want.sp = L.speed; a.want.yaw = L.yaw; } }
  if (a.kind === 'jackal' && w.player && w.player.dist(a) < 11 && w.player.speed > 1) { for (const q of pk.m) { q.target = null; q.st = 'roam'; } a.go(Math.atan2(a.x - w.player.x, a.z - w.player.z), 9); }
}
function neutralBrain(a, dt) {
  const w = a.w, k = a.k, P = w.player; a.t -= dt; a.th -= dt; const L = a.lead && !a.lead.dead ? a.lead : null;
  if (a.th <= 0) { a.th = .4; let thr = null; for (const p of w.all) if (p.k.hunt && !p.k.fawns && !p.dead && (a.kind !== 'bear') && p.dist(a) < (p.st === 'chase' ? 60 : 26)) thr = p; if (P && !P.dead) { const d = P.dist(a); if (k.shy && d < k.shy && P.speed > 7) thr = P; if (!k.shy && a.kind !== 'elk') { if (d < 7 && a.st === 'calm' && a.age >= 1) { a.st = 'warn'; a.t = 2.2; a.lookAt = P; w.onSound(a.kind === 'bear' ? 'growl' : 'grunt', a); } } if (k.shy && d < 22 && R() < .25 && a.act !== 'rest') { a.act = 'look'; a.lookAt = P; a.t = rnd(2, 4); } } if (thr) { a.st = 'flee'; a.src = thr; a.t = rnd(4, 7); } }
  if (a.st === 'warn') { a.graze = 0; a.lie = 0; a.alert = 1; a.want.yaw = Math.atan2(P.x - a.x, P.z - a.z); a.want.sp = .2; if (a.t <= 0) { if (P.dist(a) < 6) { a.st = 'push'; a.t = 2.2; } else { a.st = 'calm'; a.lookAt = null; } } return; }
  if (a.st === 'push') { a.to(P.x, P.z, a.kind === 'bear' ? 8 : 7.5); if (P.dist(a) < 1.6) { w.onBite(a, P); a.st = 'calm'; a.t = 0; } if (a.t <= 0) { a.st = 'calm'; a.lookAt = null; } return; }
  if (a.st === 'flee') { a.graze = 0; a.lie = 0; a.alert = 0; a.lookAt = null; a.go(Math.atan2(a.x - a.src.x, a.z - a.src.z), k.max * .8); if (a.t <= 0) { a.st = 'calm'; a.t = 0; } return; }
  a.alert = 0; const hx = L ? L.x : a.hx ?? (a.hx = a.x), hz = L ? L.z : a.hz ?? (a.hz = a.z), dh = hyp(hx - a.x, hz - a.z), rr = L ? 11 : 90;
  if (L && dh > 26) { a.graze = 0; a.lie = 0; a.to(hx, hz, dh > 60 ? 5 : 2.4); a.t = 1; return; }
  if (a.t <= 0) { const r = R(), rest = a.kind === 'boar' ? (w.night ? .05 : .4) : w.night ? .3 : .12; a.lookAt = null; a.act = r < rest && SPEC[a.kind] ? 'rest' : r < .68 ? 'graze' : r < .78 ? 'look' : 'move'; a.t = a.act === 'rest' ? rnd(20, 45) : a.act === 'graze' ? rnd(6, 15) : a.act === 'look' ? rnd(2, 5) : rnd(6, 18); if (a.act === 'move') { const b = rnd(0, 6.28), q = R() * rr; a.tx = hx + Math.sin(b) * q; a.tz = hz + Math.cos(b) * q; } a.nib = 0; }
  a.lie = a.act === 'rest' ? 1 : 0; a.graze = a.act === 'graze' ? 1 : 0; if (a.act === 'move') { a.to(a.tx, a.tz, k.wander); if (hyp(a.tx - a.x, a.tz - a.z) < 2.5) a.t = 0; } else if (a.act === 'graze') { a.nib += dt; a.want.sp = !SPEC[a.kind].clip && a.nib % 5 > 4 ? .5 : 0; } else a.want.sp = 0;
}
export function think(a, dt) {
  if (a.dead) { a.want.sp = 0; a.speed = damp(a.speed, 0, 3, dt); a.lie = damp(a.lie, 1, 3, dt); a.graze = 0; a.alert = 0; a.lookAt = null; if (a.speed > .1) a.move(dt); return; }
  if (a.isPlayer) return; if (a.kind === 'gazelle') gazelleBrain(a, dt); else if (a.k.hunt) hunterBrain(a, dt); else neutralBrain(a, dt); a.move(dt);
}
// ---------------------------------------------------------------- soaring birds
export class Bird {
  constructor(w, kind, o) { this.w = w; this.kind = kind; this.rig = make(kind); this.o = o; const r = this.rig.root; w.scene.add(r); r.scale.setScalar(o.scale); this.a = rnd(0, 6.28); this.cx = o.x; this.cz = o.z; this.h = o.h; this.r = o.r; this.k = {}; this.act = null; const m = this.rig.mx = new THREE.AnimationMixer(this.rig.m), c = this.rig.clip; if (c) { this.act = m.clipAction(c); this.act.play(); this.dur = c.duration; } this.tm = rnd(0, 9); this.x = o.x; this.z = o.z; this.y = 0; this.inner = this.rig.inner; }
  update(dt, cam) {
    const o = this.o, day = this.w.night < .5; this.rig.root.visible = day; if (!day) return; this.tm += dt; const v = o.v, tx = this.tx ?? this.cx, tz = this.tz ?? this.cz; this.cx = damp(this.cx, tx, .05, dt); this.cz = damp(this.cz, tz, .05, dt); this.a += v / this.r * dt; const r = this.r * (1 + .18 * Math.sin(this.tm * .13)); const x = this.cx + Math.cos(this.a) * r, z = this.cz + Math.sin(this.a) * r, y = Math.max(hNear(x, z) + this.h * .5, damp(this.y || hNear(this.cx, this.cz) + this.h, hNear(this.cx, this.cz) + this.h + Math.sin(this.tm * .21) * this.h * .15, .3, dt)); const dx = x - this.x, dz = z - this.z; this.x = x; this.z = z; this.y = y; const g = this.rig.root; g.position.set(x, y, z); g.rotation.set(0, Math.atan2(dx, dz), 0); this.inner.rotation.z = (o.bank || .35); const flap = (this.tm % o.cyc) < o.fl; if (o.range && this.act) { let t = this.act.time + dt * (o.ts || 1); if (t < o.range[0] || t > o.range[1]) t = o.range[0]; this.act.time = t; this.act.timeScale = 0; this.rig.mx.update(0); } else if (this.act) { if (flap) { this.act.paused = false; this.act.timeScale = o.ts || 1; this.rig.mx.update(dt); this.gl = false; } else { if (!this.gl) { const t = this.act.time % this.dur; this.act.timeScale = 1; this.act.paused = false; const need = (o.glide - t + this.dur) % this.dur; if (need < dt * 1.5 || need > this.dur - .02) { this.act.time = o.glide; this.gl = true; this.rig.mx.update(0); } else this.rig.mx.update(dt); } } }
  }
}
