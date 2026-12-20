// SkyFix diagnosis engine — pure functions, no DOM. Runs in the browser and in Node (tests, server).
// All prices are ILS estimates for the prototype. Calibrate them against a real lab price list
// before showing them to customers (see docs/PLAN.md, open items).

export const LABOR_RATE = 180;       // ₪ per hour of bench work
export const DIAGNOSTIC_FEE = 150;   // ₪, waived when the repair is done in the lab

// Price tier multiplier: parts for bigger drones cost more.
export const TIERS = {
  micro: { label: 'Micro', factor: 0.6 },
  mini:  { label: 'Mini',  factor: 1.0 },
  fpv:   { label: 'FPV',   factor: 1.1 },
  air:   { label: 'Air',   factor: 1.4 },
  pro:   { label: 'Pro',   factor: 2.3 },
};

// newPrice: approximate price of a new drone (₪), used only for the repair-vs-replace verdict.
export const MODELS = [
  { id: 'neo',         name: 'DJI Neo',             tier: 'micro', newPrice: 1100 },
  { id: 'flip',        name: 'DJI Flip',            tier: 'mini',  newPrice: 1900 },
  { id: 'mini2se',     name: 'DJI Mini 2 SE',       tier: 'mini',  newPrice: 1500 },
  { id: 'mini3',       name: 'DJI Mini 3',          tier: 'mini',  newPrice: 2300 },
  { id: 'mini4pro',    name: 'DJI Mini 4 Pro',      tier: 'mini',  newPrice: 3600 },
  { id: 'mini5pro',    name: 'DJI Mini 5 Pro',      tier: 'mini',  newPrice: 4300 },
  { id: 'avata2',      name: 'DJI Avata 2',         tier: 'fpv',   newPrice: 2900 },
  { id: 'air3',        name: 'DJI Air 3',           tier: 'air',   newPrice: 4400 },
  { id: 'air3s',       name: 'DJI Air 3S',          tier: 'air',   newPrice: 5000 },
  { id: 'mavic3classic', name: 'DJI Mavic 3 Classic', tier: 'pro', newPrice: 6500 },
  { id: 'mavic3pro',   name: 'DJI Mavic 3 Pro',     tier: 'pro',   newPrice: 8500 },
  { id: 'mavic4pro',   name: 'DJI Mavic 4 Pro',     tier: 'pro',   newPrice: 9800 },
];

// Base part prices (₪) for the "mini" tier; other tiers are scaled by TIERS[tier].factor.
// zone: which area of the drone diagram lights up in the UI.
export const PARTS = {
  props:        { name: 'סט מדחפים',                  min: 50,  max: 100, zone: 'props' },
  arm:          { name: 'זרוע (כולל הרכבה מחדש)',      min: 180, max: 350, zone: 'arms' },
  motor:        { name: 'מנוע',                        min: 150, max: 300, zone: 'motors' },
  core_board:   { name: 'לוח ראשי / ESC',              min: 450, max: 800, zone: 'body' },
  gimbal_motor: { name: 'מנוע / זרוע גימבל',           min: 300, max: 600, zone: 'gimbal' },
  gimbal_cable: { name: 'כבל פלקס לגימבל',             min: 120, max: 250, zone: 'gimbal' },
  camera:       { name: 'מודול מצלמה + גימבל',         min: 700, max: 1300, zone: 'gimbal' },
  shell:        { name: 'מעטפת עליונה / תחתונה',       min: 200, max: 400, zone: 'body' },
  battery:      { name: 'סוללת טיסה',                  min: 300, max: 500, zone: 'battery' },
  antenna:      { name: 'מודול שידור / אנטנות',        min: 200, max: 400, zone: 'arms' },
  sensors:      { name: 'חיישני ראייה / מכשולים',      min: 250, max: 500, zone: 'body' },
  imu:          { name: 'מודול IMU / מצפן',            min: 200, max: 400, zone: 'body' },
  cleaning:     { name: 'ניקוי קורוזיה אולטרסוני',     min: 150, max: 250, zone: 'body' },
};

