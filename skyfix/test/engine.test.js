import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnose, partPrice, issuesFor, MODELS, ISSUES, PARTS, SYMPTOMS, SYMPTOM_GROUPS, INCIDENTS, INCIDENT_GROUPS, TIERS, SERIES } from '../public/engine.js';

test('water landing points to water damage with high severity', () => {
  const r = diagnose({ model: 'mini3', incident: 'water', symptoms: ['corrosion'] });
  assert.equal(r.likely[0].id, 'water');
  assert.equal(r.severity, 'high');
  assert.ok(r.parts.some((p) => p.id === 'cleaning'));
});

test('crash with gimbal overload and tilted horizon points to the gimbal', () => {
  const r = diagnose({ model: 'air3', incident: 'crash', symptoms: ['err_gimbal', 'horizon_tilt'] });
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
  const r = diagnose({ model: 'neo', incident: 'water', symptoms: ['corrosion', 'no_power', 'lens_damage', 'no_video', 'err_motor'] });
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
  for (const m of MODELS) {
    assert.ok(TIERS[m.tier], `${m.id}: tier`);
    assert.ok(SERIES.includes(m.series), `${m.id}: series`);
  }
  const groups = new Set(SYMPTOM_GROUPS.map((g) => g.id));
  for (const s of SYMPTOMS) assert.ok(groups.has(s.group), `${s.id}: group`);
  assert.equal(new Set(MODELS.map((m) => m.id)).size, MODELS.length, 'duplicate model id');
  // every symptom leads somewhere
  for (const s of sym) assert.ok(ISSUES.some((i) => i.symptoms[s]), `orphan symptom ${s}`);
});

test('Lito 1 and Lito X1 are supported', () => {
  for (const id of ['lito1', 'litox1']) {
    const r = diagnose({ model: id, incident: 'crash', symptoms: ['props_broken'] });
    assert.equal(r.likely[0].id, 'props');
  }
});

test('model features gate issues: no LiDAR fault on a drone without LiDAR', () => {
  const mini3 = MODELS.find((m) => m.id === 'mini3');
  const air3s = MODELS.find((m) => m.id === 'air3s');
  assert.ok(!issuesFor(mini3).some((i) => i.id === 'lidar'));
  assert.ok(issuesFor(air3s).some((i) => i.id === 'lidar'));
  assert.ok(!issuesFor(mini3).some((i) => i.id === 'guards'));
});

test('calibration-first faults do not raise the low estimate', () => {
  const r = diagnose({ model: 'mini4pro', incident: 'sudden', symptoms: ['err_compass'] });
  assert.equal(r.likely[0].id, 'compass');
  const compass = r.parts.find((p) => p.id === 'compass');
  assert.equal(compass.certain, false);
  assert.ok(r.price.min < compass.min + 200);
});

test('sea water on a mini drone points to replacing it', () => {
  const r = diagnose({ model: 'mini3', incident: 'sea', symptoms: [] });
  assert.equal(r.likely[0].id, 'saltwater');
  assert.equal(r.verdict, 'replace');
});

test('a torn flex cable is far cheaper than a new camera', () => {
  const cable = diagnose({ model: 'mavic3', incident: 'crash', symptoms: ['no_video'] });
  assert.equal(cable.likely[0].id, 'gimbal_cable');
  assert.ok(cable.price.min < partPrice('camera', 'pro').min);
});

test('sand landing with grinding motor points to motor cleaning', () => {
  const r = diagnose({ model: 'air3', incident: 'sand', symptoms: ['motor_noise', 'sand_inside'] });
  assert.equal(r.likely[0].id, 'motor_dirt');
});

test('every incident is grouped and leads to at least one issue', () => {
  const groups = new Set(INCIDENT_GROUPS.map((g) => g.id));
  for (const inc of INCIDENTS) {
    assert.ok(groups.has(inc.group), `${inc.id}: group`);
    assert.ok(ISSUES.some((i) => (i.incidents[inc.id] || 0) >= 2), `orphan incident ${inc.id}`);
  }
  assert.equal(new Set(INCIDENTS.map((i) => i.id)).size, INCIDENTS.length, 'duplicate incident id');
  assert.equal(new Set(ISSUES.map((i) => i.id)).size, ISSUES.length, 'duplicate issue id');
});

test('new incidents point to the right fault', () => {
  const top = (input) => diagnose({ model: 'mini4pro', ...input }).likely[0]?.id;
  assert.equal(top({ incident: 'wire', symptoms: ['tangled'] }), 'tangled');
  assert.equal(top({ incident: 'cold', symptoms: ['err_low_volt'] }), 'battery_cold');
  assert.equal(top({ incident: 'cold', symptoms: ['fog_lens'] }), 'condensation');
  assert.equal(top({ incident: 'heat', symptoms: ['err_overheat'] }), 'thermal');
  assert.equal(top({ incident: 'storage', symptoms: ['battery_dead'] }), 'battery_deep');
  assert.equal(top({ incident: 'charging', symptoms: ['charger_issue'] }), 'charger');
  assert.equal(top({ incident: 'update', symptoms: ['no_connect'] }), 'fw_brick');
  assert.equal(top({ incident: 'after_service', symptoms: ['flips_takeoff'] }), 'wrong_props');
  assert.equal(top({ incident: 'dropped', symptoms: ['err_gimbal'] }), 'gimbal_mech');
  assert.equal(top({ incident: 'flyaway', symptoms: ['rth_wrong'] }), 'gps');
  assert.equal(top({ incident: 'sudden', symptoms: ['gimbal_cover'] }), 'gimbal_lock');
});

test('free fixes start cheap: GEO zone, wrong props and a cold battery cost only the check', () => {
  for (const [incident, symptoms] of [['sudden', ['err_nfz']], ['after_service', ['flips_takeoff']], ['cold', ['err_low_volt']]]) {
    const r = diagnose({ model: 'air3', incident, symptoms });
    assert.ok(r.price.min <= 400, `${incident}: ${r.price.min}`);
    assert.equal(r.verdict, 'repair');
  }
});

test('landing legs only exist on drones that have them', () => {
  const neo = MODELS.find((m) => m.id === 'neo');
  const mini4pro = MODELS.find((m) => m.id === 'mini4pro');
  assert.ok(!issuesFor(neo).some((i) => i.id === 'landing_gear'));
  assert.ok(issuesFor(mini4pro).some((i) => i.id === 'landing_gear'));
});

test('weather incidents do not blame parts they cannot touch', () => {
  const r = diagnose({ model: 'mini4pro', incident: 'cold', symptoms: ['err_low_volt', 'fog_lens'] });
  const ids = [...r.likely, ...r.possible].map((i) => i.id);
  assert.ok(!ids.includes('props'), ids.join(','));
  assert.ok(ids.includes('battery_cold') && ids.includes('condensation'));
});
