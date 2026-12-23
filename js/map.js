import { hash2 } from './util.js';

export const T = { PAVE: 0, ROAD: 1, GRASS: 2, WATER: 3, BLDG: 4, PLAZA: 5, FENCE: 6, GATE: 7, TREE: 8, PAD: 9, PROP: 10 };
// Arredi solidi (T.PROP) indicabili nelle mappe ASCII e negli stampi: bloccano il passo, non la vista
export const PROP_CH = { o: '', c: 'crate', b: 'barrier', r: 'reactor', t: 'terminal', p: 'planter', k: 'kiosk', s: 'stall' };
// Codici direzione corsie: 1:+x 2:-x 3:+y 4:-y 5:incrocio/libera
export const DIR_V = [null, [1, 0], [-1, 0], [0, 1], [0, -1]];
const ROAD_CH = { '>': 1, '<': 2, v: 3, '^': 4, X: 5, '=': 5 };
export const BH_UNIT = 0.6; // altezza in unita' per livello
export const bldgZ = (lvl) => (lvl > 0 ? lvl * BH_UNIT + 0.6 : 0);

export class GameMap {
  /** @param {string[]} ascii */
  constructor(ascii) {
    this.h = ascii.length;
    this.w = Math.max(...ascii.map((r) => r.length));
    const n = this.w * this.h;
    this.kind = new Uint8Array(n);
    this.bh = new Uint8Array(n);
    this.rd = new Uint8Array(n);
    this.style = new Uint8Array(n);
    this.gateOpen = new Set();
    this.gateLock = new Set(); // cancelli sbloccati per sempre (violati o fatti saltare)
    this.passGates = false; // true mentre si calcola il percorso di chi apre i cancelli
    this.deco = new Array(n);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const ch = ascii[y][x] ?? '~';
        const i = y * this.w + x;
        if (ROAD_CH[ch]) {
          this.kind[i] = T.ROAD;
          this.rd[i] = ROAD_CH[ch];
        } else if (ch === '#') {
          this.kind[i] = T.BLDG;
          this.bh[i] = 4;
        } else if (ch >= '1' && ch <= '9') {
          this.kind[i] = T.BLDG;
          this.bh[i] = +ch;
        } else if (ch === ',') this.kind[i] = T.GRASS;
        else if (ch === '~') this.kind[i] = T.WATER;
        else if (ch === '+') this.kind[i] = T.PLAZA;
        else if (ch === 'F') this.kind[i] = T.FENCE;
        else if (ch === 'G') this.kind[i] = T.GATE;
        else if (ch === 'T') this.kind[i] = T.TREE;
        else if (ch === 'Z') this.kind[i] = T.PAD;
        else if (PROP_CH[ch] !== undefined) { this.kind[i] = T.PROP; this.deco[i] = PROP_CH[ch]; }
        else this.kind[i] = T.PAVE;
      }
    }
    this._styleBuildings();
    this.computeCrossings();
    this._g = new Float32Array(n);
    this._par = new Int32Array(n);
    this._stamp = new Uint32Array(n);
    this._cl = new Uint32Array(n); // marcatura "closed" per A*: niente Set riallocati a ogni chiamata
    this._cur = 0;
    this.reach = null;
  }

  _styleBuildings() {
    const { w, h, kind, style } = this;
    const seen = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (kind[i] !== T.BLDG || seen[i]) continue;
      const st = Math.floor(hash2(i % w, (i / w) | 0, 77) * 7);
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const c = stack.pop();
        style[c] = st;
        const cx = c % w, cy = (c / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (kind[j] === T.BLDG && !seen[j]) {
            seen[j] = 1;
            stack.push(j);
          }
        }
      }
    }
  }

  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  idx(x, y) { return y * this.w + x; }
  k(x, y) { return this.inb(x, y) ? this.kind[y * this.w + x] : T.WATER; }
  bhAt(x, y) { return this.inb(x, y) && this.kind[y * this.w + x] === T.BLDG ? this.bh[y * this.w + x] : 0; }
  rdAt(x, y) { return this.inb(x, y) ? this.rd[y * this.w + x] : 0; }
  isRoad(x, y) { return this.k(x, y) === T.ROAD; }

  /** Tile percorribile da pedoni. */
  walk(x, y) {
    if (!this.inb(x, y)) return false;
    const i = y * this.w + x;
    const k = this.kind[i];
    if (k === T.BLDG || k === T.WATER || k === T.FENCE || k === T.TREE || k === T.PROP) return false;
    if (k === T.GATE) return this.passGates || this.gateOpen.has(i);
    return true;
  }
  /** Blocca la linea di tiro. */
  blocksLOS(x, y) {
    if (!this.inb(x, y)) return true;
    const i = y * this.w + x;
    const k = this.kind[i];
    return k === T.BLDG || (k === T.GATE && !this.gateOpen.has(i));
  }
  /** Riparo basso: c'e' un arredo (o albero/recinto) a ridosso di (x,y) nella direzione di chi spara? */
  halfCover(x, y, fx, fy) {
    const d = Math.hypot(fx - x, fy - y);
    if (d < 1.7) return false;
    const k = this.k(Math.floor(x + ((fx - x) / d) * 0.95), Math.floor(y + ((fy - y) / d) * 0.95));
    return k === T.PROP || k === T.TREE;
  }

  /** Strisce pedonali: corsie immediatamente prima di un incrocio (1 = si attraversa lungo y, 2 = lungo x). */
  computeCrossings() {
    const c = (this.cross = new Uint8Array(this.w * this.h));
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const d = this.rdAt(x, y);
      if (d < 1 || d > 4) continue;
      const v = DIR_V[d];
      if (this.rdAt(x + v[0], y + v[1]) === 5 || this.rdAt(x - v[0], y - v[1]) === 5) c[y * this.w + x] = d <= 2 ? 1 : 2;
    }
  }

  /** Arredi solidi in piazze e slarghi: ripari per il combattimento. Mai dove chiuderebbero un passaggio. */
  decorate(anchors = {}, seed = 1, density = 1) {
    const keep = Object.values(anchors);
    for (let y = 2; y < this.h - 2; y++) for (let x = 2; x < this.w - 2; x++) {
      const i = y * this.w + x, k = this.kind[i];
      if (k !== T.PLAZA && k !== T.PAVE) continue;
      if (hash2(x, y, seed + 900) > (k === T.PLAZA ? 0.2 : 0.3) * density) continue;
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1 && ok; dx++) {
        const q = this.k(x + dx, y + dy);
        if (q !== T.PLAZA && q !== T.PAVE && q !== T.GRASS) ok = false;
      }
      if (!ok || keep.some((a) => Math.abs(a[0] - x) < 2.5 && Math.abs(a[1] - y) < 2.5)) continue;
      this.kind[i] = T.PROP;
      const r = hash2(x, y, seed + 901);
      this.deco[i] = k === T.PLAZA ? (r < 0.5 ? 'planter' : r < 0.8 ? 'stall' : 'kiosk') : r < 0.35 ? 'planter' : r < 0.55 ? 'stall' : r < 0.8 ? 'crate' : 'barrier';
    }
  }

  cost(x, y) {
    const k = this.kind[y * this.w + x];
    return k === T.ROAD ? 2.2 : k === T.GRASS ? 1.1 : 1;
  }

  /** Test cerchio contro tile bloccanti. */
  free(x, y, r = 0.28) {
    return this.walk(Math.floor(x - r), Math.floor(y - r)) && this.walk(Math.floor(x + r), Math.floor(y - r)) &&
      this.walk(Math.floor(x - r), Math.floor(y + r)) && this.walk(Math.floor(x + r), Math.floor(y + r));
  }

  nearestWalk(x, y, maxR = 6) {
    if (this.walk(x, y)) return [x, y];
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = 1e9;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (!this.walk(x + dx, y + dy)) continue;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = [x + dx, y + dy]; }
        }
      if (best) return best;
    }
    return null;
  }

  /** Flood fill dei tile percorribili raggiungibili da (x,y). */
  computeReach(x, y) {
    const { w, h } = this;
    const r = new Uint8Array(w * h);
    const s = this.nearestWalk(x | 0, y | 0, 10);
    if (!s) return (this.reach = r);
    const st = [s[1] * w + s[0]];
    r[st[0]] = 1;
    while (st.length) {
      const c = st.pop();
      const cx = c % w, cy = (c / w) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (!this.inb(nx, ny)) continue;
          const j = ny * w + nx;
          if (r[j]) continue;
          // gate chiusi sono considerati percorribili per il calcolo (si aprono con la tessera)
          const kk = this.kind[j];
          if (!(this.walk(nx, ny) || kk === T.GATE)) continue;
          if (dx && dy && (!(this.walk(cx + dx, cy) || this.kind[cy * w + cx + dx] === T.GATE) || !(this.walk(cx, cy + dy) || this.kind[(cy + dy) * w + cx] === T.GATE))) continue;
          r[j] = 1;
          st.push(j);
        }
    }
    return (this.reach = r);
  }

  /** Tile casuale con filtro; usa la raggiungibilita' se calcolata. */
  randomTile(rnd, pred, tries = 400) {
    for (let i = 0; i < tries; i++) {
      const x = Math.floor(rnd() * this.w), y = Math.floor(rnd() * this.h);
      if (!this.walk(x, y)) continue;
      if (this.reach && !this.reach[y * this.w + x]) continue;
      if (pred && !pred(x, y)) continue;
      return [x, y];
    }
    return null;
  }

  /** Linea libera per un cerchio di raggio r (percorribilita). */
  clearLine(x0, y0, x1, y1, r = 0.26) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 0.25));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!this.free(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r)) return false;
    }
    return true;
  }

  /** Raycast tile (DDA) per la linea di tiro. Ritorna distanza al primo muro o null. */
  rayWall(x0, y0, dx, dy, maxD) {
    let tx = Math.floor(x0), ty = Math.floor(y0);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const tDx = dx !== 0 ? Math.abs(1 / dx) : 1e30, tDy = dy !== 0 ? Math.abs(1 / dy) : 1e30;
    let tMx = dx !== 0 ? (dx > 0 ? tx + 1 - x0 : x0 - tx) * tDx : 1e30;
    let tMy = dy !== 0 ? (dy > 0 ? ty + 1 - y0 : y0 - ty) * tDy : 1e30;
    let t = 0;
    while (t <= maxD) {
      if (tMx < tMy) { t = tMx; tMx += tDx; tx += sx; } else { t = tMy; tMy += tDy; ty += sy; }
      if (t > maxD) return null;
      if (this.blocksLOS(tx, ty)) return t;
    }
    return null;
  }

  los(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const d = Math.hypot(dx, dy);
    if (d < 0.01) return true;
    return this.rayWall(x0, y0, dx / d, dy / d, d) === null;
  }
}
