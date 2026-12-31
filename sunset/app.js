{
const M = window.SunsetModel, SITES = window.SITES, CLIMATE = window.CLIMATE, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const VIEWS = SITES.filter(s => s.kind !== 'יישוב');
const byId = new Map(SITES.map(s => [s.id, s]));
const CACHE = 'sunset-kinds-v1', FRESH = 60 * 60e3, MIN = 60e3;
const fmt = o => { const f = new Intl.DateTimeFormat('he-IL', { timeZone: M.TZ, ...o }); return t => f.format(t); };
const hm = fmt({ hour: '2-digit', minute: '2-digit' }), wd = fmt({ weekday: 'long' }), wdShort = fmt({ weekday: 'short' }), dm = fmt({ day: 'numeric', month: 'numeric' }), monthName = fmt({ month: 'long' });
const noon = d => Date.parse(d + 'T10:00:00Z');
const today = () => M.localDate(Date.now()), shift = (d, n) => new Date(noon(d) + n * 864e5).toISOString().slice(0, 10);
const dayName = d => d === today() ? 'היום' : d === shift(today(), 1) ? 'מחר' : wd(noon(d)).replace('יום ', '');
const sum = a => a.reduce((x, y) => x + y, 0), pct = v => Math.round(v * 100) + '%', whole = v => Math.round(v) + '%', big = v => Math.round(v) + '<i>%</i>';

/* ---------- The kinds of sunset ---------- */
const HUE = { red: '#e62d28', orange: '#fc8642', pink: '#f47db9', gold: '#f1c955', clear: '#53a3f2', grey: '#7a717c' };
// A name covers every kind that has its colour in it: "orange" is orange-pink and orange-gold together.
const NAME = { red: ['אדומה', 'לאדום'], orange: ['כתומה', 'לכתום'], pink: ['ורודה', 'לוורוד'], gold: ['זהובה', 'לזהוב'], clear: ['נקייה', 'לשמיים נקיים'], grey: ['אפורה', 'לאפור'] };
const N = Object.keys(NAME), WANTED = N.slice(0, 5);
// In the order of M.KINDS. has = colour near the horizon, then colour above it.
const KIND = [
  { name: 'אדומה', has: ['red'], look: 'העננים נצבעים באדום עמוק, גם גבוה בשמיים. זו השקיעה הנדירה ביותר.' },
  { name: 'כתומה־ורודה', has: ['orange', 'pink'], look: 'כתום ליד האופק וורוד בעננים שמעליו, ולרוב גם מעט זהב.' },
  { name: 'כתומה־זהובה', has: ['gold', 'orange'], look: 'אופק זהוב, ומעליו עננים כתומים.' },
  { name: 'ורודה־זהובה', has: ['gold', 'pink'], look: 'אופק זהוב, ומעליו עננים בוורוד עדין.' },
  { name: 'ורודה', has: ['pink'], look: 'ורוד רך בעננים, לפעמים נוטה לסגול, כמעט בלי כתום וזהב.' },
  { name: 'זהובה', has: ['gold'], look: 'אור זהוב סביב השמש ובשולי העננים.' },
  { name: 'נקייה', more: 'בלי עננים', has: ['clear'], look: 'שמיים בלי עננים: השמש יורדת עד האופק, ואחריה נשאר פס זהוב וכתום. לפעמים יש גם פס ורוד בצד המזרחי.' },
  { name: 'אפורה', has: ['grey'], look: 'עננים מכסים את האופק, וכמעט אין צבע.' },
];
const NAMES_MANY = ['אדומות', 'כתומות־ורודות', 'כתומות־זהובות', 'ורודות־זהובות', 'ורודות', 'זהובות', 'נקיות', 'אפורות'];
const label = k => k.name + (k.more ? `<small>${k.more}</small>` : '');
const swatch = k => { const [a, b = a] = KIND[k].has.map(c => HUE[c]); return a === b ? a : `linear-gradient(to top,${a} 38%,${b} 62%)`; };
// A small dusk with the horizon of that kind, for the days of the week.
const dusk = k => { const [a, b = a] = KIND[k].has.map(c => HUE[c]); return k === 7 ? 'linear-gradient(#2d2a33,#45404a 72%,#77707c)' : k === 6 ? 'linear-gradient(#1b2f4d,#2f5a86 74%,#e9b98a 93%,#fc9a52)' : `linear-gradient(#20243d,#3f2d4c 72%,${b} 91%,${a})`; };
// Percentages as shown: whole numbers that still add up to 100.
const shown = new WeakMap();
const parts = d => {
  if (!shown.has(d)) { const t = sum(d.kinds), k = d.kinds.map(v => v * 100 / t), f = k.map(Math.floor), left = Math.round(100 - sum(f)); k.map((v, i) => [v - f[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => f[i]++); shown.set(d, f); }
  return shown.get(d);
};
const odds = (d, n) => sum(M.NAMES[n].map(k => parts(d)[k]));
const lead = d => N.reduce((a, n) => odds(d, n) > odds(d, a) ? n : a);                       // the name with the best chance
const likely = d => M.NAMES[lead(d)].reduce((a, k) => d.kinds[k] > d.kinds[a] ? k : a);      // and the single kind behind it, for the picture
// What else it may be: only kinds the headline does not count already, close behind it, or a real chance of red, which is rare.
const runners = d => {
  const n = lead(d), used = new Set(M.NAMES[n]), out = [], least = Math.max(20, odds(d, n) * .6);
  for (let i = 0; i < 2; i++) {
    const [x, v] = N.map(x => [x, sum(M.NAMES[x].filter(k => !used.has(k)).map(k => parts(d)[k]))]).filter(([x, v]) => v >= (x === 'red' ? 10 : least)).sort((a, b) => b[1] - a[1])[0] || [];
    if (!x) break; out.push([x, v]); M.NAMES[x].forEach(k => used.add(k));
  }
  return out;
};
const worth = (d, f) => f in NAME ? odds(d, f) : d.vivid;
const LOW = 10, SOME = 20, GOOD = 35, TOP = 50;                                               // chance of vivid colour, in %: an ordinary evening is about 10
const dirName = az => az < 247 ? 'מערב, נוטה דרומה' : az < 259 ? 'מערב, מעט דרומה' : az < 281 ? 'מערב' : az < 293 ? 'מערב, מעט צפונה' : 'מערב, נוטה צפונה';

let data = null, day = 0, sel = null, layer = 'all', cloud = 'high', look = null, full = false, month = null;
// home: the place the person chose. It holds for every day until they change it; without one, each day shows its most colourful place.
// back: { id } of the place chosen before taps on the map, a list or the table (null = the whole country), one tap away.
let home = null, back = null, touched = false;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
try { localStorage.removeItem('red-sunset-v3'); } catch {}
const mine = new Set(store.get('red-sunset-mine', []).filter(id => byId.has(id)));
{ const h = store.get('red-sunset-home', null), b = store.get('red-sunset-back', null); if (byId.has(h)) home = h; if (home && b && b.id !== home && (b.id === null || byId.has(b.id))) back = { id: b.id }; }
const remember = () => { touched = true; store.set('red-sunset-home', home); store.set('red-sunset-back', back); store.set('red-sunset-mine', [...mine]); keep(); };
const km = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return 6371 * Math.hypot(x, y); };

/* ---------- Map ---------- */
const BOUNDS = [[28.902397228558485, 30.399169921875], [33.950195282757, 38.59771728515625]];
const map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 6, maxZoom: 11, zoomSnap: 0.25, maxBounds: BOUNDS, maxBoundsViscosity: 1 });
L.control.zoom({ position: 'topleft', zoomInTitle: 'הגדלה', zoomOutTitle: 'הקטנה' }).addTo(map);
L.imageOverlay('relief.webp', BOUNDS, { alt: 'תבליט הארץ', className: 'relief' }).addTo(map);
const phone = matchMedia('(max-width:860px)');
const fit = () => map.fitBounds([[29.45, 34.35], [33.35, 35.85]], { paddingTopLeft: [0, phone.matches ? 16 : 62], paddingBottomRight: [0, phone.matches ? 44 : 0], animate: false });
fit();
// Never leave empty strips beside the relief.
const cover = map.getBoundsZoom(BOUNDS, true); if (map.getZoom() < cover) map.setZoom(cover, { animate: false });
map.setMinZoom(cover);
// On a phone the whole country is already in view, so one finger scrolls the page until the map is zoomed in.
const base = map.getZoom(), grip = () => phone.matches && map.getZoom() <= base ? map.dragging.disable() : map.dragging.enable();
const touch = () => { map.getContainer().style.touchAction = map.dragging.enabled() ? 'none' : 'pan-y'; };
map.on('zoomend', () => { grip(); touch(); }); grip(); touch();

