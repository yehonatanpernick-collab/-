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
const STOPS = [[0, [74, 82, 86]], [20, [104, 74, 72]], [40, [138, 42, 40]], [65, [186, 32, 28]], [85, [232, 38, 26]], [100, [255, 66, 38]]];
const mix = (st, v) => {
  if (v <= st[0][0]) return st[0][1];
  for (let i = 1; i < st.length; i++) if (v <= st[i][0]) { const [a, p] = st[i - 1], [b, q] = st[i], f = (v - a) / (b - a); return p.map((x, k) => Math.round(x + (q[k] - x) * f)); }
  return st[st.length - 1][1];
};
const color = v => `rgb(${mix(STOPS, v)})`;
const grade = v => v >= 65 ? 'תנאים לאדום חזק' : v >= GOOD ? 'תנאים טובים לאדום' : v >= SOME ? 'אולי קצת צבע' : 'לא צפוי אדום';
const sure = c => c >= 70 ? 'גבוהה' : c >= 45 ? 'בינונית' : 'נמוכה';
const dirName = az => az < 247 ? 'מערב, נוטה דרומה' : az < 259 ? 'מערב, מעט דרומה' : az < 281 ? 'מערב' : az < 293 ? 'מערב, מעט צפונה' : 'מערב, נוטה צפונה';

let data = null, day = 0, sel = null, layer = 'score';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const mine = new Set(store.get('red-sunset-mine', []).filter(id => byId.has(id)));

/* ---------- Map ---------- */
const BOUNDS = [[28.902397228558485, 30.399169921875], [33.950195282757, 38.59771728515625]];
const map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 6, maxZoom: 11, zoomSnap: 0.25, maxBounds: BOUNDS, maxBoundsViscosity: 1 });
L.control.zoom({ position: 'topleft', zoomInTitle: 'הגדלה', zoomOutTitle: 'הקטנה' }).addTo(map);
L.imageOverlay('relief.webp', BOUNDS, { alt: 'תבליט הארץ', className: 'relief' }).addTo(map);
map.fitBounds([[29.45, 34.35], [33.35, 35.85]], { paddingTopLeft: [0, innerWidth < 820 ? 58 : 10], paddingBottomRight: [0, innerWidth < 820 ? 40 : 0] });

/* ---------- Red field: distance-weighted blend of every place that has a forecast, faded where none is near ---------- */
const FB = [[29.3, 34.0], [33.5, 36.05]], FW = 164, FH = 420;
const field = document.createElement('canvas'); field.width = FW; field.height = FH;
const merc = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), unmerc = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
const overlay = L.imageOverlay('data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', FB, { alt: '', className: 'field', opacity: 1 }).addTo(map);
const LAYERS = {
  score: { name: 'אדום', ramp: [[0, [60, 60, 66, 0]], [15, [90, 30, 32, 50]], [40, [120, 18, 22, 135]], [65, [176, 20, 18, 165]], [85, [236, 34, 18, 190]], [100, [255, 78, 32, 210]]], v: d => d.score, lo: 'אין', hi: 'חזק' },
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
      const c = mix(ramp, v / w), fade = Math.max(0, Math.min(1, (38 - Math.sqrt(near)) / 22)), o = (j * FW + i) * 4;
      im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = c[3] * fade;
    }
  }
  ctx.putImageData(im, 0, 0); overlay.setUrl(field.toDataURL());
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
const ranked = i => data.sites.filter(s => byId.get(s.id).kind !== 'יישוב' && s.days[i].score != null).sort((a, b) => b.days[i].rank - a.days[i].rank);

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
    const d = dayOf(s), side = site.lon < 35.05 ? -1 : 1;
    const n = big ? 34 : 14, on = s.id === sel;
    const pin = pins.get(s.id);
    pin.setIcon(L.divIcon({ className: '', iconSize: [n, n], html: `<div class="pin${big ? '' : ' small'}${on ? ' on' : ''}" style="width:${n}px;height:${n}px;background:${color(d.score)}"><span>${Math.round(d.score)}</span></div>` }));
    pin.setOpacity(1).setZIndexOffset(on ? 2000 : big ? 1000 - i : -i);
    pin.unbindTooltip();
    const free = !taken.some(q => q !== p && Math.abs(q.y - p.y) < 25 && (q.x - p.x) * side > 0 && Math.abs(q.x - p.x) < 130);
    const label = big && (on || free && d.score >= GOOD && named.length < 4) && !named.some(q => Math.abs(q.y - p.y) < 24 && Math.abs(q.x - p.x) < 170);
    if (label) named.push(p);
    pin.bindTooltip(esc(site.name), { permanent: label, direction: site.lon < 35.05 ? 'left' : 'right', offset: [site.lon < 35.05 ? -n / 2 : n / 2, 0], className: label ? 'name' : '' });
  });
}
map.on('zoomend', drawPins);
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

