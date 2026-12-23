// Compila i personaggi CC0 (Quaternius, rig a 62 ossa) in un formato compatto per il crowd istanziato:
//   assets/chars/chars.json + chars.bin  (geometrie con slot colore + matrici ossa campionate a 24 fps).
// Uso: node build_chars.mjs <cartella-glb> <cartella-node_modules> <out>
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const [, , SRC, NM, OUT] = process.argv;
const imp = (p) => import(pathToFileURL(path.resolve(NM, p)).href);
globalThis.self = globalThis;
const THREE = await imp('three/build/three.module.js');
const { GLTFLoader } = await imp('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptSimplifier } = await imp('meshoptimizer/index.js');
await MeshoptSimplifier.ready;

const FPS = 24;
const BONES = ['Body', 'Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head', 'Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Wrist.L', 'Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Wrist.R', 'UpperLeg.L', 'LowerLeg.L', 'Foot.L', 'UpperLeg.R', 'LowerLeg.R', 'Foot.R'];
const strip = (n) => n.replace(/[.\s]/g, '');
const boneIdx = new Map(BONES.map((b, i) => [strip(b), i]));
const mapBone = (n) => {
  n = strip(n);
  if (boneIdx.has(n)) return boneIdx.get(n);
  if (/^(Index|Middle|Ring|Pinky|Thumb)\d/.test(n)) return boneIdx.get('Wrist' + n.slice(-1));
  if (/^PT/.test(n)) return boneIdx.get('Foot' + n.slice(-1));
  return 0;
};
// slot colore: 0 fisso · 1 tinta primaria · 2 secondaria · 3 pelle · 4 capelli · 5 emissivo · 6 metallo · 7 occhi/scuro
const SLOT = [[/skin/i, 3], [/hair|eyebrow|moustache/i, 4], [/visor/i, 5], [/metal|gold|earring/i, 6], [/^eye$/i, 7]];

const CHARS = {
  // nome: file, mappa materiale->slot, coat, drop (mesh da scartare), tris
  suitM: { f: 'Business_Man_JFrLIKqvCH', s: { Suit: 1, Tie: 2 } },
  suitF: { f: 'Suit_sOUciDsoVV', s: { Black: 1 } },
  agentM: { f: 'Business_Man_JFrLIKqvCH', s: { Suit: 1, White: 2, Tie: 5 }, coat: 1 },
  agentF: { f: 'Suit_sOUciDsoVV', s: { Black: 1, White: 2 }, coat: 1 },
  swat: { f: 'SWAT_Btfn3G5Xv4', s: { Swat: 1, Swat_Black: 2 } },
  soldierF: { f: 'Soldier_oAArCNHjFB', s: { Swat: 1, Black: 2 } },
  scifiF: { f: 'Sci_Fi_Character_4pUXv5V8kq', s: { LightBlue: 1, Blue: 5, Black: 2 }, drop: /pistol/i },
  labM: { f: 'Casual_Character_kZ3DmIoGip', s: { LightBrown: 1, LightBlue: 2, Red_Dark: 2 }, coat: 1 },
  labF: { f: 'Animated_Woman_qJ2gsTUBHL', s: { White: 1, Orange: 2 }, coat: 1 },
  casualM: { f: 'Casual_Character_kZ3DmIoGip', s: { LightBrown: 1, LightBlue: 2 } },
  hoodieM: { f: 'Hoodie_Character_gKLBoRsyKe', s: { Purple: 1, LightBlue: 2 } },
  punkM: { f: 'Punk_BTALZymknF', s: { White: 1 } },
  punkF: { f: 'Punk_djXoqejw6w', s: { Pink: 1 } },
  workerM: { f: 'Worker_Yg2bQZO6Hj', s: { Worker_Vest: 1 } },
  workerF: { f: 'Worker_E8079Ahx7k', s: { Worker_Vest: 1 } },
  dressF: { f: 'Animated_Woman_nIItLV9nxS', s: { LimeGreen: 1, Red: 4 } },
  casualF: { f: 'Animated_Woman_qJ2gsTUBHL', s: { White: 1, Orange: 2 } },
};
const CLIPS = [ // nome, sorgente, loop, posa procedurale, ampiezza della falcata
  ['idle', 'Idle_Neutral', 1], ['idle2', 'Idle', 1], ['walk', 'Walk', 1, '', 1.25], ['run', 'Run', 1, '', 1.5],
  ['aim', 'Idle_Gun_Pointing', 1], ['ready', 'Idle_Gun', 1], ['shoot', 'Idle_Gun_Shoot', 1], ['runshoot', 'Run_Shoot', 1, '', 1.5],
  ['back', 'Run_Back', 1, '', 1.4], ['left', 'Run_Left', 1, '', 1.5], ['right', 'Run_Right', 1, '', 1.5],
  ['death', 'Death', 0], ['hit', 'HitRecieve', 0], ['interact', 'Interact', 0], ['wave', 'Wave', 1], ['roll', 'Roll', 0], ['punch', 'Punch_Right', 0],
  ['sit', 'Idle_Neutral', 1, 'sit'], ['cower', 'Idle_Neutral', 1, 'cower'], ['crouch', 'Idle_Gun_Pointing', 1, 'crouch'], ['phone', 'Idle_Neutral', 1, 'phone'], ['phonewalk', 'Walk', 1, 'phone', 1.25], ['surrender', 'Idle_Neutral', 1, 'surrender'],
];

const loader = new GLTFLoader();
const load = (f) => new Promise((res, rej) => { const b = fs.readFileSync(path.join(SRC, f + '.glb')); loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej); });

