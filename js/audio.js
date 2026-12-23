// Audio: effetti sintetizzati con WebAudio, musica e voci da file (assets/audio); senza file resta tutto sintetico.
let ctx = null, master = null, sfxBus = null, musBus = null, ambBus = null, noiseBuf = null;
const vol = { master: 0.8, sfx: 0.9, music: 0.45, voice: 1 };
let voiceBus = null, radioBus = null, duck = 1;
let curOut = null;
let musicOn = false, musicTimer = null, step = 0, intensity = 0.3, nextT = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  sfxBus = ctx.createGain();
  musBus = ctx.createGain();
  ambBus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  voiceBus = ctx.createGain(); voiceBus.connect(master);
  // voci radio: banda telefonica e un filo di saturazione
  radioBus = ctx.createBiquadFilter(); radioBus.type = 'highpass'; radioBus.frequency.value = 340;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3900;
  const ws = ctx.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 1.7); } ws.curve = cv;
  radioBus.connect(lp); lp.connect(ws); ws.connect(voiceBus);
  sfxBus.connect(master); musBus.connect(master); ambBus.connect(master); master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVol();
  loadManifest();
}

export function setVolume(k, v) { vol[k] = v; applyVol(); }
export function getVolume() { return { ...vol }; }
function applyVol() {
  if (!ctx) return;
  master.gain.value = vol.master;
  sfxBus.gain.value = vol.sfx;
  musBus.gain.value = vol.music * 0.5;
  voiceBus.gain.value = (vol.voice ?? 1) * 1.1;
  trackGains();
  ambBus.gain.value = vol.sfx * 0.8;
}

function tone(f0, f1, dur, type = 'square', v = 0.2, delay = 0, bus = null) {
  if (!ctx) return;
  bus ||= curOut || sfxBus;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, v = 0.3, f0 = 4000, f1 = 600, delay = 0, q = 0.7) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(curOut || sfxBus);
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
}

