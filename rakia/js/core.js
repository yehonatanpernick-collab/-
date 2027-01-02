// Shared renderer plumbing: global uniforms, fullscreen passes, render targets, loaders.
import * as THREE from 'three';
export const WORLD = 65536;                 // metres across the map
export const H_STEP = 0.075, H_BASE = -600; // height quantisation
export const U = {};                        // every shared uniform lives here, referenced by all materials
export const u = (name, value) => { const e = U[name]; if (!e) U[name] = { value }; else if (value != null && e.value == null) e.value = value; return U[name]; };
export const pick = (...names) => { const o = {}; for (const n of names) { if (!U[n]) U[n] = { value: null }; o[n] = U[n]; } return o; };

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.Camera();
export const FS_VERT = `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler3D; precision highp usampler2D; precision highp samplerCube; precision highp sampler2DShadow;\n`;

export class Pass {
  constructor(frag, uniforms = {}, opt = {}) {
    this.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VERT, fragmentShader: HEAD + frag, uniforms, defines: opt.defines || {}, depthTest: false, depthWrite: false, blending: opt.blending ?? THREE.NoBlending, transparent: !!opt.blending });
    if (opt.blending === THREE.CustomBlending) Object.assign(this.material, { blendSrc: opt.src, blendDst: opt.dst, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(tri, this.material); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  get uniforms() { return this.material.uniforms; }
  render(r, target, clear = false) { r.setRenderTarget(target); r.autoClear = clear; r.render(this.scene, fsCam); }
}
export function rt(w, h, o = {}) {
  const t = new THREE.WebGLRenderTarget(w, h, { format: o.format ?? THREE.RGBAFormat, type: o.type ?? THREE.HalfFloatType, minFilter: o.min ?? THREE.LinearFilter, magFilter: o.mag ?? THREE.LinearFilter, wrapS: o.wrap ?? THREE.ClampToEdgeWrapping, wrapT: o.wrapT ?? o.wrap ?? THREE.ClampToEdgeWrapping, depthBuffer: !!o.depth, stencilBuffer: false, generateMipmaps: !!o.mips, samples: o.samples ?? 0, count: o.count ?? 1, colorSpace: THREE.NoColorSpace });
  if (o.internal) for (const x of t.textures) x.internalFormat = o.internal;
  if (o.aniso) for (const x of t.textures) x.anisotropy = o.aniso;
  return t;
}
// ---- loading with byte progress ----
export const progress = { total: 0, done: 0, label: '', on: null };
// Every binary file also has a twin written as plain text (base64, same name + .txt): some places a page can be opened from refuse binary files.
const BIN = /\.(glb|bin)$/; let asText = false;
function fromText(a) {
  const T = new Uint8Array(128), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; for (let i = 0; i < 64; i++) T[A.charCodeAt(i)] = i; let n = a.length; while (n && (a[n - 1] === 61 || a[n - 1] < 33)) n--;
  const o = new Uint8Array(Math.floor(n * 3 / 4)); for (let i = 0, j = 0; i < n; i += 4) { const v = T[a[i]] << 18 | T[a[i + 1]] << 12 | T[a[i + 2]] << 6 | T[a[i + 3]]; o[j++] = v >> 16; o[j++] = v >> 8; o[j++] = v; } return o;
}
export async function fetchBytes(url, size = 0) {
  if (!BIN.test(url)) return download(url, size, 3); const good = b => { if (url.endsWith('.glb') ? b[0] !== 103 || b[1] !== 108 || b[2] !== 84 : size && b.length !== size) throw new Error(url + ' damaged'); return b; }; let first;
  if (!asText) { try { return good(await download(url, size, 2)); } catch (e) { first = e; } }
  try { const b = good(fromText(await download(url + '.txt', size, 2))); asText = true; return b; } catch (e) { throw first || e; }
}
async function download(url, size, tries) {
  progress.total += size; let last = 0; const bump = n => { progress.done += n - last; last = n; progress.on && progress.on(); };
  for (let k = 1; ; k++) {
    try {
      const r = await fetch(url); if (!r.ok) throw Object.assign(new Error(url + ' ' + r.status), { no: r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429 });
      if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); bump(size || b.byteLength); return new Uint8Array(b); }
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (size) bump(Math.min(n, size)); }
      const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } if (size) bump(size); return out;
    } catch (e) { bump(0); if (e.no || k >= tries) throw e; await new Promise(s => setTimeout(s, 500 * k)); }
  }
}
const BM = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
// Picture bytes to an ImageBitmap of the wanted size; browsers without resize support go through a canvas.
export async function decode(blob, size = 0) {
  let b; try { b = await createImageBitmap(blob, size ? { ...BM, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : BM); } catch { b = await createImageBitmap(blob); }
  if (size && b.width !== size) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, size, size); b.close && b.close(); b = c; } return b;
}
export async function bitmap(url, bytes, size = 0) { return decode(new Blob([await fetchBytes(url, bytes)]), size); }
export function bitmapPixels(bm, w = bm.width, h = bm.height) { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; }
let direct = null; // whether pictures can be copied straight into array textures: tried once, because some browsers store nothing
function stored(gl, g, size, im) { let bad = gl.getError(); const fb = gl.createFramebuffer(), n = 16, k = (size >> 1) - n / 2, a = new Uint8Array(n * n * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, g, 0, 0); if (!bad && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { gl.readPixels(k, k, n, n, gl.RGBA, gl.UNSIGNED_BYTE, a); const p = bitmapPixels(im, size, size); let got = 0, want = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) { got += a[(y * n + x) * 4 + c]; want += p[((k + y) * size + k + x) * 4 + c]; } bad = want > 768 && got < want * 0.25; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.getError(); return !bad; }
// 2D array texture filled layer by layer from images, with GPU mipmaps
export function arrayTexture(renderer, images, size, { srgb = false, aniso = 4 } = {}) {
  const gl = renderer.getContext(), t = new THREE.DataArrayTexture(null, size, size, images.length);
  const g = gl.createTexture(), levels = Math.floor(Math.log2(size)) + 1;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, g); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, images.length);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  const put = (i, d) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
  images.forEach((im, i) => { const px = im.data; if (px) return put(i, px); if (direct !== false) { try { put(i, im); } catch { direct = false; } if (i === 0 && direct === null) direct = stored(gl, g, size, im); } if (direct === false) put(i, new Uint8Array(bitmapPixels(im, size, size).buffer)); });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const ex = gl.getExtension('EXT_texture_filter_anisotropic'); if (ex && aniso > 1) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(ex.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  adopt(renderer, t, g); return t;
}
// picture with a fourth channel of its own (never through a canvas, which would multiply it in)
export function pixelTexture(r, px, n, { srgb = false, aniso = 4 } = {}) { const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; r.initTexture(t); t.image = { data: null, width: n, height: n }; return t; }
export function adopt(renderer, t, g) { const p = renderer.properties.get(t); p.__webglTexture = g; p.__webglInit = true; p.__version = t.version = 1; t.isRenderTargetTexture = true; renderer.resetState(); }
export function imageTexture(renderer, im, { srgb = false, aniso = 4, repeat = true, mips = true, nearest = false } = {}) {
  const t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = mips; t.minFilter = nearest ? THREE.NearestFilter : mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; renderer.initTexture(t); return t;
}
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const smooth = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Every object made on the graphics chip is noted, so that a change of graphics can empty the one context completely
// before filling it again. A phone has no memory for a second context next to the first: it closes the page instead.
export function tracked(gl) {
  if (gl.rakiaWipe) return gl.rakiaWipe;
  const live = ['Texture', 'Buffer', 'Framebuffer', 'Renderbuffer', 'Program', 'Shader', 'VertexArray', 'Sampler', 'Query', 'TransformFeedback'].map(k => {
    const set = new Set(), make = gl['create' + k].bind(gl), del = gl['delete' + k].bind(gl);
    gl['create' + k] = (...a) => { const o = make(...a); if (o) set.add(o); return o; }; gl['delete' + k] = o => { set.delete(o); del(o); }; return { set, del };
  });
  const wipe = () => {
    gl.useProgram(null); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    for (const t of [gl.ARRAY_BUFFER, gl.ELEMENT_ARRAY_BUFFER, gl.PIXEL_PACK_BUFFER, gl.PIXEL_UNPACK_BUFFER, gl.UNIFORM_BUFFER, gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, gl.TRANSFORM_FEEDBACK_BUFFER]) gl.bindBuffer(t, null);
    for (let i = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1; i >= 0; i--) { gl.activeTexture(gl.TEXTURE0 + i); for (const t of [gl.TEXTURE_2D, gl.TEXTURE_CUBE_MAP, gl.TEXTURE_3D, gl.TEXTURE_2D_ARRAY]) gl.bindTexture(t, null); gl.bindSampler(i, null); }
    for (const { set, del } of live) { for (const o of set) del(o); set.clear(); }
    for (const c of [gl.BLEND, gl.CULL_FACE, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.RASTERIZER_DISCARD]) gl.disable(c);
    gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ZERO); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
    for (const [k, v] of [[gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_IMAGE_HEIGHT, 0], [gl.UNPACK_SKIP_PIXELS, 0], [gl.UNPACK_SKIP_ROWS, 0], [gl.UNPACK_SKIP_IMAGES, 0], [gl.PACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v);
    gl.flush(); return live.reduce((n, l) => n + l.set.size, 0);
  };
  wipe.count = () => live.reduce((n, l) => n + l.set.size, 0); return (gl.rakiaWipe = wipe);
}
// things shared by every renderer: let the old one forget them
export const forgetShared = () => tri.dispose();