const chunks = []; let off = 0;
const put = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); const o = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
const json = { fps: FPS, bones: BONES.length, chars: {}, rigs: [] };

// ---------- rig: campionamento animazioni ----------
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
function rotW(bone, axis, ang) { // rotazione attorno a un asse mondo
  bone.updateWorldMatrix(true, false);
  const pq = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pq);
  const q = new THREE.Quaternion().setFromAxisAngle(axis, ang);
  bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  bone.updateWorldMatrix(true, true);
}
function aimBone(bone, child, dir) { // orienta l'osso (verso il figlio) lungo una direzione mondo
  bone.updateWorldMatrix(true, true);
  const a = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld);
  const cur = b.sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
  const pq = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pq);
  bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  bone.updateWorldMatrix(true, true);
}
// i piedi del rig pendono dalla radice (IK esportata): vanno riattaccati allo stinco dopo ogni posa
function legs(B, s, thigh, shin, toe = V(0, -0.15, 1)) {
  const T = B['UpperLeg' + s], L = B['LowerLeg' + s], F = B['Foot' + s];
  const rel = L.matrixWorld.clone().invert().multiply(F.matrixWorld);
  const stick = () => { const m = L.matrixWorld.clone().multiply(rel); m.premultiply(F.parent.matrixWorld.clone().invert()); m.decompose(F.position, F.quaternion, F.scale); F.updateWorldMatrix(true, true); };
  aimBone(T, L, thigh); stick(); aimBone(L, F, shin); stick();
  aimBone(F, B['PT' + s], toe);
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wp = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
function lift(B, root, dy) { // sposta in verticale tutto il corpo, piedi IK compresi
  for (const b of [root, B.FootL, B.FootR]) { if (b !== root && isUnder(b, root)) continue; const w = wp(b); w.y += dy; b.position.copy(w.applyMatrix4(b.parent.matrixWorld.clone().invert())); b.updateWorldMatrix(true, true); }
}
/** Allunga la falcata: amplia l'oscillazione anca-piede e riporta il piede più basso alla quota originale. */
function stride(B, root, k) {
  const low = () => Math.min(...['FootL', 'FootR', 'PTL', 'PTR'].filter((n) => B[n]).map((n) => wp(B[n]).y)), y0 = low();
  for (const s of ['L', 'R']) {
    const T = B['UpperLeg' + s], L = B['LowerLeg' + s], F = B['Foot' + s], d = wp(F).sub(wp(T)), h = Math.hypot(d.x, d.z), a = Math.atan2(h, -d.y) * (k - 1), ax = V(-d.z / h, 0, d.x / h);
    const rel = L.matrixWorld.clone().invert().multiply(F.matrixWorld);
    rotW(T, ax, a);
    F.parent.matrixWorld.clone().invert().multiply(L.matrixWorld).multiply(rel).decompose(F.position, F.quaternion, F.scale); F.updateWorldMatrix(true, true);
    rotW(F, ax, -a * 0.6);
  }
  lift(B, root, y0 - low());
}
function pose(kind, B, t) {
  const br = Math.sin(t * 2.6) * 0.02;
  if (kind === 'sit') {
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; legs(B, s, V(k * 0.12, -0.08, 1), V(0, -1, -0.05)); aimBone(B['UpperArm' + s], B['LowerArm' + s], V(k * 0.2, -1, 0.25)); aimBone(B['LowerArm' + s], B['Wrist' + s], V(-k * 0.25, -0.35, 1)); }
    rotW(B.Abdomen, X, -0.06 + br);
  } else if (kind === 'cower') {
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; legs(B, s, V(k * 0.25, -0.1, 1), V(0, -1, -0.75)); }
    rotW(B.Abdomen, X, 0.55 + br); rotW(B.Torso, X, 0.35); rotW(B.Head, X, 0.35);
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; aimBone(B['UpperArm' + s], B['LowerArm' + s], V(k * 0.55, 0.25, 0.9)); aimBone(B['LowerArm' + s], B['Wrist' + s], V(-k * 0.55, 0.9, -0.25)); }
  } else if (kind === 'crouch') {
    legs(B, 'L', V(0.15, -0.35, 1), V(0, -1, -0.2)); legs(B, 'R', V(-0.2, -1, 0.35), V(0, -0.25, -1), V(0, -1, -0.2));
    rotW(B.Abdomen, X, 0.08 + br);
  } else if (kind === 'phone') {
    aimBone(B.UpperArmR, B.LowerArmR, V(-0.45, -0.75, 0.35)); aimBone(B.LowerArmR, B.WristR, V(0.42, 1, 0.12));
    rotW(B.Head, Z, -0.12);
  } else if (kind === 'surrender') {
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; aimBone(B['UpperArm' + s], B['LowerArm' + s], V(k, 0.25 + br, 0.15)); aimBone(B['LowerArm' + s], B['Wrist' + s], V(k * 0.12, 1, 0.12)); }
  }
}
const isUnder = (b, r) => { for (let p = b.parent; p; p = p.parent) if (p === r) return true; return false; };
const GAIT = new Set(['walk', 'run', 'runshoot', 'back', 'left', 'right', 'phonewalk']);
/** Passo del ciclo dal piede in appoggio: v = velocità al suolo (m/s, mediana), a = direzione di marcia rispetto al fronte. */
function groundSpeed(feet, n) {
  let x = 0, z = 0; const v = [], low = [0, 1].map((k) => Math.min(...feet.map((f) => f[k].y)));
  for (let i = 0; i < n; i++) for (const k of [0, 1]) { const a = feet[i][k], b = feet[(i + 1) % n][k]; if (a.y < low[k] + 0.03 && b.y < low[k] + 0.03) { v.push(Math.hypot(b.x - a.x, b.z - a.z) * FPS); x += a.x - b.x; z += a.z - b.z; } }
  v.sort((a, b) => a - b); return { v: +v[v.length >> 1].toFixed(3), a: +Math.atan2(x, z).toFixed(3) };
}
const rigCache = new Map();
function bakeRig(gltf, key) {
  if (rigCache.has(key)) return rigCache.get(key);
  let sk = null; gltf.scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o; });
  const S = sk.skeleton, B = {};
  S.bones.forEach((b) => (B[strip(b.name)] = b));
  const inv = BONES.map((n) => S.boneInverses[S.bones.indexOf(B[strip(n)])]);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const root = B.Body, rest = S.bones.map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const frames = [], feet = []; const clips = {}; // durate diverse tra rig maschile e femminile: tabella per rig
  for (const [name, src, loop, extra, k] of CLIPS) {
    const clip = gltf.animations.find((a) => a.name.split('|').pop() === src);
    const n = Math.max(2, Math.round(clip.duration * FPS));
    clips[name] = { s: frames.length, n, loop };
    mixer.stopAllAction(); for (const [b, p, q, s] of rest) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); }
    const act = mixer.clipAction(clip); act.reset(); act.play();
    const locals = []; // pose locali pure: il mixer non riscrive i valori invariati, quindi le pose procedurali partono da qui
    if (extra || k) for (let i = 0; i < n; i++) { mixer.setTime((i / n) * clip.duration); locals.push(S.bones.map((b) => [b, b.position.clone(), b.quaternion.clone()])); }
    for (let i = 0; i < n; i++) {
      const t = loop ? (i / n) * clip.duration : (i / (n - 1)) * clip.duration * 0.9999;
      if (extra || k) for (const [b, p, q] of locals[i]) { b.position.copy(p); b.quaternion.copy(q); } else mixer.setTime(t);
      gltf.scene.updateMatrixWorld(true);
      if (k) stride(B, root, k);
      if (extra) {
        pose(extra, B, (i / n) * Math.PI * 2 / 2.6);
        if (extra !== 'phone' && extra !== 'surrender') { // appoggia il punto più basso a terra
          let low = 1e9; for (const k of ['FootL', 'FootR', 'LowerLegL', 'LowerLegR', 'PTL', 'PTR']) if (B[k]) low = Math.min(low, new THREE.Vector3().setFromMatrixPosition(B[k].matrixWorld).y - (k[0] === 'L' ? 0.05 : k[0] === 'P' ? 0.01 : 0.08));
          lift(B, root, -low);
          if (extra === 'sit') clips[name].hipY = new THREE.Vector3().setFromMatrixPosition(B.Hips.matrixWorld).y;
        }
      }
      // toglie lo scorrimento orizzontale residuo
      const fr = new Float32Array(BONES.length * 12), M = new THREE.Matrix4();
      BONES.forEach((nm, j) => { M.multiplyMatrices(B[strip(nm)].matrixWorld, inv[j]); const e = M.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) fr[j * 12 + r * 4 + c] = e[c * 4 + r]; });
      frames.push(fr); feet.push(['FootL', 'FootR'].map((k) => new THREE.Vector3().setFromMatrixPosition(B[k].matrixWorld)));
      // presa della mano destra (per l'arma)
      const h = new THREE.Matrix4().copy(B.WristR.matrixWorld), e = h.elements; const hp = [e[12], e[13], e[14]];
      const f = B.Middle1R ? new THREE.Vector3().setFromMatrixPosition(B.Middle1R.matrixWorld) : V(...hp);
      const el = new THREE.Vector3().setFromMatrixPosition(B.LowerArmR.matrixWorld);
      (frames.hand ||= []).push([...hp.map((v, k) => (v + f.getComponent(k)) / 2), f.x - el.x, f.y - el.y, f.z - el.z]);
      const hd = new THREE.Vector3().setFromMatrixPosition(B.Head.matrixWorld); (frames.head ||= []).push(hd.y);
    }
    if (GAIT.has(name)) Object.assign(clips[name], groundSpeed(feet.slice(clips[name].s), n));
  }
  const all = new Float32Array(frames.length * BONES.length * 12); frames.forEach((f, i) => all.set(f, i * BONES.length * 12));
  const half = new Uint16Array(all.length); for (let i = 0; i < all.length; i++) half[i] = THREE.DataUtils.toHalfFloat(all[i]);
  const hand = new Float32Array(frames.hand.flat());
  const id = json.rigs.length; json.rigs.push({ off: put(half), len: half.length, frames: frames.length, hand: put(hand), clips });
  rigCache.set(key, id); return id;
}

