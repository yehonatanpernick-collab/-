{
const M = window.SunsetModel, SITES = window.SITES, CLIMATE = window.CLIMATE, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const VIEWS = SITES.filter(s => s.kind !== 'יישוב');
const byId = new Map(SITES.map(s => [s.id, s]));
const CACHE = 'red-sunset-v3', FRESH = 60 * 60e3;
const fmt = o => { const f = new Intl.DateTimeFormat('he-IL', { timeZone: M.TZ, ...o }); return t => f.format(t); };
const hm = fmt({ hour: '2-digit', minute: '2-digit' }), wd = fmt({ weekday: 'long' }), wdShort = fmt({ weekday: 'short' }), dm = fmt({ day: 'numeric', month: 'numeric' }), monthName = fmt({ month: 'long' });
const noon = d => Date.parse(d + 'T10:00:00Z');
const pct = v => Math.round(v * 100) + '%';

const LOW = 10, SOME = 20, GOOD = 35, TOP = 50;     // chance in %: an ordinary evening is about 9, and only one in twenty passes 38
const big = v => Math.round(v) + '<i>%</i>', whole = v => Math.round(v) + '%';
const STOPS = [[0, [84, 76, 86]], [8, [96, 72, 82]], [20, [136, 48, 54]], [35, [190, 42, 40]], [50, [232, 54, 36]], [75, [255, 92, 48]]];
const mix = (st, v) => {
  if (v <= st[0][0]) return st[0][1];
  for (let i = 1; i < st.length; i++) if (v <= st[i][0]) { const [a, p] = st[i - 1], [b, q] = st[i], f = (v - a) / (b - a); return p.map((x, k) => Math.round(x + (q[k] - x) * f)); }
  return st[st.length - 1][1];
};
const color = v => `rgb(${mix(STOPS, v)})`;
// A small dusk sky whose warmth follows the chance: used for days and list rows.
const patch = v => { const t = mix([[0, [44, 48, 72]], [20, [66, 38, 64]], [50, [96, 26, 52]]], v), m = mix([[0, [80, 76, 98]], [10, [108, 72, 86]], [20, [150, 58, 64]], [35, [204, 46, 42]], [60, [244, 58, 34]]], v), b = mix([[0, [128, 110, 110]], [10, [150, 104, 88]], [20, [186, 98, 66]], [35, [222, 96, 50]], [60, [246, 128, 58]]], v); return `linear-gradient(rgb(${t}),rgb(${m}) 62%,rgb(${b}))`; };
const verdict = v => v >= TOP ? 'לא לפספס' : v >= GOOD ? 'כדאי לצאת' : v >= SOME ? 'שווה לנסות' : v >= LOW ? 'סיכוי קטן' : 'כנראה לא';
const dirName = az => az < 247 ? 'מערב, נוטה דרומה' : az < 259 ? 'מערב, מעט דרומה' : az < 281 ? 'מערב' : az < 293 ? 'מערב, מעט צפונה' : 'מערב, נוטה צפונה';

let data = null, day = 0, sel = null, layer = 'score', best = null, full = false;
// home: the place the person chose. It holds for every day until they change it; without one, each day shows its best place.
let home = null, back = null, touched = false;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const mine = new Set(store.get('red-sunset-mine', []).filter(id => byId.has(id)));
{ const h = store.get('red-sunset-home', null); if (byId.has(h)) home = h; }
const remember = () => { touched = true; store.set('red-sunset-home', home); store.set('red-sunset-mine', [...mine]); keep(); };
const km = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return 6371 * Math.hypot(x, y); };

/* ---------- Map ---------- */
const BOUNDS = [[28.902397228558485, 30.399169921875], [33.950195282757, 38.59771728515625]];
const map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 6, maxZoom: 11, zoomSnap: 0.25, maxBounds: BOUNDS, maxBoundsViscosity: 1 });
L.control.zoom({ position: 'topleft', zoomInTitle: 'הגדלה', zoomOutTitle: 'הקטנה' }).addTo(map);
L.imageOverlay('relief.webp', BOUNDS, { alt: 'תבליט הארץ', className: 'relief' }).addTo(map);
const phone = matchMedia('(max-width:860px)');
const fit = () => map.fitBounds([[29.45, 34.35], [33.35, 35.85]], { paddingTopLeft: [0, phone.matches ? 16 : 10], paddingBottomRight: [0, phone.matches ? 16 : 0], animate: false });
fit();
// Never leave empty strips beside the relief.
const cover = map.getBoundsZoom(BOUNDS, true); if (map.getZoom() < cover) map.setZoom(cover, { animate: false });
map.setMinZoom(cover);
// On a phone the whole country is already in view, so one finger scrolls the page until the map is zoomed in.
const base = map.getZoom(), grip = () => phone.matches && map.getZoom() <= base ? map.dragging.disable() : map.dragging.enable();
const touch = () => { map.getContainer().style.touchAction = map.dragging.enabled() ? 'none' : 'pan-y'; };
map.on('zoomend', () => { grip(); touch(); }); grip(); touch();

