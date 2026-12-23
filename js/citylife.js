// Vita della citta' (logica): semafori, folla di passaggio, abitudini dei cittadini, testimoni, soccorsi.
import { T } from './map.js';
import { Unit, Vehicle } from './units.js';
import { findRoadPath } from './path.js';
import { setPath, moveAlong, turnTo, fleeFrom, drawn } from './ai.js';
import { rand, pick, TAU } from './util.js';

const LIGHT_T = 20; // ciclo semaforico in secondi
const WALK = 0.95; // passo d'uomo (tile/s)

const CHAT = ['Hai visto i prezzi dell’aria?', 'Terzo turno questa settimana.', 'Il chip mi prude da ieri.', 'La Aurex assume. Di nuovo.', 'Non guardare le telecamere.', 'Hanno chiuso il distretto nord.', 'Domani piove acido, dicono.', 'Mio cugino è stato aggiornato.', 'Sincronizziamo e andiamo?', 'Quel drone ci segue.', 'Ti offro un caffè sintetico.', 'Ho perso il segnale di casa.', 'Shh. Ascoltano tutto.', 'La metro è ferma da stamattina.', 'Io voto quello che dice il chip.', 'Bello il tuo impianto nuovo.', 'Hanno preso anche Marta.', 'Lavoro, dormo, aggiorno.'];
const PHONE = ['Sì, sono per strada.', 'No, non adesso.', 'Ti richiamo, c’è interferenza.', 'Mandami i crediti e basta.', 'Dille che arrivo.', 'Il pacco è ancora lì?'];
const SCREAM = ['Aiuto!', 'Sparano!', 'Via, via!', 'Non a me!', 'Oh no, no, no!', 'Correte!', 'Qualcuno li fermi!'];
const ARMED = ['È armato!', 'Quelli hanno le armi…', 'Agenti. Cambia strada.', 'Non voglio guai.', 'Io non ho visto niente.'];
const BODY = ['C’è un corpo!', 'È… è morto?', 'Non toccatelo!', 'Chiamate qualcuno!'];

