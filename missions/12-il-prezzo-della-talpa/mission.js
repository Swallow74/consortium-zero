// Il prezzo della Talpa — missione a bivio: l'uomo o l'archivio.
// La scelta resta nella memoria della campagna (flag "talpa") e cambia il finale.
export default {
  init(ctx) {
    const t = ctx.get('talpa');
    if (t) t.scripted = { mul: 1 }; // legato: non si muove e non scappa
  },
  onObjective(ctx, o) {
    if (o.def.id !== 'libera') return;
    const c = ctx.pos({ anchor: 'cella' });
    ctx.focus(c.x, c.y);
    ctx.trigger({ anchor: 'cella' }, 3, () => ctx.choice({
      who: 'La Talpa',
      title: 'L’archivio brucia, la Talpa è legata',
      text: 'Le fiamme sono già sullo scaffale dei dati. La Talpa vi guarda e non dice niente. C’è tempo per una cosa sola.',
      options: [
        { label: 'Slegare la Talpa', desc: 'L’archivio va perduto. Portatelo al furgone, a sud-est. Un uomo dentro la Aurex non si dimentica di chi lo ha tirato fuori.', fn: (x) => this.save(x) },
        { label: 'Prendere l’archivio', desc: 'La mappa del nucleo di MADRE. Con quella, il lavoro finale sarà più rapido. Il Centralino non ve lo perdonerà.', fn: (x) => this.archive(x) },
      ],
    }));
  },
  save(ctx) {
    ctx.flag('talpa', 'salva');
    const t = ctx.get('talpa'), a = ctx.pos({ anchor: 'archivio' });
    t.scripted = null;
    ctx.faction(t, 0);
    ctx.give(t, 'pistol', 40);
    ctx.explode(a.x, a.y, 2);
    ctx.dialog([
      ['La Talpa', 'Tre giorni che non dormo. Se svengo, non lasciatemi guidare.', 'good'],
      ['Voss', 'Avete appena bruciato due anni di lavoro. Ne riparleremo.', 'bad'],
      ['Centralino', 'Il furgone è a sud-est. Grazie. Davvero.', 'good'],
    ]);
    ctx.complete('scelta');
    ctx.addObjective({ type: 'escort', target: 'talpa', at: { anchor: 'se' }, radius: 4, text: 'Porta la Talpa al furgone' });
    this.hunt(ctx);
  },
  archive(ctx) {
    ctx.flag('talpa', 'archivio');
    const t = ctx.get('talpa'), c = ctx.pos({ anchor: 'cella' });
    ctx.explode(c.x, c.y, 2.4);
    ctx.kill(t);
    ctx.spawnPickup({ id: 'arch', item: 'dati', label: 'Archivio', quest: true, at: { anchor: 'archivio' } });
    ctx.dialog([
      ['La Talpa', 'Lo capisco. Al vostro posto… no. Al vostro posto no.', 'bad'],
      ['Voss', 'La mappa del nucleo. Eccellente. Tornate a casa.', 'good'],
      ['Centralino', '…', 'bad'],
    ]);
    ctx.complete('scelta');
    ctx.addObjective({ type: 'retrieve', item: 'arch', deliver: { anchor: 'spawn' }, radius: 4, text: 'Prendi l’archivio e portalo all’estrazione' });
    this.hunt(ctx);
  },
  hunt(ctx) {
    ctx.after(6, () => ctx.act({ message: 'Rinforzi Aurex sul lungofiume', wave: { entities: [
      { kind: 'enemy', count: 2, at: { anchor: 'magazzino' }, spread: 5, weapons: ['uzi', 'medikit'] },
      { kind: 'guard', count: 4, at: { anchor: 'magazzino' }, spread: 6, weapons: ['uzi'], ai: 2 },
    ] } }));
  },
};
