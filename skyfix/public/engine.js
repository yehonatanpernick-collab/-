// SkyFix diagnosis engine: a knowledge base plus a scoring algorithm. Pure functions, no DOM.
// Runs in the browser and in Node (tests, server). No AI here: given the same answers it always
// gives the same diagnosis and the same price.
//
// Prices are ILS estimates for the prototype, set from typical part and bench costs. DJI treats the
// gimbal and camera as one calibrated unit, which is why "camera" is the most expensive part.
// Calibrate every number against a real lab price list before showing it to customers.

export const LABOR_RATE = 180;       // ₪ per hour of bench work
export const DIAGNOSTIC_FEE = 150;   // ₪, waived when the repair is done in the lab

export const TIERS = {
  micro:   { label: 'Micro',   factor: 0.6 },
  mini:    { label: 'Mini',    factor: 1.0 },
  fpv:     { label: 'FPV',     factor: 1.15 },
  air:     { label: 'Air',     factor: 1.45 },
  pro:     { label: 'Pro',     factor: 2.2 },
  phantom: { label: 'Phantom', factor: 1.8 },
};

export const SERIES = ['Neo', 'Flip', 'Lito', 'Mini', 'Air', 'Mavic', 'FPV', 'Phantom'];

// features: guards (ducted / guarded props), foldable (folding arms), sensors (obstacle sensing beyond
// downward), lidar, fan (active cooling). newPrice: approximate new price in ₪, used only to decide
// whether a repair is worth it. year: launch year.
export const MODELS = [
  { id: 'neo',          name: 'DJI Neo',             series: 'Neo',     tier: 'micro', year: 2024, newPrice: 900,   features: ['guards'] },
  { id: 'neo2',         name: 'DJI Neo 2',           series: 'Neo',     tier: 'micro', year: 2025, newPrice: 1000,  features: ['guards', 'sensors', 'lidar'] },
  { id: 'flip',         name: 'DJI Flip',            series: 'Flip',    tier: 'mini',  year: 2025, newPrice: 1700,  features: ['guards', 'sensors'] },
  { id: 'lito1',        name: 'DJI Lito 1',          series: 'Lito',    tier: 'mini',  year: 2026, newPrice: 1500,  features: ['foldable', 'sensors'] },
  { id: 'litox1',       name: 'DJI Lito X1',         series: 'Lito',    tier: 'mini',  year: 2026, newPrice: 1800,  features: ['foldable', 'sensors', 'lidar'] },
  { id: 'mavicmini',    name: 'DJI Mavic Mini',      series: 'Mini',    tier: 'mini',  year: 2019, newPrice: 1000,  features: ['foldable'] },
  { id: 'minise',       name: 'DJI Mini SE',         series: 'Mini',    tier: 'mini',  year: 2021, newPrice: 1000,  features: ['foldable'] },
  { id: 'mini2',        name: 'DJI Mini 2',          series: 'Mini',    tier: 'mini',  year: 2020, newPrice: 1400,  features: ['foldable'] },
  { id: 'mini2se',      name: 'DJI Mini 2 SE',       series: 'Mini',    tier: 'mini',  year: 2023, newPrice: 1200,  features: ['foldable'] },
  { id: 'mini4k',       name: 'DJI Mini 4K',         series: 'Mini',    tier: 'mini',  year: 2024, newPrice: 1200,  features: ['foldable'] },
  { id: 'mini3',        name: 'DJI Mini 3',          series: 'Mini',    tier: 'mini',  year: 2022, newPrice: 2000,  features: ['foldable'] },
  { id: 'mini3pro',     name: 'DJI Mini 3 Pro',      series: 'Mini',    tier: 'mini',  year: 2022, newPrice: 2800,  features: ['foldable', 'sensors'] },
  { id: 'mini4pro',     name: 'DJI Mini 4 Pro',      series: 'Mini',    tier: 'mini',  year: 2023, newPrice: 3300,  features: ['foldable', 'sensors'] },
  { id: 'mini5pro',     name: 'DJI Mini 5 Pro',      series: 'Mini',    tier: 'mini',  year: 2025, newPrice: 4200,  features: ['foldable', 'sensors', 'lidar'] },
  { id: 'mavicair',     name: 'DJI Mavic Air',       series: 'Air',     tier: 'air',   year: 2018, newPrice: 1800,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'air2',         name: 'DJI Mavic Air 2',     series: 'Air',     tier: 'air',   year: 2020, newPrice: 2600,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'air2s',        name: 'DJI Air 2S',          series: 'Air',     tier: 'air',   year: 2021, newPrice: 3600,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'air3',         name: 'DJI Air 3',           series: 'Air',     tier: 'air',   year: 2023, newPrice: 4000,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'air3s',        name: 'DJI Air 3S',          series: 'Air',     tier: 'air',   year: 2024, newPrice: 4600,  features: ['foldable', 'sensors', 'lidar', 'fan'] },
  { id: 'mavicpro',     name: 'DJI Mavic Pro',       series: 'Mavic',   tier: 'pro',   year: 2016, newPrice: 2500,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic2pro',    name: 'DJI Mavic 2 Pro',     series: 'Mavic',   tier: 'pro',   year: 2018, newPrice: 4500,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic2zoom',   name: 'DJI Mavic 2 Zoom',    series: 'Mavic',   tier: 'pro',   year: 2018, newPrice: 4000,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic3',       name: 'DJI Mavic 3',         series: 'Mavic',   tier: 'pro',   year: 2021, newPrice: 7500,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic3classic', name: 'DJI Mavic 3 Classic', series: 'Mavic',  tier: 'pro',   year: 2022, newPrice: 6000,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic3cine',   name: 'DJI Mavic 3 Cine',    series: 'Mavic',   tier: 'pro',   year: 2021, newPrice: 15000, features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic3pro',    name: 'DJI Mavic 3 Pro',     series: 'Mavic',   tier: 'pro',   year: 2023, newPrice: 8500,  features: ['foldable', 'sensors', 'fan'] },
  { id: 'mavic4pro',    name: 'DJI Mavic 4 Pro',     series: 'Mavic',   tier: 'pro',   year: 2025, newPrice: 9500,  features: ['foldable', 'sensors', 'lidar', 'fan'] },
  { id: 'djifpv',       name: 'DJI FPV',             series: 'FPV',     tier: 'fpv',   year: 2021, newPrice: 3800,  features: ['sensors', 'fan'] },
  { id: 'avata',        name: 'DJI Avata',           series: 'FPV',     tier: 'fpv',   year: 2022, newPrice: 3000,  features: ['guards', 'fan'] },
  { id: 'avata2',       name: 'DJI Avata 2',         series: 'FPV',     tier: 'fpv',   year: 2024, newPrice: 2700,  features: ['guards', 'fan'] },
  { id: 'avata360',     name: 'DJI Avata 360',       series: 'FPV',     tier: 'fpv',   year: 2026, newPrice: 2600,  features: ['guards', 'fan'] },
  { id: 'spark',        name: 'DJI Spark',           series: 'Phantom', tier: 'micro', year: 2017, newPrice: 1100,  features: ['sensors'] },
  { id: 'phantom4pro',  name: 'DJI Phantom 4 Pro V2.0', series: 'Phantom', tier: 'phantom', year: 2018, newPrice: 6500, features: ['sensors'] },
];

