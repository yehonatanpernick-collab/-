{
const M = window.SunsetModel, SITES = window.SITES, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const VIEWS = SITES.filter(s => s.kind !== 'יישוב');
const byId = new Map(SITES.map(s => [s.id, s]));
const CACHE = 'red-sunset-v2', FRESH = 60 * 60e3;
const fmt = o => { const f = new Intl.DateTimeFormat('he-IL', { timeZone: M.TZ, ...o }); return t => f.format(t); };
const hm = fmt({ hour: '2-digit', minute: '2-digit' }), wd = fmt({ weekday: 'long' }), wdShort = fmt({ weekday: 'short' }), dm = fmt({ day: 'numeric', month: 'numeric' });
const noon = d => Date.parse(d + 'T10:00:00Z');
const pct = v => v == null ? '—' : Math.round(v * 100) + '%';

const GOOD = 40, SOME = 20;     // index levels: worth going out / a touch of colour
const STOPS = [[0, [84, 76, 86]], [20, [112, 66, 72]], [40, [150, 42, 46]], [65, [206, 42, 36]], [85, [240, 58, 36]], [100, [255, 96, 48]]];
const mix = (st, v) => {
  if (v <= st[0][0]) return st[0][1];
  for (let i = 1; i < st.length; i++) if (v <= st[i][0]) { const [a, p] = st[i - 1], [b, q] = st[i], f = (v - a) / (b - a); return p.map((x, k) => Math.round(x + (q[k] - x) * f)); }
  return st[st.length - 1][1];
};
const color = v => `rgb(${mix(STOPS, v)})`;
// A small dusk sky whose warmth follows the index: used for days and list rows.
const patch = v => { const t = mix([[0, [44, 48, 72]], [40, [70, 36, 62]], [100, [96, 26, 52]]], v), m = mix([[0, [84, 80, 100]], [30, [132, 66, 78]], [60, [206, 48, 44]], [100, [250, 62, 36]]], v), b = mix([[0, [142, 122, 118]], [30, [186, 116, 88]], [60, [240, 112, 56]], [100, [255, 160, 76]]], v); return `linear-gradient(rgb(${t}),rgb(${m}) 62%,rgb(${b}))`; };
const grade = v => v >= 65 ? 'תנאים לאדום חזק' : v >= GOOD ? 'תנאים טובים לאדום' : v >= SOME ? 'אולי קצת צבע' : 'לא צפוי אדום';
const sure = c => c >= 70 ? 'גבוהה' : c >= 45 ? 'בינונית' : 'נמוכה';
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
  score: { name: 'אדום', ramp: [[0, [40, 14, 20, 0]], [15, [80, 18, 26, 50]], [40, [120, 16, 24, 110]], [60, [165, 20, 20, 150]], [75, [215, 32, 16, 190]], [88, [250, 64, 18, 225]], [100, [255, 120, 40, 240]]], v: d => d.score, lo: 'אין', hi: 'חזק' },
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
const ranked = i => data.sites.filter(s => byId.get(s.id).kind !== 'יישוב' && s.days[i].score != null).sort((a, b) => Math.round(b.days[i].score) - Math.round(a.days[i].score) || b.days[i].conf - a.days[i].conf);

// Best places keep their number; anything a better place would cover becomes a dot.
function drawPins() {
  if (!data) return;
  const order = ranked(day), taken = [], named = [];
  if (sel && byId.get(sel).kind === 'יישוב') order.push(data.sites.find(s => s.id === sel));
  if (sel) order.sort((a, b) => (b.id === sel) - (a.id === sel));
  for (const s of data.sites) if (!order.includes(s) || dayOf(s).score == null) { pins.get(s.id).setOpacity(0); pins.get(s.id).unbindTooltip(); }
  const spots = order.filter(s => dayOf(s).score != null).map(s => {
    const site = byId.get(s.id), p = map.latLngToContainerPoint([site.lat, site.lon]);
    const big = !taken.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 33); if (big) taken.push(p);
    return { s, site, p, big };
  });
  spots.forEach(({ s, site, p, big }, i) => {
    const d = dayOf(s);
    const on = s.id === sel, pin = pins.get(s.id), W = map.getSize().x;
    pin.setIcon(L.divIcon({ className: '', iconSize: [36, 36], html: `<div class="pin${big ? '' : ' small'}${on ? ' on' : ''}" style="--c:${color(d.score)}"><b>${Math.round(d.score)}</b></div>` }));
    pin.setOpacity(1).setZIndexOffset(on ? 2000 : big ? 1000 - i : -i);
    pin.unbindTooltip();
    const side0 = site.lon < 35.05 ? -1 : 1, room = side0 < 0 ? p.x : W - p.x, side = room < site.name.length * 8 + 30 ? -side0 : side0;
    const free = !taken.some(q => q !== p && Math.abs(q.y - p.y) < 25 && (q.x - p.x) * side > 0 && Math.abs(q.x - p.x) < 130);
    const label = big && (on || free && d.score >= GOOD && named.length < 4) && !named.some(q => Math.abs(q.y - p.y) < 24 && Math.abs(q.x - p.x) < 170);
    if (label) named.push(p);
    pin.bindTooltip(esc(site.name), { permanent: label, direction: side < 0 ? 'left' : 'right', offset: [side * 18, 0], className: label ? 'name' : '' });
  });
}
map.on('zoomend', drawPins);
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

