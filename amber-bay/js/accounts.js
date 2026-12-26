// Players' accounts: a name and a password open that player's own saved game.
// The save is encrypted with a key made from the password (PBKDF2 + AES-GCM), so neither the password nor a readable save is kept anywhere.
// It is kept on this device, and also in the viewer's private area of the artifact's database when that is available.
const LS = 'amberbay-u-', REM = 'amberbay-in', ITER = 210000, ME = Math.random().toString(36).slice(2), GAP = 20000;
const te = new TextEncoder(), td = new TextDecoder(), b64 = u => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); }, un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, put = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); return true; } catch { return false; } };
export const acc = { id: null, name: '', cloud: false, local: true, clash: null, onClash: null, onState: null };
let key = null, salt = '', data = null, base = 0, known = true, sess = 0, busy = null, dirty = false, pushT = 0, timer = 0, last = null;
const late = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, undefined))]);
// the viewer's own corner of the database: private to them, so a shared link never mixes players' saves
const cloud = (async () => { try { const c = window.claude; if (!c?.use) return null; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); const id = db && user && await user.id(); return id ? n => db.doc(`data/users/${id}/acc-${n}`) : null; } catch { return null; } })();
const fetchRec = async id => { const c = await cloud; if (!c) return null; const s = await c(id).get(); if (s.exists) return s.data(); if (s.metadata?.fromCache) throw new Error('offline'); return null; };
// → record, null (nothing there or no cloud), or undefined (no answer in time)
const ask = (id, ms = 9000) => late(fetchRec(id).catch(() => undefined), ms);
const good = r => r && typeof r.ct === 'string' && typeof r.iv === 'string' && typeof r.salt === 'string' && r.it >= 1000 && r.it <= 2e6 ? r : null;
export const cleanName = n => n.normalize('NFKC').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
const idOf = async n => [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('amber-bay|' + n.toLowerCase())))].slice(0, 14).map(v => v.toString(16).padStart(2, '0')).join('');
const derive = async (pw, sl, it) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: un(sl), iterations: it }, await crypto.subtle.importKey('raw', te.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
const open = async (r, k) => { try { return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(r.iv) }, k, un(r.ct)))); } catch { return null; } };
const seal = async v => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { v: 1, salt, it: ITER, iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(v))))), t: Date.now(), d: ME }; };
const state = () => acc.onState?.();
async function begin(id, name, k, sl, d, b, seen, stay) { acc.id = id; acc.name = name; acc.clash = null; key = k; salt = sl; data = d; base = b; known = seen; sess++; pushT = 0; last = null; dirty = false; if (stay !== undefined) put(REM, stay ? { id, n: name, k: b64(new Uint8Array(await crypto.subtle.exportKey('raw', k))), s: sl } : null); acc.cloud = !!await late(cloud, 1) && seen; if (!acc.cloud) { const s = sess; cloud.then(c => { if (c && s === sess) push(); }); } state(); return { ok: true, data: d }; }
// what is known about a name on this device and in the cloud, newest first
async function find(id) { const l = good(get(LS + id)), c = await ask(id); return { l, c: good(c), seen: c !== undefined && !!await late(cloud, 1), late: c === undefined, all: [l, good(c)].filter(Boolean).sort((a, b) => b.t - a.t) }; }
export async function signIn(name, pw, stay) {
  name = cleanName(name); const id = await idOf(name), f = await find(id); if (!f.all.length) return { err: f.late ? 'late' : 'none' };
  const ks = {}; for (const r of f.all) { const k = ks[r.salt] ||= await derive(pw, r.salt, r.it), d = await open(r, k); if (d) return begin(id, d.n || name, k, r.salt, d, f.c?.t || 0, f.seen, !!stay); } return { err: 'wrong' };
}
export async function signUp(name, pw, stay, first) {
  name = cleanName(name); const id = await idOf(name), f = await find(id); if (f.all.length) return { err: 'taken' }; const sl = b64(crypto.getRandomValues(new Uint8Array(16))), d = { n: name, ...first };
  const r = await begin(id, name, await derive(pw, sl, ITER), sl, d, 0, f.seen, !!stay); await write(true); return r;
}
export async function resume() {
  const m = get(REM); if (!m?.id || !m.k) return null; try { const k = await crypto.subtle.importKey('raw', un(m.k), 'AES-GCM', true, ['encrypt', 'decrypt']), f = await find(m.id); for (const r of f.all) { const d = await open(r, k); if (d) return begin(m.id, d.n || m.n, k, r.salt, d, f.c?.t || 0, f.seen); } } catch { } return null;
}
export const keep = v => { if (!acc.id) return; data = { ...data, ...v, n: acc.name }; dirty = true; write(false); };
export const flush = () => acc.id ? write(true) : Promise.resolve();
export async function signOut() { await late(flush(), 4000); put(REM, null); acc.id = null; acc.name = ''; key = data = null; sess++; clearTimeout(timer); timer = 0; state(); }
// one write at a time: first here, then (at most every 20 seconds) to the cloud
async function write(now) {
  if (busy) { await busy; if (!dirty && !now) return; } const s = sess; busy = (async () => { if (dirty || !last) { dirty = false; const r = await seal(data); if (s !== sess) return; last = r; acc.local = put(LS + acc.id, r); } })(); try { await busy; } catch { } finally { busy = null; }
  if (s !== sess) return; const wait = pushT + GAP - Date.now(); if (now || wait <= 0) { clearTimeout(timer); timer = 0; await push(); } else timer ||= setTimeout(() => { timer = 0; push(); }, wait);
}
let pushing = null;
async function push() { if (pushing) return pushing; pushing = push1().finally(() => pushing = null); return pushing; }
async function push1() {
  const s = sess, c = await late(cloud, 1); if (!c || !acc.id || acc.clash) { state(); return; } pushT = Date.now();
  try {
    const r = good(await fetchRec(acc.id)); if (s !== sess) return;
    // someone played this account elsewhere since we last looked: never write over it without asking
    if (r && r.d !== ME && r.t > base) { const d = await open(r, key); if (s !== sess) return; if (!known && last && r.t === last.t) base = r.t; else { acc.clash = { t: r.t, data: d }; acc.cloud = false; state(); acc.onClash?.(acc.clash); return; } }
    known = true; if (!last) last = await seal(data); if (s !== sess) return; if (last.t !== base) { await c(acc.id).set(last); if (s !== sess) return; base = last.t; } acc.cloud = true;
  } catch { if (s === sess) acc.cloud = false; } if (s === sess) state();
}
// after a clash: take the copy from the other device, or keep the one being played
export function settle(take) { const q = acc.clash; if (!q) return null; if (take && !q.data) return null; acc.clash = null; base = q.t; if (take) data = q.data; dirty = true; write(true); return take ? q.data : null; }
