{
const $ = id => document.getElementById(id), { World, FAUNA, T, clamp } = ENGINE, YMAX = 300, STEP = 5;
const MON = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
const SN = { // name, one line
  natural:['לא היה כאן אדם','האקלים של היום, כל החיות, בלי כריתה ובלי עדרים'], wet:['לא היה אדם, תקופה גשומה','700 מ"מ בשנה, הקצה הגשום של מערת שורק'], dry:['לא היה אדם, תקופה יבשה','300 מ"מ בשנה, הקצה היבש'],
  vanish:['האדם נעלם היום','מתחילים מצילום הלוויין של 2021 ומחכים'], warm:['האדם נעלם, האקלים מתחמם','2.5 מעלות יותר, 28% פחות גשם בתוך 75 שנה'], rewild:['האדם נעלם, החיות מושבות','בשנת 0 משוחררים נמר, אייל, דוב ואריה'] };
const BANDS = [['חורש ירוק-עד','#2a7a3f',[0,3]],['נשירים וצמחי נחל','#e08a1e',[1,4]],['אורנים','#2f7fc1',[2]],['שיחים ובתה','#b0487f',[5,6]],['עשב וגאופיטים','#93a81e',[7]],['מעשה אדם','#d2452f',[9,10,11]],['סלע חשוף','#aaa394',[8]]];
const NM = {}; for (const g of GROUPS) for (const s of g[2]) if (s[5]) NM[s[5]] = s[0];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), fmt = x => x < 20 ? String(Math.round(x)) : Math.round(x < 1000 ? Math.round(x / 10) * 10 : Math.round(x / 100) * 100).toLocaleString('he-IL');
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let key = 'natural', w, snaps, run = 0, yr = 0, playing = false, forceSnow = false, shown = -1, ready = false;

