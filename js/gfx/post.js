// Post-produzione: bloom a piramide, tone mapping ACES, grading, vignettatura, grana, aberrazione.
import { THREE, quad } from './shared.js';
const VS = 'varying vec2 u; void main(){ u = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }';
const sm = (fs, un) => new THREE.ShaderMaterial({ uniforms: un, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
const v2 = () => ({ value: new THREE.Vector2() });

export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.Camera(); this.sc = new THREE.Scene(); this.q = new THREE.Mesh(quad()); this.q.frustumCulled = false; this.sc.add(this.q);
    this.down = sm(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 u;
      vec3 s(vec2 o){ vec3 c = min(texture2D(t,u+o*px).rgb, vec3(24.)); return c; }
      void main(){ vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0,0)); vec3 f=s(vec2(-2,-2)),g=s(vec2(0,-2)),h=s(vec2(2,-2)),i=s(vec2(-2,0)),j=s(vec2(2,0)),k=s(vec2(-2,2)),l=s(vec2(0,2)),m=s(vec2(2,2));
        vec3 r; if (first>.5) { vec3 x=(a+b+c+d)*.25; vec3 y=(f+g+i+e)*.25,z=(g+h+e+j)*.25,w=(i+e+k+l)*.25,v=(e+j+l+m)*.25; float wx=1./(1.+max(x.r,max(x.g,x.b))),wy=1./(1.+max(y.r,max(y.g,y.b))),wz=1./(1.+max(z.r,max(z.g,z.b))),ww=1./(1.+max(w.r,max(w.g,w.b))),wv=1./(1.+max(v.r,max(v.g,v.b))); r=(x*wx*4.+y*wy+z*wz+w*ww+v*wv)/(wx*4.+wy+wz+ww+wv); float L=max(r.r,max(r.g,r.b)); r *= smoothstep(.55,1.5,L); }
        else r = (a+b+c+d)*.125+e*.125+(f+h+k+m)*.03125+(g+i+j+l)*.0625; gl_FragColor = vec4(r,1.); }`, { t: { value: null }, px: v2(), first: { value: 0 } });
    this.up = sm(`uniform sampler2D t; uniform vec2 px; varying vec2 u; void main(){ vec3 c = texture2D(t,u).rgb*4.; vec2 o[4]; o[0]=vec2(1,0);o[1]=vec2(-1,0);o[2]=vec2(0,1);o[3]=vec2(0,-1); for(int i=0;i<4;i++) c += texture2D(t,u+o[i]*px).rgb*2.; o[0]=vec2(1,1);o[1]=vec2(-1,1);o[2]=vec2(1,-1);o[3]=vec2(-1,-1); for(int i=0;i<4;i++) c += texture2D(t,u+o[i]*px).rgb; gl_FragColor = vec4(c/16.,1.); }`, { t: { value: null }, px: v2() });
    this.up.blending = THREE.CustomBlending; this.up.blendSrc = THREE.OneFactor; this.up.blendDst = THREE.OneFactor; this.up.transparent = true;
    this.blur = sm(`uniform sampler2D t; uniform vec2 px; varying vec2 u; void main(){ vec3 c = vec3(0.); float w = 0.; for (int i=-3;i<=3;i++) for (int j=-1;j<=1;j++) { float g = exp(-float(i*i)*.18-float(j*j)*.5); c += texture2D(t,u+vec2(float(j),float(i))*px).rgb*g; w += g; } gl_FragColor = vec4(c/w,1.); }`, { t: { value: null }, px: v2() });
    this.fin = sm(`uniform sampler2D t, b; uniform float bloom, time, ca, expo, sat, con, vig, flash, danger, mono; uniform vec3 lift, gain, flashC; uniform vec2 res; varying vec2 u;
      vec3 aces(vec3 v){ mat3 A = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v = A*v; vec3 a = v*(v+.0245786)-.000090537, c = v*(.983729*v+.4329510)+.238081; return clamp(B*(a/c),0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 d = u-.5; float r2 = dot(d,d); vec2 o = d*r2*ca; vec3 c = vec3(texture2D(t,u+o).r, texture2D(t,u).g, texture2D(t,u-o).b); vec3 bl = texture2D(b,u).rgb; c += bl*bloom; c = c*expo*gain; c = mix(c, c*mix(vec3(1.),lift,1.-smoothstep(0.,.35,dot(c,vec3(.3,.59,.11)))), 1.); c += flashC*flash;
        c = aces(c); float L = dot(c,vec3(.2126,.7152,.0722)); c = mix(vec3(L),c,sat*(1.-mono)); c = mix(vec3(.18), c, con); c = max(c,0.); c *= 1.-vig*smoothstep(.10,.62,r2*1.35); c = mix(c, vec3(.8,.02,.06), danger*smoothstep(.10,.5,r2)*.55);
        c = pow(c, vec3(1./2.2)); c += (h(u*res+fract(time)*91.)-.5)*.022; gl_FragColor = vec4(c,1.); }`, { t: { value: null }, b: { value: null }, bloom: { value: 0.09 }, time: { value: 0 }, ca: { value: 0.012 }, expo: { value: 1 }, sat: { value: 1.08 }, con: { value: 1.06 }, vig: { value: 0.5 }, flash: { value: 0 }, danger: { value: 0 }, mono: { value: 0 }, lift: { value: new THREE.Vector3(1, 1, 1) }, gain: { value: new THREE.Vector3(1, 1, 1) }, flashC: { value: new THREE.Vector3(0.8, 0.88, 1) }, res: v2() });
  }
  resize(w, h, samples) {
    this.main?.dispose(); (this.mips || []).forEach((m) => m.dispose());
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, samples }); this.mips = []; let a = w, b = h;
    for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    this.fin.uniforms.res.value.set(w, h);
  }
  _p(mat, rt) { this.q.material = mat; this.r.setRenderTarget(rt); this.r.render(this.sc, this.cam); }
  blurRT(src, dst) { const m = this.blur; m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1.6 / src.height); this._p(m, dst); }
  render(t) {
    const d = this.down.uniforms, ac = this.r.autoClear; this.r.autoClear = false; let s = this.main;
    for (const m of this.mips) { d.t.value = s.texture; d.px.value.set(1 / s.width, 1 / s.height); d.first.value = s === this.main ? 1 : 0; this._p(this.down, m); s = m; }
    for (let i = this.mips.length - 1; i > 0; i--) { const q = this.mips[i]; this.up.uniforms.t.value = q.texture; this.up.uniforms.px.value.set(1 / q.width, 1 / q.height); this._p(this.up, this.mips[i - 1]); }
    const f = this.fin.uniforms; f.t.value = this.main.texture; f.b.value = this.mips[0].texture; f.time.value = t; this._p(this.fin, null); this.r.autoClear = ac;
  }
}