/* ---------- Colour field: distance-weighted blend of every place that has a forecast, faded where none is near ---------- */
const FB = [[28.95, 33.5], [33.9, 36.6]], FW = 186, FH = 360;
const field = document.createElement('canvas'); field.width = FW; field.height = FH;
const merc = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), unmerc = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
const overlay = L.imageOverlay('data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', FB, { alt: '', className: 'field', opacity: 1 }).addTo(map);
const LAYERS = { all: 'הכול', ...Object.fromEntries(WANTED.map(n => [n, NAME[n][0]])), cloud: 'עננים' }, HIGH = { high: 'גבוהים', mid: 'בינוניים', low: 'נמוכים' };
const TOPS = { red: 30, orange: 50, pink: 45, gold: 55, clear: 90, grey: 80 };               // chance that fills the colour on the map
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), one = () => layer in NAME;
const paint = d => {                                                                         // colour and strength of one place
  if (layer === 'cloud') return [225, 232, 236, d[cloud] * 215];
  const n = one() ? layer : lead(d), f = Math.min(1, odds(d, n) / TOPS[n]); return [...rgb(HUE[n]), one() ? 215 * f ** 1.3 : 90 + 110 * f];
};
// Behind a number: the colour of the kind, or once one colour was chosen, stronger as its chance grows.
const tone = (n, v) => { const o = [66, 54, 62], c = one() ? rgb(HUE[n]).map((x, k) => Math.round(o[k] + (x - o[k]) * (.2 + .8 * Math.min(1, v / TOPS[n])))) : rgb(HUE[n]); return `--c:rgb(${c});--i:${.3 * c[0] + .59 * c[1] + .11 * c[2] > 125 ? '#1b1216' : '#fff'}`; };
const NEAR = 10; let grid = null;                                                              // the closest places to every pixel do not change from day to day
function weigh(ids) {
  const key = ids.join(); if (grid && grid.key === key) return grid;
  const n = FW * FH, who = new Uint8Array(n * NEAR), w = new Float32Array(n * NEAR), fade = new Float32Array(n), y0 = merc(FB[1][0]), y1 = merc(FB[0][0]), pts = ids.map(id => byId.get(id)), q = new Float64Array(pts.length), order = pts.map((_, i) => i);
  for (let j = 0; j < FH; j++) {
    const la = unmerc(y0 + (y1 - y0) * (j + .5) / FH), cos = Math.cos(la * Math.PI / 180);
    for (let i = 0; i < FW; i++) {
      const lo = FB[0][1] + (FB[1][1] - FB[0][1]) * (i + .5) / FW, o = (j * FW + i) * NEAR;
      for (let k = 0; k < pts.length; k++) { const x = (pts[k].lat - la) * 111, y = (pts[k].lon - lo) * 111 * cos; q[k] = x * x + y * y; }
      const ft = Math.max(0, Math.min(1, (62 - Math.sqrt(q.reduce((a, b) => a < b ? a : b))) / 50)); if (!ft) continue;
      fade[j * FW + i] = ft * ft * (3 - 2 * ft); order.sort((a, b) => q[a] - q[b]); let sum = 0;
      for (let k = 0; k < NEAR && k < pts.length; k++) { who[o + k] = order[k]; sum += w[o + k] = 1 / (q[order[k]] + 60) ** 1.5; }
      for (let k = 0; k < NEAR; k++) w[o + k] /= sum;
    }
  }
  return grid = { key, who, w, fade };
}
function drawField() {
  const have = data.sites.filter(s => s.days[day].kinds), c = have.map(s => paint(s.days[day])), { who, w, fade } = weigh(have.map(s => s.id)), ctx = field.getContext('2d'), im = ctx.createImageData(FW, FH), px = im.data;
  for (let i = 0; i < fade.length; i++) {
    if (!fade[i]) continue; let r = 0, g = 0, b = 0, a = 0;
    for (let k = i * NEAR, e = k + NEAR; k < e; k++) { const f = w[k], p = c[who[k]]; r += f * p[0]; g += f * p[1]; b += f * p[2]; a += f * p[3]; }
    const o = i * 4; px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a * fade[i];
  }
  ctx.putImageData(im, 0, 0); overlay.setUrl(field.toDataURL()); overlay.getElement().classList.toggle('cloud', layer === 'cloud');
  $('scale').innerHTML = layer === 'all' ? '<p>הצבע: השקיעה הצפויה<br>הקו: לאן להסתכל</p>' : `<span>0%</span><i style="--c:${one() ? HUE[layer] : '#f1e9e6'}"></i><span>${one() ? TOPS[layer] + '% ומעלה' : '100%'}</span>`;
}
function drawLayers() {
  $('layers').innerHTML = Object.entries(LAYERS).map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${k === layer}"><i style="--s:${k === 'all' ? `conic-gradient(${WANTED.map((c, i) => `${HUE[c]} ${i * 20}% ${i * 20 + 20}%`)})` : HUE[k] || '#e8e2e6'}"></i>${n}</button>`).join('');
  $('sub').hidden = layer !== 'cloud'; $('sub').innerHTML = Object.entries(HIGH).map(([k, n]) => `<button type="button" data-c="${k}" aria-pressed="${k === cloud}">${n}</button>`).join('');
}
$('layers').onclick = $('sub').onclick = e => { const b = e.target.closest('button'); if (!b || !data) return; const { k, c } = b.dataset; if (k) { layer = k; full = false; } else cloud = c; drawLayers(); drawField(); drawPins(); drawLists(); drawCountry(); (k ? $('layers').querySelector(`[data-k="${k}"]`) : $('sub').querySelector(`[data-c="${c}"]`)).focus({ preventScroll: true }); };
drawLayers();

const pins = new Map();
for (const s of SITES) {
  const m = L.marker([s.lat, s.lon], { title: s.name, keyboard: s.kind !== 'יישוב', interactive: s.kind !== 'יישוב', alt: s.name, opacity: 0, icon: L.divIcon({ className: '' }) }).addTo(map);
  m.on('click', () => visit(s.id)); pins.set(s.id, m);
}
const sight = L.polyline([], { color: '#ffe3a8', weight: 3, dashArray: '1 7', lineCap: 'round', interactive: false }).addTo(map), sunAt = L.marker([32, 34], { interactive: false, keyboard: false, opacity: 0, zIndexOffset: 1500, icon: L.divIcon({ className: 'sunAt', iconSize: [26, 26], html: '<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="5.5"/><path d="M13 1.8v3.4M13 20.8v3.4M1.8 13h3.4M20.8 13h3.4M5.1 5.1l2.4 2.4M18.5 18.5l2.4 2.4M5.1 20.9l2.4-2.4M18.5 7.5l2.4-2.4"/></svg>' }) }).addTo(map);
const dayOf = s => s.days[day];
// Viewpoints from the best down, by one name or by vivid colour.
const ranked = (i, f = 'vivid') => data.sites.filter(s => byId.get(s.id).kind !== 'יישוב' && s.days[i].kinds).sort((a, b) => worth(b.days[i], f) - worth(a.days[i], f) || b.days[i].vivid - a.days[i].vivid);

