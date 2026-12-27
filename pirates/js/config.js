// Every tuning number of the game lives here.
export const CFG = {
  speed: [0, 5, 9, 13.5], turn: .30, accel: .42, reload: 5.2, ballV: 78, ballG: 13.5, minR: 35, maxR: 330, spread: .017,
  startGold: 150, startHp: 120, hpStep: 55, startGuns: 5, gunStep: 2, sailStep: .12, reloadStep: .85, dmg: 6.2, repair: 1.2,
  price: { hull: [350, 700, 1200], guns: [400, 800, 1400], sails: [250, 550, 950], reload: [300, 650, 1100] },
  ammo: { chain: { n: 10, cost: 60 }, fire: { n: 5, cost: 110 } },
  foes: {
    merchant: { name: 'סוחר ספרדי', model: 'medium', flag: 'spain', scale: 1.05, hp: 60, guns: 2, dmg: 3, speed: 7.2, gold: [170, 300], aim: .06, range: 170 },
    sloop: { name: 'ציידת פיראטים', model: 'medium', flag: 'navy', scale: 1.1, hp: 85, guns: 3, dmg: 3.2, speed: 10.6, gold: [140, 230], aim: .045, range: 200 },
    galleon: { name: 'גלאון מלכותי', model: 'large_01', flag: 'navy', scale: 1.12, hp: 170, guns: 5, dmg: 3.8, speed: 8.6, gold: [380, 620], aim: .04, range: 230 },
    boss: { name: 'האלמנה השחורה', model: 'large_01', flag: 'boss', scale: 1.42, hp: 400, guns: 8, dmg: 3.3, speed: 10.2, gold: [2500, 2500], aim: .034, range: 260, boss: true },
  },
};
export const ACTS = [
  { id: 'loot', t: 'אותות ראשונים', d: 'שלל צף על המים. הרם מפרשים ואסוף שלוש חביות.' },
  { id: 'sink', t: 'דגל שחור', d: 'צוד ספינת סוחר ספרדית והטבע או פשוט עליה.' },
  { id: 'dig0', t: 'קרע ראשון של המפה', d: 'עגון מול אי הדקלים וחפור במקום המסומן.', isl: 'palms' },
  { id: 'port', t: 'ציוד לקרב', d: 'הפלג לנמל המלח ושדרג את הספינה.' },
  { id: 'dig1', t: 'קרע שני של המפה', d: 'צי המלך שומר על אי הגולגולת. הגע לחוף וחפור.', isl: 'skull' },
  { id: 'hunt', t: 'מס דמים', d: 'הטבע שתי ספינות של צי המלך.' },
  { id: 'dig2', t: 'הקרע האחרון', d: 'אוצר הקפטן קבור לרגלי צוקי הרעם.', isl: 'thunder' },
  { id: 'boss', t: 'האלמנה השחורה', d: 'היא באה עם הסערה. הטבע אותה, או רד איתה למצולות.' },
  { id: 'free', t: 'מלך הים השחור', d: 'הים שלך. הפלג, שדוד והעשר כרצונך.' },
];
