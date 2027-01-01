// A small page server that lives exactly as long as the check that uses it.
// MODE=strict adds the restrictions of a hosted page and refuses WebAssembly. MODE=text refuses .glb and .bin and serves the text twins from TWINS=<folder>.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../..', import.meta.url)), TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const STRICT = "default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; worker-src 'self' blob:; form-action 'none'; base-uri 'none'";
export async function serve(mode = process.env.MODE || '') {
  if (process.env.BASE) return process.env.BASE;
  const s = createServer(async (q, r) => {
    const path = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''), ext = extname(path), h = { 'Content-Type': TYPE[ext] || 'application/octet-stream' }; if (mode === 'strict') h['Content-Security-Policy'] = STRICT;
    if (mode === 'text' && (ext === '.glb' || ext === '.bin')) { r.writeHead(403); return r.end(); }
    try { const b = await readFile(join(mode === 'text' && /\.(glb|bin)\.txt$/.test(path) ? process.env.TWINS : ROOT, path.endsWith('/') ? path + 'index.html' : path)); r.writeHead(200, { ...h, 'Content-Length': b.length }); r.end(b); } catch { r.writeHead(404); r.end(); }
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok)); s.unref(); return 'http://127.0.0.1:' + s.address().port;
}