/* ---------- Red field: distance-weighted blend of every place that has a forecast, faded where none is near ---------- */
const FB = [[28.95, 33.5], [33.9, 36.6]], FW = 186, FH = 360;
const field = document.createElement('canvas'); field.width = FW; field.height = FH;
const merc = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), unmerc = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
const overlay = L.imageOverlay('data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', FB, { alt: '', className: 'field', opacity: 1 }).addTo(map);
const LAYERS = {
  score: { name: 'אדום', ramp: [[0, [40, 14, 20, 0]], [5, [70, 16, 26, 20]], [14, [112, 18, 26, 90]], [26, [162, 20, 20, 145]], [40, [206, 28, 16, 178]], [54, [244, 44, 18, 200]], [75, [255, 72, 30, 215]]], v: d => d.score, lo: '0%', hi: 'מעל 60%' },
  high: { name: 'גבוהים', cloud: 1, v: d => d.high * 100 }, mid: { name: 'בינוניים', cloud: 1, v: d => d.mid * 100 }, low: { name: 'נמוכים', cloud: 1, v: d => d.low * 100 },
};
const CLOUD = [[0, [225, 232, 236, 0]], [100, [225, 232, 236, 215]]];
function drawField() {
  const lay = LAYERS[layer], ramp = lay.ramp || CLOUD, pts = data.sites.map(s => [byId.get(s.id), s.days[day]]).filter(p => p[1].score != null).map(([s, d]) => [s.lat, s.lon, lay.v(d)]);
  const ctx = field.getContext('2d'), im = ctx.createImageData(FW, FH), y0 = merc(FB[1][0]), y1 = merc(FB[0][0]);
  for (let j = 0; j < FH; j++) {
    const la = unmerc(y0 + (y1 - y0) * (j + .5) / FH), cos = Math.cos(la * Math.PI / 180);
    for (let i = 0; i < FW; i++) {
      const lo = FB[0][1] + (FB[1][1] - FB[0][1]) * (i + .5) / FW;
      let w = 0, v = 0, near = 1e9;
      for (const p of pts) { const a = (p[0] - la) * 111, b = (p[1] - lo) * 111 * cos, q = a * a + b * b; if (q < near) near = q; const k = 1 / (q + 60) ** 1.5; w += k; v += k * p[2]; }
      if (!w) continue;
      const c = mix(ramp, v / w), ft = Math.max(0, Math.min(1, (62 - Math.sqrt(near)) / 50)), fade = ft * ft * (3 - 2 * ft), o = (j * FW + i) * 4;
      im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = c[3] * fade;
    }
  }
  ctx.putImageData(im, 0, 0); overlay.setUrl(field.toDataURL()); overlay.getElement().classList.toggle('cloud', !!lay.cloud);
  $('scale').innerHTML = `<span>${lay.cloud ? '0%' : lay.lo}</span><i class="${lay.cloud ? 'cloud' : ''}"></i><span>${lay.cloud ? '100%' : lay.hi}</span>`;
}
$('layers').innerHTML = Object.entries(LAYERS).map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === layer}">${l.name}</button>`).join('');
$('layers').onclick = e => { const b = e.target.closest('button'); if (!b || !data) return; layer = b.dataset.k; for (const x of $('layers').children) x.setAttribute('aria-pressed', x === b); drawField(); };

const pins = new Map();
for (const s of SITES) {
  const m = L.marker([s.lat, s.lon], { title: s.name, keyboard: s.kind !== 'יישוב', interactive: s.kind !== 'יישוב', alt: s.name, opacity: 0, icon: L.divIcon({ className: '' }) }).addTo(map);
  m.on('click', () => pick(s.id, true)); pins.set(s.id, m);
}
const dayOf = s => s.days[day];
const ranked = i => data.sites.filter(s => byId.get(s.id).kind !== 'יישוב' && s.days[i].score != null).sort((a, b) => b.days[i].score - a.days[i].score);

