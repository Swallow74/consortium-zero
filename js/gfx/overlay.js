// Interfaccia nel mondo disegnata in 2D sopra il WebGL: barre vita, stati, testi, marcatori, mirino.
import { WEAPONS } from '../data.js';
import { clamp, TAU } from '../util.js';

const FONT = '"Rajdhani", "Avenir Next Condensed", "Segoe UI", system-ui, sans-serif';
export class Overlay {
  constructor(r) { this.r = r; this.cv = document.createElement('canvas'); this.cv.id = 'overlay'; this.cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; r.cv.after(this.cv); this.ctx = this.cv.getContext('2d'); }
  resize(w, h) { this.cv.width = w; this.cv.height = h; }
  clear() { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); }

  draw() {
    this.clear(); const r = this.r, g = r.game, c = this.ctx, d = r.dpr, W = this.cv.width, H = this.cv.height;
    c.textAlign = 'center'; c.lineJoin = 'round';
    const inS = (p, m = 60) => p.x > -m && p.x < W + m && p.y > -m && p.y < H + m && p.f > 0;
    for (const v of g.vehicles) {
      if (!v.alive) continue; const p = r.w2s(v.x, v.y, 1.15); if (!inS(p)) continue; const k = r.pxu(p.f);
      if (v.hp < v.maxHp) this.bar(p.x, p.y, 0.95 * k, v.hp / v.maxHp, v.passengers.some((q) => q.faction === 0) ? '#37e1ff' : '#ff5a4d', d);
      if (v.passengers.some((q) => q.faction === 0)) { c.fillStyle = '#37e1ff'; c.font = `700 ${12 * d}px ${FONT}`; c.fillText(`▲ ${v.passengers.length}`, p.x, p.y - 8 * d); }
    }
    for (const u of g.units) {
      if (!u.alive || u.vehicle) continue; const seen = u.faction === 0 || u._vis !== false || r.hover === u; const p = r.w2s(u.x, u.y, 1.06); if (!inS(p)) continue;
      const k = r.pxu(p.f), sel = g.sel.has(u); let y = p.y - 2 * d;
      if ((u.hp < u.maxHp - 0.5 || sel) && seen) { this.bar(p.x, y, (u.kind === 'agent' ? 0.62 : 0.46) * k, u.hp / u.maxHp, u.faction === 0 ? (u.hp / u.maxHp > 0.4 ? '#3df0a0' : '#ffb04d') : u.faction === 3 ? '#aab4c8' : '#ff4d5a', d); y -= 7 * d; }
      if (u.kind === 'agent') { const n = g.agents.indexOf(u) + 1; c.font = `700 ${13 * d}px ${FONT}`; c.fillStyle = u.hurt > 0 ? '#ff6a6a' : sel ? '#e9fbff' : 'rgba(120,225,255,.75)'; this.txt(String(n), p.x, y - 2 * d, 3 * d); y -= 14 * d; if (u.carrying.length) { c.fillStyle = '#ffd24d'; this.txt('◆', p.x + 11 * d, y + 12 * d, 3 * d); } }
      if (u.persuaded && u.kind !== 'agent') { c.fillStyle = '#d28bff'; c.font = `700 ${11 * d}px ${FONT}`; this.txt('◈', p.x, y - 2 * d, 3 * d); }
      const st = u.faction === 1 || u.faction === 2 ? u.ai?.state : null; if (st && seen) this.state(st, u, p.x, y - 6 * d, d);
      if (u.say && g.t < u.say.until) this.bubble(u.say.text, p.x, y - (st && st !== 'idle' ? 22 : 8) * d, d, u.faction);
    }
    for (const mk of g.mission.markers()) this.marker(mk, W, H, d);
    for (const p of g.pickups) { const s = r.w2s(p.x, p.y, 0.95); if (!inS(s)) continue; c.fillStyle = p.quest ? '#ffd24d' : '#6dffc0'; c.font = `700 ${11 * d}px ${FONT}`; this.txt(p.quest ? p.label || 'OBIETTIVO' : WEAPONS[p.item]?.abbr || p.item, s.x, s.y, 3 * d); }
    for (const b of g.bombs) { const s = r.w2s(b.x, b.y, 0.7); if (inS(s)) { c.fillStyle = '#ff6a4d'; c.font = `800 ${14 * d}px ${FONT}`; this.txt(Math.max(0, b.t).toFixed(1), s.x, s.y, 3 * d); } }
    for (const t of g.fx.texts) { const s = r.w2s(t.x, t.y, t.z); if (!inS(s)) continue; c.globalAlpha = clamp((t.life / t.max) * 1.6, 0, 1); c.font = `800 ${14 * d}px ${FONT}`; c.fillStyle = t.color; this.txt(t.str, s.x, s.y, 3.5 * d); } c.globalAlpha = 1;
    this.cursor(d);
  }
  txt(s, x, y, lw) { const c = this.ctx; c.lineWidth = lw; c.strokeStyle = 'rgba(2,6,14,.82)'; c.strokeText(s, x, y); c.fillText(s, x, y); }
  bar(x, y, w, f, col, d) { const c = this.ctx, h = 3 * d; w = clamp(w, 22 * d, 74 * d); c.fillStyle = 'rgba(2,6,14,.78)'; c.fillRect(x - w / 2 - d, y - d, w + 2 * d, h + 2 * d); c.fillStyle = col; c.fillRect(x - w / 2, y, w * clamp(f, 0, 1), h); }
  state(st, u, x, y, d) {
    const c = this.ctx; if (st === 'suspicious') { c.lineWidth = 4 * d; c.strokeStyle = 'rgba(2,6,14,.75)'; c.beginPath(); c.arc(x, y - 4 * d, 6 * d, 0, TAU); c.stroke(); c.lineWidth = 2.4 * d; c.strokeStyle = '#ffd24d'; c.beginPath(); c.arc(x, y - 4 * d, 6 * d, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(u.ai.sus || 0, 0, 1)); c.stroke(); return; }
    const S = { alert: ['?', '#ffd24d'], search: ['?', '#ffb04d'], warn: ['!', Math.sin(this.r.time * 10) > 0 ? '#ff4d5a' : '#7ea6ff'], combat: ['!', '#ff4d5a'], cover: ['▼', '#ffb04d'], retreat: ['↩', '#ffb04d'] }[st]; if (!S) return;
    c.font = `800 ${(st === 'combat' ? 13 : 17) * d}px ${FONT}`; c.fillStyle = S[1]; if (st !== 'combat' || this.r.game.t - (u.ai.alertT ?? -9) < 1.4) this.txt(S[0], x, y, 3.5 * d);
  }
  bubble(s, x, y, d, f) { const c = this.ctx; c.font = `600 ${12 * d}px ${FONT}`; const w = c.measureText(s).width + 14 * d, h = 19 * d; c.fillStyle = 'rgba(5,10,20,.86)'; c.strokeStyle = f === 1 ? '#ff5a6a' : f === 2 ? '#7ea6ff' : f === 0 ? '#37e1ff' : 'rgba(200,214,235,.6)'; c.lineWidth = d; c.beginPath(); c.roundRect(x - w / 2, y - h, w, h, 4 * d); c.fill(); c.stroke(); c.fillStyle = '#e8f2ff'; c.fillText(s, x, y - 5.5 * d); }
  marker(mk, W, H, d) {
    const c = this.ctx, r = this.r, col = mk.color || (mk.kind === 'target' ? '#ff5a5a' : '#ffd24d'), z = mk.kind === 'zone' ? 0.4 : mk.kind === 'item' ? 1.3 : 1.75, p = r.w2s(mk.x, mk.y, z), mx = 44 * d, t0 = 84 * d, b0 = 170 * d;
    const on = p.f > 0 && p.x > mx && p.x < W - mx && p.y > t0 && p.y < H - b0; const dist = Math.round(Math.hypot(mk.x - r.cam.x, mk.y - r.cam.y) * 2.9);
    c.save(); c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 10 * d;
    if (on) { if (mk.kind !== 'zone') { const y = p.y + Math.sin(r.time * 4) * 4 * d; c.beginPath(); c.moveTo(p.x, y); c.lineTo(p.x - 8 * d, y - 12 * d); c.lineTo(p.x, y - 8 * d); c.lineTo(p.x + 8 * d, y - 12 * d); c.closePath(); c.fill(); } if (mk.label) { c.shadowBlur = 0; c.font = `700 ${12 * d}px ${FONT}`; this.txt(mk.label, p.x, p.y - 18 * d, 3 * d); } if (mk.progress > 0) { c.shadowBlur = 0; c.lineWidth = 5 * d; c.strokeStyle = 'rgba(2,6,14,.7)'; c.beginPath(); c.arc(p.x, p.y - 38 * d, 13 * d, 0, TAU); c.stroke(); c.lineWidth = 3.4 * d; c.strokeStyle = col; c.beginPath(); c.arc(p.x, p.y - 38 * d, 13 * d, -Math.PI / 2, -Math.PI / 2 + TAU * mk.progress); c.stroke(); } } else {
      const cx = W / 2, cy = H / 2; let a = Math.atan2(p.y - cy, p.x - cx); if (p.f <= 0) a += Math.PI; const ca = Math.cos(a), sa = Math.sin(a), t = Math.min((ca > 0 ? W - mx - cx : cx - mx) / Math.abs(ca || 1e-6), (sa > 0 ? H - b0 - cy : cy - t0) / Math.abs(sa || 1e-6)), ex = cx + ca * t, ey = cy + sa * t;
      c.translate(ex, ey); c.save(); c.rotate(a); c.beginPath(); c.moveTo(14 * d, 0); c.lineTo(-7 * d, -9 * d); c.lineTo(-3 * d, 0); c.lineTo(-7 * d, 9 * d); c.closePath(); c.fill(); c.restore(); c.shadowBlur = 0; c.font = `700 ${11 * d}px ${FONT}`; this.txt(dist + ' m', -ca * 26 * d, -sa * 20 * d + 4 * d, 3 * d); }
    c.restore();
  }
  cursor(d) {
    const c = this.ctx, r = this.r, g = r.drag;
    if (g?.active) { c.strokeStyle = 'rgba(55,225,255,.95)'; c.fillStyle = 'rgba(55,225,255,.10)'; c.lineWidth = 1.5 * d; const x = Math.min(g.x0, g.x1) * d, y = Math.min(g.y0, g.y1) * d, w = Math.abs(g.x1 - g.x0) * d, h = Math.abs(g.y1 - g.y0) * d; c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h); }
    if (!r.mouse.inside) return; const col = { move: '#37e1ff', attack: '#ff4d5a', persuade: '#d28bff', enter: '#5dff9a', none: '#aab4c8', use: '#ffd24d' }[r.cursor] || '#37e1ff', x = r.mouse.x * d, y = r.mouse.y * d;
    c.save(); c.translate(x, y); c.strokeStyle = c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 7 * d; c.lineWidth = 1.8 * d;
    if (r.cursor === 'attack') { const q = 11 * d; c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(a * q * 0.55, b * q * 0.55); c.lineTo(a * q * 1.6, b * q * 1.6); } c.stroke(); }
    else { const q = 9 * d; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(-q, -q * 0.35); c.lineTo(-q, -q); c.lineTo(-q * 0.35, -q); c.stroke(); } }
    c.beginPath(); c.arc(0, 0, 1.6 * d, 0, TAU); c.fill(); c.restore();
  }
}
