// Weather presets.
// cl: coverage, base m, thickness m, extinction | ci: ice clouds high up, ac: mackerel cloud below them | fog: density 1/m, scale height, patchiness 0..1 | haze: aerosol multiplier | wind: from deg, m/s, gust, storm | wet, rain 0..1
export const WEATHER = {
  clear: { name: 'בהיר', cl: [0.16, 1700, 800, 0.045], ci: 0.45, ac: 0, fog: [0, 120], haze: 1, wind: [230, 3, 0.10, 0], wet: 0, rain: 0 },
  fair: { name: 'ענני נוצה', cl: [0.42, 1400, 1700, 0.050], ci: 0.60, ac: 0.20, fog: [0, 120], haze: 1, wind: [240, 5, 0.25, 0], wet: 0, rain: 0 },
  broken: { name: 'מעונן חלקית', cl: [0.58, 1250, 2900, 0.052], ci: 0.5, ac: 0.35, fog: [0, 120], haze: 1.3, wind: [250, 8, 0.45, 0], wet: 0.1, rain: 0 },
  mist: { name: 'ערפל בוקר', cl: [0.20, 2100, 600, 0.04], ci: 0.55, ac: 0.55, fog: [0.0017, 78, 1], haze: 2.1, wind: [200, 1.5, 0.05, 0], wet: 0.35, rain: 0 },
  storm: { name: 'סערה', cl: [0.93, 780, 3300, 0.052], ci: 0, fog: [0.00015, 820, 0.75], haze: 2.4, wind: [262, 13, 0.8, 0.55], wet: 1, rain: 1 },
};
export const WORDER = ['clear', 'fair', 'broken', 'mist', 'storm'];
