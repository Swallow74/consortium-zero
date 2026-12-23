import { Renderer as Renderer2D } from './render.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';
import { Game } from './game.js';
import { listMissions, loadMissionDef, loadMissionScript, buildMap } from './mission.js';
import { loadProfile, saveProfile, applyResult } from './profile.js';
import { initAudio, startMusic, stopMusic, setVolume, setIntensity, setAmbient, stopAmbient, play, hush } from './audio.js';
import { el } from './util.js';
import { drawPortrait } from './portrait.js';

const app = {
  profile: loadProfile(),
  missions: [],
  game: null,
  speed: 1,
  _paused: false,
  mode: 'menu', // menu | play
  settings: null,
  paused() { return this._paused; },
  menuOpen() { return menuOpen; },
  setSpeed(s) { this.speed = s; this.hud?.flash(`Velocità ${s}x`); },
  togglePause() { if (this.mode !== 'play' || menuOpen || this.choosing) return; this._paused = !this._paused; document.body.classList.toggle('tpause', this._paused); play('click'); },
  toggleMenu() { if (this.mode !== 'play' || this.choosing) return; openMenu(!menuOpen); },
  toggleHelp() { this.showHelp(); },
  go(name, data) { if (name !== 'play') { this.mode = 'menu'; } this.backdrop(name === 'title' || name === 'options' || name === 'credits'); screens.show(name, data); },
  applyQuality() { renderer.quality = this.profile.settings.quality; renderer.resize(); },
  showHelp() {
    const box = el('div', { class: 'overlay', onclick: () => box.remove() },
      el('div', { class: 'panel help' },
        el('h2', {}, 'Comandi'),
        el('table', {}, ...[
          ['Click sinistro', 'Muovi / attacca / persuadi / seleziona'],
          ['Click destro', 'Apri il fuoco sul punto o sul bersaglio'],
          ['Maiusc + click', 'Accoda ordini / selezione multipla'],
          ['Trascina', 'Selezione ad area'],
          ['1-4 / Tab', 'Seleziona agente / prossimo'],
          ['G o Ctrl/Cmd+A', 'Seleziona tutta la squadra'],
          ['TUTTI (in basso)', 'Seleziona tutta la squadra col mouse'],
          ['Q / E', 'Arma precedente / successiva'],
          ['R', 'Usa Medikit'],
          ['B', 'Piazza bomba a tempo'],
          ['T', 'Granata: poi clic sul punto (Esc annulla)'],
          ['X', 'Stop'],
          ['Z', 'Rinfodera / estrai le armi (la polizia non ti ferma)'],
          ['V', 'Sali / scendi da un veicolo vicino'],
          ['WASD / frecce', 'Muovi la telecamera'],
          ['Doppio click agente', 'Centra la telecamera'],
          ['Minimappa', 'Click: sposta la vista · Click destro: muovi la squadra'],
          ['Rotella / + −', 'Zoom'],
          ['Tasto centrale', 'Trascina la mappa · con Maiusc ruota la visuale'],
          [', / .', 'Ruota la visuale di 45°'],
          ['Terminali e cariche', 'Porta un agente sul punto e tienilo fermo: più agenti, più in fretta'],
          ['C / F', 'Centra squadra / segui squadra'],
          ['Spazio / P', 'Pausa tattica (puoi dare ordini in pausa)'],
          ['[ / ]', 'Velocità di gioco'],
          ['HUD › VELOCITÀ', 'Click per cambiare velocità'],
          ['Barre ADR/PER/INT', 'Clic per regolare i livelli di droga (Maiusc = tutti)'],
          ['Esc', 'Menu di pausa'],
        ].map(([k, v]) => el('tr', {}, el('td', {}, el('kbd', {}, k)), el('td', {}, v)))),
        el('p', { class: 'muted' }, 'Clicca per chiudere')));
    document.body.append(box);
  },
  /** Citta' viva dietro al menu principale. */
  backdrop(on) {
    if (!renderer.blank) return;
    if (!on) { if (renderer.game?.demo) renderer.setGame(null); return; }
    if (renderer.game?.demo) return;
    const def = { id: '_menu', name: '', theme: 'citta', weather: 'rain', crowd: 110, traffic: 16, start: { anchor: 'plaza' }, seed: 77,
      map: { generate: { seed: 77, w: 60, h: 60, layout: 'organico', water: 'fiume', plaza: 0.12, park: 0.12, heightBias: 1.5 } },
      entities: [{ kind: 'police', count: 5, zone: 'pave' }], objectives: [{ type: 'custom', id: 'mai' }] };
    const p = JSON.parse(JSON.stringify(this.profile));
    for (const a of p.agents) a.alive = true;
    const g = new Game(def, p, buildMap(def), null);
    g.demo = true; g.sel.clear();
    for (const a of g.agents) a.holstered = true;
    renderer.settings = this.profile.settings;
    renderer.setGame(g);
  },
  async startMission(m) {
    try {
      const def = await loadMissionDef(m._folder || m.folder || m.id);
      const script = await loadMissionScript(def);
      const mapData = buildMap(def);
      initAudio();
      this.applyAudio();
      const g = new Game(def, this.profile, mapData, script);
      g.onChoice = (c, done) => showChoice(c, done);
      g._renderer = renderer; // per ctx.focus() degli script di missione
      this.game = g;
      renderer.setGame(g); // sostituisce anche l'eventuale sfondo del menu
      hud.setGame(g, renderer);
      this.settings = this.profile.settings;
      renderer.settings = this.profile.settings;
      this.speed = 1;
      this._paused = false;
      document.body.classList.remove('tpause');
      this.mode = 'play';
      input.enabled = true;
      screens.hide();
      hudRoot.classList.remove('hidden');
      pauseEl.classList.add('hidden');
      renderer.centerOn(g.start.x, g.start.y, false);
      g.toast(def.name, 'info');
      startMusic(0.3);
      setAmbient(this.profile.settings.weatherFx === false ? null : g.weather);
    } catch (e) {
      console.error(e);
      this.mode = 'menu';
      input.enabled = false;
      this.game = null;
      hudRoot.classList.add('hidden');
      this.go('error', { msg: e.message });
    }
  },
  applyAudio() {
    const s = this.profile.settings;
    setVolume('voice', s.voice ?? 1);
    setVolume('master', s.master); setVolume('sfx', s.sfx); setVolume('music', s.music);
  },
  endMission() {
    const g = this.game;
    const def = g.def;
    const sum = applyResult(this.profile, def, g);
    this.mode = 'menu';
    input.enabled = false;
    this.game = null;
    hudRoot.classList.add('hidden');
    pauseEl.classList.add('hidden');
    document.body.classList.remove('tpause');
    menuOpen = false;
    renderer.setGame(emptyGameStub());
    screens.root.classList.remove('hidden');
    hush();
    stopAmbient();
    startMusic(0.15);
    screens.show('debrief', { sum, def });
  },
};

