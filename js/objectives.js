// Obiettivi avanzati: violazioni, cariche, zone, difese, pedinamenti, raccolte, vincoli.
// Ogni voce: start(o, ms) alla prima attivazione, tick(o, ms, dt), markers(o, ms).
import { setPath, drawn } from './ai.js';
import { explode } from './combat.js';
import { play } from './audio.js';
import { clamp, rand, TAU } from './util.js';

const near = (a, p, r) => Math.hypot(a.x - p.x, a.y - p.y) <= r;
const free = (ms) => ms.game.agents.filter((a) => a.alive && !a.vehicle);

/** Punti di lavoro dell'obiettivo: `points` (piu' d'uno) oppure `at` (uno solo). */
function points(o, ms, prop) {
  const g = ms.game, l = o.def.points || [o.def.at];
  o.points = l.map((s) => g.resolvePos(s)).filter(Boolean).map((p) => ({ ...p, prog: 0, done: false }));
  if (prop) for (const p of o.points) if (o.def.prop !== false) { p.sc = { m: o.def.prop || prop, x: p.x, y: p.y, yaw: rand(0, 4) | 0, o: {} }; g.scenery.push(p.sc); }
}
const left = (o) => o.points.filter((p) => !p.done);
function count(o) { const n = o.points.length, k = n - left(o).length; o.progress = n > 1 ? `${k}/${n}` : ''; if (k === n) { o.done = true; o.progress = ''; } }

/** Un agente fermo accanto al punto lavora; in piu' si fa prima. Ritorna quanti lavorano. */
function work(ms, p, secs, dt, r = 1.75) {
  const g = ms.game, W = free(ms).filter((a) => near(a, p, r) && !a.moving && !a.autoT?.alive && a.flash <= 0);
  for (const a of W) { a.hackT = g.t + 0.3; a.dir = Math.atan2(p.y - a.y, p.x - a.x); }
  if (W.length) {
    const best = Math.max(...W.map((a) => a.fI * 0.3 + a.mods.brain * 0.12));
    p.prog += (dt / secs) * (1 + best + 0.3 * (W.length - 1));
    if ((p.bt = (p.bt || 0) - dt) <= 0) { p.bt = 0.9; g.sfx('hack', p.x, p.y, 0.8); }
  } else p.prog = Math.max(0, p.prog - dt * 0.02);
  return W.length;
}

/** Ondate legate all'avanzamento (`at` 0-1) o ai secondi (`t`). */
function waves(o, ms, prog, secs, pos) {
  for (const w of o.def.waves || []) {
    if ((o.fired ||= new Set()).has(w) || (w.t !== undefined ? secs < w.t : prog < (w.at ?? 0))) continue;
    o.fired.add(w); ms.wave(w, pos);
  }
}

const zoneMk = (o, p, r, prog, label) => ({ x: p.x, y: p.y, kind: 'zone', r, obj: o, progress: prog, label });