const lastPlay = {};
const SFX = {
  pistol: () => { noise(0.12, 0.35, 5000, 500); tone(380, 90, 0.1, 'square', 0.12); },
  uzi: () => { noise(0.07, 0.25, 6000, 900); tone(520, 140, 0.05, 'square', 0.08); },
  shotgun: () => { noise(0.3, 0.55, 3500, 250); tone(160, 45, 0.25, 'sawtooth', 0.2); },
  minigun: () => { noise(0.05, 0.22, 4000, 700); tone(220, 90, 0.05, 'square', 0.08); },
  longrange: () => { noise(0.35, 0.4, 7000, 400); tone(900, 60, 0.3, 'sawtooth', 0.15); },
  laser: () => { tone(1700, 220, 0.28, 'sawtooth', 0.14); tone(850, 110, 0.3, 'sine', 0.12); },
  flame: () => { noise(0.14, 0.2, 1800, 500, 0, 0.3); },
  gauss: () => { tone(120, 38, 0.5, 'sine', 0.4); noise(0.3, 0.3, 2500, 200); tone(2400, 300, 0.22, 'sawtooth', 0.07); },
  explosion: () => { noise(1.2, 0.9, 1800, 60, 0, 1); tone(90, 24, 0.9, 'sine', 0.5); },
  hit: () => { noise(0.06, 0.18, 1500, 400); },
  death: () => { tone(420, 80, 0.4, 'sawtooth', 0.12); },
  pickup: () => { tone(660, 990, 0.1, 'square', 0.08); tone(990, 1320, 0.12, 'square', 0.08, 0.08); },
  persuade: () => { [440, 554, 659, 880].forEach((f, i) => tone(f, f * 1.01, 0.12, 'triangle', 0.14, i * 0.06)); },
  heal: () => { tone(500, 900, 0.3, 'sine', 0.16); },
  click: () => { tone(900, 700, 0.04, 'square', 0.05); },
  error: () => { tone(160, 120, 0.18, 'sawtooth', 0.1); },
  alarm: () => { tone(660, 880, 0.25, 'square', 0.07); tone(880, 660, 0.25, 'square', 0.07, 0.25); },
  complete: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.16, i * 0.1)); },
  fail: () => { [330, 262, 208, 165].forEach((f, i) => tone(f, f * 0.98, 0.3, 'sawtooth', 0.12, i * 0.14)); },
  beep: () => { tone(1200, 1200, 0.05, 'sine', 0.06); },
  bomb: () => { tone(1000, 1000, 0.05, 'sine', 0.1); },
  gate: () => { tone(200, 400, 0.4, 'sawtooth', 0.08); },
  car: () => { tone(60, 50, 0.15, 'sawtooth', 0.04); },
  siren: () => { tone(700, 1050, 0.35, 'triangle', 0.05); tone(1050, 700, 0.35, 'triangle', 0.05, 0.35); },
  warn: () => { tone(520, 520, 0.09, 'square', 0.07); tone(390, 390, 0.12, 'square', 0.07, 0.11); },
  holster: () => { noise(0.05, 0.12, 3000, 1200); tone(300, 220, 0.05, 'square', 0.04, 0.03); },
  turret: () => { noise(0.08, 0.3, 5000, 700); tone(260, 80, 0.08, 'square', 0.1); },
  shell: () => { tone(3200, 2600, 0.03, 'sine', 0.02); },
  step: () => { noise(0.04, 0.05, 900, 300); },
  throw: () => { noise(0.16, 0.12, 1400, 500); tone(1500, 1500, 0.03, 'sine', 0.05); },
  clink: () => { tone(2600, 2100, 0.07, 'triangle', 0.07); tone(3900, 3300, 0.05, 'sine', 0.03, 0.02); },
  hack: () => { for (let i = 0; i < 5; i++) tone(700 + Math.random() * 1500, 700 + Math.random() * 1500, 0.05, 'square', 0.035, i * 0.08); },
  hackok: () => { [660, 880, 1320, 1760].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.12, i * 0.07)); },
  rotor: () => { noise(0.22, 0.26, 420, 120, 0, 1.2); tone(58, 46, 0.2, 'sawtooth', 0.12); },
  thunder: () => { noise(3.4, 0.7, 420, 45, 0, 0.8); noise(0.5, 0.35, 2600, 200, 0.05); tone(48, 26, 2.6, 'sine', 0.3, 0.1); },
  radio: () => { noise(0.07, 0.12, 5200, 2600); tone(1180, 1180, 0.05, 'sine', 0.05, 0.05); },
  choice: () => { [220, 330, 440].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.1, i * 0.05)); },
};

const MIN_GAP = { siren: 0.7, rotor: 0.12, hack: 0.4, clink: 0.08, turret: 0.12, shell: 0.06, uzi: 0.05, minigun: 0.04, hit: 0.04, flame: 0.08, click: 0.02, car: 0.2, step: 0.17 };
/** Riproduce un effetto con guadagno e panning stereo propri (non tocca il bus condiviso). */
export function play(name, gainMul = 1, pan = 0) {
  if (!ctx || !SFX[name]) return;
  const now = ctx.currentTime;
  if (lastPlay[name] && now - lastPlay[name] < (MIN_GAP[name] ?? 0.015)) return;
  lastPlay[name] = now;
  const g = ctx.createGain();
  g.gain.value = Math.max(0.03, Math.min(1, gainMul));
  let out = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(sfxBus);
  } else g.connect(sfxBus);
  curOut = out;
  try { SFX[name](); } finally { curOut = null; }
  setTimeout(() => g.disconnect(), 2500);
}

