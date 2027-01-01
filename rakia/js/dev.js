// Developer page: renders fixed views for screenshots. window.shot(view) -> after n frames the canvas holds the image.
import * as THREE from 'three';
import { U } from './core.js';
import { Engine } from './render/engine.js';
import { PRESETS } from './quality.js';
import { World } from './world/world.js';
const qs = new URLSearchParams(location.search), q = { ...PRESETS[qs.get('q') || 'high'], scale: +(qs.get('scale') || 1) };
const W = +(qs.get('w') || 960), H = +(qs.get('h') || 540); window.U = U; window.THREE = THREE;
(async () => {
  try {
    const t0 = performance.now(); const eng = window.eng = new Engine(document.getElementById('c'), q); const sizes = {}; const wd = new World(); await Promise.all([wd.load('./data/', sizes), eng.textures('./data/', sizes)]); eng.setWorld(wd); window.wd = wd;
    const mods = (qs.get('m') || '').split(',').filter(Boolean); if (qs.get('a') || mods.includes('life')) { const { AirLayer } = await import('./air/craft.js'); eng.air = new AirLayer(eng); }
    for (const m of mods) { const x = await import((m === 'life' ? './world/' : './render/') + m + '.js'); await x.install(eng, wd); } if (eng.air) eng.add(eng.air);
    if (qs.get('a')) { const { loadCraft } = await import('./air/craft.js'); const { FLEET } = await import('./air/fleet.js'); window.setCraft = async k => { eng.air.craft = await loadCraft(eng, k, FLEET[k], './data/', {}); return 1; }; await window.setCraft(qs.get('a')); }
    eng.resize(W, H); eng.setSky(+(qs.get('t') || 15)); window.loadMs = performance.now() - t0;
    window.shot = async v => { const t = performance.now(); if (v.t != null) eng.setSky(v.t); if (v.u) for (const k in v.u) { const x = U[k]; if (x.value && x.value.set) x.value.set(...v.u[k]); else x.value = v.u[k]; } eng.post.reset = 1; eng.frame = 0; const p = new THREE.Vector3(...(v.p || [0, 1000, 0])); if (v.agl) p.y = Math.max(0, wd.height(p.x, p.z)) + v.p[1]; if (v.craft && v.craft !== eng.air.craft.key) await window.setCraft(v.craft); let st = null; if (eng.air && v.c) { const c = v.c, cp = new THREE.Vector3(...c.p); if (c.agl) cp.y += Math.max(0, wd.height(cp.x, cp.z)); const cq = new THREE.Quaternion().setFromEuler(new THREE.Euler((c.pitch || 0) * Math.PI / 180, -(c.hdg || 0) * Math.PI / 180, -(c.roll || 0) * Math.PI / 180, 'YXZ')); st = { pos: cp, quat: cq, rpm: c.rpm ?? 1, burner: c.ab || 0 }; eng.air.craft.set({ ail: 0, elev: 0, rud: 0, flap: 0, gear: 0, ...(c.ctl || {}) }); if (v.orbit) { const o = v.orbit, a = (o[0]) * Math.PI / 180, b = o[1] * Math.PI / 180, d = o[2]; p.set(cp.x - Math.sin(a) * Math.cos(b) * d, cp.y + Math.sin(b) * d, cp.z + Math.cos(a) * Math.cos(b) * d); v.hdg = o[0]; v.pitch = -o[1]; } if (v.eye) { p.set(...v.eye).applyQuaternion(cq).add(cp); } eng.air.cockpit = !!v.eye; eng.air.near = v.eye ? 0.03 : 0.2; }
      eng.craftPose = st ? dt => eng.air.craft.update(st, dt) : null; const quat = v.eye ? st.quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((v.look || [0, 0])[1] * Math.PI / 180, -(v.look || [0, 0])[0] * Math.PI / 180, 0, 'YXZ'))) : new THREE.Quaternion().setFromEuler(new THREE.Euler((v.pitch || 0) * Math.PI / 180, -(v.hdg || 0) * Math.PI / 180, 0, 'YXZ')); for (let i = 0; i < (v.n || 6); i++) { eng.render(v.dt ?? 0.016, { pos: p, quat, fov: v.fov || 60, near: v.near || Math.min(40, Math.max(0.7, (p.y - Math.max(0, wd.height(p.x, p.z))) * 0.12)), air: null }); await new Promise(s => setTimeout(s, 0)); } eng.gl.finish(); return { ms: performance.now() - t, nodes: eng.terrain.count, calls: eng.r.info.render.calls, tris: eng.r.info.render.triangles }; };
    window.ready = 1;
  } catch (e) { console.error(e.stack || e); window.ready = -1; }
})();
