// Effetti: particelle, tracciati, coni di luce, pioggia/neve, marcatori a terra. Tutto istanziato.
import { THREE, Batch, fxMaterial, hexN, quad } from './shared.js';

const css = new Map();
/** Colore CSS (#hex, rgb, rgba) -> intero. */
export function cssN(c) {
  let v = css.get(c); if (v !== undefined) return v;
  if (c[0] === '#') v = hexN(c.length === 4 ? '#' + [...c.slice(1)].map((q) => q + q).join('') : c);
  else { const m = c.match(/[\d.]+/g) || [255, 255, 255]; v = (Math.min(255, +m[0]) << 16) | (Math.min(255, +m[1]) << 8) | Math.min(255, +m[2]) | 0; }
  css.set(c, v); return v;
}

export class Effects {
  constructor(scene) {
    const add = (b) => { scene.add(b.mesh); return b; };
    // particelle a pannello: iP xyz,size · iQ color,alpha,tipo,rot
    const PV = `attribute vec4 iP, iQ; varying vec2 vC; varying vec4 vQ; varying vec3 vW; void main(){ vC = position.xy; vQ = iQ; vec3 r = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float c = cos(iQ.w), s = sin(iQ.w); vec2 p = mat2(c,s,-s,c)*position.xy*iP.w; vW = iP.xyz + r*p.x + u*p.y; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`;
    this.pAdd = add(new Batch(quad(), fxMaterial({ blend: 'add', vertex: PV, fragment: `varying vec2 vC; varying vec4 vQ; varying vec3 vW; void main(){ float d = length(vC); if (d>1.) discard; vec3 c = unpackC(vQ.x); int k = int(vQ.z+.5); float a;
      if (k==1) { float n = fbm(vC*2.2+vec2(vQ.w*3.,-uTime*3.)); a = (1.-smoothstep(.1,1.,d+n*.7-.2)); c = mix(vec3(1.,.12,.02), vec3(1.,.72,.25), smoothstep(.2,.8,a))*2.6; a *= a; }
      else if (k==2) { a = pow(1.-d,3.)*3.2 + smoothstep(.10,0.,abs(vC.x))*(1.-d)*.7+smoothstep(.10,0.,abs(vC.y))*(1.-d)*.7; }
      else a = pow(1.-d, 2.)*2.2; gl_FragColor = vec4(c*a*vQ.y, 1.); }` }), ['iP', 'iQ'], 1600, { order: 12 }));
    this.pMix = add(new Batch(quad(), fxMaterial({ blend: 'mix', vertex: PV, fragment: `varying vec2 vC; varying vec4 vQ; varying vec3 vW; void main(){ float d = length(vC); if (d>1.) discard; vec3 c = unpackC(vQ.x); int k = int(vQ.z+.5); float a;
      if (k==0) { float n = fbm(vC*1.6+vQ.w*7.); a = smoothstep(1.,.15,d+n*.55-.2)*vQ.y; c = c*(uFogCol*.9+.10+lmAt(vW.xz)*.5*exp(-vW.y*.35))*1.2; } else { a = step(d,.8)*vQ.y; c *= .25+lmAt(vW.xz)*.5; } gl_FragColor = vec4(c*a, a); }` }), ['iP', 'iQ'], 1200, { order: 11 }));
    // tracciati: iA xyz0,w · iB xyz1,alpha · iC color
    this.tr = add(new Batch(quad(), fxMaterial({ blend: 'add', vertex: `attribute vec4 iA, iB, iC; varying vec2 vC; varying vec4 vQ; void main(){ vC = position.xy; vec3 a = iA.xyz, b = iB.xyz, m = mix(a,b,position.x*.5+.5); vec3 s = normalize(cross(normalize(b-a+1e-5), normalize(uEye-m))); vec3 w = m+s*position.y*iA.w; vQ = vec4(iC.xyz,iB.w); gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragment: 'varying vec2 vC; varying vec4 vQ; void main(){ float d = abs(vC.y); float a = exp(-d*d*28.)*2.8+exp(-d*d*4.)*.3; vec3 c = unpackC(vQ.x); gl_FragColor = vec4((c+exp(-d*d*60.)*.8)*a*vQ.w*mix(.5,1.,vC.x*.5+.5), 1.); }' }), ['iA', 'iB', 'iC'], 300, { order: 13 }));
    // coni di luce volumetrici
    const cg = new THREE.CylinderGeometry(0.06, 1, 1, 20, 1, true); cg.translate(0, -0.5, 0);
    this.cone = add(new Batch(cg, fxMaterial({ blend: 'add', vertex: `attribute vec4 iP, iQ; varying float vY; varying vec3 vN2, vW; varying vec4 vQ; void main(){ vY = -position.y; vQ = iQ; vec3 p = vec3(position.x*iP.w, position.y*iQ.y, position.z*iP.w); float a = iQ.z; if (a != 0.) p = vec3(p.x, p.y*cos(a)-p.z*sin(a), p.y*sin(a)+p.z*cos(a)); float yw = iQ.w; p = vec3(p.x*cos(yw)+p.z*sin(yw), p.y, -p.x*sin(yw)+p.z*cos(yw)); vN2 = normalize(vec3(normal.x,0.,normal.z)); vW = iP.xyz+p; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragment: 'varying float vY; varying vec3 vN2, vW; varying vec4 vQ; void main(){ vec3 v = normalize(uEye-vW); float e = pow(abs(dot(vN2, normalize(vec3(v.x,0.,v.z)))), 2.); float n = .75+.5*vno(vW.xz*3.+uTime*.3); float a = e*pow(max(0.,1.-vY),1.6)*n*(.055+.09*uFog.z+.05*uRainAmt)*uNight; gl_FragColor = vec4(unpackC(vQ.x)*a, 1.); }' }), ['iP', 'iQ'], 420, { order: 10 }));
    // anelli e segni a terra: iP x,y,z,r · iQ color,alpha,tipo,arg
    const DV = 'attribute vec4 iP, iQ; varying vec2 vC; varying vec4 vQ; varying float vR; varying vec3 vW; void main(){ vC = position.xy; vQ = iQ; vR = iP.w; float c = cos(iQ.w), s = sin(iQ.w); vec2 p = position.xy; if (iQ.z > 5.5 && iQ.z < 7.5) p = mat2(c,s,-s,c)*p; vW = iP.xyz+vec3(p.x,0.,p.y)*iP.w; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }';
    this.dMix = add(new Batch(quad(), fxMaterial({ blend: 'mix', offset: -4, vertex: DV, fragment: `varying vec2 vC; varying vec4 vQ; varying float vR; varying vec3 vW; void main(){ float d = length(vC), a; vec3 c = unpackC(vQ.x); int k = int(vQ.z+.5); if (k==0) a = smoothstep(1.,.2,d)*.55; else { float n = fbm(vC*2.3+vQ.w*9.); a = smoothstep(.95,.55,d+n*.6-.22); c *= .35+lmAt(vW.xz)*.55+.2*(1.-uNight); } a *= vQ.y; gl_FragColor = vec4(c*a,a); }` }), ['iP', 'iQ'], 700, { order: 2 }));
    this.dAdd = add(new Batch(quad(), fxMaterial({ blend: 'add', offset: -6, depthTest: true, vertex: DV, fragment: `varying vec2 vC; varying vec4 vQ; varying float vR; varying vec3 vW; float ln(float x,float c,float w){ float f = fwidth(x); return 1.-smoothstep(w,w+f*1.5,abs(x-c)); }
      void main(){ float d = length(vC), an = atan(vC.y,vC.x), a = 0.; int k = int(vQ.z+.5); float t = uTime; float e = min(.06, .025/vR);
        if (k==1) a = ln(d,.88,e)+ln(d,.66,e*.5)*.6*step(.5,fract(an*1.2732+t*.6))+smoothstep(1.,0.,d)*.12;
        else if (k==2) a = ln(d,.88,e*1.2)*step(.35,fract(an*1.9099+t*.5));
        else if (k==3) { a = ln(d,.97,e*1.3)*step(.3,fract(an*vR*2.2/6.2832*2.+t*.35)) + ln(d,.97-e*4.,e*.5)*.6 + smoothstep(.3,1.,d)*step(d,.97)*.09; float sw = fract(t*.35); a += ln(d,sw*.97,e*.8)*(1.-sw)*.6; }
        else if (k==4) a = ln(d,1.-e*2.,e)*(.6+.4*sin(vQ.w)); else if (k==5) a = pow(max(0.,1.-abs(d-.85)*7.),2.)*1.4;
        else if (k==6) { a = step(abs(vC.y),.16)*step(.5,fract(vC.x*2.-t*2.))*.9; } else if (k==7) { vec2 q = vC; float s = max(abs(q.x)*.9+q.y*.55, -q.y); a = ln(s,.5,.06); }
        else if (k==8) { float g = step(max(abs(vC.x),abs(vC.y)),.95)*step(.62,max(abs(vC.x),abs(vC.y)))*step(.45,min(abs(vC.x),abs(vC.y))); a = g*1.2; }
        else if (k==9) a = step(d,1.)*pow(1.-d,2.);
        gl_FragColor = vec4(unpackC(vQ.x)*a*vQ.y*1.5, 1.); }` }), ['iP', 'iQ'], 500, { order: 3 }));
    // precipitazioni attorno alla camera: posizione calcolata in GPU
    const N = 3200, rg = new THREE.InstancedBufferGeometry(); const q = quad(); rg.setIndex(q.index); rg.setAttribute('position', q.attributes.position);
    const seed = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) seed[i] = Math.random(); rg.setAttribute('iS', new THREE.InstancedBufferAttribute(seed, 4)); rg.instanceCount = N; this.rainN = N; this.rainG = rg;
    this.rU = { uCen: { value: new THREE.Vector3() }, uMode: { value: 0 }, uExt: { value: new THREE.Vector3(26, 12, 26) } };
    this.rain = new THREE.Mesh(rg, fxMaterial({ blend: 'add', uniforms: this.rU, vertex: `attribute vec4 iS; uniform vec3 uCen, uExt; uniform float uMode; varying vec2 vC; varying float vA; varying vec3 vW; void main(){ vC = position.xy; bool sn = uMode > .5; float sp = sn ? .5+iS.w*.5 : 15.+iS.w*7.; vec3 v = sn ? vec3(.35+.4*sin(uTime*.7+iS.x*20.),-sp,.2*cos(uTime*.9+iS.z*20.)) : vec3(-2.2,-sp,1.1);
        vec3 p = iS.xyz*uExt + (sn ? vec3(.35*uTime,-sp*uTime,.12*uTime) : v*uTime); vec3 o = uCen-uExt*.5; p = mod(p-o, uExt)+o; if (sn) p.xz += vec2(sin(uTime+iS.x*30.),cos(uTime*.8+iS.z*30.))*.12; vW = p; vec3 d = normalize(v), e = normalize(uEye-p); vec3 s = normalize(cross(d,e)); vA = smoothstep(0.,.4,p.y)*smoothstep(uExt.y,uExt.y*.7,p.y);
        vec3 w = sn ? p + (vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*position.x+vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])*position.y)*.018*(.6+iS.w) : p + d*position.y*.26 + s*position.x*.0045; gl_Position = p.y<0. ? vec4(2.) : projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragment: 'uniform float uMode; varying vec2 vC; varying float vA; varying vec3 vW; void main(){ vec3 L = uFogCol*.9+.05+lmAt(vW.xz)*exp(-vW.y*.45)*.55; float a = uMode>.5 ? smoothstep(1.,.2,length(vC))*.8 : (1.-abs(vC.x))*(1.-abs(vC.y))*.42; gl_FragColor = vec4(L*a*vA, 1.); }' }));
    this.rain.frustumCulled = false; this.rain.renderOrder = 14; this.rain.visible = false; scene.add(this.rain);
    // anello di schizzi
    this.batches = [this.pAdd, this.pMix, this.tr, this.cone, this.dMix, this.dAdd];
  }
  begin() { for (const b of this.batches) b.begin(); }
  end() { for (const b of this.batches) b.end(); }
  weather(mode, center, q, dist) { // null | 'rain' | 'snow' | 'ash'
    this.rain.visible = !!mode; if (!mode) return; this.rU.uMode.value = mode === 'rain' ? 0 : 1; const e = Math.min(60, Math.max(18, dist * 1.25)); this.rU.uExt.value.set(e, Math.min(16, 7 + dist * 0.3), e); this.rU.uCen.value.set(center.x, this.rU.uExt.value.y / 2, center.y); this.rainG.instanceCount = Math.floor(this.rainN * (mode === 'rain' ? 1 : 0.7) * q);
  }
}
