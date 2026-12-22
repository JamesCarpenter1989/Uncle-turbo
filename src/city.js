// city.js — 200 m of Yaowarat Road, built once and merged into ~7 draw calls:
//   city (facade atlas)  shophouses, pavements, kerbs, poles, cables, gate, stalls, people
//   signs (sign atlas)   projecting neon signs + gate plaque
//   glow (additive)      halos + fake wet-road reflections
//   road, paint lines, 3D towers, sky backdrop
//
// World axes: the street runs along -Z (you drive from z=0 towards z=-200),
// +X is the driver's right, Y is up. 1 unit = 1 metre.
import * as THREE from 'three';
import { Batch, G, rng, pick, seg } from './kit.js';
import { SHOPS, KIND_LIGHT } from './textures.js';

export const STREET = {
  halfRoad: 7,        // kerb to centre line
  sidewalk: 3,
  zStart: 18,         // buildings begin a little behind the start line
  gateZ: -200,
  loopAt: -197,       // player wraps to z=0 just under the gate (stage 0 only)
  lanes: [-5.25, -1.75, 1.75, 5.25],
  zebraZ: -133,
};

const HALF_PI = Math.PI / 2;
const FLAT = [-HALF_PI, 0, 0]; // rotates a PlaneGeometry to lie on the road, facing up

