// post.js — HDR frame (multisampled) -> soft bloom -> film curve, a night grade, vignette and a little grain.
import * as THREE from 'three';
const VS = `out vec2 v; void main(){ v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v*2. - 1., 0., 1.); }`;
const H = `precision highp float; in vec2 v; layout(location=0) out vec4 o; `;
export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 3); this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    const m = (fs, u, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;' + VS, fragmentShader: H + fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.down = m(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 d){ vec3 c = texture(t, v + d*px).rgb; if (first > .5) { c = min(c, vec3(24.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.55, 1.9, l); c /= 1. + max(c.r, max(c.g, c.b))*.16; } return c; } void main(){ vec3 c = s(vec2(0.))*.25; c += (s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.)))*.125; c += (s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., 2.)) + s(vec2(0., -2.)))*.0625; o = vec4(c, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = m(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = texture(t, v).rgb*4.; c += (texture(t, v + px*vec2(1., 0.)).rgb + texture(t, v - px*vec2(1., 0.)).rgb + texture(t, v + px*vec2(0., 1.)).rgb + texture(t, v - px*vec2(0., 1.)).rgb)*2.; c += texture(t, v + px).rgb + texture(t, v - px).rgb + texture(t, v + px*vec2(1., -1.)).rgb + texture(t, v + px*vec2(-1., 1.)).rgb; o = vec4(c/16.*k, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.fin = m(`uniform sampler2D t, b; uniform float ex, bl, time, asp; uniform vec2 px;
      // filmic curve (Hable-style shoulder on a slightly desaturating path, so neon rolls off to its own hue and not to flat white)
      vec3 cv(vec3 x){ return (x*(2.51*x + .03))/(x*(2.43*x + .59) + .14); }
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      void main(){ vec3 c = texture(t, v).rgb; c = min(c, vec3(40.)); c += texture(b, v).rgb*bl; c *= ex; float l = dot(c, vec3(.2126, .7152, .0722)); 
        float pk = max(c.r, max(c.g, c.b)); vec3 a = cv(c*.62); float pc = cv(vec3(pk*.62)).x; vec3 hue = c/max(pk, 1e-4)*pc; c = mix(hue, a, .55); 
        l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.20); c = mix(c, c*c*(3. - 2.*c), .22); c = mix(c, c*vec3(.96, .92, 1.14) + vec3(.004, .002, .009), (1. - smoothstep(0., .32, l))*.55); 
        vec2 q = (v - .5)*vec2(asp*.62, 1.); c *= 1. - .30*smoothstep(.18, .95, dot(q, q)*2.); c = pow(max(c, 0.), vec3(1./2.2)); float n = h(gl_FragCoord.xy + fract(time)*vec2(61., 37.)) - .5; c += n*mix(.013, .006, l); o = vec4(c, 1.); }`, { t: { value: null }, b: { value: null }, ex: { value: 1.55 }, bl: { value: .5 }, time: { value: 0 }, asp: { value: 2 }, px: { value: new THREE.Vector2() } });
    this.copy = m(`uniform sampler2D t; void main(){ o = texture(t, v); }`, { t: { value: null } }); this.levels = [];
  }
  size(w, h, samples) {
    this.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: true, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.hdr = new THREE.WebGLRenderTarget(w, h, o); this.hdr.texture.generateMipmaps = false; this.levels = []; let a = w >> 1, b = h >> 1;
    for (let i = 0; i < 6 && Math.min(a, b) > 6; i++) { this.levels.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false })); a >>= 1; b >>= 1; } this.fin.uniforms.asp.value = w / h; this.fin.uniforms.px.value.set(1 / w, 1 / h);
  }
  dispose() { if (this.hdr) { this.hdr.dispose(); this.levels.forEach((l) => l.dispose()); } }
  pass(m, target) { this.mesh.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(time, bloom = true) {
    const r = this.r, ac = r.autoClear; r.autoClear = false; const D = this.down.uniforms, Up = this.up.uniforms; 
    if (bloom) { let src = this.hdr; this.levels.forEach((l, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.pass(this.down, l); src = l; });
      for (let i = this.levels.length - 1; i > 0; i--) { const s = this.levels[i]; Up.t.value = s.texture; Up.px.value.set(1 / s.width, 1 / s.height); Up.k.value = .78; this.pass(this.up, this.levels[i - 1]); } }
    const F = this.fin.uniforms; F.t.value = this.hdr.texture; F.b.value = this.levels[0].texture; F.bl.value = bloom ? .24 : 0; F.time.value = time; this.pass(this.fin, null); r.autoClear = ac;
  }
}
