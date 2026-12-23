// Renderer WebGL di Consortium Zero. Espone la stessa interfaccia del vecchio Renderer 2D
// (cam, zoomIdx, w2s/s2w, pick, hover, cursor, drag, updateCamera, render).
import { THREE, U, M, ZK, CUTS, hexN } from './shared.js';
import { City, loadTextures, CURB } from './city.js';
import { Crowd, Props, GUN_OF, FACTION_COL } from './actors.js';
import { Lightmap } from './lightmap.js';
import { Post } from './post.js';
import { Effects, cssN } from './effects.js';
import { Overlay } from './overlay.js';
import { Life } from './life.js';
import { resolveTheme } from '../themes.js';
import { DIR_V } from '../map.js';
import { OFFENSIVE } from '../data.js';
import { clamp, TAU, angDiff, lerp } from '../util.js';

const DIST = [54, 43, 34, 27, 21.5, 17, 13, 9.8, 7.2], FOV = 32, TANF = Math.tan((FOV * Math.PI) / 360), PAN = 0.95;
const VEH = { car: ['car', 'car', 'sport', 'taxi', 'car', 'sport'], van: ['van', 'van', 'truck'], police: ['police'], armored: ['armored'], bus: ['bus'], truck: ['truck'] };

export class Renderer {
  static async create(canvas) { const r = new Renderer(canvas); await r.load(); return r; }
  constructor(canvas) {
    this.cv = canvas; this.game = null; this.cam = { x: 10, y: 10 }; this.camT = null; this.zoomIdx = 4; this.dpr = 1; this.mouse = { x: 0, y: 0, inside: false }; this.cursor = 'move'; this.time = 0; this.drag = null; this.quality = 1; this.dyn = 1; this.hover = null;
    this.yaw = this.yawT = Math.PI / 4; this.dist = DIST[4]; this.ft = 16; this.thunder = 0;
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }));
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.autoClear = true; gl.info.autoReset = false; gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 260); this.camera.layers.enable(1); this.camera.layers.enable(2); this.mir = new THREE.PerspectiveCamera(FOV, 1, 0.5, 260);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2.5; this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.post = new Post(gl); this.lm = new Lightmap(gl); this.overlay = new Overlay(this); this.ray = new THREE.Raycaster(); this.v3 = new THREE.Vector3();
  }
  async load() {
    await loadTextures(this.gl.capabilities.getMaxAnisotropy());
    this.crowd = new Crowd(this.scene); this.props = new Props(this.scene); await Promise.all([this.crowd.load(), this.props.load()]);
    this.fx = new Effects(this.scene); this.city = new City(this.scene, this.props); this.life = new Life(); this.resize();
  }

  // ---------------------------------------------------------------- scena
  setGame(game) {
    this.cine = null; this.cv.style.opacity = 1;
    this.game = game; this.hover = null; this.overlay.clear(); if (!game) return;
    const th = (this.th = game.theme || resolveTheme(game.def || {})), amb = (game.def.ambient || th.ambient || 'rgb(78,84,102)').match(/[\d.]+/g).map(Number), L = (amb[0] * 0.3 + amb[1] * 0.59 + amb[2] * 0.11) / 255;
    const night = (this.night = clamp(1.16 - L * 1.25, 0.05, 1)), w = game.weather;
    U.uNight.value = night; U.uSnow.value = th.name === 'artico' ? 1 : 0; const wet = w === 'rain' ? 1 : th.name === 'deserto' ? 0 : th.name === 'artico' ? 0.25 : w === 'fog' ? 0.6 : th.name === 'tramonto' ? 0.35 : 0.55; U.uWet.value = wet;
    const A = new THREE.Color(`rgb(${amb.map(Math.round).join(',')})`); // colore d'atmosfera
    this.hemi.color.copy(A).lerp(new THREE.Color('#8f949c'), 0.22); this.hemi.groundColor.copy(A).multiplyScalar(0.35); this.hemi.intensity = lerp(2.4, 9.5, night * night);
    const S = { deserto: ['#ffe2b0', 5.2, [0.5, 0.75, 0.25]], artico: ['#e8f1ff', 3.4, [0.55, 0.5, -0.3]], tramonto: ['#ffb88a', 6, [-0.75, 0.34, 0.3]], industriale: ['#b4c0d0', 3.4, [0.45, 0.8, -0.3]], tossico: ['#b0e0a8', 3.0, [0.4, 0.8, 0.3]] }[th.name] || ['#a8b8f0', 4.2, [0.42, 0.78, -0.34]];
    this.sun.color.set(S[0]); this.sun.intensity = S[1] * (w === 'fog' ? 0.55 : w === 'rain' ? 0.6 : 1) * (game.def.ambient ? lerp(1, 0.6, night) : 1); this.sunDir = new THREE.Vector3(...S[2]).normalize();
    const F = { deserto: '#d9b98a', artico: '#a9bdd6', tramonto: '#a06a72', industriale: '#2c2e34', tossico: '#1d3324' }[th.name] || '#141a2a'; U.uFogCol.value.set(F); if (w === 'fog') U.uFogCol.value.lerp(new THREE.Color('#39404e'), night * 0.75); if (w === 'rain' && night > 0.6) U.uFogCol.value.lerp(new THREE.Color('#171d2c'), 0.6); this.scene.background = null;
    this.fogBase = [w === 'fog' ? 0.55 : 1, w === 'fog' ? 0.022 : w === 'rain' ? 0.014 : 0.009, w === 'fog' ? 0.95 : w === 'rain' ? 0.5 : 0.22, night * (w === 'fog' ? 0.2 : 0.2)];
    const p = this.post.fin.uniforms; p.expo.value = lerp(1.0, 1.45, night); p.bloom.value = lerp(0.045, 0.085, night); p.sat.value = th.name === 'industriale' ? 0.95 : 1.1; p.lift.value.set(...({ deserto: [1.05, 0.98, 0.95], artico: [0.94, 1, 1.08], tramonto: [1.02, 0.92, 1.08], tossico: [0.9, 1.08, 0.92], industriale: [1.04, 1, 0.94] }[th.name] || [0.98, 1, 1.06]));
    U.uLMGain.value = lerp(0.8, 3.6, night);
    this.city.build(game, th, night); this.lm.setup(this.city, game.map); this.life.setup(game, this.city, th, night);
    game.benches = (this.city.benches || []).filter((b) => game.map.walk(Math.floor(b.x), Math.floor(b.y))).map((b) => ({ ...b, u: null }));
    this.gates = this.city.gates; this.camT = null; const s = game.start; this.cam.x = s.x; this.cam.y = s.y; this.yaw = this.yawT = Math.PI / 4; this.gl.shadowMap.needsUpdate = true;
  }

  resize() {
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight; this.dpr = Math.min(devicePixelRatio || 1, 2);
    const q = this.quality || 1; this.hi = q >= 0.7; const s = Math.min(this.dpr, q >= 0.95 ? 1.5 : 1.15) * (q < 0.7 ? 0.8 : 1) * this.dyn;
    this.W = Math.max(2, Math.floor(w * this.dpr)); this.H = Math.max(2, Math.floor(h * this.dpr)); this.overlay.resize(this.W, this.H);
    this.gl.setPixelRatio(1); this.gl.setSize(Math.floor(w * s), Math.floor(h * s), false); const rw = this.cv.width, rh = this.cv.height;
    this.post.resize(rw, rh, this.hi ? 4 : 0); U.uRes.value.set(rw, rh); this.camera.aspect = this.mir.aspect = w / h; this.camera.updateProjectionMatrix();
    this.refA?.dispose(); this.refB?.dispose(); if (this.hi) { const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.refA = new THREE.WebGLRenderTarget(rw >> 1, rh >> 1, o); this.refB = new THREE.WebGLRenderTarget(rw >> 1, rh >> 1, { ...o, depthBuffer: false }); U.uRef.value = this.refB.texture; }
  }
  get ctx() { return this.overlay.ctx; }
  get size() { return { w: this.W, h: this.H }; }
  /** Sfondo del menu: una citta' viva ripresa da una camera lenta (oppure schermo vuoto). */
  idle(dt = 0) {
    const g = this.game;
    if (!g?.demo) return this.blank();
    g.update(dt);
    const c = (this.cine ||= { t: 0, i: 0 });
    if ((c.t -= dt) <= 0) {
      const P = ['plaza', 'park', 'ne', 'sw', 'plaza', 'se', 'nw'], q = g.resolvePos({ anchor: P[c.i++ % P.length] }) || g.start;
      c.t = c.T = 17; c.dist = [18, 24, 20, 31, 22][c.i % 5]; c.dir = c.i % 2 ? 1 : -1; this.dist = c.dist * 1.12;
      this.cam.x = q.x; this.cam.y = q.y; this.yaw = this.yawT = c.i * 1.9;
    }
    this.yawT += dt * 0.035 * c.dir; const d = this.dirW(dt * 0.42 * c.dir, 0); this.cam.x += d.x; this.cam.y += d.y;
    this.updateCamera(dt, { x: 0, y: 0 });
    this.render(dt);
    const k = clamp(Math.min(c.T - c.t, c.t) / 1.1, 0, 1); this.cv.style.opacity = k; // stacco in dissolvenza
  }
  blank() { this.gl.setRenderTarget(null); this.gl.setClearColor(0x04070d, 1); this.gl.clear(); this.overlay.clear(); }

  // ---------------------------------------------------------------- camera
  get S() { return this.pxu(this.dist) / 68; }
  /** Pixel (device) per unità alla profondità data. */
  pxu(f) { return this.H / (2 * f * TANF); }
  setZoom(i, ax = null, ay = null) { i = clamp(i, 0, DIST.length - 1); if (i === this.zoomIdx) return; this.anchor = ax !== null ? { ax, ay, w: this.s2w(ax * this.dpr, ay * this.dpr) } : null; this.zoomIdx = i; }
  rotate(a, smooth = true) { this.yawT += a; if (!smooth) this.yaw = this.yawT; }
  place(sx = 0, sy = 0) {
    const z = clamp((this.dist - 7) / 30, 0, 1), pitch = lerp(0.70, 0.98, Math.sqrt(z)), c = this.camera, d = this.dist, hx = Math.sin(this.yaw) * Math.cos(pitch), hz = Math.cos(this.yaw) * Math.cos(pitch); const tx = this.cam.x + sx, ty = 0.3, tz = this.cam.y + sy;
    c.position.set(tx + hx * d, ty + Math.sin(pitch) * d, tz + hz * d); c.up.set(0, 1, 0); c.lookAt(tx, ty, tz); c.near = Math.max(0.3, d * 0.12); c.far = 260; c.updateProjectionMatrix(); c.updateMatrixWorld(); U.uEye.value.copy(c.position); this.fwd = c.getWorldDirection(new THREE.Vector3());
  }
  w2s(x, y, z = 0) { const v = this.v3.set(x, z * ZK, y); const f = v.clone().sub(this.camera.position).dot(this.fwd || v); v.project(this.camera); return { x: (v.x * 0.5 + 0.5) * this.W, y: (0.5 - v.y * 0.5) * this.H, f }; }
  s2w(px, py) { const c = this.camera, v = this.v3.set((px / this.W) * 2 - 1, 1 - (py / this.H) * 2, 0.5).unproject(c).sub(c.position); let t = v.y < -1e-4 ? (CURB * 0.5 - c.position.y) / v.y : 1e3; const l = Math.hypot(v.x, v.z) * t; if (l > 200) t *= 200 / l; return { x: c.position.x + v.x * t, y: c.position.z + v.z * t }; }
  centerOn(x, y, smooth = true) { if (smooth) this.camT = { x, y }; else { this.cam.x = x; this.cam.y = y; this.camT = null; this.place(); } }
  /** Vettore schermo (destra, giù) -> mondo. */
  dirW(x, y) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return { x: c * x + s * y, y: -s * x + c * y }; }
  panPixels(dx, dy) { const k = (1 / this.pxu(this.dist)) * this.dpr, d = this.dirW(dx * k, dy * k * 1.3); this.cam.x -= d.x; this.cam.y -= d.y; this.camT = null; }
  updateCamera(dt, pan) {
    const g = this.game; if (!g) return;
    if (pan.x || pan.y) { this.camT = null; const v = PAN * this.dist * dt, d = this.dirW(pan.x * v, pan.y * v); this.cam.x += d.x; this.cam.y += d.y; }
    if (this.camT) { const k = 1 - Math.pow(0.0006, dt); this.cam.x += (this.camT.x - this.cam.x) * k; this.cam.y += (this.camT.y - this.cam.y) * k; if (Math.hypot(this.camT.x - this.cam.x, this.camT.y - this.cam.y) < 0.05) this.camT = null; }
    const T0 = this.cine?.dist ?? DIST[this.zoomIdx]; this.dist += (T0 - this.dist) * Math.min(1, dt * 9); this.yaw += (this.yawT - this.yaw) * Math.min(1, dt * 8);
    if (this.anchor) { this.place(); const a = this.anchor, w = this.s2w(a.ax * this.dpr, a.ay * this.dpr); this.cam.x += a.w.x - w.x; this.cam.y += a.w.y - w.y; if (Math.abs(T0 - this.dist) < 0.02) this.anchor = null; }
    this.cam.x = clamp(this.cam.x, 0, g.map.w); this.cam.y = clamp(this.cam.y, 0, g.map.h);
  }
  pick(sx, sy) {
    const g = this.game, px = sx * this.dpr, py = sy * this.dpr; let best = null, bd = 1e9; const world = this.s2w(px, py);
    for (const u of g.units) { if (!u.alive || u.vehicle) continue; const p = this.w2s(u.x, u.y, 0.5); if (p.f <= 0) continue; const d = Math.hypot(p.x - px, (p.y - py) * 0.7), R = Math.max(13 * this.dpr, 0.34 * this.pxu(p.f)); if (d < R && d < bd) { bd = d; best = u; } }
    if (best) return { unit: best, world };
    for (const v of g.vehicles) { if (!v.alive) continue; const p = this.w2s(v.x, v.y, 0.35), d = Math.hypot(p.x - px, (p.y - py) * 0.9); if (p.f > 0 && d < 0.72 * this.pxu(p.f) && d < bd) { bd = d; best = v; } }
    return best ? { vehicle: best, world } : { world };
  }

  // ---------------------------------------------------------------- frame
  render(dt) {
    const g = this.game, t0 = performance.now(); this.time += dt; const t = this.time; U.uTime.value = t % 1000; g.listener.x = this.cam.x; g.listener.y = this.cam.y;
    const sh = (g.fx.shake || 0) * 0.02; this.place(sh ? (Math.random() - 0.5) * sh : 0, sh ? (Math.random() - 0.5) * sh : 0);
    this.gl.info.reset(); this.crowd.begin(); this.props.begin(); this.fx.begin(); this.lm.begin(t); this.R2 = (this.dist * 1.5 + 6) ** 2; g.viewR = this.dist * 0.95;
    this.cuts(); this.visibility();
    for (const u of g.units) this.unit(u, dt); for (const v of g.vehicles) this.vehicle(v, dt);
    this.world(dt); this.effects(); this.orders(); if (this.settings?.ambientLife !== false) this.life.update(dt, this);
    this.weather(dt); for (const c of this.city.cones) if ((c[0] - this.cam.x) ** 2 + (c[2] - this.cam.y) ** 2 < this.R2) this.fx.cone.push(c[0], c[1], c[2], 0.95, hexN(c[3]), c[1], 0, 0);
    this.crowd.end(); this.props.end(); this.fx.end(); this.lm.render();
    const fb = this.fogBase; U.uFog.value.set(this.dist * fb[0] + 6 * fb[0], fb[1] * clamp(26 / this.dist, 0.5, 1.6), fb[2], fb[3]);
    // ombre: volume che segue la camera, agganciato ai texel
    const s = this.sun, E = clamp(this.dist * 0.95, 11, 46), tx = (2 * E) / 2048, cs = s.shadow.camera; cs.left = cs.bottom = -E; cs.right = cs.top = E; cs.near = 1; cs.far = 90; cs.updateProjectionMatrix(); const f = this.dirW(0, -this.dist * 0.16), sx = Math.round((this.cam.x + f.x) / tx) * tx, sz = Math.round((this.cam.y + f.y) / tx) * tx; s.target.position.set(sx, 0, sz); s.position.set(sx + this.sunDir.x * 40, this.sunDir.y * 40, sz + this.sunDir.z * 40); s.target.updateMatrixWorld(); s.updateMatrixWorld();
    const gl = this.gl; gl.setClearColor(U.uFogCol.value, 1); U.uRefOn.value = 0;
    if (this.hi) { this.reflect(); U.uRefOn.value = 1; }
    gl.setRenderTarget(this.post.main); gl.clear(); gl.render(this.scene, this.camera);
    const P = this.post.fin.uniforms, hurt = g.agents.reduce((a, u) => Math.max(a, u.alive ? u.hurt || 0 : 0), 0); P.flash.value = this.thunder * 0.10 * this.night; P.danger.value += (clamp(hurt * 0.8, 0, 0.26) - P.danger.value) * Math.min(1, dt * 7); P.mono.value += ((document.body.classList.contains('tpause') ? 0.55 : 0) - P.mono.value) * Math.min(1, dt * 8);
    this.post.render(t % 100); if (!g.demo) this.overlay.draw(); this.adapt(dt, performance.now() - t0);
  }
  /** Risoluzione dinamica: difende i 60 fps. */
  adapt(dt) { if (this.lockRes || document.hidden || dt <= 0) return; this.ft += (dt * 1000 - this.ft) * 0.03; this.ac = (this.ac || 0) + dt; if (this.ac < 2.5) return; const o = this.dyn; if (this.ft > 23 && this.dyn > 0.55) this.dyn = Math.max(0.55, this.dyn - 0.15); else if (this.ft < 17.4 && this.dyn < 1 && !this.dropped) this.dyn = Math.min(1, this.dyn + 0.1); if (o !== this.dyn) { if (this.dyn < o) this.dropped = true; this.ac = 0; this.resize(); } }
  reflect() {
    const c = this.camera, m = this.mir, Y = 0.0, gl = this.gl, n = U.uCutN.value; m.fov = c.fov; m.aspect = c.aspect; m.near = c.near; m.far = 90; m.position.set(c.position.x, 2 * Y - c.position.y, c.position.z); const d = c.getWorldDirection(new THREE.Vector3()); m.up.set(0, 1, 0); m.up.set(0, 1, 0).applyQuaternion(c.quaternion); m.up.y *= -1; m.up.negate(); m.lookAt(m.position.x + d.x, m.position.y - d.y, m.position.z + d.z); m.updateMatrixWorld(); m.updateProjectionMatrix();
    U.uRefM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // piano di taglio obliquo sul suolo
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -Y - 0.01).applyMatrix4(m.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = m.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    U.uCutN.value = 0; gl.setRenderTarget(this.refA); gl.clear(); gl.render(this.scene, m); this.post.blurRT(this.refA, this.refB); U.uCutN.value = n; gl.shadowMap.autoUpdate = true;
  }
  cuts() {
    const g = this.game, L = g.agents.filter((a) => a.alive && !a.vehicle); for (const v of g.vehicles) if (v.alive && v.passengers.some((p) => p.faction === 0)) L.push(v); if (this.cine?.x) L.push(this.cine); const sel = L.filter((a) => g.sel.has(a)), o = [...sel, ...L.filter((a) => !g.sel.has(a))].slice(0, CUTS); let n = 0;
    for (const a of o) { const p = this.w2s(a.x, a.y, 0.45); if (p.f < 0 || p.x < -200 || p.y < -200 || p.x > this.W + 200 || p.y > this.H + 200) continue; const dd = this.v3.set(a.x, 0.3, a.y).distanceTo(this.camera.position); U.uCut.value[n++].set(p.x / this.H, 1 - p.y / this.H, dd, (a.hx ? 2.0 : 2.5) / (2 * p.f * TANF)); }
    U.uCutN.value = n;
  }
  /** Nemici in vista della squadra: sagoma attraverso gli edifici. */
  visibility() { const g = this.game; this.vt = (this.vt || 0) + 1; for (const u of g.units) { if (u.faction === 0 || !u.alive || (u.uid + this.vt) % 14) continue; u._vis = g.agents.some((a) => a.alive && (a.x - u.x) ** 2 + (a.y - u.y) ** 2 < 210 && g.map.los(a.x, a.y, u.x, u.y)); } }

  unit(u, dt) {
    if (u.vehicle && u.alive) return; const g = this.game, dx0 = u.x - this.cam.x, dy0 = u.y - this.cam.y; const v = (u._v ||= { yaw: Math.PI / 2 - u.dir, x: u.x, y: u.y, sp: 0, seed: Math.random(), gy: this.city.groundY(u.x, u.y) });
    if (u.kind === 'mech') return this.mech(u, v, dt);
    if (u.bot) { v.x = u.x; v.y = u.y; if (dx0 * dx0 + dy0 * dy0 > this.R2) return; const y = this.city.groundY(u.x, u.y); v.yaw += angDiff(v.yaw, Math.PI / 2 - u.dir) * Math.min(1, dt * 8) || 0; this.props.draw('robot', u.x, y, u.y, v.yaw, { s: 0.85, on: u.alive ? 1 : 0, roll: u.alive ? 0 : 1.4 }); this.fx.dMix.push(u.x, y + 0.003, u.y, 0.24, 0, 0.7, 0, 0); return; }
    const mvx = u.x - v.x, mvy = u.y - v.y, gdt = this.gdt(dt); if (gdt > 0) { const sp = Math.min(7, Math.hypot(mvx, mvy) / gdt); const k = Math.min(1, dt * 12); v.sp += (sp - v.sp) * k; v.mx = (v.mx || 0) * (1 - k) + mvx / gdt * k; v.my = (v.my || 0) * (1 - k) + mvy / gdt * k; } v.x = u.x; v.y = u.y; if (dx0 * dx0 + dy0 * dy0 > this.R2) return;
    const y = (v.gy += (this.city.groundY(u.x, u.y) - v.gy) * Math.min(1, dt * 14)); const w = u.weapons.length ? u.wdef() : null, gun = u.alive && !u.holstered && w && (OFFENSIVE.has(w.type) || w.type === 'persuade') && !u.cower && (u.faction !== 3 || u.persuaded);
    let clip = 'idle', rate = 1, face = u.dir, tw = 0; const act = u.act; const aimA = u.aimDir ? (typeof u.aimDir === 'number' ? u.aimDir : Math.atan2(u.aimDir.y ?? u.aimDir[1], u.aimDir.x ?? u.aimDir[0])) : null, tgt = u.order && (u.order.type === 'attack' || u.order.type === 'persuade') ? u.order.target : u.ai?.target; if (u.flash > 0) v.fl = this.time; const hot = gun && (u.flash > 0 || this.time - (v.fl ?? -9) < 1.2 || aimA !== null || (tgt && (u.order?.type === 'attack' || u.ai?.state === 'combat' || u.ai?.state === 'warn')));
    if (!u.alive) { clip = 'death'; if (v.dT === undefined) { v.dT = 0; v.yaw = Math.PI / 2 - (u.fallDir !== undefined ? u.fallDir + Math.PI : u.dir); } v.dT = Math.max(v.dT + dt, g.t - u.deadT); } // chi muore fuori campo si ritrova già a terra
    else if (u.cower) clip = u.surrender ? 'surrender' : 'cower';
    else if (u.moving ? v.sp > 0.25 : v.sp > 0.45 && !act && !u.hacking) { // anche chi viene spinto muove i piedi
      const way = Math.atan2(v.my, v.mx);
      if (hot && aimA !== null) { face = aimA; const rel = angDiff(aimA, way); const a = Math.abs(rel); clip = a < 0.9 ? 'runshoot' : a > 2.2 ? 'back' : rel > 0 ? 'right' : 'left'; }
      else if (!u.moving && Math.abs(angDiff(face, way)) > 1.6) clip = 'back';
      else { clip = v.sp > (v.clip === 'run' ? 1.1 : 1.4) ? 'run' : act === 'phone' ? 'phonewalk' : 'walk'; }
      const C = this.crowd.clip(u, clip); tw = clamp(angDiff(v.yaw + C.a, Math.PI / 2 - way), -1.1, 1.1); rate = clamp(v.sp / (C.v * M * 1.12), 0.45, 2.8); // piede fermo a terra: cadenza = velocità / passo
    } else if (hot) { clip = u.ai?.state === 'cover' || u.crouch ? 'crouch' : 'aim'; if (aimA !== null) face = aimA; else if (tgt?.x !== undefined) face = Math.atan2(tgt.y - u.y, tgt.x - u.x); }
    else if (u.hacking || act === 'work') clip = 'interact'; else if (act === 'sit') clip = 'sit'; else if (act === 'phone') clip = 'phone'; else if (act === 'wave') clip = 'wave'; else if (u.ai?.state === 'cover') clip = 'crouch'; else clip = u.uid % 3 ? 'idle' : 'idle2';
    if (clip === 'interact' && v.clip === 'interact' && v.t > 1.2) v.t = 0.1;
    v.tw = (v.tw || 0) + (tw - (v.tw || 0)) * Math.min(1, dt * 12);
    if (u.alive) v.yaw += angDiff(v.yaw, Math.PI / 2 - face) * Math.min(1, dt * 13) || 0; if (u.alive) this.crowd.advance(u, v, clip, dt, rate * (this.gdt(1) || 0.0001)); else this.crowd.advance(u, v, clip, v.clip === 'death' ? v.dT - v.t : v.dT, 1);
    if (!u.alive && u.gone) return; const hostile = u.faction === 1 || u.faction === 2, xr = u.alive && (u.faction === 0 || (hostile && u._vis) || this.hover === u || u.vipMark); const col = u.persuaded && u.kind !== 'agent' ? '#d28bff' : u.color && u.kind === 'agent' ? u.color : FACTION_COL[u.kind] || '#c8d2e6';
    let yy = y; if (clip === 'sit') yy = y + 0.455 * M - this.crowd.clip(u, 'sit').hipY * M + 0.12; const sink = !u.alive && v.dT > 60 ? Math.min(0.4, (v.dT - 60) * 0.05) : 0; this.crowd.draw(u, v, u.x, yy - sink, u.y, col, u.alive && u.hurt > 0 ? clamp(u.hurt * 2.2, 0, 1) : 0, xr, 1.12);
    if (!u.alive) { if (v.dT > 0.7) this.fx.dMix.push(u.x, y + 0.004, u.y, Math.min(0.42, 0.12 + (v.dT - 0.7) * 0.12), 0x6a0a18, u.robot ? 0 : 0.8, 1, u.uid); if (u.burning && g.t - u.deadT < 6 && Math.random() < 0.3) g.fx.fire(u.x, u.y, 0.15, 4); return; }
    this.fx.dMix.push(u.x, y + 0.003, u.y, 0.27, 0, 0.75, 0, 0);
    if (gun) { const h = this.crowd.hand(u, v, u.x, yy, u.y), gd = GUN_OF[w.id] || 'gun_pistol'; let dx = h[3], dy = h[4], dz = h[5]; if (hot) { dx = Math.sin(v.yaw); dz = Math.cos(v.yaw); dy = u.flash > 0 ? 0.12 : 0; } else if (clip === 'idle' || clip === 'idle2' || clip === 'walk') { dx = Math.sin(v.yaw) * 0.5; dz = Math.cos(v.yaw) * 0.5; dy = -0.8; }
      const gx = h[0], gy = h[1], gz = h[2]; this.props.draw(gd, gx, gy, gz, Math.atan2(dx, dz), { pitch: -Math.asin(clamp(dy, -1, 1)), c2: u.faction === 0 ? '#37e1ff' : hostile ? '#ff4d3d' : '#d28bff', s: 1.12 });
      if (u.flash > 0) { const L = this.props.j[gd].len * M * 0.8, a = 0.13 + Math.random() * 0.1, mx = gx + dx * L, my = gy + 0.02, mz = gz + dz * L; this.fx.pAdd.push(mx, my, mz, a * 1.6, 0xffc870, 1.1, 2, Math.random() * TAU); this.fx.pAdd.push(mx + dx * 0.09, my, mz + dz * 0.09, a * 0.6, 0xfff2d0, 1.6, 0, 0); } }
    if (u.shield > 0) this.fx.dAdd.push(u.x, y + 0.02, u.y, 0.42, 0x6ee1ff, 0.7 + 0.3 * Math.sin(this.time * 8), 4, 0);
    if (g.sel.has(u)) this.fx.dAdd.push(u.x, y + 0.01, u.y, 0.42, hexN(u.color && u.color[0] === '#' ? u.color : '#37e1ff'), 0.4, 1, 0); else if (u.persuaded && u.kind !== 'agent') this.fx.dAdd.push(u.x, y + 0.01, u.y, 0.34, 0xd28bff, 0.7, 2, 0);
    if (this.hover === u && !g.sel.has(u)) this.fx.dAdd.push(u.x, y + 0.01, u.y, 0.48, u.faction === 0 ? 0x37e1ff : u.faction === 3 ? 0xdce6f5 : 0xff5a64, 1, 2, 0);
    if (u.burn > 0) this.lm.add(u.x, u.y, 2, '#ff963c', 0.9 + Math.random() * 0.4); else if (u.kind === 'agent') this.lm.add(u.x, u.y, 1.5, '#7fdcff', 0.18 * this.night);
    if ((u.kind === 'guard' || u.kind === 'police') && this.night > 0.5 && u.ai?.state && u.ai.state !== 'idle') { this.lm.cone(u.x, u.y, 4.2, '#ffe2b8', 0.55, Math.PI / 2 - v.yaw, 0.9); }
  }
  /** Camminatore corazzato: corpo e due zampe animate. */
  mech(u, v, dt) {
    const g = this.game, gdt = this.gdt(dt), sp = gdt > 0 ? Math.min(4, Math.hypot(u.x - v.x, u.y - v.y) / gdt) : 0; v.sp += (sp - v.sp) * Math.min(1, dt * 8); v.x = u.x; v.y = u.y; if ((u.x - this.cam.x) ** 2 + (u.y - this.cam.y) ** 2 > this.R2) return;
    v.yaw += angDiff(v.yaw, Math.PI / 2 - u.dir) * Math.min(1, dt * 6) || 0; v.ph = (v.ph || 0) + v.sp * dt * 3.4; const y = this.city.groundY(u.x, u.y), a = clamp(v.sp, 0, 1), dead = !u.alive; if (dead) v.dT = (v.dT || 0) + dt; const fall = dead ? Math.min(1, v.dT * 1.4) : 0, S = 1.05, hy = 1.26 * M * S, bob = Math.abs(Math.cos(v.ph)) * 0.03 * a - fall * 0.24;
    const c1 = dead ? '#17130f' : u.hurt > 0 ? '#d08070' : '#4a5162', fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); this.props.draw('mech_body', u.x, y + bob, u.y, v.yaw, { s: S, c1, c2: '#ff4d3d', on: dead ? 0 : 1, roll: Math.sin(v.ph) * 0.03 * a + fall * 0.35, pitch: fall * 0.25 });
    for (const q of [-1, 1]) this.props.draw('mech_leg', u.x + fz * q * 0.13, y + hy + Math.max(0, Math.sin(v.ph + (q > 0 ? Math.PI : 0) + 1.2)) * 0.05 * a - fall * 0.2, u.y - fx * q * 0.13, v.yaw, { s: S, c1, pitch: Math.sin(v.ph + (q > 0 ? Math.PI : 0)) * 0.42 * a - fall * 0.7 });
    this.fx.dMix.push(u.x, y + 0.003, u.y, 0.55, 0, 0.8, 0, 0); if (dead) { if (v.dT < 14 && Math.random() < 0.3) g.fx.smoke(u.x, u.y, 0.6, 6, 1.3); return; }
    this.lm.cone(u.x, u.y, 5, '#ff8a70', 0.7 * this.night, Math.PI / 2 - v.yaw, 0.9); if (u.flash > 0) for (const q of [-1, 1]) { const mx = u.x + fx * 0.42 + fz * q * 0.3, mz = u.y + fz * 0.42 - fx * q * 0.3; this.fx.pAdd.push(mx, y + 0.67 * S, mz, 0.3 + Math.random() * 0.14, 0xffc870, 1.2, 2, Math.random() * TAU); }
    if (this.hover === u) this.fx.dAdd.push(u.x, y + 0.01, u.y, 0.7, 0xff5a64, 1, 2, 0);
  }
  /** Cannoniera: scafo inclinato secondo il moto, faro e ugelli. */
  gunship(v, dt) {
    const s = (v._v ||= { yaw: 0, h: 4.6, m: 'gunship' }), t = this.time, dead = !v.alive; s.yaw += angDiff(s.yaw, Math.PI / 2 - (v.ang || 0)) * Math.min(1, dt * 3) || 0; if (dead) { s.h = Math.max(0.05, s.h - dt * 5); s.yaw += dt * (s.h > 0.1 ? 4 : 0); } else s.h += (Math.max(4.2, (this.city.roof[clamp(v.y | 0, 0, this.game.map.h - 1) * this.game.map.w + clamp(v.x | 0, 0, this.game.map.w - 1)] || 0) + 1.6) - s.h) * Math.min(1, dt * 1.5);
    const h = s.h + (dead ? 0 : Math.sin(t * 1.3) * 0.12), fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), f = (v.vx || 0) * fx + (v.vy || 0) * fz, l = (v.vx || 0) * fz - (v.vy || 0) * fx;
    this.props.draw('gunship', v.x, h, v.y, s.yaw, { c1: dead ? '#14110f' : v.flash > 0 ? '#c89070' : '#39404f', c2: '#ff4d3d', on: dead ? 0 : 1, pitch: clamp(f * 0.06, -0.25, 0.25), roll: clamp(-l * 0.08, -0.3, 0.3) });
    this.fx.dMix.push(v.x, this.city.groundY(v.x, v.y) + 0.01, v.y, 1.5, 0, 0.6, 0, 0); if (dead) { this.lm.add(v.x, v.y, 3, '#ff8232', 1.2); return; }
    for (const q of [-1, 1]) this.fx.pAdd.push(v.x + fz * q * 0.95 - fx * 0.3, h + 0.1, v.y - fx * q * 0.95 - fz * 0.3, 0.55 + Math.random() * 0.1, 0x5ab0ff, 0.9, 0, 0); const a = this.game.nearestAgent(v.x, v.y); if (a) { this.lm.add(a.x, a.y, 2.4, '#ffd8c0', 1.3); this.fx.pAdd.push(v.x + fx * 1.2, h, v.y + fz * 1.2, 0.5, 0xffe0c8, 1, 0, 0); } if (this.hover === v) this.fx.dAdd.push(v.x, CURB + 0.02, v.y, 1.1, 0xff5a64, 1, 2, 0);
  }
  gdt(dt) { const a = window.__app; return a ? (a._paused ? 0 : dt * (a.speed || 1)) : dt; }

  vehicle(v, dt) {
    if (v.type === 'gunship') return this.gunship(v, dt);
    const g = this.game, dv = DIR_V[v.heading] || [1, 0], ty = Math.PI / 2 - Math.atan2(dv[1], dv[0]); const s = (v._v ||= { yaw: ty, roll: 0, m: (VEH[v.type] || VEH.car)[v.uid % (VEH[v.type] || VEH.car).length], y: this.city.groundY(v.x, v.y) }); s.yaw += angDiff(s.yaw, ty) * Math.min(1, dt * 7); if ((v.x - this.cam.x) ** 2 + (v.y - this.cam.y) ** 2 > this.R2 * 1.2) return;
    s.y += (this.city.groundY(v.x, v.y) - s.y) * Math.min(1, dt * 9); const nm = v.model || s.m, dead = !v.alive, off = dead || v.parked, turn = angDiff(s.yaw, ty), y = s.y + (dead ? -0.03 : 0), bob = v.speed > 0.2 ? Math.sin(this.time * 17 + v.uid) * 0.003 : 0, sir = (v.type === 'police' && !dead && (v.dispatch || g.heat > 0.5)) || (v.medical && !dead && !v.traffic);
    this.props.draw(nm, v.x, y + bob, v.y, s.yaw, { c1: dead ? '#14110f' : nm === 'taxi' ? '#c99a1e' : v.type === 'police' ? '#1b2c5c' : v.type === 'armored' ? '#3a3f4a' : v.color, c2: dead ? '#000000' : v.type === 'armored' ? '#ff3b4b' : v.type === 'police' ? '#5b8cff' : undefined, on: off ? 0 : 1, flag: sir ? 1 : 0, roll: clamp(turn * 0.06, -0.08, 0.08) + (dead ? 0.07 : 0), pitch: dead ? 0.03 : 0 });
    if (nm === 'armored') { const td = v.turretDir ?? Math.atan2(dv[1], dv[0]); this.props.draw('turret', v.x - Math.sin(s.yaw) * 0.26, y + 2.18 * M, v.y - Math.cos(s.yaw) * 0.26, Math.PI / 2 - td, { c1: dead ? '#14110f' : '#454b58', on: off ? 0 : 1 }); }
    this.fx.dMix.push(v.x, y + 0.004, v.y, 0.95, 0, 0.8, 0, 0); const fx = Math.sin(s.yaw), fy = Math.cos(s.yaw), L = { bus: 1.7, truck: 1.25, armored: 1.02, van: 0.86 }[nm] || 0.73;
    if (dead) { if (g.t - (v.deadT ?? -99) < 25) { this.lm.add(v.x, v.y, 3, '#ff8232', 0.9 + Math.random() * 0.6); if (Math.random() < 0.35) g.fx.fire?.(v.x + (Math.random() - 0.5) * 0.8, v.y + (Math.random() - 0.5) * 0.5, 0.4, 7); } return; }
    if (!off) { if (this.night > 0.3) { this.lm.cone(v.x + fx * L * 0.9, v.y + fy * L * 0.9, 5.2, '#fff0cd', 1.5 * this.night, Math.PI / 2 - s.yaw, 0.88); for (const q of [-1, 1]) { const px = v.x + fx * (L + 0.02) + fy * q * 0.21, pz = v.y + fy * (L + 0.02) - fx * q * 0.21; this.fx.pAdd.push(px, y + 0.18, pz, 0.15, 0xfff0d0, 0.8 * this.night, 0, 0); } } this.lm.add(v.x - fx * (L + 0.25), v.y - fy * (L + 0.25), 1, '#ff2828', v.speed < 0.3 ? 1 : 0.5); }
    if (sir) { const on = Math.sin(this.time * 14) > 0; this.lm.add(v.x, v.y, 4.2, on ? '#ff2840' : '#325aff', 1.9); this.fx.pAdd.push(v.x + fy * (on ? 0.12 : -0.12), y + 0.55, v.y - fx * (on ? 0.12 : -0.12), 0.55, on ? 0xff2840 : 0x325aff, 1, 0, 0); }
    if (v.burn) this.lm.add(v.x, v.y, 2.6, '#ff8c3c', 0.8 + Math.random() * 0.5); if (this.hover === v) this.fx.dAdd.push(v.x, y + 0.012, v.y, 1, v.hostile ? 0xff5a64 : 0x5dff9a, 0.9, 2, 0); if (v.flash > 0) this.lm.add(v.x, v.y, 3, '#ffd890', 1);
  }

  world(dt) {
    const g = this.game, t = this.time, m = g.map;
    for (const q of this.gates) { const op = m.gateOpen.has(q.i); q.a += ((op ? 1 : 0) - q.a) * Math.min(1, dt * 3); if (q.a < 0.98) this.props.draw('gate', q.x, CURB - q.a * 1.12, q.y, q.yaw, {}); this.lm.add(q.x, q.y, 1.6, op ? '#3dff8a' : '#ff3048', 0.7); }
    for (const p of g.pickups) { const c = p.quest ? 0xffd24d : 0x3dffa0, nm = p.quest ? 'case' : GUN_OF[p.item] || 'crate', gy = this.city.groundY(p.x, p.y); this.props.draw(nm, p.x, gy + 0.3 + Math.sin(p.t * 3) * 0.04, p.y, p.t * 1.4, { s: nm === 'crate' ? 0.45 : p.quest ? 1.3 : 1.35, c1: '#3a7a5a', c2: p.quest ? '#ffd24d' : '#3dffa0' }); this.fx.dAdd.push(p.x, gy + 0.01, p.y, 0.4, c, 0.9, 2, 0); this.lm.add(p.x, p.y, 1.4, p.quest ? '#ffd24d' : '#3dffa0', 0.7); this.fx.cone.push(p.x, gy + 1.7, p.y, 0.3, c, 1.7, 0, 0); }
    for (const b of g.bombs) { const on = Math.sin(t * (6 + 14 * (1 - b.t / b.fuse))) > 0, gy = this.city.groundY(b.x, b.y); this.props.draw('bomb', b.x, gy, b.y, 0.4, { on: on ? 1.5 : 0.1 }); this.fx.dAdd.push(b.x, gy + 0.015, b.y, b.radius, 0xff5a3c, on ? 0.9 : 0.3, 3, 0); if (on) { this.lm.add(b.x, b.y, 2, '#ff3c28', 1.1); this.fx.pAdd.push(b.x, gy + 0.16, b.y, 0.2, 0xff3020, 1, 0, 0); } }
    for (const p of g.projectiles) { this.fx.pAdd.push(p.x, 0.42, p.y, 0.34, 0x9ad8ff, 1.4, 0, 0); this.fx.pAdd.push(p.x, 0.42, p.y, 0.6, 0x4a9aff, 0.8, 2, t * 9); this.lm.add(p.x, p.y, 2.8, '#96d7ff', 1.6); }
    for (const k of g.mission.markers()) if (k.kind === 'zone') { const c = cssN(k.color || '#ffd24d'); this.fx.dAdd.push(k.x, CURB + 0.02, k.y, k.r, c, 0.42, 3, 0); this.lm.add(k.x, k.y, k.r * 1.5, k.color || '#ffd24d', 0.22); } else if (k.kind === 'target') this.fx.dAdd.push(k.x, CURB + 0.015, k.y, 0.55, cssN(k.color || '#ff5a5a'), 1, 2, 0);
    for (const b of g.grenades) { this.props.draw('bomb', b.x, 0.03 + b.z * 0.62, b.y, b.spin, { s: 0.4, pitch: b.spin * 0.7, on: 1.5 }); this.fx.pAdd.push(b.x, 0.08 + b.z * 0.62, b.y, 0.16, 0xff5030, 1, 0, 0); if (b.t < 0.75) this.fx.dAdd.push(b.x, this.city.groundY(b.x, b.y) + 0.02, b.y, b.radius, 0xff5a3c, 0.8, 3, 0); }
    const am = g.aimThrow; if (am) this.fx.dAdd.push(am.x, this.city.groundY(am.x, am.y) + 0.02, am.y, 2.3, am.ok ? 0xffb04d : 0xff4d5a, 0.9, 3, 0);
    if (g.life) { const lx = g.life.light(0), ly = g.life.light(1); for (const q of this.city.tl) { if ((q.x - this.cam.x) ** 2 + (q.y - this.cam.y) ** 2 > this.R2) continue; const k = q.a ? ly : lx, c = k === 'g' ? '#3dff8a' : k === 'y' ? '#ffc04d' : '#ff3048'; this.fx.pAdd.push(q.x + q.ox, CURB + (k === 'r' ? 1.19 : k === 'y' ? 1.09 : 0.99), q.y + q.oy, 0.2, hexN(c), 1.1, 0, 0); this.lm.add(q.x + q.ox, q.y + q.oy, 1, c, 0.35 * this.night + 0.1); } }
    if (g.scenery) for (const o of g.scenery) this.props.draw(o.m, o.x, (o.z || 0) + this.city.groundY(o.x, o.y), o.y, o.yaw || 0, o.o);
  }
  effects() {
    const F = this.game.fx, X = this.fx; const near = (p) => (p.x - this.cam.x) ** 2 + (p.y - this.cam.y) ** 2 < this.R2;
    for (const p of F.parts) { if (!near(p)) continue; const a = clamp(p.life / p.max, 0, 1), y = Math.max(0.02, p.z * ZK), s = p.size / 62; p.sd ??= Math.random() * 6; if (p.type === 'smoke') X.pMix.push(p.x, y + 0.05, p.y, s * (1.6 + (1 - a) * 2.2), cssN(p.color.endsWith(',') ? p.color + '1)' : p.color), a * 0.55, 0, p.sd); else if (p.type === 'fire') X.pAdd.push(p.x, y + 0.05, p.y, s * 1.7 * (0.5 + 0.5 * a), 0xff8030, a * 0.9, 1, p.sd); else if (p.type === 'spark') X.pAdd.push(p.x, y, p.y, s * 1.5, cssN(p.color), a * 1.6, 0, 0); else X.pMix.push(p.x, y, p.y, s * 0.8, cssN(p.color), 0.9, 1, 0); }
    for (const q of F.tracers) if (near({ x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }) || near({ x: q.x0, y: q.y0 })) X.tr.push(q.x0, q.z0 * ZK, q.y0, 0.016 + q.w * 0.014, q.x1, q.z1 * ZK, q.y1, clamp(q.life / q.max, 0, 1), cssN(q.color), 0, 0, 0);
    for (const f of F.flashes) if (near(f)) X.pAdd.push(f.x, f.z * ZK, f.y, f.r * 0.62, cssN(f.color), clamp(f.life / f.max, 0, 1) * 0.8, 0, 0);
    for (const r of F.rings) { const k = 1 - r.life / 0.5; X.dAdd.push(r.x, CURB + 0.03, r.y, Math.max(0.05, r.max * k), 0xffb060, 1.8 * (1 - k), 5, 0); }
    for (const d of F.decals) if (near(d)) X.dMix.push(d.x, this.city.groundY(d.x, d.y) + 0.005, d.y, d.r * 1.35, cssN(d.color), 0.8, 1, (d.x * 7.3 + d.y * 3.1) % 6);
    for (const l of F.lights) { l._c ??= '#' + l.rgb.split(',').map((q) => clamp(+q | 0, 0, 255).toString(16).padStart(2, '0')).join(''); this.lm.add(l.x, l.y, l.r * 1.25, l._c, 1.7 * (l.life / l.max)); }
  }
  /** Percorsi degli agenti selezionati: tratteggio a terra. */
  orders() {
    const g = this.game, X = this.fx; for (const a of g.agents) { if (!a.alive || a.vehicle || !g.sel.has(a)) continue; const P = [[a.x, a.y]]; if (a.path) for (let i = a.pi; i < a.path.length; i++) P.push([a.path[i].x, a.path[i].y]); else if (a.order?.type === 'move') P.push([a.order.x, a.order.y]); for (const q of a.queue) { const o = q.type === 'move' ? q : q.target; if (o && (o.alive ?? true)) P.push([o.x, o.y]); } if (P.length < 2) continue; const c = a.order?.type === 'attack' ? 0xff5a64 : a.order?.type === 'persuade' ? 0xd28bff : 0x37e1ff; let n = 0;
      for (let i = 1; i < P.length && n < 60; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], L = Math.hypot(x1 - x0, y1 - y0), an = Math.atan2(y1 - y0, x1 - x0); for (let s = ((this.time * 0.9) % 0.45); s < L && n < 60; s += 0.45, n++) { const x = x0 + ((x1 - x0) * s) / L, y = y0 + ((y1 - y0) * s) / L; X.dAdd.push(x, this.city.groundY(x, y) + 0.012, y, 0.09, c, 0.55, 7, -an + Math.PI / 2 + Math.PI); } }
      const e = P[P.length - 1]; X.dAdd.push(e[0], this.city.groundY(e[0], e[1]) + 0.012, e[1], 0.3, c, 0.5, 1, 0); }
  }
  weather(dt) {
    const w = this.game.weather, on = this.settings?.weatherFx !== false, sn = this.th.name === 'artico' && w !== 'clear_dry'; this.thunder = Math.max(0, this.thunder - dt * 2.6); if (w === 'rain' && on && Math.random() < dt * 0.03) { this.thunder = 1; this.onThunder?.(); } const fl = this.thunder > 0 ? this.thunder * (0.4 + 0.6 * Math.random()) : 0; U.uThunder.value = fl; U.uRainAmt.value = w === 'rain' && on ? 1 : 0;
    this.fx.weather(on ? (w === 'rain' ? 'rain' : sn ? 'snow' : null) : null, this.cam, this.hi ? 1 : 0.5, this.dist);
  }
}