export function buildCity(scene, tex, M) {
  const R = rng(1888);
  const F = tex.facade, GL = tex.glow;
  const city = new Batch({ shade: 0.45, uv: F.white });
  const signs = new Batch();
  const glow = new Batch();
  const lines = new Batch();
  const towers = new Batch({ shade: 0.3 });

  // -- glow helpers ---------------------------------------------------------
  /** Upright halo facing the chase camera (+Z). */
  const glowV = (x, y, z, w, h, color, k, cell = 'dot') =>
    glow.add(G.plane, { p: [x, y, z], s: [w, h, 1], color, bright: k, uv: GL[cell] });
  /** Reflection lying on the wet road, `len` metres along the street. */
  const glowH = (x, z, w, len, color, k, cell = 'streak', y = 0.03) =>
    glow.add(G.plane, { p: [x, y, z], r: FLAT, s: [w, len, 1], color, bright: k, uv: GL[cell] });

  // -- road -----------------------------------------------------------------
  const roadGeo = new THREE.PlaneGeometry(14.8, 320);
  const road = new THREE.Mesh(roadGeo, M.road);
  tex.asphalt.repeat.set(3, 64);
  road.rotation.x = -HALF_PI; road.position.set(0, 0, -110);
  scene.add(road);

  // lane dashes (3 dividers = 4 lanes, one-way), edge lines, zebra crossing
  const lineCol = () => 0.26 + R() * 0.12; // worn paint, never pure white
  for (const x of [-3.5, 0, 3.5]) {
    for (let z = 34; z > -250; z -= 9) {
      if (Math.abs(z - 1.5 - STREET.zebraZ) < 5.5) continue;
      lines.add(G.plane, { p: [x, 0.012, z - 1.5], r: FLAT, s: [0.14, 3, 1], color: 0xffffff, bright: lineCol() });
    }
  }
  lines.add(G.plane, { p: [-6.55, 0.012, -110], r: FLAT, s: [0.12, 320, 1], color: 0xffd23a, bright: 0.3 });
  lines.add(G.plane, { p: [6.55, 0.012, -110], r: FLAT, s: [0.12, 320, 1], color: 0xffffff, bright: 0.26 });
  for (let x = -6; x <= 6.01; x += 1) {
    lines.add(G.plane, { p: [x, 0.012, STREET.zebraZ], r: FLAT, s: [0.5, 3.6, 1], color: 0xffffff, bright: 0.32 + R() * 0.1 });
  }
  lines.add(G.plane, { p: [0, 0.012, STREET.zebraZ + 3.2], r: FLAT, s: [13, 0.4, 1], color: 0xffffff, bright: 0.32 });

  // -- pavements + red/white kerbs -----------------------------------------
  for (const side of [-1, 1]) {
    for (let z = 34; z > -250; z -= 4) {
      city.add(G.box, { p: [side * 8.55, 0.08, z - 2], s: [3.1, 0.16, 4], uv: F.pave, color: 0xffffff, bright: 0.62, shade: 0.2 });
    }
    for (let z = 34, i = 0; z > -250; z -= 1.5, i++) {
      city.add(G.box, { p: [side * 7.0, 0.09, z - 0.75], s: [0.24, 0.19, 1.5], color: i % 2 ? 0xd81f2a : 0xe8e4dc, bright: i % 2 ? 0.6 : 0.4, shade: 0.3 });
    }
  }

  // -- shophouses -----------------------------------------------------------
  const order = [];
  const nextShop = () => { // shuffle-bag so neighbours differ
    if (!order.length) { for (let i = 0; i < SHOPS.length; i++) order.push(i); order.sort(() => R() - 0.5); }
    return order.pop();
  };
  let count = 0;
  for (const side of [-1, 1]) {
    let z = STREET.zStart;
    while (z > STREET.gateZ - 3) {
      const w = 3.9 + R() * 0.9, h = 11.5 + R() * 4.5, depth = 10;
      const zc = z - w / 2, si = nextShop(), shop = SHOPS[si];
      // front: one quad mapped to its facade in the atlas (brightness >1 lets lit windows bloom)
      city.add(G.plane, { p: [side * 10, h / 2, zc], r: [0, -side * HALF_PI, 0], s: [w, h, 1], uv: F.rects[si], bright: 1.0, shade: 0 });
      // body: sides + roof, plain dark wall
      city.add(G.box, { p: [side * (10.02 + depth / 2), h / 2, zc], s: [depth, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
      // rooftop clutter
      if (R() < 0.45) { // water tank on a stand
        const tx = side * (11.5 + R() * 3);
        city.add(G.cyl, { p: [tx, h + 1.45, zc], s: [0.65, 1.3, 0.65], color: 0x3a4050, bright: 0.7 });
        city.add(G.box, { p: [tx, h + 0.4, zc], s: [1.1, 0.8, 1.1], color: 0x17151f });
      }
      if (R() < 0.35) city.add(G.box, { p: [side * (12 + R() * 2), h + 1.1, zc], s: [2.4, 2.2, w * 0.7], uv: F.wall, bright: 0.5 });
      if (R() < 0.4) { // TV aerial
        city.add(G.box, { p: [side * 10.6, h + 1.6, zc + 1], s: [0.05, 3.2, 0.05], color: 0x0c0c12 });
        city.add(G.box, { p: [side * 10.6, h + 2.9, zc + 1], s: [0.05, 0.05, 1.3], color: 0x0c0c12 });
      }
      // canvas awning over the pavement
      if (shop.lit && R() < 0.4) {
        city.add(G.box, {
          p: [side * 9.1, 3.72, zc], r: [0, 0, side * 0.22], s: [1.9, 0.06, w - 0.3],
          color: pick(R, [0x1f6a48, 0xb01a22, 0x1c4a9a, 0x8a7a5a, 0xd0a020]), bright: 0.5,
        });
      }
      // shop light on the pavement and the kerb lane
      const light = KIND_LIGHT[shop.kind];
      if (light) {
        glowH(side * 8.3, zc, 4.6, w + 1.5, light, 0.22, 'dot', 0.2);
        glowH(side * 5.2, zc + 1, 5, w + 4, light, 0.2);
      }
      z -= w; count++;
    }
  }

  // -- projecting neon signs (the Yaowarat look) ----------------------------
  // Emissive quads + bloom. No real lights: each sign fakes its light with a
  // halo and a colour streak on the wet road.
  const V = tex.sign.signs.filter((s) => s.vertical), Hs = tex.sign.signs.filter((s) => !s.vertical);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const z = 4 - i * 13.4 - R() * 6 + (side > 0 ? -6 : 0);
      const vertical = (i + (side > 0 ? 1 : 0)) % 2 === 0 ? R() < 0.8 : R() < 0.2;
      if (z < STREET.gateZ + 22) continue; // keep the gate clear
      const def = vertical ? V[(i * 3 + (side > 0 ? 5 : 0) + Math.floor(R() * 2)) % V.length] : Hs[(i * 5 + (side > 0 ? 3 : 0) + Math.floor(R() * 2)) % Hs.length];
      const sc = vertical ? 1.2 + R() * 0.55 : 1.0 + R() * 0.4;
      const w = def.w * sc, h = def.h * sc;
      const out = vertical ? 0.4 + R() * 3.0 : 0.3 + R() * 1.6; // gap from the facade
      const x = side * (10 - out - w / 2);
      const y = vertical ? 7 + R() * 3.4 : 5.8 + R() * 3.6;
      signs.add(G.plane, { p: [x, y, z], s: [w, h, 1], uv: def.uv, bright: def.solid ? 0.95 : 1.3 });
      // box body + bracket back to the wall
      city.add(G.box, { p: [x, y, z - 0.14], s: [w + 0.1, h + 0.1, 0.24], color: 0x0a0910, shade: 0.3 });
      for (const by of [y + h * 0.35, y - h * 0.35]) {
        city.add(G.box, { p: [side * (10 - (out + w) / 2), by, z - 0.14], s: [out + w, 0.07, 0.07], color: 0x15131c });
      }
      glowV(x, y, z + 0.05, w * 2.2 + 1.5, h * 1.4 + 1.5, def.glow, 0.13);
      glowH(x * 0.8, z + 7, w * 1.5 + 1.8, 20, def.glow, 0.6);
      glowH(x * 0.55, z + 12, 1.6, 22, def.glow, 0.3);
    }
  }

  // -- utility poles, cable bundles, transformers, sodium lamps -------------
  const SODIUM = 0xff9a3c;
  for (const side of [-1, 1]) {
    const px = side * 7.5;
    const poleZ = [];
    for (let z = 12 + (side > 0 ? -9 : 0); z > -196; z -= 20) poleZ.push(z);
    poleZ.forEach((z, i) => {
      city.add(G.cyl, { p: [px, 4.6, z], s: [0.15, 9.2, 0.15], color: 0x4a4852, bright: 0.6 });
      for (const y of [8.6, 7.7, 6.8]) city.add(G.box, { p: [px, y, z], s: [1.5, 0.09, 0.09], color: 0x1a1820 });
      // coiled spare cable hanging on the pole
      city.add(G.torus, { p: [px - side * 0.3, 6.2 + R(), z + 0.1], r: [0, HALF_PI, 0], s: 0.32 + R() * 0.15, color: 0x050408, shade: 0.2 });
      if (i % 3 === 1) { // transformer
        city.add(G.cyl, { p: [px - side * 0.45, 7.1, z], s: [0.3, 0.85, 0.3], color: 0x5a5e66, bright: 0.6 });
        city.add(G.box, { p: [px - side * 0.2, 7.1, z], s: [0.5, 0.08, 0.08], color: 0x1a1820 });
      }
      // sodium street lamp on an arm over the road
      const lx = px - side * 2.3;
      city.add(G.rod, { ...seg([px, 8.9, z], [lx, 9.35, z], 0.08), color: 0x3a3840 });
      city.add(G.box, { p: [lx, 9.3, z], s: [0.75, 0.1, 0.3], color: SODIUM, bright: 3, shade: 0 });
      glowV(lx, 9.25, z + 0.05, 3.4, 3.4, SODIUM, 0.4);
      glowH(lx, z, 8, 10, SODIUM, 0.16, 'dot');
      glowH(lx * 0.85, z + 8, 2.2, 20, SODIUM, 0.4);
      // cables to the next pole: 6 black lines sagging by different amounts
      const z2 = poleZ[i + 1] ?? z - 20;
      const cables = [[8.65, -0.6], [8.65, 0.6], [7.75, -0.55], [7.75, 0.2], [7.75, 0.6], [6.85, -0.4], [6.85, 0.45]];
      for (const [cy, cx] of cables) {
        const sag = 0.35 + R() * 1.0, thick = R() < 0.25 ? 0.11 : 0.06, N = 6;
        let prev = [px + cx, cy, z];
        for (let k = 1; k <= N; k++) {
          const t = k / N;
          const pt = [px + cx, cy - sag * 4 * t * (1 - t), z + (z2 - z) * t];
          city.add(G.rod, { ...seg(prev, pt, thick), color: 0x040306, shade: 0.15 });
          prev = pt;
        }
      }
      // every other pole throws a couple of lines across the street
      if (i % 2 === 0) {
        for (let c = 0; c < 2; c++) {
          const y0 = 7.6 + c * 0.9, zb = z - 6 - R() * 8, sag = 0.5 + R() * 0.8, N = 8;
          let prev = [px, y0, z];
          for (let k = 1; k <= N; k++) {
            const t = k / N;
            const pt = [px - side * 15 * t, y0 - sag * 4 * t * (1 - t), z + (zb - z) * t];
            city.add(G.rod, { ...seg(prev, pt, 0.055), color: 0x040306, shade: 0.15 });
            prev = pt;
          }
        }
      }
    });
  }

  // -- wet road: puddles + long sheens --------------------------------------
  for (let i = 0; i < 34; i++) {
    glowH(-6.3 + R() * 12.6, 14 - R() * 215, 1.2 + R() * 2.2, 2 + R() * 3.5,
      pick(R, [0x8a3aa8, 0xb0407a, 0x4a7ac0, 0xc07a40]), 0.07 + R() * 0.1, 'puddle');
  }
  glowH(0, -150, 8, 130, 0xffb050, 0.3);         // the gate, reflected down the street
  glowH(0, -100, 15, 220, 0x8a2a90, 0.14, 'dot'); // sky glow on wet asphalt

  buildGate(city, signs, glowV, glowH, tex);
  buildStreetLife(city, glowV, glowH, R);
  buildTowers(towers, glowV, R);

  // -- assemble -------------------------------------------------------------
  const group = new THREE.Group();
  group.name = 'city';
  const meshes = [
    city.build(M.city, 'city'), signs.build(M.sign, 'signs'),
    lines.build(M.paintLines, 'roadPaint'), towers.build(M.tower, 'towers'),
  ];
  const glowMesh = glow.build(M.glow, 'cityGlow');
  glowMesh.renderOrder = 2;
  meshes.push(glowMesh);
  for (const m of meshes) { m.matrixAutoUpdate = false; m.frustumCulled = false; group.add(m); }

  // sky backdrop: a tall cylinder painted with the far skyline
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(720, 720, 800, 40, 1, true), M.sky);
  sky.position.set(0, 400 - 30, -100);
  sky.renderOrder = -1; sky.frustumCulled = false;
  group.add(sky);

  scene.add(group);
  return { group, buildingCount: count };
}