export const INCIDENTS = [
  { id: 'crash',   label: 'התנגשות במכשול',      hint: 'קיר, עמוד, רכב' },
  { id: 'fall',    label: 'נפילה מגובה',          hint: 'איבוד שליטה או סוללה' },
  { id: 'tree',    label: 'נתקע בעץ',             hint: 'ענפים, חוטים' },
  { id: 'water',   label: 'מים או גשם',           hint: 'נחיתה במים, רטיבות' },
  { id: 'sudden',  label: 'תקלה בלי אירוע',       hint: 'התחיל פתאום' },
  { id: 'battery', label: 'תקלת טעינה / חשמל',    hint: 'ניתוק באוויר, לא נטען' },
];

export const SYMPTOMS = [
  { id: 'props_broken',   label: 'מדחף שבור או סדוק' },
  { id: 'arm_damage',     label: 'זרוע רופפת, סדוקה או שבורה' },
  { id: 'motor_noise',    label: 'רעש שחיקה או מנוע שלא מסתובב' },
  { id: 'motor_error',    label: 'הודעת Motor / ESC error' },
  { id: 'gimbal_overload', label: 'הודעת Gimbal motor overload' },
  { id: 'horizon_tilt',   label: 'אופק עקום או ריצוד בתמונה' },
  { id: 'no_video',       label: 'אין תמונה / מסך שחור' },
  { id: 'lens_damage',    label: 'עדשה סדוקה או שרוטה' },
  { id: 'no_power',       label: 'הרחפן לא נדלק' },
  { id: 'corrosion',      label: 'לחות, חלודה או ריח שרוף' },
  { id: 'battery_swollen', label: 'סוללה נפוחה או לא נטענת' },
  { id: 'signal_loss',    label: 'ניתוקי קליטה או טווח קצר' },
  { id: 'sensor_error',   label: 'שגיאת חיישני מכשולים / Vision' },
  { id: 'compass_error',  label: 'שגיאת מצפן / IMU או סחיפה' },
  { id: 'shell_crack',    label: 'סדק במעטפת' },
  { id: 'vibration',      label: 'רעידות או טיסה לא יציבה' },
];