/* ---------- Sky view: a few minutes after sunset, over the real terrain horizon ---------- */
function sky(site, d) {
  const W = 400, H = 170, a0 = d.az - 16, a1 = d.az + 16, lo = -2.2, hi = 10.5;
  const x = az => (az - a0) / (a1 - a0) * W, y = al => H - (al - lo) / (hi - lo) * H, town = site.kind === 'יישוב';
  let hz = `M0 ${H}`; for (let a = a0; a <= a1 + .01; a += 1) hz += ` L${x(a).toFixed(1)} ${y(town ? 0 : M.horizonAt(site, a)).toFixed(1)}`; hz += ` L${W} ${H}Z`;
  const g = Math.max(0, Math.min(1, d.score / 70)), c = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * g))})`;
  // Forecast cloud amount sets how many strokes appear; the red index sets their colour.
  const band = (n, amt, yy, h, w, fill, op) => Array.from({ length: n }, (_, i) => i < Math.round(amt * n) ? `<ellipse cx="${(i * 157 + 40) % 400}" cy="${yy + (i * 37) % 30}" rx="${w + (i * 29) % 40}" ry="${h + i % 3}" fill="${fill}" opacity="${op}"/>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="איור: השמיים דקות אחרי השקיעה לפי התחזית, מעל קו האופק">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2a35"/><stop offset=".6" stop-color="${c([70, 86, 98], [120, 48, 58])}"/><stop offset="1" stop-color="${c([176, 142, 112], [250, 92, 44])}"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  ${band(16, d.high, 14, 2.5, 46, c([128, 140, 148], [255, 54, 38]), .75)}${band(13, d.mid, 56, 6, 38, c([104, 114, 122], [226, 36, 30]), .85)}${band(9, d.low, 104, 11, 48, '#3c464c', .9)}
  <path d="${hz}" fill="${d.sea ? '#12313c' : '#12181a'}"/></svg>`;
}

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
  const box = $('detail'); if (!sel) { box.hidden = true; return; }
  const site = byId.get(sel), d = dayOf(data.sites.find(s => s.id === sel)); if (d.score == null) { box.hidden = true; return; }
  const ll = site.lat.toFixed(4) + ',' + site.lon.toFixed(4), town = site.kind === 'יישוב', end = d.highShare > .5 ? d.redHigh : d.redMid, hope = d.score >= SOME;
  box.hidden = false;
  box.innerHTML = `${sky(site, d)}<div class="in"><div class="top"><h2>${esc(site.name)}</h2><button type="button" id="star" aria-pressed="${mine.has(sel)}">${mine.has(sel) ? 'שמור אצלי' : 'שמירה'}</button></div>
  <p class="big" style="color:${d.score >= GOOD ? 'var(--red)' : 'var(--ink)'}"><b>${Math.round(d.score)}</b> ${grade(d.score)}</p>
  <p class="verdict">${esc(wd(noon(d.date)))}, ודאות ${sure(d.conf)}. ${why(d)}.</p>
  <dl><div><dt>${hope ? 'האדום צפוי' : 'אם יהיה צבע'}</dt><dd>${hm(d.redFrom)}–${hm(end)}</dd></div>
  <div><dt>שקיעה</dt><dd>${hm(d.official)}</dd></div>
  <div><dt>לאן להסתכל</dt><dd>${Math.round(d.az)}° <small>${dirName(d.az)}</small></dd></div>
  <div><dt>הדרך של האור</dt><dd>${pct(d.light)} <small>פנויה</small></dd></div>
  <div><dt>האופק</dt><dd>${town ? '<small>תלוי בנקודה</small>' : d.sea ? 'ים פתוח' : d.horizon > 1 ? 'הרים, ' + d.horizon.toFixed(1) + '°' : 'יבשה פתוחה'}</dd></div>
  <div><dt>אובך (AOD)</dt><dd>${d.aod == null ? '<small>אין תחזית</small>' : d.aod.toFixed(2) + ` <small>${d.aod < .2 ? 'נקי' : d.aod < .5 ? 'קל' : 'כבד'}</small>`}</dd></div></dl>
  <h3>הימים הקרובים כאן</h3><div class="week">${data.sites.find(s => s.id === sel).days.map((x, i) => `<button type="button" data-i="${i}" aria-label="${esc(wd(noon(x.date)))}, מדד ${x.score == null ? 'לא ידוע' : Math.round(x.score)}"><i style="height:${x.score == null ? 0 : Math.max(3, x.score * .5)}px;background:${color(x.score || 0)}"></i>${x.score == null ? '—' : Math.round(x.score)}<small>${esc(wdShort(noon(x.date)).replace('יום ', ''))}</small></button>`).join('')}</div>
  <h3>עננים בזמן האדום</h3>${bar('גבוהים', d.high, pct(d.high))}${bar('בינוניים', d.mid, pct(d.mid))}${bar('נמוכים', d.low, pct(d.low))}
  <h3>מה כל מודל חושב</h3>${d.models.map(m => bar(esc(m.name), m.score / 100, Math.round(m.score), color(Math.max(30, m.score)))).join('')}
  <div class="go"><a href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener">ניווט ב־Waze</a><a href="https://www.google.com/maps/search/?api=1&query=${ll}" target="_blank" rel="noopener">Google Maps</a></div></div>`;
  $('star').onclick = () => { mine.has(sel) ? mine.delete(sel) : mine.add(sel); store.set('red-sunset-mine', [...mine]); draw(); $('star').focus(); };
  box.querySelector('.week').onclick = e => { const b = e.target.closest('button'); if (b) { day = +b.dataset.i; draw(); } };
}
const isPast = i => { const s = data.sites[0].days[i]; return s.redHigh < Date.now(); };
function draw() {
  $('days').innerHTML = data.days.map((d, i) => {
    const t = ranked(i)[0], past = isPast(i), v = t && t.days[i].score;
    return `<button type="button" data-i="${i}" aria-pressed="${i === day}">${d === M.localDate(Date.now()) ? 'היום' : esc(wdShort(noon(d)).replace('יום ', ''))}<small>${dm(noon(d))}</small><b style="color:${t && !past ? (v >= GOOD ? 'var(--red)' : 'var(--ink)') : 'var(--soft)'}">${past ? '<small>עברה</small>' : t ? Math.round(v) : '—'}</b></button>`;
  }).join('');
  const name = wd(noon(data.days[day])) + ', ' + dm(noon(data.days[day]));
  const item = s => { const d = dayOf(s), x = byId.get(s.id); return d.score == null ? '' : `<li><button type="button" data-id="${s.id}"><span class="badge" style="background:${color(d.score)}">${Math.round(d.score)}</span><span><strong>${esc(x.name)}</strong><small>${d.score >= SOME ? grade(d.score) + ' · ודאות ' + sure(d.conf) : 'לא צפוי אדום'}</small></span><time>${hm(d.redFrom)}</time></button></li>`; };
  const all = ranked(day), red = all.filter(s => dayOf(s).score >= SOME);
  $('mineBox').hidden = !mine.size; $('mine').innerHTML = [...mine].map(id => item(data.sites.find(s => s.id === id))).join('');
  $('listTitle').hidden = false; $('listTitle').textContent = red.length ? 'איפה יהיה אדום ב' + name : name;
  $('list').innerHTML = red.map(item).join('') || `<li class="none">${all.length ? 'לא צפויה שקיעה אדומה באף נקודה ביום הזה.' : 'אין תחזית ליום הזה.'}</li>`;
  drawField();
  drawDetail(); drawPins();
}
function pick(id, scroll) {
  sel = id; draw();
  if (scroll) $('detail').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
$('days').onclick = e => { const b = e.target.closest('button'); if (!b) return; day = +b.dataset.i; const t = ranked(day)[0]; if (t && !(sel && byId.get(sel).kind === 'יישוב')) sel = t.id; draw(); $('days').children[day].focus(); };
$('places').innerHTML = [...SITES].sort((a, b) => a.name.localeCompare(b.name, 'he')).map(s => `<option value="${esc(s.name)}">${s.kind === 'יישוב' ? 'יישוב' : 'נקודת תצפית'}</option>`).join('');
$('find').oninput = () => {
  const v = $('find').value.trim(), hit = SITES.find(s => s.kind === 'יישוב' && s.name === v) || SITES.find(s => s.name === v);
  $('findMsg').textContent = '';
  if (hit && data) { pick(hit.id, true); $('find').value = ''; $('find').blur(); }
};
$('finder').onsubmit = e => {
  e.preventDefault(); const v = $('find').value.trim(); if (!v || !data) return;
  const hit = SITES.find(s => s.name.startsWith(v)) || SITES.find(s => s.name.includes(v));
  if (hit) { pick(hit.id, true); $('find').value = ''; $('findMsg').textContent = ''; } else $('findMsg').textContent = 'המקום לא ברשימה. נסו יישוב גדול קרוב.';
};
$('list').onclick = $('mine').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.id, true); };

