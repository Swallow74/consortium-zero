// Uniform condivisi, fabbrica dei materiali illuminati e geometrie istanziate del renderer 3D.
// Convenzione: mappa (x, y, quota) -> three (X = x, Y = quota, Z = y). 1 tile = 1 unità ≈ 2.9 m.
import * as THREE from '../../vendor/three/three.min.js';
export { THREE };

export const M = 0.345; // unità di gioco per metro
export const ZK = 0.68; // quote "z" della logica di gioco (corpo ≈ 0.9) -> unità 3D
export const CUTS = 8;

/** Uniform comuni a tutti i materiali della scena. */
export const U = {
  uTime: { value: 0 },
  uLM: { value: null }, uLMRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uLMGain: { value: 1 },
  uAO: { value: null }, uMapSize: { value: new THREE.Vector2(1, 1) },
  uCut: { value: Array.from({ length: CUTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uCutN: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  uFogCol: { value: new THREE.Color('#0a1020') }, uFog: { value: new THREE.Vector4(30, 0.02, 0.4, 0.2) }, // inizio, densità, quota, bagliore
  uWet: { value: 0 }, uRainAmt: { value: 0 }, uSnow: { value: 0 },
  uRef: { value: null }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 },
  uNight: { value: 1 }, uThunder: { value: 0 }, uEye: { value: new THREE.Vector3() },
};

export const GLSL_COMMON = /* glsl */`
uniform float uTime, uLMGain, uWet, uRainAmt, uSnow, uRefOn, uNight, uThunder; uniform sampler2D uLM, uAO, uRef; uniform vec4 uLMRect, uFog; uniform vec3 uFogCol, uEye; uniform vec2 uMapSize, uRes;
uniform vec4 uCut[${CUTS}]; uniform int uCutN; uniform mat4 uRefM;
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vno(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vno(p)*.5+vno(p*2.03+7.1)*.27+vno(p*4.1+3.3)*.15+vno(p*8.3)*.08; }
vec3 unpackC(float f){ vec3 c = vec3(floor(f/65536.), floor(mod(f,65536.)/256.), mod(f,256.))/255.; return c*c*(c*.305306+.682171)+c*.0125229; }
vec3 lmAt(vec2 xz){ return texture2D(uLM, (xz-uLMRect.xy)/uLMRect.zw).rgb; }
vec3 cityFog(vec3 col, vec3 wp){ float d = distance(wp, uEye); float f = 1.-exp(-max(0., d-uFog.x)*uFog.y); f = clamp(f + uFog.z*exp(-max(wp.y,0.)*.55)*smoothstep(uFog.x*.35, uFog.x*1.6, d)*.55, 0., .985);
  vec3 fc = uFogCol + lmAt(wp.xz)*uFog.w*exp(-max(wp.y,0.)*.35); return mix(col, fc + uThunder*vec3(.10,.12,.2), f); }
`;

const VERT_STD = (head, main) => (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n${GLSL_COMMON}\n${head}`)
    .replace('#include <beginnormal_vertex>', `vec3 P = position; vec3 N = normal;\n${main}\nvec3 objectNormal = N;`)
    .replace('#include <begin_vertex>', 'vec3 transformed = P; vWP = P; vWN = N;');
};

/**
 * Materiale standard di three con: lightmap a terra (luci illimitate), nebbia di quota, taglio degli edifici
 * davanti agli agenti e geometria calcolata in spazio mondo da `vert` (deve scrivere P e N).
 * `surf` può modificare: diffuseColor, roughnessFactor, metalnessFactor, totalEmissiveRadiance, gN (normale mondo).
 */
export function litMaterial({ vertHead = '', vert = '', fragHead = '', surf = '', uniforms = {}, cut = false, wall = false, ground = false, std = {}, post = '' }) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, fog: false, ...std });
  const all = { ...U, ...uniforms };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, all);
    VERT_STD(vertHead, vert)(sh);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n${GLSL_COMMON}\n${fragHead}`);
    if (cut) f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float dv = distance(vWP, uEye); vec2 sp = gl_FragCoord.xy / uRes.y; float k = 0.;
        for (int i = 0; i < ${CUTS}; i++) { if (i >= uCutN) break; vec4 c = uCut[i]; if (dv < c.z - .35) k = max(k, 1. - smoothstep(c.w*.55, c.w, distance(sp, c.xy))); }
        k *= smoothstep(.22, .5, vWP.y); if (k > 0.) { float b = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); if (b < k*.93) discard; } }`);
    f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 gN = normalize(vWN) * faceDirection; vec3 gBase = gN;
      ${surf}
      normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);`);
    // l'emissivo va calcolato dopo la superficie
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec2 q = vWP.xz ${wall ? '+ gBase.xz * .55' : ''}; vec3 L = lmAt(q); float fall = ${ground ? '1.' : 'exp(-max(vWP.y - .25, 0.) * .52)'};
        ${ground || wall ? `float nl = ${wall ? '.8' : '1.'};` : `float e = .45; vec3 w = vec3(.3,.6,.1); vec2 g = vec2(dot(lmAt(q+vec2(e,0.))-lmAt(q-vec2(e,0.)), w), dot(lmAt(q+vec2(0.,e))-lmAt(q-vec2(0.,e)), w)); float gl = dot(L, w)+.02; vec3 ld = normalize(vec3(g/gl*1.4, .9)).xzy; float nl = .28 + 1.05*max(dot(gN, ld), 0.);`}
        reflectedLight.indirectDiffuse += L * uLMGain * fall * nl * material.diffuseColor;
        ${ground ? '' : 'vec3 vv = normalize(uEye - vWP); float rim = pow(1. - max(dot(gN, vv), 0.), 3.); reflectedLight.indirectSpecular += L * fall * rim * (1. - material.roughness) * .5;'}
        ${ground || wall ? `vec2 mu = vWP.xz / uMapSize; float ao = texture2D(uAO, clamp(${wall ? '(vWP.xz + gBase.xz*.35) / uMapSize' : 'mu'}, 0., 1.)).r; ${wall ? 'ao = mix(ao, 1., smoothstep(0., 2.2, vWP.y));' : ''} reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .5);` : ''}
      }`);
    f = f.replace('#include <opaque_fragment>', `${post}\noutgoingLight = cityFog(outgoingLight, vWP);\n#include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `${vertHead}${vert}${fragHead}${surf}${post}${cut}${wall}${ground}`;
  return mat;
}

