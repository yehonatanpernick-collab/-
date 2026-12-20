import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.js';
import { sanitize } from '../src/photo-analysis.js';

// Run without credentials so no test can reach the paid API.
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_AUTH_TOKEN;

let server, base;
test.before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('serves the site', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.match(await res.text(), /SkyFix/);
  for (const f of ['/app.js', '/engine.js', '/drone.js', '/styles.css', '/favicon.svg', '/drone3d.js', '/vendor/three.module.min.js', '/vendor/RoomEnvironment.js', '/vendor/RoundedBoxGeometry.js']) {
    assert.equal((await fetch(base + f)).status, 200, f);
  }
});

test('blocks path traversal', async () => {
  const res = await fetch(base + '/..%2f..%2fpackage.json');
  assert.ok([403, 404].includes(res.status), String(res.status));
});

test('photo endpoint rejects GET', async () => {
  assert.equal((await fetch(base + '/api/analyze-photo')).status, 405);
});

test('photo endpoint rejects bad input before calling the API', async () => {
  const post = (body) => fetch(base + '/api/analyze-photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  assert.equal((await post('not json')).status, 400);
  assert.equal((await post(JSON.stringify({ image: 'aGk=', mediaType: 'image/gif' }))).status, 400);
  assert.equal((await post(JSON.stringify({ image: '', mediaType: 'image/jpeg' }))).status, 400);
});

test('sanitize drops unknown symptoms and junk fields', () => {
  const out = sanitize({ is_drone: true, summary: 'x', findings: [{ part: 'מדחף', damage: 'שבור' }, { part: 1 }], symptoms: ['props_broken', 'hack', 'props_broken'], extra: 1 });
  assert.deepEqual(out, { is_drone: true, summary: 'x', findings: [{ part: 'מדחף', damage: 'שבור' }], symptoms: ['props_broken'] });
});