// Best places keep their number; anything a better place would cover becomes a dot.
function drawPins() {
  if (!data) return;
  const f = one() ? layer : 'vivid', order = ranked(day, f), taken = [], named = [], busy = [], cross = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  if (sel && byId.get(sel).kind === 'יישוב') order.push(data.sites.find(s => s.id === sel));
  if (sel) order.sort((a, b) => (b.id === sel) - (a.id === sel));
  for (const s of data.sites) if (!order.includes(s) || !dayOf(s).kinds) { pins.get(s.id).setOpacity(0); pins.get(s.id).unbindTooltip(); }
  const spots = order.filter(s => dayOf(s).kinds).map(s => {
    const site = byId.get(s.id), p = map.latLngToContainerPoint([site.lat, site.lon]);
    const wide = !taken.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 35); if (wide) taken.push(p);
    busy.push(wide ? [p.x - 18, p.y - 18, p.x + 18, p.y + 18] : [p.x - 6, p.y - 6, p.x + 6, p.y + 6]);
    return { s, site, p, wide };
  });
  spots.forEach(({ s, site, p, wide }, i) => {
    const d = dayOf(s);
    const n = one() ? layer : lead(d), v = odds(d, n);
    const on = s.id === sel, pin = pins.get(s.id), W = map.getSize().x;
    pin.setIcon(L.divIcon({ className: '', iconSize: [36, 36], html: `<div class="pin${wide ? '' : ' small'}${on ? ' on' : ''}" style="${tone(n, v)}"><b>${big(v)}</b></div>` }));
    pin.setOpacity(1).setZIndexOffset(on ? 2000 : wide ? 1000 - i : -i);
    pin.unbindTooltip();
    const side0 = site.lon < 35.05 ? -1 : 1, room = side0 < 0 ? p.x - (p.y < 120 ? 56 : 0) : W - p.x, side = room < site.name.length * 8 + 30 ? -side0 : side0;
    const free = !taken.some(q => q !== p && Math.abs(q.y - p.y) < 25 && (q.x - p.x) * side > 0 && Math.abs(q.x - p.x) < 130);
    const w = site.name.length * 8.4, tight = y => spots.filter(q => q.s !== s && Math.abs(q.p.x - p.x) < w / 2 + (q.wide ? 16 : 4) && Math.abs(q.p.y - p.y - y * 32) < (q.wide ? 26 : 14)).length;
    // The name of the chosen place is a tag above or below its pin, wherever it hides less: the dotted line to the sunset leaves from the side.
    const up = p.y < 64 || p.y < map.getSize().y - 64 && tight(1) < tight(-1) ? 1 : -1, r = on ? [p.x - w / 2 - 8, p.y + up * 32 - 13, p.x + w / 2 + 8, p.y + up * 32 + 13] : [p.x + (side < 0 ? -22 - w : 18), p.y - 11, p.x + (side < 0 ? -18 : 22 + w), p.y + 11];
    const label = wide && (on || free && (!i || (one() ? v >= TOPS[n] / 2 : d.vivid >= SOME)) && named.length < 4 && !named.some(q => cross(q, r)));
    if (label) { named.push(r); busy.push(r); }
    pin.bindTooltip(label ? esc(site.name) : `${esc(site.name)}: ${NAME[lead(d)][0]} ${odds(d, lead(d))}%`, { permanent: label, opacity: 1, direction: on ? up < 0 ? 'top' : 'bottom' : side < 0 ? 'left' : 'right', offset: on ? [0, up * 19] : [side * 18, 0], className: label ? on ? 'name tag' : 'name' : '' });
    if (on) {
      const a = d.az * Math.PI / 180, q = r => [p.x + r * Math.sin(a), p.y - r * Math.cos(a)], end = map.containerPointToLatLng(q(64)), tip = map.containerPointToLatLng(q(51));
      sight.setLatLngs([map.containerPointToLatLng(q(24)), tip]); sunAt.setLatLng(end).setOpacity(1); busy.push([q(64)[0] - 13, Math.min(p.y, q(64)[1]) - 13, p.x, Math.max(p.y, q(64)[1]) + 13]);
    }
  });
  if (!spots.some(x => x.s.id === sel)) { sight.setLatLngs([]); sunAt.setOpacity(0); }
  const box = map.getContainer().getBoundingClientRect();
  for (const q of [$('scale'), $('sub'), document.querySelector('.leaflet-control-zoom')]) { const r = q.getBoundingClientRect(); busy.push([r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top]); }
  for (const [m, c] of cities) {
    const p = map.latLngToContainerPoint([c.lat, c.lon]), w = c.name.length * 7.4 + 6, hit = b => busy.some(q => cross(b, q));
    const spot = [...[7, 14, 22].flatMap(g => [[-w / 2 - g, 0], [w / 2 + g, 0]]), [0, -16], [0, 16], [0, -28], [0, 28]].find(([x, y]) => !hit([p.x + x - w / 2, p.y + y - 9, p.x + x + w / 2, p.y + y + 9]));
    m.setOpacity(spot && c.id !== sel ? 1 : 0); if (!spot) continue;
    busy.push([p.x + spot[0] - w / 2, p.y + spot[1] - 9, p.x + spot[0] + w / 2, p.y + spot[1] + 9]);
    m.setIcon(L.divIcon({ className: 'city', iconSize: [0, 0], html: `<i></i><span style="transform:translate(-50%,-50%) translate(${spot[0]}px,${spot[1]}px)">${esc(c.name)}</span>` }));
  }
}
const cities = ['תל אביב', 'ירושלים', 'חיפה', 'באר שבע', 'אילת', 'טבריה', 'מצפה רמון', 'אשקלון'].map(n => SITES.find(s => s.name === n)).filter(Boolean).map(c => [L.marker([c.lat, c.lon], { interactive: false, keyboard: false, zIndexOffset: -4000, icon: L.divIcon({ className: '' }) }).addTo(map), c]);
map.on('zoomend', drawPins);
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