/* simulation in small slices so the page stays responsive */
function start(k) {
  key = k; run++; const me = run; w = new World(DATA, k, 1); snaps = []; yr = 0; shown = -1; playing = false; icon(); $('yr').value = 0; $('load').style.opacity = 1; $('load').style.display = ''; $('lt').textContent = w.spin ? 'הטבע מגיע לשיווי משקל' : 'טוענים את ההר של היום'; const spin = w.spin; marks(); ready = false;
  const snap = () => { if (w.year % STEP === 0) snaps[w.year / STEP] = { c: w.c.map(a => Uint8Array.from(a, v => Math.round(v * 255))), b: w.burn.slice() }; };
  const go = () => { if (me !== run) return; const t = performance.now(), lim = ready ? 14 : 60; while (performance.now() - t < lim) { if (w.spin) { w.step(); if (!w.spin) { w.hist.length = 0; w.record(); snap(); } } else if (!snaps[0]) snap(); else if (w.year < YMAX) { w.step(); snap(); } else break; }
    if (w.spin) $('li').style.width = 100 * (1 - w.spin / spin) + '%'; else if (!ready) { ready = true; $('load').style.opacity = 0; setTimeout(() => { if (ready) $('load').style.display = 'none'; }, SCENE.calm ? 0 : 600); show(); }
    if (w.year < YMAX) setTimeout(go, ready ? 8 : 0); else area(); if (ready && w.year % 20 < 2) area(); }; setTimeout(go, 30);
}
const H = () => w.hist[Math.min(Math.round(yr), w.hist.length - 1)];
let buf = null;
function show(force) {
  if (!ready) return; const h = H(), s = Math.min(Math.floor(yr / STEP), snaps.length - 1), f = snaps[s + 1] ? clamp((yr - s * STEP) / STEP) : 0, id = s + Math.round(f * 2) / 2;
  if (force || id !== shown) { shown = id; const a = snaps[s], b = snaps[s + 1] || a, q = Math.round(f * 2) / 2; buf = buf || a.c.map(x => new Float32Array(x.length)); for (let t = 0; t < 12; t++) { const A = a.c[t], B = b.c[t], O = buf[t]; for (let i = 0; i < O.length; i++) O[i] = (A[i] + (B[i] - A[i]) * q) / 255; } SCENE.setState(buf, h.N, { human: w.S.human, km: h.km, rain: h.rain, burn: a.b }); snow(); }
  numbers(h);
}
function numbers(h) {
  $('yl').innerHTML = `<b>שנה ${Math.round(yr)}</b> ${w.S.human ? 'בלי אדם' : 'של מעקב'}`; const trees = h.c[0] + h.c[1] + h.c[2] + h.c[3] + h.c[4] + h.c[11];
  $('nowh').textContent = `${SN[key][0]}, שנה ${Math.round(yr)}`;
  $('kp').innerHTML = [[Math.round(trees * 100) + '%', 'כיסוי עצים'], [Math.round(h.rain), 'מ"מ גשם השנה'], [h.snow > 5 ? Math.round(h.snow) + ' ס"מ' : 'אין', 'שלג כבד השנה'], [h.springs, 'מעיינות זורמים מכ-90'], [h.km.toFixed(1), 'ק"מ נחל זורם בספטמבר'], [h.burned < 1 ? 'אין' : Math.round(h.burned) + ' קמ"ר', 'נשרפו השנה']].map(a => `<div><b>${a[0]}</b>${a[1]}</div>`).join('');
  $('leg').innerHTML = BANDS.map(b => `<div><i style="background:${b[1]}"></i>${b[0]}<b>${Math.round(100 * b[2].reduce((s, t) => s + h.c[t], 0))}%</b></div>`).join('');
  const li = FAUNA.filter(a => h.N[a.id] >= 1.5).sort((a, b) => h.N[b.id] - h.N[a.id]);
  $('fauna').innerHTML = li.map(a => `<div><span>${NM[a.id]}</span><b>${fmt(h.N[a.id])}</b></div>`).join(''); cursor();
}
/* stacked area */
let AX = null; function area() {
  const s = $('area'), W = s.clientWidth, Hh = s.clientHeight; if (!W || !w) return; const L = 4, Rr = 34, B = 20, tp = 6, x = y => W - Rr - y / YMAX * (W - L - Rr), y = v => tp + (1 - v) * (Hh - tp - B); AX = { x, W, L, Rr, tp, b: Hh - B }; // time runs right to left, like the text
  const hs = w.hist.filter((_, i) => i % 3 === 0 || i === w.hist.length - 1); let o = '', cum = hs.map(() => 0);
  for (const b of [...BANDS].reverse()) { const lo = cum; cum = hs.map((h, i) => lo[i] + b[2].reduce((q, t) => q + h.c[t], 0)); o += `<path fill="${b[1]}" stroke="#fbf7ee" stroke-width="1.5" d="M${hs.map((h, i) => x(h.y).toFixed(1) + ' ' + y(cum[i]).toFixed(1)).join('L')}L${hs.map((h, i) => x(h.y).toFixed(1) + ' ' + y(lo[i]).toFixed(1)).reverse().join('L')}Z"/>`; }
  for (const v of [0, .5, 1]) o += `<text x="${W}" y="${y(v) + 4}" font-size="13" fill="#655b48" text-anchor="start" direction="rtl">${v * 100}%</text>`; for (const v of [0, 100, 200, 300]) o += `<text x="${x(v)}" y="${Hh - 3}" font-size="13" fill="#655b48" text-anchor="${v === 300 ? 'start' : v ? 'middle' : 'end'}" direction="ltr">${v}</text>`;
  s.innerHTML = o + `<line id="cur" y1="${tp}" y2="${Hh - B}" stroke="#2a2419" stroke-width="2"/>`; cursor();
}
function cursor() { const c = $('cur'); if (c && AX) { c.setAttribute('x1', AX.x(yr)); c.setAttribute('x2', AX.x(yr)); } }
$('area').addEventListener('pointermove', e => { const r = $('area').getBoundingClientRect(), v = Math.round(clamp((AX.W - AX.Rr - (e.clientX - r.left)) / (AX.W - AX.L - AX.Rr)) * YMAX), h = w.hist[v]; if (!h) return; const t = $('tip'); t.hidden = false; t.innerHTML = `<b>שנה ${v}</b><br>` + BANDS.map(b => `${b[0]} ${Math.round(100 * b[2].reduce((s, q) => s + h.c[q], 0))}%`).join('<br>'); t.style.left = clamp(e.clientX - 90, 8, innerWidth - 200) + 'px'; t.style.top = Math.max(8, r.top - t.offsetHeight - 6) + 'px'; });
$('area').addEventListener('pointerleave', () => { $('tip').hidden = true; }); $('area').addEventListener('click', e => { const r = $('area').getBoundingClientRect(); setYear(clamp((AX.W - AX.Rr - (e.clientX - r.left)) / (AX.W - AX.L - AX.Rr)) * YMAX); });

