// Things worth owning: businesses that earn while you play, extra flats, and a small stock exchange.
import { clamp } from './core.js';
import { inv, pay, earn, funds } from './loot.js';
// spot = [block i, block j, how far along the south pavement]
export const PLACES = {
  kiosk: { k: 'biz', n: 'קיוסק הטיילת', c: '#e2562f', t: '#fff4dc', g: [1.7, .7, .25], p: 14000, spot: [6, 8, .69], x: 'אוכל ושתייה עליך: ריפוי מלא בחינם' },
  wash: { k: 'biz', n: 'מכבסת הבועות', c: '#1f86a8', t: '#ffffff', g: [.3, 1.1, 1.6], p: 32000, spot: [2, 6, .5], x: 'מכבסת גם ראיות: מורידה כוכב אחד, פעם בחמש דקות' },
  cab: { k: 'biz', n: 'מוניות ענבר', c: '#e6b422', t: '#1b1a16', g: [1.6, 1.2, .2], p: 48000, spot: [3, 7, .5], x: 'כל נסיעת מונית מהטלפון בחינם' },
  gym: { k: 'biz', n: 'מכון ברזל', c: '#232629', t: '#ff8a3c', g: [1.6, .6, .2], p: 70000, spot: [7, 6, .5], x: 'אימון שמעלה כוח וסיבולת, פעם בארבע דקות' },
  bar: { k: 'biz', n: 'בר המגדלור', c: '#3b1f4a', t: '#ffd48a', g: [1.3, .5, 1.5], p: 105000, spot: [8, 6, .58], x: 'משקה על חשבון הבית: זמן איטי מתמלא' },
  arcade: { k: 'biz', n: 'ארקייד ניאון', c: '#120f2b', t: '#57f0ff', g: [.3, 1.4, 1.7], p: 160000, spot: [4, 5, .4], x: 'ההכנסה הכי גבוהה לכל דולר', r: 1.25 },
  fly: { k: 'biz', n: 'תעופת המפרץ', c: '#0d3b66', t: '#ffffff', g: [.4, .8, 1.8], p: 240000, spot: [5, 7, .4], x: 'הזמנת מסוק מהטלפון בחינם' },
  flat2: { k: 'home', n: 'דירת גג בעיר העתיקה', s: 'דירת הגג', c: '#8a4a22', t: '#fff2da', g: [1.4, 1.2, .5], p: 38000, spot: [9, 3, .5] },
  flat3: { k: 'home', n: 'הפנטהאוז', s: 'הפנטהאוז', c: '#15181c', t: '#e8c677', g: [1.6, 1.2, .3], p: 145000, spot: [6, 4, .24] }
};
export const biz = {}, bz = { feed: null, wash: 0, gym: 0, tick: 0 }; const CAP = 900; // a till holds fifteen minutes of trade
export const rate = id => PLACES[id].p / 50 / 60 * (PLACES[id].r || 1), acc = id => Math.floor((biz[id]?.a || 0) * rate(id)), capOf = id => Math.round(CAP * rate(id));
export const owns = id => !!biz[id];
export function buyPlace(id) { if (biz[id] || !pay(PLACES[id].p)) return false; biz[id] = { a: 0 }; return true; }
export function collect(id) { const n = acc(id); if (n < 1) return false; biz[id].a = 0; earn(n, 'מ' + PLACES[id].n); return true; }
// ---------- five invented companies
export const STOCKS = { anb: ['ענבר מוטורס', 120, .02], glm: ['גלי תקשורת', 46, .032], hsp: ['בנק חוף הזהב', 210, .013], dkl: ['נדל״ן הדקל', 88, .022], rkt: ['רקיע אנרגיה', 14, .055] };
export const stock = {}; const fresh = () => { for (const k in STOCKS) stock[k] = { p: STOCKS[k][1], n: 0, c: 0, h: Array(24).fill(STOCKS[k][1]) }; }; fresh();
let st = 0; const g01 = () => (Math.random() + Math.random() + Math.random()) * 2 / 3 - 1;
export function moveStocks() { for (const k in STOCKS) { const s = stock[k], [, b, v] = STOCKS[k]; s.p = clamp(s.p * (1 + g01() * v * 1.9 + (b - s.p) / b * .02), b * .25, b * 5); s.h.push(+s.p.toFixed(2)); if (s.h.length > 24) s.h.shift(); } }
export function trade(k, n) { const s = stock[k]; if (n > 0) { n = Math.min(n, Math.floor(funds() / s.p)); if (n < 1 || !pay(Math.ceil(n * s.p))) return false; s.c = (s.c * s.n + n * s.p) / (s.n + n); s.n += n; return true; } n = Math.min(-n, s.n); if (n < 1) return false; const m = Math.floor(n * s.p); s.n -= n; inv.bank += m; inv.stats.earned += Math.max(0, m - Math.round(s.c * n)); return true; }
export function tickBiz(dt) { for (const id in biz) if (biz[id].a < CAP) biz[id].a = Math.min(CAP, biz[id].a + dt); if (bz.wash > 0) bz.wash -= dt; if (bz.gym > 0) bz.gym -= dt; if ((st += dt) > 25) { st = 0; moveStocks(); } }
export const bizDump = () => ({ b: Object.fromEntries(Object.entries(biz).map(([k, v]) => [k, Math.round(v.a)])), s: Object.fromEntries(Object.entries(stock).map(([k, s]) => [k, [+s.p.toFixed(2), s.n, +s.c.toFixed(2)]])) });
export function bizLoad(v) { for (const k in biz) delete biz[k]; for (const k in v?.b || {}) if (PLACES[k]) biz[k] = { a: clamp(+v.b[k] || 0, 0, CAP) }; fresh(); for (const k in v?.s || {}) if (stock[k]) { const [p, n, c] = v.s[k]; Object.assign(stock[k], { p: clamp(+p || STOCKS[k][1], .5, 5000), n: clamp(Math.floor(+n || 0), 0, 1e7), c: +c || 0 }); stock[k].h.fill(stock[k].p); } bz.wash = bz.gym = 0; }
