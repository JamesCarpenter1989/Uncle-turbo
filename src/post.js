// post.js — the frame pipeline + quality tiers.
//   Ultra / High:
//     scene -> MSAA half-float target (4x / 2x). Multisampling is what stops thin
//       neon tubes, LED strips and chrome highlights crawling and sparkling.
//     bloom: a 13-tap downsample chain with a soft-knee threshold and a Karis
//       average on the first step (a lone hot pixel cannot flare up for a frame),
//       then a tent-filter upsample chain. Only real light sources pass the threshold.
//     final: scene + bloom -> ACES tone mapping -> sRGB -> vignette + a trace of grain.
//   Low: no post at all; the renderer draws straight to the (antialiased) screen
//     with ACES tone mapping. Signs still read as lit thanks to the additive halo
//     sprites, which get boosted a little to make up for no bloom.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Three tiers. `reflection` = planar road-reflection resolution as a fraction of
// the drawing buffer (0 = off, use the fake streak sprites instead).
// `probe` = live environment probe for vehicle reflections: one cube face every n frames (0 = fixed probe), see probe.js.
export const QUALITY = {
  ultra: { label: 'Ultra', pixelRatio: 2.0, post: true, msaa: 4, glowBoost: 1.0, lit: true, reflection: 0.5, probe: 2 },
  high: { label: 'High', pixelRatio: 1.5, post: true, msaa: 2, glowBoost: 1.0, lit: true, reflection: 0.3, probe: 4 },
  low: { label: 'Low', pixelRatio: 1.0, post: false, msaa: 0, glowBoost: 1.3, lit: false, reflection: 0, probe: 0 },
};
export const TIERS = ['low', 'high', 'ultra'];

/** The look: one place to tune exposure and bloom. */
export const LOOK = { exposure: 0.82, bloomStrength: 0.95, bloomThreshold: 1.05, bloomKnee: 0.5, bloomSpread: 0.62, vignette: 0.5, grain: 0.02 };

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const TAPS13 = /* glsl */`
  uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
  vec3 tap(float x, float y){ return min(texture2D(tDiffuse, vUv + vec2(x, y) * uTexel).rgb, vec3(16.0)); }
  float karis(vec3 c){ return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }`;
// 13-tap downsample (Jimenez 2014). KARIS = weight each 2x2 group by 1/(1+max) so fireflies do not flicker.
const DOWN = (first) => /* glsl */`${TAPS13}
  uniform float uThreshold, uKnee;
  void main(){
    vec3 a = tap(-2.,-2.), b = tap(0.,-2.), c = tap(2.,-2.), d = tap(-2.,0.), e = tap(0.,0.), f = tap(2.,0.);
    vec3 g = tap(-2.,2.), h = tap(0.,2.), i = tap(2.,2.), j = tap(-1.,-1.), k = tap(1.,-1.), l = tap(-1.,1.), m = tap(1.,1.);
    ${first ? `
    vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
    float w0 = 0.5 * karis(g0), w1 = 0.125 * karis(g1), w2 = 0.125 * karis(g2), w3 = 0.125 * karis(g3), w4 = 0.125 * karis(g4);
    vec3 col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = soft * soft / (4.0 * uKnee + 1e-4);
    col *= max(soft, br - uThreshold) / max(br, 1e-4);` : `
    vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;`}
    gl_FragColor = vec4(col, 1.0);
  }`;
// 3x3 tent upsample, added onto the next larger level
const UP = /* glsl */`
  uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uWeight; varying vec2 vUv;
  void main(){
    vec4 o = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
    vec3 s = texture2D(tDiffuse, vUv).rgb * 4.0;
    s += (texture2D(tDiffuse, vUv - o.xw).rgb + texture2D(tDiffuse, vUv + o.xw).rgb + texture2D(tDiffuse, vUv - o.wy).rgb + texture2D(tDiffuse, vUv + o.wy).rgb) * 2.0;
    s += texture2D(tDiffuse, vUv - o.xy).rgb + texture2D(tDiffuse, vUv + o.xy).rgb + texture2D(tDiffuse, vUv - o.zy).rgb + texture2D(tDiffuse, vUv + o.zy).rgb;
    gl_FragColor = vec4(s * (uWeight / 16.0), 1.0);
  }`;