/* ---------- The evening sky, with a time slider ---------- */
let scene = null, frame = 0, timer = 0;
const over = d => Date.now() > d.dusk + 9 * MIN;                                             // the colours are gone
// When to look, for a name or for one kind (from its first colour to its last).
const span = (site, d) => { const w = (look == null ? [lead(d)] : KIND[look].has).map(n => M.glow(site, d.date, n)); return [Math.min(...w.map(x => x[0])), Math.max(...w.map(x => x[1]))]; };
const PEAK = [2.5, 2, 1.5, 1.7, 2.1, .3, -.1, .8];                                          // sun under the horizon, in degrees, when each kind looks its best
const painted = d => look ?? likely(d), dull = d => painted(d) === 7;
function setTime(t) {
  scene.t = t; $('time').value = t; $('clock').textContent = hm(t); $('time').setAttribute('aria-valuetext', hm(t));
  if (scene.P && !frame) frame = requestAnimationFrame(() => { frame = 0; const sun = M.sun(scene.t, scene.site.lat, scene.site.lon); if (scene.P) Sky.paint($('sky'), scene.P, sun); Ray.draw($('ray'), scene.d, -sun.alt, M.through(scene.d.path), scene.kind); });
}
function stop() { clearInterval(timer); timer = 0; icon(); }
const icon = () => { $('play').firstElementChild.firstElementChild.setAttribute('d', timer ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', timer ? 'עצירה' : 'הפעלת הערב'); };
function openSky(site, d) {
  const kind = painted(d); if (scene && scene.site === site && scene.d === d && scene.kind === kind && scene.look === look) return;
  stop(); const me = scene = { site, d, kind, look, P: null };
  setTimeout(() => { if (scene !== me) return; me.P = Sky.prepare(site, d, M.horizonAt, kind, kind === likely(d)); setTime(me.t); }, 16);   // let the tap show first
  const r = t => Math.round(t / MIN) * MIN, a = r(M.down(site, d.date, -3)), b = r(M.down(site, d.date, 4.8)), el = $('time'), at = t => (t - a) / (b - a), [from, to] = dull(d) ? [d.official, d.official] : span(site, d);
  el.min = a; el.max = b; el.step = MIN; $('timebar').hidden = false; $('zone').hidden = dull(d);
  $('zone').style.cssText = `left:calc(11px + ${at(from) * 100}% - ${at(from) * 22}px);width:calc(${(at(to) - at(from)) * 100}% - ${(at(to) - at(from)) * 22}px)`;
  $('sky').setAttribute('aria-label', `הדמיה של שקיעה ${KIND[kind].name}, ${site.name}`);
  setTime(r(M.down(site, d.date, PEAK[kind])));
}
$('time').oninput = e => { stop(); setTime(+e.target.value); };
$('play').onclick = () => {
  if (timer) return stop();
  const el = $('time'); let t = scene.t >= +el.max - MIN ? +el.min : scene.t;
  timer = setInterval(() => { t += MIN / 4; if (t >= +el.max) { setTime(+el.max); return stop(); } setTime(t); }, 60); icon();
};
icon();

/* ---------- Tonight at the chosen place ---------- */
const MODEL = Object.fromEntries([...M.MODELS, M.METNO].map(m => [m.id, m.name]));
const aloft = d => Math.max(.6 * d.high + .4 * d.path[0][2], .6 * d.mid + .4 * d.path[0][1]);   // cloud that could take colour, as in model.js
const block = d => { const t = M.through(d.path), i = t.indexOf(Math.min(...t)); return { left: t[0] * t[1] * t[2], km: M.REACH[i] }; };
function why(d) {
  const b = block(d), n = lead(d), r = [], up = aloft(d);
  if (n === 'grey') r.push(d.low > .5 ? 'עננים נמוכים צפויים לכסות את האופק' : b.left < .5 ? 'עננים ממערב חוסמים את האור בדרך' : 'שכבת עננים עבה צפויה לכסות את השמיים');
  else if (n === 'clear') r.push(up < .1 && d.low < .2 ? 'השמיים צפויים להיות כמעט בלי עננים' : 'צפויים מעט עננים, ולכן ייתכן גם צבע בתוכם');
  else if (up < .1) r.push('צפויים מעט עננים, והצבע יהיה בעיקר נמוך באופק');
  else r.push(b.left < .5 ? d.vivid < GOOD ? 'יש עננים מעל, אבל חלק גדול מהאור נחסם בדרך אליהם' : 'יש עננים שיכולים להיצבע, גם אם חלק מהאור ייחסם בדרך אליהם' : `יש עננים ${d.highShare > .5 ? 'גבוהים' : 'בינוניים'} מעל, והדרך של האור אליהם ${b.left > .72 ? 'פנויה' : 'פנויה ברובה'}`);
  if (d.low > .55 && n !== 'grey') r.push('עננים נמוכים עלולים להסתיר חלק מהאופק');
  if (d.rain > .2) r.push('צפוי גשם');
  // How often the photographed cloudless evenings had a golden glow, by haze (tools/calibrate.py).
  if (d.aod > .4) r.push(n === 'clear' ? 'אובך מחליש את הזוהר באופק, אבל השמש עצמה תיראה אדומה יותר' : 'אובך מעמעם את הצבע');
  else if (n === 'clear' && d.aod != null) r.push(`בשקיעות נקיות עם אוויר ${d.aod < .08 ? 'צלול מאוד' : d.aod < .15 ? 'צלול' : 'פחות צלול'} נראה זוהר זהוב ב־${d.aod < .08 ? 72 : d.aod < .15 ? 64 : 58}% מהמקרים`);
  if (n === 'clear') r.push('כדאי להסתכל גם מזרחה, שם עולה לפעמים פס ורוד');
  return r.slice(0, 3).join('. ');
}
// What an ordinary evening brings at this place in this month, in %, to give the numbers a scale. k = one of the kinds, 8 = vivid colour.
const usual = (id, date, k) => { const m = +date.slice(5, 7); return CLIMATE[id][m - 1][k] / new Date(Date.UTC(2027, m, 0)).getUTCDate() * 100; };
const times = x => x < 3 ? x.toFixed(1).replace('.0', '') : Math.round(x);
const call = d => d.vivid >= TOP ? '<b>ערב שלא כדאי לפספס.</b> ' : d.vivid >= GOOD ? '<b>כדאי לצאת.</b> ' : '';
function scale(id, d) {
  const month = monthName(noon(d.date)), r = parts(d)[0], v = whole(d.vivid), u = usual(id, d.date, 8), x = d.vivid / u, up = x >= 1.4 && d.vivid >= LOW;
  const red = r >= 8 && lead(d) !== 'red' ? `הסיכוי לאדום, ${r}%, גבוה פי ${times(Math.min(30, r / Math.max(.5, usual(id, d.date, 0))))} מהרגיל ב${month}` : '';
  const vivid = up ? red ? `, והסיכוי לצבע חזק, ${v}, גבוה פי ${times(x)}` : `הסיכוי לצבע חזק הוא ${v}, פי ${times(x)} מהרגיל ב${month}`
    : `${red && '. '}הסיכוי לצבע חזק הוא ${v}` + (x > .75 ? `, כרגיל ב${month}` : `. בדרך כלל ב${month} הוא ${whole(u)}`);
  return red + vivid + '.' + (d.keep < .7 && d.dusk - Date.now() > 48 * 3600e3 ? ' עוד מוקדם לדעת, והמספרים יתחדדו ככל שהערב יתקרב.' : '');
}
const until = t => {
  const m = Math.max(1, Math.round((t - Date.now()) / MIN)), h = Math.floor(m / 60), r = m % 60, min = r === 1 ? 'דקה' : r + ' דקות';
  return 'בעוד ' + (!h ? min : h > 2 ? Math.round(m / 60) + ' שעות' : ['שעה', 'שעתיים'][h - 1] + (r ? ` ו${r === 1 ? '' : '־'}${min}` : ''));
};
const view = d => d.sea ? 'ים פתוח' : d.horizon > 1 ? `הרים עד ${d.horizon.toFixed(0)}°` : 'אופק פתוח';
const strip = p => `<div class="strip" aria-hidden="true">${p.map((v, k) => v ? `<i style="--v:${v};--s:${swatch(k)}"></i>` : '').join('')}</div>`;
const legend = (cell, tag = 'div') => KIND.map((k, i) => `<li><${tag} ${cell(i)[1] || ''}><i class="dot" style="--s:${swatch(i)}"></i><b>${cell(i)[0]}</b><span>${label(k)}</span></${tag}></li>`).join('');
function drawHero() {
  const rec = own(sel), d = rec && dayOf(rec); if (!d || !d.kinds) return;
  const site = byId.get(sel), n = lead(d), now = Date.now(), past = over(d), [from, to] = span(site, d), grey = dull(d);
  const soon = past || d.date !== today() ? '' : grey ? now < d.official ? until(d.official) : '' : now < from - MIN ? until(from) : now < to ? 'עכשיו' : 'הצבע כבר דועך';
  document.documentElement.style.setProperty('--hue', grey ? '#cdb6b0' : look != null ? HUE[KIND[look].has.at(-1)] : HUE[n]);
  $('verdict').textContent = look != null ? `כך נראית שקיעה ${KIND[look].name}` : past ? 'השקיעה עברה' : 'שקיעה ' + NAME[n][0];
  const next = look != null || past ? [] : runners(d); $('also').hidden = !next.length;
  $('also').innerHTML = 'ואולי ' + next.map(([x, v]) => `<span><i class="dot" style="--s:${HUE[x]}"></i>${NAME[x][0]} ${v}%</span>`).join('<span class="sr">, </span>');
  $('when').innerHTML = `<b>${esc(site.name)}</b>` + [`${dayName(d.date)} ${dm(noon(d.date))}`, grey ? `שקיעה ב־${hm(d.official)}` : `הכי יפה בין ${hm(from)} ל־${hm(to)}`, soon].filter(Boolean).map(x => `<span>${x}</span>`).join(', ');
  $('score').hidden = false; $('score').firstElementChild.innerHTML = big(look != null ? parts(d)[look] : odds(d, n)); $('score').lastElementChild.textContent = look != null ? 'סיכוי' : 'סיכוי ' + NAME[n][1];
  $('why').hidden = false; $('why').innerHTML = look != null ? `${KIND[look].look} <button type="button" id="unlook">חזרה לתחזית</button>`
    : past ? `התחזית לערב הזה הייתה שקיעה ${NAME[n][0]}.${rep.state === 'off' ? '' : ' <button type="button" id="ask">לדווח מה ראיתם</button>'}` : `${call(d)}${why(d)}. <span>${scale(sel, d)}</span>`;
}
function drawKinds(d) {
  const p = parts(d), n = lead(d), group = M.NAMES[n]; $('kinds').hidden = false; $('strip').innerHTML = strip(p);
  $('kindsNote').textContent = (group.length > 1 ? `הסיכוי ${NAME[n][1]}, ${odds(d, n)}%, הוא סכום השורות המודגשות. ` : '') + 'לחיצה על שורה מראה איך השקיעה הזאת נראית.';
  $('legend').innerHTML = legend(i => [p[i] + '%', `type="button" data-k="${i}" aria-pressed="${look === i}" class="${group.includes(i) ? 'lead' : ''}"`], 'button');
}
$('legend').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.k; look = look === k ? null : k; drawDetail(); $('legend').querySelector(`[data-k="${k}"]`).focus({ preventScroll: true }); if ($('hero').getBoundingClientRect().bottom < 160) toTop(); };
$('why').onclick = e => { if (e.target.id === 'ask') goTo('report'); if (e.target.id === 'unlook') { look = null; drawDetail(); $('legend').querySelector('.lead').focus({ preventScroll: true }); } };
const goTo = id => $(id).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }), toTop = () => goTo('hero');
function drawDetail() {
  const rec = own(sel), d = rec && dayOf(rec); $('detail').hidden = $('kinds').hidden = !d || !d.kinds; if ($('detail').hidden) return;
  const site = byId.get(sel), town = site.kind === 'יישוב', n = lead(d), [from, to] = M.glow(site, d.date, n), ll = site.lat.toFixed(4) + ',' + site.lon.toFixed(4), b = block(d);
  const first = m => { const w = { kinds: m.kinds }; return [lead(w), odds(w, lead(w))]; }, models = d.models.map(m => ({ ...m, first: first(m) })), yes = models.filter(m => m.first[0] === n).length;
  openSky(site, d); drawHero(); drawKinds(d); drawPhotos(d);
  $('back').hidden = !back; if (back) $('back').lastElementChild.textContent = back.id ? byId.get(back.id).name : 'כל הארץ';
  $('spot').hidden = false; $('spot').lastElementChild.textContent = home ? site.name : 'בחירת מיקום'; $('spot').setAttribute('aria-label', home ? 'המיקום שלי: ' + site.name + '. החלפה' : 'בחירת מיקום');
  $('star').hidden = false; $('star').setAttribute('aria-pressed', mine.has(sel)); $('star').lastElementChild.textContent = mine.has(sel) ? 'שמור' : 'שמירה'; $('star').lastElementChild.className = back ? 'sr' : '';
  const link = (href, text, what) => `<a href="${esc(href)}" target="_blank" rel="noopener"><span class="sr">${what} </span>${text}</a>`, ahead = n !== 'grey' && from > Date.now();
  $('go').hidden = false; $('go').innerHTML = link(`https://waze.com/ul?ll=${ll}&navigate=yes`, 'Waze', 'ניווט ב־') + link(`https://www.google.com/maps/search/?api=1&query=${ll}`, 'Google Maps', 'פתיחה ב־')
    + (ahead ? link(calendar(site, d, to, ll), 'ליומן', 'הוספה') + link('https://wa.me/?text=' + encodeURIComponent(invite(site, d, from, to, ll)), 'WhatsApp', 'הזמנה ב־') : '');
  $('rayText').textContent = aloft(d) < .08 ? (b.left > .5 ? 'האור עובר חופשי, וכמעט אין עננים שיקבלו ממנו צבע.' : 'אין כמעט עננים מעל, והאור נחסם בדרך.')
    : b.left < .5 ? `עננים ${b.km} ק״מ מערבה עוצרים את רוב האור לפני שהוא מגיע.` : b.left < .72 ? `עננים ${b.km} ק״מ מערבה עוצרים חלק מהאור.` : 'האור עובר חופשי וצובע את העננים מלמטה.';
  const open = $('facts').querySelector('details')?.open, bar = (name, v) => `<div class="bar"><span>${name}</span><i style="--v:${pct(v)}"></i><span>${pct(v)}</span></div>`;
  $('facts').innerHTML = `<dl><div><dt>צבע חזק</dt><dd>${whole(d.vivid)}</dd></div>
  <div><dt>בערב רגיל ב${monthName(noon(d.date))}</dt><dd>${whole(usual(sel, d.date, 8))}</dd></div>
  <div><dt>מסכימים עם הכותרת</dt><dd>${yes === models.length ? 'כל' : yes ? yes + ' מתוך' : 'אפס מתוך'} ${models.length} ${yes === models.length ? 'המודלים' : 'מודלים'}</dd></div>
  <div><dt>שקיעה</dt><dd>${hm(d.official)}</dd></div>
  <div><dt>לאן להסתכל</dt><dd>${dirName(d.az)}</dd></div>
  <div><dt>האופק</dt><dd>${town ? 'תלוי בנקודה' : view(d)}</dd></div></dl>
  <details${open ? ' open' : ''}><summary>מה כל מודל חושב</summary><div class="two"><div>${models.map(m => `<div class="model"><span>${esc(MODEL[m.id] || m.id)}</span><b>${NAME[m.first[0]][0]} ${m.first[1]}%</b>${strip(parts(m))}</div>`).join('')}</div>
  <div>${bar('עננים גבוהים', d.high)}${bar('עננים בינוניים', d.mid)}${bar('עננים נמוכים', d.low)}<div class="bar"><span>אובך (AOD)</span><span></span><span>${d.aod == null ? '—' : d.aod.toFixed(2)}</span></div></div></div></details>`;
}
function drawYear() {
  const c = CLIMATE[sel], now = +data.days[day].slice(5, 7) - 1, mo = i => monthName(Date.UTC(2027, i, 15)), year = KIND.map((_, k) => sum(c.map(m => m[k]))), colour = c.map(m => sum(m.slice(0, 6)) / sum(m.slice(0, 8))), at = f => mo(colour.indexOf(f(...colour)));
  $('year').hidden = false;
  $('yearText').textContent = `${byId.get(sel).name}: הכי הרבה צבע בעננים ב${at(Math.max)}, הכי מעט ב${at(Math.min)}. לחיצה על חודש מראה את המספרים שלו.`;
  $('months').innerHTML = c.map((m, i) => `<li><button type="button" data-m="${i}" aria-pressed="${i === month}"${i === now ? ' class="now"' : ''} aria-label="${mo(i)}: ${KIND.map((k, j) => k.name + ' ' + Math.round(m[j])).join(', ')}"><span aria-hidden="true">${m.slice(0, 8).map((v, k) => v < .25 ? '' : `<i style="--v:${v};--s:${swatch(k)}"></i>`).join('')}</span><span aria-hidden="true">${mo(i).slice(0, 3)}</span></button></li>`).join('');
  $('yearOf').innerHTML = month == null ? 'כמה שקיעות מכל סוג בשנה רגילה' : `כמה שקיעות מכל סוג ב${mo(month)} רגיל <button type="button" id="allYear">כל השנה</button>`;
  $('perYear').innerHTML = legend(i => [Math.round(month == null ? year[i] : c[month][i])]);
}
$('months').onclick = e => { const b = e.target.closest('button'); if (!b) return; const m = +b.dataset.m; month = month === m ? null : m; drawYear(); $('months').children[m].firstElementChild.focus({ preventScroll: true }); };
$('yearOf').onclick = e => { if (e.target.id !== 'allYear') return; const m = month; month = null; drawYear(); $('months').children[m].firstElementChild.focus({ preventScroll: true }); };