// ---------- cappotto lungo: gonna + bavero pesati su bacino e cosce ----------
function addCoat(out, fem) {
  const rows = [[1.10, 0.150, 0.105, 0], [0.98, 0.178, 0.125, 0.0], [0.82, 0.205, 0.150, 0.35], [0.64, 0.235, 0.180, 0.7], [0.44, 0.262, 0.215, 0.85]], N = 22;
  const base = out.pos.length / 3, sc = fem ? 0.93 : 1, zc = fem ? 0.0 : -0.005;
  const hips = boneIdx.get('Hips'), abd = boneIdx.get('Abdomen'), ul = boneIdx.get('UpperLegL'), ur = boneIdx.get('UpperLegR');
  for (let side = 0; side < 2; side++) for (let r = 0; r < rows.length; r++) for (let i = 0; i <= N; i++) {
    const [y, rx, rz, lw] = rows[r], a = -Math.PI / 2 + 0.16 + r * 0.035 + (i / N) * (Math.PI * 2 - 0.32 - r * 0.07) + Math.PI; // apertura davanti (+z)
    const k = side ? 0.965 : 1, x = Math.cos(a) * rx * k * (fem ? 0.93 : 1), z = -Math.sin(a) * rz * k + zc;
    out.pos.push(x, y * sc, z); const nx = Math.cos(a) / rx, nz = -Math.sin(a) / rz, l = Math.hypot(nx, nz) * (side ? -1 : 1); out.nor.push(nx / l, 0.12, nz / l);
    const trim = r === rows.length - 1 && !side; out.col.push(10, 12, 16, trim ? 5 : side ? 2 : 1);
    const L = Math.min(1, Math.max(0, 0.5 + x * 4)); const w = lw;
    out.jnt.push(r ? hips : abd, ul, ur, 0); out.wgt.push(1 - w, w * L, w * (1 - L), 0);
  }
  const W = N + 1, S = rows.length * W;
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = base + r * W + i, b = a + 1, c = a + W, d = c + 1; out.idx.push(a, b, c, b, d, c); const o = S; out.idx.push(a + o, c + o, b + o, b + o, c + o, d + o); }
}

