{
const M = window.SunsetModel, SITES = window.SITES, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const byId = new Map(SITES.map(s => [s.id, s]));
const CACHE = 'sunset-map-v1', FRESH = 60 * 60e3;
const fmt = o => { const f = new Intl.DateTimeFormat('he-IL', { timeZone: M.TZ, ...o }); return t => f.format(t); };
const hm = fmt({ hour: '2-digit', minute: '2-digit' }), wd = fmt({ weekday: 'long' }), wdShort = fmt({ weekday: 'short' }), dm = fmt({ day: 'numeric', month: 'numeric' });
const noon = d => Date.parse(d + 'T10:00:00Z');
const pct = v => v == null ? '—' : Math.round(v * 100) + '%';

const STOPS = [[25, [93, 135, 144]], [45, [185, 130, 120]], [62, [255, 133, 82]], [82, [255, 208, 138]]];
function color(v) {
  if (v <= STOPS[0][0]) return `rgb(${STOPS[0][1]})`;
  for (let i = 1; i < STOPS.length; i++) if (v <= STOPS[i][0]) {
    const [a, p] = STOPS[i - 1], [b, q] = STOPS[i], f = (v - a) / (b - a);
    return `rgb(${p.map((x, k) => Math.round(x + (q[k] - x) * f))})`;
  }
  return `rgb(${STOPS[3][1]})`;
}
const grade = v => v >= 75 ? 'מצוינת' : v >= 58 ? 'טובה' : v >= 40 ? 'בינונית' : 'חלשה';
const sure = c => c >= 70 ? 'גבוהה' : c >= 45 ? 'בינונית' : 'נמוכה';
const dirName = az => az < 247 ? 'מערב, נוטה דרומה' : az < 259 ? 'מערב, מעט דרומה' : az < 281 ? 'מערב' : az < 293 ? 'מערב, מעט צפונה' : 'מערב, נוטה צפונה';

let data = null, day = 0, sel = null;

/* ---------- Map ---------- */
const BOUNDS = [[28.902397228558485, 30.399169921875], [33.950195282757, 38.59771728515625]];
const map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 6, maxZoom: 11, zoomSnap: 0.25, maxBounds: BOUNDS, maxBoundsViscosity: 1 });
L.control.zoom({ position: 'topleft', zoomInTitle: 'הגדלה', zoomOutTitle: 'הקטנה' }).addTo(map);
L.imageOverlay('relief.webp', BOUNDS, { alt: 'תבליט הארץ' }).addTo(map);
map.fitBounds([[29.45, 34.35], [33.4, 35.85]]);
const pins = new Map();
for (const s of SITES) {
  const m = L.marker([s.lat, s.lon], { title: s.name, alt: s.name, opacity: 0, icon: L.divIcon({ className: '' }) }).addTo(map);
  m.on('click', () => pick(s.id, true)); pins.set(s.id, m);
}
const dayOf = s => s.days[day];
const ranked = i => data.sites.filter(s => s.days[i].score != null).sort((a, b) => b.days[i].rank - a.days[i].rank);

// Best places keep their number; anything a better place would cover becomes a dot.
function drawPins() {
  if (!data) return;
  const order = ranked(day), taken = [], named = [];
  if (sel) order.sort((a, b) => (b.id === sel) - (a.id === sel));
  for (const s of data.sites) if (dayOf(s).score == null) pins.get(s.id).setOpacity(0);
  order.forEach((s, i) => {
    const d = dayOf(s), site = byId.get(s.id), p = map.latLngToContainerPoint([site.lat, site.lon]);
    const big = !taken.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 33); if (big) taken.push(p);
    const n = big ? 34 : 14, on = s.id === sel;
    const pin = pins.get(s.id);
    pin.setIcon(L.divIcon({ className: '', iconSize: [n, n], html: `<div class="pin${big ? '' : ' small'}${on ? ' on' : ''}" style="width:${n}px;height:${n}px;background:${color(d.score)}"><span>${Math.round(d.score)}</span></div>` }));
    pin.setOpacity(1).setZIndexOffset(on ? 2000 : big ? 1000 - i : -i);
    pin.unbindTooltip();
    const label = big && (on || named.length < 4) && !named.some(q => Math.abs(q.y - p.y) < 24 && Math.abs(q.x - p.x) < 170);
    if (label) named.push(p);
    pin.bindTooltip(esc(site.name), { permanent: label, direction: site.lon < 35.05 ? 'left' : 'right', offset: [site.lon < 35.05 ? -n / 2 : n / 2, 0], className: label ? 'name' : '' });
  });
}
map.on('zoomend', drawPins);
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

