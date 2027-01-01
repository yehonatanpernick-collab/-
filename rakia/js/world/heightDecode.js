// Inflates the height residuals and undoes the gradient predictor. Runs in a worker, or on the page where workers are refused.
export async function decodeHeights(bytes) {
  const N = 4096, s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const b = new Uint8Array(await new Response(s).arrayBuffer()), n = N * N, q = new Uint16Array(n);
  for (let y = 0; y < N; y++) {
    const w = y * N; let a, c, b0;
    for (let x = 0; x < N; x++) {
      const i = w + x, z = (b[i] << 8) | b[n + i]; let p;
      if (x === 0) p = y ? q[i - N] : 0;
      else if (y === 0) { a = q[i - 1]; p = a; }
      else { a = q[i - 1]; b0 = q[i - N]; c = q[i - N - 1]; const mx = a > b0 ? a : b0, mn = a > b0 ? b0 : a; p = c >= mx ? mn : c <= mn ? mx : a + b0 - c; }
      q[i] = p + ((z >> 1) ^ -(z & 1));
    }
  }
  // min/max per 128 m leaf for terrain culling
  const L = 512, mn = new Uint16Array(L * L), mx = new Uint16Array(L * L);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { let lo = 65535, hi = 0; for (let y = 0; y < 9; y++) { const r = Math.min(j * 8 + y, N - 1) * N; for (let x = 0; x < 9; x++) { const v = q[r + Math.min(i * 8 + x, N - 1)]; if (v < lo) lo = v; if (v > hi) hi = v; } } mn[j * L + i] = lo; mx[j * L + i] = hi; }
  return { q, mn, mx };
}
