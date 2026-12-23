// materials.js — the whole game shares this small set of materials.
// City = baked lighting (painted into textures / vertex colours); on High and
//        Ultra it also gets a PBR sheen (normal + roughness maps, env reflections).
// Vehicles = one clear-coated PBR material with per-vertex roughness / metalness / emissive / clear coat.
import * as THREE from 'three';

export function buildMaterials(tex) {
  const M = {};
  // Facade atlas. Flat-coloured city parts sample its white swatch + vertex colour.
  // High / Ultra: "baked + sheen". The painted night lighting still drives the
  // look (it is fed in as emissive), but the surface is a real PBR surface with
  // a normal map and a roughness map, so window glass, tiles, shutters and wet
  // pavers catch the neon environment and the key light as you drive past.
  const baked = (t) => {
    const m = new THREE.MeshStandardMaterial({
      map: t.texture, vertexColors: true, normalMap: t.normal, roughnessMap: t.rough,
      roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.85, 0.85),
    });
    m.envMapIntensity = 0.8;
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance = diffuseColor.rgb;\n  diffuseColor.rgb *= 0.22;',
      );
    };
    m.customProgramCacheKey = () => 'cityBaked';
    return m;
  };
  M.cityBasic = new THREE.MeshBasicMaterial({ map: tex.facade.texture, vertexColors: true }); // Low tier
  M.city = baked(tex.facade);
  // Shop atlas: interiors, shutters, shop furniture, stalls, street clutter (shoptex.js). Same two materials.
  M.shopBasic = new THREE.MeshBasicMaterial({ map: tex.shop.texture, vertexColors: true });
  M.shop = baked(tex.shop);
  // Neon signs + decals. Vertex colour carries the HDR brightness (>1 blooms).
  // polygonOffset: sign faces and road decals always win the depth test against the box / road just behind them.
  M.sign = new THREE.MeshBasicMaterial({
    map: tex.sign.texture, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3,
  });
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
  // vertex shader from the `anim` attribute [pivotX, pivotZ, phase, walkSpeed] (in the cluster's own space: crowd.js).
  M.uTime = { value: 0 };
  // stage 1: where the tuk-tuk is [x, z, vx, vz]. Pedestrians hop out of its way (no collisions, no gore: comedy only).
  M.uPlayer = { value: new THREE.Vector4(0, 9999, 0, 0) };
  M.people = new THREE.MeshBasicMaterial({ map: tex.people.texture, vertexColors: true });
  M.people.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = M.uTime;
    shader.uniforms.uPlayer = M.uPlayer;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 anim;