/* ---------- The evening sky, with a time slider ---------- */
const MIN = 60e3; let scene = null, frame = 0, timer = 0;
function setTime(t) {
  const { site, d } = scene; scene.t = t; $('time').value = t; $('clock').textContent = hm(t); $('time').setAttribute('aria-valuetext', hm(t));
  if (scene.P && !frame) frame = requestAnimationFrame(() => { frame = 0; if (scene.P) Sky.paint($('sky'), scene.P, M.sun(scene.t, scene.site.lat, scene.site.lon)); });
}
function stop() { clearInterval(timer); timer = 0; icon(); }
const icon = () => { $('play').firstElementChild.firstElementChild.setAttribute('d', timer ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', timer ? 'עצירה' : 'הפעלת הערב'); };
function openSky(site, d, end) {
  if (scene && scene.site === site && scene.d === d) return;
  stop(); const me = scene = { site, d, P: null };
  setTimeout(() => { if (scene !== me) return; me.P = Sky.prepare(site, d, M.horizonAt); setTime(me.t); }, 16);   // let the tap show first
  const r = t => Math.round(t / MIN) * MIN, a = r(d.official) - 14 * MIN, b = r(d.redHigh) + 8 * MIN, el = $('time'), at = t => (t - a) / (b - a);
  el.min = a; el.max = b; el.step = MIN; $('timebar').hidden = false;
  $('redzone').hidden = d.score < SOME;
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
function why(d) {
  const r = [], c = 1 - (1 - d.high) * (1 - d.mid);
  if (c < .1) r.push(d.low > .4 ? 'יש רק עננים נמוכים, והם נשארים אפורים' : 'אין עננים שייצבעו, ולכן השמיים לא יאדימו');
  else if (d.light < .55) r.push('יש עננים, אבל עננים רחוקים במערב חוסמים את האור אליהם');
  else if (d.low > .5) r.push('עננים נמוכים יסתירו את הצבע');
  else if (c > .92 && d.score < GOOD) r.push('שכבת עננים עבה מדי');
  else if (d.score >= SOME) r.push((d.highShare > .5 ? 'עננים גבוהים' : 'עננים בינוניים') + ' בכמות טובה, והדרך של האור אליהם ' + (d.light > .8 ? 'פנויה' : 'פנויה חלקית'));
  else r.push('מעט עננים מתאימים');
  if (d.rain > .2) r.push('צפוי גשם');
  if (d.aod > .5) r.push('אובך מעמעם את הצבע');
  return r.slice(0, 2).join('. ');
}
function drawDetail() {
  const box = $('detail'), rec = data.sites.find(s => s.id === sel), d = rec && dayOf(rec); box.hidden = !d || d.score == null; if (box.hidden) return;
  const site = byId.get(sel), town = site.kind === 'יישוב', end = d.highShare > .5 ? d.redHigh : d.redMid, ll = site.lat.toFixed(4) + ',' + site.lon.toFixed(4), yes = d.models.filter(m => m.score >= GOOD).length, n = d.models.length;
  openSky(site, d, end);
  $('place').textContent = site.name;
  $('when').textContent = `${wd(noon(d.date))}, ${d.score >= SOME ? hm(d.redFrom) + '–' + hm(end) : 'שקיעה ב־' + hm(d.official)}`;
  $('score').hidden = false; $('score').className = d.score >= GOOD ? '' : 'dim'; $('score').firstElementChild.textContent = Math.round(d.score);
  $('spot').hidden = false; $('spot').lastElementChild.textContent = home ? site.name : 'בחירת מיקום'; $('spot').setAttribute('aria-label', home ? 'המיקום שלי: ' + site.name + '. החלפה' : 'בחירת מיקום');
  $('star').hidden = false; $('star').setAttribute('aria-pressed', mine.has(sel)); $('star').lastElementChild.textContent = mine.has(sel) ? 'שמור' : 'שמירה';
  const open = box.querySelector('details')?.open;
  box.innerHTML = `<div><p class="why"><b>${grade(d.score)}.</b> ${why(d)}.</p>
  <div class="agree"><span aria-hidden="true">${[...d.models].sort((a, b) => b.score - a.score).map(m => `<i style="--c:${color(m.score)}"></i>`).join('')}</span>${yes === n ? `כל ${n} המקורות רואים תנאים טובים` : yes ? `${yes} מתוך ${n} מקורות רואים תנאים טובים` : `אף מקור מתוך ${n} לא רואה תנאים טובים`}, ודאות ${sure(d.conf)}</div></div>
  <dl><div><dt>שקיעה</dt><dd>${hm(d.official)}</dd></div>
  <div><dt>לאן להסתכל</dt><dd>${Math.round(d.az)}°<small>${dirName(d.az)}</small></dd></div>
  <div><dt>האופק</dt><dd>${town ? '—<small>תלוי בנקודה</small>' : d.sea ? 'ים פתוח' : d.horizon > 1 ? `הרים<small>עד ${d.horizon.toFixed(1)}°</small>` : 'פתוח<small>יבשה</small>'}</dd></div></dl>
  <div${home ? ' hidden' : ''}><h3>השבוע כאן</h3><div class="week">${rec.days.map((x, i) => `<button type="button" data-i="${i}" aria-current="${i === day}" aria-label="${esc(wd(noon(x.date)))}, מדד ${x.score == null ? 'לא ידוע' : Math.round(x.score)}"><i style="height:${x.score == null ? 0 : Math.max(4, x.score * .56)}px;background:${patch(x.score || 0)}"></i>${x.score == null ? '—' : Math.round(x.score)}<small>${esc(wdShort(noon(x.date)).replace('יום ', ''))}</small></button>`).join('')}</div></div>
  <div class="go"><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener">ניווט ב־Waze</a><a href="https://www.google.com/maps/search/?api=1&query=${ll}" target="_blank" rel="noopener">Google Maps</a>${d.score >= SOME && d.redFrom > Date.now() ? `<a href="${esc(calendar(site, d, end, ll))}" target="_blank" rel="noopener">ליומן</a>` : ''}</div>
  <details${open ? ' open' : ''}><summary>עננים, אובך ומה כל מודל חושב</summary><div class="two"><div>${bar('עננים גבוהים', d.high, pct(d.high))}${bar('עננים בינוניים', d.mid, pct(d.mid))}${bar('עננים נמוכים', d.low, pct(d.low))}${bar('דרך האור פנויה', d.light, pct(d.light), 'var(--gold)')}
  <div class="bar"><span>אובך (AOD)</span><span></span><span>${d.aod == null ? '—' : d.aod.toFixed(2)}</span></div></div>
  <div>${d.models.map(m => bar(esc(m.name), m.score / 100, Math.round(m.score), color(Math.max(35, m.score)))).join('')}</div></div></details>`;
  box.querySelector('.week').onclick = e => { const b = e.target.closest('button'); if (b) { day = +b.dataset.i; draw(); $('detail').querySelector(`.week [data-i="${day}"]`).focus({ preventScroll: true }); } };
}
$('star').onclick = () => { mine.has(sel) ? mine.delete(sel) : mine.add(sel); remember(); draw(); };
const isPast = i => { const s = data.sites[0].days[i]; return s.redHigh < Date.now(); };
function draw() {
  $('days').innerHTML = data.days.map((d, i) => {
    const own = home && data.sites.find(s => s.id === home), t = own ? own.days[i].score != null && own : ranked(i)[0], past = isPast(i), v = t && t.days[i].score;
    return `<button type="button" data-i="${i}" class="${past ? 'past' : ''}" aria-pressed="${i === day}" style="--sky:${patch(t && !past ? v : 0)}">${d === M.localDate(Date.now()) ? 'היום' : esc(wdShort(noon(d)).replace('יום ', ''))}<small>${dm(noon(d))}</small><b>${past ? 'עברה' : t ? Math.round(v) : '—'}</b></button>`;
  }).join('');
  const name = wd(noon(data.days[day])) + ', ' + dm(noon(data.days[day]));
  const item = s => { const d = dayOf(s), x = byId.get(s.id); return d.score == null ? '' : `<li><button type="button" data-id="${s.id}" aria-current="${s.id === sel}"><span class="chip" style="--sky:${patch(d.score)}">${Math.round(d.score)}</span><span><strong>${esc(x.name)}</strong><small>${esc(x.region === 'יישוב' ? grade(d.score) : (home && home !== s.id ? Math.round(km(byId.get(home), x)) + ' ק״מ ממך' : x.region) + ' · ודאות ' + sure(d.conf))}</small></span><time>${d.score >= SOME ? '<small>מ־</small>' + hm(d.redFrom) : ''}</time></button></li>`; };
  const all = ranked(day), good = all.filter(s => dayOf(s).score >= SOME);
  const near = home ? good.filter(s => km(byId.get(home), byId.get(s.id)) <= 50) : [], local = near.length && !full, red = local ? near : good;
  $('mineBox').hidden = !mine.size; $('mine').innerHTML = [...mine].map(id => item(data.sites.find(s => s.id === id))).join('');
  $('listTitle').hidden = false; $('listTitle').textContent = local ? 'קרוב אליך, ' + name : red.length ? 'איפה לצפות ב' + name : name;
  $('list').innerHTML = (full ? red : red.slice(0, 6)).map(item).join('') || `<li class="none">${all.length ? 'לא צפויה שקיעה אדומה באף נקודה ביום הזה.' : 'אין תחזית ליום הזה.'}</li>`;
  $('more').hidden = !full && good.length <= Math.min(6, red.length); $('more').textContent = full ? 'הצגת פחות' : local ? `כל הארץ, ${good.length} מקומות` : `עוד ${good.length - 6} מקומות`;
  drawField(); drawDetail(); drawWeek(); drawPins(); drawReport();
}
function pick(id, scroll) {
  home = sel = id; back = repAt = null; remember(); draw();
  if (scroll) $('hero').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
$('days').onclick = e => { const b = e.target.closest('button'); if (!b) return; day = +b.dataset.i; follow(); draw(); $('days').children[day].focus(); };

/* ---------- My place ---------- */
const own = id => data.sites.find(s => s.id === id);
const follow = () => { const t = ranked(day)[0]; sel = home || (t ? t.id : sel || best.id); };   // the chosen place wins on every day
const peakDay = () => { if (!home) return best.i; let k = -1; own(home).days.forEach((d, i) => { if (!isPast(i) && d.score != null && (k < 0 || d.rank > own(home).days[k].rank)) k = i; }); return k < 0 ? best.i : k; };
const calendar = (site, d, end, ll) => { const z = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''); return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('שקיעה אדומה: ' + site.name) + '&dates=' + z(d.official - 15 * MIN) + '/' + z(end) + '&location=' + ll + '&details=' + encodeURIComponent(`האדום צפוי ${hm(d.redFrom)}–${hm(end)}, מדד ${Math.round(d.score)}. כדאי לבדוק את התחזית שוב באותו יום.`); };
function drawWeek() {
  const p = peakDay(), d = home ? own(home).days[p] : best.d, at = day === p && (home || sel === best.id);
  $('weekhead').hidden = false; $('weekTitle').textContent = home ? 'השבוע: ' + byId.get(home).name : 'השבוע: הכי טוב בארץ';
  $('peak').disabled = at;
  $('peak').textContent = d.score < SOME ? 'לא צפוי אדום השבוע' : at ? 'זה שיא השבוע' : `לשיא: ${wd(noon(data.days[p]))}`;
  // Worth a drive? A viewpoint within 40 km that is clearly better that evening, or an open spot when home is a town.
  const box = $('trip'), here = home && own(home).days[day]; let t = null, better = false;
  if (here && here.score != null && !isPast(day)) {
    const near = ranked(day).map(s => ({ s, d: s.days[day], km: km(byId.get(home), byId.get(s.id)) })).filter(x => x.s.id !== home && x.km <= 40 && x.d.score >= GOOD);
    t = near.filter(x => x.d.score >= here.score + 12).sort((a, b) => b.d.score - b.km * .5 - a.d.score + a.km * .5)[0]; better = !!t;
    if (!t && byId.get(home).kind === 'יישוב') t = near.filter(x => x.km <= 25 && x.d.score >= here.score - 8).sort((a, b) => a.km - b.km)[0];
  }
  box.hidden = !t && !back;
  const row = (score, title, sub, id, label) => `<span class="chip" style="--sky:${patch(score)}">${Math.round(score)}</span><p><strong>${title}</strong><small>${sub}</small></p><button type="button" data-id="${id}">${label}</button>`;
  if (back) { const b = own(back).days[day]; box.innerHTML = row(b.score || 0, esc(byId.get(back).name), 'המיקום הקודם שלך', back, 'חזרה'); }
  else if (t) box.innerHTML = row(t.d.score, esc(byId.get(t.s.id).name), `${better ? 'שווה לנסוע' : 'נקודת תצפית קרובה'} · ${Math.max(1, Math.round(t.km))} ק״מ בקו אווירי`, t.s.id, 'הצגה');
}
$('peak').onclick = () => { day = peakDay(); follow(); draw(); $('days').children[day].focus({ preventScroll: true }); };
$('trip').onclick = e => { const b = e.target.closest('button'); if (!b) return; const was = back ? null : home; pick(b.dataset.id, true); back = was; draw(); };

// Place picker: one list, filtered while typing, with each place's index on its best evening.
const plain = s => s.replace(/["'״׳־-]/g, ' ').replace(/\s+/g, ' ').trim();
function choices() {
  const q = plain($('find').value), hit = s => !q || plain(s.name).includes(q) || plain(s.region || '').startsWith(q);
  const row = s => { let k = null; own(s.id).days.forEach((d, i) => { if (!isPast(i) && d.score != null && (!k || d.score > k.score)) k = d; }); return `<button type="button" data-id="${s.id}" aria-current="${s.id === home}"><span>${esc(s.name)}</span><small>${!k ? '' : k.score < SOME ? 'בלי אדום השבוע' : `${Math.round(k.score)} ביום ${esc(wd(noon(k.date)).replace('יום ', ''))}`}</small></button>`; };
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
// One document per person, place and evening, with the forecast that evening had, so the index can be tuned against it.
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
  $('repHint').textContent = list.length ? 'הדיווח עוזר לכוון את התחזית.' : t ? `הערב, החל מ־${hm(t.redMid)}, אפשר יהיה לדווח כאן אם השמיים באמת האדימו.` : 'אחרי השקיעה אפשר יהיה לדווח כאן אם השמיים באמת האדימו.';
  const html = list.map(({ date, d }) => {
    const r = reports.get(keyOf(date)), name = date === today ? 'הערב' : date === yest ? 'אתמול' : wd(noon(date)), busy = !on || saving;
    const b = (red, text) => `<button type="button" data-date="${date}" data-red="${red}" aria-pressed="${!!r && +r.red === red}"${busy ? ' disabled' : ''}>${text}</button>`;
    return `<li><b>${esc(name)}, ${dm(noon(date))}</b><div role="group" aria-label="${esc(name)}">${b(1, 'היה אדום')}${b(0, 'לא היה אדום')}</div>${r && saving !== keyOf(date) ? `<small>נשמר. המדד שחזינו: ${Math.round(d.score)}. לחיצה נוספת מבטלת.</small>` : ''}</li>`;
  }).join('');
  const had = document.activeElement, k = $('evenings').contains(had) && `[data-date="${had.dataset.date}"][data-red="${had.dataset.red}"]`;
  if ($('evenings')._html !== html) { $('evenings').innerHTML = $('evenings')._html = html; if (k) $('evenings').querySelector(k)?.focus({ preventScroll: true }); }
  $('repMsg').className = failed || rep.state === 'lost' ? 'warn' : '';
  $('repMsg').textContent = failed || (saving ? 'שומר…' : rep.state === 'lost' ? 'אי אפשר לשמור דיווחים כרגע. נסו לפתוח את הדף מחדש.' : list.length && !on ? 'מתחבר…' : reports.size ? reports.size === 1 ? 'דיווח אחד שלך נשמר עד עכשיו.' : `${reports.size} דיווחים שלך נשמרו עד עכשיו.` : '');
}
$('evenings').onclick = async e => {
  const b = e.target.closest('button'); if (!b || saving || rep.state !== 'on') return;
  const ev = evenings().find(x => x.date === b.dataset.date); if (!ev) return;
  const key = keyOf(ev.date), red = b.dataset.red === '1', was = reports.get(key), undo = was && was.red === red, site = at(), date = ev.date;
  const focus = `[data-date="${date}"][data-red="${b.dataset.red}"]`, { score, conf, aod, models } = ev.d;
  const body = { date, site, red, by: rep.uid, at: Date.now(), forecast: { made: ev.made, score, conf, aod: aod ?? null, models: models.map(({ id, score, light, low, mid, high, rain }) => ({ id, score, light, low, mid, high, rain: rain ?? null })) } };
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
setInterval(() => { if (!document.hidden) drawReport(); }, 60e3);   // the buttons open by themselves after sunset

/* ---------- Loading ---------- */
function show(res, note, warn) {
  if (data && data.made === res.made) return true;     // same forecast: keep the day and place being viewed
  // Drop days that are over, so an old copy never offers a past date as a forecast.
  const from = res.days.findIndex(d => d >= M.localDate(Date.now()));
  if (from < 0) return false;
  if (from) res = { ...res, days: res.days.slice(from), sites: res.sites.map(s => ({ ...s, days: s.days.slice(from) })) };
  const kept = data && data.days[day], keptSel = sel;
  data = res;
  best = null;
  data.days.forEach((_, i) => { if (isPast(i)) return; const t = ranked(i)[0]; if (t && (!best || t.days[i].rank > best.d.rank)) best = { i, id: t.id, d: t.days[i] }; });
  if (!best) return false;
  if (kept && data.days.includes(kept)) { day = data.days.indexOf(kept); sel = keptSel; } else { day = peakDay(); follow(); }
  const single = !res.sources.models.some(m => m !== 'metno');
  if (single) { note += '. מבוסס כרגע על מודל אחד בלבד, בלי הצלבה'; warn = true; }
  else note += '. הצלבה של ' + res.sources.models.length + ' מודלים';
  $('status').textContent = note; $('status').className = warn ? 'warn' : '';
  const s = data.sources, li = (ok, h) => `<li>${h}${ok ? '' : ' <b>(לא התקבל הפעם)</b>'}</li>`, names = M.MODELS.filter(m => s.models.includes(m.id)).map(m => m.name).join(', ');
  $('sources').innerHTML = li(s.models.some(m => m !== 'metno'), `עננים וגשם: ${esc(names || M.MODELS.map(m => m.name).join(', '))}, ${s.direct ? 'ישירות מהשרתים הפתוחים של השירותים המטאורולוגיים' + (s.viaOpenMeteo ? ' ודרך Open‑Meteo' : '') : 'דרך <a href="https://open-meteo.com" target="_blank" rel="noopener">Open‑Meteo</a>'}`)
    + li(s.metno, 'הצלבה: <a href="https://api.met.no" target="_blank" rel="noopener">MET Norway</a>. באזור שלנו הוא נשען על המודל האירופי, ולכן שניהם יחד מקבלים קול אחד')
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
  $('place').textContent = 'אין כרגע תחזית'; $('when').innerHTML = 'בדקו את החיבור לאינטרנט. <button type="button" id="again" style="text-decoration:underline;min-height:44px">לנסות שוב</button>';
  $('again').onclick = () => { $('when').textContent = 'טוען תחזיות…'; load(); };
}
load();
setInterval(() => { if (!document.hidden && data && Date.now() - data.made > FRESH) load(); }, 5 * 60e3);
}