/* ---------- Real sunsets that had a forecast like this one ---------- */
// by = drawn by lot, whatever came of it (tools/photos.py). Only those stand for a forecast; the few others are examples of a rare kind.
const PHOTOS = (window.PHOTOS || []).map(([kind, area, date, by, p], i) => ({ kind, area, date, by, src: `photos/${i}.webp`, q: p.map(v => Math.sqrt(v / sum(p))), sure: p[kind] / sum(p) }));
const AREA = { CA: 'קליפורניה', NE: 'נברסקה', NJ: "ניו ג'רזי" }, monthYear = fmt({ month: 'long', year: 'numeric' });
function alike(d) {                                     // four of the evenings with nearly the same chances, by a lot that is fixed for each place and day
  const t = sum(d.kinds), q = d.kinds.map(v => Math.sqrt(v / t)), near = PHOTOS.filter(p => p.by).map(p => ({ p, far: Math.sqrt(Math.max(0, 1 - sum(p.q.map((v, k) => v * q[k])))) })).sort((a, b) => a.far - b.far);
  const pool = near.slice(0, Math.min(14, Math.max(4, near.filter(x => x.far <= .09).length)));
  let r = [...(sel + d.date)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  while (pool.length > 4) { r = Math.imul(r ^ r >>> 15, 2246822519) + 0x6d2b79f5 >>> 0; pool.splice((r ^ r >>> 13) % pool.length, 1); }
  return pool.map(x => x.p);
}
let shots = [], big1 = 0;
const told = p => [`שקיעה ${KIND[p.kind].name}`, `${AREA[p.area]}, ${monthYear(noon(p.date))}`];
function drawPhotos(d) {
  shots = look == null ? alike(d) : PHOTOS.filter(p => p.kind === look).sort((a, b) => b.sure - a.sure).slice(0, 4);
  $('photos').hidden = !shots.length; if (!shots.length) return;
  $('photosTitle').textContent = look == null ? 'כך זה נראה במציאות' : `שקיעות ${NAMES_MANY[look]} במציאות`;
  $('photosNote').textContent = look == null ? 'ארבע שקיעות מארצות הברית שהתחזית שלהן הייתה דומה לזו, ומה יצא בכל אחת.' : 'צולמו בארצות הברית.';
  const html = shots.map((p, i) => `<li><button type="button" data-i="${i}"><img src="${p.src}" width="540" height="360" loading="lazy" decoding="async" alt=""><span><i class="dot" style="--s:${swatch(p.kind)}"></i>${KIND[p.kind].name}</span><small>${told(p)[1]}</small></button></li>`).join('');
  if ($('shots')._html !== html) $('shots').innerHTML = $('shots')._html = html;
}
function enlarge(i) {
  big1 = (i + shots.length) % shots.length; const p = shots[big1], [a, b] = told(p);
  $('big').src = p.src; $('big').alt = a; $('bigText').innerHTML = `<b>${a}</b> ${b}`;
}
$('shots').onclick = e => { const b = e.target.closest('button'); if (b) { enlarge(+b.dataset.i); $('viewer').showModal(); $('shut').focus(); } };
$('viewer').onclick = e => { const b = e.target.closest('button'); if (e.target === $('viewer') || b === $('shut')) return $('viewer').close(); if (b) enlarge(big1 + (b === $('next') ? 1 : -1)); };
$('viewer').onkeydown = e => { const x = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (x) enlarge(big1 + x); };

$('star').onclick = () => { mine.has(sel) ? mine.delete(sel) : mine.add(sel); remember(); draw(); };
const isPast = i => over(data.sites[0].days[i]);

/* ---------- The week ---------- */
const own = id => data.sites.find(s => s.id === id);
const follow = () => { const t = ranked(day)[0]; sel = home || (t ? t.id : sel); look = null; };   // the chosen place wins on every day
function draw() {
  $('days').innerHTML = data.days.map((d, i) => {
    const t = home ? own(home) : ranked(i)[0], x = t && t.days[i].kinds ? t.days[i] : null, past = isPast(i), n = x && lead(x);
    return `<button type="button" data-i="${i}" class="${past ? 'past' : ''}" aria-pressed="${i === day}" style="--sky:${x ? dusk(likely(x)) : '#2a1c21'}">${d === today() ? 'היום' : esc(wdShort(noon(d)).replace('יום ', ''))}<small>${dm(noon(d))}</small>${x && !past && x.vivid >= GOOD ? '<mark>כדאי</mark>' : ''}<em>${past ? 'עברה' : x ? NAME[n][0] : '—'}</em><b>${past || !x ? '' : big(odds(x, n))}</b></button>`;
  }).join('');
  drawField(); drawDetail(); drawYear(); drawWeek(); drawPeaks(); drawPins(); drawCountry(); drawLists(); drawReport(); mark = phase();
}
// The place for every day from now on, until the next choice.
function choose(id, was = null) { home = id; back = was; repAt = look = null; if (id) sel = id; else follow(); remember(); draw(); toTop(); }
function visit(id, i = day) { day = i; const was = back || { id: home }; choose(id, was.id === id ? null : was); }
$('days').onclick = e => { const b = e.target.closest('button'); if (!b) return; day = +b.dataset.i; follow(); draw(); $('days').children[day].focus({ preventScroll: true }); };
const calendar = (site, d, end, ll) => { const z = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), n = lead(d), [from] = M.glow(site, d.date, n); return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(`שקיעה ${NAME[n][0]}: ${site.name}`) + '&dates=' + z(Math.min(from, d.official - 10 * MIN)) + '/' + z(end) + '&location=' + ll + '&details=' + encodeURIComponent(`סיכוי של ${odds(d, n)}% ${NAME[n][1]}, הכי יפה בין ${hm(from)} ל־${hm(end)}. כדאי לבדוק את התחזית שוב באותו יום.`); };
const invite = (site, d, from, to, ll) => `שקיעה ${NAME[lead(d)][0]} ${d.date === today() ? 'היום' : 'ב' + wd(noon(d.date))}, ${dm(noon(d.date))}, ${site.name}. סיכוי של ${odds(d, lead(d))}%, הכי יפה בין ${hm(from)} ל־${hm(to)}. באים? https://www.google.com/maps/search/?api=1&query=${ll}`;
// The best evening of the week for every colour: at the chosen place, or anywhere when none was chosen.
function drawPeaks() {
  const top = f => { let b = null; data.days.forEach((_, i) => { if (isPast(i)) return; const s = home ? own(home) : ranked(i, f)[0], d = s && s.days[i]; if (d && d.kinds && (!b || worth(d, f) > worth(b.d, f))) b = { i, id: s.id, d }; }); return b; };
  $('peaks').innerHTML = [...WANTED, 'vivid'].map(f => { const b = top(f); if (!b) return ''; return `<li><button type="button" data-i="${b.i}" data-id="${b.id}" aria-current="${b.i === day && b.id === sel}"><i class="dot" style="--s:${HUE[f] || `linear-gradient(to top,${HUE.gold},${HUE.orange},${HUE.red},${HUE.pink})`}"></i><span><strong>${f in NAME ? NAME[f][0] : 'צבע חזק'}</strong><small>${dayName(data.days[b.i])}${home ? '' : ', ' + esc(byId.get(b.id).name)}</small></span><b>${whole(worth(b.d, f))}</b></button></li>`; }).join('');
}
$('peaks').onclick = e => { const b = e.target.closest('button'); if (!b) return; day = +b.dataset.i; sel = b.dataset.id; look = null; draw(); toTop(); };
const chip = (n, v) => `<span class="chip" style="--c:${HUE[n]};--i:${n === 'red' || n === 'grey' ? '#fff' : '#1b1216'}">${big(v)}</span>`;
function drawWeek() {
  $('weekhead').hidden = false; $('weekTitle').textContent = home ? 'השבוע: ' + byId.get(home).name : 'השבוע: המקום הכי צבעוני בכל יום';
  // Worth a drive? A viewpoint within 40 km that is clearly more colourful that evening, or an open spot when home is a town.
  const box = $('trip'), here = home && own(home).days[day]; let t = null, better = false;
  if (here && here.kinds && !isPast(day)) {
    const near = ranked(day).map(s => ({ s, d: s.days[day], km: km(byId.get(home), byId.get(s.id)) })).filter(x => x.s.id !== home && x.km <= 40);
    t = near.filter(x => x.d.vivid >= SOME && x.d.vivid >= here.vivid + 8).sort((a, b) => b.d.vivid - b.km * .3 - a.d.vivid + a.km * .3)[0]; better = !!t;
    if (!t && byId.get(home).kind === 'יישוב') t = near.filter(x => x.km <= 25 && x.d.vivid >= here.vivid - 5).sort((a, b) => a.km - b.km)[0];
  }
  box.hidden = !t; if (!t) return;
  const far = Math.max(1, Math.round(t.km)) + ' ק״מ בקו אווירי';
  box.innerHTML = `${chip(lead(t.d), odds(t.d, lead(t.d)))}<p><strong>${esc(byId.get(t.s.id).name)}</strong><small>${better ? `שווה נסיעה, ${far}. צבע חזק: שם ${whole(t.d.vivid)}, כאן ${whole(here.vivid)}` : 'נקודת תצפית קרובה, ' + far}</small></p><button type="button" data-id="${t.s.id}">הצגה</button>`;
}
$('trip').onclick = e => { const b = e.target.closest('button'); if (b) visit(b.dataset.id); };
$('back').onclick = () => { if (back) choose(back.id); };