/* time */
function setYear(v) { yr = Math.min(v, w.spin ? 0 : w.year); $('yr').value = yr; show(); }
function snow() { const h = ready ? H() : null, m = SCENE.st.month, cold = m === 11 || m < 2, v = forceSnow ? 1 : h && m === 0 && h.snow > 5 ? clamp(h.snow / 40, .3, 1) : 0; SCENE.snow(v); SCENE.st.falling = forceSnow; if (forceSnow && !cold) { forceSnow = false; marks(); SCENE.snow(0); SCENE.st.falling = false; } }
const icon = () => { $('play').innerHTML = playing ? '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 2h4v16H4zM12 2h4v16h-4z"/></svg>' : '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M16 2v16L3 10z"/></svg>'; $('play').setAttribute('aria-label', playing ? 'עצירת הזמן' : 'הפעלת הזמן'); };
$('play').onclick = () => { playing = !playing; if (playing && yr >= YMAX - 1) yr = 0; icon(); }; $('yr').oninput = e => { playing = false; icon(); setYear(+e.target.value); };
let lt = 0; setInterval(() => { const n = performance.now(), d = Math.min(.3, (n - lt) / 1000); lt = n; if (playing && ready) { setYear(yr + d * 6); if (yr >= YMAX) { playing = false; icon(); } } }, 120);
const setMonth = m => { SCENE.st.month = m; $('mo').value = m; const f = SCENE.FLOW.filter(f => f[1].includes(m)).map(f => f[0]); $('ml').innerHTML = `<b>${MON[m]}</b> ${f.length ? 'פורחים: ' + f.slice(0, 3).join(', ') : ''}`; snow(); SCENE.season(); };
const setHour = h => { SCENE.st.hour = h; $('hr').value = h; $('hl').innerHTML = `<b>${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}</b> שעה`; SCENE.light(); }; $('mo').oninput = e => setMonth(+e.target.value); $('hr').oninput = e => setHour(+e.target.value);

/* views */
const VIEWS = [['כל ההר', () => { SCENE.unfollow(); SCENE.fly(0, 0, 24000, .5, .62); }], ['נחל שורק', () => { SCENE.unfollow(); SCENE.flyLL(35.108, 31.756, 2600, .9, .33); }], ['בתוך החורש', () => { SCENE.unfollow(); SCENE.flyLL(35.0905, 31.7655, 34, 2.4, .17); }], ['ירושלים', () => { SCENE.unfollow(); SCENE.flyLL(35.215, 31.782, 2300, .2, .4); }],
  ['שלג', () => { forceSnow = !forceSnow; if (forceSnow) { SCENE.st.rain = false; setMonth(0); } snow(); }, () => forceSnow], ['גשם', () => { SCENE.st.rain = !SCENE.st.rain; if (SCENE.st.rain && forceSnow) { forceSnow = false; } snow(); SCENE.weather(); }, () => SCENE.st.rain], ['שמות', () => { SCENE.st.labels = !SCENE.st.labels; }, () => SCENE.st.labels]];
