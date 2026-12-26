// What the player gets better at by doing it. Every skill runs from 0 to 100 and changes how the game feels.
import { clamp } from './core.js';
export const SKILLS = { sta: ['סיבולת', 'ריצה מהירה יותר'], str: ['כוח', 'מכות חזקות יותר, ופחות נזק ממכות'], gun: ['קליעה', 'פחות רתע ופיזור, טעינה מהירה'], drv: ['נהיגה', 'אחיזה טובה יותר ופחות נזק בתאונות'], swm: ['שחייה', 'שחייה מהירה יותר'], ste: ['התגנבות', 'פחות שמים לב אליך'] };
export const sk = {}; export const Sk = { feed: null }; export const resetSkills = () => { for (const k in SKILLS) sk[k] = 0; }; resetSkills();
export const lv = k => sk[k] / 100;
export function grow(k, n) { const a = sk[k]; if (a >= 100) return; const b = sk[k] = Math.min(100, a + n * (1.35 - a / 100)); if (Math.floor(b / 10) > Math.floor(a / 10)) Sk.feed?.(`${SKILLS[k][0]} עלתה ל־${Math.floor(b / 10) * 10}`); }
export const skDump = () => Object.fromEntries(Object.keys(sk).map(k => [k, +sk[k].toFixed(2)]));
export const skLoad = v => { resetSkills(); for (const k in SKILLS) sk[k] = clamp(+v?.[k] || 0, 0, 100); };