// Base prices (₪) for the "mini" tier, scaled by TIERS[tier].factor unless byTier gives exact ranges.
// zone: which part of the 3D drone lights up. noScale: price does not depend on the drone size.
export const PARTS = {
  props:        { name: 'סט מדחפים',                       min: 50,  max: 100, zone: 'props' },
  guard_frame:  { name: 'מגני מדחפים / מסגרת תעלות',        min: 120, max: 260, zone: 'props' },
  arm:          { name: 'זרוע / מסגרת (כולל הרכבה)',         min: 180, max: 350, zone: 'arms' },
  hinge:        { name: 'ציר קיפול של זרוע',               min: 120, max: 240, zone: 'arms' },
  motor:        { name: 'מנוע',                            min: 150, max: 300, zone: 'motors' },
  motor_service:{ name: 'ניקוי מנוע והחלפת מיסב',           min: 80,  max: 160, zone: 'motors' },
  core_board:   { name: 'לוח ראשי / ESC',                   min: 450, max: 800, zone: 'body' },
  power_board:  { name: 'מחבר סוללה / לוח כוח',             min: 200, max: 400, zone: 'battery' },
  gimbal_motor: { name: 'מנוע או זרוע גימבל',              min: 300, max: 600, zone: 'gimbal' },
  gimbal_cable: { name: 'כבל פלקס של הגימבל',              min: 120, max: 250, zone: 'gimbal' },
  dampers:      { name: 'בולמי גומי לגימבל',               min: 40,  max: 90,  zone: 'gimbal' },
  lens_glass:   { name: 'זכוכית מגן לעדשה',                min: 60,  max: 150, zone: 'gimbal' },
  camera:       { name: 'מודול מצלמה וגימבל',              zone: 'gimbal', byTier: {
    micro: [350, 650], mini: [800, 1400], fpv: [900, 1600], air: [1300, 2300], pro: [2800, 4300], phantom: [1500, 2600] } },
  shell:        { name: 'מעטפת עליונה / תחתונה',            min: 200, max: 400, zone: 'body' },
  battery:      { name: 'סוללת טיסה',                       min: 300, max: 500, zone: 'battery' },
  antenna:      { name: 'אנטנות / מודול שידור',             min: 200, max: 400, zone: 'arms' },
  gps:          { name: 'מודול GPS',                        min: 200, max: 380, zone: 'body' },
  imu:          { name: 'מודול IMU',                        min: 200, max: 400, zone: 'body' },
  compass:      { name: 'מודול מצפן',                       min: 150, max: 300, zone: 'arms' },
  sensors:      { name: 'חיישני ראייה / מכשולים',           min: 250, max: 500, zone: 'body' },
  tof:          { name: 'חיישן ToF / חיישני מיקום תחתונים',  min: 180, max: 350, zone: 'body' },
  lidar:        { name: 'חיישן LiDAR',                      min: 300, max: 600, zone: 'body' },
  fan:          { name: 'מאוורר קירור',                     min: 100, max: 200, zone: 'body' },
  sd_slot:      { name: 'חריץ כרטיס SD',                    min: 150, max: 300, zone: 'body' },
  cleaning:     { name: 'ניקוי קורוזיה אולטרסוני',          min: 150, max: 250, zone: 'body', noScale: true },
  salt_cleaning:{ name: 'טיפול מלא במי ים (ניקוי וייבוש)',  min: 250, max: 400, zone: 'body', noScale: true },
  rc_repair:    { name: 'תיקון שלט (סטיק / מסך / טעינה)',   min: 200, max: 600, zone: null,   noScale: true },
};

