# Consortium Zero

Gioco tattico isometrico per browser, ispirato a *Syndicate* di Bullfrog: quattro agenti in cappotto nero, una città viva, una campagna di 14 missioni con bivi e tre finali.
Motore 3D su WebGL2 (three.js, incluso in `vendor/`), nessuna build e nessun server applicativo: basta un hosting statico o PHP. Nessun materiale di Bullfrog/EA/FreeSynd.
Lavori automatici (agenti AI): iniziare da `AGENTS.md`; creazione missioni: `docs/MISSIONI_AI.md`.

## Screenshot
|Menu con la città viva|Zero assoluto (artico)|
|---|---|
|![Menu](screenshots/menu.jpg)|![Zero assoluto](screenshots/zero-assoluto.jpg)|
|Oro freddo (deserto)|Briefing|
|![Oro freddo](screenshots/oro-freddo.jpg)|![Briefing](screenshots/briefing.jpg)|

## Avvio
- Locale: `python3 serve.py` → http://localhost:8080
- Aruba (PHP): carica la cartella così com'è; `missions.php` elenca le missioni. Senza PHP: `python3 tools/build_index.py` genera `missions/index.json` (fallback statico).

## Gioco
4 agenti cyborg, Persuadertron (capacità limitata, cresce con "Cervello"), barre droghe ADR/PER/INT, potenziamenti, armeria che si sblocca missione dopo missione, veicoli (V per salire, investono), traffico urbano realistico: corsie a senso unico che formano anelli intorno agli isolati, auto che vanno nel verso giusto, code agli incroci che defluiscono, pedoni che si scansano. Tessere accesso e cancelli, polizia con livello di allerta, morte permanente (reclutamento a pagamento). Salvataggio in localStorage.
Comandi: `F1` / `H` in gioco. Novità: `X` stop, `Z` rinfodera/estrai (o riclicca l'arma attiva nella carta agente), `WASD` camera, ordini anche in pausa tattica (anteprima tratteggiata dei percorsi), doppio click su agente = centra, tasto `G` o `Ctrl/Cmd+A` o pulsante `TUTTI` sotto la barra delle squadre = seleziona tutta la squadra in un colpo, click destro sulla minimappa = muovi la squadra, tooltip sulle unità, chip `GLOSSARIO` a sinistra in gioco = significati dei testi dell'HUD. Novità di questa revisione: ambiente audio meteo (pioggia/vento/ronzio città con dissolvenze, disattivato con "Effetti meteo"), passi sonori degli agenti, riga VELOCITÀ nel pannello cliccabile per cambiare 1x→1.5x→2x→3x→0.5x, bonus velocità live nel TEMPO, stelle polizia sincronizzate con gli effettivi rinforzi, relitti che si raffreddano e spariscono. Kit narrativo per gli script di missione (dialoghi a tempo, zone-trigger, talpe che cambiano fazione, coprifuoco, meteo dinamico, camera cut) + obiettivi a tappe (`via`) e `board` (salire su un veicolo): missione 07 "Il corriere del tramonto".

IA nemica: rilevamento graduale (indicatore `?`, più lento con armi rinfoderate), memoria condivisa, allarme tra alleati, ricerca in più punti e ritorno alla posizione, flanking, strafe, ripari prenotati (niente ammassamenti), soppressione da colpi vicini, raffiche, anticipo del bersaglio (livello 3), ritirata se in inferiorità, medikit, recupero di armi a terra, evitamento di bombe e missili. Precisione e danno scalano col livello `ai`.

Polizia: con calore 0 intima "GETTA L'ARMA!" a chi gira armato; se rinfoderi entro il timer ti lascia andare, altrimenti attacca. Il calore (stelle) sale con spari, vittime e aggressioni; oltre le soglie arrivano volanti di rinforzo (disattivabili con `"policeBackup": false`).

Compagni: gli agenti estraggono le armi da soli se la squadra è attaccata, gli agenti non selezionati senza ordini seguono il gruppo in formazione (si fermano se ingaggiati in combattimento o con ordini in corso), usano il medikit in emergenza, concentrano il fuoco. IPA come nell'originale: ADR = velocità e cadenza, PER = reattività e portata, INT = precisione e comportamenti sensati (fuoco in movimento, medikit, schivata esplosivi). I persuasi seguono il proprio agente in formazione, salgono sui suoi veicoli, raccolgono armi e lo assistono.

Riparo e granate: chi sta fermo dietro casse, barriere, fioriere e chioschi schiva metà dei colpi da quella direzione; `T` + clic lancia una granata, che stana chi è al riparo e sfonda i cancelli. I nemici fanno lo stesso: un coordinatore di squadra assegna i ruoli (fuoco di copertura, aggiramento, assalto, tiratore) e chi vi scopre chiama rinforzi via radio dopo un paio di secondi. Eliminarlo prima interrompe la chiamata.

Armi nascoste (`Z`): fuori dalle aree recintate siete passanti qualunque per le guardie. Dentro, o con un'arma in mano, no.

Città: la folla ha abitudini (passeggia sulle strisce, si siede, compra, telefona), il traffico rispetta i semafori, i robot fattorini consegnano. Durante una sparatoria c'è chi scappa, chi si accuccia e chi chiama la polizia; dopo arrivano curiosi e ambulanze.

Grafica: renderer WebGL2 in `js/gfx/` (luci della città in lightmap dinamica, riflessi sul bagnato, ombre, bloom, pioggia, neve e nebbia, edifici che si aprono davanti alla squadra, risoluzione dinamica). `,` e `.` ruotano la visuale. Senza WebGL2 si ripiega sul vecchio renderer 2D, che si può forzare con `?r=2d`.

Audio: musica a due strati che si incrociano secondo l'intensità, voci sintetiche per briefing, radio, nemici e altoparlanti, effetti generati con WebAudio. Se mancano i file in `assets/audio` il gioco torna al sintetizzatore e ai soli testi.

## Aggiungere una missione
Copia una cartella in `missions/` (es. `missions/06-nome/`) con un `mission.json` (e opzionalmente `mission.js`). Le cartelle che iniziano con `_` sono ignorate; `missions/_template` è il modello. Nessuna modifica al codice.

### mission.json (campi principali)
- `name`, `order`, `requires:[id missioni]`, `region:{name,x,y}` (x,y 0..1 sulla mappa), `difficulty` 1-5, `reward`, `parTime`, `timeLimit`, `unlocks:[armi]`, `briefing`, `traffic`, `policeHostile`, `maxCivilianCasualties`, `sequential`, `script`, `weather` (`clear|rain|fog`), `ambient` (colore CSS della luce ambiente notturna), `policeBackup` (false = niente rinforzi), `theme` (preset `citta|deserto|industriale|artico|tossico|tramonto` o oggetto con colori di edifici, strade, erba, mare; vedi `docs/MISSIONI_AI.md`).
- `map`: `{ "generate": {seed,w,h,layout,water,block,park,plaza,heightBias} }` oppure `{ "ascii": [...], "anchors": {nome:[x,y]} }`.
  - `generate.layout`: `grid` (griglia ortogonale, default) | `distretti` (isolati densi al centro, grandi blocchi in periferia, viali diagonali) | `radiale` (anelli concentrici + assi passanti) | `organico` (strade a T, tessuto medievale) | `auto` (scelta dal seed).
  - `generate.water`: `none` | `south` | `east` | `fiume` (meandro con ponti: le corsie lo attraversano) | `baia` (angolo di mare). In `auto` l'acqua compare a caso.
  - ASCII: `.` marciapiede `+` piazza `Z` pista `,` erba `~` acqua `T` albero `F` recinto `G` cancello (tessera) `1-9`/`#` edifici (altezza) `> < v ^` corsie a senso unico (le auto le percorrono solo in quella direzione; `X`/`=` incroci, svoltabili in ogni corsia coerente).
  - Ancore generate: `spawn plaza pad park center tower tower_door nw ne se sw`.
- `start`: posizione (vedi sotto). Posizioni: `[x,y]`, `{anchor,dx,dy}`, `{rect:[x0,y0,x1,y1]}`, `{random:"pave|plaza|grass|road",near,radius}`.
- `entities[]`: `kind` = `civilian|scientist|guard|police|enemy|vip|vehicle`; `id`, `count`, `at`+`spread` | `area` | `zone`, `weapons`, `hp`, `speed`, `ai` (1-3), `vision`, `patrol` (`"random"` o lista posizioni), `group`, `tags`, `persuadable`, `persuadeCost`. Veicoli: `type` (car|van|armored|police), `hostile`, `parked`, `route:[posizioni]` (pattuglia: il veicolo insegue i waypoint in ordine, avanzando solo a fine tratta).
- `pickups[]`: `{item, at, quest, id, label}`.
- `image`: nome della tavola in `assets/img` (senza estensione), mostrata su mappa e briefing. `crowd`: numero di passanti (default 60).
- `map.stamps[]`: strutture disegnate a mano sopra la città generata: `{id, near:"ne"|[x,y], rows:[...], legend:{A:"nomeAncora"}}`. Nelle righe valgono i caratteri ASCII più gli arredi `c` cassa, `b` barriera, `r` reattore, `t` terminale, `p` fioriera, `k` chiosco, `s` bancarella; lo spazio lascia la mappa com'era. Le maiuscole in `legend` diventano ancore; `id` è l'ancora dell'ingresso e il nome della zona da aprire.
- `intro` e, negli obiettivi, `onStart`, `onDone`, `onFail`, `onPoint`: azioni dichiarative `{dialog:[[chi,testo,tipo]], message, weather, lockdown, heat, opens, flag:{k:v}, wave:{message,entities,to}, focus, alarm, objective, after:{t,...}, if:{flag:valore}}`.
- `waves[]`: `{time | onAlarm | onHeat, entities, message, alert}`.
- `objectives[]`: `kill`, `persuade`, `eliminate` (faction/group), `reach` (at, radius, `via:[posizioni]` per consegne a tappe in ordine, `all:false` = basta un agente; scatta dopo gli altri obbligatori, `early:true` per esonerarlo), `retrieve` (item, deliver), `destroy`, `escort`, `board` (target=veicolo con id: completato quando un agente sale a bordo; mezzo distrutto = sconfitta), `survive`, `custom`. Opzionali: `optional`, `bonus`, `text`.

- Obiettivi avanzati: `hack` (at/points, seconds, noisy, opens, waves[{at:0-1}]), `plant` (points, fuse, together), `capture` (at, radius, seconds), `defend` (at/target, radius, seconds, grace, waves[{t}]), `tail` (target, route, min, max), `collect` (items, deliver), `recruit` (count, at, radius). Vincoli, di norma `optional` con `bonus`: `stealth`, `clean` (max), `intact`, `quick` (seconds). `requires:[id]` nasconde un obiettivo finché i precedenti non sono compiuti.

### mission.js (facoltativo)
`export default { init(ctx), update(ctx,dt), onKill(ctx,vittima,killer), onPersuade, onPickup, onObjective(ctx,obj) }` con `ctx.spawn`, `ctx.say`, `ctx.complete(id)`, `ctx.fail`, `ctx.win`, `ctx.addObjective`, `ctx.alarm`, `ctx.agents()`, `ctx.get(id)`, `ctx.objective(id)`, `ctx.openZone(id)`, `ctx.act(azioni)`, `ctx.choice({who,title,text,options:[{label,desc,fn}]})` (bivio), `ctx.flag(k[,v])` (memoria della campagna, salvata a missione vinta), `ctx.setPath(unit,x,y)`, `ctx.damage(vittima,amt,fonte,tipo)`. Kit narrativo: `ctx.after(sec,fn)` / `ctx.every(sec,fn)` (scheduler), `ctx.dialog([[speaker,text,tone],...],gap)` (tostade a cascata), `ctx.trigger(pos,radius,fn)` (una sola volta all'ingresso in zona), `ctx.faction(u,0)` (defezione: alleato che segue la squadra), `ctx.give(u,arma,munizioni)`, `ctx.heal(u,n)`, `ctx.remove(u)` (scomparsa per dipartite scripted), `ctx.heat(n)`, `ctx.weather('clear|rain|fog')`, `ctx.lockdown(on)` (coprifuoco: polizia permanente, calore a 100), `ctx.focus(x,y)` (carrellata camera). Esempi: `missions/05-torre-nera/mission.js` (ondate al boss), `missions/06-esecuzione/mission.js` (carnefice che insegue l'ostaggio con `escort`+`kill`), `missions/07-corriere/mission.js` (vetrina completa del kit: talpa, coprifuoco, meteo, camera cut).

## Missioni casuali e agenti AI
`python3 tools/random_mission.py` crea una missione valida (tipo, tema, difficoltà casuali o scelti; `--after <cartella>` la lega a un checkpoint di campagna); `python3 tools/validate_mission.py` la controlla. Guida completa per agenti AI: `docs/MISSIONI_AI.md`. Punto d'ingresso standard per agenti di coding (regole, mappa del motore, riferimenti): `AGENTS.md`.

## Struttura
`js/` motore e regole · `js/gfx/` renderer 3D · `css/` · `missions/` · `assets/` modelli, texture, immagini, audio · `vendor/three/` · `tools/assets/` script che rigenerano gli asset · `serve.py` · `missions.php`.

## Riconoscimenti
- three.js (MIT, `vendor/three/LICENSE`).
- Personaggi e animazioni: Quaternius (CC0). Materiali fotografici: Poly Haven (CC0). Confini della mappa: Natural Earth (pubblico dominio).
- Oggetti, veicoli ed edifici: modellati da script in Blender (`tools/assets/build_props.py`).
- Musica generata con YuE2, voci sintetiche con VoxCPM2, ritratti, tavole e cartelloni con Qwen-Image e Ideogram. Nessuna voce o persona reale.
