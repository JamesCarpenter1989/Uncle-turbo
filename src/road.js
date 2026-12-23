// road.js — the wet road.
//   High / Ultra: a real planar reflection (three.js Reflector, rendered at
//     reduced resolution) drawn through a custom shader that blends it with the
//     asphalt by wetness + Fresnel, ripples it with the road's normal map and
//     smears it down the screen where the surface is rough. Puddles mirror.
//   Low: plain textured road (the additive "fake reflection" sprites carry it).
// STAGE 2: the road is a ribbon along every path of the track (track.js). The main road is the Reflector; the side
// streets and the roundabout are a second mesh drawn with the same shader, a hair "behind" it (polygonOffset), so
// where roads cross the main road's surface wins and nothing z-fights. Texture coordinates run along each road.
// ROAD (below) is how shiny it is: turned down for stage 2 (it was a mirror; now damp asphalt that still catches the neon).
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Road look. reflect = strength of the planar reflection, wet = how much of the wetness map is believed (1 = mirror puddles). */
export const ROAD = { reflect: 0.52, wet: 0.5, rough: 1.7 };

const RoadShader = {
  name: 'WetRoad',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    tAlbedo: { value: null }, tDetail: { value: null },
    uTint: { value: new THREE.Color(0x8c86b4) }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.005 },
    uReflect: { value: ROAD.reflect }, uWet: { value: ROAD.wet }, uRough: { value: ROAD.rough },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vProj; varying vec3 vWorld; varying float vDepth; varying vec2 vUv;
    void main() {
      vUv = uv;
      vProj = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      vec4 mv = viewMatrix * w;
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tAlbedo, tDetail;
    uniform vec3 uTint, uFogColor; uniform float uFogDensity, uReflect, uWet, uRough;
    varying vec4 vProj; varying vec3 vWorld; varying float vDepth; varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      vec3 alb = texture2D(tAlbedo, uv).rgb * uTint;
      vec4 det = texture2D(tDetail, uv);
      // ripple normal from a blurred mip: per-texel grit made the reflection glitter and crawl as the road moved
      vec2 n = (texture2D(tDetail, uv, 1.5).rg * 2.0 - 1.0) * 0.6;
      vec2 q = vWorld.xz;  // + a smooth analytic swell, so the mirror image bends instead of breaking into facets
      n += vec2(sin(q.x * 3.1 + sin(q.y * 1.7) * 1.3) + sin(q.x * 7.3 - q.y * 2.1), sin(q.y * 2.3 + sin(q.x * 2.9) * 1.1) + sin(q.y * 5.9 + q.x * 3.7)) * 0.06;
      float wet = smoothstep(0.2, 0.95, det.b) * uWet;
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = 0.05 + 0.95 * pow(1.0 - max(V.y, 0.0), 4.0);
      vec2 p = vProj.xy / vProj.w;
      float near = clamp(8.0 / vDepth, 0.15, 1.0);           // ripples shrink with distance
      vec2 off = n * mix(0.022, 0.006, wet) * near;
      float spread = mix(0.085, 0.004, wet) * near * uRough;         // rough asphalt smears the reflection downwards
      vec3 r = texture2D(tDiffuse, p + off).rgb * 0.3;
      r += texture2D(tDiffuse, p + off + vec2(0.0, spread * 0.45)).rgb * 0.22;
      r += texture2D(tDiffuse, p + off - vec2(0.0, spread * 0.45)).rgb * 0.22;
      r += texture2D(tDiffuse, p + off * 1.7 + vec2(0.0, spread)).rgb * 0.13;
      r += texture2D(tDiffuse, p + off * 1.7 - vec2(0.0, spread)).rgb * 0.13;
      float k = mix(0.3, 1.0, wet) * (0.3 + 0.7 * fres) * uReflect;
      vec3 col = alb * (1.0 - 0.3 * wet) + min(r, vec3(2.2)) * k;
      float f = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
      col = mix(col, uFogColor, f);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

const TILE = 14.8; // metres of road per repeat of the asphalt texture (its tyre tracks are a main-road lane apart)

/** A flat ribbon along a path, in the Reflector's own plane (x = world x, y = -world z). uv: u across, v along. */
function ribbon(path, lat0, lat1, step = 2) {
  const n = Math.ceil(path.len / step), pos = [], uv = [], idx = [];
  // (stage 6b: a road of changing width follows its kerbs; round a closed road the texture repeats a whole number of times)
  const vary = !!path.hr, TV = path.closed && !path.circle ? path.len / Math.max(1, Math.round(path.len / TILE)) : TILE;
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * path.len;
    if (vary) { lat1 = path.halfAt(s) + 0.2; lat0 = -lat1; }
    const a = path.w(lat0, s), b = path.w(lat1, s);
    pos.push(a[0], -a[1], 0, b[0], -b[1], 0);
    uv.push(lat0 / TILE + 0.5, s / TV, lat1 / TILE + 0.5, s / TV);
    if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // make it face +Z (up, once the mesh is laid flat)
  const p = g.attributes.position, ax = p.getX(2) - p.getX(0), ay = p.getY(2) - p.getY(0), bx = p.getX(1) - p.getX(0), by = p.getY(1) - p.getY(0);
  if (ax * by - ay * bx < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); }
  g.computeVertexNormals();
  return g;
}