/** Materiale di profondità (ombre) coerente con `vert`. */
export function depthMaterial({ vertHead = '', vert = '', uniforms = {} }) {
  const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${GLSL_COMMON}\n${vertHead}`)
      .replace('#include <begin_vertex>', `vec3 P = position; vec3 N = normal;\n${vert}\nvec3 transformed = P;`);
  };
  mat.customProgramCacheKey = () => 'depth' + vertHead + vert;
  return mat;
}

/** ShaderMaterial trasparente con uniform condivisi. blend: 'add' | 'mix' (premoltiplicato). */
export function fxMaterial({ vertex, fragment, uniforms = {}, blend = 'add', depthTest = true, side = THREE.DoubleSide, offset = 0 }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...uniforms }, vertexShader: GLSL_COMMON + vertex, fragmentShader: GLSL_COMMON + fragment,
    transparent: true, depthWrite: false, depthTest, side,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: blend === 'add' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    polygonOffset: !!offset, polygonOffsetFactor: offset, polygonOffsetUnits: offset,
  });
}

/** Lotto istanziato con attributi vec4 aggiornabili ogni frame. */
export class Batch {
  constructor(geo, mat, attrs, cap, { depth = null, layer = 0, order = 0, shadow = false } = {}) {
    const g = new THREE.InstancedBufferGeometry();
    if (geo.index) g.setIndex(geo.index);
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.a = {};
    for (const n of attrs) { const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); this.a[n] = at; }
    this.names = attrs; this.cap = cap; this.n = 0; g.instanceCount = 0;
    this.geo = g;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = order;
    this.mesh.layers.set(layer);
    if (depth) this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow;
  }
  begin() { this.n = 0; }
  /** push(vec4 per ogni attributo, in ordine) come lista piatta di numeri. */
  push(...v) {
    if (this.n >= this.cap) return -1;
    const o = this.n * 4;
    for (let k = 0; k < this.names.length; k++) { const ar = this.a[this.names[k]].array; ar[o] = v[k * 4]; ar[o + 1] = v[k * 4 + 1]; ar[o + 2] = v[k * 4 + 2]; ar[o + 3] = v[k * 4 + 3]; }
    return this.n++;
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const n of this.names) { const at = this.a[n]; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * 4); at.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); }
}

export const hexN = (h) => (typeof h === 'number' ? h : parseInt(h.slice(1), 16));
export const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
export const lin = (hex) => new THREE.Color(hex);

/** Carica json+bin prodotti da tools/assets. */
export async function loadPack(base) {
  const N = { cache: 'no-cache' }; // json e bin devono essere della stessa versione
  const [j, b] = await Promise.all([fetch(base + '.json', N).then((r) => r.json()), fetch(base + '.bin', N).then((r) => r.arrayBuffer())]);
  return { j, b };
}
export function packGeometry(d, b, skinned) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(b, d.pos, d.nv * 4), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, d.nor, d.nv * 4), 4, true));
  g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(b, d.col, d.nv * 4), 4, false));
  if (skinned) { g.setAttribute('aJ', new THREE.BufferAttribute(new Uint8Array(b, d.jnt, d.nv * 4), 4, false)); g.setAttribute('aW', new THREE.BufferAttribute(new Uint8Array(b, d.wgt, d.nv * 4), 4, true)); }
  g.setIndex(new THREE.BufferAttribute(d.nv > 65535 ? new Uint32Array(b, d.idx, d.ni) : new Uint16Array(b, d.idx, d.ni), 1));
  return g;
}