const canvas = document.getElementById('game');
const hudRoot = document.getElementById('hud');
const screenRoot = document.getElementById('screen');
const pauseEl = document.getElementById('pause');
const renderer = await makeRenderer();
const hud = new Hud(hudRoot, app);
const screens = new Screens(screenRoot, app);
const input = new Input(canvas, renderer, app);

/** Renderer 3D; se il WebGL2 manca si ripiega sul vecchio Canvas 2D (`?r=2d` lo forza). */
async function makeRenderer() {
  if (!new URLSearchParams(location.search).has('r')) {
    try {
      if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2 assente');
      const { Renderer } = await import('./gfx/renderer3d.js');
      return await Renderer.create(canvas);
    } catch (e) { console.warn('Renderer 3D non disponibile, uso il 2D', e); }
  }
  return new Renderer2D(canvas);
}
app.input = input;
renderer.onThunder = () => play('thunder', 0.5 + Math.random() * 0.4, Math.random() - 0.5);

/** Bivio narrativo: ferma il mondo e aspetta una decisione. */
function showChoice(c, done) {
  app._paused = true; app.choosing = true;
  input.enabled = false;
  play('choice');
  const face = el('canvas', { width: 192, height: 192, class: 'cm-face big' });
  if (c.who) drawPortrait(face.getContext('2d'), c.who);
  const box = el('div', { class: 'overlay choice' }, el('div', { class: 'panel choice-box' },
    el('header', {}, c.who ? face : null, el('div', {}, el('h2', {}, c.title), el('p', {}, c.text))),
    el('div', { class: 'choice-opts' }, c.options.map((o, i) => el('button', { class: 'choice-opt', onclick: () => {
      box.remove(); app.choosing = false; input.enabled = true;
      app._paused = document.body.classList.contains('tpause');
      play('click'); done(i);
    } }, el('b', {}, o.label), el('span', {}, o.desc || ''))))));
  document.body.append(box);
  box.querySelector('button').focus();
}
app.hud = hud;
app.screens = screens;
app.settings = app.profile.settings;
renderer.settings = app.profile.settings;
app.applyQuality();
let menuOpen = false;

