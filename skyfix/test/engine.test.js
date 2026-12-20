import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnose, partPrice, MODELS, ISSUES, PARTS, SYMPTOMS, INCIDENTS } from '../public/engine.js';

test('water landing points to water damage with high severity', () => {
  const r = diagnose({ model: 'mini3', incident: 'water', symptoms: ['corrosion'] });
  assert.equal(r.likely[0].id, 'water');
  assert.equal(r.severity, 'high');
  assert.ok(r.parts.some((p) => p.id === 'cleaning'));
});

test('crash with gimbal overload and tilted horizon points to the gimbal', () => {
  const r = diagnose({ model: 'air3', incident: 'crash', symptoms: ['gimbal_overload', 'horizon_tilt'] });
  assert.equal(r.likely[0].id, 'gimbal_mech');
  assert.ok(r.zones.includes('gimbal'));
});

test('broken prop alone is a cheap repair', () => {
  const r = diagnose({ model: 'mini4pro', incident: 'tree', symptoms: ['props_broken'] });
  assert.equal(r.likely[0].id, 'props');
  assert.equal(r.verdict, 'repair');
  assert.ok(r.price.max < 400, `max ${r.price.max}`);
});

test('incident alone never makes an issue "likely"', () => {
  const r = diagnose({ model: 'mini3', incident: 'crash', symptoms: [] });
  assert.equal(r.likely.length, 0);
  assert.ok(r.possible.length > 0);
});

test('price range is consistent and min <= max', () => {
  for (const m of MODELS) for (const inc of INCIDENTS) {
    const r = diagnose({ model: m.id, incident: inc.id, symptoms: SYMPTOMS.slice(0, 5).map((s) => s.id) });
    assert.ok(r.price.min > 0 && r.price.min <= r.price.max, `${m.id}/${inc.id}`);
  }
});

test('shared parts are counted once', () => {
  // props issue and arm issue both need props
  const r = diagnose({ model: 'mini3', incident: 'crash', symptoms: ['props_broken', 'arm_damage'] });
  assert.equal(r.parts.filter((p) => p.id === 'props').length, 1);
});

test('pro tier parts cost more than mini tier', () => {
  assert.ok(partPrice('camera', 'pro').min > partPrice('camera', 'mini').min);
});

test('heavy damage on a cheap drone suggests replacing it', () => {
  const r = diagnose({ model: 'neo', incident: 'water', symptoms: ['corrosion', 'no_power', 'lens_damage', 'no_video', 'motor_error'] });
  assert.equal(r.verdict, 'replace');
});

test('photo symptoms count as evidence and unknown ids are ignored', () => {
  const r = diagnose({ model: 'mini3', photoSymptoms: ['lens_damage', 'not_a_symptom'] });
  assert.equal(r.likely[0].id, 'camera');
});

test('no evidence gives an inspect verdict', () => {
  const r = diagnose({ model: 'mini3' });
  assert.equal(r.verdict, 'inspect');
  assert.equal(r.parts.length, 0);
});

test('unknown model throws', () => {
  assert.throws(() => diagnose({ model: 'phantom99' }), /unknown model/);
});

test('data integrity: every issue references known parts, incidents and symptoms', () => {
  const inc = new Set(INCIDENTS.map((i) => i.id));
  const sym = new Set(SYMPTOMS.map((s) => s.id));
  for (const i of ISSUES) {
    i.parts.forEach((p) => assert.ok(PARTS[p], `${i.id}: part ${p}`));
    Object.keys(i.incidents).forEach((k) => assert.ok(inc.has(k), `${i.id}: incident ${k}`));
    Object.keys(i.symptoms).forEach((k) => assert.ok(sym.has(k), `${i.id}: symptom ${k}`));
  }
  // every symptom leads somewhere
  for (const s of sym) assert.ok(ISSUES.some((i) => i.symptoms[s]), `orphan symptom ${s}`);
});
