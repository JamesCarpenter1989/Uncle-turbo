// post.js — post-processing + quality switch.
//   High: scene -> half-float target -> UnrealBloom (runs at half res inside
//         the pass) -> OutputPass (ACES + sRGB) -> grain/vignette.
//   Low:  no composer at all; the renderer draws straight to the screen with
//         ACES tone mapping. Signs still read as lit thanks to the additive
//         halo sprites, which get boosted a little to make up for no bloom.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVignette: { value: 0.42 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVignette; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(d, d) * 2.0);
      c.rgb += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uGrain;
      gl_FragColor = c;
    }`,
};

// Three tiers. `reflection` = planar road-reflection resolution as a fraction of
// the drawing buffer (0 = off, use the fake streak sprites instead).
export const QUALITY = {
  ultra: { label: 'Ultra', pixelRatio: 2.0, post: true, glowBoost: 1.0, lit: true, reflection: 0.5, bloomRes: 0.5 },
  high: { label: 'High', pixelRatio: 1.5, post: true, glowBoost: 1.0, lit: true, reflection: 0.3, bloomRes: 0.5 },
  low: { label: 'Low', pixelRatio: 1.0, post: false, glowBoost: 1.35, lit: false, reflection: 0, bloomRes: 0.5 },
};
export const TIERS = ['low', 'high', 'ultra'];

export function createPost(renderer, scene, camera, glowMaterial) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // strength, radius, threshold: only HDR pixels (neon, lamps, lit windows) bloom
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 0.74);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grain = new ShaderPass(GrainShader);
  composer.addPass(grain);

  let q = QUALITY.ultra, name = 'ultra';
  const api = {
    bloom,
    get quality() { return name; },
    get settings() { return q; },
    /** drawing-buffer size in pixels (for sizing the reflection target) */
    get buffer() { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); return [v.x, v.y]; },
    setQuality(n) {
      name = n; q = QUALITY[n];
      glowMaterial.color.setScalar(q.glowBoost);
      api.resize();
    },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      const pr = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    render(dt) {
      if (q.post) { grain.uniforms.uTime.value += dt; composer.render(dt); }
      else renderer.render(scene, camera);
    },
  };
  return api;
}
