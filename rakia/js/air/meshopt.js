// Plain JavaScript reader for EXT_meshopt_compression, used only where a browser or page refuses WebAssembly.
// Covers what the models here use: triangle lists, attributes, and the octahedral filter for normals.
const zig = v => v & 1 ? ~(v >>> 1) : v >>> 1;
function attributes(dst, count, stride, src) {
  if (src[0] !== 0xa0) throw new Error('meshopt: vertex header'); const block = Math.min((0x2000 / stride) & ~15, 256), d = new Uint8Array(16), last = src.slice(src.length - stride); let o = 1;
  for (let base = 0; base < count; base += block) {
    const n = Math.min(count - base, block), groups = (n + 15) >> 4, head = (groups + 3) >> 2;
    for (let b = 0; b < stride; b++) { const h = o; o += head; for (let g = 0; g < groups; g++) { const mode = src[h + (g >> 2)] >>> ((g & 3) << 1) & 3;
      if (mode === 0) d.fill(0); else if (mode === 3) { d.set(src.subarray(o, o + 16)); o += 16; } else { const bits = mode << 1, per = 8 / bits, top = (1 << bits) - 1, s = o; o += 16 / per; for (let m = 0; m < 16; m++) { let v = src[s + Math.floor(m / per)] >>> (8 - bits - (m % per) * bits) & top; if (v === top) v = src[o++]; d[m] = v; } }
      for (let m = 0; m < 16; m++) { const e = base + g * 16 + m; if (e >= count) break; dst[e * stride + b] = last[b] += zig(d[m]); } } }
  }
}
function triangles(dst, count, stride, src) {
  if (src[0] !== 0xe1) throw new Error('meshopt: index header'); const out = stride === 2 ? new Uint16Array(dst.buffer, dst.byteOffset, count) : new Uint32Array(dst.buffer, dst.byteOffset, count), tris = count / 3, aux = src.length - 16; let co = 1, da = 1 + tris, next = 0, last = 0, w = 0; const E = new Uint32Array(32), V = new Uint32Array(16);
  const leb = () => { let n = 0; for (let i = 0; ; i += 7) { const b = src[da++]; n |= (b & 127) << i; if (b < 128) return n; } }, idx = () => last += zig(leb()), pv = v => { V.copyWithin(1, 0, 15); V[0] = v; }, pe = (a, b) => { E.copyWithin(2, 0, 30); E[0] = a; E[1] = b; };
  for (let i = 0; i < tris; i++) { const c0 = src[co++], hi = c0 >>> 4, lo = c0 & 15; let a, b, c;
    if (hi < 15) { a = E[hi * 2]; b = E[hi * 2 + 1]; if (lo === 0) pv(c = next++); else if (lo < 13) c = V[lo]; else if (lo === 13) pv(c = --last); else if (lo === 14) pv(c = ++last); else pv(c = idx()); pe(c, b); pe(a, c); }
    else { const far = lo >= 14, e = far ? src[da++] : src[aux + lo], z = e >>> 4, q = e & 15; if (far && e === 0) next = 0; a = lo === 15 ? idx() : next++; const zn = z === 0 || (far && z === 15), qn = q === 0 || (far && q === 15); b = z === 0 ? next++ : zn ? idx() : V[z - 1]; c = q === 0 ? next++ : qn ? idx() : V[q - 1]; pv(a); if (zn) pv(b); if (qn) pv(c); pe(b, a); pe(c, b); pe(a, c); }
    out[w++] = a; out[w++] = b; out[w++] = c; }
}
function octahedral(dst, count, stride) { const t = stride === 4 ? new Int8Array(dst.buffer, dst.byteOffset, count * 4) : new Int16Array(dst.buffer, dst.byteOffset, count * 4), M = stride === 4 ? 127 : 32767; for (let i = 0; i < count * 4; i += 4) { let x = t[i] / t[i + 2], y = t[i + 1] / t[i + 2]; const z = 1 - Math.abs(x) - Math.abs(y), k = Math.max(-z, 0); x -= x >= 0 ? k : -k; y -= y >= 0 ? k : -k; const h = M / Math.hypot(x, y, z); t[i] = Math.round(x * h); t[i + 1] = Math.round(y * h); t[i + 2] = Math.round(z * h); } }
export const MeshoptPlain = { supported: true, ready: Promise.resolve(), decodeGltfBuffer(dst, count, stride, src, mode, filter) { if (mode === 'ATTRIBUTES') { attributes(dst, count, stride, src); if (filter === 'OCTAHEDRAL') octahedral(dst, count, stride); else if (filter && filter !== 'NONE') throw new Error('meshopt: ' + filter); } else if (mode === 'TRIANGLES') triangles(dst, count, stride, src); else throw new Error('meshopt: ' + mode); } };
