import { MODELS, TIERS, INCIDENTS, SYMPTOMS, ISSUES, DIAGNOSTIC_FEE, diagnose } from './engine.js';
import { droneSVG, explode, highlight } from './drone.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (n) => Math.round(n).toLocaleString('he-IL');
const ils = (n) => `${num(n)} ₪`;
// Ranges stay left-to-right so "420–840" is not flipped by the RTL layout.
const range = (a, b) => `<span dir="ltr">${num(a)}–${num(b)} ₪</span>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = { step: 1, model: null, incident: null, symptoms: new Set(), photoSymptoms: new Set(), photoBusy: false };

/* ---------- Ambient: nav, reveal, counters, drones ---------- */
const nav = $('#nav');
function onScroll() {
  nav.classList.toggle('scrolled', scrollY > 40);
  // Nav turns dark while it sits over a dark section.
  nav.classList.toggle('on-dark', $$('.dark').some((sec) => {
    const r = sec.getBoundingClientRect();
    return r.top <= 26 && r.bottom >= 26;
  }));
  updateExploded();
}
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });

function countUp(el, to, { prefix = '', suffix = '', format = (n) => n, ms = 1200 } = {}) {
  if (reduceMotion) { el.textContent = prefix + format(to) + suffix; return; }
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = prefix + format(to * eased) + suffix;
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const counts = { models: MODELS.length, issues: ISSUES.length, free: 0 };
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    const b = e.target.querySelector('[data-count-of]');
    if (b) countUp(b, counts[b.dataset.countOf], { prefix: b.dataset.prefix || '', format: Math.round });
    io.unobserve(e.target);
  }
}, { threshold: 0.15 });
$$('.reveal').forEach((el) => io.observe(el));

$('#heroDrone').innerHTML = droneSVG({ idPrefix: 'hero' });
$('#explodedDrone').innerHTML = droneSVG({ idPrefix: 'exp', spin: false });
const expSvg = $('#explodedDrone svg');
const legendOrder = ['props', 'motors', 'arms', 'gimbal', 'body', 'battery'];

function updateExploded() {
  const sec = $('#inside');
  const r = sec.getBoundingClientRect();
  const total = r.height - innerHeight;
  const p = Math.min(1, Math.max(0, -r.top / total));
  // Explode during the first 60% of the scroll, then hold.
  const e = Math.min(1, p / 0.6);
  explode(expSvg, reduceMotion ? 1 : e);
  const idx = Math.min(legendOrder.length - 1, Math.floor(p * legendOrder.length));
  const zone = p > 0.02 ? legendOrder[idx] : null;
  $$('#legend li').forEach((li) => li.classList.toggle('on', li.dataset.zone === zone));
  highlightSoft(zone);
}
function highlightSoft(zone) {
  for (const el of expSvg.querySelectorAll('.part')) {
    el.classList.toggle('focus', el.dataset.zone === zone);
    el.style.opacity = !zone || el.dataset.zone === zone ? 1 : 0.45;
  }
}

/* ---------- Wizard ---------- */
function renderModels() {
  $('#modelGrid').innerHTML = MODELS.map((m) => `
    <button class="model" role="radio" aria-checked="false" data-id="${m.id}">
      <b>${esc(m.name)}</b><span>סדרת ${esc(TIERS[m.tier].label)}</span>
    </button>`).join('');
}
function renderIncidents() {
  $('#incidentChips').innerHTML = INCIDENTS.map((i) => `
    <button class="chip" role="radio" aria-checked="false" data-id="${i.id}">${esc(i.label)}<small>${esc(i.hint)}</small></button>`).join('');
}
function renderSymptoms() {
  $('#symptomChips').innerHTML = SYMPTOMS.map((s) => {
    const on = state.symptoms.has(s.id) || state.photoSymptoms.has(s.id);
    const tag = state.photoSymptoms.has(s.id) ? '<span class="tag">זוהה בתמונה</span>' : '';
    return `<button class="chip" aria-pressed="${on}" data-id="${s.id}">${esc(s.label)}${tag}</button>`;
  }).join('');
}

function go(step) {
  state.step = step;
  $$('.panel').forEach((p) => p.classList.toggle('active', Number(p.dataset.step) === step));
  $$('#steps li').forEach((li, i) => {
    li.classList.toggle('active', i + 1 === step);
    li.classList.toggle('done', i + 1 < step);
  });
  $('#progressBar').style.width = `${step * 25}%`;
  const top = $('#diagnose').getBoundingClientRect().top + scrollY - 20;
  if (Math.abs(scrollY - top) > 200) scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
}

$('#modelGrid').addEventListener('click', (e) => {
  const b = e.target.closest('.model'); if (!b) return;
  state.model = b.dataset.id;
  $$('.model').forEach((m) => m.setAttribute('aria-checked', String(m === b)));
  setTimeout(() => go(2), reduceMotion ? 0 : 220);
});
$('#incidentChips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  state.incident = b.dataset.id;
  $$('#incidentChips .chip').forEach((c) => c.setAttribute('aria-checked', String(c === b)));
  setTimeout(() => go(3), reduceMotion ? 0 : 220);
});
$('#symptomChips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  const id = b.dataset.id;
  const on = b.getAttribute('aria-pressed') === 'true';
  if (on) { state.symptoms.delete(id); state.photoSymptoms.delete(id); } else state.symptoms.add(id);
  renderSymptoms();
});
$$('[data-back]').forEach((b) => b.addEventListener('click', () => go(state.step - 1)));
$('#runBtn').addEventListener('click', showResult);
$('#printBtn').addEventListener('click', () => print());
$('#restartBtn').addEventListener('click', () => {
  Object.assign(state, { model: null, incident: null, symptoms: new Set(), photoSymptoms: new Set() });
  renderModels(); renderIncidents(); renderSymptoms();
  const photoResult = $('#photoResult'); photoResult.hidden = true;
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

// Downscale in the browser: faster upload, and the model does not need more than ~1500px.
async function shrink(file, maxSide = 1568) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

async function handlePhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return photoMessage('אפשר להעלות רק JPG, PNG או WebP.');
  const box = $('#photoResult');
  let dataUrl;
  try { dataUrl = await shrink(file); } catch { return photoMessage('לא הצלחנו לקרוא את התמונה.'); }
  const preview = $('#photoPreview');
  preview.src = dataUrl; preview.hidden = false;
  box.hidden = false; box.className = 'photo-result loading'; box.textContent = 'מנתחים את התמונה…';
  state.photoBusy = true; $('#runBtn').disabled = true;
  try {
    const res = await fetch('api/analyze-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl.split(',')[1], mediaType: 'image/jpeg', model: state.model }),
    });
    if (res.status === 503 || res.status === 404 || res.status === 405) throw new Error('unavailable');
    if (!res.ok) throw new Error('failed');
    const data = await res.json();
    box.className = 'photo-result';
    if (!data.is_drone) { box.textContent = 'לא זיהינו רחפן בתמונה. נסו תמונה קרובה יותר של האזור הפגוע.'; return; }
    data.symptoms.forEach((s) => state.photoSymptoms.add(s));
    renderSymptoms();
    box.innerHTML = `<b>מה ראינו בתמונה:</b> ${esc(data.summary)}${data.findings.length ? `<ul>${data.findings.map((f) => `<li><b>${esc(f.part)}</b>: ${esc(f.damage)}</li>`).join('')}</ul>` : ''}`;
  } catch (err) {
    photoMessage(err.message === 'unavailable'
      ? 'ניתוח תמונה לא זמין כרגע. אפשר להמשיך לפי התסמינים בלבד.'
      : 'הניתוח נכשל. אפשר לנסות שוב או להמשיך לפי התסמינים.');
  } finally {
    state.photoBusy = false; $('#runBtn').disabled = false;
  }
}
function photoMessage(text) {
  const box = $('#photoResult');
  box.hidden = false; box.className = 'photo-result'; box.textContent = text;
}

/* ---------- Result ---------- */
const VERDICTS = {
  repair:   'כדאי לתקן',
  consider: 'שקלו את האפשרויות',
  replace:  'קרוב למחיר רחפן חדש',
  inspect:  'נדרשת בדיקה',
};

function showResult() {
  if (!state.model) return go(1);
  const r = diagnose({ model: state.model, incident: state.incident, symptoms: [...state.symptoms], photoSymptoms: [...state.photoSymptoms] });
  const el = $('#result');

  const issueCard = (i, possible) => `
    <article class="issue ${possible ? 'possible' : ''}">
      <div class="issue-head"><h4>${esc(i.title)}</h4><span class="conf">${Math.round(i.confidence * 100)}% התאמה</span></div>
      <p>${esc(i.explain)}</p>
      <div class="bar"><i data-w="${Math.round(i.confidence * 100)}"></i></div>
    </article>`;

  const rows = r.parts.map((p) => `
    <tr class="${p.certain ? '' : 'maybe'}"><td>${esc(p.name)}${p.certain ? '' : ' · אם יידרש'}</td><td>${range(p.min, p.max)}</td></tr>`).join('');
  const laborRow = r.labor.hoursMax > 0
    ? `<tr><td>עבודה במעבדה (${ils(r.labor.rate)} לשעה)</td><td>${range(r.labor.min, r.labor.max)}</td></tr>` : '';

  let advice = '';
  if (r.verdict === 'replace') advice = 'עלות התיקון מתקרבת למחיר רחפן חדש. אם יש לכם DJI Care Refresh בתוקף, כדאי לבדוק אותו קודם.';
  else if (r.verdict === 'consider') advice = 'תיקון משתלם, אבל אם יש לכם DJI Care Refresh בתוקף, השוו את דמי ההחלפה לפני שמחליטים.';
  if (r.likely.some((i) => i.id === 'water')) advice += ' אל תדליקו את הרחפן עד הבדיקה.';
  if (r.likely.some((i) => i.id === 'battery')) advice += ' אל תטענו סוללה נפוחה: יש סכנת שריפה.';

  if (r.likely.length + r.possible.length === 0) {
    el.innerHTML = `
      <div class="empty">
        <span class="verdict inspect">${VERDICTS.inspect}</span>
        <h3>לא מצאנו התאמה ברורה.</h3>
        <p class="price-note">הוסיפו תסמינים או תמונה, או הביאו את ה-${esc(r.drone.name)} לבדיקה במעבדה (${ils(DIAGNOSTIC_FEE)}, מתקזז מהתיקון).</p>
      </div>`;
    return go(4);
  }

  el.innerHTML = `
    <div class="result-top">
      <div>
        <span class="verdict ${r.verdict}">${VERDICTS[r.verdict]}</span>
        <h3>${esc(r.drone.name)}${r.likely[0] ? `: ${esc(r.likely[0].title)}` : ''}</h3>
        <div class="price" dir="ltr"><span id="pMin">0</span>–<span id="pMax">0</span><small> ₪</small></div>
        <p class="price-note">הערכה לחלקים ועבודה. המחיר הסופי נקבע אחרי בדיקה במעבדה.</p>
      </div>
      <div><div class="result-drone" id="resultDrone" aria-label="מפת נזק"></div>
        <div class="map-key"><span><i style="background:var(--danger)"></i>נזק סביר</span>${r.maybeZones.length ? '<span><i style="background:var(--warn)"></i>כדאי לבדוק</span>' : ''}</div></div>
    </div>
    ${r.likely.length ? `<p class="section-label">סביר</p><div class="issues">${r.likely.map((i) => issueCard(i, false)).join('')}</div>` : ''}
    ${r.possible.length ? `<p class="section-label">אפשרי, כדאי לבדוק</p><div class="issues">${r.possible.map((i) => issueCard(i, true)).join('')}</div>` : ''}
    <p class="section-label">פירוט מחיר</p>
    <table class="breakdown"><tbody>${rows}${laborRow}
      <tr class="total"><td>סה״כ משוער</td><td>${range(r.price.min, r.price.max)}</td></tr>
    </tbody></table>
    ${advice ? `<p class="notice">${esc(advice.trim())}</p>` : ''}
    <p class="notice">ההערכה מבוססת על מחירי חלקים ועבודה טיפוסיים ואינה הצעת מחיר מחייבת.</p>`;

  $('#resultDrone').innerHTML = droneSVG({ idPrefix: 'res', spin: false });
  go(4);
  const svg = $('#resultDrone svg');
  setTimeout(() => {
    highlight(svg, r.zones, r.maybeZones);
    $$('.bar i', el).forEach((i) => { i.style.width = `${i.dataset.w}%`; });
    countUp($('#pMin'), r.price.min, { format: num });
    countUp($('#pMax'), r.price.max, { format: num });
  }, reduceMotion ? 0 : 350);
}

renderModels(); renderIncidents(); renderSymptoms(); onScroll();