// ---------------------------------------------------------------------------
// Chinatown gate
// ---------------------------------------------------------------------------
function buildGate(city, signs, glowV, glowH, tex) {
  const z = STREET.gateZ;
  const RED = 0xd4161e, GOLDC = 0xf2b422, TEAL = 0x1f8a78;
  const up = { shade: 0.35 }; // gate is floodlit: keep it bright and warm
  // four pillars: tall inner pair at the kerbs, shorter outer pair on the pavements
  for (const s of [-1, 1]) {
    city.add(G.box, { p: [s * 7.6, 4.6, z], s: [1.15, 9.2, 1.15], color: RED, bright: 1.25, ...up });
    city.add(G.box, { p: [s * 7.6, 0.5, z], s: [1.6, 1.0, 1.6], color: 0x9a948c, bright: 0.9 });
    city.add(G.box, { p: [s * 7.6, 8.3, z], s: [1.3, 0.3, 1.3], color: GOLDC, bright: 1.5, ...up });
    city.add(G.box, { p: [s * 7.6, 1.25, z], s: [1.3, 0.25, 1.3], color: GOLDC, bright: 1.4, ...up });
    city.add(G.box, { p: [s * 10.4, 3.4, z], s: [0.8, 6.8, 0.8], color: RED, bright: 1.1, ...up });
    city.add(G.box, { p: [s * 10.4, 0.4, z], s: [1.2, 0.8, 1.2], color: 0x9a948c, bright: 0.8 });
    // side beam + side roof
    city.add(G.box, { p: [s * 9.2, 6.6, z], s: [3.6, 0.7, 0.8], color: TEAL, bright: 1.1, ...up });
    gateRoof(city, s * 9.4, 7.1, z, 4.6, 0.8);
    // red lanterns
    for (const lx of [5.2, 3.2]) {
      city.add(G.sph, { p: [s * lx, 7.0, z + 0.3], s: [0.42, 0.5, 0.42], color: 0xff3020, bright: 2.6, shade: 0.2 });
      city.add(G.box, { p: [s * lx, 7.75, z + 0.3], s: [0.04, 0.5, 0.04], color: 0x201010 });
      glowV(s * lx, 7.0, z + 0.8, 2.6, 2.6, 0xff4020, 0.5);
    }
  }
  // main beams across the road
  city.add(G.box, { p: [0, 8.9, z], s: [16.4, 1.0, 0.95], color: RED, bright: 1.3, ...up });
  city.add(G.box, { p: [0, 9.55, z], s: [16.8, 0.28, 1.1], color: GOLDC, bright: 1.5, ...up });
  city.add(G.box, { p: [0, 10.2, z], s: [15.6, 1.0, 0.85], color: TEAL, bright: 1.15, ...up });
  // painted bracket blocks under the eaves
  for (let x = -7; x <= 7; x += 1) city.add(G.box, { p: [x, 10.95, z], s: [0.5, 0.5, 1.5], color: x % 2 ? RED : 0x2456c8, bright: 1.2, ...up });
  gateRoof(city, 0, 11.3, z, 19, 1.25);
  // upper tier
  city.add(G.box, { p: [0, 12.9, z], s: [8.4, 1.2, 0.8], color: RED, bright: 1.3, ...up });
  gateRoof(city, 0, 13.6, z, 11, 1.05);
  // plaque: เยาวราช
  signs.add(G.plane, { p: [0, 8.95, z + 0.62], s: [6.4, 2.0, 1], uv: tex.sign.decals.plaque, bright: 1.05 });
  city.add(G.box, { p: [0, 8.95, z + 0.5], s: [6.7, 2.25, 0.2], color: GOLDC, bright: 1.6, shade: 0.2 });
  // warm floodlight glow + its reflection
  glowV(0, 8.5, z + 1.2, 40, 24, 0xffa040, 0.22);
  glowV(0, 11, z + 1.3, 22, 8, 0xffd080, 0.12);
  glowH(0, z + 12, 14, 30, 0xff9030, 0.4);
}

