// Graphics presets. 'auto' starts from a guess and then follows the measured frame time.
export const PRESETS = {
  low: { name: 'נמוך', sdf: 2048, tex: 512, scale: 0.6, mp: 0.85, grid: 16, lodRange: 560, aniso: 2, terrShadow: 1024, cloud: { div: 4, steps: 30, light: 3, shaft: 6 }, shadow: 1024, casc: 1, trees: 0.35, treeDist: 2600, bld: 0.6, ocean: 128, oceanC: 2, meso: 512, micro: 512, farm: 2, env: 32, msaa: 2, refl: 0, grass: 0 },
  med: { name: 'בינוני', sdf: 2048, tex: 512, scale: 0.72, mp: 1.7, grid: 24, lodRange: 720, aniso: 4, terrShadow: 1024, cloud: { div: 3, steps: 44, light: 4, shaft: 8 }, shadow: 1536, casc: 2, trees: 0.65, treeDist: 4200, bld: 1, ocean: 128, oceanC: 3, meso: 1024, micro: 512, farm: 2, env: 64, msaa: 4, refl: 1, grass: 1 },
  high: { name: 'גבוה', scale: 0.85, mp: 3.3, grid: 32, lodRange: 860, aniso: 8, terrShadow: 2048, cloud: { div: 2, steps: 60, light: 5, shaft: 12 }, shadow: 2048, casc: 3, trees: 1, treeDist: 6200, bld: 1, ocean: 256, oceanC: 3, meso: 1024, micro: 1024, farm: 4, env: 128, msaa: 4, refl: 1, grass: 1 },
  ultra: { name: 'אולטרה', scale: 1, mp: 8.3, grid: 32, lodRange: 1150, aniso: 16, terrShadow: 2048, cloud: { div: 2, steps: 88, light: 6, shaft: 18 }, shadow: 3072, casc: 3, trees: 1.4, treeDist: 8200, bld: 1, ocean: 256, oceanC: 3, meso: 1024, micro: 1024, farm: 4, env: 128, msaa: 4, refl: 1, grass: 1 },
};
// First guess from the kind of device and the name of its graphics chip; afterwards the measured frame time decides.
export function guess(gpu = '') {
  const touch = matchMedia('(pointer:coarse)').matches, g = gpu.toLowerCase(), apple = /iphone|ipad|macintosh/i.test(navigator.userAgent); if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'low';
  if (touch) return apple || /adreno \(tm\) [78]\d\d|mali-g7[1-9]\d|immortalis|xclipse|apple/.test(g) ? 'med' : 'low'; return /intel/.test(g) && !/arc/.test(g) ? 'med' : 'high';
}
