// שני אוספים באותו מנוע: גאופיטים ויונקים. הכול (רשימות, תמונות, מפות) לפי "סוג אוסף".
import { SPECIES } from '../data/species.js';
import { GENERA } from '../data/genera.js';
import { PHOTOS } from '../data/photos.js';
import { MAMMALS } from '../data/mammals.js';
import { MGENERA } from '../data/mgenera.js';
import { MPHOTOS } from '../data/mphotos.js';

export const KINDS = {
  geo: { id: 'geo', label: 'גאופיטים', one: 'גאופיט', list: SPECIES, occ: 'data/occ.json', months: 'חודשי פריחה', monthsShort: 'חודש פריחה', nowTitle: 'פורחים עכשיו', nowVerb: 'פורחים', icon: 'logo', src: '"צמחיית ישראל וסביבתה"' },
  mam: { id: 'mam', label: 'יונקים', one: 'יונק', list: MAMMALS, occ: 'data/mocc.json', months: 'חודשי פעילות', monthsShort: 'חודש פעילות', nowTitle: 'פעילים החודש', nowVerb: 'פעילים', icon: 'paw', src: 'רשימת יונקי ישראל (בלי עטלפים ויונקים ימיים)' },
};
export const ALL = [...SPECIES, ...MAMMALS];
export const BY_CODE = Object.fromEntries(ALL.map((s) => [s.c, s]));
export const GEN = { ...GENERA, ...MGENERA };
export const PH = { ...PHOTOS, ...MPHOTOS };
export const kindOf = (sp) => (sp?.k === 'm' ? 'mam' : 'geo');
export const isMammal = (sp) => sp?.k === 'm';
export const ACT = { N: 'לילי', D: 'יומי', C: 'פעיל בדמדומים', NC: 'לילי ובדמדומים', DN: 'יומי ולילי', DC: 'יומי ובדמדומים' };