/** Golden tiled roof with upturned eaves, from boxes. cx,y = centre of the eave line. */
function gateRoof(city, cx, y, z, width, k) {
  const TILE = 0xf0a818, TILE2 = 0xd88a10, RIDGE = 0x1f8a78, o = { shade: 0.5 };
  city.add(G.box, { p: [cx, y + 0.12 * k, z], s: [width, 0.24 * k, 3.4 * k], color: TILE, bright: 1.55, ...o });
  city.add(G.box, { p: [cx, y + 0.42 * k, z], s: [width * 0.93, 0.36 * k, 2.4 * k], color: TILE2, bright: 1.5, ...o });
  city.add(G.box, { p: [cx, y + 0.8 * k, z], s: [width * 0.86, 0.4 * k, 1.3 * k], color: TILE, bright: 1.55, ...o });
  city.add(G.box, { p: [cx, y + 1.15 * k, z], s: [width * 0.8, 0.36 * k, 0.4 * k], color: RIDGE, bright: 1.3, ...o });
  // tile ribs running down the slope (front only: that is what the camera sees)
  for (let x = -width / 2 + 0.4; x < width / 2; x += 0.8) {
    city.add(G.box, { p: [cx + x, y + 0.3 * k, z + 1.2 * k], r: [0.5, 0, 0], s: [0.16, 0.12, 1.5 * k], color: 0xffc83a, bright: 1.6, ...o });
  }
  for (const s of [-1, 1]) {
    // upturned eave tips + ridge finials
    city.add(G.box, { p: [cx + s * (width / 2 + 0.55 * k), y + 0.42 * k, z], r: [0, 0, s * 0.5], s: [1.7 * k, 0.22 * k, 3.4 * k], color: TILE, bright: 1.55, ...o });
    city.add(G.box, { p: [cx + s * (width / 2 + 1.3 * k), y + 0.98 * k, z], r: [0, 0, s * 0.95], s: [0.9 * k, 0.18 * k, 2.6 * k], color: 0xffc83a, bright: 1.7, ...o });
    city.add(G.box, { p: [cx + s * width * 0.4, y + 1.5 * k, z], r: [0, 0, s * 0.6], s: [0.9 * k, 0.3 * k, 0.3 * k], color: 0xffc83a, bright: 1.7, ...o });
  }
}