// STAGE 4: the Yaba boost and its comedown live in this pass too (uBoost / uDown 0..1; both 0 = exactly the approved look,
// and every tap they add sits behind an `if`, so the normal frame costs what it did).
//   boost:    chromatic aberration growing towards the edges, more saturation + a pink / cyan push, radial speed lines
//   comedown: a slow woozy ripple, a short radial smear, washed-out colour, a heavier vignette
//   uPulse:   the heartbeat (0..1), breathing in the vignette
const FINAL = /* glsl */`
  uniform sampler2D tScene, tBloom; uniform float uBloom, uVignette, uGrain, uTime, uBoost, uDown, uPulse, uFxT, uAspect, uRush; varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    vec2 d = vUv - 0.5, uv = vUv;
    float r2 = dot(d, d);
    vec3 c;
    if (uBoost > 0.002) {
      vec2 o = d * (0.004 + 0.04 * r2) * uBoost;
      c = vec3(texture2D(tScene, uv + o).r, texture2D(tScene, uv).g, texture2D(tScene, uv - o).b);
    } else if (uDown > 0.002) {
      uv += vec2(sin(vUv.y * 7.0 + uFxT * 2.1), cos(vUv.x * 5.0 + uFxT * 1.7)) * 0.0045 * uDown;
      vec2 o = d * 0.022 * uDown;
      c = (texture2D(tScene, uv).rgb * 2.0 + texture2D(tScene, uv - o).rgb + texture2D(tScene, uv - o * 2.0).rgb) * 0.25;
    } else c = texture2D(tScene, uv).rgb;
    c += texture2D(tBloom, uv).rgb * uBloom;
    float fx = uBoost + uDown;
    if (fx > 0.002) {
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.0 + 0.42 * uBoost - 0.62 * uDown);
      c *= mix(vec3(1.0), vec3(1.16, 0.9, 1.2), uBoost * 0.75) * mix(vec3(1.0), vec3(0.8, 0.92, 0.86), uDown);
      c += vec3(0.02, 0.26, 0.34) * uBoost * smoothstep(0.12, 0.5, r2) * 0.5;      // cyan creeping in from the edges
      if (uBoost * uRush > 0.002) { // speed lines: only as strong as the tuk-tuk is fast
        vec2 q = d * vec2(uAspect, 1.0);
        float rr = length(q), a = atan(q.y, q.x) * 22.28, seg = floor(a), h = hash(vec2(seg, 3.7));
        float line = smoothstep(0.1 + 0.25 * h, 0.0, abs(fract(a) - 0.5));
        float head = fract(h * 7.0 + uFxT * (1.3 + h * 1.9));
        float dash = smoothstep(0.3, 0.0, abs(rr - (0.36 + head * 0.75))) * smoothstep(0.36, 0.72, rr);
        c += mix(vec3(0.25, 1.5, 1.9), vec3(1.9, 0.45, 1.3), step(0.72, h)) * line * dash * step(0.5, h) * uBoost * uRush * 0.42;
      }
    }
    c *= 1.0 - min(0.95, uVignette + 0.42 * uDown + 0.14 * uPulse * fx) * smoothstep(0.2, 0.85, r2 * 2.0);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uGrain;
  }`;

const LEVELS = 6;