function emptyGameStub() { return null; }

function openMenu(open) {
  menuOpen = open;
  const g = app.game;
  if (open) {
    app._paused = true;
    pauseEl.innerHTML = '';
    pauseEl.append(el('div', { class: 'panel pause-box' },
      el('h2', {}, 'MENU'),
      el('button', { class: 'btn big', onclick: () => openMenu(false) }, 'Riprendi'),
      el('button', { class: 'btn', onclick: () => app.showHelp() }, 'Comandi'),
      el('button', { class: 'btn', onclick: () => { menuOpen = false; app._paused = false; g.finish('lose', 'Missione abbandonata'); } }, 'Abbandona missione')));
    pauseEl.classList.remove('hidden');
  } else {
    app._paused = document.body.classList.contains('tpause');
    pauseEl.classList.add('hidden');
  }
}

function resize() { renderer.resize(); }
window.addEventListener('resize', resize);

// ---- ciclo principale ----
let last = performance.now();
let endTimer = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const g = app.game;
  if (app.mode === 'play' && g) {
    if (!app._paused) {
      // sotto-passi per stabilità con velocità alte
      const total = dt * app.speed;
      const steps = Math.ceil(total / 0.034);
      for (let i = 0; i < steps; i++) g.update(total / steps);
    }
    // camera
    const pan = input.panVector();
    renderer.updateCamera(dt, pan);
    if (app.settings.follow && !pan.x && !pan.y && !renderer.camT) {
      const alive = g.agents.filter((a) => a.alive && g.sel.has(a));
      if (alive.length) {
        const cx = alive.reduce((s, a) => s + a.x, 0) / alive.length, cy = alive.reduce((s, a) => s + a.y, 0) / alive.length;
        renderer.cam.x += (cx - renderer.cam.x) * Math.min(1, dt * 3);
        renderer.cam.y += (cy - renderer.cam.y) * Math.min(1, dt * 3);
      }
    }
    renderer.render(dt);
    hud.update(dt);
    if (g.over) {
      endTimer += dt;
      if (!menuOpen && endTimer > 1.8) { endTimer = 0; app.endMission(); }
      else if (menuOpen && g.over) { endTimer = 0; app.endMission(); }
    } else endTimer = 0;
  } else {
    if (renderer.idle) renderer.idle(dt);
    else { const ctx = renderer.ctx; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#04070d'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  }
}

async function boot() {
  app.missions = await listMissions();
  app.missions.forEach((m) => (m._folder = m.folder || m.id));
  // arricchisce con i dati delle missioni (nome, regione, requisiti...)
  const full = [];
  for (const m of app.missions) {
    try {
      const d = await loadMissionDef(m.folder || m.id);
      full.push({ ...d, _folder: m.folder || m.id });
    } catch (e) { console.warn('missione ignorata', m, e); }
  }
  full.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  app.missions = full;
  app.applyAudio();
  app.go('title');
  document.getElementById('loading')?.remove();
  window.__app = app;
  window.__r = renderer;
  window.__input = input;
  requestAnimationFrame(frame);
}

// Audio e musica dopo il primo gesto dell'utente
const unlock = () => { initAudio(); app.applyAudio(); startMusic(0.15); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

boot();
