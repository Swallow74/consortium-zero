// Lightmap dall'alto in HDR: luci statiche (con ombre dei palazzi) cotte una volta, dinamiche sommate ogni frame.
import { THREE, U, Batch, hexN, quad } from './shared.js';

const VS = `attribute vec4 iA, iB; uniform vec4 uRect; varying vec2 vP; varying vec2 vC; varying vec4 vA, vB2;
void main(){ float r = iA.z; vec2 w = iA.xy + position.xy*r; vP = w; vC = position.xy; vA = iA; vB2 = iB; gl_Position = vec4((w-uRect.xy)/uRect.zw*2.-1., 0., 1.); }`;
const FS = `uniform sampler2D uOcc; uniform vec2 uMS; varying vec2 vP; varying vec2 vC; varying vec4 vA, vB2;
vec3 upk(float f){ vec3 c = vec3(floor(f/65536.), floor(mod(f,65536.)/256.), mod(f,256.))/255.; return c*c; }
float occ(vec2 a, vec2 b){ float s = 1.; for (int i=1;i<STEPS;i++) { vec2 p = mix(a,b,float(i)/float(STEPS)); vec2 q = p/uMS; if (q.x<0.||q.y<0.||q.x>1.||q.y>1.) continue; s *= 1.-.55*texture2D(uOcc,q).r; } return s; }
void main(){ float d = length(vC); if (d>1.) discard; float e = max(0.,1.-d*d), f = e*e/(1.+d*d*3.); 
  if (vB2.z < 9.) { vec2 dir = vec2(cos(vB2.z), sin(vB2.z)); float c = dot(vC/max(d,1e-3), dir); f = max(0.,1.-d)*smoothstep(vB2.w, 1., c)*1.4*smoothstep(0.,.12,d); }
  f *= mix(.15,1.,occ(vA.xy, vP)); gl_FragColor = vec4(upk(vA.w)*f*vB2.x, 1.); }`;

export class Lightmap {
  constructor(r) {
    this.r = r; this.rect = new THREE.Vector4(-8, -8, 80, 80); this.cam = new THREE.Camera();
    this.occ = { value: null }; this.ms = { value: new THREE.Vector2(1, 1) }; this.uR = { value: this.rect };
    const mk = (n) => new THREE.ShaderMaterial({ uniforms: { uOcc: this.occ, uMS: this.ms, uRect: this.uR }, vertexShader: VS, fragmentShader: `#define STEPS ${n}\n${FS}`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide });
    this.stat = new Batch(quad(), mk(20), ['iA', 'iB'], 1400); this.dyn = new Batch(quad(), mk(8), ['iA', 'iB'], 256);
    this.copyM = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor = texture2D(t,u); }', depthTest: false, depthWrite: false });
    this.copy = new THREE.Mesh(quad(), this.copyM); this.copy.frustumCulled = false;
    this.sS = new THREE.Scene(); this.sS.add(this.stat.mesh); this.sD = new THREE.Scene(); this.copy.renderOrder = -1; this.sD.add(this.copy, this.dyn.mesh);
  }
  setup(city, map) {
    this.rtS?.dispose(); this.rtD?.dispose();
    this.rect.set(-8, -8, map.w + 16, map.h + 16); const S = 8, o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtS = new THREE.WebGLRenderTarget(this.rect.z * S, this.rect.w * S, o); this.rtD = this.rtS.clone();
    this.occ.value = city.occ; this.ms.value.set(map.w, map.h);
    this.stat.begin(); for (const l of city.lights) if (!l.f) this.stat.push(l.x, l.y, l.r, hexN(l.c), l.i, 0, 10, 0); this.stat.end();
    this.flick = city.lights.filter((l) => l.f);
    const p = this.r.getRenderTarget(); this.r.setRenderTarget(this.rtS); this.r.setClearColor(0, 1); this.r.clear(); this.r.render(this.sS, this.cam); this.r.setRenderTarget(p);
    this.copyM.uniforms.t.value = this.rtS.texture; U.uLM.value = this.rtD.texture; U.uLMRect.value = this.rect;
  }
  begin(t) { this.dyn.begin(); for (const l of this.flick || []) if (Math.sin(t * 23 + l.x) + Math.sin(t * 7.3 + l.y) > -0.6) this.add(l.x, l.y, l.r, l.c, l.i); }
  add(x, y, r, c, i) { this.dyn.push(x, y, r, hexN(c), i, 0, 10, 0); }
  cone(x, y, r, c, i, dir, w = 0.86) { this.dyn.push(x, y, r, hexN(c), i, 0, Math.atan2(Math.sin(dir), Math.cos(dir)), w); }
  render() { this.dyn.end(); const p = this.r.getRenderTarget(); this.r.setRenderTarget(this.rtD); this.r.render(this.sD, this.cam); this.r.setRenderTarget(p); }
}
