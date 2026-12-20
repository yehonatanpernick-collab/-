// Top-view drone illustration as SVG. Every part carries data-zone (for damage highlights)
// and data-x / data-y (the direction it moves in the exploded view).
const ARMS = [
  { id: 'fl', x: 92,  y: 92,  dx: -1, dy: -1 },
  { id: 'fr', x: 308, y: 92,  dx: 1,  dy: -1 },
  { id: 'rl', x: 92,  y: 308, dx: -1, dy: 1 },
  { id: 'rr', x: 308, y: 308, dx: 1,  dy: 1 },
];

export function droneSVG({ idPrefix = 'd', spin = true } = {}) {
  const g = `${idPrefix}-grad`;
  const arms = ARMS.map((a) => `
    <g class="part" data-zone="arms" data-x="${a.dx * 24}" data-y="${a.dy * 24}">
      <line x1="200" y1="200" x2="${a.x}" y2="${a.y}" class="arm" />
    </g>`).join('');
  const motors = ARMS.map((a) => `
    <g class="part" data-zone="motors" data-x="${a.dx * 44}" data-y="${a.dy * 44}">
      <circle cx="${a.x}" cy="${a.y}" r="19" class="motor" />
      <circle cx="${a.x}" cy="${a.y}" r="7" class="motor-cap" />
    </g>`).join('');
  const props = ARMS.map((a, i) => `
    <g class="part" data-zone="props" data-x="${a.dx * 66}" data-y="${a.dy * 66}">
      <g class="prop ${spin ? 'spin' : ''} ${i % 2 ? 'ccw' : ''}" style="transform-origin:${a.x}px ${a.y}px">
        <ellipse cx="${a.x}" cy="${a.y - 34}" rx="7" ry="34" class="blade" />
        <ellipse cx="${a.x}" cy="${a.y + 34}" rx="7" ry="34" class="blade" />
      </g>
    </g>`).join('');

  return `
  <svg viewBox="0 0 400 400" class="drone-svg" role="img" aria-label="איור רחפן במבט על">
    <defs>
      <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--drone-hi)" />
        <stop offset="1" stop-color="var(--drone-lo)" />
      </linearGradient>
    </defs>
    ${arms}
    <g class="part" data-zone="body" data-x="0" data-y="0">
      <rect x="148" y="132" width="104" height="140" rx="34" class="body" fill="url(#${g})" />
      <rect x="168" y="150" width="64" height="10" rx="5" class="sensor-strip" />
    </g>
    <g class="part" data-zone="battery" data-x="0" data-y="56">
      <rect x="164" y="214" width="72" height="44" rx="12" class="battery" />
      <rect x="178" y="232" width="44" height="6" rx="3" class="battery-led" />
    </g>
    <g class="part" data-zone="gimbal" data-x="0" data-y="-56">
      <rect x="180" y="104" width="40" height="34" rx="10" class="gimbal" />
      <circle cx="200" cy="114" r="9" class="lens" />
      <circle cx="200" cy="114" r="4" class="lens-glint" />
    </g>
    ${motors}
    ${props}
  </svg>`;
}

// Moves the parts apart. progress: 0 = assembled, 1 = fully exploded.
export function explode(svg, progress) {
  for (const el of svg.querySelectorAll('.part')) {
    const x = Number(el.dataset.x) * progress;
    const y = Number(el.dataset.y) * progress;
    el.style.transform = `translate(${x}px, ${y}px)`;
  }
}

export function highlight(svg, zones, maybeZones = []) {
  for (const el of svg.querySelectorAll('.part')) {
    const hit = zones.includes(el.dataset.zone);
    el.classList.toggle('hit', hit);
    el.classList.toggle('maybe', !hit && maybeZones.includes(el.dataset.zone));
  }
}
