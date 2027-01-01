// The stage every picture and button lives on: its size, its safe edges, and a quarter turn for phones whose app stays upright.
const el = document.querySelector('#stage'), probe = document.createElement('div'); probe.className = 'probe'; el.append(probe);
export const view = { w: innerWidth, h: innerHeight, rot: false, safe: { t: 0, r: 0, b: 0, l: 0 }, touch: matchMedia('(pointer:coarse)').matches || new URLSearchParams(location.search).has('touch') };
export function layout(turn) {
  const W = innerWidth, H = innerHeight; view.rot = !!turn && W < H; view.w = view.rot ? H : W; view.h = view.rot ? W : H;
  el.classList.toggle('rot', view.rot); el.style.width = view.w + 'px'; el.style.height = view.h + 'px';
  const s = getComputedStyle(probe), n = k => parseFloat(s[k]) || 0; view.safe = { t: n('paddingTop'), r: n('paddingRight'), b: n('paddingBottom'), l: n('paddingLeft') }; return view;
}
// Pointer position in stage pixels.
export const at = e => view.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
// Centre of an element in stage pixels; the turn keeps centres where they are.
export const mid = e => { const r = e.getBoundingClientRect(); return at({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); };
export const canFull = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
export const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
export const toggleFull = () => { const d = document, e = d.documentElement; try { const p = isFull() ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (e.requestFullscreen || e.webkitRequestFullscreen).call(e); p && p.catch && p.catch(() => { }); } catch { } };
