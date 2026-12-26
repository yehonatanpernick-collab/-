// The bank vault: drill it with a gun in hand, or blow it open. Loud, slow and well paid.
import { clamp, damp } from './core.js';
import { rooms } from './rooms.js';
import { inv, earn } from './loot.js';
import { police, wanted, crime } from './police.js';
import { fx, sparks } from './fx.js';
export const vault = { rm: null, t: 0, busy: false, cd: 0, open: 0, x: 0, z: 0, note: null, say: null, snd: null };
const NEED = 20, WAIT = 1500;
export function initHeist() { const rm = vault.rm = rooms.find(r => r.k === 'bank'); if (rm) { const [x, z] = rm.K.at(rm.vault.x, rm.vault.z + 1.1); vault.x = x; vault.z = z; vault.y = rm.y; } }
const at = P => vault.rm && Math.hypot(P.x - vault.x, P.z - vault.z) < 1.5 && Math.abs(P.y - vault.y) < 1.5;
export function heistAct(P) { if (!at(P) || vault.busy) return null; if (vault.cd > 0) return vault.open > .5 ? null : { t: 'הכספת ריקה כרגע', b: 'כספת', fn: () => vault.note?.('הכספת תתמלא מחדש בעוד ' + Math.ceil(vault.cd / 60) + ' דקות', 3) }; return { t: 'לקדוח בכספת', b: 'קידוח', fn: () => { if (inv.cur === 'fists') { vault.note?.('צריך נשק ביד כדי שאף אחד לא יפריע', 3); return; } vault.busy = true; vault.t = 0; alarm(); vault.say?.('כספרית', 'הוא הולך על הכספת! לחצתי על האזעקה!'); } }; }
function alarm() { crime(20, 2, true); wanted(3); vault.snd?.('alert'); }
function win(how) { vault.busy = false; vault.cd = WAIT; earn(15000 + Math.random() * 16000, how); vault.snd?.('cash'); inv.stats.banks = (inv.stats.banks || 0) + 1; vault.note?.('הכסף אצלך. עכשיו להיעלם מכאן', 5); }
export function vaultBlast(x, y, z, me) { if (!me || !vault.rm || vault.cd > 0 || Math.hypot(x - vault.x, z - vault.z) > 4.6 || Math.abs(y - vault.y) > 4) return; alarm(); win('מהכספת שפוצצת'); }
export function updateHeist(dt, P, on) {
  if (!vault.rm) return; if (vault.cd > 0) vault.cd -= dt; const d = vault.rm.vault.d; vault.open = damp(vault.open, vault.cd > WAIT - 240 ? 1 : 0, 1.6, dt); d.rotation.y = vault.open * 1.75; vault.rm.vault.w.rotation.z = vault.t * 2.2;
  if (!vault.busy) return; if (!on || Math.hypot(P.x - vault.x, P.z - vault.z) > 3.2 || P.down) { vault.busy = false; if (on) vault.note?.('התרחקת. הקידוח נעצר', 3); return; }
  vault.t += dt; if (Math.random() < dt * 14) { sparks(vault.x - vault.rm.f.s * 1.0, vault.y + 1.2, vault.z - vault.rm.f.c * 1.0, 5, 2.6); if (Math.random() < .4) vault.snd?.('tink'); } vault.note?.(`קודחים בכספת: ${Math.round(clamp(vault.t / NEED, 0, 1) * 100)}%. להישאר קרוב`, .3); if (vault.t >= NEED) win('מכספת הבנק');
}