export const INCIDENTS = [
  { id: 'crash',     label: 'התנגשות במכשול',   hint: 'קיר, עמוד, רכב' },
  { id: 'fall',      label: 'נפילה מגובה',       hint: 'איבוד שליטה או כוח' },
  { id: 'tree',      label: 'נתקע בעץ',          hint: 'ענפים, חוטים' },
  { id: 'landing',   label: 'נחיתה קשה',         hint: 'הפיכה, קרקע לא ישרה' },
  { id: 'water',     label: 'מים מתוקים או גשם', hint: 'בריכה, אגם, רטיבות' },
  { id: 'sea',       label: 'מי ים',             hint: 'נפילה לים, רסס מלח' },
  { id: 'sand',      label: 'חול או אבק',        hint: 'חוף, מדבר, אבק' },
  { id: 'transport', label: 'נפגע בתיק',         hint: 'לחץ, מכה בהובלה' },
  { id: 'sudden',    label: 'תקלה בלי אירוע',    hint: 'התחיל פתאום' },
  { id: 'power',     label: 'תקלת חשמל',         hint: 'ניתוק באוויר, טעינה' },
];

export const SYMPTOM_GROUPS = [
  { id: 'body',   label: 'מה רואים על הרחפן' },
  { id: 'flight', label: 'בטיסה' },
  { id: 'camera', label: 'מצלמה ותמונה' },
  { id: 'power',  label: 'חשמל, סוללה ושלט' },
  { id: 'app',    label: 'הודעות באפליקציה' },
];