export function createPost(renderer, scene, camera, glowMaterial) {
  const gl = renderer.getContext();
  // sample counts this GPU can really multisample a half-float colour buffer with
  let maxSamples = 0;
  try { const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES); if (s && s.length) maxSamples = Math.max(...s); } catch (e) { /* WebGL1 / not supported: no MSAA */ }
  maxSamples = Math.min(maxSamples, renderer.capabilities.maxSamples || 0);

  const quad = new FullScreenQuad();
  const mat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const down0 = mat(DOWN(true), { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: LOOK.bloomThreshold }, uKnee: { value: LOOK.bloomKnee } });
  const down = mat(DOWN(false), { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 }, uKnee: { value: 0 } });
  const up = mat(UP, { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: LOOK.bloomSpread } },
    { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const final = mat(FINAL, { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: LOOK.bloomStrength }, uVignette: { value: LOOK.vignette }, uGrain: { value: LOOK.grain }, uTime: { value: 0 },
    uBoost: { value: 0 }, uDown: { value: 0 }, uPulse: { value: 0 }, uFxT: { value: 0 }, uAspect: { value: 1 }, uRush: { value: 1 } }, { toneMapped: true });

  let sceneRT = null;
  const mips = [];
  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  for (let i = 0; i < LEVELS; i++) mips.push(new THREE.WebGLRenderTarget(4, 4, rtOpts));

  let q = QUALITY.ultra, name = 'ultra';
  const size = new THREE.Vector2();
  const pass = (material, target) => { // autoClear is off while these run: every pass covers its whole target
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  };
  const api = {
    look: LOOK, final,
    get quality() { return name; },
    get settings() { return q; },
    get samples() { return sceneRT ? sceneRT.samples : 0; },
    /** drawing-buffer size in pixels (for sizing the reflection target) */
    get buffer() { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); return [v.x, v.y]; },
    setQuality(n) {
      name = n; q = QUALITY[n];
      glowMaterial.color.setScalar(q.glowBoost);
      api.resize();
    },
    /** stage 4: boost / comedown amounts 0..1 and the heartbeat pulse (main.js, every frame). Low has no post: the HUD tints it with CSS. */
    setFx(boost, down, pulse, t, rush = 1) {
      const u = final.uniforms; u.uRush.value = rush;
      u.uBoost.value = boost; u.uDown.value = down; u.uPulse.value = pulse; u.uFxT.value = t;
    },
    /** apply LOOK after changing it at runtime (debug / tuning) */
    applyLook() {
      renderer.toneMappingExposure = LOOK.exposure;
      down0.uniforms.uThreshold.value = LOOK.bloomThreshold; down0.uniforms.uKnee.value = LOOK.bloomKnee;
      up.uniforms.uWeight.value = LOOK.bloomSpread;
      // normalise so the chain's total energy does not depend on the spread
      const w = LOOK.bloomSpread; let sum = 0; for (let i = 0; i < LEVELS; i++) sum += Math.pow(w, i);
      final.uniforms.uBloom.value = LOOK.bloomStrength / sum;
      final.uniforms.uVignette.value = LOOK.vignette; final.uniforms.uGrain.value = LOOK.grain;
    },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      const pr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      camera.aspect = w / h; final.uniforms.uAspect.value = w / h;
      camera.updateProjectionMatrix();
      if (!q.post) { if (sceneRT) { sceneRT.dispose(); sceneRT = null; } return; }
      renderer.getDrawingBufferSize(size);
      const samples = Math.min(q.msaa, maxSamples);
      if (!sceneRT || sceneRT.samples !== samples) {
        if (sceneRT) sceneRT.dispose();
        sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples, depthBuffer: true, stencilBuffer: false });
      }
      sceneRT.setSize(size.x, size.y);
      let mw = size.x, mh = size.y;
      for (const m of mips) { mw = Math.max(2, Math.round(mw / 2)); mh = Math.max(2, Math.round(mh / 2)); m.setSize(mw, mh); }
    },
    render(dt) {
      if (!q.post) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      // bloom: down the chain...
      let src = sceneRT;
      for (let i = 0; i < LEVELS; i++) {
        const m = i === 0 ? down0 : down;
        m.uniforms.tDiffuse.value = src.texture; m.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        pass(m, mips[i]);
        src = mips[i];
      }
      // ...and back up, each level added onto the next larger one
      for (let i = LEVELS - 1; i > 0; i--) {
        up.uniforms.tDiffuse.value = mips[i].texture; up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
        pass(up, mips[i - 1]);
      }
      final.uniforms.tScene.value = sceneRT.texture; final.uniforms.tBloom.value = mips[0].texture;
      final.uniforms.uTime.value += dt;
      pass(final, null);
      renderer.autoClear = autoClear;
    },
  };
  api.applyLook();
  return api;
}