/* ---------- Loading ---------- */
function show(res, note, warn) {
  if (data && data.made === res.made) return true;     // same forecast: keep the day and place being viewed
  // Drop days that are over, so an old copy never offers a past date as a forecast.
  const from = res.days.findIndex(d => d >= M.localDate(Date.now()));
  if (from < 0) return false;
  if (from) res = { ...res, days: res.days.slice(from), sites: res.sites.map(s => ({ ...s, days: s.days.slice(from) })) };
  const kept = data && data.days[day], keptSel = sel;
  data = res;
  let best = null;
  data.days.forEach((_, i) => { if (isPast(i)) return; const t = ranked(i)[0]; if (t && (!best || t.days[i].rank > best.d.rank)) best = { i, id: t.id, d: t.days[i] }; });
  if (!best) return false;
  day = best.i; sel = best.id;
  if (kept && data.days.includes(kept)) { day = data.days.indexOf(kept); sel = keptSel; }
  const top = byId.get(best.id), dn = wd(noon(best.d.date)), v = best.d.score;
  $('headline').textContent = v >= GOOD ? `שקיעה אדומה: ${dn}, ${top.name}` : 'לא צפויה שקיעה אדומה השבוע';
  $('lead').textContent = v >= GOOD ? `מדד האדום ${Math.round(v)} מתוך 100, ודאות ${sure(best.d.conf)}. האדום צפוי החל מ־${hm(best.d.redFrom)}, דקות אחרי השקיעה.` : `המדד הגבוה ביותר הוא ${Math.round(v)} מתוך 100, ב${dn} ב${top.name}.`;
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
  $('headline').textContent = 'אין כרגע תחזית'; $('lead').innerHTML = 'בדקו את החיבור לאינטרנט. <button type="button" id="again" style="text-decoration:underline;min-height:44px">לנסות שוב</button>';
  $('again').onclick = () => { $('status').textContent = 'טוען תחזיות…'; load(); };
}
load();
setInterval(() => { if (!document.hidden && data && Date.now() - data.made > FRESH) load(); }, 5 * 60e3);
}
