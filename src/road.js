// road.js — the wet road.
//   High / Ultra: a real planar reflection (three.js Reflector, rendered at
//     reduced resolution) drawn through a custom shader that blends it with the
//     asphalt by wetness + Fresnel, ripples it with the road's normal map and
//     smears it down the screen where the surface is rough. Puddles mirror.
//   Low: plain textured road (the additive "fake reflection" sprites carry it).
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const RoadShader = {
  name: 'WetRoad',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    tAlbedo: { value: null }, tDetail: { value: null },
    uTint: { value: new THREE.Color(0x8c86b4) }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.005 },
    uReflect: { value: 1.0 }, uTile: { value: 14.8 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vProj; varying vec3 vWorld; varying float vDepth;
    void main() {
      vProj = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      vec4 mv = viewMatrix * w;
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tAlbedo, tDetail;
    uniform vec3 uTint, uFogColor; uniform float uFogDensity, uReflect, uTile;
    varying vec4 vProj; varying vec3 vWorld; varying float vDepth;
    void main() {
      vec2 uv = vec2((vWorld.x + uTile * 0.5) / uTile, -vWorld.z / uTile);
      vec3 alb = texture2D(tAlbedo, uv).rgb * uTint;
      vec4 det = texture2D(tDetail, uv);
      // ripple normal from a blurred mip: per-texel grit made the reflection glitter and crawl as the road moved
      vec2 n = (texture2D(tDetail, uv, 1.5).rg * 2.0 - 1.0) * 0.6;
      vec2 q = vWorld.xz;  // + a smooth analytic swell, so the mirror image bends instead of breaking into facets
      n += vec2(sin(q.x * 3.1 + sin(q.y * 1.7) * 1.3) + sin(q.x * 7.3 - q.y * 2.1), sin(q.y * 2.3 + sin(q.x * 2.9) * 1.1) + sin(q.y * 5.9 + q.x * 3.7)) * 0.06;
      float wet = smoothstep(0.2, 0.95, det.b);
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = 0.05 + 0.95 * pow(1.0 - max(V.y, 0.0), 4.0);
      vec2 p = vProj.xy / vProj.w;
      float near = clamp(8.0 / vDepth, 0.15, 1.0);           // ripples shrink with distance
      vec2 off = n * mix(0.022, 0.006, wet) * near;
      float spread = mix(0.085, 0.004, wet) * near;         // rough asphalt smears the reflection downwards
      vec3 r = texture2D(tDiffuse, p + off).rgb * 0.3;
      r += texture2D(tDiffuse, p + off + vec2(0.0, spread * 0.45)).rgb * 0.22;
      r += texture2D(tDiffuse, p + off - vec2(0.0, spread * 0.45)).rgb * 0.22;
      r += texture2D(tDiffuse, p + off * 1.7 + vec2(0.0, spread)).rgb * 0.13;
      r += texture2D(tDiffuse, p + off * 1.7 - vec2(0.0, spread)).rgb * 0.13;
      float k = mix(0.3, 1.0, wet) * (0.3 + 0.7 * fres) * uReflect;
      vec3 col = alb * (1.0 - 0.45 * wet) + min(r, vec3(2.2)) * k;
      float f = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
      col = mix(col, uFogColor, f);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function buildRoad(scene, tex, M) {
  const W = 14.8, L = 320, zc = -110;
  const geo = new THREE.PlaneGeometry(W, L);
  // Low-tier road: same tiling as the shader version
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (L / W));
  const basic = new THREE.Mesh(geo, M.road);
  basic.rotation.x = -Math.PI / 2; basic.position.set(0, 0, zc); basic.name = 'roadBasic';
  scene.add(basic);

  const wet = new Reflector(new THREE.PlaneGeometry(W, L), { textureWidth: 512, textureHeight: 256, clipBias: 0.02, shader: RoadShader });
  wet.rotation.x = -Math.PI / 2; wet.position.set(0, 0, zc); wet.name = 'roadWet';
  const u = wet.material.uniforms;
  u.tAlbedo.value = tex.asphalt.albedo; u.tDetail.value = tex.asphalt.detail;
  u.uFogColor.value.copy(scene.fog.color); u.uFogDensity.value = scene.fog.density;
  scene.add(wet);

  return {
    wet, basic,
    /** scale = reflection resolution as a fraction of the drawing buffer (0 = off). */
    setReflection(scale, bufW, bufH) {
      wet.visible = scale > 0; basic.visible = !wet.visible;
      if (scale > 0) wet.getRenderTarget().setSize(Math.max(64, Math.round(bufW * scale)), Math.max(64, Math.round(bufH * scale)));
    },
  };
}