export const OBJ = {
  /** Violare uno o piu' terminali restando sul posto. */
  hack: {
    start(o, ms) { points(o, ms, 'terminal'); },
    tick(o, ms, dt) {
      const d = o.def, g = ms.game;
      for (const p of left(o)) {
        const n = work(ms, p, d.seconds || 12, dt);
        if (n && !p.begun) { p.begun = true; if (d.noisy) { g.toast('Intrusione rilevata: tenete la posizione!', 'bad'); ms.alarmAt(p); } }
        waves(o, ms, p.prog, 0, p);
        if (p.prog >= 1) { p.done = true; if (p.sc) p.sc.o = { on: 0.3 }; play('hackok'); g.fx.text(p.x, p.y, 'ACCESSO OTTENUTO', '#5dff9a'); ms.act(d.onPoint); if (d.opens) g.openZone(d.opens); }
      }
      count(o);
    },
    markers: (o) => left(o).map((p) => zoneMk(o, p, 1.7, p.prog, p.prog > 0 ? `${Math.floor(p.prog * 100)}%` : 'VIOLA')),
  },
  /** Piazzare cariche: poi conto alla rovescia ed esplosione. */
  plant: {
    start(o, ms) { points(o, ms, o.def.prop); },
    tick(o, ms, dt) {
      const d = o.def, g = ms.game;
      for (const p of left(o)) {
        work(ms, p, d.seconds || 5, dt, 2);
        if (p.prog < 1) continue;
        p.done = true; play('bomb');
        g.fx.text(p.x, p.y, 'CARICA PIAZZATA', '#ffb04d');
        const c = { m: 'bomb', x: p.x + 0.5, y: p.y + 0.5, z: 0.02, yaw: 0.4, o: { on: 1.5 } }; g.scenery.push(c);
        const boom = () => { for (let i = 0; i < (d.booms ?? 3); i++) ms.timers.push({ at: g.t + i * 0.35, fn: () => explode(g, p.x + rand(-1, 1) * (i ? 1.4 : 0), p.y + rand(-1, 1) * (i ? 1.4 : 0), d.blast ?? 3.4, 260, null) }); g.scenery = g.scenery.filter((s) => s !== c && s !== p.sc); if (p.sc) g.scenery.push({ ...p.sc, o: { on: 0, c1: '#14110f' } }); g.burnT = [p.x, p.y]; };
        p.boom = boom;
        if (!d.together) ms.timers.push({ at: g.t + (d.fuse ?? 14), fn: boom });
        ms.act(d.onPoint);
      }
      count(o);
      if (o.done && d.together) { g.toast(`Cariche armate: ${d.fuse ?? 14} secondi all’esplosione`, 'bad'); for (const p of o.points) ms.timers.push({ at: g.t + (d.fuse ?? 14) + rand(0, 1.5), fn: p.boom }); }
    },
    markers: (o) => left(o).map((p) => zoneMk(o, p, 1.9, p.prog, 'CARICA')),
  },
  /** Prendere il controllo di una o piu' zone: contese se c'e' un nemico dentro. */
  capture: {
    start(o, ms) { points(o, ms, null); },
    tick(o, ms, dt) {
      const d = o.def, g = ms.game, R = d.radius || 3.5;
      for (const p of left(o)) {
        const mine = free(ms).some((a) => near(a, p, R)), foe = g.units.some((u) => u.alive && u.faction === 1 && near(u, p, R));
        p.contested = mine && foe;
        if (mine && !foe) { p.prog += dt / (d.seconds || 15); if (!p.begun) { p.begun = true; if (d.noisy !== false) ms.alarmAt(p); } } else if (!mine) p.prog = Math.max(0, p.prog - dt * 0.03);
        waves(o, ms, p.prog, 0, p);
        if (p.prog >= 1) { p.done = true; play('complete'); g.fx.text(p.x, p.y, 'ZONA CONTROLLATA', '#5dff9a'); ms.act(d.onPoint); }
      }
      count(o);
    },
    markers: (o) => left(o).map((p) => ({ ...zoneMk(o, p, o.def.radius || 3.5, p.prog, p.contested ? 'CONTESA' : 'CATTURA'), color: p.contested ? '#ff5a5a' : undefined })),
  },
  /** Tenere una posizione (e/o proteggere qualcuno) per un certo tempo. */
  defend: {
    start(o, ms) { if (o.def.at) points(o, ms, null); o.sec = 0; if (o.def.target) o.prot = ms.game.byId.get(o.def.target); },
    tick(o, ms, dt) {
      const d = o.def, g = ms.game, p = o.points?.[0] || o.prot, R = d.radius || 6;
      if (o.prot && !o.prot.alive) { o.failed = true; if (!d.optional) g.finish('lose', d.failText || 'Il bersaglio da proteggere è andato perduto'); return; }
      const held = !o.points || free(ms).some((a) => near(a, p, R));
      if (held) { o.sec += dt; o.out = 0; } else { o.out = (o.out || 0) + dt; if (o.out > (d.grace ?? 25) && !d.optional) return g.finish('lose', 'Posizione abbandonata'); }
      waves(o, ms, 0, o.sec, p);
      const r = Math.max(0, d.seconds - o.sec);
      o.progress = held ? `${Math.ceil(r)}s` : 'torna in posizione!';
      if (r <= 0) { o.done = true; o.progress = ''; }
    },
    markers: (o) => (o.points ? [zoneMk(o, o.points[0], o.def.radius || 6, o.sec / o.def.seconds, 'DIFENDI')] : o.prot ? [{ x: o.prot.x, y: o.prot.y, kind: 'target', color: '#5dff9a', obj: o, label: 'PROTEGGI' }] : []),
  },
  /** Pedinare: non troppo vicini, non troppo lontani, armi nascoste. */
  tail: {
    start(o, ms) {
      const g = ms.game, d = o.def; o.t = g.byId.get(d.target); o.sus = 0; o.lost = 0; o.leg = 0; o.look = 0; o.nextLook = 6;
      o.route = d.route.map((s) => g.resolvePos(s)).filter(Boolean);
      if (o.t) { o.t.scripted = { mul: (d.pace ?? 1.35) / o.t.baseSpeed }; o.t.vipMark = true; o.t.act = null; o.t.path = null; g.life.freeBench(o.t); }
    },
    tick(o, ms, dt) {
      const g = ms.game, d = o.def, t = o.t;
      const fail = (m) => { o.failed = true; if (t) { t.scripted = null; t.vipMark = false; } if (!d.optional) g.finish('lose', m); };
      if (!t?.alive || t.persuaded) return fail('Il bersaglio del pedinamento è compromesso');
      if (!o.met) { // aspetta sul posto finche' la squadra non lo aggancia
        o.progress = 'raggiungi il bersaglio';
        if (free(ms).some((a) => near(a, t, (d.max ?? 17) - 3))) { o.met = true; g.toast('Contatto visivo: seguitelo senza farvi notare', 'info'); }
        return;
      }
      if (o.look > 0) { o.look -= dt; t.dir += angStep(t.dir, o.lookA, dt * 5); if (o.look <= 0) { o.nextLook = rand(6, 11); t.path = o.keep; } } // riprende la stessa strada, senza ripensamenti
      else if (!t.path) {
        if (o.leg >= o.route.length) { t.scripted = null; t.vipMark = false; o.done = true; o.progress = ''; return; }
        const p = o.route[o.leg]; if (near(t, p, 1.2) || (o.tries = (o.tries || 0) + 1) > 6 || !setPath(g, t, p.x, p.y, g.life.walkOpt)) { o.leg++; o.tries = 0; }
      } else if ((o.nextLook -= dt) <= 0) { o.look = 2.6; o.keep = t.path; t.path = null; t.moving = false; o.lookA = t.dir + Math.PI + rand(-0.6, 0.6); t.say = { text: 'Mi sembrava…', until: g.t + 1.8 }; }
      let s = 0, dm = 1e9;
      for (const a of free(ms)) {
        const D = Math.hypot(a.x - t.x, a.y - t.y); dm = Math.min(dm, D);
        if (D > 11 || !g.map.los(a.x, a.y, t.x, t.y)) continue;
        const facing = Math.cos(Math.atan2(a.y - t.y, a.x - t.x) - t.dir) > 0.5;
        if (D < (d.min ?? 4)) s = Math.max(s, a.moving ? 0.22 : 0.06);
        if (facing) s = Math.max(s, a.moving ? (o.look > 0 ? 0.5 : 0.14) : 0.05); // chi sta fermo si confonde tra la gente
        if (drawn(a) && (facing || D < 5)) s = Math.max(s, 0.8);
      }
      o.sus = clamp(o.sus + (s ? s : -0.1) * dt, 0, 1);
      if (dm > (d.max ?? 17)) o.lost += dt; else o.lost = Math.max(0, o.lost - dt * 2);
      o.progress = o.lost > 0.5 ? `lo state perdendo (${Math.ceil(12 - o.lost)}s)` : o.sus > 0.03 ? `sospetto ${Math.round(o.sus * 100)}%` : `${Math.round(dm * 2.9)} m`;
      if (o.sus >= 1) { t.panic = 6; return fail('Pedinamento scoperto'); }
      if (o.lost > 12) return fail('Bersaglio perso');
    },
    markers: (o) => (o.t?.alive ? [{ x: o.t.x, y: o.t.y, kind: 'target', obj: o, color: o.sus > 0.5 ? '#ff5a5a' : '#ffd24d', label: o.look > 0 ? 'SI GUARDA ALLE SPALLE' : 'SEGUI', progress: o.sus }] : []),
  },
  /** Raccogliere piu' oggetti (ed eventualmente consegnarli). */
  collect: {
    start(o, ms) { o.items = o.def.items; if (o.def.deliver) o.dpos = ms.game.resolvePos(o.def.deliver); },
    tick(o, ms) {
      const A = ms.game.agents.filter((a) => a.alive), got = o.items.filter((id) => A.some((a) => a.carrying.some((c) => c.id === id)));
      o.all = got.length === o.items.length;
      o.progress = o.all && o.dpos ? 'consegna' : `${got.length}/${o.items.length}`;
      if (o.all && (!o.dpos || A.some((a) => a.carrying.some((c) => o.items.includes(c.id)) && near(a, o.dpos, o.def.radius || 3)))) { o.done = true; o.progress = ''; }
    },
    markers(o, ms) {
      const m = ms.game.pickups.filter((p) => o.items.includes(p.id)).map((p) => ({ x: p.x, y: p.y, kind: 'item', obj: o }));
      return m.length || !o.dpos ? m : [zoneMk(o, o.dpos, o.def.radius || 3, 0, 'CONSEGNA')];
    },
  },
  /** Persuadere un certo numero di persone (e radunarle in un punto). */
  recruit: {
    start(o, ms) { if (o.def.at) o.pos = ms.game.resolvePos(o.def.at); },
    tick(o, ms) {
      const d = o.def, R = d.radius || 5, L = ms.game.units.filter((u) => u.alive && u.persuaded && u.kind !== 'agent' && (!d.kind || u.kind === d.kind));
      const inn = o.pos ? L.filter((u) => near(u, o.pos, R)).length : L.length;
      o.progress = o.pos && L.length >= d.count ? `radunati ${inn}/${d.count}` : `${L.length}/${d.count}`;
      if (inn >= d.count) { o.done = true; o.progress = ''; }
    },
    markers: (o) => (o.pos ? [zoneMk(o, o.pos, o.def.radius || 5, 0, 'RADUNO')] : []),
  },
  /** Vincoli: valgono dall'inizio alla fine, si sciolgono quando il resto e' compiuto. */
  stealth: { tick(o, ms) { constraint(o, ms, ms.game.alarm || (o.def.police !== false && ms.game.heat > 0), 'Allarme scattato'); } },
  clean: { tick(o, ms) { constraint(o, ms, ms.game.stats.civKills > (o.def.max ?? 0), 'Vittime civili'); } },
  intact: { tick(o, ms) { constraint(o, ms, ms.game.stats.agentsLost > 0, 'Un agente è caduto'); } },
  quick: { tick(o, ms) { constraint(o, ms, ms.game.t > o.def.seconds, 'Troppo tardi'); if (!o.done && !o.failed) o.progress = `${Math.ceil(o.def.seconds - ms.game.t)}s`; } },
};

function angStep(a, b, m) { const d = ((b - a + Math.PI * 3) % TAU) - Math.PI; return clamp(d, -m, m); }

export const CONSTRAINTS = new Set(['stealth', 'clean', 'intact', 'quick']);
function constraint(o, ms, broken, why) {
  if (broken) { o.failed = true; o.progress = ''; if (!o.def.optional) ms.game.finish('lose', why); else ms.game.toast(`Bonus perso: ${o.def.text}`, 'warn'); return; }
  if (ms.objectives.every((q) => q === o || q.def.optional || q.done || CONSTRAINTS.has(q.def.type))) o.done = true;
}