/* ---------- Sky view: real terrain horizon and the sun's real track ---------- */
function sky(site, d) {
  const W = 400, H = 170, a0 = d.az - 16, a1 = d.az + 16, lo = -2.2, hi = 10.5;
  const x = az => (az - a0) / (a1 - a0) * W, y = al => H - (al - lo) / (hi - lo) * H;
  const track = []; let ball = null;
  for (let m = 70; m >= -4; m -= 2) { const p = M.sun(d.seen - m * 60e3, site.lat, site.lon), al = M.apparent(Math.max(p.alt, -3)); track.push([x(p.az), y(al)]); if (m === 10) ball = [x(p.az), y(al)]; }
  let hz = `M0 ${H}`; for (let a = a0; a <= a1 + .01; a += 1) hz += ` L${x(a).toFixed(1)} ${y(M.horizonAt(site, a)).toFixed(1)}`; hz += ` L${W} ${H}Z`;
  const glow = Math.max(0, Math.min(1, d.score / 85)), up = d.high, md = d.mid, lw = d.low;
  // Fixed positions: cloud amount only sets how many of them appear.
  const band = (n, amt, yy, h, w, fill, op) => Array.from({ length: n }, (_, i) => i < Math.round(amt * n) ? `<ellipse cx="${(i * 157 + 40) % 400}" cy="${yy + (i * 37) % 26}" rx="${w + (i * 29) % 40}" ry="${h + i % 3}" fill="${fill}" opacity="${op}"/>` : '').join('');
  const lit = `rgb(${[150 + 105 * glow, 140 - 10 * glow, 135 - 45 * glow].map(Math.round)})`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="איור האופק והמסלול של השמש, עשר דקות לפני שהיא נעלמת">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c4a5a"/><stop offset=".6" stop-color="rgb(${[110 + 90 * glow, 115, 115].map(Math.round)})"/><stop offset="1" stop-color="rgb(${[150 + 105 * glow, 135 + 45 * glow, 125 - 10 * glow].map(Math.round)})"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  ${band(11, up, 14, 2.5, 46, lit, .6)}
  <polyline points="${track.map(p => p.map(v => v.toFixed(1))).join(' ')}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="3 5"/>
  <circle cx="${ball[0]}" cy="${ball[1]}" r="11" fill="#ffe2a6"/>
  ${band(10, md, 52, 6, 38, lit, .7)}${band(9, lw, 104, 11, 48, '#51666d', .85)}
  <path d="${hz}" fill="${d.sea ? '#14505f' : '#1b2a2c'}"/></svg>`;
}

/* ---------- Panels ---------- */
const bar = (name, v, txt, c) => `<div class="bar"><span>${name}</span><i style="--v:${Math.round(v * 100)}%${c ? ';--c:' + c : ''}"></i><span>${txt}</span></div>`;
function why(d) {
  const r = [];
  if (d.low > .5) r.push('עננים נמוכים מכסים את השמיים');
  if (d.light < .55) r.push('עננים רחוקים במערב חוסמים את האור');
  if (d.rain > .2) r.push('צפוי גשם');
  if (d.aod > .5) r.push('אובך או אבק');
  if (d.horizon > 1.5) r.push('הרים מסתירים את השמש לפני השקיעה');
  const c = 1 - (1 - d.high) * (1 - .9 * d.mid);
  if (r.length < 2 && d.low < .4) {
    if (c >= .15 && c <= .8 && d.light > .6) r.push('עננים גבוהים שיכולים להיצבע');
    else if (c < .15) r.push('שמיים כמעט נקיים, פחות צבע אבל השמש נראית היטב');
    else if (c > .8) r.push('שכבת עננים עבה למעלה');
  }
  if (r.length < 2 && d.sea) r.push('השמש יורדת לתוך הים');
  if (!r.length) r.push(d.light < .8 ? 'מעט עננים במערב מחלישים את האור' : 'תנאים סבירים, בלי משהו שבולט');
  return r.slice(0, 2).join('. ');
}
function drawDetail() {
  const box = $('detail'); if (!sel) { box.hidden = true; return; }
  const site = byId.get(sel), d = dayOf(data.sites.find(s => s.id === sel)); if (d.score == null) { box.hidden = true; return; }
  const ll = site.lat.toFixed(4) + ',' + site.lon.toFixed(4), diff = Math.round((d.seen - d.official) / 60000);
  box.hidden = false;
  box.innerHTML = `${sky(site, d)}<div class="in"><h2>${esc(site.name)}</h2>
  <p class="verdict">${esc(wd(noon(d.date)))}: שקיעה ${grade(d.score)}, ציון ${Math.round(d.score)}. ${why(d)}.</p>
  <dl><div><dt>השמש נעלמת כאן</dt><dd>${hm(d.seen)}</dd></div>
  <div><dt>שקיעה רשמית</dt><dd>${hm(d.official)}</dd></div>
  <div><dt>ודאות</dt><dd>${sure(d.conf)}</dd></div>
  <div><dt>לאן להסתכל</dt><dd>${Math.round(d.az)}° <small>${dirName(d.az)}</small></dd></div>
  <div><dt>האופק</dt><dd>${d.sea ? 'ים פתוח' : d.horizon > 1 ? 'הרים, ' + d.horizon.toFixed(1) + '°' : 'יבשה פתוחה'}</dd></div>
  <div><dt>אובך (AOD)</dt><dd>${d.aod == null ? '<small>אין תחזית</small>' : d.aod.toFixed(2) + ` <small>${d.aod < .2 ? 'נקי' : d.aod < .5 ? 'קל' : 'כבד'}</small>`}</dd></div></dl>
  ${Math.abs(diff) >= 3 ? `<p class="verdict">${diff > 0 ? `מהגובה הזה השמש נראית ${diff} דקות אחרי השקיעה הרשמית.` : `ההרים מסתירים את השמש ${-diff} דקות לפני השקיעה הרשמית.`}</p>` : ''}
  <h3>עננים ברגע השקיעה</h3>${bar('גבוהים', d.high, pct(d.high))}${bar('בינוניים', d.mid, pct(d.mid))}${bar('נמוכים', d.low, pct(d.low))}
  <h3>מה כל מודל חושב</h3>${d.models.map(m => bar(esc(m.name), m.score / 100, Math.round(m.score), color(m.score))).join('')}
  <div class="go"><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener">ניווט ב־Waze</a><a href="https://www.google.com/maps/search/?api=1&query=${ll}" target="_blank" rel="noopener">Google Maps</a></div></div>`;
}
const isPast = i => { const s = data.sites[0].days[i]; return s.official + 10 * 60e3 < Date.now(); };
function draw() {
  $('days').innerHTML = data.days.map((d, i) => {
    const t = ranked(i)[0], past = isPast(i), v = t && t.days[i].score;
    return `<button type="button" data-i="${i}" aria-pressed="${i === day}">${d === M.localDate(Date.now()) ? 'היום' : esc(wdShort(noon(d)).replace('יום ', ''))}<small>${dm(noon(d))}</small><b style="color:${t && !past ? color(v) : 'var(--soft)'}">${past ? '<small>עברה</small>' : t ? Math.round(v) : '—'}</b></button>`;
  }).join('');
  const L0 = ranked(day);
  $('listTitle').hidden = false; $('listTitle').textContent = 'הדירוג ל' + wd(noon(data.days[day])).replace(/^יום /, 'יום ') + ', ' + dm(noon(data.days[day]));
  $('list').innerHTML = L0.map(s => { const d = dayOf(s), x = byId.get(s.id);
    return `<li><button type="button" data-id="${s.id}"><span class="badge" style="background:${color(d.score)}">${Math.round(d.score)}</span><span><strong>${esc(x.name)}</strong><small>${esc(x.region)} · ודאות ${sure(d.conf)}</small></span><time>${hm(d.seen)}</time></button></li>`; }).join('') || '<li>אין תחזית ליום הזה.</li>';
  drawDetail(); drawPins();
}
function pick(id, scroll) {
  sel = id; draw();
  if (scroll) $('detail').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
$('days').onclick = e => { const b = e.target.closest('button'); if (!b) return; day = +b.dataset.i; const t = ranked(day)[0]; sel = t ? t.id : null; draw(); $('days').children[day].focus(); };
$('list').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.id, true); };

