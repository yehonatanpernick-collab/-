// Phones may stop the graphics, or the whole page, at any moment. This notices, comes back lighter when the device could not cope, and keeps the flight.
import { store } from './store.js';
const K = 'rakia.alive', TAB = 'rakia.tab', ORDER = ['ultra', 'high', 'med', 'low'], lower = q => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(q) + 1)];
const get = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch { return null; } }, put = v => { try { if (v) localStorage.setItem(K, JSON.stringify(v)); else localStorage.removeItem(K); } catch { } };
export class Safe {
  constructor(g, canvas) {
    this.g = g; this.seen = performance.now(); this.q = ''; try { this.tab = sessionStorage.getItem(TAB) || String(Math.random()).slice(2, 9); sessionStorage.setItem(TAB, this.tab); } catch { this.tab = 'x'; }
    document.addEventListener('visibilitychange', () => { this.seen = performance.now(); if (document.hidden) { put(null); g.snap(); } else if (g.lost) this.again(); else this.beat(); }); addEventListener('pagehide', () => { put(null); g.snap(); });
    this.attach(canvas);
  }
  attach(canvas) { canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (canvas.isConnected) this.lostNow(); /* one we let go of ourselves does not count */ }); }
  // a mark that exists only while the page is alive and in view; finding it at the start means the last run died in front of the player
  beat() { if (this.q && !document.hidden) put({ tab: this.tab, q: this.q, t: Date.now() }); }
  start(q) { const m = get(); if (m && ORDER.includes(m.q) && (m.tab === this.tab || Date.now() - m.t > 15000)) { if (store.cfg.quality === 'auto') { this.lighter(m.q); q = store.auto; this.note = 1; } else this.note = 2; } this.q = q; this.beat(); return q; }
  lighter(q) { if (store.cfg.quality !== 'auto') return; /* the player's own choice is never overruled */ store.auto = lower(q); store.save(); }
  lostNow() { // the graphics chip let go: after a visit to another app that is normal, in the middle of a flight it means too much was asked of it
    const g = this.g; if (g.lost) return; g.snap(); g.lost = 1; const away = document.hidden || performance.now() - this.seen < 8000; if (!away && this.q) this.lighter(this.q); put(null); const n = Date.now(), L = (store.lost || []).filter(t => n - t < 240000); L.push(n); store.lost = L; if (store.keep && n - store.keep.at < 9000) store.keep.back = n; store.save(); this.tries = L.length; if (g.ready) { g.touch.show(false); g.ui.hush(); g.hud.clear(); g.ui.show('lost'); } this.again();
  }
  again() { if (this.tries > 3 || document.hidden) return; clearTimeout(this.tm); this.tm = setTimeout(() => location.reload(), this.g.ready ? 1400 : 300); }
}
