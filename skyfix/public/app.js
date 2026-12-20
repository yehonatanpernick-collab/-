import { MODELS, SERIES, INCIDENTS, INCIDENT_GROUPS, SYMPTOMS, SYMPTOM_GROUPS, ISSUES, DIAGNOSTIC_FEE, diagnose, issuesFor } from './engine.js';
import { droneSVG, explode as explodeSVG, highlight as highlightSVG } from './drone.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (n) => Math.round(n).toLocaleString('he-IL');
const ils = (n) => `${num(n)} ₪`;
// Ranges stay left-to-right so "420–840" is not flipped by the RTL layout.
const range = (a, b) => `<span dir="ltr">${num(a)}–${num(b)} ₪</span>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const state = { step: 1, series: 'all', query: '', model: null, incident: null, symptoms: new Set(), photoSymptoms: new Set() };

/* ---------- 3D views (SVG fallback when WebGL is missing) ---------- */
let make3D = null;
async function load3D() {
  try {
    const mod = await import('./drone3d.js');
    if (mod.webglAvailable()) make3D = mod.createDroneView;
  } catch { /* fall back to SVG */ }
}

function makeView(el, opts) {
  if (make3D) {
    try { return make3D(el, opts); } catch { /* fall through */ }
  }
  el.innerHTML = droneSVG({ idPrefix: el.id, spin: !!opts.spin });
  const svg = el.querySelector('svg');
  return {
    set: (p) => { if ('explode' in p) explodeSVG(svg, p.explode); },
    focus: (zone) => svg.querySelectorAll('.part').forEach((g) => { g.style.opacity = !zone || g.dataset.zone === zone ? 1 : 0.2; }),
    highlight: (z, m) => highlightSVG(svg, z, m),
    destroy: () => { el.innerHTML = ''; },
  };
}

let hero, exploded, resultView;

/* ---------- Scroll choreography ---------- */
const nav = $('#nav');
function sectionProgress(el) {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / (r.height - innerHeight));
}

const captionOrder = $$('#captions .caption').map((c) => c.dataset.zone);
let lastCaption = -1;

function onScroll() {
  nav.classList.toggle('scrolled', scrollY > 10);
  nav.classList.toggle('on-dark', $$('.dark').some((sec) => {
    const r = sec.getBoundingClientRect();
    return r.top <= 24 && r.bottom >= 24;
  }));

  // Hero: the copy lifts and softens while the drone turns toward you and grows.
  const hp = sectionProgress($('#hero'));
  const copy = $('#heroCopy');
  if (!reduceMotion) {
    copy.style.transform = `translateY(${-hp * 80}px) scale(${1 - hp * 0.06})`;
    copy.style.opacity = String(1 - clamp(hp * 1.6));
    copy.style.filter = `blur(${clamp(hp * 1.6) * 6}px)`;
  }
  const fit = innerWidth < 700 ? 0.6 : 1;
  hero?.set({ yaw: -0.55 + hp * 1.5, pitch: 0.3 + hp * 0.38, scale: (0.95 + hp * 0.3) * fit, lift: -1 + hp * 1.05 });

  // Exploded view: apart in the first third, then one part at a time.
  const ip = sectionProgress($('#inside'));
  exploded?.set({ explode: clamp(ip / 0.25), yaw: -0.7 + ip * 1.1, pitch: 0.55 });
  const idx = ip <= 0.02 ? -1 : Math.min(captionOrder.length - 1, Math.floor(clamp((ip - 0.05) / 0.9) * captionOrder.length));
  if (idx !== lastCaption) {
    lastCaption = idx;
    $$('#captions .caption').forEach((c, i) => c.classList.toggle('on', i === Math.max(0, idx)));
    exploded?.focus(idx >= 0 ? captionOrder[idx] : null);
  }
}
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
addEventListener('resize', () => requestAnimationFrame(onScroll));

/* ---------- Reveal and counters ---------- */
function countUp(el, to, { format = (n) => num(n), ms = 1400 } = {}) {
  if (reduceMotion) { el.textContent = format(to); return; }
  const start = performance.now();
  const tick = (now) => {
    const t = clamp((now - start) / ms);
    el.textContent = format(to * (1 - Math.pow(1 - t, 4)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const counts = { models: MODELS.length, issues: ISSUES.length, symptoms: SYMPTOMS.length };
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    const b = e.target.querySelector('[data-count-of]');
    if (b) countUp(b, counts[b.dataset.countOf]);
    io.unobserve(e.target);
  }
}, { threshold: 0.2 });
$$('.reveal').forEach((el) => io.observe(el));

/* ---------- Step 1: model ---------- */
function renderSeries() {
  $('#seriesChips').innerHTML = ['all', ...SERIES].map((s) =>
    `<button class="seg" role="tab" aria-selected="${state.series === s}" data-s="${s}">${s === 'all' ? 'הכל' : esc(s)}</button>`).join('');
}
function renderModels() {
  const q = state.query.trim().toLowerCase();
  const list = MODELS.filter((m) => (state.series === 'all' || m.series === state.series)
    && (!q || m.name.toLowerCase().includes(q)));
  const year = new Date().getFullYear();
  $('#modelGrid').innerHTML = list.length ? list.map((m, i) => `
    <button class="model" role="radio" aria-checked="${state.model === m.id}" data-id="${m.id}" style="--i:${i}">
      <b>${esc(m.name)}</b><span>${m.year >= year - 1 ? `<em class="new">חדש</em> · ` : ''}${m.year}</span>
    </button>`).join('') : '<p class="empty-models">לא מצאנו דגם בשם הזה.</p>';
}
$('#seriesChips').addEventListener('click', (e) => {
  const b = e.target.closest('.seg'); if (!b) return;
  state.series = b.dataset.s; renderSeries(); renderModels();
});
$('#modelSearch').addEventListener('input', (e) => { state.query = e.target.value; if (state.query) state.series = 'all'; renderSeries(); renderModels(); });
$('#modelGrid').addEventListener('click', (e) => {
  const b = e.target.closest('.model'); if (!b) return;
  state.model = b.dataset.id;
  $$('.model').forEach((m) => m.setAttribute('aria-checked', String(m === b)));
  renderSymptoms();
  setTimeout(() => go(2), reduceMotion ? 0 : 260);
});

/* ---------- Step 2: incident ---------- */
function renderIncidents() {
  let n = 0;
  $('#incidentChips').innerHTML = INCIDENT_GROUPS.map((g) => `
    <div class="sym-group"><h4>${esc(g.label)}</h4><div class="incident-grid">${INCIDENTS.filter((i) => i.group === g.id).map((i) => `
      <button class="incident" role="radio" aria-checked="${state.incident === i.id}" data-id="${i.id}" style="--i:${n++}">
        <b>${esc(i.label)}</b><small>${esc(i.hint)}</small></button>`).join('')}</div></div>`).join('');
}
$('#incidentChips').addEventListener('click', (e) => {
  const b = e.target.closest('.incident'); if (!b) return;
  state.incident = b.dataset.id;
  renderSymptoms();
  $$('#incidentChips .incident').forEach((c) => c.setAttribute('aria-checked', String(c === b)));
  setTimeout(() => go(3), reduceMotion ? 0 : 260);
});

/* ---------- Step 3: symptoms ---------- */
// Only symptoms that point to an issue this model can have (no "guard cracked" on a Mavic).
function relevantSymptoms() {
  const drone = MODELS.find((m) => m.id === state.model);
  if (!drone) return SYMPTOMS;
  const ids = new Set(issuesFor(drone).flatMap((i) => Object.keys(i.symptoms)));
  return SYMPTOMS.filter((s) => ids.has(s.id));
}
// The symptoms that the chosen incident usually causes, strongest first.
function commonSymptoms() {
  const drone = MODELS.find((m) => m.id === state.model);
  if (!drone || !state.incident) return [];
  const rank = new Map();
  for (const issue of issuesFor(drone)) {
    const w = issue.incidents[state.incident] || 0;
    if (w < 2) continue;
    for (const [s, sw] of Object.entries(issue.symptoms)) {
      if (sw >= 4) rank.set(s, Math.max(rank.get(s) || 0, w * 10 + sw));
    }
  }
  return [...rank.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([id]) => SYMPTOMS.find((s) => s.id === id));
}
function renderSymptoms() {
  const list = relevantSymptoms();
  const inc = INCIDENTS.find((i) => i.id === state.incident);
  const common = commonSymptoms();
  const groups = common.length ? [{ id: 'common', label: `נפוץ אחרי: ${inc.label}` }, ...SYMPTOM_GROUPS] : SYMPTOM_GROUPS;
  $('#symptomGroups').innerHTML = groups.map((g) => {
    const items = g.id === 'common' ? common : list.filter((s) => s.group === g.id && !common.includes(s));
    if (!items.length) return '';
    return `<div class="sym-group"><h4>${esc(g.label)}</h4><div class="chips">${items.map((s) => {
      const on = state.symptoms.has(s.id) || state.photoSymptoms.has(s.id);
      const tag = state.photoSymptoms.has(s.id) ? '<span class="tag">מהתמונה</span>' : '';
      return `<button class="chip ${s.group === 'app' ? 'code' : ''}" aria-pressed="${on}" data-id="${s.id}">${esc(s.label)}${tag}</button>`;
    }).join('')}</div></div>`;
  }).join('');
}
$('#symptomGroups').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  const id = b.dataset.id;
  if (b.getAttribute('aria-pressed') === 'true') { state.symptoms.delete(id); state.photoSymptoms.delete(id); } else state.symptoms.add(id);
  renderSymptoms();
});

/* ---------- Navigation ---------- */
function go(step) {
  state.step = step;
  $$('.panel').forEach((p) => p.classList.toggle('active', Number(p.dataset.step) === step));
  $$('#steps li').forEach((li, i) => {
    li.classList.toggle('active', i + 1 === step);
    li.classList.toggle('done', i + 1 < step);
  });
  $('#progressBar').style.width = `${step * 25}%`;
  const top = $('#diagnose').getBoundingClientRect().top + scrollY + 40;
  if (Math.abs(scrollY - top) > 240) scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
}
$$('[data-back]').forEach((b) => b.addEventListener('click', () => go(state.step - 1)));
$('#runBtn').addEventListener('click', showResult);
$('#printBtn').addEventListener('click', () => { try { print(); } catch { /* blocked in some viewers */ } });
$('#restartBtn').addEventListener('click', () => {
  Object.assign(state, { model: null, incident: null, symptoms: new Set(), photoSymptoms: new Set() });
  renderModels(); renderIncidents(); renderSymptoms();
  $('#photoResult').hidden = true;
  $('#photoPreview').hidden = true; input.value = '';
  go(1);
});

/* ---------- Photo ---------- */
const drop = $('#drop');
const input = $('#photo');
input.addEventListener('change', () => input.files[0] && handlePhoto(input.files[0]));
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => e.dataTransfer.files[0] && handlePhoto(e.dataTransfer.files[0]));

// Downscale in the browser: faster upload, no location metadata, and ~1500px is enough for the model.
async function shrink(file, maxSide = 1568) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

function photoMessage(text) {
  const box = $('#photoResult');
  box.hidden = false; box.className = 'photo-result'; box.textContent = text;
}

async function handlePhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return photoMessage('אפשר להעלות רק JPG, PNG או WebP.');
  let dataUrl;
  try { dataUrl = await shrink(file); } catch { return photoMessage('לא הצלחנו לקרוא את התמונה.'); }
  const preview = $('#photoPreview');
  preview.src = dataUrl; preview.hidden = false;
  const box = $('#photoResult');
  box.hidden = false; box.className = 'photo-result loading'; box.textContent = 'מסתכלים על התמונה…';
  $('#runBtn').disabled = true;
  try {
    const res = await fetch('api/analyze-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl.split(',')[1], mediaType: 'image/jpeg', model: state.model }),
    });
    if ([404, 405, 503].includes(res.status)) throw new Error('unavailable');
    if (!res.ok) throw new Error('failed');
    const data = await res.json();
    box.className = 'photo-result';
    if (!data.is_drone) { box.textContent = 'לא זיהינו רחפן בתמונה. נסו צילום קרוב יותר של האזור הפגוע.'; return; }
    data.symptoms.forEach((s) => state.photoSymptoms.add(s));
    renderSymptoms();
    box.innerHTML = `<b>מה ראינו:</b> ${esc(data.summary)}${data.findings.length ? `<ul>${data.findings.map((f) => `<li><b>${esc(f.part)}</b>: ${esc(f.damage)}</li>`).join('')}</ul>` : ''}`;
  } catch (err) {
    photoMessage(err.message === 'unavailable'
      ? 'ניתוח תמונה לא זמין כרגע. האבחון ימשיך לפי התסמינים.'
      : 'הניתוח נכשל. אפשר לנסות שוב או להמשיך לפי התסמינים.');
  } finally {
    $('#runBtn').disabled = false;
  }
}

/* ---------- Step 4: result ---------- */
const VERDICTS = { repair: 'כדאי לתקן', consider: 'שווה לשקול', replace: 'קרוב למחיר רחפן חדש', inspect: 'נדרשת בדיקה' };

function showResult() {
  if (!state.model) return go(1);
  const r = diagnose({ model: state.model, incident: state.incident, symptoms: [...state.symptoms], photoSymptoms: [...state.photoSymptoms] });
  const el = $('#result');
  resultView?.destroy(); resultView = null;

  if (r.likely.length + r.possible.length === 0) {
    el.innerHTML = `
      <div class="empty">
        <span class="verdict inspect">${VERDICTS.inspect}</span>
        <h3>לא מצאנו התאמה ברורה.</h3>
        <p class="price-note">הוסיפו תסמינים או תמונה, או הביאו את ה-${esc(r.drone.name)} לבדיקה במעבדה (${ils(DIAGNOSTIC_FEE)}, מתקזז מהתיקון).</p>
      </div>`;
    return go(4);
  }

  const issueRow = (i, n, possible) => `
    <article class="issue ${possible ? 'possible' : ''}" style="--i:${n}">
      <div class="issue-head"><h4>${esc(i.title)}</h4><span class="conf">${Math.round(i.confidence * 100)}% התאמה</span></div>
      <p>${esc(i.explain)}</p>
      <div class="bar"><i data-w="${Math.round(i.confidence * 100)}"></i></div>
    </article>`;
  const rows = r.parts.map((p) => `<tr class="${p.certain ? '' : 'maybe'}"><td>${esc(p.name)}${p.certain ? '' : ' · אם יידרש'}</td><td>${range(p.min, p.max)}</td></tr>`).join('');
  const laborRow = r.labor.max > 0 ? `<tr><td>עבודה במעבדה (${ils(r.labor.rate)} לשעה)</td><td>${range(r.labor.min, r.labor.max)}</td></tr>` : '';
  let advice = '';
  if (r.verdict === 'replace') advice = 'עלות התיקון מתקרבת למחיר רחפן חדש. אם יש לכם DJI Care Refresh בתוקף, בדקו אותו קודם.';
  else if (r.verdict === 'consider') advice = 'תיקון אפשרי, אבל אם יש לכם DJI Care Refresh בתוקף, השוו את דמי ההחלפה לפני שמחליטים.';
  const hasZones = r.zones.length + r.maybeZones.length > 0;

  el.innerHTML = `
    <div class="result-top">
      <div>
        <div class="stage result-stage" id="result3d" aria-label="מפת נזק תלת-ממדית"></div>
        ${hasZones ? `<div class="map-key"><span><i style="background:var(--blue)"></i>נזק סביר</span>${r.maybeZones.length ? '<span><i style="background:#8ec5ff"></i>כדאי לבדוק</span>' : ''}</div>` : ''}
        <p class="drag-hint">גררו כדי לסובב</p>
      </div>
      <div>
        <span class="verdict ${r.verdict}">${VERDICTS[r.verdict]}</span>
        <h3>${esc(r.drone.name)}${r.likely[0] ? `: ${esc(r.likely[0].title)}` : ''}</h3>
        <div class="price" dir="ltr"><span id="pMin">0</span>–<span id="pMax">0</span><small>₪</small></div>
        <p class="price-note">הערכה לחלקים ועבודה. המחיר הסופי נקבע אחרי בדיקה במעבדה.</p>
      </div>
    </div>
    ${r.likely.length ? `<p class="section-label">סביר</p><div class="issues">${r.likely.map((i, n) => issueRow(i, n, false)).join('')}</div>` : ''}
    ${r.possible.length ? `<p class="section-label">אפשרי, כדאי לבדוק</p><div class="issues">${r.possible.map((i, n) => issueRow(i, n + r.likely.length, true)).join('')}</div>` : ''}
    ${r.tips.length ? `<p class="section-label">מה אפשר לעשות עכשיו</p><ul class="tips">${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="section-label">פירוט מחיר</p>
    <table class="breakdown"><tbody>${rows}${laborRow}
      <tr class="total"><td>סה״כ משוער</td><td>${range(r.price.min, r.price.max)}</td></tr>
    </tbody></table>
    ${advice ? `<p class="notice">${esc(advice)}</p>` : ''}
    <p class="notice">ההערכה מבוססת על מחירי חלקים ועבודה טיפוסיים ואינה הצעת מחיר מחייבת.</p>`;

  go(4);
  resultView = makeView($('#result3d'), { spin: 0, drag: true, turntable: 0.25 });
  resultView.set({ pitch: 0.62, yaw: -0.4 });
  setTimeout(() => {
    resultView?.highlight(r.zones, r.maybeZones);
    $$('.bar i', el).forEach((i) => { i.style.width = `${i.dataset.w}%`; });
    countUp($('#pMin'), r.price.min);
    countUp($('#pMax'), r.price.max);
  }, reduceMotion ? 0 : 450);
}

/* ---------- Boot ---------- */
renderSeries(); renderModels(); renderIncidents(); renderSymptoms();
await load3D();
hero = makeView($('#hero3d'), { view: 'hero', spin: 1 });
exploded = makeView($('#explode3d'), { spin: 0 });
onScroll();