// ---------------------------------------------------------------------------
// Street life: food stalls + pedestrians (static in stage 0, merged into `city`)
// ---------------------------------------------------------------------------
const SHIRTS = [0xe8e2d4, 0xc23a3a, 0x3a6ac2, 0xe0b040, 0x4aa878, 0xd070a0, 0x8a8a92, 0xf0f0f0, 0x2a2a30, 0xff7a3a];
const PANTS = [0x1a1c28, 0x2a3048, 0x3a3028, 0x101014, 0x4a4a52];
const SKIN = [0xc08a60, 0xa8744e, 0xd0a078, 0x8f5f3e];

/** Low-poly person. ry = facing (0 = facing -Z, away from the start line). */
export function addPerson(b, x, z, ry, R, o = {}) {
  const k = 0.92 + R() * 0.14, cs = Math.cos(ry), sn = Math.sin(ry);
  const shirt = o.shirt ?? pick(R, SHIRTS), pants = pick(R, PANTS), skin = pick(R, SKIN);
  const y0 = o.y ?? 0.16, sit = !!o.sit;
  const at = (lx, ly, lz) => [x + (lx * cs + lz * sn) * k, y0 + ly * k, z + (-lx * sn + lz * cs) * k];
  const part = (g, lp, s, color, bright = 0.75) => b.add(g, { p: at(...lp), r: [0, ry, 0], s: s.map((v) => v * k), color, bright: bright * (o.dim ?? 0.8) });
  const hip = sit ? 0.45 : 0.85;
  if (sit) { // thighs forward, shins down
    for (const sx of [-0.1, 0.1]) { part(G.box, [sx, 0.5, -0.2], [0.14, 0.14, 0.45], pants); part(G.box, [sx, 0.24, -0.4], [0.12, 0.46, 0.13], pants); }
  } else {
    const stride = (R() - 0.5) * 0.3;
    part(G.box, [-0.1, 0.43, stride], [0.15, 0.86, 0.17], pants); part(G.box, [0.1, 0.43, -stride], [0.15, 0.86, 0.17], pants);
  }
  part(G.box, [0, hip + 0.3, 0], [0.4, 0.6, 0.23], shirt);
  part(G.box, [-0.26, hip + 0.28, 0], [0.1, 0.56, 0.12], shirt); part(G.box, [0.26, hip + 0.28, 0], [0.1, 0.56, 0.12], shirt);
  part(G.sph, [0, hip + 0.76, 0], [0.115, 0.13, 0.12], skin, 0.8);
  part(G.sph, [0, hip + 0.8, 0.02], [0.122, 0.11, 0.125], pick(R, [0x0c0a0a, 0x1a1210, 0x2a2a2e, 0x555558]), 0.6); // hair
}