// ---- Musica generativa synthwave scura ----
const ROOTS = [55, 55, 65.41, 49];
const SCALE = [0, 3, 5, 7, 10, 12, 15];
function schedule() {
  if (!musicOn || !ctx) return;
  const bpm = 92 + intensity * 30;
  const sd = 60 / bpm / 2;
  while (nextT < ctx.currentTime + 0.35) {
    const bar = Math.floor(step / 16) % 4, s = step % 16;
    const root = ROOTS[bar];
    const t = nextT - ctx.currentTime;
    if (s % 4 === 0 || (intensity > 0.5 && s % 4 === 2)) tone(root, root * 0.98, sd * 1.8, 'sawtooth', 0.11, Math.max(0, t), musBus);
    if (s % 2 === 0 && intensity > 0.2) {
      const n = SCALE[(step * 3 + bar * 2) % SCALE.length];
      tone(root * 4 * Math.pow(2, n / 12), root * 4 * Math.pow(2, n / 12), sd * 0.9, 'triangle', 0.045 + intensity * 0.03, Math.max(0, t), musBus);
    }
    if (s === 0) { tone(root * 2, root * 2, sd * 14, 'sine', 0.06, Math.max(0, t), musBus); tone(root * 3.0, root * 3.0, sd * 14, 'sine', 0.04, Math.max(0, t), musBus); }
    if (s % 8 === 4) {
      const t0 = ctx.currentTime + Math.max(0, t);
      const sn = ctx.createBufferSource(); sn.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.07, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      sn.connect(f); f.connect(g); g.connect(musBus); sn.start(t0, Math.random()); sn.stop(t0 + 0.16);
    }
    if (intensity > 0.45 && s % 2 === 1) {
      const t0 = ctx.currentTime + Math.max(0, t);
      const sn = ctx.createBufferSource(); sn.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.03, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
      sn.connect(f); f.connect(g); g.connect(musBus); sn.start(t0, Math.random()); sn.stop(t0 + 0.05);
    }
    nextT += sd;
    step++;
  }
}
export function startMusic(i = 0.3) {
  intensity = i;
  if (man?.music) return playScene(i <= 0.15 ? 'menu' : 'game');
  if (!man) wantScene = i <= 0.15 ? 'menu' : 'game';
  if (!ctx || musicOn) return;
  musicOn = true;
  nextT = ctx.currentTime + 0.1;
  step = 0;
  musicTimer = setInterval(schedule, 100);
}
export function setIntensity(i) { if (Math.abs(i - intensity) < 0.01) return; intensity = i; trackGains(); }
export function stopMusic() { musicOn = false; clearInterval(musicTimer); playScene(null); }

// ---- Ambienti meteo: loop di rumore filtrato (pioggia / vento / ronzio citta') ----
let ambient = null; // { kind, gain, nodes:[] }

function ambLayer(out, ftype, freq, q, v, rate = 1) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.playbackRate.value = rate;
  const f = ctx.createBiquadFilter();
  f.type = ftype;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = v;
  s.connect(f); f.connect(g); g.connect(out);
  s.start(0, Math.random() * 0.5);
  s._f = f;
  return s;
}

export function setAmbient(kind) {
  if (!ctx) return;
  if (ambient && ambient.kind === kind) return;
  stopAmbient(0.5);
  if (!kind || !ambBus) return;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  g.connect(ambBus);
  const nodes = [g];
  if (kind === 'rain') {
    nodes.push(ambLayer(g, 'lowpass', 2200, 0.7, 0.5, 1), ambLayer(g, 'highpass', 3800, 0.9, 0.16, 1.25), ambLayer(g, 'lowpass', 150, 0.7, 0.55, 0.55));
  } else if (kind === 'fog') {
    const w = ambLayer(g, 'bandpass', 420, 0.8, 0.38, 0.9);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 0.08;
    og.gain.value = 260;
    o.connect(og); og.connect(w._f.frequency);
    o.start();
    nodes.push(w, o, ambLayer(g, 'lowpass', 240, 0.6, 0.28, 0.7));
  } else {
    nodes.push(ambLayer(g, 'lowpass', 130, 0.6, 0.42, 0.5), ambLayer(g, 'bandpass', 750, 0.5, 0.05, 0.9));
  }
  g.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.6);
  ambient = { kind, gain: g, nodes };
}

export function stopAmbient(fade = 0.4) {
  if (!ambient || !ctx) { ambient = null; return; }
  const { gain, nodes } = ambient;
  ambient = null;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
  gain.gain.linearRampToValueAtTime(0.0001, t + fade);
  setTimeout(() => {
    for (const n of nodes) { try { n.stop ? n.stop() : n.disconnect(); } catch (e) { /* gia' fermo */ } }
    try { gain.disconnect(); } catch (e) { /* ignora */ }
  }, fade * 1000 + 120);
}

// ---- File audio: musica a strati (calma/combattimento) e voci ----
const ROOT = 'assets/audio/';
let man = null, manReq = null, wantScene = null, scene = null, tracks = [], voiceNow = null;
const bufs = new Map();

