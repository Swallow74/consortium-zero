// Ritratti di agenti e personaggi: atlante illustrato se presente, altrimenti busto procedurale.
const ORDER = ['vega', 'orion', 'nyx', 'rook', 'sable', 'iris', 'kestrel', 'zephyr', 'mira', 'talon', 'voss', 'centralino', 'talpa', 'kessler', 'okafor', 'brenner', 'drenko', 'madre', 'capitano', 'reporter'];
const COLS = 5;
let atlas = null;
const wait = [];
const img = new Image();
img.onload = () => { atlas = img; for (const f of wait.splice(0)) f(); };
img.src = 'assets/img/portraits.webp';

/** Indice nell'atlante: il primo nome noto contenuto nel nome del personaggio ("Dott.ssa Okafor" -> okafor). */
export function portraitIndex(name) {
  const n = String(name).toLowerCase();
  return ORDER.findIndex((k) => n.includes(k));
}
export function drawPortrait(c, name) {
  const W = c.canvas.width, H = c.canvas.height, i = portraitIndex(name);
  const paint = () => {
    const s = atlas.naturalWidth / COLS;
    c.clearRect(0, 0, W, H);
    c.drawImage(atlas, (i % COLS) * s, Math.floor(i / COLS) * s, s, s, 0, 0, W, H);
  };
  if (atlas && i >= 0) return paint();
  drawAgentPortrait(c, name);
  if (i >= 0) wait.push(paint);
}

const SKINS = ['#d9a98a', '#c18f6d', '#8d5a3b', '#e6c4a6'];

/** Disegna un busto cibernetico a partire dal nome (disegno 64×64, scalato al canvas). */
export function drawAgentPortrait(c, name, accent = '#37e1ff') {
  c.save(); c.scale(c.canvas.width / 64, c.canvas.height / 64);
  c.clearRect(0, 0, 64, 64);
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#12263a'); g.addColorStop(1, '#0a1220');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.fillStyle = '#16283f'; c.beginPath(); c.moveTo(6, 64); c.quadraticCurveTo(32, 36, 58, 64); c.fill();
  c.strokeStyle = accent; c.lineWidth = 1.5; c.beginPath(); c.moveTo(14, 64); c.quadraticCurveTo(32, 44, 50, 64); c.stroke();
  const skin = SKINS[(name.charCodeAt(0) + name.length) % 4];
  c.fillStyle = skin; c.beginPath(); c.ellipse(32, 29, 12, 14, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1a1a22'; c.beginPath(); c.ellipse(32, 22, 13, 9, 0, Math.PI, Math.PI * 2); c.fill();
  c.fillStyle = accent; c.shadowColor = accent; c.shadowBlur = 8; c.fillRect(20, 27, 24, 4); c.shadowBlur = 0;
  c.restore();
}