export function buildRoad(scene, tex, M, track) {
  const mainGeo = ribbon(track.main, -track.main.halfRoad - 0.2, track.main.halfRoad + 0.2);
  const sides = track.paths.filter((p) => p !== track.main);
  const sideGeo = sides.length ? mergeGeometries(sides.map((p) =>
    (p.kind === 'ring' ? ribbon(p, -p.circle.r, p.halfRoad + 0.2, 1) : ribbon(p, -p.halfRoad - 0.2, p.halfRoad + 0.2))), false) : new THREE.BufferGeometry();
  const lay = (m, name) => { m.rotation.x = -Math.PI / 2; m.name = name; m.frustumCulled = false; scene.add(m); return m; };

  // Low-tier road
  const sideBasicMat = M.road.clone(); sideBasicMat.polygonOffset = true; sideBasicMat.polygonOffsetFactor = 1; sideBasicMat.polygonOffsetUnits = 2;
  const basic = lay(new THREE.Mesh(mainGeo, M.road), 'roadBasic');
  const basicSide = lay(new THREE.Mesh(sideGeo, sideBasicMat), 'roadBasicSide');

  const wet = lay(new Reflector(mainGeo, { textureWidth: 512, textureHeight: 256, clipBias: 0.02, shader: RoadShader }), 'roadWet');
  const u = wet.material.uniforms;
  u.tAlbedo.value = tex.asphalt.albedo; u.tDetail.value = tex.asphalt.detail;
  u.uFogColor.value.copy(scene.fog.color); u.uFogDensity.value = scene.fog.density;
  // side streets: same shader and the same uniforms (so the same reflection texture), drawn just after the main road
  const sideMat = new THREE.ShaderMaterial({
    name: 'WetRoadSide', uniforms: wet.material.uniforms, vertexShader: RoadShader.vertexShader, fragmentShader: RoadShader.fragmentShader,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
  });
  const wetSide = lay(new THREE.Mesh(sideGeo, sideMat), 'roadWetSide');
  wetSide.layers.set(1); // main camera only: it samples the reflection texture, so it must not be drawn INTO it
  wet.renderOrder = -0.6; wetSide.renderOrder = -0.5;

  return {
    wet, basic, wetSide, basicSide, look: ROAD,
    /** Leaving this track: out of the scene, buffers and the reflection target freed. */
    dispose() {
      for (const m of [wet, basic, wetSide, basicSide]) scene.remove(m);
      mainGeo.dispose(); if (sideGeo) sideGeo.dispose();
      wet.dispose(); sideMat.dispose(); sideBasicMat.dispose();
    },
    /** apply ROAD after changing it at runtime (debug / tuning) */
    applyLook() { u.uReflect.value = ROAD.reflect; u.uWet.value = ROAD.wet; u.uRough.value = ROAD.rough; },
    /** Show the plain road (true) or the reflecting one; returns a function that puts it back (probe captures). */
    plain(on) {
      const was = [wet.visible, wetSide.visible, basic.visible, basicSide.visible];
      wet.visible = wetSide.visible = !on; basic.visible = basicSide.visible = on;
      return () => { [wet.visible, wetSide.visible, basic.visible, basicSide.visible] = was; };
    },
    /** scale = reflection resolution as a fraction of the drawing buffer (0 = off). */
    setReflection(scale, bufW, bufH) {
      wet.visible = wetSide.visible = scale > 0; basic.visible = basicSide.visible = !wet.visible;
      if (scale > 0) wet.getRenderTarget().setSize(Math.max(64, Math.round(bufW * scale)), Math.max(64, Math.round(bufH * scale)));
    },
  };
}
