// Folla istanziata (animazioni in texture), props e veicoli istanziati.
import { THREE, U, M, litMaterial, depthMaterial, Batch, loadPack, packGeometry, fxMaterial, hexN } from './shared.js';

// ---------------------------------------------------------------- personaggi
const CHAR_HEAD = /* glsl */`
attribute vec4 aC, aJ, aW, iPos, iAnim, iPrev, iCol, iFx; uniform sampler2D uBones; uniform float uScale; varying vec3 vCol; varying float vSl; varying vec4 vFx;
mat4 bone(float j, float f){ int x = int(j)*3, y = int(f); vec4 a = texelFetch(uBones, ivec2(x,y),0), b = texelFetch(uBones, ivec2(x+1,y),0), c = texelFetch(uBones, ivec2(x+2,y),0); return mat4(a.x,b.x,c.x,0., a.y,b.y,c.y,0., a.z,b.z,c.z,0., a.w,b.w,c.w,1.); }
mat4 skinAt(float f){ mat4 m = bone(aJ.x,f)*aW.x; if (aW.y > .01) m += bone(aJ.y,f)*aW.y; if (aW.z > .01) m += bone(aJ.z,f)*aW.z; if (aW.w > .01) m += bone(aJ.w,f)*aW.w; return m; }
`;
const CHAR_VERT = /* glsl */`
  mat4 sk = skinAt(iAnim.x)*(1.-iAnim.z) + skinAt(iAnim.y)*iAnim.z; if (iPrev.y > .01) sk = sk*(1.-iPrev.y) + skinAt(iPrev.x)*iPrev.y;
  vec3 lp = (sk * vec4(position.xyz*uScale, 1.)).xyz * iAnim.w; vec3 ln = mat3(sk) * normal.xyz;
  if (abs(iPrev.z) > .01) { vec4 lg = step(14.5, aJ)*aW + step(.5, aJ)*step(aJ, vec4(1.5))*aW*.5; float tw = iPrev.z*min(dot(lg, vec4(1.)), 1.), ct = cos(tw), st = sin(tw); mat3 T = mat3(ct,0.,-st, 0.,1.,0., st,0.,ct); lp = T*lp; ln = T*ln; } // gambe orientate lungo il moto, busto sul bersaglio
  float cy = cos(iPos.w), sy = sin(iPos.w); mat3 R = mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy);
  P = R*lp + iPos.xyz; N = normalize(R*ln);
  vSl = aC.w; int s0 = int(aC.w+.5); vec3 bc = aC.rgb/255.; bc = bc*bc*(bc*.305306+.682171)+bc*.0125229;
  vCol = s0==1 && iCol.x>=0. ? unpackC(iCol.x) : s0==2 && iCol.y>=0. ? unpackC(iCol.y) : s0==3 && iCol.z>=0. ? unpackC(iCol.z) : s0==4 && iCol.w>=0. ? unpackC(iCol.w) : s0==5 ? unpackC(iFx.x) : bc; vFx = iFx;
`;
const CHAR_SURF = /* glsl */`
  int sl = int(vSl + .5); diffuseColor.rgb = vCol; roughnessFactor = sl==3 ? .55 : sl==6 ? .35 : sl==1 ? .62 : .75; metalnessFactor = sl==6 ? .8 : 0.;
  roughnessFactor = mix(roughnessFactor, roughnessFactor*.55, uWet*step(.3, gN.y+.4));
  if (sl==5) { totalEmissiveRadiance += vCol*3.2*vFx.w; }
  totalEmissiveRadiance += vec3(1.,.08,.05)*vFx.y*.9; { vec3 vv = normalize(uEye - vWP); float r = pow(1.-max(dot(gN,vv),0.), 2.5); totalEmissiveRadiance += (unpackC(vFx.x)*.8+.2)*r*.42*vFx.w + vCol*.13*uNight; }
`;

const CHAR_OF = { // tipo di unità -> modelli
  agent: ['agentM', 'agentF'], enemy: ['agentM', 'scifiF', 'agentF'], guard: ['swat', 'soldierF'], sniper: ['scifiF'], heavy: ['swat'], police: ['swat'], vip: ['suitM', 'suitF'], scientist: ['labM', 'labF'],
  civilian: ['casualM', 'casualF', 'hoodieM', 'dressF', 'punkM', 'punkF', 'suitM', 'suitF', 'workerM', 'workerF', 'casualF', 'casualM'],
};
const FEMALE = new Set(['Nyx', 'Iris', 'Mira', 'Vega', 'Sable']);
const SKIN = ['#d9a98a', '#c18f6d', '#8d5a3b', '#e6c4a6', '#6b4128', '#f0cfb2'], HAIR = ['#15151b', '#3b2618', '#7a5630', '#c9c2b8', '#5a1f1a', '#2a3a5a'];
const COAT = ['#6b5b8a', '#8a4545', '#3f7a64', '#9a8a50', '#4b6592', '#83838e', '#a3622e', '#2f6d70', '#b8b4aa', '#2c2f38', '#7a2f55', '#50683a'], PANT = ['#23262f', '#2f3a50', '#40352c', '#1b1d22', '#4a4a50'];
export const FACTION_COL = { agent: '#37e1ff', enemy: '#ff2f5f', guard: '#ff7a3d', sniper: '#ff5ad0', heavy: '#ff4a2a', mech: '#ff4a2a', police: '#6f9bff', vip: '#ffd24d', scientist: '#7af0c0', civilian: '#c8d2e6' };

