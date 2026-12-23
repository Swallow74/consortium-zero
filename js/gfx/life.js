// Vita di contorno (solo visiva): traffico volante, droni, tram sopraelevato, vapore, uccelli di luce.
import { hash2, clamp } from '../util.js';
import { T } from '../map.js';

export class Life {
  setup(game, city, th, night) {
    const m = (this.m = game.map); this.city = city; this.night = night; this.g = game; this.fly = []; this.drones = [];
    const roads = []; for (let x = 0; x < m.w; x++) { let n = 0; for (let y = 0; y < m.h; y++) if (m.kind[y * m.w + x] === T.ROAD) n++; if (n > m.h * 0.45) roads.push([1, x + 0.5]); }
    for (let y = 0; y < m.h; y++) { let n = 0; for (let x = 0; x < m.w; x++) if (m.kind[y * m.w + x] === T.ROAD) n++; if (n > m.w * 0.45) roads.push([0, y + 0.5]); }
    if (!roads.length) roads.push([0, m.h * 0.5], [1, m.w * 0.5]);
    for (let i = 0; i < 16; i++) { const [v, p] = roads[(i * 7) % roads.length], s = i % 2 ? 1 : -1; this.fly.push({ v, p: p + s * 0.7, s, h: 6.2 + (i % 4) * 1.15 + (v ? 0.5 : 0), o: hash2(i, 3, 8) * 200, sp: 4.5 + hash2(i, 4, 8) * 4, c: ['#8a93a5', '#b03a4a', '#2f6fa8', '#d0a040', '#3a4256', '#c8ccd4'][i % 6] }); }
    for (let i = 0; i < 3; i++) this.drones.push({ x: m.w * (0.25 + i * 0.25), y: m.h * (0.3 + (i % 2) * 0.35), tx: 0, ty: 0, t: 0, d: 0 });
    this.tram = { L: 2 * (m.w + m.h) + 24, s: 0 };
  }
  update(dt, r) {
    const { props, fx, lm, time: t } = r, m = this.m, g = this.g, span = Math.max(m.w, m.h) + 90, combat = g.heat > 0 || g.alarm;
    for (const f of this.fly) {
      const q = ((t * f.sp + f.o) % span) - 45, a = f.s > 0 ? q : (f.v ? m.h : m.w) - q, x = f.v ? f.p : a, y = f.v ? a : f.p, h = f.h + Math.sin(t * 0.7 + f.o) * 0.12, dir = f.v ? (f.s > 0 ? Math.PI / 2 : -Math.PI / 2) : f.s > 0 ? 0 : Math.PI;
      if (Math.hypot(x - r.camera.position.x, h - r.camera.position.y, y - r.camera.position.z) < r.dist * 0.72) continue; // mai davanti all'obiettivo
      props.draw('spinner', x, h, y, Math.PI / 2 - dir, { c1: f.c, c2: '#ff9a4d', roll: Math.sin(t * 0.5 + f.o) * 0.05 }); const fx_ = Math.cos(dir), fy = Math.sin(dir);
      fx.pAdd.push(x + fx_ * 0.85, h + 0.2, y + fy * 0.85, 0.3, 0xfff0d0, 0.5 * this.night, 0, 0); fx.pAdd.push(x - fx_ * 0.9, h + 0.22, y - fy * 0.9, 0.24, 0xff2020, 0.8, 0, 0);
      if (this.night > 0.4) lm.add(x, y, 2.4, '#7a90b0', 0.12);
    }
    for (const d of this.drones) {
      d.t -= dt; if (d.t <= 0) { d.t = 5 + Math.random() * 7; const hot = combat && Math.random() < 0.7 ? g.agents.find((a) => a.alive) : null; d.tx = clamp((hot ? hot.x : d.x) + (Math.random() - 0.5) * (hot ? 5 : 18), 2, m.w - 2); d.ty = clamp((hot ? hot.y : d.y) + (Math.random() - 0.5) * (hot ? 5 : 18), 2, m.h - 2); }
      const dx = d.tx - d.x, dy = d.ty - d.y, l = Math.hypot(dx, dy) || 1, sp = Math.min(1.7, l * 0.8); d.x += (dx / l) * sp * dt; d.y += (dy / l) * sp * dt; if (l > 0.3) d.d += Math.atan2(Math.sin(Math.atan2(dy, dx) - d.d), Math.cos(Math.atan2(dy, dx) - d.d)) * Math.min(1, dt * 2);
      const roof = this.city.roof[clamp(d.y | 0, 0, m.h - 1) * m.w + clamp(d.x | 0, 0, m.w - 1)] || 0; d.h = (d.h ?? 3.4) + (Math.max(3.2, roof + 0.8) - (d.h ?? 3.4)) * Math.min(1, dt * 1.2); const h = d.h + Math.sin(t * 1.7 + d.x) * 0.08;
      props.draw('drone', d.x, h, d.y, Math.PI / 2 - d.d, { c1: '#5a6478', c2: combat ? '#ff4d5a' : '#37e1ff', s: 1.35, pitch: sp * 0.12 });
      fx.pAdd.push(d.x, h, d.y, 0.22, combat ? 0xff3040 : 0x37c8ff, 0.7, 0, 0); if (roof < 0.5) { const c = combat ? 0xff8080 : 0xbfe4ff; fx.cone.push(d.x, h, d.y, 1.15, c, h, 0, 0); lm.add(d.x, d.y, 1.7, combat ? '#ff7070' : '#a8d8ff', 0.8); }
    }
    if (this.tram && this.night !== undefined) { // tram che gira attorno all'isola, sull'acqua
      const T2 = this.tram, o = 4, W = m.w + 2 * o, H = m.h + 2 * o; T2.s = (T2.s + dt * 7) % (2 * (W + H)); const at = (s) => { s = ((s % (2 * (W + H))) + 2 * (W + H)) % (2 * (W + H)); return s < W ? [s - o, -o, 0] : s < W + H ? [m.w + o, s - W - o, Math.PI / 2] : s < 2 * W + H ? [m.w + o - (s - W - H), m.h + o, Math.PI] : [-o, m.h + o - (s - 2 * W - H), -Math.PI / 2]; };
      for (let i = 0; i < 4; i++) { const [x, y, d] = at(T2.s - i * 4.3); props.draw('tram', x, 1.55, y, Math.PI / 2 - d, { c1: '#5a6a86', c2: '#ff9a4d' }); }
    }
    for (const [x, z] of this.city.steam) { if (Math.abs(x - r.cam.x) + Math.abs(z - r.cam.y) > r.dist * 1.3) continue; for (let i = 0; i < 5; i++) { const k = (t * 0.22 + i / 5 + x * 0.37) % 1; fx.pMix.push(x + Math.sin(t * 0.6 + i + x) * 0.08 * k + k * 0.25, 0.1 + k * 1.5, z + k * 0.12, 0.1 + k * 0.42, 0x9aa6b8, 0.20 * Math.sin(k * Math.PI), 0, i * 1.7 + x); } }
    for (const [x, y, z] of this.city.blink) { const p = (t * 0.7 + x * 0.13) % 1; if (p < 0.35) fx.pAdd.push(x, y, z, 0.38, 0xff2030, 1.3 * Math.sin((p / 0.35) * Math.PI), 0, 0); }
  }
}
