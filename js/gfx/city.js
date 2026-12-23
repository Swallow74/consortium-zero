// Costruzione della città 3D da GameMap: suolo, facciate con stanze interne, insegne, arredo e luci statiche.
import { THREE, U, M, litMaterial, hexN, lin } from './shared.js';
import { T } from '../map.js';
import { hash2, clamp, TAU } from '../util.js';

export const CURB = 0.05, WATER_Y = -0.34;
const FL = 0.62, GF = 0.8;
export const roofY = (n) => (n > 0 ? GF + (n - 0.35) * FL : 0);

// ---------------------------------------------------------------- texture
const texLoader = new THREE.TextureLoader();
let TEX = null;
export async function loadTextures(aniso = 8) {
  if (TEX) return TEX;
  const names = ['asphalt', 'pave', 'plaza', 'grass', 'concrete', 'brick'];
  const arr = await Promise.all(names.map((n) => texLoader.loadAsync(`assets/tex/${n}.webp`)));
  TEX = {};
  arr.forEach((t, i) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.premultiplyAlpha = false; t.needsUpdate = true; TEX[names[i]] = t; });
  TEX.signs = signAtlas(); TEX.ads = await adAtlas();
  return TEX;
}

const H_SIGNS = ['NEURALIS', 'KYROS', 'Bar Vesper', 'SYNTH·LAB', 'オアシス', 'HOTEL NOVA', 'RAMEN 24h', 'CHROME', 'Farmacia', 'ORBITA', 'ドリーム', 'VOLT', 'ZERO KELVIN', 'Officina 9', 'MERIDIAN', 'PIXEL', '電脳横丁', 'AURORA', 'Tabacchi', 'HELIX BIO', 'CASINÒ LUX', 'NOODLE', 'IPERIA', 'OTTICA IRIS', 'ネオン', 'BANCO 7', 'ECLISSE', 'Gelateria', 'TITAN', 'ARCADE', 'STAZIONE', 'SENTINEL', 'Trattoria', 'QUANTUM', 'サイバー', 'DEPOSITO', 'KRONOS', 'VIDEOTECA', 'MOTEL', 'ONYX'];
const V_SIGNS = ['ホテル', 'BAR', 'RAMEN', '薬局', 'KYROS', 'CLUB', 'ゲーム', 'NOVA', 'HOTEL', '居酒屋', 'VOLT', 'SUSHI', 'カラオケ', 'ZERO', 'MEDIA', '電気'];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 2048); x.textAlign = 'center'; x.textBaseline = 'middle';
  const F = ['900 62px "Arial Black", Impact, sans-serif', 'italic 700 62px Georgia, serif', '700 64px "Helvetica Neue", Arial, sans-serif', '800 58px ui-monospace, Menlo, monospace'];
  H_SIGNS.forEach((s, i) => {
    const cx = (i % 4) * 512 + 256, cy = ((i / 4) | 0) * 102.4 + 51.2;
    x.font = F[i % F.length]; x.fillStyle = '#fff'; x.strokeStyle = '#fff';
    x.save(); x.translate(cx, cy + 2); const w = x.measureText(s).width; x.scale(Math.min(1.25, 440 / w), 1);
    if (i % 3 === 1) { x.lineWidth = 3; x.strokeText(s, 0, 0); x.globalAlpha = 0.28; x.fillText(s, 0, 0); } else x.fillText(s, 0, 0);
    x.restore();
    if (i % 2 === 0) { x.lineWidth = 4; x.globalAlpha = 0.8; x.beginPath(); x.roundRect(cx - 246, cy - 43, 492, 86, 14); x.stroke(); x.globalAlpha = 1; }
  });
  V_SIGNS.forEach((s, i) => {
    const cx = i * 128 + 64, ch = [...s], step = Math.min(170, 920 / ch.length), y0 = 1536 - ((ch.length - 1) * step) / 2;
    x.font = `900 ${Math.min(104, step * 0.86)}px "Arial Black", sans-serif`; x.fillStyle = '#fff';
    ch.forEach((q, k) => x.fillText(q, cx, y0 + k * step));
    x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.roundRect(cx - 56, 1536 - Math.min(496, (ch.length * step) / 2 + 36), 112, Math.min(992, ch.length * step + 72), 16); x.stroke();
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.flipY = false; return t;
}

/** Atlante 4x2 delle pubblicità: immagini in assets/img/ads.webp, altrimenti disegnate. */
async function adAtlas() {
  try { const t = await texLoader.loadAsync('assets/img/ads.webp'); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; } catch { /* ripiego disegnato */ }
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d');
  const P = [['#ff2f7a', '#2b0a3d', 'KYROS'], ['#37e1ff', '#04283d', 'NEURALIS'], ['#ffb04d', '#3d1404', 'VOLT'], ['#7aff9a', '#06331e', 'HELIX'], ['#d28bff', '#1b0a4a', 'ORBITA'], ['#ff5a3d', '#24060a', 'TITAN'], ['#4de0ff', '#2b0a4a', 'AURORA'], ['#ffe14d', '#123a4a', 'IPERIA']];
  P.forEach(([a, b, s], i) => {
    const X = (i % 4) * 512, Y = ((i / 4) | 0) * 512, g = x.createLinearGradient(X, Y, X + 512, Y + 512); g.addColorStop(0, b); g.addColorStop(1, a);
    x.save(); x.beginPath(); x.rect(X, Y, 512, 512); x.clip(); x.fillStyle = g; x.fillRect(X, Y, 512, 512);
    x.strokeStyle = a; x.lineWidth = 3; for (let k = 0; k < 9; k++) { x.globalAlpha = 0.6 - k * 0.055; x.beginPath(); x.arc(X + 256, Y + 220, 40 + k * 26, k, k + 4.4); x.stroke(); }
    x.globalAlpha = 1; x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '900 82px "Arial Black", sans-serif'; const w = x.measureText(s).width; x.save(); x.translate(X + 256, Y + 430); x.scale(Math.min(1, 440 / w), 1); x.fillText(s, 0, 0); x.restore(); x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------- mesh builder
class Mesh4 {
  constructor() { this.p = []; this.n = []; this.f = []; this.b = []; this.i = []; }
  /** Quadrilatero p0..p3 (antiorario visto da fuori); f = coppie [u,v] per vertice, w,h; b = 4 numeri. */
  quad(P, N, uv, w, h, b) {
    const o = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(...P[k]); this.n.push(...N); this.f.push(uv[k][0], uv[k][1], w, h); this.b.push(...b); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** Parete verticale con normale (nx,nz) tra due estremi lungo la tangente (nz,0,-nx). */
  wall(x0, z0, x1, z1, y0, y1, nx, nz, b, base = true) {
    const w = Math.hypot(x1 - x0, z1 - z0), h = y1 - y0;
    this.quad([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [nx, 0, nz], [[0, 0], [w, 0], [w, h], [0, h]], w, base ? h : -h, b);
  }
  /** Scatola: pareti + tetto (codici separati). */
  box(x0, z0, x1, z1, y0, y1, bw, bt, base = false) {
    this.wall(x1, z1, x1, z0, y0, y1, 1, 0, bw, base); this.wall(x0, z0, x0, z1, y0, y1, -1, 0, bw, base);
    this.wall(x0, z1, x1, z1, y0, y1, 0, 1, bw, base); this.wall(x1, z0, x0, z0, y0, y1, 0, -1, bw, base);
    if (bt) this.top(x0, z0, x1, z1, y1, bt);
  }
  top(x0, z0, x1, z1, y, b) { this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[0, 0], [x1 - x0, 0], [x1 - x0, z1 - z0], [0, z1 - z0]], x1 - x0, z1 - z0, b); }
  geo(na = 'aF', nb = 'aB') {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute(na, new THREE.Float32BufferAttribute(this.f, 4)); g.setAttribute(nb, new THREE.Float32BufferAttribute(this.b, 4)); g.setIndex(this.i); return g;
  }
}

// ---------------------------------------------------------------- facciate
const FAC_VH = 'attribute vec4 aF, aB; varying vec4 vF; flat varying vec4 vB;';
const FAC_V = 'vF = aF; vB = aB;';
const FAC_FH = /* glsl */`
varying vec4 vF; flat varying vec4 vB; uniform sampler2D uConc, uBrick;
float box1(float x, float a, float b, float w){ return smoothstep(a-w, a+w, x)*(1.-smoothstep(b-w, b+w, x)); }
/* stanza dietro il vetro: raggio dentro una scatola. p in [0,sz], v direzione (z entra). */
vec3 room(vec2 p, vec3 sz, vec3 v, vec3 lc, float r){
  vec3 t3 = vec3((v.x>0.?sz.x-p.x:-p.x)/(abs(v.x)<1e-4?1e-4*(v.x<0.?-1.:1.):v.x), (v.y>0.?sz.y-p.y:-p.y)/(abs(v.y)<1e-4?1e-4*(v.y<0.?-1.:1.):v.y), sz.z/max(v.z,1e-3));
  float t = min(t3.x, min(t3.y, t3.z)); vec3 h = vec3(p,0.)+v*t; float d = h.z/sz.z; vec3 c;
  if (t==t3.z) { c = lc*(.55+.25*step(.5,fract(h.x/sz.x*2.+r*3.))); float s = step(h.y, sz.y*(.25+.4*h11(floor(h.x/sz.x*4.)+r*91.))); c *= 1.-s*.72; }
  else if (t==t3.y) c = v.y>0. ? lc*(.7+1.6*box1(h.x/sz.x,.3,.7,.05)*box1(d,.3,.75,.08)) : lc*.28;
  else c = lc*.46;
  return c*(1.1-.55*d);
}`;
const FAC_SURF = /* glsl */`
  int ty = int(vB.w); float sd = fract(vB.w); vec3 wallC = unpackC(vB.x), neonC = unpackC(vB.y), winC = unpackC(vB.z);
  bool isTop = ty >= 20; vec3 Tn = isTop ? vec3(1.,0.,0.) : vec3(gBase.z, 0., -gBase.x), Bn = isTop ? vec3(0.,0.,-1.) : vec3(0.,1.,0.);
  vec2 tu = isTop ? vWP.xz : vec2(vF.x + sd*9., vWP.y); vec4 tx = ty==5 ? texture2D(uBrick, tu*.55) : texture2D(uConc, tu*.42);
  vec3 tn = vec3(tx.rg*2.-1., 1.); tn.xy *= .7; wallC = wallC*1.35+.018; diffuseColor.rgb = wallC*(.45+1.1*tx.a); roughnessFactor = clamp(tx.b*1.05, .35, 1.); vec3 E = vec3(0.); float glass = 0.;
  float grime = fbm(vec2(tu.x*2.3, vWP.y*.35)+sd*20.); vec3 vv = normalize(vWP-uEye);
  if (isTop) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105,.11,.125), .55)*(.7+.6*grime); vec2 e = min(vF.xy, vF.zw-vF.xy); float ed = min(e.x,e.y); diffuseColor.rgb *= smoothstep(-.05,.35,ed)*.5+.5;
    float pud = smoothstep(.52,.62, fbm(vWP.xz*.9))*uWet; roughnessFactor = mix(roughnessFactor, .08, pud); tn.xy *= 1.-pud; diffuseColor.rgb = mix(diffuseColor.rgb*mix(1.,.6,uWet), vec3(.72,.78,.86), uSnow*.95);
    if (ty==21) { float s = box1(ed, .1, .13, .01); E += neonC*s*1.6; }
  } else if (ty==11) { E = neonC*(1.7+.25*sin(uTime*2.+sd*40.)); diffuseColor.rgb *= .2; }
  else if (ty==12) { diffuseColor.rgb = wallC*.35*(.6+.7*tx.a); roughnessFactor = .6; }
  else if (ty < 10) {
    float gf = vF.w > 0. ? ${GF.toFixed(2)} : 0., H = abs(vF.w), W = vF.z; vec3 vt = vec3(dot(vv,Tn), vv.y, dot(vv,-gBase));
    float litP = mix(.10, .46, uNight);
    if (vF.y < gf) { // piano terra: vetrine, serrande, ingressi
      float n = max(1., floor(W/.95+.5)), cw = W/n, id = floor(vF.x/cw), fx = vF.x-id*cw, r = h21(vec2(id+3., floor(sd*997.))), aw = fwidth(vF.x)*.7+.002; vec2 p = vec2(fx, vF.y);
      float fr = box1(fx, .07, cw-.07, aw)*box1(vF.y, .06, .6, aw);
      if (r < .5) { float mul = max(1.-box1(abs(fract(fx/cw*3.)-.5), -1., .47, .02), 0.); vec3 lc = mix(mix(vec3(1.,.82,.6), winC, .5), neonC, step(.33,r)*.6)*mix(.5,1.25,uNight);
        vec3 c = room(vec2(fx, vF.y), vec3(cw, .66, .8), vt, lc, r); float mann = 0.; { vec2 q = vec2(fract(fx/cw*3.)-.5, (vF.y-.1)/.4); mann = step(length(vec2(q.x*2.6, max(abs(q.y-.38)-.3,0.)*3.)), .3)*step(.5,h11(id*7.+floor(fx/cw*3.)+sd*50.)); } c = mix(c, neonC*.35, mann*.8);
        E += c*fr*(1.-mul)*.95; glass = fr*(1.-mul); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02), fr); }
      else if (r < .78) { float rib = abs(fract(vF.y*26.)-.5)*2.; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.16,.17,.19), wallC, .35)*(.5+.5*rib), fr); tn.y += (fract(vF.y*26.)-.5)*1.4*fr; roughnessFactor = mix(roughnessFactor, .42, fr);
        float g = smoothstep(.55,.6, fbm(vec2(fx*5.+r*40., vF.y*7.)))*smoothstep(.75,.45,abs(vF.y-.3)*2.); diffuseColor.rgb = mix(diffuseColor.rgb, mix(neonC, winC, step(.5,fract(fx*3.)))*.5, g*fr*.75); }
      else if (r < .9) { float dr = box1(fx, cw*.5-.17, cw*.5+.17, aw)*step(vF.y,.56); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05,.06,.08), dr); E += neonC*box1(vF.y,.575,.595,.006)*box1(fx,cw*.5-.2,cw*.5+.2,.01)*2.; roughnessFactor = mix(roughnessFactor,.3,dr); }
      float band = box1(vF.y, .64, .67, .006)*box1(fx,.05,cw-.05,.01)*step(r,.5); E += neonC*band*2.2*mix(.5,1.,uNight)*(h11(id+sd*77.)<.08 ? step(.3,vno(vec2(uTime*9.,id))) : 1.);
      diffuseColor.rgb *= mix(.45, 1., smoothstep(0.,.3,vF.y));
    } else {
      float v = vF.y-gf, HH = H-gf, nf = max(1., floor(HH/${FL.toFixed(2)}+.35)), fh = HH/nf; float cwT = ty==0?.42:ty==1?.55:ty==2?.34:ty==3?.62:ty==4?.25:ty==5?.46:.5;
      float n = max(1., floor(W/cwT+.5)), cw = W/n; vec2 id = vec2(floor(vF.x/cw), floor(v/fh)), f = vec2(vF.x-id.x*cw, v-id.y*fh); vec2 q = f/vec2(cw,fh), aw = vec2(fwidth(vF.x)/cw, fwidth(v)/fh)*.6+.004;
      vec4 R = ty==0?vec4(.2,.26,.8,.84):ty==1?vec4(.025,.32,.975,.86):ty==2?vec4(.05,.05,.95,.94):ty==3?vec4(.18,.5,.82,.82):ty==4?vec4(.22,.05,.78,.95):ty==5?vec4(.26,.22,.74,.84):vec4(.44,.12,.56,.88);
      float m = box1(q.x,R.x,R.z,aw.x)*box1(q.y,R.y,R.w,aw.y); if (ty==5) m *= 1.-smoothstep(.98,1.02, length(vec2((q.x-.5)/.26, max(q.y-.68,0.)/.17)));
      if (ty==3 && h21(id*3.1+sd*31.)<.45) m = 0.;
      float r = h21(id+floor(sd*991.)+gBase.xz*13.), r2 = h21(id*1.7+sd*311.); float fl = h11(id.y*3.+sd*53.); bool office = ty==1||ty==2||ty==4; float on = step(office ? mix(r,fl,.55) : r, litP*(office?1.05:.9));
      vec3 lc = r2<.6 ? winC : r2<.8 ? vec3(1.,.78,.5) : r2<.92 ? vec3(.75,.9,1.) : neonC; if (r2>.965) lc *= .55+.45*vno(vec2(uTime*5., r*90.));
      vec3 c = room(f, vec3(cw,fh,.6), vt, lc, r); float bl = step(.72, h11(r*71.)); c = mix(c, lc*(.42+.2*step(.5,fract(f.y*34.))), bl*step(h11(r*37.)*.7+.2, q.y));
      float day = 1.-uNight; if (ty==6) c = neonC*1.3;
      E += c*on*m*mix(.55,.92,uNight); glass = m*(1.-.35*on); diffuseColor.rgb = mix(diffuseColor.rgb, ty==2 ? wallC*.10 : vec3(.02,.025,.035), m);
      // incasso: ombra sotto l'architrave e davanzale chiaro
      float rec = box1(q.x,R.x-.05,R.z+.05,.02)*box1(q.y,R.y-.05,R.w+.07,.02)-m; diffuseColor.rgb *= 1.-.45*clamp(rec,0.,1.); E *= mix(1., smoothstep(0.,.14,(R.w-q.y)), .55*m);
      if (ty==0||ty==5) diffuseColor.rgb += wallC*.5*box1(q.y,R.y-.075,R.y-.03,.012)*box1(q.x,R.x-.06,R.z+.06,.02);
      if (ty==1) { diffuseColor.rgb *= 1.-.35*box1(q.y,.0,.04,.01); tn.y += (box1(q.y,.02,.06,.02)-box1(q.y,.22,.26,.02))*.8; }
      if (ty==3) { float rib = sin(vF.x*70.); tn.x += rib*.45*(1.-m); diffuseColor.rgb *= .88+.12*rib; }
      if (ty==4) { float fin = box1(fract(vF.x/cw+.5),.40,.60,.04); tn.x += (fract(vF.x/cw+.5)-.5)*fin*4.; diffuseColor.rgb *= 1.+fin*.7; }
      if (ty==6) { diffuseColor.rgb *= .55; roughnessFactor *= .5; float pl = max(1.-box1(fract(vF.x/1.3),.012,.988,.004), 1.-box1(fract(v/1.24),.012,.988,.004)); diffuseColor.rgb *= 1.-.7*pl; }
      float st = smoothstep(.5,.9, fbm(vec2(vF.x*4., vWP.y*.25+sd*9.)))*smoothstep(HH, 0., v)*.5; diffuseColor.rgb *= 1.-st*(1.-m)*.7;
      diffuseColor.rgb *= 1.-.55*smoothstep(.16,0.,HH-v)*(1.-m);
    }
    diffuseColor.rgb *= mix(1., .55+.75*grime, 1.-glass); tn.xy *= 1.-glass;
    if (glass > 0.) { // riflesso finto di cielo e città
      vec3 rf = reflect(vv, gBase); float sk = smoothstep(-.25,.75,rf.y); vec3 sky = mix(uFogCol*1.2, uFogCol*.45+vec3(.02,.03,.06), sk) + (1.-uNight)*vec3(.35,.42,.5)*smoothstep(-.1,.4,rf.y);
      float fre = .06+.75*pow(1.-max(dot(-vv,gBase),0.), 3.); vec3 city = lmAt(vWP.xz+gBase.xz*1.6+Tn.xz*rf.x)*.5*exp(-vWP.y*.4); E += (sky+city)*fre*glass*1.4; roughnessFactor = mix(roughnessFactor, .12, glass); }
  }
  gN = normalize(gBase + Tn*tn.x*.6 + Bn*tn.y*.6);
  totalEmissiveRadiance += E;
  diffuseColor.rgb *= mix(1., .72, uWet*.8);`;

// ---------------------------------------------------------------- suolo
const GND_VH = 'attribute vec4 aF, aB; varying vec4 vF; flat varying vec4 vB;';
const GND_FH = /* glsl */`
varying vec4 vF; flat varying vec4 vB; uniform sampler2D uAsph, uPave, uPlaza, uGrass; uniform vec3 cRoad, cPave, cPlazaA, cPlazaB, cGrass, cCurb, cLine, cQuay, cPad;
float ln(float x, float c, float w){ float a = gW; return 1.-smoothstep(w-a, w+a, abs(x-c)); }
vec4 tri(sampler2D t, vec2 p){ return texture2D(t, p); }`;
const GND_SURF = /* glsl */`
  { vec2 q = fwidth(vWP.xz); gW = min(.25, max(q.x,q.y)*.8+.002); }
  int k = int(vB.x+.5); vec2 c = fract(vWP.xz), cell = floor(vWP.xz); vec2 P2 = vWP.xz; vec4 tx; vec3 base; float bump = .7, pudK = 1.; vec3 E = vec3(0.);
  if (k==1) { tx = tri(uAsph, P2*.33); vec4 t2 = tri(uAsph, P2.yx*.093); tx.a = mix(tx.a, tx.a*t2.a*2., .6); base = cRoad; bump = .55; }
  else if (k==2||k==8) { tx = tri(uGrass, P2*.42); vec4 t2 = tri(uGrass, P2*.11+3.); base = cGrass*(.55+.9*t2.a); bump = 1.1; pudK = .25; }
  else if (k==5||k==9||k==10) { tx = tri(uPlaza, P2*.5); vec2 g = abs(fract(P2*1.)-.5); base = mod(cell.x+cell.y,2.)<.5 ? cPlazaA : cPlazaB; base *= 1.-.5*smoothstep(.485,.497,max(g.x,g.y)); bump=.35; }
  else if (k==4) { tx = tri(uPave, P2*.5); base = cPave*.35; }
  else if (k==30) { tx = tri(uPave, vec2(vF.x, vWP.y*2.)*.5); base = cCurb; }
  else if (k==31) { tx = tri(uPave, vec2(vF.x, vWP.y)*.7); base = cQuay*mix(.35,1.,smoothstep(-.4,0.,vWP.y)); }
  else { tx = tri(uPave, P2*.5); base = cPave; }
  diffuseColor.rgb = base*(.42+1.15*tx.a); roughnessFactor = clamp(tx.b, .4, 1.); vec3 tn = vec3((tx.rg*2.-1.)*bump, 0.);
  float wear = fbm(P2*1.7+9.); diffuseColor.rgb *= .72+.56*fbm(P2*.55); 
  if (k==1) { // segnaletica: bit 0-3 mezzeria N E S W, 4-7 tratteggio, attraversamento in vB.z
    int mk = int(vB.y+.5); float L = 0., Y = 0.; float worn = smoothstep(.22,.5,wear);
    if ((mk&1)!=0) Y = max(Y, ln(c.y,.03,.016)); if ((mk&2)!=0) Y = max(Y, ln(c.x,.97,.016)); if ((mk&4)!=0) Y = max(Y, ln(c.y,.97,.016)); if ((mk&8)!=0) Y = max(Y, ln(c.x,.03,.016));
    if ((mk&32)!=0) L = max(L, ln(c.x,1.,.02)*step(.5,fract(P2.y*1.+.25))); if ((mk&128)!=0) L = max(L, ln(c.x,0.,.02)*step(.5,fract(P2.y+.25))); if ((mk&64)!=0) L = max(L, ln(c.y,1.,.02)*step(.5,fract(P2.x+.25))); if ((mk&16)!=0) L = max(L, ln(c.y,0.,.02)*step(.5,fract(P2.x+.25)));
    int cw = int(vB.z+.5); if (cw==1) L = max(L, box2(fract(P2.y*4.),.22,.78)*box2(c.x,.12,.88)); if (cw==2) L = max(L, box2(fract(P2.x*4.),.22,.78)*box2(c.y,.12,.88));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.66,.72)*(.6+.5*tx.a), L*worn*.85); diffuseColor.rgb = mix(diffuseColor.rgb, cLine*(.6+.5*tx.a), Y*worn*.9);
    if (vB.w > .955) { float d = distance(c, vec2(.5)); float r = step(d,.13); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09)*(.6+.8*step(.5,fract((c.x+c.y)*18.))), r); roughnessFactor = mix(roughnessFactor,.45,r); }
    float cr = smoothstep(.018,.0, abs(fbm(P2*1.3+40.)-.5)); diffuseColor.rgb *= 1.-.35*cr;
  } else if (k==0||k==6||k==7) { float e = 0.; int mk = int(vB.y+.5); if ((mk&1)!=0) e = max(e, step(c.y,.1)); if ((mk&2)!=0) e = max(e, step(.9,c.x)); if ((mk&4)!=0) e = max(e, step(.9,c.y)); if ((mk&8)!=0) e = max(e, step(c.x,.1)); diffuseColor.rgb = mix(diffuseColor.rgb, cCurb*(.5+tx.a), e*.8);
    if (vB.z > .5) { vec2 g = fract(P2*12.)-.5; float dt = step(length(g),.3); float st = max((mk&1)!=0?step(c.y,.4)*step(.1,c.y):0., max((mk&2)!=0?step(.6,c.x)*step(c.x,.9):0., max((mk&4)!=0?step(.6,c.y)*step(c.y,.9):0., (mk&8)!=0?step(c.x,.4)*step(.1,c.x):0.))); diffuseColor.rgb = mix(diffuseColor.rgb, cLine*.4*(.5+tx.a), st*(.45+.35*dt)); } }
  else if (k==9) { vec2 pc = P2-vB.yz; float d = length(pc), a = atan(pc.y,pc.x); diffuseColor.rgb *= .55; float ring = ln(d,1.3,.04)+ln(d,1.42,.012)*step(.4,fract(a*3.8197+uTime*.4)); float hh = (box2(abs(pc.x),.3,.44)*step(abs(pc.y),.55))+step(abs(pc.x),.4)*step(abs(pc.y),.07); E += cPad*ring*1.8 + vec3(1.,.75,.2)*clamp(hh,0.,1.)*.7*tx.a;
    float seg = floor(fract(a/6.2832)*8.); E += cPad*4.*step(distance(d,1.3),.07)*step(length(vec2((fract(a/6.2832*8.)-.5)*1.02,(d-1.3))),.07)*(mod(floor(uTime*6.),8.)==seg?1.5:.2); }
  // bagnato: pozzanghere nelle conche, resto lucido
  float hgt = fbm(P2*.62+17.)+ (tx.a-.5)*.18; float pud = smoothstep(.50,.62,hgt)*pudK*uWet; if (k>=30) pud = 0.; float damp_ = uWet*mix(.55,1.,pud);
  diffuseColor.rgb *= mix(1., .52, damp_*pudK); roughnessFactor = mix(mix(roughnessFactor, roughnessFactor*.55, uWet*pudK), .05, pud); tn *= 1.-pud*.97;
  if (uRainAmt > 0. && pudK > .5) { vec2 rp = P2*7.; for (int i=0;i<2;i++) { vec2 ci = floor(rp), cf = fract(rp)-.5; float h = h21(ci+float(i)*17.), t = fract(uTime*1.3+h*7.); float d = length(cf+(h-.5)*.4); float w = sin((d-t*.5)*40.)*smoothstep(.12,0.,abs(d-t*.5))*(1.-t); tn.xy += cf/(d+.01)*w*.35*uRainAmt*(.35+pud); rp = rp*1.37+4.1; } }
  float sn = uSnow*smoothstep(.3,.6, fbm(P2*1.1+2.)+ (k==1?-.12:.18)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74,.8,.88)*(.8+.3*tx.a), sn*step(float(k),20.)); roughnessFactor = mix(roughnessFactor,.8,sn);
  gN = k>=30 ? gBase : normalize(vec3(tn.x, 1., -tn.y)); totalEmissiveRadiance += E;
  if (uRefOn > .5 && k < 30) { vec4 rp = uRefM*vec4(vWP,1.); vec2 ru = rp.xy/rp.w + gN.xz*vec2(.09,.05); float bl = mix(.010,.0012,pud); vec3 rc = vec3(0.); for (int i=0;i<6;i++) { float a = float(i)*2.4+h21(gl_FragCoord.xy)*6.28; rc += min(texture2D(uRef, ru+vec2(cos(a)*.45,sin(a)*1.6)*bl*(.4+float(i)*.35)).rgb, vec3(6.)); } rc /= 6.;
    float ct = max(dot(normalize(uEye-vWP), gN), 0.); float fr = .04+.96*pow(1.-ct, 5.); totalEmissiveRadiance += rc*uWet*pudK*(1.-sn)*mix(.10+fr*.35, .30+fr, pud); }`;

const WAT_SURF = /* glsl */`
  vec2 P2 = vWP.xz; vec2 g = vec2(0.); float a = 1., f = .55; for (int i=0;i<4;i++) { float t = uTime*(.35+.12*float(i)); vec2 d = vec2(cos(float(i)*1.9+.4), sin(float(i)*1.9+.4)); g += d*cos(dot(P2,d)*f*6.+t*2.2+vno(P2*f*1.3+t)*3.)*a*.11; f *= 1.75; a *= .72; }
  if (uRainAmt > 0.) g += (vec2(vno(P2*22.+uTime*6.), vno(P2*22.-uTime*6.+9.))-.5)*.16*uRainAmt;
  gN = normalize(vec3(g.x,1.,g.y)); vec3 vv = normalize(uEye-vWP); float fr = .03+.97*pow(1.-max(dot(vv,gN),0.),4.);
  diffuseColor.rgb = cWat*.35; roughnessFactor = .12; metalnessFactor = 0.; vec3 sky = uFogCol*1.1;
  vec3 rc = sky; if (uRefOn > .5) { vec4 rp = uRefM*vec4(vWP,1.); rc = min(texture2D(uRef, rp.xy/rp.w+gN.xz*.16).rgb, vec3(5.)); }
  totalEmissiveRadiance += rc*mix(.30,1.2,fr) + cWat*(.05+.10*smoothstep(-.05,.35,g.x+g.y)) + lmAt(P2+gN.xz*1.5)*.22;`;

// ---------------------------------------------------------------- insegne
const SGN_VH = 'attribute vec4 aF, aB; varying vec4 vF; flat varying vec4 vB;';
const SGN_FH = 'varying vec4 vF; flat varying vec4 vB; uniform sampler2D uSigns, uAds;';
const SGN_SURF = /* glsl */`
  vec3 nc = unpackC(vB.x); int md = int(vB.y+.5); float sd = vB.w; vec2 uv = vF.xy; float gain = mix(.55,1.,uNight); diffuseColor.rgb = vec3(.02,.022,.03); roughnessFactor = .35; vec3 E = vec3(0.);
  if (md==2) { diffuseColor.rgb = vec3(.05,.055,.065); }
  else if (md==1) { float t = uTime*.11+sd*8.; float i0 = mod(floor(t)+floor(sd*8.),8.), i1 = mod(i0+1.,8.); float w = smoothstep(.9,1.,fract(t)); float gl = step(.985,vno(vec2(uTime*3.,sd*9.)))*.03; vec2 q = vec2(uv.x+(h11(floor(uv.y*24.)+floor(uTime*20.))-.5)*gl*4., uv.y); q = clamp(q,.004,.996);
    vec3 a = texture2D(uAds,(vec2(mod(i0,4.),floor(i0/4.))+q)/vec2(4.,2.)).rgb, b = texture2D(uAds,(vec2(mod(i1,4.),floor(i1/4.))+q)/vec2(4.,2.)).rgb; float wp = step(h11(floor(q.x*14.)+sd),w); vec3 c = mix(a,b,wp); float px = fwidth(uv.x)*60.; vec2 g = abs(fract(uv*vec2(110.,110.))-.5); c *= mix(1.-.5*smoothstep(.3,.5,max(g.x,g.y)), .8, clamp(px*1.5,0.,1.)); c *= .9+.1*sin(uv.y*9.-uTime*3.); E = c*1.25*gain; }
  else { float m = texture2D(uSigns, uv).r; float bl = texture2D(uSigns, uv, 4.5).r; float fk = h11(sd*83.)<.14 ? (.35+.65*step(.32, vno(vec2(uTime*8.,sd*50.)))) : .94+.06*sin(uTime*3.+sd*60.); E = (nc*m*3.4 + mix(nc,vec3(1.),.5)*m*m*.8 + nc*bl*.5)*fk*gain; }
  totalEmissiveRadiance += E;`;

/** Mondo statico della missione. */
export class City {
  constructor(scene, props) { this.scene = scene; this.props = props; this.group = new THREE.Group(); scene.add(this.group); this.mats = {}; }

  dispose() { for (const m of [...this.group.children]) { this.group.remove(m); m.geometry.dispose(); } }

  _materials(th) {
    const c = (h, k = 1.5, b = 0.022) => { const q = lin(h); return { value: q.setRGB(q.r * k + b, q.g * k + b, q.b * k + b * 1.1) }; }; // solleva i neri: l'asfalto non è mai nero
    for (const k in this.mats) this.mats[k].dispose();
    const gu = { uAsph: { value: TEX.asphalt }, uPave: { value: TEX.pave }, uPlaza: { value: TEX.plaza }, uGrass: { value: TEX.grass }, cRoad: c(th.road), cPave: c(th.pave), cPlazaA: c(th.plaza[0]), cPlazaB: c(th.plaza[1]), cGrass: c(th.grass), cCurb: c(th.curb), cLine: c(th.laneCenter, 0.8, 0), cQuay: c(th.quay[1]), cPad: c('#37d5ff', 1, 0) };
    this.mats = {
      ground: litMaterial({ vertHead: GND_VH, vert: 'vF = aF; vB = aB;', fragHead: 'float gW = .01;\nfloat box2(float x,float a,float b){ float w = gW; return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }\n' + GND_FH, surf: GND_SURF, uniforms: gu, ground: true }),
      water: litMaterial({ fragHead: 'uniform vec3 cWat;', surf: WAT_SURF, uniforms: { cWat: c(th.water[0], 1.6, 0.012) }, ground: true }),
      facade: litMaterial({ vertHead: FAC_VH, vert: FAC_V, fragHead: FAC_FH, surf: FAC_SURF, uniforms: { uConc: { value: TEX.concrete }, uBrick: { value: TEX.brick } }, cut: true, wall: true }),
      sign: litMaterial({ vertHead: SGN_VH, vert: 'vF = aF; vB = aB;', fragHead: SGN_FH, surf: SGN_SURF, uniforms: { uSigns: { value: TEX.signs }, uAds: { value: TEX.ads } }, cut: true, std: { side: THREE.DoubleSide } }),
    };
  }

  build(game, th, night) {
    this.dispose(); this._materials(th);
    this.m = game.map; this.th = th; this.night = night;
    this.lights = []; this.statics = []; this.gates = []; this.pads = []; this.cones = []; this.steam = []; this.blink = []; this.crossings = []; this.tl = []; this.benches = [];
    this.sg = new Mesh4(); this.fc = new Mesh4();
    this._pads(); this._ground(); this._buildings(); this._furniture(); this._skyline();
    const add = (geo, mat, cast, recv = true) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = recv; o.matrixAutoUpdate = false; this.group.add(o); return o; };
    add(this.fc.geo(), this.mats.facade, true); if (this.sg.i.length) add(this.sg.geo(), this.mats.sign, false);
    if (this.sk.i.length) { const s = add(this.sk.geo(), this.mats.facade, false, false); this.skyMesh = s; }
    this.props.setStatic(this.statics);
    this._maps();
  }
  groundY(x, y) { const k = this.m.k(Math.floor(x), Math.floor(y)); return k === T.ROAD ? 0 : k === T.WATER ? WATER_Y : CURB; }

  _pads() {
    const m = this.m;
    for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
      let all = true; for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (m.k(x + dx, y + dy) !== T.PAD) { all = false; break; }
      if (all) { this.pads.push({ x: x + 0.5, y: y + 0.5 }); this.lights.push({ x: x + 0.5, y: y + 0.5, r: 3, c: '#37d5ff', i: 0.5 }); }
    }
  }
  _roadMask(x, y) {
    const m = this.m, d = m.rdAt(x, y); let mask = 0;
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], i) => {
      if (!m.isRoad(x + dx, y + dy)) return; const nd = m.rdAt(x + dx, y + dy);
      if (d >= 1 && d <= 4 && nd >= 1 && nd <= 4) { if (((d === 1 && nd === 2) || (d === 2 && nd === 1) || (d === 3 && nd === 4) || (d === 4 && nd === 3))) mask |= 1 << i; else if (nd === d && (((d <= 2) && (i === 0 || i === 2)) || (d > 2 && (i === 1 || i === 3)))) mask |= 16 << i; }
    });
    return mask;
  }
  _ground() {
    const m = this.m, g = new Mesh4(), N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    this.cross = new Uint8Array(m.w * m.h);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { // strisce: carreggiata che entra o esce da un incrocio
      const d = m.rdAt(x, y); if (!(d >= 1 && d <= 4)) continue; const h = d <= 2 ? [1, 0] : [0, 1];
      if (m.rdAt(x + h[0], y + h[1]) === 5 || m.rdAt(x - h[0], y - h[1]) === 5) { this.cross[y * m.w + x] = d <= 2 ? 1 : 2; this.crossings.push([x, y, d <= 2 ? 1 : 2]); }
    }
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const k = m.kind[y * m.w + x]; if (k === T.WATER) continue;
      const Y = k === T.ROAD ? 0 : CURB; let b = [k, 0, 0, hash2(x, y, 61)];
      if (k === T.ROAD) b = [k, this._roadMask(x, y), this.cross[y * m.w + x], hash2(x, y, 61)];
      else if (k === T.PAVE || k === T.GATE || k === T.FENCE) { let e = 0, cr = 0; N4.forEach(([dx, dy], i) => { if (m.isRoad(x + dx, y + dy)) { e |= 1 << i; const c = this.cross[(y + dy) * m.w + x + dx]; if ((c === 1 && dy) || (c === 2 && dx)) cr = 1; } }); b[1] = e; b[2] = cr; } else if (k === T.PAD) { let best = this.pads[0], bd = 1e9; for (const p of this.pads) { const d = (p.x - x - 0.5) ** 2 + (p.y - y - 0.5) ** 2; if (d < bd) { bd = d; best = p; } } b[1] = best ? best.x : x; b[2] = best ? best.y : y; }
      g.top(x, y, x + 1, y + 1, Y, b);
      const side = (kk, y0, y1) => N4.forEach(([dx, dy]) => {
        const nk = m.k(x + dx, y + dy); if (kk === 30 ? nk !== T.ROAD : nk !== T.WATER) return; const bb = [kk, 0, 0, 0];
        if (dx > 0) g.wall(x + 1, y + 1, x + 1, y, y0, y1, 1, 0, bb); else if (dx < 0) g.wall(x, y, x, y + 1, y0, y1, -1, 0, bb); else if (dy > 0) g.wall(x, y + 1, x + 1, y + 1, y0, y1, 0, 1, bb); else g.wall(x + 1, y, x, y, y0, y1, 0, -1, bb);
      });
      if (Y > 0) side(30, 0, CURB); side(31, -1, Y);
    }
    const gm = new THREE.Mesh(g.geo(), this.mats.ground); gm.receiveShadow = true; gm.matrixAutoUpdate = false; gm.layers.set(1); this.group.add(gm); // layer 1: escluso dal riflesso
    const wg = new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2).translate(m.w / 2, WATER_Y, m.h / 2);
    const w = new THREE.Mesh(wg, this.mats.water); w.receiveShadow = true; w.matrixAutoUpdate = false; w.layers.set(1); this.group.add(w);
  }

  // ---------------------------------------------------------------- edifici
  _lots() {
    const m = this.m, used = new Uint8Array(m.w * m.h), lots = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x; if (m.kind[i] !== T.BLDG || used[i]) continue;
      const L = m.bh[i], ok = (a, b) => m.inb(a, b) && m.kind[b * m.w + a] === T.BLDG && !used[b * m.w + a] && m.bh[b * m.w + a] === L;
      const mx = 3 + Math.floor(hash2(x, y, 21) * 4), my = 3 + Math.floor(hash2(x, y, 22) * 4); let w = 1, h = 1;
      while (w < mx && ok(x + w, y)) w++;
      grow: while (h < my) { for (let q = 0; q < w; q++) if (!ok(x + q, y + h)) break grow; h++; }
      // evita fettine: assorbe un residuo di una sola fila
      if (w > 2 && ok(x + w, y) && !ok(x + w + 1, y)) { let all = true; for (let q = 0; q < h; q++) if (!ok(x + w, y + q)) all = false; if (all) w++; }
      if (h > 2) { let all = true, more = false; for (let q = 0; q < w; q++) { if (!ok(x + q, y + h)) all = false; if (ok(x + q, y + h + 1)) more = true; } if (all && !more) h++; }
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) used[(y + b) * m.w + x + a] = 1;
      lots.push({ x, y, w, h, L, id: lots.length });
    }
    return lots;
  }
  _sty(i) { const a = this.th.styles; return a[i % a.length]; }

  _buildings() {
    const m = this.m, F = this.fc; this.lots = this._lots(); this.roof = new Float32Array(m.w * m.h);
    for (const l of this.lots) {
      const { x, y, w, h, L } = l, r = (k) => hash2(x * 3 + 1, y * 5 + 2, k), si = Math.floor(hash2(x, y, 77) * 7), st = this._sty((m.style[y * m.w + x] + (r(1) < 0.55 ? 0 : si)) % 7), stI = r(1) < 0.55 ? m.style[y * m.w + x] : (m.style[y * m.w + x] + si) % 7;
      const seed = 0.02 + r(2) * 0.95, wallC = hexN(tint(st.wall, 0.8 + r(3) * 0.5)), neon = hexN(st.neon), win = hexN(st.win[Math.floor(r(4) * st.win.length)]);
      const code = (t) => [wallC, neon, win, t + seed], H = roofY(L) + (r(5) - 0.5) * 0.34 * (L > 1 ? 1 : 0.3), i0 = 0.035, x0 = x + i0, z0 = y + i0, x1 = x + w - i0, z1 = y + h - i0, area = w * h, mn = Math.min(w, h);
      l.H = H; l.neon = st.neon; const ty = L >= 5 && r(6) < 0.35 ? 2 : stI;
      // corpo principale, con torre arretrata per i palazzi alti
      let top = H; const set = L >= 5 && mn >= 3; const h1 = set ? Math.min(H, GF + FL * Math.max(2, Math.round((L - 0.35) * (0.4 + r(7) * 0.25)))) : H;
      F.box(x0, z0, x1, z1, 0, h1, code(ty), code(L >= 4 && r(8) < 0.3 ? 21 : 20), true);
      const rim = (a0, b0, a1, b1, Y, t = 0.055, hh = 0.09) => { const c = code(12); F.box(a0 - 0.02, b0 - 0.02, a1 + 0.02, b0 + t, Y - 0.03, Y + hh, c, c); F.box(a0 - 0.02, b1 - t, a1 + 0.02, b1 + 0.02, Y - 0.03, Y + hh, c, c); F.box(a0 - 0.02, b0 + t, a0 + t, b1 - t, Y - 0.03, Y + hh, c, c); F.box(a1 - t, b0 + t, a1 + 0.02, b1 - t, Y - 0.03, Y + hh, c, c); };
      rim(x0, z0, x1, z1, h1);
      let rx0 = x0, rz0 = z0, rx1 = x1, rz1 = z1, ry = h1;
      if (set) {
        const e = 0.42 + r(9) * 0.35, a0 = x0 + e, b0 = z0 + e, a1 = x1 - e, b1 = z1 - e; F.box(a0, b0, a1, b1, h1, H, code(r(10) < 0.5 ? ty : 4), code(21)); rim(a0, b0, a1, b1, H); rx0 = a0; rz0 = b0; rx1 = a1; rz1 = b1; ry = H;
        if (L >= 7 && a1 - a0 > 1.7 && b1 - b0 > 1.7) { const c0 = 0.4, H2 = H + 0.5 + r(11) * 0.9; F.box(a0 + c0, b0 + c0, a1 - c0, b1 - c0, H, H2, code(6), code(21)); rim(a0 + c0, b0 + c0, a1 - c0, b1 - c0, H2, 0.04, 0.05); rx0 = a0 + c0; rz0 = b0 + c0; rx1 = a1 - c0; rz1 = b1 - c0; ry = H2; top = H2; }
        // costole luminose agli spigoli
        if (r(12) < 0.6) for (const [cx, cz] of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) F.box(cx - 0.018, cz - 0.018, cx + 0.018, cz + 0.018, h1, H + 0.04, code(11), code(11));
      }
      l.top = top;
      for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) this.roof[(y + b) * m.w + x + a] = top;
      // marcapiano sopra le vetrine e pensiline
      if (L >= 2) { const c = code(12), o = 0.03; F.box(x0 - o, z0 - o, x1 + o, z1 + o, GF - 0.05, GF + 0.015, c, c); }
      this._sidesDecor(l, st, code, h1, r);
      this._roofDecor(l, st, rx0, rz0, rx1, rz1, ry, r, area);
    }
  }

  _sidesDecor(l, st, code, H, r) {
    const m = this.m, S = this.sg, F = this.fc, { x, y, w, h, L } = l, neon = st.neon;
    const sides = [[1, 0, h], [-1, 0, h], [0, 1, w], [0, -1, w]];
    sides.forEach(([dx, dy, len], si) => {
      const at = (t) => (dx > 0 ? [x + w, y + h - t] : dx < 0 ? [x, y + t] : dy > 0 ? [x + t, y + h] : [x + w - t, y]); // punto lungo la parete, verso tangente
      const open = []; for (let k = 0; k < len; k++) { const [px, pz] = at(k + 0.5); const cx = Math.floor(px + dx * 0.5), cy = Math.floor(pz + dy * 0.5); open.push(m.k(cx, cy)); }
      const free = (k) => open[k] !== undefined && open[k] !== T.BLDG && open[k] !== T.WATER;
      for (let k = 0; k < len; k++) {
        if (!free(k)) continue; const R = (q) => hash2(x * 7 + k * 3 + dx * 5, y * 11 + dy * 7 + k, q), street = open[k] === T.PAVE || open[k] === T.PLAZA || open[k] === 10;
        const [px, pz] = at(k + 0.5); const col = R(1) < 0.6 ? neon : ['#ff2f7a', '#37e1ff', '#ffb04d', '#7a5cff', '#3dffa0', '#ff5a3d'][Math.floor(R(2) * 6)];
        if (street && R(3) < 0.30) { // insegna orizzontale
          const wd = Math.min(0.92, 0.6 + R(4) * 0.4), hh = wd * 0.2, Y = GF + 0.03 + hh / 2, id = Math.floor(R(5) * H_SIGNS.length), u0 = (id % 4) / 4, v0 = ((id / 4) | 0) * 0.05;
          this._panel(px, pz, dx, dy, Y, wd, hh, 0.045, [u0, v0, u0 + 0.25, v0 + 0.05], [hexN(col), 0, 0, R(6)]); this.lights.push({ x: px + dx * 0.55, y: pz + dy * 0.55, r: 1.9, c: col, i: 0.75 });
        } else if (street && L >= 3 && R(7) < 0.20) { // insegna verticale a bandiera
          const id = Math.floor(R(8) * V_SIGNS.length), hh = Math.min(H - GF - 0.15, 1.25 + R(9) * 0.7), n = [...V_SIGNS[id]].length, asp = Math.min(992, n * Math.min(170, 920 / n) + 72) / 1024;
          this._blade(px, pz, dx, dy, GF + 0.12, hh, 0.27, [id / 16, 0.75 - asp / 4, (id + 1) / 16, 0.75 + asp / 4], [hexN(col), 0, 0, R(6)]); this.lights.push({ x: px + dx * 0.5, y: pz + dy * 0.5, r: 2.3, c: col, i: 0.7 });
        } else if (street && R(10) < 0.22 && L >= 2) { const c = code(12); const a0 = Math.min(px + dy * 0.42, px - dy * 0.42), z0 = Math.min(pz + dx * 0.42, pz - dx * 0.42); // pensilina
          F.box(dx ? Math.min(px, px + dx * 0.3) : a0, dy ? Math.min(pz, pz + dy * 0.3) : z0, dx ? Math.max(px, px + dx * 0.3) : a0 + 0.84, dy ? Math.max(pz, pz + dy * 0.3) : z0 + 0.84, 0.7, 0.735, c, c); }
        else if (L >= 2 && R(11) < 0.28) { const hy = GF + 0.18 + Math.floor(R(12) * Math.max(1, L - 1)) * FL; if (hy < H - 0.3) this.statics.push(['hvac', px + dx * 0.06, hy, pz + dy * 0.06, dx ? Math.PI / 2 : 0, { s: 0.36 }]); }
        if (street && R(20) < 0.035) this.steam.push([px + dx * 0.25, pz + dy * 0.25]);
      }
      // maxischermo su pareti ampie e alte
      const run = open.every((_, k) => free(k)); if (run && len >= 3 && L >= 4 && r(30 + si) < 0.5) {
        const s = Math.min(len - 0.8, H - GF - 0.7, 2.5); if (s > 1) { const [px, pz] = at(len / 2), Y = GF + 0.35 + s / 2; this._panel(px, pz, dx, dy, Y, s, s, 0.06, [0, 0, 1, 1], [0, 1, 0, r(40 + si)]); this.lights.push({ x: px + dx * 1.3, y: pz + dy * 1.3, r: 3.2, c: ['#c04dff', '#37c8ff', '#ff7a4d'][Math.floor(r(44 + si) * 3)], i: 0.6 }); }
      }
      // filo di neon sulla gronda
      if (run && L >= 3 && r(50 + si) < 0.3) { const [ax, az] = at(0.06), [bx, bz] = at(len - 0.06), o = 0.035, Y = H - 0.09; const X0 = Math.min(ax, bx), X1 = Math.max(ax, bx), Z0 = Math.min(az, bz), Z1 = Math.max(az, bz); F.box(X0 - (dx ? o : 0), Z0 - (dy ? o : 0), X1 + (dx ? o : 0), Z1 + (dy ? o : 0), Y, Y + 0.022, code(11), code(11)); }
    });
  }
  /** Pannello parallelo alla parete. uv = [u0,v0,u1,v1] con v verso il basso. */
  _panel(px, pz, dx, dy, Y, w, h, off, uv, b) {
    const tx = dy, tz = -dx, q = (s, v, o) => [px + tx * s * w / 2 + dx * o, Y + v * h / 2, pz + tz * s * w / 2 + dy * o];
    this.sg.quad([q(-1, -1, off), q(1, -1, off), q(1, 1, off), q(-1, 1, off)], [dx, 0, dy], [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]], w, h, b);
    const e = [hexN('#202430'), 2, 0, 0], k = 1.03; const Q = (s, v, o) => [px + tx * s * k * w / 2 + dx * o, Y + v * k * h / 2, pz + tz * s * k * w / 2 + dy * o];
    for (const v of [-1, 1]) this.sg.quad([Q(-1, v, 0), Q(1, v, 0), Q(1, v, off), Q(-1, v, off)], [0, v, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], 1, 1, e);
    for (const s of [-1, 1]) this.sg.quad([Q(s, -1, 0), Q(s, -1, off), Q(s, 1, off), Q(s, 1, 0)], [tx * s, 0, tz * s], [[0, 0], [1, 0], [1, 1], [0, 1]], 1, 1, e);
  }
  _blade(px, pz, dx, dy, y0, h, w, uv, b) {
    const tx = dy, tz = -dx;
    for (const s of [1, -1]) { const o = 0.022 * s, a = 0.05, c = 0.05 + w, P = (d, y) => [px + dx * d + tx * o, y, pz + dy * d + tz * o]; const L = s > 0 ? c : a, R = s > 0 ? a : c;
      this.sg.quad([P(L, y0), P(R, y0), P(R, y0 + h), P(L, y0 + h)], [tx * s, 0, tz * s], [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]], w, h, b); }
    const c = [0, 2, 0, 0]; this.sg.quad([[px + dx * (0.05 + w) + tx * 0.022, y0, pz + dy * (0.05 + w) + tz * 0.022], [px + dx * (0.05 + w) - tx * 0.022, y0, pz + dy * (0.05 + w) - tz * 0.022], [px + dx * (0.05 + w) - tx * 0.022, y0 + h, pz + dy * (0.05 + w) - tz * 0.022], [px + dx * (0.05 + w) + tx * 0.022, y0 + h, pz + dy * (0.05 + w) + tz * 0.022]], [dx, 0, dy], [[0, 0], [1, 0], [1, 1], [0, 1]], 1, 1, c);
  }
  _roofDecor(l, st, x0, z0, x1, z1, Y, r, area) {
    const w = x1 - x0, d = z1 - z0; if (w < 0.7 || d < 0.7) { if (l.L >= 6) this.statics.push(['antenna', (x0 + x1) / 2, Y, (z0 + z1) / 2, 0, {}]); return; }
    const n = Math.min(7, 1 + Math.floor(w * d * 0.45)), put = [];
    for (let i = 0; i < n * 3 && put.length < n; i++) {
      const px = x0 + 0.35 + r(100 + i) * (w - 0.7), pz = z0 + 0.35 + r(130 + i) * (d - 0.7); if (put.some(([a, b]) => Math.hypot(a - px, b - pz) < 0.72)) continue; put.push([px, pz]);
      const k = r(160 + i), nm = k < 0.34 ? 'hvac' : k < 0.5 ? 'pipes' : k < 0.62 ? 'dish' : k < 0.74 ? 'skylight' : k < 0.86 ? 'tank' : 'antenna'; if (nm === 'tank' && l.L > 5) continue;
      this.statics.push([nm, px, Y, pz, Math.floor(r(190 + i) * 4) * Math.PI / 2, { s: nm === 'antenna' ? 0.8 : 0.9 }]);
    }
    if (l.L >= 6) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.statics.push(['antenna', cx, Y, cz, 0, { s: 1.3 }]); this.blink.push([cx, Y + 5.75 * M * 1.3, cz]); }
    // cartellone sul tetto
    if (l.L >= 2 && l.L <= 5 && area >= 6 && r(70) < 0.35) {
      const f = r(71) < 0.5, s = Math.min(1.7, (f ? w : d) - 0.3), px = f ? (x0 + x1) / 2 : x1 - 0.12, pz = f ? z1 - 0.12 : (z0 + z1) / 2; if (s > 0.9) { this._panel(px, pz, f ? 0 : 1, f ? 1 : 0, Y + 0.25 + s * 0.4, s, s * 0.8, 0.07, [0, 0.1, 1, 0.9], [0, 1, 0, r(72)]); this._panel(px, pz, f ? 0 : -1, f ? -1 : 0, Y + 0.25 + s * 0.4, s, s * 0.8, 0.01, [0, 0, 1, 1], [0, 2, 0, 0]);
        for (const q of [-0.35, 0.35]) this.fc.box(px + (f ? q * s : -0.05) - 0.015, pz + (f ? -0.05 : q * s) - 0.015, px + (f ? q * s : -0.05) + 0.015, pz + (f ? -0.05 : q * s) + 0.015, Y, Y + 0.3, [hexN('#333a48'), 0, 0, 12.5], null); }
    }
  }

  // ---------------------------------------------------------------- arredo
  _furniture() {
    const m = this.m, st = this.statics, th = this.th, N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]], warm = th.name === 'tossico' ? '#c8ffb0' : th.name === 'artico' ? '#dff0ff' : '#ffc98a';
    const yaw = (dx, dy) => Math.atan2(dx, dy); // porta +Z verso (dx,dy)
    const leaf = th.tree, palm = th.name === 'deserto' || th.name === 'tramonto';
    this.lamps = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const k = m.kind[y * m.w + x], R = (q) => hash2(x, y, q + 300), cx = x + 0.5, cy = y + 0.5;
      if (k === T.TREE) { const p = palm && R(1) < 0.65; st.push([p ? 'palm' : 'tree', cx + (R(2) - 0.5) * 0.2, CURB, cy + (R(3) - 0.5) * 0.2, R(4) * TAU, { s: 0.8 + R(5) * 0.45, c1: leaf[Math.floor(R(6) * leaf.length)] }]); continue; }
      if (k === T.FENCE) { const h = [m.k(x - 1, y), m.k(x + 1, y)].some((q) => q === T.FENCE || q === T.GATE || q === T.BLDG), v = [m.k(x, y - 1), m.k(x, y + 1)].some((q) => q === T.FENCE || q === T.GATE || q === T.BLDG); if (h || !v) st.push(['fence', cx, CURB, cy, 0, {}]); if (v) st.push(['fence', cx, CURB, cy, Math.PI / 2, {}]); continue; }
      if (k === T.GATE) { const h = [m.k(x - 1, y), m.k(x + 1, y)].some((q) => q === T.FENCE || q === T.BLDG || q === T.GATE); this.gates.push({ i: y * m.w + x, x: cx, y: cy, yaw: h ? 0 : Math.PI / 2, a: 0 }); continue; }
      if (k === 10) { this._solidProp(x, y, R, leaf); continue; }
      const roads = N4.filter(([dx, dy]) => m.isRoad(x + dx, y + dy)), walls = N4.filter(([dx, dy]) => m.k(x + dx, y + dy) === T.BLDG);
      if (k === T.PAVE && roads.length === 1) {
        const [dx, dy] = roads[0], cr = this.cross[(y + dy) * m.w + x + dx], along = dx ? y : x; // lampioni a passo regolare sul cordolo
        if (cr && !m.isRoad(x + dy, y + dx) && (m.rdAt(x + dx + dy, y + dy + dx) === 5 || m.rdAt(x + dx - dy, y + dy - dx) === 5)) { if (R(9) < 0.75) { st.push(['tlight', cx + dx * 0.36, CURB, cy + dy * 0.36, yaw(dx, dy), { on: 0.06 }]); this.tl.push({ x: cx + dx * 0.36, y: cy + dy * 0.36, ox: dx * 0.12, oy: dy * 0.12, a: cr === 1 ? 0 : 1 }); } }
        else if ((along + (dx + dy > 0 ? 0 : 2)) % 5 === 0) { const lx = cx + dx * 0.36, ly = cy + dy * 0.36; st.push(['lamp', lx, CURB, ly, yaw(dx, dy), {}]); this.lamps.push({ x: lx, y: ly }); const hx = lx + dx * 0.36, hy = ly + dy * 0.36; this.lights.push({ x: hx, y: hy, r: 3.5, c: warm, i: 1.15, f: R(10) < 0.07 ? 1 : 0 }); this.cones.push([hx, 1.72, hy, warm]); }
        else if (R(11) < 0.09) st.push(['bollard', cx + dx * 0.4, CURB, cy + dy * 0.4, 0, {}]);
        else if (R(12) < 0.05) st.push(['hydrant', cx + dx * 0.36, CURB, cy + dy * 0.36, 0, {}]);
      } else if ((k === T.PLAZA || k === T.PAVE || k === T.GRASS) && !roads.length && !walls.length && x % 4 === 1 && y % 4 === 2) { st.push(['lamp2', cx, CURB, cy, 0, {}]); this.lights.push({ x: cx, y: cy, r: 2.7, c: warm, i: 0.8 }); this.lamps.push({ x: cx, y: cy }); }
      if ((k === T.PAVE || k === T.PLAZA) && walls.length && R(13) < 0.34) {
        const [dx, dy] = walls[0], q = R(14), px = cx + dx * 0.33, py = cy + dy * 0.33, a = yaw(-dx, -dy);
        if (q < 0.26) { st.push(['vending', px, CURB, py, a, { c1: ['#c02040', '#2050c0', '#20a080', '#d08020'][Math.floor(R(15) * 4)] }]); this.lights.push({ x: cx - dx * 0.1, y: cy - dy * 0.1, r: 1.3, c: '#4de0ff', i: 0.6 }); }
        else if (q < 0.5) st.push(['trash', px, CURB, py, a, {}]);
        else if (q < 0.64) st.push(['dumpster', px, CURB, py, a, { s: 0.8, c1: R(16) < 0.5 ? '#2c5a48' : '#3a4a6a' }]);
        else if (q < 0.86) this._bench(px, py, a); else st.push(['crate', px, CURB, py, a + 0.2, { s: 0.55, c1: '#5a6472' }]);
      }
    }
  }
  _bench(x, y, a) { this.statics.push(['bench', x, CURB, y, a, {}]); (this.benches ||= []).push({ x, y, a }); }
  /** Tile "arredo" (10): blocca il passo ma non la linea di tiro. */
  _solidProp(x, y, R, leaf) {
    const st = this.statics, cx = x + 0.5, cy = y + 0.5, q = R(1), m = this.m, L = m.deco?.[y * m.w + x], a = Math.floor(R(2) * 4) * Math.PI / 2;
    const nm = L || (q < 0.4 ? 'planter' : q < 0.62 ? 'stall' : q < 0.78 ? 'kiosk' : q < 0.9 ? 'barrier' : 'crate');
    if (nm === 'planter') st.push(['planter', cx, CURB, cy, a, { s: 1.25, c1: leaf[Math.floor(R(3) * leaf.length)] }]);
    else if (nm === 'stall') { st.push(['stall', cx, CURB, cy, a, { s: 0.92, c1: ['#a03030', '#2a6a8a', '#a07020', '#5a2a7a'][Math.floor(R(4) * 4)], c2: ['#ff5a3d', '#4de0ff', '#ffb04d', '#ff4fd8'][Math.floor(R(4) * 4)] }]); this.lights.push({ x: cx + Math.sin(a) * 0.5, y: cy + Math.cos(a) * 0.5, r: 2.2, c: '#ffb060', i: 1 }); this.steam.push([cx, cy]); }
    else if (nm === 'kiosk') { st.push(['kiosk', cx, CURB, cy, a, { s: 1, c1: '#3a4a66' }]); this.lights.push({ x: cx, y: cy, r: 2.4, c: '#4de0ff', i: 0.8 }); }
    else if (nm === 'crate') { st.push(['crate', cx - 0.15, CURB, cy, a + 0.1, { c1: '#6a5a3a', s: 1.2 }]); st.push(['crate', cx + 0.24, CURB, cy + 0.2, a + 0.5, { c1: '#4a5a6a', s: 0.8 }]); st.push(['crate', cx - 0.12, CURB + 0.95 * M * 1.2, cy, a + 0.4, { c1: '#5a6472', s: 0.9 }]); }
    else if (nm === 'terminal' || nm === 'reactor') { st.push([nm, cx, CURB, cy, a, { s: nm === 'reactor' ? 0.95 : 1.1 }]); this.lights.push({ x: cx, y: cy, r: 2.2, c: '#37e1ff', i: 1 }); }
    else st.push([nm, cx, CURB, cy, a, {}]);
  }

  /** Megalopoli lontana oltre l'acqua. */
  _skyline() {
    const m = this.m, F = (this.sk = new Mesh4()), R = Math.max(m.w, m.h), cx = m.w / 2, cz = m.h / 2;
    for (let ring = 0; ring < 3; ring++) { const n = 56 + ring * 14; for (let i = 0; i < n; i++) {
      const q = (k) => hash2(i + 7, ring * 31 + 5, k), a = ((i + q(1) * 0.7) / n) * TAU, d = R * 0.72 + 15 + ring * 13 + q(2) * 9, w = 2.4 + q(3) * 4.5, dd = 2.4 + q(4) * 4.5, H = 2.5 + (ring + 1) * 2.4 * q(5) + (q(6) < 0.14 ? 9 * q(7) + 5 : 0), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, st = this._sty(Math.floor(q(8) * 7)), c = (t) => [hexN(tint(st.wall, 0.7)), hexN(st.neon), hexN(st.win[Math.floor(q(9) * 3)]), t + 0.03 + q(10) * 0.9], ty = [2, 1, 4, 0, 6][Math.floor(q(11) * 5)];
      F.box(x - w / 2, z - dd / 2, x + w / 2, z + dd / 2, WATER_Y - 0.2, H, c(ty), c(21)); if (H > 6) { F.box(x - w / 3.4, z - dd / 3.4, x + w / 3.4, z + dd / 3.4, H, H * 1.32, c(ty), c(21)); this.blink.push([x, H * 1.32 + 0.2, z]); }
    } }
  }

  /** Texture CPU: occlusione ambientale e occupazione per le ombre della lightmap. */
  _maps() {
    const m = this.m, S = 4, W = m.w * S, H = m.h * S; let a = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = m.kind[((y / S) | 0) * m.w + ((x / S) | 0)]; a[y * W + x] = k === T.BLDG ? 1 : k === T.TREE ? 0.55 : k === 10 ? 0.5 : k === T.FENCE ? 0.15 : 0; }
    const blur = (src, r) => { for (let p = 0; p < 2; p++) { const o = new Float32Array(W * H), sx = p ? 0 : 1, sy = p ? 1 : 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const X = x + k * sx, Y = y + k * sy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const g = 1 - Math.abs(k) / (r + 1); s += src[Y * W + X] * g; w += g; } o[y * W + x] = s / w; } src = o; } return src; };
    const n = blur(a, 2), f = blur(a, 7), d = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) { const v = clamp(1 - n[i] * 0.55 - f[i] * 0.5, 0.18, 1); d[i * 4] = v * 255; d[i * 4 + 1] = a[i] * 255; d[i * 4 + 3] = 255; }
    this.ao?.dispose(); this.ao = new THREE.DataTexture(d, W, H); this.ao.minFilter = this.ao.magFilter = THREE.LinearFilter; this.ao.needsUpdate = true;
    const o = new Uint8Array(m.w * m.h * 4); for (let i = 0; i < m.w * m.h; i++) o[i * 4] = m.kind[i] === T.BLDG ? 255 : 0;
    this.occ?.dispose(); this.occ = new THREE.DataTexture(o, m.w, m.h); this.occ.needsUpdate = true;
    U.uAO.value = this.ao; U.uMapSize.value.set(m.w, m.h);
  }
}
function tint(hex, f) { const c = lin(hex).multiplyScalar(f); return '#' + c.getHexString(); }