/* ---------- Where and when: every region on every day ---------- */
const LAND = ['גליל מערבי', 'גליל עליון', 'רמת הגולן', 'גליל תחתון', 'כנרת', 'כרמל', 'עמקים', 'שרון', 'מרכז', 'ירושלים', 'שפלה', 'דרום מערב', 'ים המלח', 'נגב', 'אילת'];
const inLand = LAND.map(r => new Set(VIEWS.filter(s => (s.region === 'שרון וכרמל' ? 'כרמל' : s.region) === r).map(s => s.id)));
function drawCountry() {
  const f = one() ? layer : 'vivid', cols = data.days.map((_, i) => i).filter(i => !isPast(i)), rank = cols.map(i => ranked(i, f)); $('country').hidden = !cols.length;
  $('countryNote').textContent = one() ? `הסיכוי ${NAME[layer][1]} באחוזים, במקום הכי טוב בכל אזור.` : 'השקיעה הצפויה והסיכוי שלה באחוזים, במקום הכי צבעוני בכל אזור. מסגרת לבנה: כדאי לצאת.';
  const seen = new Set(), cell = (s, i, r) => {
    const d = s.days[i], n = one() ? layer : lead(d), v = odds(d, n), go = d.vivid >= GOOD; seen.add(n);
    return `<td><button type="button" data-i="${i}" data-id="${s.id}" class="${go ? 'worth' : ''}" style="${tone(n, v)}" aria-label="${LAND[r]}, ${dayName(data.days[i])}: ${NAME[n][0]} ${v}%, ${esc(byId.get(s.id).name)}${go ? '. כדאי לצאת' : ''}"${i === day && s.id === sel ? ' aria-current="true"' : ''}>${v}</button></td>`;
  };
  const rows = LAND.map((r, k) => `<tr><th scope="row">${r}</th>${cols.map((i, c) => { const s = rank[c].find(s => inLand[k].has(s.id)); return s ? cell(s, i, k) : '<td></td>'; }).join('')}</tr>`).join('');
  $('table').innerHTML = `<thead><tr><td></td>${cols.map(i => `<th scope="col"${i === day ? ' class="now"' : ''}>${data.days[i] === today() ? 'היום' : esc(wdShort(noon(data.days[i])).replace('יום ', ''))}<small>${dm(noon(data.days[i]))}</small></th>`).join('')}</tr></thead><tbody>${rows}</tbody>`;
  $('tableKey').innerHTML = one() ? '' : N.filter(n => seen.has(n)).map(n => `<span><i class="dot" style="--s:${HUE[n]}"></i>${NAME[n][0]}</span>`).join('');
}
$('table').onclick = e => { const b = e.target.closest('button'); if (b) visit(b.dataset.id, +b.dataset.i); };

/* ---------- Where to watch ---------- */
function drawLists() {
  const when = `${dayName(data.days[day])} ${dm(noon(data.days[day]))}`, away = s => home && home !== s.id ? Math.round(km(byId.get(home), byId.get(s.id))) + ' ק״מ ממך, ' : byId.get(s.id).region ? byId.get(s.id).region + ', ' : '';
  const item = (s, n, title, small) => { const d = dayOf(s); if (!d.kinds) return ''; n ??= lead(d); return `<li><button type="button" data-id="${s.id}" aria-current="${s.id === sel}">${chip(n, odds(d, n))}<span><strong>${title || esc(byId.get(s.id).name)}</strong><small>${small}</small></span><time>${n === 'grey' ? '' : '<small>מ־</small>' + hm(M.glow(byId.get(s.id), d.date, n)[0])}</time></button></li>`; };
  $('mineBox').hidden = !mine.size; $('mine').innerHTML = [...mine].map(id => { const s = own(id), d = dayOf(s); return d.kinds ? item(s, null, '', `${NAME[lead(d)][0]}, ${whole(d.vivid)} לצבע חזק`) : ''; }).join('');
  const close = s => !home || full || km(byId.get(home), byId.get(s.id)) <= 50, where = home && !full ? 'עד 50 ק״מ ממך' : 'בכל הארץ'; $('listTitle').hidden = false;
  if (!one()) {                                                                              // one row for each colour: where it is likeliest
    const rows = WANTED.map(n => [n, ranked(day, n).find(close) || ranked(day, n)[0]]).filter(x => x[1]);
    $('listTitle').textContent = `איפה הכי כדאי, ${when}`; $('list').innerHTML = `<li class="none">המקום עם הסיכוי הגבוה ביותר לכל צבע, ${where}.</li>` + rows.map(([n, s]) => item(s, n, `${NAME[n][0]}: ${esc(byId.get(s.id).name)}`, esc(away(s)) + view(dayOf(s)))).join('');
    $('more').hidden = !home; $('more').textContent = full ? 'רק קרוב אליי' : 'בכל הארץ'; return;
  }
  const all = ranked(day, layer), near = all.filter(close), list = near.length ? near : all, rows = full ? list : list.slice(0, 6);
  $('listTitle').textContent = `איפה הסיכוי ${NAME[layer][1]} הכי גבוה, ${when}`;
  const none = Math.max(...list.map(s => odds(dayOf(s), layer))) < 5 ? ` הסיכוי ${NAME[layer][1]} נמוך מאוד ביום הזה.` : '';
  $('list').innerHTML = `<li class="none">${near.length ? where : 'אין נקודת תצפית קרובה, אז הנה כל הארץ'}.${none}</li>` + rows.map(s => item(s, layer, '', esc(away(s)) + view(dayOf(s)))).join('');
  $('more').hidden = !full && all.length <= rows.length; $('more').textContent = full ? 'הצגת פחות' : `כל הארץ, ${all.length} מקומות`;
}
$('more').onclick = () => { full = !full; drawLists(); };
$('list').onclick = $('mine').onclick = e => { const b = e.target.closest('button'); if (b) visit(b.dataset.id); };