function addStall(b, glowV, glowH, x, z, R) {
  const canopy = pick(R, [0xd0202a, 0x1f5fd0, 0xe8b020, 0x1f8a48, 0xe85a9a]);
  const STEEL = 0x9aa2aa;
  // cart
  b.add(G.box, { p: [x, 0.62, z], s: [1.7, 0.8, 0.85], color: STEEL, bright: 0.8 });
  b.add(G.box, { p: [x, 1.04, z], s: [1.8, 0.05, 0.95], color: 0xc8ced4, bright: 0.9 });
  for (const sx of [-0.7, 0.7]) b.add(G.cyl, { p: [x + sx, 0.2, z + 0.3], r: [0, 0, HALF_PI], s: [0.2, 0.08, 0.2], color: 0x101012 });
  // lit glass case full of food
  b.add(G.box, { p: [x - 0.25, 1.36, z], s: [1.1, 0.6, 0.7], color: 0xfff0c0, bright: 1.5, shade: 0.15 });
  for (const sx of [-0.8, 0.3]) for (const sz of [-0.35, 0.35]) b.add(G.box, { p: [x + sx, 1.36, z + sz], s: [0.04, 0.62, 0.04], color: 0x30343a });
  b.add(G.box, { p: [x - 0.25, 1.68, z], s: [1.16, 0.04, 0.76], color: 0x30343a });
  b.add(G.cyl, { p: [x + 0.6, 1.22, z], s: [0.2, 0.3, 0.2], color: 0x70787e, bright: 0.9 }); // stock pot
  // umbrella + bare bulb
  b.add(G.box, { p: [x + 0.2, 1.5, z - 0.5], s: [0.05, 3.0, 0.05], color: 0x8a8f96 });
  b.add(G.cone, { p: [x + 0.2, 3.0, z - 0.2], s: [1.7, 0.6, 1.7], color: canopy, bright: 0.75, shade: 0.5 });
  b.add(G.sph, { p: [x + 0.2, 2.45, z + 0.1], s: 0.07, color: 0xfff2c8, bright: 6, shade: 0 });
  glowV(x + 0.2, 2.4, z + 0.4, 2.6, 2.6, 0xffd890, 0.55);
  glowH(x, z + 0.8, 5.5, 5.5, 0xffd890, 0.25, 'dot', 0.2);
  glowH(x, z + 5, 2.2, 9, 0xffd890, 0.14);
  // folding table + plastic stools
  const tx = x - 1.9, tz = z + 0.2;
  b.add(G.box, { p: [tx, 0.86, tz], s: [0.8, 0.04, 0.8], color: 0xb8bec4, bright: 0.85 });
  b.add(G.box, { p: [tx, 0.5, tz], s: [0.06, 0.7, 0.06], color: 0x50555a });
  const stools = [[-0.6, 0], [0.6, 0], [0, 0.65], [0, -0.65]];
  stools.forEach(([sx, sz], i) => {
    b.add(G.cyl, { p: [tx + sx, 0.37, tz + sz], s: [0.17, 0.42, 0.17], taper: [0.8, 0.8], color: i % 2 ? 0xd0202a : 0x2060d0, bright: 0.75 });
    if (R() < 0.6) addPerson(b, tx + sx, tz + sz, Math.atan2(sx, sz), R, { sit: true });
  });
  addPerson(b, x + 0.1, z - 0.75, Math.PI, R, { shirt: 0xf0f0f0 }); // vendor behind the cart
}