$('views').innerHTML = VIEWS.map((v, i) => `<button data-i="${i}">${v[0]}</button>`).join('') + '<button id="sheet">מידע</button>';
$('views').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'sheet') return $('app').classList.toggle('min'); VIEWS[b.dataset.i][1](); marks(); };
function marks() { document.querySelectorAll('#views [data-i]').forEach(b => { const f = VIEWS[b.dataset.i][2]; if (f) b.setAttribute('aria-pressed', !!f()); }); document.querySelectorAll('#scn button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key)); }
$('scn').innerHTML = Object.keys(SN).map(k => `<button data-k="${k}"><b>${SN[k][0]}</b><span>${SN[k][1]}</span></button>`).join(''); $('scn').onclick = e => { const b = e.target.closest('button'); if (b) { store.set('jw-scn', b.dataset.k); start(b.dataset.k); } };

/* tabs */
const TABS = [['now', 'מצב'], ['res', 'השוואה'], ['spec', 'מינים'], ['water', 'מים וסלע'], ['src', 'מקורות']];
$('nav').innerHTML = TABS.map(t => `<button role="tab" data-t="${t[0]}">${t[1]}</button>`).join(''); const tab = t => { for (const [k] of TABS) { $('t-' + k).hidden = k !== t; document.querySelector(`[data-t=${k}]`).setAttribute('aria-selected', k === t); } $('tabs').scrollTop = 0; if (t === 'now') area(); }; $('nav').onclick = e => { const b = e.target.closest('button'); if (b) tab(b.dataset.t); };

/* scenario comparison, from the Monte Carlo runs */
{ const Rz = RESULTS.s, last = k => Rz[k][Rz[k].length - 1], K = Object.keys(SN), bars = (f, mx, u) => K.map(k => { const v = f(k); return `<div class="row"><span>${SN[k][0].replace('לא היה אדם, ', '')}</span><u><i style="width:${100 * v[1] / mx}%"></i></u><b>${v[1]}${u}</b></div>`; }).join('');
  const v50 = Rz.vanish.find(o => o.y === 50).trees[1], v0 = Rz.vanish[0].trees[1], v100 = Rz.vanish.find(o => o.y === 100).trees[1];
  $('t-res').innerHTML = `<h2>בלי אדם היער חוזר תוך כמאה שנה. ההתחממות מבטלת את זה.</h2><p>אם האדם נעלם היום, כיסוי העצים עולה מ-${Math.round(v0)}% ל-${Math.round(v50)}% אחרי 50 שנה ול-${Math.round(v100)}% אחרי 100. עם פחות גשם הוא חוזר ל-${Math.round(last('warm').trees[1])}% בשנת 300.</p>
  <h3>כיסוי עצים בשנת 300</h3>${bars(k => last(k).trees.map(Math.round), 100, '%')}<h3>מעיינות זורמים, מכ-90</h3>${bars(k => last(k).springs, 90, '')}<h3>ק"מ נחל שזורמים גם בספטמבר</h3>${bars(k => last(k).km, 20, '')}
  <h3>חיות גדולות בשנת 300</h3><div class="scroll"><table><tr><th>תרחיש</th><th>צבי</th><th>יחמור</th><th>נמר</th><th>אריה</th><th>זאב</th></tr>${K.map(k => `<tr><td>${SN[k][0]}</td>${['gazelle','fallow','leopard','lion','wolf'].map(a => `<td>${fmt(last(k).N[a][1])}</td>`).join('')}</tr>`).join('')}</table></div>
  <p>ההר קטן מדי לטורפים גדולים לבדו. כ-4 אריות וכ-18 נמרים אינם אוכלוסייה שמחזיקה מעמד. הם יכלו להתקיים כאן רק כחלק משטח רציף עם הגליל, מדבר יהודה והירדן.</p><p class="n">חציון של ${RESULTS.seeds} הרצות לכל תרחיש, עם גשם, שריפות ושלג אקראיים.</p>`; }

/* species */
{ let g = 'all'; $('gch').innerHTML = [['all', 'הכול'], ...GROUPS].map(x => `<button data-g="${x[0]}">${x[1]}</button>`).join('');
  const draw = () => { const q = $('q').value.trim().toLowerCase(); document.querySelectorAll('#gch button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === g)); let o = '';
    for (const [id, nm, L] of GROUPS) { if (g !== 'all' && g !== id) continue; const r = L.filter(s => !q || (s[0] + s[1] + s[3] + nm).toLowerCase().includes(q)); if (r.length) o += `<h3>${nm}</h3>` + r.map(s => `<div class="sp0"><div class="t"><b>${s[0]}</b><em>${s[1]}</em></div><span class="tag"><i style="background:${ST[s[2]][1]}"></i>${ST[s[2]][0]}</span>${s[3] ? `<p>${s[3]} ${(s[4] || '').split(',').filter(Boolean).map(k => `<a href="${esc(SOURCES[k][1])}" target="_blank" rel="noopener">מקור</a>`).join(', ')}</p>` : ''}${RECORDS[s[1]] ? `<small>${RECORDS[s[1]][0] ? RECORDS[s[1]][0].toLocaleString('he-IL') + ' רשומות בתחום' + (RECORDS[s[1]][1] ? ', האחרונה ' + RECORDS[s[1]][1] : '') : 'אין אף רשומה בתחום'} (GBIF)</small>` : ''}${s[5] ? `<button class="go" data-a="${s[5]}">לראות בשטח</button>` : ''}</div>`).join(''); }
    $('slist').innerHTML = o || '<p>לא נמצא מין כזה בקטלוג.</p>'; };
  $('gch').onclick = e => { const b = e.target.closest('button'); if (b) { g = b.dataset.g; draw(); } }; $('q').oninput = draw; draw();
  $('slist').onclick = e => { const b = e.target.closest('.go'); if (!b || !ready) return; if (!(H().N[b.dataset.a] >= 1.5)) { b.textContent = 'לא קיים בתרחיש ובשנה האלה'; return; } if (SCENE.st.hour < 6 || SCENE.st.hour > 17) setHour(9); SCENE.goAnimal(b.dataset.a); if (innerWidth < 820) $('app').classList.add('min'); }; }

/* water and rock */
$('t-water').innerHTML = `<h2>נחלי איתן כמעט אין כאן, וזה טבעי</h2><p>הגשם מחלחל בגיר ובדולומיט ונעלם לאקוויפר. שכבות חוואר, בעיקר מוצא, עוצרות חלק מהמים, ובקו הזה יוצאים המעיינות. לכן הנחלים זורמים בחורף, ובקיץ נשארים רק קטעים קצרים ליד נביעות.</p>
<h3>מעיינות</h3><p>סקר רשות הטבע והגנים בדק 67 מתוך כ-90 מעיינות בין ירושלים לבית שמש. רק בשני שלישים מהם זרמו מים. במודל, בלי שאיבה ובלי נקבות, המספר עולה לכ-80. הנביעות עצמן היו קטנות ומפוזרות יותר: הנקבות והבריכות נחצבו בידי אדם.</p>
<h3>בריכות ודגים</h3><p>הבריכות הטבעיות הן בריכות סלע, שלוליות חורף ושקעים מתחת לנביעה. אגם בית זית הוא סכר, ובלי אדם הוא לא קיים. דגים מקומיים כנראה לא חיו בהר, כי אין רצף מים בקיץ. בלי דגים, הבריכות שייכות לדו-חיים.</p>
<h3>שלג</h3><p>שלג כבד יורד בערך אחת לשלוש-ארבע שנים, ומצטבר ל-30 עד 40 ס"מ. השיאים הזכורים הם פברואר 1950 ודצמבר 2013.</p><h3>גשם</h3><p>במרכז ירושלים יורדים 550 מ"מ בשנה, בקצה המערבי 650 ובמזרחי 450. השנה היבשה ביותר, 1959-60, הביאה 206 מ"מ, והגשומה ביותר, 1991-92, הביאה 1,134. המודל מגריל שנים בתוך הטווח הזה.</p>
<h2>מבנה ההר</h2><p>ההר הוא קמר רחב, חלק מקשת הקמטים הסורית. חבורת יהודה, בעובי של כ-800 מטר, נחשפת בו שכבה אחר שכבה ככל שיורדים אל הנחל.</p><div class="geo">${GEO.map(l => `<div><i style="background:${l[2]};height:100%"></i><span><b>${l[0]}</b>${l[1]}. ${l[4]}.</span></div>`).join('')}</div><p class="n">חתך סכמטי. לא נמצא מקור פתוח עם עובי מדויק לכל תצורה, ולכן הדופן בסצנה מצוירת ואינה מדידה.</p>`;

/* sources and honesty */
$('t-src').innerHTML = `<h2>מה מדוד, מה מחושב, מה משוער</h2><p><b>מדוד:</b> גובה פני השטח, וכיסוי הקרקע של 2021 לפי לוויין.</p><p><b>מחושב ונבדק:</b> קצב חזרת היער כויל מול הגליל, שם כיסוי העצים עלה מ-2% ל-41% ב-28 שנה. התאוששות האורן נבדקה מול הכרמל.</p><p><b>משוער:</b> צפיפות החיות, תדירות הברקים שמציתים, חלוקת הגשם במרחב, אורך הנחלים בקיץ וקצב קריסת הבניינים. לא נמצאו מדידות פתוחות, והערכים הם הנחות סבירות.</p><p><b>נבדק מול תצפיות:</b> לכל מין מוצג מספר הרשומות במאגר GBIF בתוך תחום המפה. מספר רשומות מעיד על נוכחות, לא על גודל האוכלוסייה.</p><p>השמות על המפה מוויקיפדיה. סטף, ליפתא ונבי סמואל מקורבים. מפת OpenStreetMap לא הייתה זמינה, ולכן חסרים מעיינות רבים.</p><h2>מקורות</h2><ul class="src">${Object.values(SOURCES).map(s => `<li><a href="${esc(s[1])}" target="_blank" rel="noopener">${s[0]}</a><br><small>${s[2]}</small></li>`).join('')}</ul>`;

/* go */
icon(); tab('now'); try { SCENE.init($('cv'), $('labels')); setMonth(2); setHour(8.5); const s = store.get('jw-scn'); start(SN[s] ? s : 'natural'); } catch (e) { console.error(e); $('lt').textContent = 'הדפדפן לא הצליח להפעיל תלת-ממד. המידע בלוח עדיין זמין.'; }
const ro2 = new ResizeObserver(() => area()); ro2.observe($('area'));
self.JW = { SCENE, setYear, setMonth, setHour, start, st: () => ({ yr, ready, year: w.year, key }) };
}