/* ---------- Loading ---------- */
function show(res, note, warn) {
  // Drop days that are over, so an old copy never offers a past date as a forecast.
  const from = res.days.findIndex(d => d >= M.localDate(Date.now()));
  if (from < 0) return false;
  if (from) res = { ...res, days: res.days.slice(from), sites: res.sites.map(s => ({ ...s, days: s.days.slice(from) })) };
  data = res;
  let best = null;
  data.days.forEach((_, i) => { if (isPast(i)) return; const t = ranked(i)[0]; if (t && (!best || t.days[i].rank > best.d.rank)) best = { i, id: t.id, d: t.days[i] }; });
  if (!best) return false;
  day = best.i; sel = best.id;
  $('headline').textContent = `השקיעה הכי יפה השבוע: ${byId.get(best.id).name}, ${wd(noon(best.d.date))}`;
  $('lead').textContent = `ציון ${Math.round(best.d.score)} מתוך 100. השמש נעלמת ב־${hm(best.d.seen)}, ודאות ${sure(best.d.conf)}.`;
  const single = !res.sources.models.some(m => m !== 'metno');
  if (single) { note += '. מבוסס כרגע על מודל אחד בלבד, בלי הצלבה'; warn = true; }
  $('status').textContent = note; $('status').className = warn ? 'warn' : '';
  const s = data.sources, li = (ok, h) => `<li>${h}${ok ? '' : ' <b>(לא התקבל הפעם)</b>'}</li>`, names = M.MODELS.filter(m => s.models.includes(m.id)).map(m => m.name).join(', ');
  $('sources').innerHTML = li(s.models.some(m => m !== 'metno'), `עננים וגשם: ${esc(names || M.MODELS.map(m => m.name).join(', '))}, דרך <a href="https://open-meteo.com" target="_blank" rel="noopener">Open‑Meteo</a>`)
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
    const s = await r.json(); if (show(s, 'תחזית שנשלפה ' + stamp(s.made) + ', לא מתעדכנת כאן לבד', true)) return;
  } catch {}
  $('status').className = 'warn'; $('status').textContent = 'לא הצלחתי להגיע למקורות התחזית.';
  $('headline').textContent = 'אין כרגע תחזית'; $('lead').innerHTML = 'בדקו את החיבור לאינטרנט. <button type="button" id="again" style="text-decoration:underline;min-height:44px">לנסות שוב</button>';
  $('again').onclick = () => { $('status').textContent = 'טוען תחזיות…'; load(); };
}
load();
setInterval(() => { if (!document.hidden && data && Date.now() - data.made > FRESH) load(); }, 5 * 60e3);
}
