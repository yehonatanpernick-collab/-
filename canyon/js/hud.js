// Head up display drawn on a 2D canvas over the 3D view.
import * as THREE from 'three';

const G = '#9dffc4', R = '#ff5a48', A = '#ffc24d';
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();

export class Hud {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth; this.h = innerHeight;
    this.cv.width = this.w * d; this.cv.height = this.h * d;
    this.g.setTransform(d, 0, 0, d, 0, 0);
  }
  clear() { this.g.clearRect(0, 0, this.w, this.h); }

  project(p, camera) {
    _v.copy(p).applyMatrix4(camera.matrixWorldInverse);
    const behind = _v.z > 0;
    _v.applyMatrix4(camera.projectionMatrix);
    let x = (_v.x * 0.5 + 0.5) * this.w, y = (-_v.y * 0.5 + 0.5) * this.h;
    if (behind) { x = this.w - x; y = this.h - y; }
    return { x, y, on: !behind && x > 0 && x < this.w && y > 0 && y < this.h, behind };
  }

  text(s, x, y, size = 13, color = G, align = 'center') {
    const g = this.g;
    g.font = `600 ${size}px Rubik, system-ui, sans-serif`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.direction = /[\u0590-\u05FF]/.test(s) ? 'rtl' : 'ltr';
    if (align === 'right') g.textAlign = 'right';
    g.fillStyle = color; g.fillText(s, x, y);
  }

  line(...p) {
    const g = this.g;
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  }

  draw(S) {
    const g = this.g, w = this.w, h = this.h, { player: me, camera } = S;
    this.clear();
    const small = Math.min(w, h) < 520;
    const u = small ? 0.75 : 1;
    g.save();
    g.lineWidth = 1.5; g.strokeStyle = G; g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 4;

    me.forward(_f);
    // boresight and flight path marker
    const nose = this.project(_v.copy(me.pos).addScaledVector(_f, 900).clone(), camera);
    if (!nose.behind) {
      this.line(nose.x - 16, nose.y, nose.x - 6, nose.y, nose.x - 3, nose.y + 6, nose.x, nose.y, nose.x + 3, nose.y + 6, nose.x + 6, nose.y, nose.x + 16, nose.y);
      // horizon and pitch ladder
      const heading = Math.atan2(_f.x, -_f.z);
      const pitchNow = Math.asin(THREE.MathUtils.clamp(_f.y, -1, 1)) * 180 / Math.PI;
      g.save(); g.globalAlpha = 0.55;
      for (let deg = -60; deg <= 60; deg += 10) {
        if (Math.abs(deg - pitchNow) > 22) continue;
        const rad = deg * Math.PI / 180;
        const dir = new THREE.Vector3(Math.sin(heading) * Math.cos(rad), Math.sin(rad), -Math.cos(heading) * Math.cos(rad));
        const side = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading));
        const at = k => this.project(me.pos.clone().addScaledVector(dir, 900).addScaledVector(side, k), camera);
        const span = deg === 0 ? 260 : 120;
        const a = at(-span), b = at(-50), c = at(50), d = at(span);
        if (a.behind || d.behind) continue;
        if (deg < 0) g.setLineDash([6, 5]);
        this.line(a.x, a.y, b.x, b.y); this.line(c.x, c.y, d.x, d.y);
        g.setLineDash([]);
        if (deg) this.text(String(deg), d.x + 14, d.y, 10);
      }
      g.restore();
    }

    // speed / altitude
    const kts = Math.round(me.speed * 1.944), alt = Math.round(me.pos.y * 3.281), agl = Math.max(0, Math.round(me.pos.y - S.ground));
    const tape = (x, label, value, sub) => {
      g.strokeRect(x - 40 * u, h / 2 - 16 * u, 80 * u, 32 * u);
      this.text(String(value), x, h / 2 + 1, 18 * u);
      this.text(label, x, h / 2 - 28 * u, 11 * u);
      this.text(sub, x, h / 2 + 30 * u, 11 * u, agl < 60 && x > w / 2 ? A : G);
    };
    const off = Math.min(w * (S.touch && w > h ? 0.25 : 0.36), 330);
    tape(w / 2 - off, 'KNOTS', kts, `${me.gees.toFixed(1)} G`);
    tape(w / 2 + off, 'ALT FT', alt, `${agl} m AGL`);

    // heading tape
    const hdg = (Math.atan2(_f.x, -_f.z) * 180 / Math.PI + 360) % 360;
    const span = small && w < h ? 28 : 40;
    for (let d = -span; d <= span; d += 1) {
      const a = Math.round(hdg) + d;
      if (a % 10) continue;
      const x = w / 2 + (a - hdg) * 4 * u, lab = ((a % 360) + 360) % 360;
      this.line(x, 40, x, 46);
      this.text(lab % 90 === 0 ? 'NESW'[lab / 90] : String(lab / 10 | 0), x, 30, 11);
    }
    this.line(w / 2, 50, w / 2 - 5, 58, w / 2 + 5, 58, w / 2, 50);

    // targets
    for (const e of S.enemies) {
      if (!e.alive) continue;
      const p = this.project(e.pos, camera), dist = e.pos.distanceTo(me.pos);
      const locked = S.target === e;
      const col = locked && S.lock >= 1 ? R : locked ? A : '#ff9d8c';
      g.strokeStyle = col;
      if (p.on) {
        const s = THREE.MathUtils.clamp(5200 / dist, 11, 46);
        g.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
        this.text(dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, p.x, p.y + s + 11, 11, col);
        if (locked) {
          if (S.lock >= 1) { this.line(p.x, p.y - s - 9, p.x + s + 9, p.y, p.x, p.y + s + 9, p.x - s - 9, p.y, p.x, p.y - s - 9); this.text('LOCK', p.x, p.y - s - 20, 13, R); }
          else if (S.lock > 0) { g.beginPath(); g.arc(p.x, p.y, s + 12, -Math.PI / 2, -Math.PI / 2 + S.lock * 6.283); g.stroke(); }
          if (dist < 1500) {   // lead computing gun sight
            const t = dist / 1050;
            const lead = this.project(e.pos.clone().addScaledVector(e.vel, t).addScaledVector(me.vel, -0.0), camera);
            if (lead.on) { g.beginPath(); g.arc(lead.x, lead.y, 7, 0, 6.283); g.stroke(); this.line(p.x, p.y, lead.x, lead.y); }
          }
        }
      } else {
        const a = Math.atan2(p.y - h / 2, p.x - w / 2), rad = Math.min(w, h) * (S.touch ? 0.27 : 0.36);
        const x = w / 2 + Math.cos(a) * rad, y = h / 2 + Math.sin(a) * rad;
        g.beginPath();
        g.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
        g.lineTo(x + Math.cos(a + 2.5) * 8, y + Math.sin(a + 2.5) * 8);
        g.lineTo(x + Math.cos(a - 2.5) * 8, y + Math.sin(a - 2.5) * 8);
        g.closePath(); g.stroke();
      }
    }
    g.strokeStyle = G;
    if (S.hit && !nose.behind) {   // hit marker
      g.strokeStyle = '#fff'; g.lineWidth = 2.5;
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) this.line(nose.x + a * 8, nose.y + b * 8, nose.x + a * 17, nose.y + b * 17);
      g.strokeStyle = G; g.lineWidth = 1.5;
    }

    // radar
    const rr = 62 * u, rx = rr + (S.touch ? 14 : 18), ry = S.touch ? rr + 60 : h - rr - 18;
    g.save();
    g.fillStyle = 'rgba(8,22,18,.45)';
    g.beginPath(); g.arc(rx, ry, rr, 0, 6.283); g.fill(); g.stroke();
    g.globalAlpha = 0.35;
    g.beginPath(); g.arc(rx, ry, rr / 2, 0, 6.283); g.stroke();
    this.line(rx - rr, ry, rx + rr, ry); this.line(rx, ry - rr, rx, ry + rr);
    g.globalAlpha = 1;
    _r.set(-_f.z, 0, _f.x).normalize(); _u.set(_f.x, 0, _f.z).normalize();
    const blip = (p, col, s) => {
      _v.subVectors(p, me.pos);
      let x = _v.dot(_r) / 5000 * rr, y = -_v.dot(_u) / 5000 * rr;
      const l = Math.hypot(x, y); if (l > rr - 4) { x *= (rr - 4) / l; y *= (rr - 4) / l; }
      g.fillStyle = col; g.fillRect(rx + x - s / 2, ry + y - s / 2, s, s);
    };
    S.enemies.forEach(e => e.alive && blip(e.pos, R, 6));
    S.missiles.forEach(m => m.team !== 0 && blip(m.pos, A, 4));
    g.fillStyle = G;
    g.beginPath(); g.moveTo(rx, ry - 6); g.lineTo(rx + 4, ry + 5); g.lineTo(rx - 4, ry + 5); g.fill();
    g.restore();

    // stores and airframe
    const sx = w - (S.touch ? 20 : 24), sy = S.touch ? 70 : h - 92, al = 'right';
    const hp = Math.max(0, me.health);
    const bw = (S.touch ? 130 : 170) * u, bx = sx - bw;
    if (S.mode === 'combat') {
      this.text(`טילים ${'▮'.repeat(S.ammo)}${'▯'.repeat(6 - S.ammo)}   נורים ${S.flares}`, sx, sy + (S.touch ? 0 : 22), (S.touch ? 14 : 13) * u, G, al);
      g.strokeRect(bx, sy + (S.touch ? 14 : 42), bw, 9);
      g.fillStyle = hp > 50 ? G : hp > 25 ? A : R;
      g.fillRect(bx + 2, sy + (S.touch ? 16 : 44), (bw - 4) * hp / 100, 5);
      this.text(`שלד ${Math.round(hp)}%`, sx, sy + (S.touch ? 34 : 62), 12 * u, g.fillStyle, al);
      this.text(`ניקוד ${S.score}`, w - 20, 26, 18 * u, '#fff', 'right');
      this.text(`גל ${S.wave}  ·  אויבים ${S.enemies.filter(e => e.alive).length}`, w - 20, 48, 12 * u, G, 'right');
    } else {
      this.text('טיסה חופשית', w - 20, 26, 16 * u, '#fff', 'right');
      this.text(`ניקוד ${S.score}`, w - 20, 48, 13 * u, G, 'right');
    }

    if (S.lowBonus > 1) this.text(`טיסת קניון ×${S.lowBonus}`, w / 2, h * 0.72, 17 * u, A);
    const blink = (S.time * 5 | 0) % 2;
    if (S.incoming && blink) this.text('⚠ טיל נכנס — שחרר נורים [G]', w / 2, h * 0.24, 19 * u, R);
    if (S.pullUp && blink) this.text('PULL UP — משוך למעלה', w / 2, h * 0.31, 22 * u, R);
    if (S.message && S.messageT > 0) {
      g.globalAlpha = Math.min(1, S.messageT);
      this.text(S.message, w / 2, h * 0.18, 24 * u, '#fff');
    }
    g.restore();
  }
}
