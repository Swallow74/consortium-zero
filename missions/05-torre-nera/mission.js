// Script opzionale di missione. Esporta un oggetto con hook facoltativi.
// ctx: game, time, spawn(spec), spawnPickup(spec), pos(spec), say(testo, tipo), get(id), units(filtro),
//      agents(), complete(idCustom), fail(motivo), win(), addObjective(def), alarm()
export default {
  init(ctx) {
    ctx.dialog([['Centralino', 'I cancelli vogliono una tessera. Ce n’è una a sud-ovest, custodita male.', 'warn']]);
    ctx.state.waveSent = false;
  },
  update(ctx) {
    // l'obiettivo "card" si completa quando un agente possiede la tessera
    if (ctx.agents().some((a) => a.has('access'))) ctx.complete('card');
  },
  onKill(ctx, victim) {
    if (victim.id === 'boss' && !ctx.state.waveSent) {
      ctx.state.waveSent = true;
      ctx.dialog([['Voss', 'Kessler non risponde più al telefono. Splendido. Ora uscite, arrivano i suoi.', 'good']]);
      ctx.alarm();
      ctx.spawn({ kind: 'enemy', count: 3, at: { anchor: 'tower_door' }, spread: 3, weapons: ['uzi', 'medikit'], minDist: 0 });
      ctx.spawn({ kind: 'guard', count: 4, at: { anchor: 'yard' }, spread: 4, weapons: ['uzi'], minDist: 0 });
    }
  },
};
