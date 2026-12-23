// Ora Zero — il finale. Le scelte fatte nella missione 12 cambiano le carte in tavola,
// il verdetto su MADRE cambia l'ultimo obiettivo (flag "finale").
export default {
  init(ctx) {
    // il cuore di MADRE: quattro reattori attorno al punto d'incontro
    const m = ctx.pos({ anchor: 'madre' });
    if (m) for (const [dx, dy] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) ctx.game.scenery.push({ m: 'reactor', x: m.x + dx, y: m.y + dy, yaw: 0, o: { on: 2 } });
    const talpa = ctx.flag('talpa');
    ctx.dialog([['Voss', 'Ci siamo. Due sottostazioni, poi il nucleo. Ricordate per chi lavorate.', 'info']]);
    if (talpa === 'salva') {
      ctx.dialog([['La Talpa', 'Ho ancora un amico alla porta est. Vi porto dentro io, ma siate svelti.', 'good']]);
      const t = ctx.spawn({ kind: 'guard', id: 'talpa', name: 'La Talpa', at: { anchor: 'spawn' }, weapons: ['uzi', 'medikit'], ai: 3, hp: 150, model: 'workerM', persuadable: false })[0];
      if (t) ctx.faction(t, 0);
      ctx.openZone('nucleo');
    } else if (talpa === 'archivio') {
      ctx.dialog([['Centralino', 'La mappa della Talpa funziona: i pilastri cederanno in metà tempo. Spero ne sia valsa la pena.', 'warn']]);
      const p = ctx.objective('pilastri');
      if (p) p.def = { ...p.def, seconds: 8 };
    }
  },
  onObjective(ctx, o) {
    if (o.def.id === 'buio') {
      ctx.openZone('nucleo');
      ctx.lockdown(true);
      ctx.weather('fog');
      ctx.dialog([
        ['Centralino', 'Metà città è al buio e i cancelli del nucleo sono aperti. Coprifuoco totale: vi cercano tutti.', 'bad'],
        ['Madre', 'Avete spento le luci perché avevate paura che vi guardassi. Io vi ascolto, da sempre.', 'bad'],
      ]);
    }
    if (o.def.id === 'pilastri') {
      const m = ctx.pos({ anchor: 'madre' });
      ctx.focus(m.x, m.y);
      ctx.dialog([['Madre', 'Basta spari. Venite qui. Parliamo.', 'warn']]);
      ctx.trigger({ anchor: 'madre' }, 2.6, () => this.verdict(ctx));
    }
  },
  verdict(ctx) {
    ctx.choice({
      who: 'Madre',
      title: 'MADRE aspetta una risposta',
      text: '«Tengo in piedi le vostre città mentre voi vi sparate per possederle. Se mi spegnete, undici miliardi di persone si sveglieranno di colpo, senza nessuno che dica loro cosa fare. Se mi date a Voss, si sveglierà soltanto lei.»',
      options: [
        { label: 'Distruggere MADRE', desc: 'I chip tacciono per sempre. Nessun padrone, nessuna rete. Che cosa accadrà dopo non lo sa nessuno.', fn: (x) => this.end(x, 'silenzio') },
        { label: 'Consegnarla al Consorzio', desc: 'Voss avrà il controllo di ogni mente connessa. È il lavoro per cui siete pagati.', fn: (x) => this.end(x, 'controllo') },
        { label: 'Lasciarla libera', desc: 'Niente catene, niente padroni: né voi, né Voss. Il Consorzio vi darà la caccia per il resto della vita.', fn: (x) => this.end(x, 'liberta') },
      ],
    });
  },
  end(ctx, f) {
    ctx.flag('finale', f);
    ctx.complete('verdetto');
    const out = { type: 'reach', at: { anchor: 'spawn' }, radius: 5, text: 'Uscite vivi da Neo Ginevra' };
    const hunt = (who) => ctx.after(4, () => ctx.act({ message: who, wave: { entities: [
      { kind: 'enemy', count: 4, at: { anchor: 'nucleo' }, spread: 5, weapons: ['uzi', 'medikit'] },
      { kind: 'vehicle', type: 'gunship', at: { anchor: 'ne' }, hostile: true, hp: 700 },
    ] } }));
    if (f === 'silenzio') {
      ctx.dialog([['Madre', 'Allora buonanotte. Spegnete la luce, quando uscite.', 'warn'], ['Centralino', 'Cariche sul nucleo, poi fuori. È finita.', 'good']]);
      ctx.addObjective({ id: 'fine', type: 'plant', at: { anchor: 'madre' }, seconds: 6, fuse: 45, booms: 7, blast: 4, text: 'Mina il cuore di MADRE' });
      hunt('Gli ultimi custodi vi danno la caccia');
    } else if (f === 'controllo') {
      ctx.dialog([['Voss', 'Undici miliardi di voci, e tutte dicono il mio nome. Tornate a casa, vi siete guadagnati un aumento.', 'good'], ['Centralino', 'Io… stacco. Buona fortuna, squadra.', 'bad']]);
      ctx.addObjective({ id: 'fine', type: 'hack', at: { anchor: 'madre' }, seconds: 20, text: 'Trasferisci MADRE al Consorzio' });
      hunt('I custodi difendono il nucleo');
    } else {
      ctx.dialog([['Madre', 'Nessuno me lo aveva mai chiesto. Vi apro la strada.', 'good'], ['Voss', 'Traditori. A tutte le unità del Consorzio: sparate a vista.', 'bad']]);
      ctx.lockdown(false);
      hunt('Squadre del Consorzio in avvicinamento');
    }
    ctx.addObjective(out);
  },
};