/* ---------- My place ---------- */
// Place picker: one list, filtered while typing, with what each place gets on the day in view.
const plain = s => s.replace(/["'״׳־-]/g, ' ').replace(/\s+/g, ' ').trim();
function choices() {
  const q = plain($('find').value), hit = s => !q || plain(s.name).includes(q) || plain(s.region || '').startsWith(q);
  const row = s => { const d = own(s.id).days[day]; return `<button type="button" data-id="${s.id}" aria-current="${s.id === home}"><span>${esc(s.name)}</span>${d.kinds ? `<small>${NAME[lead(d)][0]} ${odds(d, lead(d))}%<i class="dot" style="--s:${swatch(likely(d))}"></i></small>` : ''}</button>`; };
  const az = l => [...l].sort((a, b) => plain(a.name).startsWith(q) === plain(b.name).startsWith(q) ? a.name.localeCompare(b.name, 'he') : plain(a.name).startsWith(q) ? -1 : 1).map(row).join('');
  const group = (n, l) => l.length ? `<h3>${n}</h3>${az(l)}` : '';
  const towns = SITES.filter(s => s.kind === 'יישוב' && hit(s)), views = VIEWS.filter(hit);
  $('pickDay').textContent = 'הצבע והאחוז ליד כל מקום: ' + dayName(data.days[day]) + '.';
  $('choices').innerHTML = (q ? '' : `<button type="button" data-id="" aria-current="${!home}"><span>כל הארץ</span><small>המקום הכי צבעוני בכל יום</small></button>` + group('המקומות שלי', SITES.filter(s => mine.has(s.id))))
    + group('יישובים', towns) + group('נקודות תצפית', views) + (towns.length + views.length ? '' : '<p class="none">המקום לא ברשימה. נסו יישוב גדול קרוב.</p>');
}
$('spot').onclick = () => { if (!data) return; $('find').value = ''; choices(); $('picker').showModal(); $('choices').scrollTop = 0; (phone.matches ? $('pickClose') : $('find')).focus(); };
$('pickClose').onclick = () => $('picker').close();
$('picker').onclick = e => { if (e.target === $('picker')) $('picker').close(); };
$('find').oninput = () => { choices(); $('choices').scrollTop = 0; };
$('find').onkeydown = e => { if (e.key === 'Enter' && $('find').value.trim()) { e.preventDefault(); $('choices').querySelector('button')?.click(); } };
$('choices').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; $('picker').close();
  choose(b.dataset.id || null);
};

/* ---------- Reports: which sunset was it? ---------- */
// One document per person, place and evening, with the forecast that evening had, so the formula can be tuned against it.
let recent = {}, reports = new Map(), rep = { db: null, uid: null, state: 'wait' }, saving = null, failed = '', repDate = null;
$('where').innerHTML = [['נקודות תצפית', VIEWS], ['יישובים', SITES.filter(s => s.kind === 'יישוב')]].map(([n, l]) => `<optgroup label="${n}">${[...l].sort((a, b) => a.name.localeCompare(b.name, 'he')).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
let repAt = null; const at = () => repAt || sel;       // reporting from elsewhere does not change the chosen place
$('where').onchange = e => { repAt = e.target.value; failed = ''; drawReport(); };
function evenings() {                                   // evenings that can be reported at the chosen place, newest first
  const out = new Map(), rec = own(at());
  for (const [date, r] of Object.entries(recent)) if (r.sites[at()] && r.sites[at()].kinds) out.set(date, { date, made: r.made, d: r.sites[at()] });
  for (const d of rec.days) if (d.kinds && !out.has(d.date)) out.set(d.date, { date: d.date, made: data.made, d });
  return [...out.values()].filter(e => e.d.dusk < Date.now()).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 3);
}
const keyOf = date => date + '_' + at();
function drawReport() {
  if (!data) return;
  const list = evenings(), now = today(), yest = shift(now, -1), on = rep.state === 'on', ev = list.find(e => e.date === repDate) || list[0];
  const t = own(at()).days.find(d => d.date === now), name = d => d === now ? 'הערב' : d === yest ? 'אתמול' : wd(noon(d));
  $('report').hidden = $('toReport').hidden = rep.state === 'off'; $('where').value = at(); $('repForm').hidden = !list.length; $('report').classList.toggle('wait', !list.length);
  $('repHint').textContent = list.length ? `${list.length > 1 ? '' : `${name(ev.date)}, ${dm(noon(ev.date))}. `}לוחצים על מה שראיתם. כך אפשר לבדוק את התחזית בישראל.` : t ? `הערב, מ־${hm(t.dusk)}, אפשר לדווח כאן.` : 'אפשר לדווח כאן אחרי השקיעה.';
  let html = '';
  if (ev) {
    const r = reports.get(keyOf(ev.date)), busy = !on || saving, n = lead(ev.d);
    html = `<div id="nights" role="group" aria-label="איזה ערב">${list.map(e => `<button type="button" data-date="${e.date}" aria-pressed="${e === ev}">${esc(name(e.date))} ${dm(noon(e.date))}</button>`).join('')}</div>
    <div id="kindsOf" role="group" aria-label="איזו שקיעה הייתה">${KIND.map((k, i) => `<button type="button" data-kind="${M.KINDS[i]}" aria-pressed="${!!r && r.kind === M.KINDS[i]}"${busy ? ' disabled' : ''}><i style="--s:${swatch(i)}"></i><span>${label(k)}</span></button>`).join('')}</div>
    ${r && saving !== keyOf(ev.date) ? `<p>נשמר. התחזית אמרה ${NAME[n][0]}, ${odds(ev.d, n)}%, ונתנה ${parts(ev.d)[M.KINDS.indexOf(r.kind)]}% למה שבחרתם. לחיצה נוספת מבטלת.</p>` : ''}`;
  }
  const had = document.activeElement, k = $('evenings').contains(had) && (had.dataset.kind ? `[data-kind="${had.dataset.kind}"]` : `[data-date="${had.dataset.date}"]`);
  if ($('evenings')._html !== html) { $('evenings').innerHTML = $('evenings')._html = html; if (k) $('evenings').querySelector(k)?.focus({ preventScroll: true }); }
  $('repMsg').className = failed || rep.state === 'lost' ? 'warn' : '';
  $('repMsg').textContent = failed || (saving ? 'שומר…' : rep.state === 'lost' ? 'אי אפשר לשמור דיווחים כרגע. נסו לפתוח את הדף מחדש.' : list.length && !on ? 'מתחבר…' : tally());
}
function tally() {
  const l = [...reports.values()].filter(r => r.forecast && r.forecast.kinds), hit = l.filter(r => M.NAMES[lead(r.forecast)].includes(M.KINDS.indexOf(r.kind))).length;
  if (l.length < 5) return reports.size ? reports.size === 1 ? 'דיווח אחד שלך נשמר עד עכשיו.' : `${reports.size} דיווחים שלך נשמרו עד עכשיו.` : '';
  return `${l.length} דיווחים שלך. ב־${hit} מהם הכותרת הייתה נכונה.`;
}
$('evenings').onclick = async e => {
  const b = e.target.closest('button'); if (!b || saving) return;
  if (b.dataset.date) { repDate = b.dataset.date; failed = ''; return drawReport(); }
  if (rep.state !== 'on') return;
  const list = evenings(), ev = list.find(x => x.date === repDate) || list[0]; if (!ev) return;
  const key = keyOf(ev.date), kind = b.dataset.kind, was = reports.get(key), undo = was && was.kind === kind, site = at(), date = ev.date, { kinds, vivid, aod, path, models } = ev.d;
  const body = { date, site, kind, by: rep.uid, at: Date.now(), forecast: { made: ev.made, kinds, vivid, aod: aod ?? null, path: path.flat(), models: models.map(({ id, kinds, low, mid, high }) => ({ id, kinds: kinds.join(), low, mid, high })) } };
  saving = key; failed = ''; repDate = date; undo ? reports.delete(key) : reports.set(key, body); drawReport();
  try { const ref = rep.db.doc(`reports/${key}_${rep.uid}`); await (undo ? ref.delete() : ref.set(body)); }
  catch (err) {
    was ? reports.set(key, was) : reports.delete(key);
    failed = err && err.code === 'invalid_argument' ? 'אין לך הרשאה לשמור דיווחים בדף הזה.' : 'הדיווח לא נשמר. נסו שוב.';
  }
  saving = null; drawReport(); if (at() === site) $('evenings').querySelector(`[data-kind="${kind}"]`)?.focus({ preventScroll: true });
};
// The chosen place and saved places follow the person between devices.
let prefs = null, saveChain = Promise.resolve();
function keep() { if (prefs) { const body = { home, mine: [...mine] }; saveChain = saveChain.then(() => prefs.set(body)).catch(() => {}); } }
async function restore(db, uid) {
  try {
    const ref = db.doc(`data/users/${uid}/prefs`), p = (await ref.get()).data(); prefs = ref;
    if (touched || !p) { if (home || mine.size) keep(); return; }
    mine.clear(); for (const id of Array.isArray(p.mine) ? p.mine : []) if (byId.has(id)) mine.add(id);
    const h = byId.has(p.home) ? p.home : null, moved = h !== home; home = h; if (moved) back = null;
    store.set('red-sunset-home', home); store.set('red-sunset-back', back); store.set('red-sunset-mine', [...mine]);
    if (data) { if (moved) follow(); draw(); }
  } catch {}
}
async function connect() {
  try {
    const use = n => window.claude && window.claude.use ? window.claude.use(n) : null, [db, user] = await Promise.all([use('db'), use('user')]);
    const uid = db && user && await user.id(); if (uid) restore(db, uid);
    if (!uid || await user.can('data.write') === false) throw 0;
    rep = { db, uid, state: 'wait' };
    db.collection('reports').where('by', '==', uid).onSnapshot(s => {
      if (saving) return;                               // the save itself redraws; a later snapshot confirms it
      reports = new Map(s.docs.map(x => x.data()).filter(r => r && byId.has(r.site) && M.KINDS.includes(r.kind)).map(r => [r.date + '_' + r.site, r]));
      if (!s.metadata.fromCache && rep.state !== 'on') { rep.state = 'on'; failed = ''; }
      drawReport();
    }, () => { rep.state = 'lost'; drawReport(); });
    setTimeout(() => { if (rep.state === 'wait') { failed = 'החיבור איטי מהרגיל. הכפתורים ייפתחו כשיתחבר.'; drawReport(); } }, 10e3);
  } catch { rep.state = 'off'; drawReport(); }
}
fetch('recent.json').then(r => r.ok ? r.json() : {}).then(r => { recent = r; drawReport(); }).catch(() => {});
connect();

/* ---------- An open page keeps up with the clock ---------- */
let mark = '', asked = 0;
const phase = () => today() + data.days.map((_, i) => +isPast(i)).join('');                  // changes when a sunset is over and at midnight
const upcoming = () => data.days.findIndex((_, i) => !isPast(i) && ranked(i).length);
const current = res => { const i = res.days.findIndex(d => d >= today()); return i < 0 ? null : i ? { ...res, days: res.days.slice(i), sites: res.sites.map(s => ({ ...s, days: s.days.slice(i) })) } : res; };
function tick(back) {
  if (document.hidden || !data) return;
  if (phase() === mark) { drawReport(); drawHero(); }
  else {
    const seen = data.days[day], was = data, rest = current(data); if (!rest) { if (Date.now() - asked > FRESH) load(); return; }
    data = rest; day = data.days.indexOf(seen); if (day < 0 || back && isPast(day)) { const i = upcoming(); if (i < 0) { data = was; day = Math.max(0, was.days.indexOf(seen)); return load(); } day = i; follow(); }
    draw();
  }
  if (Date.now() - asked > FRESH) load();
}
setInterval(tick, 60e3);
document.addEventListener('visibilitychange', () => tick(true));

/* ---------- Loading ---------- */
// The daily update reloads pages that are open: come back to the day and place that were on screen.
let want = null;
const resume = () => { const i = want ? data.days.indexOf(want.date) : -1; if (i < 0) return; day = i; if (!home && byId.has(want.sel)) sel = want.sel; want = null; };
try {
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ date: data ? data.days[day] : null, sel }));
  if (hot && hot.ready) hot.ready(d => { if (!d || !d.date) return; want = d; if (data) { resume(); draw(); } });
} catch {}
function show(res, note, warn) {
  if (data && data.made === res.made) return true;       // same forecast: keep the day and place being viewed
  const kept = data && data.days[day], keptSel = sel, was = data;
  data = current(res); if (!data) { data = was; return false; }   // days that are over are never offered as a forecast
  const next = upcoming(); if (next < 0) { data = was; return false; }
  if (kept && data.days.includes(kept)) { day = data.days.indexOf(kept); sel = keptSel; } else { day = next; follow(); }
  resume();
  const single = !res.sources.models.some(m => m !== 'metno');
  if (single) { note += '. מבוסס כרגע על מודל אחד בלבד, בלי הצלבה'; warn = true; }
  else note += '. הצלבה של ' + res.sources.models.length + ' מודלים';
  $('status').textContent = note; $('status').className = warn ? 'warn' : '';
  const s = data.sources, li = (ok, h) => `<li>${h}${ok ? '' : ' <b>(לא התקבל הפעם)</b>'}</li>`, names = M.MODELS.filter(m => s.models.includes(m.id)).map(m => m.name).join(', ');
  $('sources').innerHTML = li(s.models.some(m => m !== 'metno'), `עננים וגשם: ${esc(names || M.MODELS.map(m => m.name).join(', '))}, ${s.direct ? 'ישירות מהשרתים הפתוחים של השירותים המטאורולוגיים' + (s.viaOpenMeteo ? ' ודרך Open‑Meteo' : '') : 'דרך <a href="https://open-meteo.com" target="_blank" rel="noopener">Open‑Meteo</a>'}`)
    + li(s.metno, 'הצלבה: <a href="https://api.met.no" target="_blank" rel="noopener">MET Norway</a>. באזור שלנו הוא נשען על המודל האירופי, ולכן הוא מקבל חצי קול')
    + li(s.air, 'אובך ואבק: <a href="https://atmosphere.copernicus.eu" target="_blank" rel="noopener">Copernicus CAMS</a>')
    + li(true, 'גובה ואופק: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">AWS Terrain Tiles</a> (SRTM ואחרים)')
    + li(true, 'תמונות: מצלמות הנהרות של <a href="https://apps.usgs.gov/hivis/" target="_blank" rel="noopener">USGS</a>')
    + li(true, 'שעות שקיעה: חישוב אסטרונומי לפי NOAA' + (s.sunsetGap != null ? `. הפער הגדול ביותר מול Open‑Meteo: ${s.sunsetGap < 1 ? 'פחות מדקה' : s.sunsetGap.toFixed(1) + ' דקות'}` : ''));
  draw(); return true;
}
const stamp = t => `${wd(t)} ${dm(t)} בשעה ${hm(t)}`;
// The saved copy is on the screen at once. Outside claude.ai the page then asks the weather services itself, and takes their answer when
// it rests on at least three models or the copy is old: one fresh model is worth less than seven from this morning.
async function load() {
  asked = Date.now(); let old = null; try { old = JSON.parse(localStorage.getItem(CACHE)); } catch {}
  const copy = await fetch('snapshot.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null), now = Date.now(), age = t => now - t;
  const best = [old, copy].filter(x => x && x.made && x.days).sort((a, b) => (b.sources.models.length > 2) - (a.sources.models.length > 2) || b.made - a.made)[0], late = best && age(best.made) > 30 * 3600e3;
  if (best) show(best, late ? 'התחזית לא התעדכנה מאז ' + stamp(best.made) : 'עודכן ' + stamp(best.made) + (best === copy ? ', מתעדכן אוטומטית כל יום' : ''), late);
  if (window.claude || best && best === old && age(old.made) < FRESH) { if (data) return; }
  else try {
    const res = M.build(SITES, await M.fetchAll(SITES, now), now);
    if (!res.sources.models.length) throw new Error('no models');
    if (data && !late && res.sources.models.length < 3) return;
    if (!show(res, 'נתונים חיים, עודכן ' + stamp(now))) throw new Error('nothing to show');
    try { localStorage.setItem(CACHE, JSON.stringify(res)); } catch {}
    return;
  } catch (e) { console.warn('live fetch failed:', e.message); }
  if (data) return;
  $('status').className = 'warn'; $('status').textContent = 'לא הצלחתי להגיע למקורות התחזית.';
  $('verdict').textContent = 'אין כרגע תחזית'; $('when').innerHTML = 'בדקו את החיבור לאינטרנט. <button type="button" id="again" style="text-decoration:underline;min-height:44px">לנסות שוב</button>';
  $('again').onclick = () => { $('when').textContent = 'טוען תחזיות…'; load(); };
}
load();

/* ---------- Links to the parts of the page ---------- */
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) goTo(b.dataset.to); };
let near = 0;
const whereAmI = () => { near = 0; const l = [...$('tabs').children].filter(b => b.offsetParent && $(b.dataset.to).offsetParent), on = l.filter(b => $(b.dataset.to).getBoundingClientRect().top < innerHeight * .45).pop() || l[0]; l.forEach(b => b.setAttribute('aria-current', b === on)); };
addEventListener('scroll', () => { near = near || requestAnimationFrame(whereAmI); }, { passive: true }); whereAmI();
}
