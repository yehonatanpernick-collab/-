// The fleet: fictional aircraft. Rendering recipe + flight numbers. Distances in metres of the airframe frame (x right, y up, z aft).
const glassK = [0.05, 0.06, 0.065, 0.22];
export const FLEET = {
  c172: {
    name: 'דרור', role: 'מטוס קל', line: 'קל, סלחני ומהיר להמריא. המטוס הנכון להתחיל איתו.', radius: 6.6, stars: { speed: 2, agility: 3, easy: 5 },
    mats: { Body: { liv: 'c172', tex: 0 }, Window: { glass: true, tex: 0, col: glassK }, Metal: { metal: 0.9, rough: 0.28, no: ['c'], col: [0.62, 0.63, 0.65, 1] }, Front: { col: [0.02, 0.02, 0.022, 1], metal: 0.2, rough: 0.7 }, 'Material.004': { col: [0.55, 0.56, 0.58, 1], metal: 0.6, rough: 0.4, tex: 0 }, Tyre: { metal: 0.1 }, 'Material.002': { col: [0.78, 0.13, 0.012, 1], metal: 0, rough: 0.25, coat: 1 } },
    hinge: { rud: { p: [0, 0.13, 4.70], a: [0, 1.28, 5.32] }, elev: { p: [-1, 0.103, 4.80], a: [1, 0.103, 4.80] }, flapL: { p: [-0.5, 0.74, 0.86], a: [-2.5, 0.74, 0.86] }, flapR: { p: [0.5, 0.74, 0.86], a: [2.5, 0.74, 0.86] }, ailL: { p: [-2.6, 0.83, 0.86], a: [-5.3, 0.83, 0.70] }, ailR: { p: [2.6, 0.83, 0.86], a: [5.3, 0.83, 0.70] } },
    limits: { ail: 20, elev: 24, rud: 22, flap: 34 }, prop: { p: [0, 0.036, -2.34], r: 0.80, blades: 2, chord: 0.10, rps: 42, col: [0.05, 0.05, 0.055], fade: ['Screw', 'Material.002'] },
    lights: { left: [-5.46, 0.86, 0.35], right: [5.46, 0.86, 0.35], tail: [0, 0.12, 5.45], beacon: [0, 1.50, 5.5], land: [[-0.9, -0.1, -1.9]] },
    cam: { chase: [0, 2.7, 13.5], look: [0, 0.9, -6], eye: [-0.24, 0.50, -0.20], wing: [-5.2, 1.25, 1.9], orbit: 13 }, sound: 'piston',
    fm: { mass: 1080, I: [1420, 2450, 1900], S: 16.2, b: 11, c: 1.49, CL0: 0.30, CLa: 4.9, aS: 15.5, CLf: 0.75, CD0: 0.0285, e: 0.80, CDg: 0, CDf: 0.045, P: 225e3, Ts: 4600, eta: 0.80, idle: 0.04, spool: 2.2, pmax: 95, nmax: 3.8, nmin: -1.5, qmax: 32, vne: 88, vref: 32, vr: 30, tauR: 0.20, tauP: 0.24, brake: 5.2, steer: 32, gear: [[0, -1.182, -1.50, 0.16], [-1.30, -1.182, 0.30, 0.20], [1.30, -1.182, 0.30, 0.20]], hull: [[0, -0.1, -2.5], [0, -0.55, 0.3], [0, -0.1, 5.3], [-5.5, 0.85, 0.3], [5.5, 0.85, 0.3], [0, 1.45, 5.3], [0, 0.95, 0]], fixed: true },
  },
  p51: {
    name: 'נץ', role: 'מטוס מירוץ', line: 'מנוע ענק, כנף מהירה ואלומיניום מלוטש. נבנה למירוצים בקניון.', radius: 6.9, stars: { speed: 4, agility: 4, easy: 3 },
    mats: (() => { const o = {}; for (const k of ['material', 'bdos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho']) o[k] = { liv: 'p51', no: ['c', 'r'], ns: 0.28 }; o.diecisiete = { glass: true, tex: 0, col: glassK }; o.dieciseis = { col: [0.02, 0.02, 0.022, 1], metal: 0.3, rough: 0.5, no: ['r', 'c'] }; o.ddiecisocho = { no: ['c', 'r', 'n'], col: [0.56, 0.012, 0.010, 1], metal: 0, rough: 0.25, coat: 1 }; o.diecisnueve = { col: [0.55, 0.56, 0.57, 1], metal: 1, rough: 0.35, no: ['r'] }; o.diez = { col: [0.75, 0.76, 0.77, 1], metal: 1, rough: 0.3, tex: 0 }; o.nueve = { col: [0.75, 0.76, 0.77, 1], metal: 1, rough: 0.3, tex: 0 }; return o; })(),
    limits: { ail: 18, elev: 24, rud: 26, flap: 42 }, prop: { p: [0, 0.003, -3.0], r: 1.24, blades: 4, chord: 0.17, rps: 34, col: [0.03, 0.03, 0.032], fade: ['dieciseis'] },
    gearTurn: { gearL: { p: [-1.86, -0.18, -0.55], a: [0.05, 0, 1], ang: 84, hide: 0.02 }, gearR: { p: [1.86, -0.18, -0.55], a: [0.05, 0, 1], ang: -84, hide: 0.02 }, gearT: { p: [0, -0.05, 4.3], a: [1, 0, 0], ang: 80, hide: 0.1 }, gearD: { p: [0, -0.62, -0.4], a: [1, 0, 0], ang: 0, hide: 0.05 } },
    lights: { left: [-5.6, 0.1, 0.6], right: [5.6, 0.1, 0.6], tail: [0, 0.8, 6.3], beacon: [0, 1.93, 5.8], land: [[-2.6, -0.2, -0.2]] },
    cam: { chase: [0, 2.9, 14], look: [0, 0.8, -8], eye: [0, 0.80, 0.72], wing: [-5.1, 0.9, 2.3], orbit: 14 }, sound: 'v12',
    fm: { mass: 3900, I: [9200, 13600, 17500], S: 21.9, b: 11.3, c: 2.0, CL0: 0.13, CLa: 4.9, aS: 16.5, CLf: 0.6, CD0: 0.0165, e: 0.80, CDg: 0.022, CDf: 0.06, P: 1750e3, Ts: 19500, eta: 0.84, idle: 0.03, spool: 1.6, pmax: 140, nmax: 7.5, nmin: -3, qmax: 46, vne: 255, vref: 54, vr: 48, tauR: 0.14, tauP: 0.19, brake: 2.5, steer: 24, gear: [[0.02, -0.809, 4.23, 0.12], [-1.74, -1.938, -0.58, 0.24], [1.74, -1.938, -0.58, 0.24]], taildragger: true, hull: [[0, 0, -3.3], [0, -1.0, 0.8], [0, 0, 5.8], [-5.6, 0.1, 0.9], [5.6, 0.1, 0.9], [0, 1.9, 5.9], [0, 1.05, 1]] },
  },
  miljet: {
    name: 'סיס', role: 'מטוס מנהלים', line: 'חוצה את הארכיפלג בכמה דקות. חלק, יציב ויפה בשקיעה.', radius: 10.2, stars: { speed: 4, agility: 3, easy: 4 },
    mats: { material_0: { liv: 'miljet', tex: 0 }, 'gear:material_0': { metal: 0.5, rough: 0.45 }, material_1: { liv: 'miljet', tex: 0 }, material_8: { glass: true, tex: 0, col: [0.012, 0.015, 0.02, 0.86] }, int_light: { col: [0.9, 0.85, 0.75, 1], em: [0.5, 0.42, 0.3], rough: 0.9 } },
    hinge: { flapR: { p: [1.15, -0.66, 0.50], a: [4.69, -0.62, 1.62] }, flapL: { p: [-1.15, -0.66, 0.50], a: [-4.69, -0.62, 1.62] } }, flapRest: 27, limits: { ail: 20, elev: 20, rud: 24, flap: 30 },
    gearTurn: { gearN: { p: [0, -0.95, -6.35], a: [1, 0, 0], ang: -86, hide: 0.03 }, gearL: { p: [-1.72, -0.85, 0.05], a: [0, 0, 1], ang: 84, hide: 0.03 }, gearR: { p: [1.72, -0.85, 0.05], a: [0, 0, 1], ang: -84, hide: 0.03 } },
    lights: { left: [-8.15, 0.1, 3.0], right: [8.15, 0.1, 3.0], tail: [0, 1.5, 7.7], beacon: [0, 3.98, 7.6], land: [[-1.6, -0.8, -3.2], [1.6, -0.8, -3.2]] },
    cam: { chase: [0, 3.9, 21], look: [0, 1.2, -12], eye: [-0.42, 0.44, -6.15], wing: [-7.2, 1.5, 5.4], orbit: 21 }, sound: 'jet',
    fm: { mass: 8200, I: [26000, 52000, 72000], S: 30, b: 16.4, c: 2.0, CL0: 0.22, CLa: 5.2, aS: 15, CLf: 0.95, CD0: 0.0205, e: 0.82, CDg: 0.018, CDf: 0.06, T: 38000, idle: 0.05, spool: 0.75, pmax: 75, nmax: 4, nmin: -1.5, qmax: 22, vne: 255, vref: 60, vr: 56, tauR: 0.30, tauP: 0.32, brake: 4.6, steer: 30, gear: [[0, -1.95, -6.65, 0.26], [-1.70, -1.95, 0.35, 0.26], [1.70, -1.95, 0.35, 0.26]], hull: [[0, -0.2, -8.9], [0, -1.1, 0], [0, 0.6, 7.6], [-8.2, 0, 2.8], [8.2, 0, 2.8], [0, 3.95, 7.5], [0, 1, 0]] },
  },
  b789: {
    name: 'אלבטרוס', role: 'מטוס נוסעים', line: 'מאתיים טונות באוויר. סבלנות, תכנון מוקדם ונחיתה רכה.', radius: 33, stars: { speed: 4, agility: 1, easy: 3 },
    mats: (() => { const o = {}; for (const k of ['material_0', 'Metal_Fuselage_2', 'Livery_White', 'Fuselage_Wing_Section.EDIT2', 'Tail_Metal_Singapore', 'Rudder_Metal_Singapore', 'Metal_Wing', 'Gear_Door_Metal.001', 'Gear_Door_Metal', 'Metal_pylon', 'Wing_Metal']) o[k] = { liv: 'b789' }; o.Metal = { liv: 'b789' }; o.Metal_Engine = { liv: 'nacelle' }; o.Glass = { col: [0.008, 0.01, 0.013, 1], rough: 0.05, metal: 0, coat: 1 }; o.White_glass = { glass: true, col: [0.5, 0.5, 0.5, 0.12] }; o.Light = { col: [0.3, 0.02, 0.02, 1], rough: 0.2 }; o.Green_Light = { col: [0.02, 0.3, 0.02, 1], rough: 0.2 }; o.Rubber = { col: [0.018, 0.018, 0.019, 1], rough: 0.85 }; o.Fan_Blade = { col: [0.10, 0.10, 0.11, 1], metal: 0.9, rough: 0.35 }; o.Fan_Blade_Mount = { col: [0.55, 0.56, 0.58, 1], metal: 0.9, rough: 0.3 }; return o; })(),
    limits: { ail: 20, elev: 22, rud: 24, flap: 34 }, fans: { fanL: [-9.52, -0.59], fanR: [9.52, -0.59] },
    lights: { left: [-29.6, 4.2, 10.4], right: [29.6, 4.2, 10.4], tail: [0, 1.9, 30.6], beacon: [0, 4.55, 0], land: [[-3.3, 0.3, -5], [3.3, 0.3, -5]] },
    cam: { chase: [0, 13, 72], look: [0, 4, -40], eye: [-0.55, 2.35, -27.0], wing: [-27, 6.8, 17], orbit: 68 }, sound: 'heavy',
    fm: { mass: 190000, I: [1.55e7, 2.5e7, 3.9e7], S: 377, b: 60, c: 6.9, CL0: 0.25, CLa: 5.5, aS: 14, CLf: 1.1, CD0: 0.0185, e: 0.86, CDg: 0.017, CDf: 0.065, T: 690000, idle: 0.045, spool: 0.42, pmax: 24, nmax: 2.5, nmin: -0.5, qmax: 9, vne: 250, vref: 74, vr: 76, tauR: 0.75, tauP: 0.7, brake: 4.2, steer: 50, gear: [[0, -3.171, -26.0, 0.5], [-4.23, -3.523, 0.25, 0.6], [4.23, -3.523, 0.25, 0.6]], hull: [[0, 0, -30], [0, -1.5, 0], [0, 1.2, 28], [-30, 4, 10], [30, 4, 10], [-9.5, -2, -6], [9.5, -2, -6], [0, 12.7, 30]] },
  },
  f35: {
    name: 'עיט', role: 'מטוס קרב', line: 'מבער, פניות של תשעה ג׳י ומהירות על־קולית.', radius: 9.2, stars: { speed: 5, agility: 5, easy: 2 },
    mats: { mat_4: { liv: 'f35', ns: 1 }, mat_15: { glass: true, tex: 0, col: [0.16, 0.10, 0.03, 0.30] }, mat_14: { glass: true, tex: 0, col: [0.02, 0.2, 0.05, 0.05] }, mat_7: { emGain: 0 }, mat_8: { em: [0, 0, 0] } },
    limits: { ail: 16, elev: 18, rud: 22, flap: 18 }, burner: { p: [0, -0.46, 5.5], r: 0.52, len: 6.5 },
    lights: { left: [-5.3, -0.05, 2.1], right: [5.3, -0.05, 2.1], tail: [0, -0.1, 6.2], beacon: [0, 0.75, 1.2], land: [[0, -1.3, -4.3]] },
    cam: { chase: [0, 3.3, 17], look: [0, 1.0, -12], eye: [0, 0.60, -5.05], wing: [-4.9, 1.4, 4.9], orbit: 17 }, sound: 'fighter',
    fm: { mass: 16500, I: [24000, 92000, 105000], S: 42.7, b: 10.7, c: 4.6, CL0: 0.04, CLa: 3.7, aS: 32, CLf: 0.35, CD0: 0.0185, e: 0.72, CDg: 0.022, CDf: 0.03, T: 128000, Tab: 205000, idle: 0.05, spool: 1.0, pmax: 250, nmax: 9, nmin: -3, qmax: 60, vne: 620, vref: 72, vr: 70, tauR: 0.10, tauP: 0.15, brake: 5.5, steer: 30, gear: [[0, -2.408, -4.29, 0.34], [-1.97, -2.405, 2.40, 0.36], [1.97, -2.405, 2.40, 0.36]], hull: [[0, -0.4, -7.9], [0, -1.2, 1], [0, -0.3, 6], [-5.3, 0, 2.2], [5.3, 0, 2.2], [0, 2, 5.5], [0, 1, -4]] },
  },
};
export const ORDER = ['c172', 'p51', 'miljet', 'b789', 'f35'];