export const SYMPTOMS = [
  { id: 'props_broken',    group: 'body',   label: 'מדחף שבור, סדוק או שחוק' },
  { id: 'guard_crack',     group: 'body',   label: 'מגן מדחפים סדוק או שבור' },
  { id: 'arm_damage',      group: 'body',   label: 'זרוע סדוקה או שבורה' },
  { id: 'arm_loose',       group: 'body',   label: 'זרוע רופפת בציר הקיפול' },
  { id: 'shell_crack',     group: 'body',   label: 'סדק במעטפת' },
  { id: 'lens_damage',     group: 'body',   label: 'עדשה סדוקה או שבורה' },
  { id: 'lens_scratch',    group: 'body',   label: 'שריטה על זכוכית העדשה' },
  { id: 'gimbal_hanging',  group: 'body',   label: 'הגימבל תלוי או רופף' },
  { id: 'dampers_torn',    group: 'body',   label: 'בולם גומי קרוע או חסר' },
  { id: 'corrosion',       group: 'body',   label: 'לחות, חלודה או שאריות מלח' },
  { id: 'sand_inside',     group: 'body',   label: 'חול או לכלוך בפנים' },
  { id: 'burnt_smell',     group: 'body',   label: 'ריח שרוף' },

  { id: 'motor_noise',     group: 'flight', label: 'רעש שחיקה ממנוע' },
  { id: 'motor_no_spin',   group: 'flight', label: 'מנוע לא מסתובב' },
  { id: 'vibration',       group: 'flight', label: 'רעידות או טיסה לא יציבה' },
  { id: 'wont_takeoff',    group: 'flight', label: 'לא ממריא' },
  { id: 'drifting',        group: 'flight', label: 'סחיפה, לא מחזיק מקום' },
  { id: 'weak_gps',        group: 'flight', label: 'GPS חלש או לא ננעל' },
  { id: 'short_range',     group: 'flight', label: 'ניתוקים או טווח קצר' },
  { id: 'random_brake',    group: 'flight', label: 'בלימות פתאומיות או חיישנים לא עובדים' },
  { id: 'landing_issue',   group: 'flight', label: 'נחיתה לא יציבה או לא מזהה קרקע' },
  { id: 'overheating',     group: 'flight', label: 'מתחמם, מאוורר רועש או שקט' },

  { id: 'no_video',        group: 'camera', label: 'אין תמונה, מסך שחור' },
  { id: 'horizon_tilt',    group: 'camera', label: 'אופק עקום' },
  { id: 'jello',           group: 'camera', label: 'ריצוד "ג׳לי" בווידאו' },
  { id: 'gimbal_stuck',    group: 'camera', label: 'הגימבל לא מתיישר בהדלקה' },
  { id: 'blurry',          group: 'camera', label: 'תמונה מטושטשת או לא בפוקוס' },
  { id: 'video_lag',       group: 'camera', label: 'שידור קופץ או מתעכב' },
  { id: 'sd_error',        group: 'camera', label: 'לא מקליט לכרטיס' },

  { id: 'no_power',        group: 'power',  label: 'הרחפן לא נדלק' },
  { id: 'no_connect',      group: 'power',  label: 'נדלק אבל לא מתחבר לשלט' },
  { id: 'battery_swollen', group: 'power',  label: 'סוללה נפוחה' },
  { id: 'battery_no_charge', group: 'power', label: 'סוללה לא נטענת או מתרוקנת מהר' },
  { id: 'battery_loose',   group: 'power',  label: 'סוללה לא ננעלת או ניתוק באוויר' },
  { id: 'rc_issue',        group: 'power',  label: 'בעיה בשלט: סטיק, מסך או טעינה' },

  { id: 'err_propulsion',  group: 'app',    label: 'Propulsion system error' },
  { id: 'err_motor',       group: 'app',    label: 'Motor / ESC error' },
  { id: 'err_gimbal',      group: 'app',    label: 'Gimbal motor overload' },
  { id: 'err_imu',         group: 'app',    label: 'IMU error / calibration required' },
  { id: 'err_compass',     group: 'app',    label: 'Compass error / interference' },
  { id: 'err_vision',      group: 'app',    label: 'Vision system / ToF error' },
  { id: 'err_battery',     group: 'app',    label: 'Battery cell abnormal' },
  { id: 'err_storage',     group: 'app',    label: 'SD card / storage error' },
];