// Best places keep their number; anything a better place would cover becomes a dot.
function drawPins() {
  if (!data) return;
  const order = ranked(day), taken = [], named = [], busy = [];
  if (sel && byId.get(sel).kind === 'יישוב') order.push(data.sites.find(s => s.id === sel));
  if (sel) order.sort((a, b) => (b.id === sel) - (a.id === sel));
  for (const s of data.sites) if (!order.includes(s) || dayOf(s).score == null) { pins.get(s.id).setOpacity(0); pins.get(s.id).unbindTooltip(); }
  const spots = order.filter(s => dayOf(s).score != null).map(s => {
    const site = byId.get(s.id), p = map.latLngToContainerPoint([site.lat, site.lon]);
    const wide = !taken.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 35); if (wide) taken.push(p);
    busy.push(wide ? [p.x - 18, p.y - 18, p.x + 18, p.y + 18] : [p.x - 6, p.y - 6, p.x + 6, p.y + 6]);
    return { s, site, p, wide };
  });
  spots.forEach(({ s, site, p, wide }, i) => {
    const d = dayOf(s);
    const on = s.id === sel, pin = pins.get(s.id), W = map.getSize().x;
    pin.setIcon(L.divIcon({ className: '', iconSize: [36, 36], html: `<div class="pin${wide ? '' : ' small'}${on ? ' on' : ''}" style="--c:${color(d.score)}"><b>${big(d.score)}</b></div>` }));
    pin.setOpacity(1).setZIndexOffset(on ? 2000 : wide ? 1000 - i : -i);
    pin.unbindTooltip();
    const side0 = site.lon < 35.05 ? -1 : 1, room = side0 < 0 ? p.x - (p.y < 120 ? 56 : 0) : W - p.x, side = room < site.name.length * 8 + 30 ? -side0 : side0;
    const free = !taken.some(q => q !== p && Math.abs(q.y - p.y) < 25 && (q.x - p.x) * side > 0 && Math.abs(q.x - p.x) < 130);
    const label = wide && (on || free && (d.score >= SOME || !i && d.score >= LOW) && named.length < 4) && !named.some(q => Math.abs(q.y - p.y) < 24 && Math.abs(q.x - p.x) < 170);
    if (label) named.push(p);
    pin.bindTooltip(esc(site.name), { permanent: label, direction: side < 0 ? 'left' : 'right', offset: [side * 18, 0], className: label ? 'name' : '' });
    if (label) busy.push([p.x + (side < 0 ? -22 - site.name.length * 8.4 : 18), p.y - 11, p.x + (side < 0 ? -18 : 22 + site.name.length * 8.4), p.y + 11]);
  });
  const box = map.getContainer().getBoundingClientRect();
  for (const q of [$('scale'), document.querySelector('.leaflet-control-zoom')]) { const r = q.getBoundingClientRect(); busy.push([r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top]); }
  for (const [m, c] of cities) {
    const p = map.latLngToContainerPoint([c.lat, c.lon]), w = c.name.length * 7.4 + 6, hit = b => busy.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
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
const MIN = 60e3; let scene = null, frame = 0, timer = 0;
function setTime(t) {
  const { site, d } = scene; scene.t = t; $('time').value = t; $('clock').textContent = hm(t); $('time').setAttribute('aria-valuetext', hm(t));
  if (scene.P && !frame) frame = requestAnimationFrame(() => { frame = 0; const sun = M.sun(scene.t, scene.site.lat, scene.site.lon); if (scene.P) Sky.paint($('sky'), scene.P, sun); Ray.draw($('ray'), scene.d, -sun.alt, M.through(scene.d.path)); });
}
function stop() { clearInterval(timer); timer = 0; icon(); }
const icon = () => { $('play').firstElementChild.firstElementChild.setAttribute('d', timer ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', timer ? 'עצירה' : 'הפעלת הערב'); };
function openSky(site, d, end) {
  if (scene && scene.site === site && scene.d === d) return;
  stop(); const me = scene = { site, d, P: null };
  setTimeout(() => { if (scene !== me) return; me.P = Sky.prepare(site, d, M.horizonAt); setTime(me.t); }, 16);   // let the tap show first
  const r = t => Math.round(t / MIN) * MIN, a = r(d.official) - 14 * MIN, b = r(d.redHigh) + 8 * MIN, el = $('time'), at = t => (t - a) / (b - a);
  el.min = a; el.max = b; el.step = MIN; $('timebar').hidden = false;
  $('redzone').hidden = d.score < LOW;
  $('redzone').style.cssText = `left:calc(11px + ${at(d.redFrom) * 100}% - ${at(d.redFrom) * 22}px);width:calc(${(at(end) - at(d.redFrom)) * 100}% - ${(at(end) - at(d.redFrom)) * 22}px)`;
  setTime(r(d.redFrom + (end - d.redFrom) * .45));
}
$('time').oninput = e => { stop(); setTime(+e.target.value); };
$('play').onclick = () => {
  if (timer) return stop();
  const el = $('time'); let t = scene.t >= +el.max - MIN ? +el.min : scene.t;
  timer = setInterval(() => { t += MIN / 4; if (t >= +el.max) { setTime(+el.max); return stop(); } setTime(t); }, 60); icon();
};
icon();

/* ---------- Panels ---------- */
const bar = (name, v, txt, c) => `<div class="bar"><span>${name}</span><i style="--v:${Math.round(v * 100)}%${c ? ';--c:' + c : ''}"></i><span>${txt}</span></div>`;
const NAME = Object.fromEntries([...M.MODELS, M.METNO].map(m => [m.id, m.name]));
const overhead = d => Math.max(.6 * d.high + .4 * d.path[0][2], .6 * d.mid + .4 * d.path[0][1]);   // cloud that could turn red, as in model.js
const block = d => { const t = M.through(d.path), i = t.indexOf(Math.min(...t)); return { left: t[0] * t[1] * t[2], km: M.REACH[i] }; };
function why(d) {
  const b = block(d), r = [];
  if (overhead(d) < .08) r.push(d.low > .4 ? 'יש רק עננים נמוכים, והם נשארים אפורים' : 'השמיים כמעט נקיים, ובלי עננים אין מה שייצבע באדום');
  else if (b.left < .5) r.push('יש עננים מעל, אבל האור אליהם נחסם בדרך');
  else if (d.low > .55) r.push('עננים נמוכים יסתירו את רוב הצבע');
  else if (d.score < SOME && overhead(d) < .25) r.push('יש מעט מדי עננים שייצבעו');
  else r.push(`יש עננים ${d.highShare > .5 ? 'גבוהים' : 'בינוניים'} מעל, והדרך של האור אליהם ${b.left > .72 ? 'פנויה' : 'פנויה ברובה'}`);
  if (d.rain > .2) r.push('צפוי גשם');
  if (d.aod > .5) r.push('אובך מעמעם את הצבע');
  return r.slice(0, 2).join('. ');
}
// What an ordinary evening is worth at this place in this month, to give the number a scale.
const usual = (id, date) => { const m = +date.slice(5, 7); return CLIMATE[id][m - 1] / new Date(Date.UTC(2027, m, 0)).getUTCDate() * 100; };
function scale(id, d) {
  if (d.keep < .6) return 'עוד מוקדם לדעת, והמספר יתחדד ככל שהערב יתקרב';
  const u = usual(id, d.date), x = d.score / u, of = `ערב רגיל ב${monthName(noon(d.date))}`;
  return x >= 1.4 && d.score >= LOW ? `פי ${x < 3 ? x.toFixed(1).replace('.0', '') : Math.round(x)} מ${of}` : x > .75 ? `בערך כמו ${of}` : `פחות מ${of}, שבו הסיכוי ${whole(u)}`;
}
const until = t => { const m = Math.max(1, Math.round((t - Date.now()) / MIN)); return m < 60 ? `בעוד ${m} דקות` : `בעוד ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} שעות`; };
const ends = d => d.highShare > .5 ? d.redHigh : d.redMid;
const view = d => d.sea ? 'ים פתוח' : d.horizon > 1 ? `הרים עד ${d.horizon.toFixed(0)}°` : 'אופק פתוח';
function drawHero() {
  const rec = own(sel), d = rec && dayOf(rec); if (!d || d.score == null) return;
  const site = byId.get(sel), end = ends(d), now = Date.now(), past = d.redHigh < now, live = !past && now > d.redFrom - MIN, soon = !past && !live && d.date === M.localDate(now), chance = d.score >= LOW;
  $('verdict').textContent = past ? 'השקיעה עברה' : live && chance ? 'להסתכל מערבה עכשיו' : verdict(d.score);
  $('when').innerHTML = `<b>${esc(site.name)}</b>${wd(noon(d.date)).replace('יום ', '')} ${dm(noon(d.date))}, ${chance ? `בין ${hm(d.redFrom)} ל־${hm(end)}` : `שקיעה ב־${hm(d.official)}`}${soon ? ', ' + until(chance ? d.redFrom : d.official) : ''}`;
  $('score').hidden = false; $('score').className = d.score >= SOME ? '' : 'dim'; $('score').firstElementChild.innerHTML = big(d.score);
  $('why').hidden = false; $('why').innerHTML = `${why(d)}.${past ? '' : ` <span>${scale(sel, d)}.</span>`}`;
}
function drawDetail() {
  const rec = own(sel), d = rec && dayOf(rec); $('detail').hidden = !d || d.score == null; if ($('detail').hidden) return;
  const site = byId.get(sel), town = site.kind === 'יישוב', end = ends(d), ll = site.lat.toFixed(4) + ',' + site.lon.toFixed(4), yes = d.models.filter(m => m.score >= SOME).length, n = d.models.length, b = block(d);
  openSky(site, d, end); drawHero();
  $('spot').hidden = false; $('spot').lastElementChild.textContent = home ? site.name : 'בחירת מיקום'; $('spot').setAttribute('aria-label', home ? 'המיקום שלי: ' + site.name + '. החלפה' : 'בחירת מיקום');
  $('star').hidden = false; $('star').setAttribute('aria-pressed', mine.has(sel)); $('star').lastElementChild.textContent = mine.has(sel) ? 'שמור' : 'שמירה';
  $('rayText').textContent = overhead(d) < .08 ? (b.left > .5 ? 'האור מגיע, אבל כמעט אין מעל עננים שיקבלו אותו.' : 'אין כמעט עננים מעל, וגם האור נחסם בדרך.')
    : b.left < .5 ? `עננים ${b.km} ק״מ מערבה עוצרים את רוב האור לפני שהוא מגיע.` : b.left < .72 ? `עננים ${b.km} ק״מ מערבה עוצרים חלק מהאור.` : 'האור עובר חופשי וצובע את העננים מלמטה.';
  const open = $('facts').querySelector('details')?.open;
  $('facts').innerHTML = `<dl><div><dt>לפחות קצת אדום</dt><dd>${whole(d.some)}</dd></div>
  <div><dt>ערב רגיל ב${monthName(noon(d.date))}</dt><dd>${whole(usual(sel, d.date))}</dd></div>
  <div><dt>רואים סיכוי טוב</dt><dd>${yes ? `${yes === n ? 'כל' : yes + ' מתוך'} ${n} המודלים` : 'אף מודל'}</dd></div>
  <div><dt>שקיעה</dt><dd>${hm(d.official)}</dd></div>
  <div><dt>לאן להסתכל</dt><dd>${dirName(d.az)}</dd></div>
  <div><dt>האופק</dt><dd>${town ? 'תלוי בנקודה' : view(d)}</dd></div></dl>
  <div class="go"><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener">ניווט ב־Waze</a><a href="https://www.google.com/maps/search/?api=1&query=${ll}" target="_blank" rel="noopener">Google Maps</a>${d.score >= LOW && d.redFrom > Date.now() ? `<a href="${esc(calendar(site, d, end, ll))}" target="_blank" rel="noopener">ליומן</a>` : ''}</div>
  <details${open ? ' open' : ''}><summary>מה כל מודל חושב</summary><div class="two"><div>${[...d.models].sort((a, b) => b.score - a.score).map(m => bar(esc(NAME[m.id] || m.id), m.score / 100, whole(m.score), 'var(--red)')).join('')}</div>
  <div>${bar('עננים גבוהים', d.high, pct(d.high))}${bar('עננים בינוניים', d.mid, pct(d.mid))}${bar('עננים נמוכים', d.low, pct(d.low))}<div class="bar"><span>אובך (AOD)</span><span></span><span>${d.aod == null ? '—' : d.aod.toFixed(2)}</span></div></div></div></details>`;
}
function drawYear() {
  const c = CLIMATE[sel], now = +data.days[day].slice(5, 7) - 1, top = c.indexOf(Math.max(...c)), low = c.indexOf(Math.min(...c)), mo = i => monthName(Date.UTC(2027, i, 15));
  $('year').hidden = false;
  $('yearText').textContent = `${byId.get(sel).name}: בערך ${Math.round(c.reduce((a, b) => a + b, 0))} שקיעות אדומות בשנה. הכי הרבה ב${mo(top)}, הכי מעט ב${mo(low)}.`;
  $('months').innerHTML = c.map((v, i) => `<li${i === now ? ' class="now"' : ''} title="${mo(i)}: ${v}"><span class="sr">${mo(i)}: ${v}</span><b aria-hidden="true">${i === top || i === now ? Math.round(v) : ''}</b><i style="height:${Math.max(3, v / 6 * 84).toFixed(0)}px"></i><span aria-hidden="true">${mo(i).slice(0, 3)}</span></li>`).join('');
}
$('star').onclick = () => { mine.has(sel) ? mine.delete(sel) : mine.add(sel); remember(); draw(); };
const isPast = i => { const s = data.sites[0].days[i]; return s.redHigh < Date.now(); };
function draw() {
  $('days').innerHTML = data.days.map((d, i) => {
    const own = home && data.sites.find(s => s.id === home), t = own ? own.days[i].score != null && own : ranked(i)[0], past = isPast(i), v = t && t.days[i].score;
    return `<button type="button" data-i="${i}" class="${past ? 'past' : ''}" aria-pressed="${i === day}" style="--sky:${patch(t && !past ? v : 0)}">${d === M.localDate(Date.now()) ? 'היום' : esc(wdShort(noon(d)).replace('יום ', ''))}<small>${dm(noon(d))}</small><b>${past ? 'עברה' : t ? big(v) : '—'}</b></button>`;
  }).join('');
  const name = wd(noon(data.days[day])) + ', ' + dm(noon(data.days[day]));
  const item = s => { const d = dayOf(s), x = byId.get(s.id); return d.score == null ? '' : `<li><button type="button" data-id="${s.id}" aria-current="${s.id === sel}"><span class="chip" style="--sky:${patch(d.score)}">${big(d.score)}</span><span><strong>${esc(x.name)}</strong><small>${esc((home && home !== s.id ? Math.round(km(byId.get(home), x)) + ' ק״מ ממך, ' : x.kind === 'יישוב' ? '' : x.region + ', ') + (x.kind === 'יישוב' ? verdict(d.score) : view(d)))}</small></span><time>${d.score >= LOW ? '<small>מ־</small>' + hm(d.redFrom) : ''}</time></button></li>`; };
  const all = ranked(day), good = all.filter(s => dayOf(s).score >= LOW);
  const near = home ? good.filter(s => km(byId.get(home), byId.get(s.id)) <= 50) : [], local = near.length && !full, red = local ? near : good;
  $('mineBox').hidden = !mine.size; $('mine').innerHTML = [...mine].map(id => item(data.sites.find(s => s.id === id))).join('');
  $('listTitle').hidden = false; $('listTitle').textContent = !all.length ? name : !good.length ? 'סיכוי נמוך בכל הארץ, ' + name : local ? 'קרוב אליך, ' + name : 'איפה לצפות ב' + name;
  $('list').innerHTML = (!good.length ? all.slice(0, 3) : full ? red : red.slice(0, 6)).map(item).join('') || '<li class="none">אין תחזית ליום הזה.</li>';
  $('more').hidden = !full && good.length <= Math.min(6, red.length); $('more').textContent = full ? 'הצגת פחות' : local ? `כל הארץ, ${good.length} מקומות` : `עוד ${good.length - 6} מקומות`;
  drawField(); drawDetail(); drawYear(); drawWeek(); drawPins(); drawReport();
}
function pick(id, scroll) {
  home = sel = id; back = repAt = null; remember(); draw();
  if (scroll) $('hero').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
$('days').onclick = e => { const b = e.target.closest('button'); if (!b) return; day = +b.dataset.i; follow(); draw(); $('days').children[day].focus(); };

/* ---------- My place ---------- */
const own = id => data.sites.find(s => s.id === id);
const follow = () => { const t = ranked(day)[0]; sel = home || (t ? t.id : sel || best.id); };   // the chosen place wins on every day
const peakDay = () => { if (!home) return best.i; let k = -1; own(home).days.forEach((d, i) => { if (!isPast(i) && d.score != null && (k < 0 || d.score > own(home).days[k].score)) k = i; }); return k < 0 ? best.i : k; };
const calendar = (site, d, end, ll) => { const z = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''); return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('שקיעה אדומה: ' + site.name) + '&dates=' + z(d.official - 15 * MIN) + '/' + z(end) + '&location=' + ll + '&details=' + encodeURIComponent(`סיכוי ${whole(d.score)} לשמיים אדומים, בין ${hm(d.redFrom)} ל־${hm(end)}. כדאי לבדוק את התחזית שוב באותו יום.`); };
function drawWeek() {
  const p = peakDay(), d = home ? own(home).days[p] : best.d, at = day === p && (home || sel === best.id);
  $('weekhead').hidden = false; $('weekTitle').textContent = home ? 'השבוע: ' + byId.get(home).name : 'השבוע: הכי טוב בארץ';
  $('peak').disabled = at;
  $('peak').textContent = d.score < LOW ? 'סיכוי נמוך כל השבוע' : at ? 'זה שיא השבוע' : `לשיא: ${wd(noon(data.days[p]))}`;
  // Worth a drive? A viewpoint within 40 km that is clearly better that evening, or an open spot when home is a town.
  const box = $('trip'), here = home && own(home).days[day]; let t = null, better = false;
  if (here && here.score != null && !isPast(day)) {
    const near = ranked(day).map(s => ({ s, d: s.days[day], km: km(byId.get(home), byId.get(s.id)) })).filter(x => x.s.id !== home && x.km <= 40 && x.d.score >= LOW);
    t = near.filter(x => x.d.score >= SOME && x.d.score >= here.score + 8).sort((a, b) => b.d.score - b.km * .3 - a.d.score + a.km * .3)[0]; better = !!t;
    if (!t && byId.get(home).kind === 'יישוב') t = near.filter(x => x.km <= 25 && x.d.score >= here.score - 5).sort((a, b) => a.km - b.km)[0];
  }
  box.hidden = !t && !back;
  const row = (score, title, sub, id, label) => `<span class="chip" style="--sky:${patch(score)}">${big(score)}</span><p><strong>${title}</strong><small>${sub}</small></p><button type="button" data-id="${id}">${label}</button>`;
  if (back) { const b = own(back).days[day]; box.innerHTML = row(b.score || 0, esc(byId.get(back).name), 'המיקום הקודם שלך', back, 'חזרה'); }
  else if (t) box.innerHTML = row(t.d.score, esc(byId.get(t.s.id).name), `${better ? 'שווה לנסוע' : 'נקודת תצפית קרובה'} · ${Math.max(1, Math.round(t.km))} ק״מ בקו אווירי`, t.s.id, 'הצגה');
}
$('peak').onclick = () => { day = peakDay(); follow(); draw(); $('days').children[day].focus({ preventScroll: true }); };
$('trip').onclick = e => { const b = e.target.closest('button'); if (!b) return; const was = back ? null : home; pick(b.dataset.id, true); back = was; draw(); };

// Place picker: one list, filtered while typing, with each place's chance on its best evening.
const plain = s => s.replace(/["'״׳־-]/g, ' ').replace(/\s+/g, ' ').trim();
function choices() {
  const q = plain($('find').value), hit = s => !q || plain(s.name).includes(q) || plain(s.region || '').startsWith(q);
  const row = s => { let k = null; own(s.id).days.forEach((d, i) => { if (!isPast(i) && d.score != null && (!k || d.score > k.score)) k = d; }); return `<button type="button" data-id="${s.id}" aria-current="${s.id === home}"><span>${esc(s.name)}</span><small>${!k ? '' : k.score < LOW ? 'סיכוי נמוך השבוע' : `${whole(k.score)} ב${esc(wd(noon(k.date)))}`}</small></button>`; };
  const az = l => [...l].sort((a, b) => plain(a.name).startsWith(q) === plain(b.name).startsWith(q) ? a.name.localeCompare(b.name, 'he') : plain(a.name).startsWith(q) ? -1 : 1).map(row).join('');
  const group = (n, l) => l.length ? `<h3>${n}</h3>${az(l)}` : '';
  const towns = SITES.filter(s => s.kind === 'יישוב' && hit(s)), views = VIEWS.filter(hit);
  $('choices').innerHTML = (q ? '' : `<button type="button" data-id="" aria-current="${!home}"><span>כל הארץ</span><small>המקום הכי טוב בכל יום</small></button>` + group('המקומות שלי', SITES.filter(s => mine.has(s.id))))
    + group('יישובים', towns) + group('נקודות תצפית', views) + (towns.length + views.length ? '' : '<p class="none">המקום לא ברשימה. נסו יישוב גדול קרוב.</p>');
}
$('spot').onclick = () => { if (!data) return; $('find').value = ''; choices(); $('picker').showModal(); $('choices').scrollTop = 0; (phone.matches ? $('pickClose') : $('find')).focus(); };
$('pickClose').onclick = () => $('picker').close();
$('picker').onclick = e => { if (e.target === $('picker')) $('picker').close(); };
$('find').oninput = () => { choices(); $('choices').scrollTop = 0; };
$('find').onkeydown = e => { if (e.key === 'Enter' && $('find').value.trim()) { e.preventDefault(); $('choices').querySelector('button')?.click(); } };
$('choices').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; $('picker').close();
  if (b.dataset.id) return pick(b.dataset.id, true);
  home = back = null; remember(); day = peakDay(); follow(); draw();
};
$('more').onclick = () => { full = !full; draw(); };
$('list').onclick = $('mine').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.id, true); };

/* ---------- Reports: was it really red? ---------- */
// One document per person, place and evening, with the forecast that evening had, so the formula can be tuned against it.
let recent = {}, reports = new Map(), rep = { db: null, uid: null, state: 'wait' }, saving = null, failed = '';
$('where').innerHTML = [['נקודות תצפית', VIEWS], ['יישובים', SITES.filter(s => s.kind === 'יישוב')]].map(([n, l]) => `<optgroup label="${n}">${[...l].sort((a, b) => a.name.localeCompare(b.name, 'he')).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
let repAt = null; const at = () => repAt || sel;       // reporting from elsewhere does not change the chosen place
$('where').onchange = e => { repAt = e.target.value; failed = ''; drawReport(); };
function evenings() {                                   // evenings that can be reported at the chosen place, newest first
  const out = new Map(), rec = own(at());
  for (const [date, r] of Object.entries(recent)) if (r.sites[at()]) out.set(date, { date, made: r.made, d: r.sites[at()] });
  for (const d of rec.days) if (d.score != null && !out.has(d.date)) out.set(d.date, { date: d.date, made: data.made, d });
  return [...out.values()].filter(e => e.d.redMid < Date.now()).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 3);
}
const keyOf = date => date + '_' + at();
function drawReport() {
  if (!data) return;
  const list = evenings(), today = M.localDate(Date.now()), yest = M.localDate(Date.now() - 864e5), on = rep.state === 'on';
  const t = own(at()).days.find(d => d.date === today);
  $('report').hidden = rep.state === 'off'; $('where').value = at();
  $('repPlace').hidden = !list.length;
  $('repHint').textContent = list.length ? 'הדיווח שלכם הוא הבדיקה של התחזית בישראל.' : t ? `הערב, מ־${hm(t.redMid)}, אפשר לדווח כאן.` : 'אפשר לדווח כאן אחרי השקיעה.';
  $('report').classList.toggle('wait', !list.length);
  const html = list.map(({ date, d }) => {
    const r = reports.get(keyOf(date)), name = date === today ? 'הערב' : date === yest ? 'אתמול' : wd(noon(date)), busy = !on || saving;
    const b = (red, text) => `<button type="button" data-date="${date}" data-red="${red}" aria-pressed="${!!r && +r.red === red}"${busy ? ' disabled' : ''}>${text}</button>`;
    return `<li><b>${esc(name)}, ${dm(noon(date))}</b><div role="group" aria-label="${esc(name)}">${b(1, 'היה אדום')}${b(0, 'לא היה')}</div>${r && saving !== keyOf(date) ? `<small>נשמר. הסיכוי שנתנו: ${whole(d.score)}. לחיצה נוספת מבטלת.</small>` : ''}</li>`;
  }).join('');
  const had = document.activeElement, k = $('evenings').contains(had) && `[data-date="${had.dataset.date}"][data-red="${had.dataset.red}"]`;
  if ($('evenings')._html !== html) { $('evenings').innerHTML = $('evenings')._html = html; if (k) $('evenings').querySelector(k)?.focus({ preventScroll: true }); }
  $('repMsg').className = failed || rep.state === 'lost' ? 'warn' : '';
  $('repMsg').textContent = failed || (saving ? 'שומר…' : rep.state === 'lost' ? 'אי אפשר לשמור דיווחים כרגע. נסו לפתוח את הדף מחדש.' : list.length && !on ? 'מתחבר…' : tally());
}
function tally() {
  const l = [...reports.values()].filter(r => r.forecast && r.forecast.score != null), hi = l.filter(r => r.forecast.score >= SOME), lo = l.filter(r => r.forecast.score < SOME), red = x => x.filter(r => r.red).length;
  if (l.length < 5) return reports.size ? reports.size === 1 ? 'דיווח אחד שלך נשמר עד עכשיו.' : `${reports.size} דיווחים שלך נשמרו עד עכשיו.` : '';
  return `${l.length} דיווחים שלך.${hi.length ? ` כשנתנו 20% ומעלה היה אדום ${red(hi)} מתוך ${hi.length}.` : ''}${lo.length ? ` כשנתנו פחות מזה, ${red(lo)} מתוך ${lo.length}.` : ''}`;
}
$('evenings').onclick = async e => {
  const b = e.target.closest('button'); if (!b || saving || rep.state !== 'on') return;
  const ev = evenings().find(x => x.date === b.dataset.date); if (!ev) return;
  const key = keyOf(ev.date), red = b.dataset.red === '1', was = reports.get(key), undo = was && was.red === red, site = at(), date = ev.date;
  const focus = `[data-date="${date}"][data-red="${b.dataset.red}"]`, { score, aod, path, models } = ev.d;
  const body = { date, site, red, by: rep.uid, at: Date.now(), forecast: { made: ev.made, score, aod: aod ?? null, path: path.flat(), models: models.map(({ id, score, low, mid, high }) => ({ id, score, low, mid, high })) } };
  saving = key; failed = ''; undo ? reports.delete(key) : reports.set(key, body); drawReport();
  try { const ref = rep.db.doc(`reports/${key}_${rep.uid}`); await (undo ? ref.delete() : ref.set(body)); }
  catch (err) {
    was ? reports.set(key, was) : reports.delete(key);
    failed = err && err.code === 'invalid_argument' ? 'אין לך הרשאה לשמור דיווחים בדף הזה.' : 'הדיווח לא נשמר. נסו שוב.';
  }
  saving = null; drawReport(); if (at() === site) $('evenings').querySelector(focus)?.focus({ preventScroll: true });
};
// The chosen place and saved places follow the person between devices.
let prefs = null, saveChain = Promise.resolve();
function keep() { if (prefs) { const body = { home, mine: [...mine] }; saveChain = saveChain.then(() => prefs.set(body)).catch(() => {}); } }
async function restore(db, uid) {
  try {
    const ref = db.doc(`data/users/${uid}/prefs`), p = (await ref.get()).data(); prefs = ref;
    if (touched || !p) { if (home || mine.size) keep(); return; }
    mine.clear(); for (const id of Array.isArray(p.mine) ? p.mine : []) if (byId.has(id)) mine.add(id);
    const h = byId.has(p.home) ? p.home : null, moved = h !== home; home = h;
    store.set('red-sunset-home', home); store.set('red-sunset-mine', [...mine]);
    if (data) { if (moved) { day = peakDay(); follow(); } draw(); }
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
      reports = new Map(s.docs.map(x => x.data()).filter(r => r && byId.has(r.site) && typeof r.red === 'boolean').map(r => [r.date + '_' + r.site, r]));
      if (!s.metadata.fromCache && rep.state !== 'on') { rep.state = 'on'; failed = ''; }
      drawReport();
    }, () => { rep.state = 'lost'; drawReport(); });
    setTimeout(() => { if (rep.state === 'wait') { failed = 'החיבור איטי מהרגיל. הכפתורים ייפתחו כשיתחבר.'; drawReport(); } }, 10e3);
  } catch { rep.state = 'off'; drawReport(); }
}
fetch('recent.json').then(r => r.ok ? r.json() : {}).then(r => { recent = r; drawReport(); }).catch(() => {});
connect();
setInterval(() => { if (!document.hidden && data) { drawReport(); drawHero(); } }, 60e3);   // the countdown moves and the buttons open by themselves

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
  if (data && data.made === res.made) return true;     // same forecast: keep the day and place being viewed
  // Drop days that are over, so an old copy never offers a past date as a forecast.
  const from = res.days.findIndex(d => d >= M.localDate(Date.now()));
  if (from < 0) return false;
  if (from) res = { ...res, days: res.days.slice(from), sites: res.sites.map(s => ({ ...s, days: s.days.slice(from) })) };
  const kept = data && data.days[day], keptSel = sel;
  data = res;
  best = null;
  data.days.forEach((_, i) => { if (isPast(i)) return; const t = ranked(i)[0]; if (t && (!best || t.days[i].score > best.d.score)) best = { i, id: t.id, d: t.days[i] }; });
  if (!best) return false;
  if (kept && data.days.includes(kept)) { day = data.days.indexOf(kept); sel = keptSel; } else { day = peakDay(); follow(); }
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
    + li(true, 'שעות שקיעה: חישוב אסטרונומי לפי NOAA' + (s.sunsetGap != null ? `. הפער הגדול ביותר מול Open‑Meteo: ${s.sunsetGap < 1 ? 'פחות מדקה' : s.sunsetGap.toFixed(1) + ' דקות'}` : ''));
  draw(); return true;
}
const stamp = t => `${wd(t)} ${dm(t)} בשעה ${hm(t)}`;
async function load() {
  let old = null; try { old = JSON.parse(localStorage.getItem(CACHE)); } catch {}
  if (old && Date.now() - old.made < FRESH && show(old, 'עודכן ' + stamp(old.made))) return;
  try {
    const now = Date.now(), res = M.build(SITES, await M.fetchAll(SITES, now), now);
    if (!res.sources.models.length) throw new Error('no models');
    if (!show(res, 'נתונים חיים, עודכן ' + stamp(now))) throw new Error('nothing to show');
    try { localStorage.setItem(CACHE, JSON.stringify(res)); } catch {}
    return;
  } catch (e) { console.warn('live fetch failed:', e.message); }
  if (old && show(old, 'אין חיבור למקורות. מוצגת תחזית שנשמרה ' + stamp(old.made), true)) return;
  try {
    const r = await fetch('snapshot.json'); if (!r.ok) throw 0;
    const s = await r.json(); if (show(s, 'עודכן ' + stamp(s.made) + ', מתעדכן אוטומטית כל יום', Date.now() - s.made > 30 * 3600e3)) return;
  } catch {}
  if (data) return;
  $('status').className = 'warn'; $('status').textContent = 'לא הצלחתי להגיע למקורות התחזית.';
  $('verdict').textContent = 'אין כרגע תחזית'; $('when').innerHTML = 'בדקו את החיבור לאינטרנט. <button type="button" id="again" style="text-decoration:underline;min-height:44px">לנסות שוב</button>';
  $('again').onclick = () => { $('when').textContent = 'טוען תחזיות…'; load(); };
}
load();
setInterval(() => { if (!document.hidden && data && Date.now() - data.made > FRESH) load(); }, 5 * 60e3);
}