function buildStreetLife(b, glowV, glowH, R) {
  // night-market stalls: a few on the pavements, a few parked in the kerb lane
  for (const [x, z] of [[-8.6, -14], [8.5, -38], [6.2, -74], [-8.6, -100], [8.5, -122], [-6.3, -158], [8.5, -176]]) {
    addStall(b, glowV, glowH, x, z, R);
  }
  // pedestrians along both pavements
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    addPerson(b, side * (7.9 + R() * 1.7), 8 - R() * 200, R() < 0.5 ? 0 : Math.PI + (R() - 0.5), R);
  }
  // a small group waiting at the zebra crossing
  for (const [x, dz] of [[-7.6, 0.4], [-8.1, -0.5], [7.7, 0.2], [7.5, -0.9], [8.2, 0.9]]) {
    addPerson(b, x, STREET.zebraZ + dz, x < 0 ? -HALF_PI : HALF_PI, R);
  }
}

// ---------------------------------------------------------------------------
// 3D towers behind the shophouses (real geometry -> parallax as you drive)
// ---------------------------------------------------------------------------
function buildTowers(b, glowV, R) {
  const add = (x, z, w, d, h, bright) => {
    const tint = pick(R, [0xffffff, 0xffd8c0, 0xc8d8ff, 0xffc0e8]);
    b.add(G.box, { p: [x, h / 2, z], s: [w, h, d], color: tint, bright, uv: [0, 0, Math.round(w / 12), Math.round(h / 12)] });
    if (h > 70) { // red aircraft-warning light
      glowV(x, h + 1.5, z, 9, 9, 0xff2010, 1.2);
      glowV(x, h + 1.5, z, 2.2, 2.2, 0xff6040, 3);
    }
  };
  for (const side of [-1, 1]) {
    for (let z = 30; z > -330; z -= 26 + R() * 22) {
      add(side * (34 + R() * 46), z, 16 + R() * 12, 16 + R() * 12, 42 + R() * 80, 1.0);
    }
  }
  // the cluster seen through and above the gate
  for (const [x, z, h] of [[-52, -400, 170], [34, -440, 230], [84, -380, 130], [-110, -430, 190], [130, -450, 160], [-14, -520, 150]]) {
    add(x, z, 24 + R() * 10, 24, h, 4);
  }
}