export class Crowd {
  constructor(scene) { this.scene = scene; this.b = {}; }
  async load() {
    const { j, b } = await loadPack('assets/chars/chars');
    this.j = j; this.rigs = j.rigs.map((r) => {
      const tex = new THREE.DataTexture(new Uint16Array(b, r.off, r.len), j.bones * 3, r.frames, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true;
      return { tex, clips: r.clips, hand: new Float32Array(b, r.hand, r.frames * 6) };
    });
    for (const [name, d] of Object.entries(j.chars)) {
      const geo = packGeometry(d, b, true), un = { uBones: { value: this.rigs[d.rig].tex }, uScale: { value: d.scale } };
      const mat = litMaterial({ vertHead: CHAR_HEAD, vert: CHAR_VERT, fragHead: 'varying vec3 vCol; varying float vSl; varying vec4 vFx;', surf: CHAR_SURF, uniforms: un });
      const batch = new Batch(geo, mat, ['iPos', 'iAnim', 'iPrev', 'iCol', 'iFx'], 160, { depth: depthMaterial({ vertHead: CHAR_HEAD, vert: CHAR_VERT, uniforms: un }), shadow: true });
      const x = new THREE.Mesh(batch.geo, fxMaterial({ // sagoma visibile attraverso i muri
        uniforms: un, blend: 'mix', side: THREE.FrontSide, vertex: CHAR_HEAD + `varying vec3 vN2; varying vec3 vP2; void main(){ vec3 P=position.xyz, N=normal.xyz; ${CHAR_VERT} vN2=N; vP2=P; vec4 q = projectionMatrix*viewMatrix*vec4(P,1.), e = projectionMatrix*viewMatrix*vec4(P+normalize(uEye-P)*.75,1.); q.z = e.z/e.w*q.w; gl_Position = iFx.z < .5 ? vec4(2.,2.,2.,1.) : q; }`,
        fragment: 'varying vec4 vFx; varying vec3 vN2; varying vec3 vP2; void main(){ float r = pow(1.-abs(dot(normalize(vN2), normalize(uEye-vP2))), 1.4); float s = step(.5, fract(gl_FragCoord.y*.25)); vec3 c = unpackC(vFx.x); float a = .18 + r*.75 + s*.08; gl_FragColor = vec4(c*a*.9, a*.55); }',
      }));
      x.material.depthFunc = THREE.GreaterDepth; x.frustumCulled = false; x.renderOrder = 5; x.layers.set(2); x.matrixAutoUpdate = false;
      this.scene.add(batch.mesh, x); batch.xray = x; batch.rig = d.rig; this.b[name] = batch;
    }
  }
  /** Aspetto persistente dell'unità (modello, colori). */
  look(u) {
    if (u._lk && u._lkf === u.kind) return u._lk;
    const id = u.uid, pick = (a, k) => a[(id * k + (id >> 3)) % a.length], L = CHAR_OF[u.kind] || CHAR_OF.guard;
    let ch = u.model && this.b[u.model] ? u.model : pick(L, 7);
    if (u.kind === 'agent') ch = FEMALE.has(u.name) ? 'agentF' : 'agentM';
    if (u.kind === 'police' && u.aiLevel >= 3) ch = 'swat';
    let t1 = pick(COAT, 5), t2 = pick(PANT, 3);
    const K = { agent: ['#273246', '#121a28'], enemy: ['#2a0c14', '#160a0e'], guard: ['#4a3a2a', '#1d1a18'], sniper: ['#1d3a36', '#0f1a19'], heavy: ['#6a1e14', '#1c1210'], police: ['#1f3f86', '#10182c'], vip: ['#c9b98a', '#7a1f2a'], scientist: ['#dfe9e6', '#46525e'] }[u.kind];
    if (K) [t1, t2] = K;
    if (u.tint) t1 = u.tint;
    if (/worker/.test(ch) && u.kind === 'civilian') t1 = '#e0601a';
    u._lkf = u.kind;
    return (u._lk = { ch, c: [hexN(t1), hexN(t2), hexN(pick(SKIN, 11)), u.kind === 'vip' ? hexN('#cfcfd2') : hexN(pick(HAIR, 13))] });
  }
  begin() { for (const k in this.b) this.b[k].begin(); }
  end() { for (const k in this.b) { this.b[k].end(); this.b[k].xray.visible = this.b[k].n > 0; } }
  /** Clip del modello dell'unità: uomini e donne hanno durate e passo diversi (v = metri/s al suolo). */
  clip(u, n) { return this.rigs[this.b[this.look(u).ch].rig].clips[n]; }
  /** v = stato visivo { clip, t, prev, bl }. Ritorna i fotogrammi correnti. */
  advance(u, v, name, dt, rate) {
    const C = this.clip(u, name);
    if (v.clip !== name) { // tra andature diverse si conserva la fase del passo
      const P = v.clip && this.clip(u, v.clip); v.prev = v.f0 ?? C.s; v.bl = v.clip ? 1 : 0; v.clip = name;
      v.t = !C.loop ? 0 : (P?.v && C.v ? (v.f0 + v.k - P.s) / P.n : v.seed ?? 0) * C.n / this.j.fps;
    }
    v.t += dt * rate; v.bl = Math.max(0, v.bl - dt * 6.5);
    let f = v.t * this.j.fps;
    if (C.loop) { f = ((f % C.n) + C.n) % C.n; v.f0 = C.s + Math.floor(f); v.f1 = C.s + ((Math.floor(f) + 1) % C.n); } else { f = Math.min(f, C.n - 1.001); v.f0 = C.s + Math.floor(f); v.f1 = Math.min(C.s + C.n - 1, v.f0 + 1); }
    v.k = f - Math.floor(f);
  }
  draw(u, v, x, y, z, glow, hurt, xray, scale = 1) {
    const L = this.look(u), b = this.b[L.ch];
    b.push(x, y, z, v.yaw, v.f0, v.f1, v.k, M * scale, v.prev ?? v.f0, v.bl * v.bl * (3 - 2 * v.bl), v.tw || 0, 0, L.c[0], L.c[1], L.c[2], L.c[3], hexN(glow), hurt, xray ? 1 : 0, 1);
    return b;
  }
  /** Mano destra in coordinate mondo: [x,y,z, dirx,diry,dirz]. */
  hand(u, v, x, y, z) {
    const h = this.rigs[this.b[this.look(u).ch].rig].hand, o = v.f0 * 6, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    const k = M * 1.12, px = h[o] * k, py = h[o + 1] * k, pz = h[o + 2] * k, dx = h[o + 3], dy = h[o + 4], dz = h[o + 5], l = Math.hypot(dx, dy, dz) || 1;
    return [x + c * px + s * pz, y + py, z - s * px + c * pz, (c * dx + s * dz) / l, dy / l, (-s * dx + c * dz) / l];
  }
}

// ---------------------------------------------------------------- props / veicoli / armi
const PROP_HEAD = /* glsl */`
attribute vec4 aC, iPos, iRot, iCol; uniform float uScale; varying vec3 vCol; varying float vSl; varying vec4 vI;
`;
const PROP_VERT = /* glsl */`
  vec3 lp = position.xyz*uScale*iRot.w; vec3 ln = normal.xyz; { float c=cos(iRot.y), s=sin(iRot.y); mat3 A = mat3(1.,0.,0., 0.,c,s, 0.,-s,c); c=cos(iRot.z); s=sin(iRot.z); mat3 B = mat3(c,s,0., -s,c,0., 0.,0.,1.); c=cos(iRot.x); s=sin(iRot.x); mat3 Y = mat3(c,0.,-s, 0.,1.,0., s,0.,c); mat3 R = Y*A*B; lp = R*lp; ln = R*ln; }
  #ifdef SWAY
  { float w = max(position.y*uScale-1.2, 0.); lp.xz += vec2(sin(uTime*1.3+iPos.x*2.), cos(uTime*1.1+iPos.z*1.7))*w*w*.004; }
  #endif
  P = lp + iPos.xyz; N = normalize(ln); vSl = aC.w; int s0 = int(aC.w+.5); vec3 bc = aC.rgb/255.; bc = bc*bc*(bc*.305306+.682171)+bc*.0125229;
  vCol = (s0==1||s0==10) && iCol.x>=0. ? unpackC(iCol.x)*(s0==10 ? .75+.5*h21(floor(position.xz*3.)) : 1.) : s0==2 && iCol.y>=0. ? unpackC(iCol.y) : bc; vI = vec4(iCol.z, iCol.w, iPos.w, 0.);
`;
const PROP_SURF = /* glsl */`
  int sl = int(vSl + .5); diffuseColor.rgb = vCol; float on = vI.x; vec3 E = vec3(0.);
  if (sl==1) { roughnessFactor = .34; metalnessFactor = .45; } else if (sl==3) { roughnessFactor = .08; metalnessFactor = .6; } else if (sl==6) { roughnessFactor = .38; metalnessFactor = .85; } else if (sl==10) { roughnessFactor = .9; } else roughnessFactor = .7;
  if (sl==2) E = vCol*2.6*on; else if (sl==4) E = vec3(1.,.93,.78)*4.5*on; else if (sl==5) E = vec3(1.,.06,.08)*2.6*on; else if (sl==7) E = vec3(1.,.72,.38)*2.4*on;
  else if (sl==8) { E = vec3(.12,.3,1.)*(vI.y > .5 ? 5.*step(0., sin(uTime*14.)) : .5)*on; }
  else if (sl==9) { float sc = .65+.35*sin(vWP.y*90.-uTime*7.); E = mix(vec3(.1,.85,1.), vec3(.9,.25,.8), step(.5, h21(floor(vWP.xy*vec2(7.,22.)+floor(uTime*1.5)))))*1.3*sc*on; }
  if (vI.y > .5 && sl==5) E *= .15+1.6*step(0., -sin(uTime*14.));
  totalEmissiveRadiance += E; if (dot(E,E) > 0.) diffuseColor.rgb *= .25;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72,.78,.86), uSnow*smoothstep(.55,.9,gN.y)*.8*step(vI.z,.5)); roughnessFactor *= mix(1., .6, uWet*smoothstep(.2,.8,gN.y));
  totalEmissiveRadiance += vec3(1.,.5,.3)*vI.w;
`;
export class Props {
  constructor(scene) { this.scene = scene; this.b = {}; this.statics = []; }
  async load() { const { j, b } = await loadPack('assets/props/props'); this.j = j; this.buf = b; this.geo = {}; for (const k in j) this.geo[k] = packGeometry(j[k], b, false); }
  _mk(name, cap, shadow) {
    const d = this.j[name], un = { uScale: { value: d.scale * M } }, def = /^(tree|palm)$/.test(name) ? '#define SWAY\n' : '';
    const mat = litMaterial({ vertHead: def + PROP_HEAD, vert: PROP_VERT, fragHead: 'varying vec3 vCol; varying float vSl; varying vec4 vI;', surf: PROP_SURF, uniforms: un, std: { side: /^(palm|dish)$/.test(name) ? THREE.DoubleSide : THREE.FrontSide } });
    return new Batch(this.geo[name], mat, ['iPos', 'iRot', 'iCol'], cap, { depth: depthMaterial({ vertHead: def + PROP_HEAD, vert: PROP_VERT, uniforms: un }), shadow });
  }
  dyn(name, cap = 64, shadow = true) { if (!this.b[name]) { this.b[name] = this._mk(name, cap, shadow); this.scene.add(this.b[name].mesh); } return this.b[name]; }
  begin() { for (const k in this.b) this.b[k].begin(); }
  end() { for (const k in this.b) this.b[k].end(); }
  /** iPos.w = 1 per oggetti mobili (niente neve sopra). */
  draw(name, x, y, z, yaw, o = {}) {
    this.dyn(name).push(x, y, z, 1, yaw, o.pitch || 0, o.roll || 0, o.s || 1, o.c1 === undefined ? -1 : hexN(o.c1), o.c2 === undefined ? -1 : hexN(o.c2), o.on ?? 1, o.flag || 0);
  }
  /** Oggetti fissi della città: lista [name,x,y,z,yaw,opts]. */
  setStatic(list) {
    for (const b of this.statics) { this.scene.remove(b.mesh); b.dispose(); b.mesh.material.dispose(); } this.statics = [];
    const by = new Map(); for (const e of list) { if (!by.has(e[0])) by.set(e[0], []); by.get(e[0]).push(e); }
    for (const [name, arr] of by) { const b = this._mk(name, arr.length, true); for (const [, x, y, z, yaw, o = {}] of arr) b.push(x, y, z, 0, yaw, o.pitch || 0, o.roll || 0, o.s || 1, o.c1 === undefined ? -1 : hexN(o.c1), o.c2 === undefined ? -1 : hexN(o.c2), o.on ?? 1, o.flag || 0); b.end(); this.scene.add(b.mesh); this.statics.push(b); }
  }
}
export const GUN_OF = { pistol: 'gun_pistol', persuadertron: 'gun_pistol', uzi: 'gun_smg', shotgun: 'gun_shotgun', minigun: 'gun_heavy', flamer: 'gun_heavy', longrange: 'gun_sniper', laser: 'gun_rifle', gauss: 'gun_launcher' };