export class CityLife {
  constructor(g) {
    this.g = g;
    const d = g.def;
    this.target = d.crowd ?? 60;
    this.t = 0; this.medT = 20; this.callers = 0;
    // i civili non tagliano la strada: attraversano sulle strisce
    const m = g.map;
    this.walkOpt = {
      avoid: (x, y) => (m.kind[y * m.w + x] === T.ROAD ? (m.cross[y * m.w + x] ? 1 : 5) : 1),
      line: (ax, ay, bx, by) => {
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.4);
        for (let i = 1; i < n; i++) { const x = Math.floor(ax + ((bx - ax) * i) / n), y = Math.floor(ay + ((by - ay) * i) / n); if (m.isRoad(x, y) && !m.cross[y * m.w + x]) return false; }
        return true;
      },
    };
    this.stands = []; // chioschi e bancarelle: punti di sosta
    for (let i = 0; i < m.w * m.h; i++) if (m.kind[i] === T.PROP && (m.deco[i] === 'stall' || m.deco[i] === 'kiosk')) this.stands.push([(i % m.w) + 0.5, ((i / m.w) | 0) + 0.5]);
    for (let i = 0; i < this.target; i++) this.spawn(true);
  }

  /** Semaforo per chi marcia lungo l'asse (0 = x, 1 = y): 'g' verde, 'y' giallo, 'r' rosso. */
  light(axis) {
    const p = (this.g.t + (axis ? LIGHT_T / 2 : 0)) % LIGHT_T;
    return p < 7.4 ? 'g' : p < 8.8 ? 'y' : 'r';
  }

  spawn(first = false) {
    const g = this.g, m = g.map, L = g.listener, vr = (g.viewR || 16) + 2;
    const t = m.randomTile(Math.random, (x, y) => {
      const k = m.kind[y * m.w + x];
      if (k === T.ROAD || k === T.GATE) return false;
      for (const z of Object.values(g.zones)) if (x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1) return false; // niente passanti nelle aree recintate
      return first ? Math.hypot(x - g.start.x, y - g.start.y) > 3 : Math.hypot(x - L.x, y - L.y) > vr && g.agents.every((a) => Math.hypot(a.x - x, a.y - y) > 12);
    }, 60);
    if (!t) return;
    const u = new Unit('civilian', t[0] + rand(0.3, 0.7), t[1] + rand(0.3, 0.7), {});
    u.ambient = true;
    if (Math.random() < 0.05) { u.bot = true; u.name = 'Robot fattorino'; u.persuadable = false; u.hp = u.maxHp = 40; }
    g.addUnit(u);
    return u;
  }

  update(dt) {
    const g = this.g;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.5;
    let n = 0;
    this.callers = 0;
    for (const u of g.units) { if (u.ambient && u.alive && !u.persuaded) n++; if (u.alive && u.faction === 3 && u.ai?.temper === 'caller') this.callers++; }
    if (n < this.target * (g.heat >= 50 || g.alarm ? 0.55 : 1)) this.spawn();
    this.medT -= 0.5;
    if (this.medT <= 0) { this.medT = 9; this.sendMedics(); }
  }

  /** Quando torna la calma un'ambulanza raccoglie i caduti. */
  sendMedics() {
    const g = this.g;
    if (g.heat > 0 || g.t - (g.lastShotT ?? -99) < 14 || g.vehicles.some((v) => v.dispatch?.medic) || g.units.some((u) => u.medic && u.alive)) return;
    const c = g.units.find((u) => !u.alive && !u.gone && u.kind !== 'agent' && g.t - u.deadT > 14 && g.agents.every((a) => !a.alive || Math.hypot(a.x - u.x, a.y - u.y) > 5));
    if (!c) return;
    for (let k = 0; k < 30; k++) {
      const [x, y] = pick(g.roadTiles) || [];
      if (x === undefined || Math.hypot(x - c.x, y - c.y) < 16 || Math.hypot(x - g.listener.x, y - g.listener.y) < 14) continue;
      const v = new Vehicle('van', x + 0.5, y + 0.5, { heading: g.map.rdAt(x, y), color: '#e9f3f0' });
      const p = findRoadPath(g.map, v.x, v.y, c.x, c.y, v.heading);
      if (!p) continue;
      v.path = p; v.model = 'van'; v.medical = true; v.dispatch = { medic: true, x: c.x, y: c.y };
      g.vehicles.push(v);
      return;
    }
  }
  unloadMedics(v) {
    const g = this.g;
    v.dispatch = null; v.parked = true; v.path = null; v.waitMedics = 2;
    for (let i = 0; i < 2; i++) {
      const n = g.map.nearestWalk(Math.floor(v.x + (i ? 1.2 : -1.2)), Math.floor(v.y + 1.1), 4);
      if (!n) { v.waitMedics--; continue; }
      const u = new Unit('civilian', n[0] + 0.5, n[1] + 0.5, { name: 'Paramedico' });
      u.model = i ? 'labF' : 'labM'; u.medic = v; u.ambient = true;
      g.addUnit(u);
    }
  }
  medic(u, dt) {
    const g = this.g, ai = u.ai, v = u.medic;
    if (ai.body && !ai.body.gone) {
      if (Math.hypot(ai.body.x - u.x, ai.body.y - u.y) < 0.9) {
        u.moving = false; u.act = 'work'; turnTo(u, Math.atan2(ai.body.y - u.y, ai.body.x - u.x), dt, 8);
        ai.wt = (ai.wt ?? 4) - dt;
        if (ai.wt <= 0) { ai.body.gone = true; ai.body = null; ai.wt = undefined; u.act = null; }
        return;
      }
      if (!u.path && !setPath(g, u, ai.body.x, ai.body.y)) { ai.body.gone = true; ai.body = null; }
      moveAlong(g, u, dt, 1.3);
      return;
    }
    u.act = null;
    ai.body = g.units.find((c) => !c.alive && !c.gone && !c.claimed && c.kind !== 'agent' && Math.hypot(c.x - u.x, c.y - u.y) < 13);
    if (ai.body) { ai.body.claimed = true; u.path = null; return; }
    // rientro sul mezzo
    if (!v.alive || Math.hypot(v.x - u.x, v.y - u.y) < 1.7) { u.alive = false; u.gone = true; if (v.alive && --v.waitMedics <= 0) { v.parked = false; v.traffic = true; } return; }
    if (!u.path && !setPath(g, u, v.x, v.y)) { u.gone = true; u.alive = false; v.waitMedics--; }
    moveAlong(g, u, dt, 1.1);
  }

  say(u, list, chance = 1, dur = 2.4) {
    const g = this.g;
    if (u.bot || Math.random() > chance || Math.hypot(u.x - g.listener.x, u.y - g.listener.y) > 15 || (this.sayT ?? 0) > g.t) return;
    this.sayT = g.t + 1.1;
    u.say = { text: typeof list === 'string' ? list : pick(list), until: g.t + dur };
  }

  /** Reazione alla violenza: ognuno a modo suo. */
  frighten(u) {
    const g = this.g, ai = u.ai;
    u.act = null; this.freeBench(u);
    if (ai.temper === undefined) {
      const r = Math.random();
      ai.temper = r < 0.14 && this.callers < 2 && g.t - (g.crimeT ?? -99) < 4 && !g.policeAlways ? 'caller' : r < 0.32 ? 'cower' : 'run';
      if (ai.temper === 'caller') this.callers++;
    }
    this.say(u, SCREAM, 0.3, 1.6);
  }

  freeBench(u) { if (u.bench) { u.bench.u = null; u.bench = null; } }

  // ------------------------------------------------------------ comportamento del singolo
  citizen(u, dt) {
    const g = this.g, m = g.map, ai = u.ai || (u.ai = { state: 'idle', t: rand(0, 4) });
    ai.t -= dt;
    u.panic = Math.max(0, u.panic - dt);
    if (u.burn > 0) u.panic = Math.max(u.panic, 2);
    if (u.panic > 0) return this.panicked(u, ai, dt);
    if (u.medic) return this.medic(u, dt);
    if (ai.temper === 'caller') return this.callPolice(u, ai, dt);
    u.cower = u.surrender = false;
    if (ai.state === 'flee' || ai.state === 'flee0') { ai.state = 'idle'; ai.t = rand(1, 4); ai.temper = undefined; u.path = null; }
    this.notice(u, ai, dt);
    switch (ai.state) {
      case 'walk':
        if (this.mustWait(u)) { u.moving = false; return; }
        if (!moveAlong(g, u, dt, (ai.hurry ? 1.75 : WALK / u.baseSpeed) * (u.old ? 0.8 : 1))) this.arrive(u, ai);
        return;
      case 'chat': {
        const o = ai.mate; u.moving = false;
        if (ai.t <= 0 || !o?.alive || o.panic > 0 || o.ai?.mate !== u) { if (o?.ai?.mate === u) { o.ai.mate = null; o.ai.t = 0; } ai.mate = null; ai.state = 'idle'; ai.t = rand(0.3, 1.5); u.act = null; return; }
        turnTo(u, Math.atan2(o.y - u.y, o.x - u.x), dt, 5);
        ai.gest = (ai.gest ?? rand(1, 4)) - dt;
        if (ai.gest <= 0) { u.act = u.act ? null : 'wave'; ai.gest = u.act ? 1.6 : rand(2, 6); if (u.act) this.say(u, CHAT, 0.5); }
        return;
      }
      default:
        u.moving = false;
        if (ai.face !== undefined) turnTo(u, ai.face, dt, 4);
        if (ai.t <= 0) this.decide(u, ai);
    }
  }

  /** Al cordolo con il verde per le auto si aspetta. */
  mustWait(u) {
    const p = u.path?.[u.pi], m = this.g.map;
    if (!p || m.isRoad(Math.floor(u.x), Math.floor(u.y))) return false;
    const d = Math.hypot(p.x - u.x, p.y - u.y) || 1, x = Math.floor(u.x + ((p.x - u.x) / d) * 0.6), y = Math.floor(u.y + ((p.y - u.y) / d) * 0.6);
    if (!m.isRoad(x, y)) return false;
    const c = m.cross[y * m.w + x];
    if (c) return this.light(c === 1 ? 0 : 1) !== 'r';
    return this.g.vehicles.some((v) => v.alive && v.speed > 0.5 && Math.hypot(v.x - x, v.y - y) < 4);
  }

  /** Che si fa adesso? */
  decide(u, ai) {
    const g = this.g, m = g.map, near = (r) => (o) => Math.hypot(o.x - u.x, o.y - u.y) < r;
    this.freeBench(u); u.act = null; ai.face = undefined; ai.plan = null; ai.hurry = Math.random() < 0.08;
    const go = (x, y, plan) => { if (setPath(g, u, x, y, this.walkOpt)) { ai.state = 'walk'; ai.plan = plan; return true; } return false; };
    const r = u.bot ? 1 : Math.random();
    if (r < 0.2 && g.benches?.length) {
      const b = pick(g.benches.filter((q) => !q.u && near(16)(q)));
      if (b && go(b.x, b.y, 'sit')) { b.u = u; u.bench = b; return; }
    }
    if (r < 0.34 && this.stands.length) {
      const s = pick(this.stands.filter((q) => Math.hypot(q[0] - u.x, q[1] - u.y) < 16));
      if (s) { const a = rand(0, TAU); if (go(s[0] + Math.cos(a) * 1.05, s[1] + Math.sin(a) * 1.05, 'stand')) { ai.at = s; return; } }
    }
    if (r < 0.5) {
      const o = g.units.find((q) => q !== u && q.alive && q.faction === 3 && !q.bot && !q.scripted && !q.medic && q.ai?.state === 'idle' && !q.act && q.panic <= 0 && near(4)(q) && m.los(u.x, u.y, q.x, q.y));
      if (o) { const t = rand(7, 18), d = Math.hypot(o.x - u.x, o.y - u.y); ai.mate = o; o.ai.mate = u; o.ai.state = 'chat'; o.ai.t = t; o.path = null; if (d > 1.3) { go(o.x - ((o.x - u.x) / d) * 0.8, o.y - ((o.y - u.y) / d) * 0.8, 'chat'); ai.chatT = t; } else { ai.state = 'chat'; ai.t = t; } return; }
    }
    if (r < 0.6) { u.act = 'phone'; ai.t = rand(5, 12); this.say(u, PHONE, 0.5); return; }
    // passeggiata verso una zona lontana, a volte col telefono in mano
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * TAU, d = rand(8, 24), x = Math.floor(u.x + Math.cos(a) * d), y = Math.floor(u.y + Math.sin(a) * d);
      if (!m.walk(x, y) || m.isRoad(x, y) || (m.reach && !m.reach[y * m.w + x])) continue;
      if (go(x + rand(0.25, 0.75), y + rand(0.25, 0.75), 'stroll')) { if (Math.random() < 0.18) u.act = 'phone'; return; }
    }
    ai.t = rand(1, 3);
  }

  arrive(u, ai) {
    const m = this.g.map, p = ai.plan;
    ai.state = 'idle'; u.act = null; ai.t = rand(1.5, 6);
    if (p === 'sit' && u.bench) { u.x = u.bench.x; u.y = u.bench.y; ai.face = Math.PI / 2 - u.bench.a; u.dir = ai.face; u.act = 'sit'; ai.t = rand(10, 30); }
    else if (p === 'stand' && ai.at) { ai.face = Math.atan2(ai.at[1] - u.y, ai.at[0] - u.x); ai.t = rand(4, 10); if (Math.random() < 0.5) u.act = 'work'; }
    else if (p === 'chat' && ai.mate) { ai.state = 'chat'; ai.t = ai.chatT || 8; }
    else for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (m.k(Math.floor(u.x) + dx, Math.floor(u.y) + dy) === T.BLDG) { ai.face = Math.atan2(dy, dx); break; } // vetrine
  }

  /** Occhi aperti: armi in pugno, cadaveri. */
  notice(u, ai, dt) {
    if (u.bot) return;
    ai.eye = (ai.eye ?? Math.random()) - dt;
    if (ai.eye > 0) return;
    ai.eye = 0.8 + Math.random() * 0.5;
    const g = this.g;
    if (Math.hypot(u.x - g.listener.x, u.y - g.listener.y) > 24) return;
    if (!ai.wary) for (const a of g.agents) if (a.alive && !a.vehicle && drawn(a) && Math.hypot(a.x - u.x, a.y - u.y) < 4.5 && g.map.los(u.x, u.y, a.x, a.y)) {
      ai.wary = true; this.say(u, ARMED, 0.6);
      if (Math.random() < 0.5) { this.freeBench(u); u.act = null; if (fleeFrom(g, u, a.x, a.y, 7)) { ai.state = 'walk'; ai.plan = 'stroll'; ai.hurry = true; } }
      return;
    }
    if (ai.sawBody) return;
    const c = g.units.find((o) => !o.alive && !o.gone && g.t - o.deadT < 60 && Math.hypot(o.x - u.x, o.y - u.y) < 6 && g.map.los(u.x, u.y, o.x, o.y));
    if (!c) return;
    ai.sawBody = true; this.say(u, BODY, 0.7);
    if (Math.random() < 0.35) { u.path = null; ai.state = 'idle'; ai.t = rand(3, 7); ai.face = Math.atan2(c.y - u.y, c.x - u.x); u.act = null; } // il curioso
    else g.scare(u, c.x, c.y);
  }

  panicked(u, ai, dt) {
    const g = this.g;
    if (ai.state !== 'flee') this.frighten(u);
    const near = g.agents.some((a) => a.alive && !a.vehicle && Math.hypot(a.x - u.x, a.y - u.y) < 2.6);
    if (ai.temper === 'cower' && u.burn <= 0) { ai.state = 'flee'; u.path = null; u.moving = false; u.cower = true; u.surrender = near; return; }
    if (ai.state !== 'flee' || !u.path) {
      ai.state = 'flee';
      const sx = ai.fx ?? u.x, sy = ai.fy ?? u.y;
      if (!fleeFrom(g, u, sx, sy, 10 + Math.random() * 6)) fleeFrom(g, u, u.x + rand(-1, 1), u.y + rand(-1, 1), 8);
    }
    if (!moveAlong(g, u, dt, 1)) { u.moving = false; u.cower = true; u.surrender = near; } else u.cower = u.surrender = false;
  }

  /** Il testimone, al sicuro, chiama la polizia: si puo' fermare persuadendolo (o peggio). */
  callPolice(u, ai, dt) {
    const g = this.g;
    u.cower = false; u.moving = false; u.path = null; u.act = 'phone';
    if (ai.callT === undefined) { ai.callT = 6; u.vipMark = true; g.toast('Un testimone sta chiamando la polizia', 'warn'); u.say = { text: 'Polizia? Qui sparano!', until: g.t + 6 }; }
    ai.callT -= dt;
    if (ai.callT > 0) return;
    g.addHeat(35, g.crimeAt || u); ai.temper = undefined; ai.callT = undefined; u.vipMark = false; u.act = null; ai.state = 'idle'; ai.t = 1;
  }
}