// Knowledge base. incidents/symptoms: evidence weights. parts: what a repair replaces.
// optionalParts: often fixed by calibration or cleaning, so the part only widens the high estimate.
// requires: model feature the issue needs. tip: what the owner can safely try first.
export const ISSUES = [
  { id: 'props', title: 'מדחפים פגומים', severity: 'low',
    explain: 'מדחף שבור או שחוק יוצר חוסר איזון, רעידות ואובדן עילוי. זה הנזק הנפוץ והזול ביותר אחרי פגיעה.',
    tip: 'החלפת מדחפים אפשרית בבית. מחליפים תמיד זוג, לפי סימון הכיוון.',
    incidents: { crash: 2, tree: 3, fall: 1, landing: 2 },
    symptoms: { props_broken: 6, vibration: 2, err_propulsion: 2 },
    parts: ['props'], hours: 0.1 },
  { id: 'guards', title: 'מגני מדחפים שבורים', severity: 'low', requires: 'guards',
    explain: 'ברחפנים עם תעלות, המגן סופג את המכה. מגן סדוק יכול לגעת במדחף ולגרום לרעידות או לאזעקת הנעה.',
    incidents: { crash: 3, fall: 2, tree: 2, landing: 1 },
    symptoms: { guard_crack: 6, props_broken: 1, err_propulsion: 1 },
    parts: ['guard_frame'], hours: 0.75 },
  { id: 'arm', title: 'זרוע או מסגרת שבורה', severity: 'medium',
    explain: 'מכה צדית מעבירה את האנרגיה לזרוע. זרוע סדוקה משנה את זווית המנוע וגורמת לטיסה לא יציבה, ובתוכה עוברים כבלי המנוע והאנטנה.',
    incidents: { crash: 2, fall: 2, tree: 1, landing: 1 },
    symptoms: { arm_damage: 6, vibration: 2, err_propulsion: 1 },
    parts: ['arm', 'props'], hours: 1.5 },
  { id: 'hinge', title: 'ציר קיפול רופף', severity: 'low', requires: 'foldable',
    explain: 'ציר הקיפול נשחק או נסדק במכה. הזרוע מתנדנדת, והמנוע כבר לא עומד בזווית הנכונה.',
    incidents: { crash: 1, fall: 1, landing: 2, transport: 2 },
    symptoms: { arm_loose: 6, vibration: 2 },
    parts: ['hinge'], hours: 1 },
  { id: 'motor_dirt', title: 'חול או לכלוך במנוע', severity: 'low',
    explain: 'חול נכנס למיסבים ולמגנטים ויוצר רעש שחיקה. בשלב מוקדם מספיק ניקוי והחלפת מיסב.',
    tip: 'לא להמשיך לטוס עם רעש שחיקה: המנוע מתחמם והבקר עלול להישרף.',
    incidents: { sand: 6, landing: 2 },
    symptoms: { motor_noise: 4, sand_inside: 4 },
    parts: ['motor_service'], hours: 0.75 },
  { id: 'motor', title: 'מנוע פגום', severity: 'medium',
    explain: 'ציר שהתעקם במכה או ליפוף שנשרף גורמים לרעש, לרעידות ולהודעות הנעה. המנוע מוחלף כיחידה.',
    incidents: { crash: 1, fall: 2, tree: 1, landing: 1 },
    symptoms: { motor_noise: 4, motor_no_spin: 4, err_motor: 3, err_propulsion: 3, vibration: 2, burnt_smell: 2, wont_takeoff: 2 },
    parts: ['motor'], hours: 1 },
  { id: 'esc', title: 'לוח ראשי / בקר מנועים (ESC)', severity: 'high',
    explain: 'מנוע שנתקע בזמן שהבקר דוחף זרם עלול לשרוף את רכיב ה-ESC בלוח הראשי. הסימן: הודעת ESC ומנוע שלא מגיב בכלל.',
    incidents: { crash: 1, sudden: 2, water: 1 },
    symptoms: { err_motor: 4, motor_no_spin: 3, no_power: 2, burnt_smell: 3, wont_takeoff: 2 },
    parts: ['core_board'], hours: 2 },
  { id: 'gimbal_mech', title: 'גימבל פגוע מכנית', severity: 'medium',
    explain: 'הגימבל בולט מקדמת הרחפן וסופג את רוב המכות. זרוע או מנוע גימבל שהתעקמו גורמים להודעת Overload ולאופק עקום.',
    incidents: { crash: 3, fall: 2, tree: 1, landing: 1, transport: 3 },
    symptoms: { err_gimbal: 5, horizon_tilt: 4, gimbal_stuck: 4, gimbal_hanging: 3 },
    parts: ['gimbal_motor'], hours: 1.5 },
  { id: 'gimbal_cable', title: 'כבל פלקס של הגימבל', severity: 'medium',
    explain: 'כבל הפלקס הדק שמחבר את המצלמה לגוף נקרע בקלות במכה. התוצאה: מסך שחור או גימבל "מת" למרות שהרחפן טס. החלפת הכבל זולה בהרבה מהחלפת המצלמה.',
    incidents: { crash: 2, fall: 2, transport: 1 },
    symptoms: { no_video: 5, err_gimbal: 2, gimbal_stuck: 2, horizon_tilt: 1 },
    parts: ['gimbal_cable'], hours: 1.5 },
  { id: 'dampers', title: 'בולמי גומי של הגימבל', severity: 'low',
    explain: 'ארבעה בולמי גומי מבודדים את המצלמה מרעידות. בולם קרוע גורם לריצוד "ג׳לי" ולגימבל שנראה תלוי.',
    tip: 'בולמים מוחלפים בקלות ובזול. בדקו שכל ארבעת הפינים במקומם.',
    incidents: { crash: 1, transport: 2, landing: 1 },
    symptoms: { dampers_torn: 6, jello: 4, gimbal_hanging: 3 },
    parts: ['dampers'], hours: 0.3 },
  { id: 'camera', title: 'מודול המצלמה נפגע', severity: 'high',
    explain: 'עדשה סדוקה או חיישן פגוע. DJI מכיילת את המצלמה והגימבל כיחידה אחת, ולכן לרוב מחליפים את שניהם, וזה החלק היקר ברחפן.',
    incidents: { crash: 2, fall: 2, landing: 1 },
    symptoms: { lens_damage: 6, no_video: 2, blurry: 2 },
    parts: ['camera'], hours: 1 },
  { id: 'lens_glass', title: 'זכוכית העדשה שרוטה', severity: 'low',
    explain: 'שריטה על זכוכית המגן או על הפילטר מטשטשת את התמונה. ברוב הדגמים מחליפים רק את הזכוכית, בלי לגעת במצלמה.',
    tip: 'אם יש פילטר ND, הסירו אותו ובדקו קודם: לפעמים רק הפילטר שרוט.',
    incidents: { crash: 1, landing: 2, sand: 2 },
    symptoms: { lens_scratch: 6, blurry: 3 },
    parts: ['lens_glass'], hours: 0.5 },
  { id: 'water', title: 'נזקי מים וקורוזיה', severity: 'high',
    explain: 'מים יוצרים קצר חשמלי וקורוזיה שממשיכה להתפשט גם אחרי שהרחפן יבש. כל שעה משנה.',
    tip: 'לא להדליק ולא לטעון. להוציא סוללה, לייבש מבחוץ ולהביא לניקוי מהר ככל האפשר.',
    incidents: { water: 8 },
    symptoms: { corrosion: 5, no_power: 2, no_connect: 1 },
    parts: ['cleaning', 'core_board'], hours: 2.5 },
  { id: 'saltwater', title: 'נזק מי ים', severity: 'high',
    explain: 'מלח מוליך חשמל ומאכל מגעים בתוך שעות. גם אחרי ניקוי, הסיכוי להציל רחפן שטבע בים נמוך, ולעיתים קרובות התיקון לא משתלם.',
    tip: 'לשטוף מיד במים מזוקקים או מתוקים, לא להדליק, ולהביא למעבדה עוד באותו יום.',
    incidents: { sea: 10 },
    symptoms: { corrosion: 4, no_power: 2 },
    parts: ['salt_cleaning', 'core_board', 'motor', 'camera'], hours: 3.5 },
  { id: 'battery', title: 'סוללת טיסה פגומה', severity: 'medium',
    explain: 'תא נפוח או תא עם סטיית מתח גורם לניתוק באוויר ולסירוב לטעון. סוללה נפוחה מסוכנת.',
    tip: 'לא לטעון ולא לטוס עם סוללה נפוחה. לפרוק ולמחזר.',
    incidents: { power: 4, fall: 1 },
    symptoms: { battery_swollen: 7, battery_no_charge: 5, err_battery: 5, no_power: 1 },
    parts: ['battery'], hours: 0 },
  { id: 'battery_contacts', title: 'מחבר הסוללה / לוח הכוח', severity: 'medium',
    explain: 'פינים כפופים או תושבת סדוקה גורמים לסוללה לא להינעל או להתנתק ברגע של מכה, ואז הרחפן נופל.',
    incidents: { power: 3, landing: 2, fall: 1 },
    symptoms: { battery_loose: 6, no_power: 2 },
    parts: ['power_board'], hours: 1.5 },
  { id: 'transmission', title: 'אנטנות / מודול שידור', severity: 'medium',
    explain: 'האנטנות עוברות בתוך הזרועות או הרגליים ונקרעות במכה. התוצאה: טווח קצר, תמונה קופצת וניתוקים.',
    incidents: { crash: 1, tree: 2, sudden: 1, fall: 1 },
    symptoms: { short_range: 5, video_lag: 4, no_connect: 3 },
    parts: ['antenna'], hours: 1.5 },
  { id: 'gps', title: 'מודול GPS', severity: 'medium',
    explain: 'מודול GPS פגוע או כבל מנותק משאירים את הרחפן במצב ATTI: הוא נסחף ברוח ולא חוזר הביתה בבטחה.',
    incidents: { crash: 1, fall: 1, sudden: 1 },
    symptoms: { weak_gps: 6, drifting: 2 },
    parts: ['gps'], hours: 1.5 },
  { id: 'imu', title: 'IMU', severity: 'low', optionalParts: true,
    explain: 'מכה חזקה משבשת את חיישני התנועה. ברוב המקרים כיול IMU פותר את הבעיה, ורק לעיתים צריך להחליף מודול.',
    tip: 'כיול IMU באפליקציה, על משטח ישר לגמרי, אחרי שהרחפן התקרר.',
    incidents: { fall: 1, crash: 1, sudden: 1 },
    symptoms: { err_imu: 6, drifting: 2, vibration: 1, wont_takeoff: 1 },
    parts: ['imu'], hours: 0.5 },
  { id: 'compass', title: 'מצפן', severity: 'low', optionalParts: true,
    explain: 'שגיאת מצפן נובעת בדרך כלל מהפרעה מגנטית: מתכת, בטון מזוין או קווי חשמל. כשהיא נשארת גם בשטח פתוח, המודול כנראה נפגע.',
    tip: 'להתרחק ממתכת ולבצע כיול מצפן בשטח פתוח.',
    incidents: { sudden: 2, crash: 1, fall: 1 },
    symptoms: { err_compass: 6, drifting: 2, weak_gps: 1 },
    parts: ['compass'], hours: 0.5 },
  { id: 'vision', title: 'חיישני ראייה ומכשולים', severity: 'medium', requires: 'sensors', optionalParts: true,
    explain: 'מכה בקדמת הרחפן מזיזה או סודקת את מצלמות הראייה. לפעמים מספיק ניקוי וכיול, לפעמים צריך להחליף.',
    tip: 'לנקות את חלונות החיישנים ולבצע כיול ראייה במחשב.',
    incidents: { crash: 3, fall: 1, tree: 1 },
    symptoms: { err_vision: 5, random_brake: 4 },
    parts: ['sensors'], hours: 1 },
  { id: 'downward', title: 'חיישני מיקום תחתונים / ToF', severity: 'low', optionalParts: true,
    explain: 'החיישנים התחתונים מחזיקים את הרחפן במקום בלי GPS ומזהים קרקע בנחיתה. לכלוך או מכה מתחתית גורמים לסחיפה ולנחיתה מהוססת.',
    incidents: { landing: 3, sand: 2, fall: 1 },
    symptoms: { landing_issue: 5, drifting: 2, err_vision: 2 },
    parts: ['tof'], hours: 1 },
  { id: 'lidar', title: 'חיישן LiDAR', severity: 'medium', requires: 'lidar',
    explain: 'חיישן ה-LiDAR בחזית עוזר לזהות מכשולים גם בחושך. מכה חזיתית עלולה לסדוק את החלון או להזיז את החיישן.',
    incidents: { crash: 3 },
    symptoms: { err_vision: 3, random_brake: 3 },
    parts: ['lidar'], hours: 1.25 },
  { id: 'fan', title: 'מאוורר קירור', severity: 'low', requires: 'fan',
    explain: 'מאוורר תקוע מחול או מכה גורם להתחממות ולכיבוי הקלטה. בלי קירור, הלוח הראשי נשחק מהר.',
    incidents: { sand: 3, crash: 1 },
    symptoms: { overheating: 6, sand_inside: 1 },
    parts: ['fan'], hours: 1 },
  { id: 'shell', title: 'מעטפת סדוקה', severity: 'low',
    explain: 'סדק במעטפת הוא בעיקר קוסמטי, אבל סדק ליד הזרועות מחליש את המבנה ומכניס לחות ואבק.',
    incidents: { crash: 1, fall: 2, landing: 1 },
    symptoms: { shell_crack: 6 },
    parts: ['shell'], hours: 1 },
  { id: 'storage', title: 'כרטיס זיכרון או חריץ SD', severity: 'low', optionalParts: true,
    explain: 'ברוב המקרים הבעיה בכרטיס עצמו: איטי מדי, מזויף או פגום. חריץ שבור קורה בעיקר אחרי מכה בצד.',
    tip: 'לנסות כרטיס אחר מסוג V30 ומעלה ולפרמט אותו ברחפן.',
    incidents: { sudden: 1, crash: 1 },
    symptoms: { sd_error: 5, err_storage: 5 },
    parts: ['sd_slot'], hours: 0.75 },
  { id: 'firmware', title: 'קושחה או הגדרות', severity: 'low',
    explain: 'תקלות שמופיעות פתאום, בלי מכה, הן לעיתים קרובות קושחה לא מעודכנת או חוסר תאימות בין השלט, הסוללה והרחפן.',
    tip: 'לעדכן את הרחפן, השלט וכל הסוללות לאותה גרסה, ולחבר מחדש את השלט.',
    incidents: { sudden: 3 },
    symptoms: { no_connect: 3, err_imu: 1, err_battery: 1, wont_takeoff: 1 },
    parts: [], hours: 0.5 },
  { id: 'controller', title: 'שלט רחוק', severity: 'low',
    explain: 'סטיק שזז לבד, מסך שבור או שלט שלא נטען. השלט נפגע לא פחות מהרחפן, בעיקר בנפילה מהיד.',
    incidents: { sudden: 1, transport: 1 },
    symptoms: { rc_issue: 7, no_connect: 2 },
    parts: ['rc_repair'], hours: 0.5 },
];

