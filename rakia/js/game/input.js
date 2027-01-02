// One input state from keyboard, gamepad, touch and mouse. Values: pitch (+ nose up), roll (+ right), yaw (+ right), throttle 0..1.
import { clamp } from '../core.js';
import { view, at } from './screen.js';
const PRESS = { KeyF: 'flap', KeyG: 'gear', KeyC: 'cam', KeyV: 'cockpit', KeyP: 'photo', KeyR: 'restart', KeyH: 'hud', Escape: 'pause', KeyM: 'map', Enter: 'ok', KeyO: 'mouse' };
export class Input {
  constructor(el, cfg) {
    this.el = el; this.cfg = cfg; this.keys = new Set(); this.ev = []; this.kx = 0; this.ky = 0; this.kr = 0; this.throttle = 0; this.touch = { on: false, x: 0, y: 0, r: 0, brake: 0, thr: null }; this.look = { x: 0, y: 0, z: 0, t: 9, held: false }; this.pad = null; this.btn = []; this.active = false; this.mouse = { on: false, x: 0, y: 0 }; this.last = 'key';
    addEventListener('keydown', e => { if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return; if (this.active && /^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (!e.repeat) { this.keys.add(e.code); if (PRESS[e.code]) this.ev.push(PRESS[e.code]); } this.last = 'key'; });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.look.held = false; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keys.clear(); this.ev.push('hidden'); } });
    this.attach(el);
  }
  // the picture surface: a new one comes with every change of graphics
  attach(el) {
    this.el = el; let id = null, px = 0, py = 0; const pts = new Map(); let pinch = 0; // dragging the picture looks around
    el.addEventListener('pointerdown', e => { const q = at(e); pts.set(e.pointerId, q); if (id === null) { id = e.pointerId; [px, py] = q; this.look.held = true; } try { el.setPointerCapture(e.pointerId); } catch { } });
    el.addEventListener('pointermove', e => { const [x, y] = at(e); if (e.pointerType === 'mouse') { this.mouse.x = clamp((x / view.w * 2 - 1) * 1.35, -1, 1); this.mouse.y = clamp((y / view.h * 2 - 1) * 1.35, -1, 1); } if (pts.has(e.pointerId)) pts.set(e.pointerId, [x, y]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.look.z += (pinch - d) * 0.006; pinch = d; return; } if (e.pointerId !== id) return; const k = 0.0042; this.look.x += (x - px) * k; this.look.y += (y - py) * k; this.look.t = 0; px = x; py = y; });
    const up = e => { pts.delete(e.pointerId); pinch = 0; if (e.pointerId === id) { id = null; this.look.held = false; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', e => { this.look.z += Math.sign(e.deltaY) * 0.12; e.preventDefault(); }, { passive: false }); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  take() { const e = this.ev; this.ev = []; return e; }
  k(...c) { return c.some(x => this.keys.has(x)) ? 1 : 0; }
  update(dt) {
    const toward = (v, t, up, down) => { const r = (t === 0 || Math.sign(t) !== Math.sign(v) ? down : up) * dt; return v + clamp(t - v, -r, r); };
    const ix = this.k('ArrowRight') - this.k('ArrowLeft'), iy = (this.k('ArrowDown') - this.k('ArrowUp')) * (this.cfg.invert ? -1 : 1), ir = this.k('KeyD') - this.k('KeyA'); this.kx = toward(this.kx, ix, 2.6, 6); this.ky = toward(this.ky, iy, 2.2, 6); this.kr = toward(this.kr, ir, 2.2, 5);
    const th = this.k('KeyW', 'PageUp', 'ShiftLeft') - this.k('KeyS', 'PageDown'); let tt = this.throttle + th * dt * 0.55; let p = this.ky, r = this.kx, y = this.kr, b = this.k('Space', 'KeyB'), lx = 0, ly = 0;
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected && g.axes.length >= 2) : null; this.pad = gp; if (gp) { const dz = v => { const a = Math.abs(v); return a < 0.11 ? 0 : Math.sign(v) * ((a - 0.11) / 0.89) ** 1.5; }, B = i => gp.buttons[i] ? gp.buttons[i].value : 0; const gx = dz(gp.axes[0]), gy = dz(gp.axes[1]); r += gx; p += gy * (this.cfg.invert ? -1 : 1); lx = dz(gp.axes[2] || 0); ly = dz(gp.axes[3] || 0); y += B(5) - B(4); tt += (B(7) - B(6)) * dt * 0.7; b = Math.max(b, B(2)); const map = { 0: 'flap', 1: 'gear', 3: 'cam', 9: 'pause', 8: 'restart', 12: 'photo', 11: 'cockpit' }; gp.buttons.forEach((q, i) => { if (q.pressed && !this.btn[i] && map[i]) this.ev.push(map[i]); this.btn[i] = q.pressed; }); if (gx || gy) this.last = 'pad'; }
    const t = this.touch; if (t.on) { p += t.y * (this.cfg.invert ? -1 : 1); r += t.x; y += t.r; b = Math.max(b, t.brake); if (t.thr !== null) { tt = t.thr; t.thr = null; } }
    if (this.mouse.on && !this.look.held) { const c = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.06) ** 1.35; r += c(this.mouse.x); p += c(this.mouse.y) * (this.cfg.invert ? -1 : 1); }
    if (lx || ly) { this.look.x -= lx * dt * 2.4; this.look.y -= ly * dt * 1.8; this.look.t = 0; } this.look.t += this.look.held ? 0 : dt; const s = this.cfg.sens ?? 1; this.throttle = clamp(tt, 0, 1); this.pitch = clamp(p * s, -1, 1); this.roll = clamp(r * s, -1, 1); this.yaw = clamp(y, -1, 1); this.brake = clamp(b, 0, 1); return this;
  }
}
