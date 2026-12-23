// Impacchetta i GLB statici (Blender + armi CC0 Quaternius) in assets/props/props.{json,bin}.
// Uso: node build_props.mjs <glb-blender> <glb-quaternius> <node_modules> <out>
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const [, , SRC, QSRC, NM, OUT] = process.argv;
const { NodeIO } = await import(pathToFileURL(path.resolve(NM, '@gltf-transform/core/dist/index.js')).href);
const io = new NodeIO();
const SLOTS = { paint: 1, accent: 2, glass: 3, head: 4, tail: 5, metal: 6, warm: 7, blue: 8, screen: 9, leaf: 10 };
const GUNS = { // file, lunghezza reale (m), offset impugnatura lungo la canna
  pistol: ['Scifi_Pistol_TuHM3CURcC', 0.34, 0.05], smg: ['Scifi_Smg_NHYaHnTNIM', 0.72, 0.12], rifle: ['Scifi_Assault_Rifle_jEw0ArUz9R', 0.95, 0.18],
  heavy: ['Scifi_Assault_Rifle_JqdHbURERk', 1.05, 0.2], sniper: ['Scifi_Sniper_VU7QiZYae0', 1.3, 0.25], launcher: ['Scifi_Grenade_Launcher_r10Gkf9yDs', 1.05, 0.2], shotgun: ['Shotgun_ZmPTnh7njL', 0.95, 0.18],
};
const chunks = []; let off = 0;
const put = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength), o = off; chunks.push(b); off += b.length; const p = (4 - off % 4) % 4; if (p) { chunks.push(Buffer.alloc(p)); off += p; } return o; };
const json = {};
async function pack(name, file, gun) {
  const d = await io.read(file); const P = [], N = [], C = [], I = [];
  for (const n of d.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m) continue; const w = n.getWorldMatrix();
    for (const p of m.listPrimitives()) {
      const pa = p.getAttribute('POSITION').getArray(), na = p.getAttribute('NORMAL').getArray(), ix = p.getIndices()?.getArray(), base = P.length / 3, mt = p.getMaterial(), mn = mt.getName().replace(/\.\d+$/, '');
      const c = mt.getBaseColorFactor().slice(0, 3).map((x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)));
      const slot = gun ? (mn === 'Main' ? 2 : mn === 'Grey' ? 6 : 0) : SLOTS[mn] ?? 0;
      const col = gun ? (mn === 'White' ? [70, 76, 88] : mn === 'Black' ? [22, 24, 30] : c) : c;
      for (let i = 0; i < pa.length; i += 3) {
        const x = pa[i], y = pa[i + 1], z = pa[i + 2]; P.push(w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]);
        const a = na[i], b = na[i + 1], e = na[i + 2], nx = w[0] * a + w[4] * b + w[8] * e, ny = w[1] * a + w[5] * b + w[9] * e, nz = w[2] * a + w[6] * b + w[10] * e, l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l); C.push(...col, slot);
      }
      if (ix) for (const i of ix) I.push(base + i); else for (let i = 0; i < pa.length / 3; i++) I.push(base + i);
    }
  }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]); }
  if (gun) { // canna su +Z, impugnatura all'origine
    const [, len, grip] = gun, k = len / (mx[0] - mn[0]), cy = mn[1] + (mx[1] - mn[1]) * 0.42;
    for (let i = 0; i < P.length; i += 3) { const x = (P[i] - mn[0]) * k - len * 0.28 + grip * 0, y = (P[i + 1] - cy) * k, z = P[i + 2] * k; P[i] = z; P[i + 1] = y; P[i + 2] = x; const a = N[i], c = N[i + 2]; N[i] = c; N[i + 2] = a; }
    for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
    json[name] = { len };
  }
  const s = Math.max(...P.map(Math.abs)), nv = P.length / 3, pos = new Int16Array(nv * 4), nor = new Int8Array(nv * 4);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { pos[i * 4 + k] = Math.round(P[i * 3 + k] / s * 32767); nor[i * 4 + k] = Math.round(N[i * 3 + k] * 127); }
  json[name] = { ...json[name], scale: s, nv, ni: I.length, pos: put(pos), nor: put(nor), col: put(new Uint8Array(C)), idx: put(nv > 65535 ? new Uint32Array(I) : new Uint16Array(I)), min: mn.map((v) => +v.toFixed(3)), max: mx.map((v) => +v.toFixed(3)) };
  console.log(name.padEnd(10), nv, I.length / 3);
}
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.glb')).sort()) await pack(f.slice(0, -4), path.join(SRC, f));
for (const [k, g] of Object.entries(GUNS)) await pack('gun_' + k, path.join(QSRC, g[0] + '.glb'), g);
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'props.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(OUT, 'props.json'), JSON.stringify(json)); console.log((off / 1e6).toFixed(2), 'MB');
