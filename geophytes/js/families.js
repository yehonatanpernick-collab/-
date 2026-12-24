// נתוני משפחות: מחושבים מהרשימות עצמן (לא מומצאים). התיאור הכללי נמצא ב-data/families.js.
import { KINDS, GEN, kindOf } from './taxa.js';

const cache = {};
/** כל המשפחות של אוסף: Map(fam → {fam, he, order, orderHe, list}) */
export function familiesOf(kind) {
  if (cache[kind]) return cache[kind];
  const m = new Map();
  for (const sp of KINDS[kind].list) {
    const g = GEN[sp.g];
    if (!g?.fam) continue;
    if (!m.has(g.fam)) m.set(g.fam, { fam: g.fam, he: g.famHe || g.fam, order: g.order || '', orderHe: g.orderHe || '', list: [] });
    m.get(g.fam).list.push(sp);
  }
  return (cache[kind] = m);
}
/** לאיזה אוסף שייכת המשפחה (או null) */
export function famKind(fam) {
  for (const k of Object.keys(KINDS)) if (familiesOf(k).has(fam)) return k;
  return null;
}
/** משפחות סדורות לפי שם עברי, לניווט הקודם/הבא */
export function familyOrder(kind) {
  return [...familiesOf(kind).values()].sort((a, b) => a.he.localeCompare(b.he, 'he'));
}

/** סטטיסטיקה אמיתית מתוך הרשימה: טקסונים, סוגים, מעמד, חודשים, אזורים */
export function familyStats(f, regionName) {
  const genera = new Map();
  const tags = { P: 0, D: 0, E: 0, I: 0, X: 0, H: 0 };
  const months = Array(12).fill(0);
  const regions = new Map();
  for (const sp of f.list) {
    if (!genera.has(sp.g)) genera.set(sp.g, []);
    genera.get(sp.g).push(sp);
    for (const t of sp.t || '') {
      if (t === 'S') tags.E++; else if (t in tags) tags[t]++;
    }
    for (const mo of sp.f || []) months[mo - 1]++;
    for (const c of Object.keys(sp.r || {})) regions.set(c, (regions.get(c) || 0) + 1);
  }
  const topRegions = [...regions.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([code, n]) => ({ code, n, name: regionName(code) }));
  return { n: f.list.length, genera, tags, months, topRegions, maxMonth: Math.max(1, ...months) };
}
export { kindOf };