// Each issue: evidence weights from incidents and symptoms, the parts a repair needs, bench hours.
export const ISSUES = [
  {
    id: 'props', title: 'מדחפים פגומים', severity: 'low',
    explain: 'פגיעה במדחף גורמת לחוסר איזון, רעידות ואובדן עילוי. זה הנזק הנפוץ והזול ביותר אחרי התנגשות.',
    incidents: { crash: 2, tree: 2, fall: 1 },
    symptoms: { props_broken: 5, vibration: 2 },
    parts: ['props'], hours: 0.1,
  },
  {
    id: 'arm', title: 'זרוע שבורה או סדוקה', severity: 'medium',
    explain: 'מכה צדית מעבירה את האנרגיה לציר הקיפול של הזרוע. זרוע פגועה משנה את זווית המנוע וגורמת לטיסה לא יציבה.',
    incidents: { crash: 2, fall: 2, tree: 1 },
    symptoms: { arm_damage: 5, vibration: 2, props_broken: 1 },
    parts: ['arm', 'props'], hours: 1.5,
  },
  {
    id: 'motor', title: 'מנוע פגוע', severity: 'medium',
    explain: 'חול או לכלוך במיסבים, או ציר שהתעקם במכה, גורמים לרעש שחיקה ולהודעות שגיאה ממנוע.',
    incidents: { crash: 1, fall: 2, tree: 1 },
    symptoms: { motor_noise: 5, motor_error: 3, vibration: 2 },
    parts: ['motor'], hours: 1,
  },
  {
    id: 'esc', title: 'לוח ראשי / בקר מנועים (ESC)', severity: 'high',
    explain: 'מנוע שנתקע בזמן שהבקר דוחף זרם עלול לשרוף את רכיב ה-ESC בלוח הראשי. הסימן: הודעת ESC ומנוע שלא מגיב בכלל.',
    incidents: { crash: 1, sudden: 1 },
    symptoms: { motor_error: 4, no_power: 2, motor_noise: 1 },
    parts: ['core_board'], hours: 2,
  },
  {
    id: 'gimbal_mech', title: 'גימבל פגוע מכנית', severity: 'medium',
    explain: 'הגימבל בולט מקדמת הרחפן וסופג את רוב המכות. זרוע או מנוע גימבל שהתעקמו גורמים להודעת Overload ולאופק עקום.',
    incidents: { crash: 3, fall: 2, tree: 1 },
    symptoms: { gimbal_overload: 5, horizon_tilt: 4 },
    parts: ['gimbal_motor'], hours: 1.5,
  },
  {
    id: 'gimbal_cable', title: 'כבל פלקס של הגימבל קרוע', severity: 'medium',
    explain: 'כבל הפלקס הדק שמחבר את המצלמה לגוף נקרע בקלות במכה. התוצאה: מסך שחור או גימבל "מת" למרות שהרחפן טס.',
    incidents: { crash: 2, fall: 2 },
    symptoms: { no_video: 5, gimbal_overload: 2, horizon_tilt: 1 },
    parts: ['gimbal_cable'], hours: 1.5,
  },
  {
    id: 'camera', title: 'מודול המצלמה נפגע', severity: 'high',
    explain: 'עדשה סדוקה או חיישן פגוע דורשים בדרך כלל החלפת מודול מצלמה וגימבל שלם, וזה החלק היקר ברחפן.',
    incidents: { crash: 2, fall: 2 },
    symptoms: { lens_damage: 6, no_video: 2 },
    parts: ['camera'], hours: 1,
  },
  {
    id: 'water', title: 'נזקי מים וקורוזיה', severity: 'high',
    explain: 'מים יוצרים קצר חשמלי וקורוזיה שממשיכה להתפשט גם אחרי שהרחפן יבש. חשוב לא להדליק אותו ולהביא אותו לניקוי מהר ככל האפשר.',
    incidents: { water: 7 },
    symptoms: { corrosion: 5, no_power: 2 },
    parts: ['cleaning', 'core_board'], hours: 2.5,
  },
  {
    id: 'battery', title: 'סוללת טיסה פגומה', severity: 'medium',
    explain: 'תא נפוח או מנותק גורם לניתוק באוויר ולסירוב לטעון. אסור להמשיך להשתמש בסוללה נפוחה, יש סכנת שריפה.',
    incidents: { battery: 4, fall: 1 },
    symptoms: { battery_swollen: 6, no_power: 2 },
    parts: ['battery'], hours: 0,
  },
  {
    id: 'transmission', title: 'מודול שידור / אנטנה', severity: 'medium',
    explain: 'אנטנה שנקרעה בתוך הזרוע או מודול שידור פגוע מקצרים את הטווח וגורמים לניתוקים חוזרים.',
    incidents: { crash: 1, tree: 2, sudden: 1 },
    symptoms: { signal_loss: 5 },
    parts: ['antenna'], hours: 1.5,
  },
  {
    id: 'sensors', title: 'חיישני ראייה ומכשולים', severity: 'medium',
    explain: 'מכה בקדמת הרחפן או בתחתיתו מזיזה או סודקת את חיישני הראייה. לפעמים מספיק כיול, לפעמים צריך להחליף.',
    incidents: { crash: 2, fall: 1 },
    symptoms: { sensor_error: 5 },
    parts: ['sensors'], hours: 1,
  },
  {
    id: 'imu', title: 'IMU או מצפן', severity: 'low',
    explain: 'מכה חזקה או קרבה למתכת משבשות את ה-IMU והמצפן. ברוב המקרים כיול פותר את הבעיה, ורק לפעמים צריך להחליף מודול.',
    incidents: { fall: 1, sudden: 1, crash: 1 },
    symptoms: { compass_error: 5, vibration: 1 },
    parts: ['imu'], hours: 0.75,
  },
  {
    id: 'shell', title: 'מעטפת סדוקה', severity: 'low',
    explain: 'סדק במעטפת הוא בעיקר קוסמטי, אבל סדק ליד חיבורי הזרועות מחליש את המבנה ומכניס לחות.',
    incidents: { crash: 1, fall: 2 },
    symptoms: { shell_crack: 5 },
    parts: ['shell'], hours: 1,
  },
];

