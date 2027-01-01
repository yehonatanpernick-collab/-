// Graphics presets. 'auto' starts from a guess and then follows the measured frame time.
export const PRESETS = {
  low: { name: 'נמוך', scale: 0.6, maxH: 900, grid: 16, lodRange: 560, aniso: 2, terrShadow: 1024, cloud: { div: 4, steps: 30, light: 3, shaft: 6 }, shadow: 1024, casc: 1, trees: 0.35, treeDist: 2600, bld: 0.6, ocean: 128, oceanC: 2, meso: 512, micro: 512, farm: 2, env: 32, msaa: 2, refl: 0, grass: 0 },
  med: { name: 'בינוני', scale: 0.72, maxH: 1080, grid: 24, lodRange: 720, aniso: 4, terrShadow: 1024, cloud: { div: 3, steps: 44, light: 4, shaft: 8 }, shadow: 1536, casc: 2, trees: 0.65, treeDist: 4200, bld: 1, ocean: 128, oceanC: 3, meso: 1024, micro: 512, farm: 2, env: 64, msaa: 4, refl: 1, grass: 1 },
  high: { name: 'גבוה', scale: 0.85, maxH: 1440, grid: 32, lodRange: 860, aniso: 8, terrShadow: 2048, cloud: { div: 2, steps: 60, light: 5, shaft: 12 }, shadow: 2048, casc: 3, trees: 1, treeDist: 6200, bld: 1, ocean: 256, oceanC: 3, meso: 1024, micro: 1024, farm: 4, env: 128, msaa: 4, refl: 1, grass: 1 },
  ultra: { name: 'אולטרה', scale: 1, maxH: 2160, grid: 32, lodRange: 1150, aniso: 16, terrShadow: 2048, cloud: { div: 2, steps: 88, light: 6, shaft: 18 }, shadow: 3072, casc: 3, trees: 1.4, treeDist: 8200, bld: 1, ocean: 256, oceanC: 3, meso: 1024, micro: 1024, farm: 4, env: 128, msaa: 4, refl: 1, grass: 1 },
};
export function guess() {
  const touch = matchMedia('(pointer:coarse)').matches, small = Math.min(screen.width, screen.height) < 600;
  return touch ? (small ? 'low' : 'med') : 'high';
}