function loadManifest() {
  manReq ||= fetch(ROOT + 'manifest.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
    man = j || {};
    if (man.music && (wantScene || musicOn)) { const w = wantScene || 'game'; musicOn = false; clearInterval(musicTimer); playScene(w); }
  });
}
function track(file, layer) {
  const el = new Audio(ROOT + file); el.loop = true; el.preload = 'auto';
  const g = ctx.createGain(); g.gain.value = 0.0001;
  ctx.createMediaElementSource(el).connect(g); g.connect(musBus);
  return { el, g, layer };
}
/** 'menu', 'game' (due strati sovrapposti secondo l'intensita') oppure null per il silenzio. */
function playScene(sc) {
  wantScene = sc;
  if (!ctx || !man?.music || scene === sc) return;
  scene = sc;
  const old = tracks; tracks = [];
  for (const t of old) { t.g.gain.cancelScheduledValues(ctx.currentTime); t.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.7); setTimeout(() => { t.el.pause(); t.el.src = ''; t.g.disconnect(); }, 3200); }
  if (!sc) return;
  const M = man.music, one = (l) => l[Math.floor(Math.random() * l.length)];
  tracks = sc === 'menu' ? [track(one(M.menu), 'menu')] : [track(one(M.calm), 'calm'), track(one(M.combat), 'combat')];
  for (const t of tracks) t.el.play().catch(() => {});
  trackGains();
}
function trackGains() {
  if (!ctx) return;
  for (const t of tracks) {
    const hot = intensity >= 0.7, v = t.layer === 'menu' ? 1 : t.layer === 'combat' ? (hot ? 1 : 0.0001) : hot ? 0.0001 : intensity >= 0.5 ? 0.95 : 0.75;
    t.g.gain.cancelScheduledValues(ctx.currentTime); t.g.gain.setTargetAtTime(v * 1.7 * duck, ctx.currentTime, hot && t.layer === 'combat' ? 0.35 : 1.4);
  }
}
async function sample(file) {
  if (!bufs.has(file)) bufs.set(file, fetch(ROOT + file).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => null));
  return bufs.get(file);
}
/** Chiave di una battuta: la stessa usata da tools/assets/build_voices.py. */
export function voiceKey(who, text) {
  const s = `${who}|${text}`.toLowerCase().normalize('NFC');
  let h = 2166136261;
  for (const c of new TextEncoder().encode(s)) h = Math.imul(h ^ c, 16777619);
  return (h >>> 0).toString(36);
}
/** Battuta con ritratto: ritorna la durata in secondi, 0 se manca il file. */
export async function speak(who, text) {
  const k = voiceKey(who, text), f = man?.voice?.[k];
  if (!ctx || !f || !(vol.voice > 0)) return 0;
  const b = await sample(`voice/${k}.m4a`);
  if (!b) return 0;
  hush();
  const s = ctx.createBufferSource(); s.buffer = b;
  s.connect(man.live?.includes(who) ? voiceBus : radioBus); s.start();
  voiceNow = s; duck = 0.45; trackGains();
  s.onended = () => { if (voiceNow === s) { voiceNow = null; duck = 1; trackGains(); } };
  return b.duration;
}
export function hush() { if (voiceNow) { try { voiceNow.stop(); } catch (e) { /* gia' ferma */ } voiceNow = null; duck = 1; trackGains(); } }
const barkT = {};
/** Grida brevi nel mondo (nemici, polizia, agenti, altoparlanti). */
export async function bark(kind, gain = 1, pan = 0) {
  const l = man?.bark?.[kind], now = ctx?.currentTime ?? 0;
  if (!l?.length || !(vol.voice > 0) || now - (barkT[kind] ?? -9) < 1.2) return;
  barkT[kind] = now;
  const b = await sample(`bark/${l[Math.floor(Math.random() * l.length)]}.m4a`);
  if (!b) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
  s.buffer = b; s.playbackRate.value = 0.95 + Math.random() * 0.1; g.gain.value = gain; p.pan.value = Math.max(-1, Math.min(1, pan));
  s.connect(g); g.connect(p); p.connect(voiceBus); s.start();
}
