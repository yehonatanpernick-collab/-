// "מקורות ורמת ודאות": מאיפה כל נתון במין, ועד כמה אפשר לסמוך עליו. נתונים שנגזרו מהתצפיות מחושבים בפועל.
import { isMammal, GEN } from './taxa.js';

const LV = { high: ['גבוהה', 3], medium: ['בינונית', 2], low: ['נמוכה', 1] };
const dots = (lv) => `<span class="lvl lvl-${lv}" aria-label="ודאות ${LV[lv][0]}">${[1, 2, 3].map((n) => `<i class="${n <= LV[lv][1] ? 'on' : ''}"></i>`).join('')}</span>`;

/** שורות: [נתון, מקור, רמה, הערה] */
export function provenanceRows(sp, points) {
  const mam = isMammal(sp);
  const q = sp.q || {};
  const pts = (points || []).filter((p) => p[4] !== 'x' && p[4] !== 'u');
  const gen = (points || []).filter((p) => p[4] === 'x').length;
  const ver = pts.filter((p) => p[6] === 1).length;
  const years = pts.map((p) => p[2]).filter((y) => y > 1700);
  const dated = pts.filter((p) => /^\d{4}-\d{2}-\d{2}/.test(p[5] || '')).length;
  const rows = [];
  if (mam) {
    const sub = sp.la.trim().split(/\s+/).length > 2;
    rows.push(['שם עברי, שם לטיני ומשפחה', 'iNaturalist (שמות עבריים), Wikipedia', 'high', 'שמות מקובלים; טקסונומיה של תתי-מינים נתונה במחלוקת']);
    rows.push(['תפוצה ושכיחות בכל אזור', 'הערכה שלי לפי ספרות כללית, Wikipedia ונקודות התצפית', q.dist || (sub ? 'low' : 'medium'), sub ? 'תת-מין: ההפרדה לפי טווח גאוגרפי בלבד' : 'קירוב; אין מקור רשמי לכל אזור']);
    rows.push(['חודשי פעילות', 'הערכה כללית שלי', q.months || 'low', 'לרוב "כל השנה" או חודשים חמים – לא נמדד לכל מין']);
    rows.push(['גודל, בית גידול וסימני זיהוי', 'ידע כללי על המין והסוג (כתבתי)', q.desc || 'medium', 'כדאי לאמת מול מדריך שדה']);
    rows.push(['מעמד (מוגן / מושב / פולש / נכחד)', 'ידע כללי ו-Wikipedia', q.status || (/X/.test(sp.t) ? 'low' : 'medium'), /X/.test(sp.t) ? 'נחשב נכחד או כמעט – אין תצפיות ודאיות עדכניות' : 'מעמד חוקי רשמי שונה לפעמים ממה שמוצג']);
    rows.push(['נדירות 1–5', 'נוסחה שלי מהשכיחות האזורית', 'medium', 'אינדיקציה, לא דירוג רשמי']);
  } else {
    rows.push(['שם, חודשי פריחה, בית גידול, סימני זיהוי', 'צמחיית ישראל וסביבתה (flora.org.il)', 'high', 'נמשך מהמקור; חלק מהתיאורים קצרים מאוד']);
    rows.push(['תפוצה ושכיחות בכל אזור', 'צמחיית ישראל וסביבתה (flora.org.il)', 'high', 'כפי שמופיע במקור']);
    rows.push(['נדירות 1–5', 'נוסחה שלי מהשכיחות האזורית', 'medium', 'אינדיקציה, לא דירוג רשמי']);
    rows.push(['הסבר "איפה למצוא" המורחב ובדיקת האתר', 'בינה מלאכותית (Claude)', 'low', 'ידע כללי, לא מדידה בשטח; כדאי לאמת']);
  }
  rows.push(['תמונות', 'iNaturalist, רישיון CC', 'medium', 'הזיהוי בכל תמונה נעשה על ידי הקהילה']);
  const n = pts.length;
  const lvl = n === 0 ? 'low' : n < 15 ? 'low' : ver / n >= 0.5 ? 'high' : 'medium';
  rows.push(['נקודות תצפית במפה',
    'GBIF ו-iNaturalist (רשומות אמיתיות, לא הוזנו ידנית)',
    lvl,
    n ? `${n.toLocaleString('he-IL')} נקודות · ${ver.toLocaleString('he-IL')} מאומתות (${Math.round((ver / n) * 100)}%)${years.length ? ` · ${Math.min(...years)}–${Math.max(...years)}` : ''} · ${Math.round((dated / n) * 100)}% עם תאריך מלא${gen ? ` · ${gen} באזור כללי (מוסתרות)` : ''}`
      : 'אין תצפיות ציבוריות מתועדות']);
  return rows;
}

export function provenanceCard(sp, points) {
  const rows = provenanceRows(sp, points);
  return `<details class="prov"><summary>מקורות ורמת ודאות <span class="muted">· ${rows.filter((r) => r[2] === 'low').length ? 'חלק מהנתונים הם הערכה' : 'נתונים ממקורות מוכרים'}</span></summary>
    <ul class="provlist">${rows.map(([f, src, lv, note]) => `<li>${dots(lv)}<div><b>${f}</b><small>מקור: ${src}</small><small class="muted">${note}</small></div></li>`).join('')}</ul>
    <p class="muted habnote">ודאות גבוהה = נמשך ממקור מסודר; בינונית = הערכה סבירה או נתון קהילתי; נמוכה = ניחוש מושכל או נתון חלש.</p></details>`;
}
