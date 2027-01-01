import { decodeHeights } from './heightDecode.js';
self.onmessage = async e => { const r = await decodeHeights(e.data); self.postMessage(r, [r.q.buffer, r.mn.buffer, r.mx.buffer]); };
