// materials.js — the whole game shares this small set of materials.
// City = baked lighting (painted into textures / vertex colours); on High and
//        Ultra it also gets a PBR sheen (normal + roughness maps, env reflections).
// Vehicles = one lit material with per-vertex roughness / metalness / emissive.
import * as THREE from 'three';

export function buildMaterials(tex) {
  const M = {};
  // Facade atlas. Flat-coloured city parts sample its white swatch + vertex colour.
  M.cityBasic = new THREE.MeshBasicMaterial({ map: tex.facade.texture, vertexColors: true }); // Low tier
  // High / Ultra: "baked + sheen". The painted night lighting still drives the
  // look (it is fed in as emissive), but the surface is a real PBR surface with
  // a normal map and a roughness map, so window glass, tiles, shutters and wet
  // pavers catch the neon environment and the key light as you drive past.
  M.city = new THREE.MeshStandardMaterial({
    map: tex.facade.texture, vertexColors: true, normalMap: tex.facade.normal, roughnessMap: tex.facade.rough,
    roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.1, 1.1),
  });
  M.city.envMapIntensity = 0.9;
  M.city.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance = diffuseColor.rgb;\n  diffuseColor.rgb *= 0.22;',
    );
  };
  M.city.customProgramCacheKey = () => 'cityBaked';
  // Neon signs + decals. Vertex colour carries the HDR brightness (>1 blooms).
  M.sign = new THREE.MeshBasicMaterial({ map: tex.sign.texture, vertexColors: true, alphaTest: 0.5 });
  // Additive glow sprites: halos, wet-road reflections, underglow. Never writes depth.
  // Additive sprites must fade to BLACK with distance (normal fog would add the
  // fog colour and wash the far street out), so patch the fog chunk.
  const glowMat = () => {
    const m = new THREE.MeshBasicMaterial({
      map: tex.glow.texture, vertexColors: true, blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    m.fog = true;
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        '#ifdef USE_FOG\n  gl_FragColor.rgb *= exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * 1.6 );\n#endif',
      );
    };
    m.customProgramCacheKey = () => 'glowFog';
    return m;
  };
  M.glow = glowMat();
  M.glowRoad = glowMat(); // fake wet-road streaks: dimmed when the real reflection is on
  // Pedestrians: unlit like the rest of the Low-tier city, but animated in the
  // vertex shader from the `anim` attribute [pivotX, pivotZ, phase, walkSpeed].
  M.uTime = { value: 0 };
  M.people = new THREE.MeshBasicMaterial({ map: tex.facade.texture, vertexColors: true });
  M.people.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = M.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 anim;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float hgt = max(transformed.y - 0.16, 0.0), ph = anim.z;
    if (abs(anim.w) < 0.01) {            // standing / sitting: sway and shift weight
      transformed.x += sin(uTime * 1.1 + ph) * 0.024 * hgt;
      transformed.z += sin(uTime * 0.8 + ph * 1.7) * 0.018 * hgt;
      transformed.y += sin(uTime * 1.9 + ph) * 0.008 * smoothstep(0.7, 1.4, hgt);
    } else {                             // strolling along the pavement, wrapping round the block
      float zz = anim.y - anim.w * uTime;
      transformed.z += (mod(zz + 205.0, 222.0) - 205.0) - anim.y;
      float stride = uTime * 5.5 * abs(anim.w) + ph;
      float leg = max(1.04 - transformed.y, 0.0);
      transformed.z += sign(transformed.x - anim.x) * sin(stride) * leg * 0.46;
      float arm = smoothstep(0.02, 0.2, abs(transformed.x - anim.x) - 0.17) * step(1.04, transformed.y) * max(1.56 - transformed.y, 0.0);
      transformed.z -= sign(transformed.x - anim.x) * sin(stride) * arm * 0.5;
      transformed.y += abs(cos(stride)) * 0.022;
    }
  }`);
  };
  M.people.customProgramCacheKey = () => 'people';
  M.road = new THREE.MeshBasicMaterial({ map: tex.asphalt.albedo, color: 0xa8a2d0 }); // Low tier road
  // Road paint sits a hair above the asphalt; polygonOffset stops z-fighting far away.
  M.paintLines = new THREE.MeshBasicMaterial({
    map: tex.paint, alphaTest: 0.5, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  M.tower = new THREE.MeshBasicMaterial({ map: tex.tower, vertexColors: true });
  M.sky = new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false, depthWrite: false });
  // Vehicles: ONE lit material for everything. Roughness / metalness / emissive
  // come from the per-vertex `pbr` attribute (kit.js MAT presets), colour from
  // vertex colours x the vehicle atlas. So paint, chrome, glass, rubber, skin
  // and lamps all live in a single mesh per vehicle.
  M.veh = pbrPatch(new THREE.MeshStandardMaterial({ map: tex.veh.texture, vertexColors: true }));
  M.vehGlass = pbrPatch(new THREE.MeshStandardMaterial({
    map: tex.veh.texture, vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide,
  }));
  M.vehGlass.envMapIntensity = 2.2;
  return M;
}

/** Read roughness / metalness / emissive from the `pbr` vertex attribute. */
export function pbrPatch(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 pbr;\nvarying vec3 vPbr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPbr = pbr;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPbr;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = vPbr.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vPbr.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vPbr.z;\n  diffuseColor.rgb *= 1.0 - min(vPbr.z, 1.0);');
  };
  mat.customProgramCacheKey = () => 'pbrPatch';
  return mat;
}
