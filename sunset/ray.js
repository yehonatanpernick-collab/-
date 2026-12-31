// Side view of the same evening: the place on the right, 575 km of ground curving away to the west, the forecast clouds,
// and the sunlight that has to pass under and between them. Curvature, cloud heights, sun angle and the shadow line are
// to scale (heights stretched about 8 times); the light fades at each cloud by the same amounts the chance is built from.
(function (g) {
'use strict';
const R = 6371, WEST = 575, EAST = 62, TOP = 66, KY = 5.2, H = 206, ALT = { low: 1.4, mid: 4, high: 9 }, KM = [0, 120, 250, 500];
const PUFF = 'M9 30C-3 30-2 16 10 17 11 5 27 2 33 11 39-3 61-3 65 9 75 3 91 8 89 18 103 18 103 30 91 30Z', STREAK = 'M0 25C18 14 40 21 60 14S88 7 100 5C93 19 72 23 53 26S17 30 0 25ZM12 12C30 4 46 11 66 3 54 16 30 17 12 12Z';
// Colour of the light where it reaches the place, for each kind of evening (order of SunsetModel.KINDS).
const HOT = [[255, 70, 50], [250, 118, 128], [255, 146, 58], [255, 164, 142], [246, 128, 180], [250, 196, 96], [255, 188, 104], [150, 140, 156]];
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`, clamp = x => Math.max(0, Math.min(1, x));
// d = the day's forecast, dep = degrees the sun is under the horizon, pass = share of light left after the clouds at 120, 250, 500 km,
// kind = which of the kinds to colour it as
function draw(svg, d, dep, pass, kind) {
  const end = HOT[kind];
  const W = svg.clientWidth; if (!W) return;
  const kx = W / (WEST + EAST), X = km => W - (EAST + km) * kx, ground = km => -km * km / (2 * R), Y = h => TOP - h * KY, n = v => v.toFixed(1);
  const del = dep * Math.PI / 180, edge = del > 0 ? R * del * del / 2 : -99, touch = R * del;             // the shadow line grazes the ground at `touch`
  const curve = (a, b) => `${n(X((a + b) / 2))} ${n(Y(-a * b / (2 * R)))} ${n(X(b))} ${n(Y(ground(b)))}`;   // a parabola is one quadratic Bézier
  const left = [1, pass[2], pass[2] * pass[1], pass[2] * pass[1] * pass[0]];                                 // light left after 500, 250, 120 km
  const at = km => km >= 500 ? left[0] : km >= 250 ? left[1] : km >= 120 ? left[2] : left[3];
  const stop = (km, o) => { const t = clamp(X(km) / W); return `<stop offset="${n(t * 100)}%" stop-color="${mix([255, 214, 150], end, Math.pow(t, .7))}" stop-opacity="${(.06 + .94 * o).toFixed(2)}"/>`; };
  const beam = [[WEST, left[0]], [545, left[0]], [455, left[1]], [292, left[1]], [208, left[2]], [160, left[2]], [80, left[3]], [-EAST, left[3]]].map(([k, o]) => stop(k, o)).join('');
  const ray = h => `M0 ${n(Y(h - WEST * del))}L${W} ${n(Y(h + EAST * del))}`;
  let defs = '', clouds = '';
  KM.forEach((km, i) => ['high', 'mid', 'low'].forEach((k, j) => {
    const f = i ? d.path[i - 1][2 - j] : d[k]; if (f < .05) return;
    const h = ground(km) + ALT[k], lit = (km >= touch ? 1 : clamp((h - (edge - km * del)) / 1.6)) * (dep > -.6 ? 1 : .35) * at(km + 1) * (k === 'low' ? .3 : 1), far = clamp(km / 500);
    const w = (46 + 88 * f) * kx, t = k === 'low' ? 11 : 21, id = `c${i}${j}`, hot = mix(end, [255, 206, 140], far), dim = [104, 96, 116];
    defs += `<linearGradient id="${id}" x1="${far * .9}" x2="${far * .6 + (1 - far) * .3}" y1="1" y2="0"><stop offset="0" stop-color="${mix(dim, hot.match(/\d+/g).map(Number), lit ** .6)}"/><stop offset="1" stop-color="${mix([88, 82, 104], end, lit ** .6 * .9)}"/></linearGradient>`;
    clouds += `<path d="${k === 'high' ? STREAK : PUFF}" transform="translate(${n(X(km) - w / 2)} ${n(Y(h) - t / 2)}) scale(${(w / 100).toFixed(3)} ${(t / 30).toFixed(3)})" fill="url(#${id})" opacity="${(.45 + .55 * f).toFixed(2)}"><title>${km ? km + ' ק״מ מערבה' : 'מעל המקום'}, עננים ${{ high: 'גבוהים', mid: 'בינוניים', low: 'נמוכים' }[k]}: ${Math.round(f * 100)}%</title></path>`;
  }));
  const sunY = Math.max(20, Y(Math.max(ground(WEST) + 1.5, Math.max(edge, 0) + 4 - WEST * del)));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><linearGradient id="air" x1="0" x2="1"><stop offset="0" stop-color="#b9603f"/><stop offset=".34" stop-color="#6b3a4d"/><stop offset=".72" stop-color="#2f2442"/><stop offset="1" stop-color="#231c36"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="#ffe3a8"/><stop offset=".2" stop-color="#ffb968" stop-opacity=".75"/><stop offset="1" stop-color="#ff9a54" stop-opacity="0"/></radialGradient><linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="0" x2="${W}" y1="0" y2="0">${beam}</linearGradient>${defs}</defs>
<rect width="${W}" height="${H}" fill="url(#air)"/><circle cx="0" cy="${n(sunY)}" r="120" fill="url(#glow)"/><circle cx="2" cy="${n(sunY)}" r="13" fill="#fff0c4"/>
<g fill="none" stroke="url(#beam)">${[.7, 2.6, 4.6, 6.8, 9.2, 11.8].map((h, i) => `<path d="${ray(Math.max(edge, 0) + h)}" stroke-width="${[3.4, 3, 2.6, 2.2, 1.8, 1.4][i]}" opacity="${[.95, .9, .8, .65, .5, .35][i]}"/>`).join('')}</g>
${del > 0 ? `<path d="M${n(X(touch))} ${n(Y(ground(touch)))}L${W} ${n(Y(edge + EAST * del))}V${H}H${n(X(touch))}Z" fill="#0c0e1f" opacity=".62"/>` : ''}
${clouds}<path d="M${W} ${n(Y(ground(-EAST)))}Q${curve(-EAST, WEST)}V${H}H${W}Z" fill="#140c10"/>
<g fill="#cdb6b0" font-size="13" text-anchor="middle">${KM.map(km => `<path d="M${n(X(km))} ${n(Y(ground(km)))}v5" stroke="#cdb6b0" stroke-width="1.5"/><text x="${n(X(km) + (km === 500 ? 14 : 0))}" y="${n(Y(ground(km)) + (km === 500 ? 22 : 19))}"${km ? '' : ' fill="#fff3e8" font-weight="700"'} direction="rtl">${km === 500 ? '500 ק״מ' : km || 'כאן'}</text>`).join('')}</g>
<g transform="translate(${n(X(0))} ${TOP})" fill="#fff3e8"><circle cy="-10" r="2.6"/><path d="M-2.4 0L-1.6-6.6H1.6L2.4 0Z"/></g>`;
}
g.Ray = { draw };
})(window);