const LIKELY = 6;    // score from which an issue counts as likely and is priced
const POSSIBLE = 3;  // score from which an issue is shown as possible

const round10 = (n) => Math.round(n / 10) * 10;

export function modelHas(drone, feature) {
  return !feature || drone.features.includes(feature);
}

export function partPrice(partId, tier) {
  const part = PARTS[partId];
  const t = TIERS[tier];
  if (!part || !t) throw new Error(`unknown part or tier: ${partId}/${tier}`);
  if (part.byTier) return { min: part.byTier[tier][0], max: part.byTier[tier][1] };
  const f = part.noScale ? 1 : t.factor;
  return { min: round10(part.min * f), max: round10(part.max * f) };
}

/** The issues that can happen to this model (e.g. no LiDAR issue on a drone without LiDAR). */
export function issuesFor(drone) {
  return ISSUES.filter((i) => modelHas(drone, i.requires));
}

/**
 * @param {{model: string, incident?: string, symptoms?: string[], photoSymptoms?: string[]}} input
 *   photoSymptoms: symptom ids suggested by the photo analysis; they count as evidence too.
 */
export function diagnose({ model, incident, symptoms = [], photoSymptoms = [] }) {
  const drone = MODELS.find((m) => m.id === model);
  if (!drone) throw new Error(`unknown model: ${model}`);
  const known = new Set(SYMPTOMS.map((s) => s.id));
  const evidence = new Set([...symptoms, ...photoSymptoms].filter((s) => known.has(s)));

  const scored = issuesFor(drone).map((issue) => {
    let score = incident ? issue.incidents[incident] || 0 : 0;
    const matched = [];
    for (const s of evidence) {
      if (issue.symptoms[s]) { score += issue.symptoms[s]; matched.push(s); }
    }
    // Without a matching symptom an issue stays a guess from the incident alone,
    // except for incidents that are damage by themselves (water, sea).
    if (matched.length === 0 && !['water', 'sea'].includes(incident)) score = Math.min(score, LIKELY - 1);
    const confidence = Math.min(0.95, score / (score + 4));
    return { ...issue, score, matched, confidence: Math.round(confidence * 100) / 100 };
  })
    .filter((i) => i.score >= POSSIBLE)
    .sort((a, b) => b.score - a.score);

  const likely = scored.filter((i) => i.score >= LIKELY);
  const possible = scored.filter((i) => i.score < LIKELY).slice(0, 4);

  // Likely issues set the low end; possible issues and optional parts widen the high end.
  // A part shared by several issues is counted once.
  const lines = new Map();
  const addParts = (issue, certain) => {
    for (const p of issue.parts) {
      const sure = certain && !issue.optionalParts;
      const prev = lines.get(p);
      if (!prev || (sure && !prev.certain)) lines.set(p, { id: p, name: PARTS[p].name, zone: PARTS[p].zone, certain: sure, ...partPrice(p, drone.tier) });
    }
  };
  likely.forEach((i) => addParts(i, true));
  possible.forEach((i) => addParts(i, false));

  // Work on the same opened drone overlaps: full time for the longest job, half for the rest.
  const hoursOf = (list) => list.map((i) => i.hours).sort((a, b) => b - a)
    .reduce((sum, h, idx) => sum + (idx === 0 ? h : h / 2), 0);
  const hoursMin = hoursOf(likely);
  const hoursMax = hoursOf([...likely, ...possible]);
  const parts = [...lines.values()];
  const partsMin = parts.filter((p) => p.certain).reduce((s, p) => s + p.min, 0);
  const partsMax = parts.reduce((s, p) => s + p.max, 0);

  const labor = { hoursMin, hoursMax, rate: LABOR_RATE, min: round10(hoursMin * LABOR_RATE), max: round10(hoursMax * LABOR_RATE) };
  let min = partsMin + labor.min;
  let max = partsMax + labor.max;
  if (min === 0) min = DIAGNOSTIC_FEE;
  if (max < min) max = min;

  const ratio = max / drone.newPrice;
  let verdict;
  if (scored.length === 0) verdict = 'inspect';
  else if (ratio >= 0.7) verdict = 'replace';
  else if (ratio >= 0.4) verdict = 'consider';
  else verdict = 'repair';

  const zoneOf = (list) => [...new Set(list.map((p) => p.zone).filter(Boolean))];
  const zones = zoneOf(parts.filter((p) => p.certain));
  return {
    drone,
    likely,
    possible,
    parts,
    labor,
    price: { min, max, currency: 'ILS' },
    verdict,
    zones,
    maybeZones: zoneOf(parts.filter((p) => !p.certain)).filter((z) => !zones.includes(z)),
    tips: [...likely, ...possible].map((i) => i.tip).filter(Boolean),
    severity: likely.some((i) => i.severity === 'high') ? 'high' : likely.length ? 'medium' : 'low',
  };
}