const LIKELY = 6;    // score from which an issue counts as likely and is priced
const POSSIBLE = 3;  // score from which an issue is shown as possible

const round10 = (n) => Math.round(n / 10) * 10;

export function partPrice(partId, tier) {
  const part = PARTS[partId];
  const t = TIERS[tier];
  if (!part || !t) throw new Error(`unknown part or tier: ${partId}/${tier}`);
  return { min: round10(part.min * t.factor), max: round10(part.max * t.factor) };
}

/**
 * @param {{model: string, incident?: string, symptoms?: string[], photoSymptoms?: string[]}} input
 *   photoSymptoms: symptom ids suggested by photo analysis; they count as evidence too.
 */
export function diagnose({ model, incident, symptoms = [], photoSymptoms = [] }) {
  const drone = MODELS.find((m) => m.id === model);
  if (!drone) throw new Error(`unknown model: ${model}`);
  const known = new Set(SYMPTOMS.map((s) => s.id));
  const evidence = new Set([...symptoms, ...photoSymptoms].filter((s) => known.has(s)));

  const scored = ISSUES.map((issue) => {
    let score = incident ? issue.incidents[incident] || 0 : 0;
    const matched = [];
    for (const s of evidence) {
      if (issue.symptoms[s]) { score += issue.symptoms[s]; matched.push(s); }
    }
    // An issue with no matching symptom stays a guess from the incident alone.
    if (matched.length === 0) score = Math.min(score, LIKELY - 1);
    const confidence = Math.min(0.95, score / (score + 4));
    return { ...issue, score, matched, confidence: Math.round(confidence * 100) / 100 };
  })
    .filter((i) => i.score >= POSSIBLE)
    .sort((a, b) => b.score - a.score);

  const likely = scored.filter((i) => i.score >= LIKELY);
  const possible = scored.filter((i) => i.score < LIKELY).slice(0, 3);

  // Price: likely issues give the low end, possible ones widen the high end. Shared parts count once.
  const lines = new Map();
  const addParts = (issue, certain) => {
    for (const p of issue.parts) {
      const prev = lines.get(p);
      if (!prev || (certain && !prev.certain)) lines.set(p, { id: p, name: PARTS[p].name, zone: PARTS[p].zone, certain, ...partPrice(p, drone.tier) });
    }
  };
  likely.forEach((i) => addParts(i, true));
  possible.forEach((i) => addParts(i, false));

  const hoursOf = (list) => {
    const hs = list.map((i) => i.hours).sort((a, b) => b - a);
    // Work on the same opened drone overlaps: full time for the longest job, half for the rest.
    return hs.reduce((sum, h, idx) => sum + (idx === 0 ? h : h / 2), 0);
  };
  const hoursMin = hoursOf(likely);
  const hoursMax = hoursOf([...likely, ...possible]);
  const parts = [...lines.values()];
  const partsMin = parts.filter((p) => p.certain).reduce((s, p) => s + p.min, 0);
  const partsMax = parts.reduce((s, p) => s + p.max, 0);

  let min = partsMin + round10(hoursMin * LABOR_RATE);
  let max = partsMax + round10(hoursMax * LABOR_RATE);
  if (parts.length === 0) { min = DIAGNOSTIC_FEE; max = DIAGNOSTIC_FEE; }

  const ratio = max / drone.newPrice;
  let verdict;
  if (scored.length === 0) verdict = 'inspect';
  else if (ratio >= 0.7) verdict = 'replace';
  else if (ratio >= 0.4) verdict = 'consider';
  else verdict = 'repair';

  return {
    drone,
    likely,
    possible,
    parts,
    labor: { hoursMin, hoursMax, rate: LABOR_RATE, min: round10(hoursMin * LABOR_RATE), max: round10(hoursMax * LABOR_RATE) },
    price: { min, max, currency: 'ILS' },
    verdict,
    zones: [...new Set(parts.filter((p) => p.certain).map((p) => p.zone))],
    maybeZones: [...new Set(parts.filter((p) => !p.certain).map((p) => p.zone))],
    severity: likely.some((i) => i.severity === 'high') ? 'high' : likely.length ? 'medium' : 'low',
  };
}
