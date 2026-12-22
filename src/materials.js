// materials.js — the whole game shares this small set of materials.
// City = unlit (lighting baked into textures / vertex colours).
// Vehicles = lit MeshStandardMaterial so paint and chrome pick up the neon env map.
import * as THREE from 'three';

export function buildMaterials(tex) {
  const M = {};
  // Facade atlas. Flat-coloured city parts sample its white swatch + vertex colour.
  M.city = new THREE.MeshBasicMaterial({ map: tex.facade.texture, vertexColors: true });
  // Neon signs + decals. Vertex colour carries the HDR brightness (>1 blooms).
  M.sign = new THREE.MeshBasicMaterial({ map: tex.sign.texture, vertexColors: true });
  // Additive glow sprites: halos, wet-road reflections, underglow. Never writes depth.
  M.glow = new THREE.MeshBasicMaterial({
    map: tex.glow.texture, vertexColors: true, blending: THREE.AdditiveBlending,
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  // Additive sprites must fade to BLACK with distance (normal fog would add the
  // fog colour and wash the far street out), so patch the fog chunk.
  M.glow.fog = true;
  M.glow.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      '#ifdef USE_FOG\n  gl_FragColor.rgb *= exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * 1.6 );\n#endif',
    );
  };
  M.road = new THREE.MeshBasicMaterial({ map: tex.asphalt, color: 0x9a94c0 });
  // Road paint sits a hair above the asphalt; polygonOffset stops z-fighting far away.
  M.paintLines = new THREE.MeshBasicMaterial({
    vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  M.tower = new THREE.MeshBasicMaterial({ map: tex.tower, vertexColors: true });
  M.sky = new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false, depthWrite: false });
  // Vehicles
  M.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2 });
  M.matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }); // skin, cloth, tyres
  M.chrome = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 1 });
  M.emis = new THREE.MeshBasicMaterial({ vertexColors: true }); // lamps, LEDs
  return M;
}