attribute vec4 rig;
uniform float uTime;
uniform vec4 uPlayer;
vec2 utRot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 nrm = normal;
    float ph = anim.z, part = rig.x;
    float wz = anim.y, wx = 0.0; // where this person is along / across the pavement right now
    if (abs(anim.w) < 0.01) {            // standing / sitting: shift weight, breathe, look about
      float hgt = max(transformed.y - (part > 9.5 ? rig.y : 0.16), 0.0);
      float s1 = sin(uTime * 0.9 + ph), s2 = sin(uTime * 0.57 + ph * 1.7);
      transformed.x += (s1 * 0.016 + s2 * 0.008) * hgt;
      transformed.z += (s2 * 0.013 + sin(uTime * 0.31 + ph * 2.3) * 0.008) * hgt;
      transformed.y += sin(uTime * 1.7 + ph) * 0.005 * smoothstep(0.75, 1.3, hgt);
    } else {                             // walking: hips, knees, shoulders and elbows turn about their joints
      float dir = sign(anim.w);
      float cyc = uTime * 4.7 * abs(anim.w) + ph;
      float sw = sin(cyc) * rig.z;
      if (part > 0.5 && part < 2.5) {    // leg: swings from the hip, the knee folds as the foot comes through
        if (part > 1.5) {
          float flex = (0.08 + 0.95 * smoothstep(-0.15, 1.0, cos(cyc) * rig.z)) * dir;
          vec2 q = utRot(transformed.yz - vec2(rig.w, anim.y), -flex);
          transformed.yz = vec2(rig.w, anim.y) + q; nrm.yz = utRot(nrm.yz, -flex);
        }
        float a = dir * (sw * 0.46 + 0.04);
        vec2 q = utRot(transformed.yz - vec2(rig.y, anim.y), a);
        transformed.yz = vec2(rig.y, anim.y) + q; nrm.yz = utRot(nrm.yz, a);
      } else if (part > 2.5 && part < 4.5) { // arm: opposite to the leg on its side, elbow a little bent
        if (part > 3.5) {
          float bend = (0.22 + 0.3 * max(-sw, 0.0)) * dir;
          vec2 q = utRot(transformed.yz - vec2(rig.w, anim.y), bend);
          transformed.yz = vec2(rig.w, anim.y) + q; nrm.yz = utRot(nrm.yz, bend);
        }
        float a = -dir * sw * 0.36;
        vec2 q = utRot(transformed.yz - vec2(rig.y, anim.y), a);
        transformed.yz = vec2(rig.y, anim.y) + q; nrm.yz = utRot(nrm.yz, a);
      } else {                           // body: counter-rotates a touch and leans into the walk
        float tw = sin(cyc) * 0.05 * smoothstep(0.9, 1.4, transformed.y);
        transformed.z += tw * (transformed.x - anim.x) * dir - dir * 0.03 * max(transformed.y - 1.0, 0.0);
      }
      transformed.y += (0.5 - 0.5 * cos(cyc * 2.0)) * 0.022;
      // strolling up and down a beat of +-12 m (crowd.js WALK_RANGE); at the ends they step into / out of a shop
      wz = mod(anim.y - anim.w * uTime + 12.0, 24.0) - 12.0;
      transformed.z += wz - anim.y;
      wx = smoothstep(8.5, 11.5, abs(wz)) * 4.4;
      transformed.x += wx;
    }
    {                                    // the tuk-tuk is coming: jump clear (sideways, with a little hop), then wander back
      // (people are instanced clusters: bring the tuk-tuk into the cluster's own space)
      #ifdef USE_BATCHING
        mat4 utIM = batchingMatrix;   // (stage 6: the crowd is one BatchedMesh; the cluster's matrix comes from its texture)
      #else
        mat4 utIM = instanceMatrix;
      #endif
      mat3 rt = transpose(mat3(utIM));
      vec2 pl = (rt * (vec3(uPlayer.x, 0.0, uPlayer.y) - utIM[3].xyz)).xz;
      vec2 pv = (rt * vec3(uPlayer.z, 0.0, uPlayer.w)).xz;
      vec2 me = vec2(anim.x + wx, wz);
      float fast = clamp(length(pv) / 8.0, 0.0, 1.0);
      vec2 d = me - (pl + pv * 0.28);   // from where the tuk-tuk will be in a moment
      float dist = length(d);
      float reach = 1.5 + 1.3 * fast;
      float c = 1.0 - smoothstep(reach * 0.45, reach, dist);
      if (c > 0.0) {
        vec2 dir = dist > 0.05 ? d / dist : vec2(1.0, 0.0);
        dir = normalize(dir + vec2(0.35, 0.0)); // prefer the shop side (+x in a cluster)
        transformed.xz += dir * c * (1.2 + 0.7 * fast);
        transformed.y += sin(c * 3.14159) * (0.1 + 0.3 * fast) + c * 0.05 * fast;
      }
    }
    // street lighting: warm shop light from the facade side, neon from the road side, sodium from above
    float sx = 1.0;
    vec3 lit = vec3(0.42, 0.38, 0.56) * (0.8 + 0.2 * nrm.y)
      + vec3(1.0, 0.76, 0.52) * max(dot(nrm, normalize(vec3(sx * 0.9, 0.25, 0.25))), 0.0) * 0.85
      + vec3(0.95, 0.4, 0.8) * max(dot(nrm, normalize(vec3(-sx * 0.8, 0.3, 0.5))), 0.0) * 0.42
      + vec3(1.0, 0.7, 0.4) * max(nrm.y, 0.0) * 0.22;
    vColor.rgb *= lit;
  }`);
  };
  M.people.customProgramCacheKey = () => 'people4';
  // STAGE 3: people who cross the road are moved one by one from traffic.js: the same shader (walk cycle, jump-clear),
  // without the stroll up and down the pavement.
  M.walker = new THREE.MeshBasicMaterial({ map: tex.people.texture, vertexColors: true });
  M.walker.onBeforeCompile = (shader) => {
    M.people.onBeforeCompile(shader);
    const a = shader.vertexShader.indexOf('wz = mod(anim.y'), b = shader.vertexShader.indexOf('transformed.x += wx;', a);
    if (a > 0 && b > a) shader.vertexShader = shader.vertexShader.slice(0, a) + shader.vertexShader.slice(b + 'transformed.x += wx;'.length);
  };
  M.walker.customProgramCacheKey = () => 'walker1';
  M.road = new THREE.MeshBasicMaterial({ map: tex.asphalt.albedo, color: 0x8c86b4 }); // Low tier road
  // Road paint sits a hair above the asphalt; polygonOffset stops z-fighting far away.
  M.paintLines = new THREE.MeshBasicMaterial({
    map: tex.paint, alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  M.tower = new THREE.MeshBasicMaterial({ map: tex.tower, vertexColors: true });
  M.sky = new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false, depthWrite: false });
  // Vehicles: ONE lit material for everything. Roughness / metalness / emissive /
  // clear coat come from the per-vertex `pbr` attribute (kit.js MAT presets), colour
  // from vertex colours x the vehicle atlas, surface relief + roughness breakup from
  // the atlas' detail map. So lacquered paint, chrome, glass, rubber, skin and lamps
  // all live in a single mesh per vehicle. Reflections: two PMREM probes of the real
  // street, cross-faded (probe.js), so the neon slides over the bodywork as you drive.
  M.envMix = { value: 0 };
  M.envB = { value: null };
  M.probeA = { value: new THREE.Vector3() }; M.probeB = { value: new THREE.Vector3() }; // where each probe was captured
  M.frameA = { value: new THREE.Vector4(1, 0, 0, 10.3) }; M.frameB = { value: new THREE.Vector4(1, 0, 0, 10.3) }; // the street at each probe (road space)
  M.envBox = { value: 0 };                                                              // 1 = parallax-correct the probes
  const vehOpts = () => ({
    map: tex.veh.texture, normalMap: tex.veh.detail, normalScale: new THREE.Vector2(1, 1), vertexColors: true,
    clearcoat: 1, clearcoatRoughness: 0.05,
  });
  M.veh = pbrPatch(new THREE.MeshPhysicalMaterial(vehOpts()), M);
  M.veh.envMapIntensity = 2.0;
  M.vehGlass = pbrPatch(new THREE.MeshPhysicalMaterial({ ...vehOpts(), clearcoat: 0, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide }), M);
  M.vehGlass.envMapIntensity = 2.0;
  // The hero driver: same per-vertex PBR shader on his own atlas (skin, vest, tattoos, gold), with a faint sweat sheen.
  M.chara = pbrPatch(new THREE.MeshPhysicalMaterial({
    map: tex.chara.texture, normalMap: tex.chara.detail, normalScale: new THREE.Vector2(1, 1), vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.3,
  }), M);
  M.chara.envMapIntensity = 1.0;
  /** a / b = PMREM textures of the same size; vehicles show mix(a, b, M.envMix.value). */
  M.setVehicleEnv = (a, b) => { M.veh.envMap = M.vehGlass.envMap = M.chara.envMap = a; M.envB.value = b || a; };
  /** Low tier: no clear-coat layer (one reflection lookup less per pixel). */
  M.setVehicleQuality = (lit) => { const cc = lit ? 1 : 0; if (M.veh.clearcoat !== cc) { M.veh.clearcoat = cc; M.veh.needsUpdate = true; } };
  return M;
}

/** Per-vertex roughness / metalness / emissive / clear coat (`pbr` attribute) + detail map + cross-faded environment. */
export function pbrPatch(mat, M) {
  const C = THREE.ShaderChunk;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.envMapB = M.envB;
    shader.uniforms.uEnvMix = M.envMix;
    shader.uniforms.uProbeA = M.probeA; shader.uniforms.uProbeB = M.probeB; shader.uniforms.uEnvBox = M.envBox;
    shader.uniforms.uFrameA = M.frameA; shader.uniforms.uFrameB = M.frameB;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 pbr;\nvarying vec4 vPbr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPbr = pbr;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vPbr;\nuniform float uEnvMix;')
      // detail map blue = roughness multiplier (0.5 = x1)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp( vPbr.x * texture2D( normalMap, vNormalMapUv ).b * 2.0, 0.045, 1.0 );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vPbr.y;')
      // detail map red/green = normal xy (z is rebuilt, blue is taken)
      .replace('#include <normal_fragment_maps>', C.normal_fragment_maps.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec3 mapN = vec3( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0, 0.0 );\n\tmapN.z = sqrt( max( 1.0 - dot( mapN.xy, mapN.xy ), 0.04 ) );'))
      // the lacquer follows the panel relief a little (hammered panels break the highlight up)
      .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\n  clearcoatNormal = normalize( mix( nonPerturbedNormal, normal, 0.3 ) );\n#endif')
      // (lacquer F0 raised from 0.04 to 0.1: an arcade cheat so the neon reads in the paint head-on, not only at grazing angles)
      .replace('#include <lights_physical_fragment>', C.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * vPbr.w;').replace('material.clearcoatF0 = vec3( 0.04 );', 'material.clearcoatF0 = vec3( 0.1 );'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vPbr.z;\n  diffuseColor.rgb *= 1.0 - min(vPbr.z, 1.0);')
      // Two environment probes, cross-faded. Reflections are parallax-corrected against a box
      // the size of the street (facades at x = +-10.3, road at y = 0), so signs and shopfronts
      // slide over the paint at the right speed as the vehicle moves between probe captures,
      // and the two probes agree with each other while they cross-fade (no ghosting).
      .replace('#include <envmap_physical_pars_fragment>', `#ifdef ENVMAP_TYPE_CUBE_UV
  uniform sampler2D envMapB;
  uniform vec3 uProbeA, uProbeB;
  uniform vec4 uFrameA, uFrameB;
  uniform float uEnvBox;
  // fr = the street at the probe: ( cos, sin of its heading, the probe's offset from the centre line, half the street's width )
  vec3 utBox( vec3 dir, vec3 wp, vec3 probe, vec4 fr ) {
    vec3 rel = wp - probe;
    vec3 ld = vec3( dir.x * fr.x + dir.z * fr.y, dir.y, dir.z * fr.x - dir.x * fr.y );
    vec3 lp = vec3( rel.x * fr.x + rel.z * fr.y, wp.y, rel.z * fr.x - rel.x * fr.y );
    vec3 d = ld + step( abs( ld ), vec3( 1e-5 ) ) * 1e-5;
    vec3 bmin = vec3( - fr.w - fr.z, -0.02, -90.0 ), bmax = vec3( fr.w - fr.z, 45.0, 90.0 );
    vec3 t = max( ( bmax - lp ) / d, ( bmin - lp ) / d );
    vec3 hit = lp + d * max( min( t.x, min( t.y, t.z ) ), 0.0 );
    hit.y -= probe.y;
    return normalize( vec3( hit.x * fr.x - hit.z * fr.y, hit.y, hit.x * fr.y + hit.z * fr.x ) );
  }
  vec4 utEnv( vec3 dir, float rough ) {
    vec4 a = textureCubeUV( envMap, dir, rough );
    if ( uEnvMix > 0.002 ) a = mix( a, textureCubeUV( envMapB, dir, rough ), uEnvMix );
    return a;
  }
  vec4 utEnvRefl( vec3 dir, float rough ) {
    if ( uEnvBox < 0.5 ) return textureCubeUV( envMap, dir, rough );
    vec3 wp = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
    vec4 a = textureCubeUV( envMap, utBox( dir, wp, uProbeA, uFrameA ), rough );
    if ( uEnvMix > 0.002 ) a = mix( a, textureCubeUV( envMapB, utBox( dir, wp, uProbeB, uFrameB ), rough ), uEnvMix );
    return a;
  }
#endif
` + C.envmap_physical_pars_fragment
        .replace('textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 )', 'utEnv( envMapRotation * worldNormal, 1.0 )')
        .replace('textureCubeUV( envMap, envMapRotation * reflectVec, roughness )', 'utEnvRefl( envMapRotation * reflectVec, roughness )'));
  };
  mat.customProgramCacheKey = () => 'pbrPatch5';
  return mat;
}
