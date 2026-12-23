// Coordinatore tattico: i nemici che combattono insieme si dividono i ruoli
// (soppressione, assalto, aggiramento, tiro da lontano) e si chiamano a voce.
import { WEAPONS } from './data.js';
import { rand, pick } from './util.js';

const CALL = {
  contact: ['Contatto!', 'Li vedo!', 'Agenti! Fuoco!', 'Eccoli!', 'Bersaglio in vista!'],
  suppress: ['Vi copro!', 'Fuoco di copertura!', 'Tengo la linea!', 'Teneteli bassi!'],
  flankL: ['Passo a sinistra!', 'Li prendo di lato!', 'Aggiro!'],
  flankR: ['Vado a destra!', 'Sul fianco!', 'Aggiro!'],
  assault: ['Avanzo!', 'Addosso!', 'Li stano io!'],
  overwatch: ['In posizione.', 'Li ho nel mirino.'],
  lost: ['Persi di vista!', 'Dove sono finiti?', 'Setacciate la zona!'],
  down: ['Uomo a terra!', 'Ne hanno preso uno!', 'Siamo sotto tiro!'],
  nade: ['Granata!', 'Bomba in arrivo!', 'Stanateli!'],
  body: ['Un corpo! Allarme!', 'Uomo a terra… Centrale!'],
  radio: ['Centrale, qui pattuglia…', 'A tutte le unità…', 'Chiedo rinforzi!'],
  noise: ['Cos’è stato?', 'Hai sentito?', 'Controllo io.'],
  clear: ['Niente. Falso allarme.', 'Zona libera.', 'Sarà stato un gatto.'],
};

/** Battuta sopra la testa; un solo grido alla volta per zona, cosi' resta leggibile. */
export function call(g, u, k, dur = 1.7, force = false) {
  if (!force && ((g.callT ?? 0) > g.t || Math.hypot(u.x - g.listener.x, u.y - g.listener.y) > 22)) return;
  g.callT = g.t + 0.7;
  u.say = { text: pick(CALL[k]), until: g.t + dur };
  g.voice?.(k, u);
}

/** Mappa del pericolo: quante bocche da fuoco del giocatore vedono ogni tile. */
export function dangerMap(g) {
  const m = g.map, D = (g.danger ||= new Uint8Array(m.w * m.h)), R = 10;
  D.fill(0);
  for (const a of g.agents) {
    if (!a.alive || a.vehicle) continue;
    const ax = Math.floor(a.x), ay = Math.floor(a.y);
    for (let y = Math.max(0, ay - R); y <= Math.min(m.h - 1, ay + R); y++) for (let x = Math.max(0, ax - R); x <= Math.min(m.w - 1, ax + R); x++) {
      const d2 = (x - ax) ** 2 + (y - ay) ** 2;
      if (d2 <= R * R && m.walk(x, y) && m.los(a.x, a.y, x + 0.5, y + 0.5)) D[y * m.w + x]++;
    }
  }
}
export const covered = (g) => ({ avoid: (x, y) => 1 + (g.danger?.[y * g.map.w + x] || 0) * 1.5 });

function goalAround(g, T, ang, r) {
  for (const k of [0, 0.35, -0.35, 0.7, -0.7]) for (const q of [r, r * 0.75, r * 1.25]) {
    const x = T.x + Math.cos(ang + k) * q, y = T.y + Math.sin(ang + k) * q;
    if (!g.map.walk(Math.floor(x), Math.floor(y))) continue;
    if (g.map.los(x, y, T.x, T.y)) return { x, y };
  }
  return null;
}

export function squadThink(g) {
  const act = g.units.filter((u) => u.alive && !u.vehicle && !u.scripted && u.ai && (u.ai.state === 'combat' || u.ai.state === 'cover') && u.ai.target?.alive && (u.faction === 1 || u.faction === 2));
  if (!act.length) { g.danger?.fill(0); return; }
  dangerMap(g);
  const left = new Set(act);
  while (left.size) {
    const lead = left.values().next().value, S = [];
    for (const u of left) if (u.faction === lead.faction && Math.hypot(u.ai.target.x - lead.ai.target.x, u.ai.target.y - lead.ai.target.y) < 9) S.push(u);
    S.forEach((u) => left.delete(u));
    plan(g, S);
  }
}

function plan(g, S) {
  let cx = 0, cy = 0, ex = 0, ey = 0;
  for (const u of S) { cx += u.ai.target.x; cy += u.ai.target.y; ex += u.x; ey += u.y; }
  const n = S.length, T = { x: cx / n, y: cy / n };
  const axis = Math.atan2(ey / n - T.y, ex / n - T.x);
  const rng = (u) => WEAPONS[u.weapons[u.attackIndex()]?.id]?.range || 0;
  S.sort((a, b) => a.uid - b.uid);
  let sup = 0, side = 0, rush = 0;
  for (const u of S) {
    const ai = u.ai, w = u.weapons[u.attackIndex()]?.id, old = ai.role;
    let role;
    if (n < 2 || ai.level < 2 && n < 3) role = 'solo';
    else if (rng(u) > 13) role = 'overwatch';
    else if ((w === 'shotgun' || w === 'flamer') && rush < 2) { role = 'assault'; rush++; }
    else if (sup <= side) { role = 'suppress'; sup++; }
    else { role = side % 2 ? 'flankR' : 'flankL'; side++; }
    if ((ai.roleT ?? 0) > g.t && old && old !== 'solo') { if (old.startsWith('flank')) side++; else if (old === 'suppress') sup++; continue; }
    ai.role = role; ai.roleT = g.t + rand(5, 8); ai.goal = null;
    // si aggira solo se qualcuno tiene occupato il bersaglio
    if (role.startsWith('flank')) { const s = role === 'flankL' ? 1 : -1; ai.goal = goalAround(g, T, axis + s * rand(1.2, 1.9), Math.min(rng(u) * 0.62, 5.5)); ai.goalT = g.t + 7; u.path = null; }
    else if (role === 'assault') { ai.goal = goalAround(g, T, axis + rand(-0.6, 0.6), Math.min(rng(u) * 0.5, 3)); ai.goalT = g.t + 5; u.path = null; }
    if (role !== old && role !== 'solo') call(g, u, role);
  }
}