for (const [name, C] of Object.entries(CHARS)) {
  const g = await load(C.f); g.scene.updateMatrixWorld(true);
  const out = { pos: [], nor: [], col: [], jnt: [], wgt: [], idx: [] };
  let fem = false;
  g.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (C.drop && (C.drop.test(o.name) || C.drop.test(o.parent?.name || ''))) return;
    const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, J = G.attributes.skinIndex, Wt = G.attributes.skinWeight, base = out.pos.length / 3;
    const mn = o.material.name, c = o.material.color, base2 = mn.replace(/\.\d+$/, '');
    let slot = C.s[base2]; if (slot === undefined) slot = SLOT.find(([re]) => re.test(base2))?.[1] ?? 0;
    if (/hair_blond/i.test(base2)) slot = 4;
    const cc = c.clone().convertLinearToSRGB();
    for (let i = 0; i < P.count; i++) {
      out.pos.push(P.getX(i), P.getY(i), P.getZ(i)); out.nor.push(N.getX(i), N.getY(i), N.getZ(i));
      out.col.push(Math.round(cc.r * 255), Math.round(cc.g * 255), Math.round(cc.b * 255), slot);
      const acc = new Map(); for (let k = 0; k < 4; k++) { const w = Wt.getComponent(i, k); if (w <= 0) continue; const b = mapBone(o.skeleton.bones[J.getComponent(i, k)].name); acc.set(b, (acc.get(b) || 0) + w); }
      const e = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = e.reduce((s, q) => s + q[1], 0) || 1; while (e.length < 4) e.push([0, 0]);
      for (const [b, w] of e) { out.jnt.push(b); out.wgt.push(w / sum); }
    }
    const I = G.index; if (I) for (let i = 0; i < I.count; i++) out.idx.push(base + I.getX(i)); else for (let i = 0; i < P.count; i++) out.idx.push(base + i);
  });
  // posizioni bind -> spazio mondo della posa di riposo: le matrici ossa campionate partono dallo spazio mesh (bind)
  const sk0 = []; g.scene.traverse((o) => o.isSkinnedMesh && sk0.push(o));
  fem = Math.abs(sk0[0].skeleton.boneInverses[6].elements[13] - 0) > 0 && /F$/.test(name);
  // porta i vertici nello spazio "mondo in bind pose" per poter aggiungere il cappotto in metri
  const rig = bakeRig(g, fem ? 'F' : 'M');
  const S = sk0[0].skeleton, bindW = S.boneInverses[0].clone(); // spazio mesh -> osso; serve la matrice bind del mondo
  const bind0 = bindOf(S);
  const toW = bind0, toM = bind0.clone().invert(), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(toW), nmI = new THREE.Matrix3().getNormalMatrix(toM);
  void bindW;
  if (C.coat) { const add = { pos: [], nor: [], col: out.col, jnt: out.jnt, wgt: out.wgt, idx: [] }; addCoat(add, fem); const b = out.pos.length / 3; for (let i = 0; i < add.pos.length; i += 3) { v.set(add.pos[i], add.pos[i + 1], add.pos[i + 2]).applyMatrix4(toM); out.pos.push(v.x, v.y, v.z); v.set(add.nor[i], add.nor[i + 1], add.nor[i + 2]).applyMatrix3(nmI).normalize(); out.nor.push(v.x, v.y, v.z); } add.idx.forEach((i) => out.idx.push(i + b)); }
  void nm;
  // salda e semplifica
  const key = new Map(), remap = [], U = { pos: [], nor: [], col: [], jnt: [], wgt: [] };
  for (let i = 0; i < out.pos.length / 3; i++) {
    const k = [out.pos[i * 3], out.pos[i * 3 + 1], out.pos[i * 3 + 2]].map((x) => Math.round(x * 5e5)).join() + '|' + out.col.slice(i * 4, i * 4 + 4).join();
    let j = key.get(k);
    if (j === undefined) { j = U.pos.length / 3; key.set(k, j); U.pos.push(...out.pos.slice(i * 3, i * 3 + 3)); U.nor.push(...out.nor.slice(i * 3, i * 3 + 3)); U.col.push(...out.col.slice(i * 4, i * 4 + 4)); U.jnt.push(...out.jnt.slice(i * 4, i * 4 + 4)); U.wgt.push(...out.wgt.slice(i * 4, i * 4 + 4)); }
    else for (let d = 0; d < 3; d++) U.nor[j * 3 + d] += out.nor[i * 3 + d]; // normali morbide: media sui duplicati
    remap.push(j);
  }
  for (let i = 0; i < U.nor.length; i += 3) { const l = Math.hypot(U.nor[i], U.nor[i + 1], U.nor[i + 2]) || 1; for (let d = 0; d < 3; d++) U.nor[i + d] /= l; }
  let idx = new Uint32Array(out.idx.map((i) => remap[i]));
  const posF = new Float32Array(U.pos), nV = posF.length / 3, attr = new Float32Array(nV * 6);
  for (let i = 0; i < nV; i++) { attr.set(U.nor.slice(i * 3, i * 3 + 3), i * 6); attr.set(U.col.slice(i * 4, i * 4 + 3).map((x) => x / 255), i * 6 + 3); }
  const [sidx] = MeshoptSimplifier.simplifyWithAttributes(idx, posF, 3, attr, 6, [0.3, 0.3, 0.3, 0.6, 0.6, 0.6], null, Math.floor(idx.length * 0.5 / 3) * 3, 0.03, []);
  const before = idx.length / 3; idx = sidx;
  const used = new Map(), ord = []; const fi = new Uint16Array(idx.length); idx.forEach((i, k) => { let j = used.get(i); if (j === undefined) { j = ord.length; used.set(i, j); ord.push(i); } fi[k] = j; });
  let mx = 0; for (const i of ord) for (let d = 0; d < 3; d++) mx = Math.max(mx, Math.abs(posF[i * 3 + d]));
  const scale = mx, pos = new Int16Array(ord.length * 4), nor = new Int8Array(ord.length * 4), col = new Uint8Array(ord.length * 4), jnt = new Uint8Array(ord.length * 4), wgt = new Uint8Array(ord.length * 4);
  ord.forEach((i, k) => {
    for (let d = 0; d < 3; d++) { pos[k * 4 + d] = Math.round(posF[i * 3 + d] / scale * 32767); nor[k * 4 + d] = Math.round(Math.max(-1, Math.min(1, U.nor[i * 3 + d])) * 127); }
    let s = 0; for (let d = 0; d < 4; d++) { col[k * 4 + d] = U.col[i * 4 + d]; jnt[k * 4 + d] = U.jnt[i * 4 + d]; const w = Math.round(U.wgt[i * 4 + d] * 255); wgt[k * 4 + d] = w; s += w; } wgt[k * 4] += 255 - s;
  });
  json.chars[name] = { rig, scale, nv: ord.length, ni: fi.length, pos: put(pos), nor: put(nor), col: put(col), jnt: put(jnt), wgt: put(wgt), idx: put(fi) };
  console.log(name, 'rig', rig, 'tris', before, '->', fi.length / 3, 'verts', ord.length);
}
function bindOf(S) { // matrice che porta lo spazio mesh nel mondo in posa di bind: media robusta = osso Body in bind * inversa (identità di posa)
  // Nei file Quaternius i vertici sono in "cm/100" con asse Z in alto: si ricava da Hips di riposo.
  return new THREE.Matrix4().compose(new THREE.Vector3(), new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2), new THREE.Vector3(100, 100, 100));
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'chars.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(OUT, 'chars.json'), JSON.stringify(json));
console.log('bin', (off / 1e6).toFixed(2), 'MB', 'frames', json.rigs.map((r) => r.frames), JSON.stringify(json.rigs.map((r) => r.clips)));
