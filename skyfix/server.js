// SkyFix server: serves the site from ./public and the photo analysis endpoint.
// Usage: npm install && npm start  ->  http://localhost:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzePhoto, PhotoAnalysisError, MAX_IMAGE_BYTES } from './src/photo-analysis.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'",
};

// Simple per-IP limit for the paid endpoint: 10 photos per 10 minutes.
const hits = new Map();
function allowed(ip, limit = 10, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) { hits.set(ip, recent); return false; }
  recent.push(now); hits.set(ip, recent);
  return true;
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, ...SECURITY_HEADERS });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readJson(req, limit) {
  let size = 0; const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new PhotoAnalysisError('image too large', 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new PhotoAnalysisError('invalid json', 400); }
}

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (url.pathname === '/api/analyze-photo') {
      if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      if (!allowed(req.socket.remoteAddress || 'unknown')) return send(res, 429, { error: 'busy, try again soon' });
      try {
        // base64 grows the image by 4/3; leave room for the JSON around it.
        const body = await readJson(req, Math.ceil(MAX_IMAGE_BYTES * 1.4) + 4096);
        const result = await analyzePhoto({ imageBase64: body.image, mediaType: body.mediaType, model: body.model });
        return send(res, 200, result);
      } catch (err) {
        if (err instanceof PhotoAnalysisError) return send(res, err.status, { error: err.message });
        console.error('photo analysis failed:', err);
        return send(res, 500, { error: 'internal error' });
      }
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed', 'text/plain');
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'forbidden', 'text/plain');
    try {
      const data = await readFile(file);
      send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream');
    } catch {
      send(res, 404, 'not found', 'text/plain');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const PORT = Number(process.env.PORT) || 3000;
  createServer().listen(PORT, () => console.log(`SkyFix: http://localhost:${PORT}`));
}
