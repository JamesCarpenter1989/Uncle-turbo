// city.js — 200 m of Yaowarat Road, built once and merged into a few draw calls:
//   city (facade atlas)   shophouses, pavements, kerbs, poles, cables, gate
//   shop / props (shop atlas)  shop recesses + interiors, shutters, awnings; shop furniture, stalls, street clutter
//   people (people atlas) pedestrians, walked / swayed and lit in the vertex shader (human.js)
//   signs (sign atlas)    projecting neon signs, gate plaque, manholes, lane arrows
//   glow / glowRoad       halos + fake wet-road streaks (streaks dim when real reflections are on)
//   road paint, 3D towers, sky backdrop; the road itself lives in road.js
//
// World axes: the street runs along -Z (you drive from z=0 towards z=-200),
// +X is the driver's right, Y is up. 1 unit = 1 metre.
import * as THREE from 'three';
import { Batch, G, rng, pick, seg, rbox, tube, lathe } from './kit.js';
import { SHOPS, KIND_LIGHT } from './textures.js';
import { addPerson } from './human.js';
import { buildRoad } from './road.js';
import { buildDynamicProps } from './props.js';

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
  const F = tex.facade, GL = tex.glow, SD = tex.sign.decals;
  // flat-coloured parts sample a grimy painted-surface tile (never a dead-flat colour); glowing parts stay clean
  const city = new Batch({ shade: 0.45, uv: F.grime, uvHot: F.white });
  const S = tex.shop.rects;
  // shop atlas batches: `shopB` = shop recesses (back-wall pictures, side walls, shutters, awnings), `props` = small
  // street clutter and shop furniture (not drawn in the road reflection)
  const shopB = new Batch({ shade: 0.3, uv: S.grime, uvHot: S.white });
  const props = new Batch({ shade: 0.45, uv: S.grime, uvHot: S.white });
  const PT = tex.people.rects; // people have their own atlas (faces, skin, hair, clothes) and are lit in their vertex shader
  const people = new Batch({ shade: 0, uv: PT.white, anim: true });   // standing / sitting (sway)
  const walkers = new Batch({ shade: 0, uv: PT.white, anim: true });  // strolling: they roam the whole street, so never culled
  people.T = walkers.T = PT;
  const signs = new Batch();
  const glow = new Batch(), glowRoad = new Batch();
  const lines = new Batch();
  const towers = new Batch({ shade: 0.3 });
  // stage 1 physics: fixed things to bump into, and the light props that scatter (drawn instanced, see props.js)
  const phys = { obstacles: [], props: [] };

  // -- glow helpers ---------------------------------------------------------
  /** Upright halo facing the chase camera (+Z). */
  const glowV = (x, y, z, w, h, color, k, cell = 'dot') =>
    glow.add(G.plane, { p: [x, y, z], s: [w, h, 1], color, bright: k, uv: GL[cell] });
  /** Reflection lying on the wet road, `len` metres along the street. `pool` = light pool (kept at full strength). */
  const glowH = (x, z, w, len, color, k, cell = 'streak', y = 0.03) =>
    (cell === 'streak' || cell === 'puddle' ? glowRoad : glow).add(G.plane, { p: [x, y, z], r: FLAT, s: [w, len, 1], color, bright: k, uv: GL[cell] });

  // -- road -------------------------------------------------------------------
  const road = buildRoad(scene, tex, M);

  // lane dashes (3 dividers = 4 lanes, one-way), edge lines, zebra crossing, arrows
  const lineCol = () => 0.26 + R() * 0.12; // worn paint, never pure white
  for (const x of [-3.5, 0, 3.5]) {
    for (let z = 34; z > -262; z -= 9) {
      if (Math.abs(z - 1.5 - STREET.zebraZ) < 5.5) continue;
      lines.add(G.plane, { p: [x, 0.012, z - 1.5], r: FLAT, s: [0.14, 3, 1], color: 0xffffff, bright: lineCol() });
    }
  }
  for (let z = 34; z > -262; z -= 4) {
    lines.add(G.plane, { p: [-6.55, 0.012, z - 2], r: FLAT, s: [0.12, 4, 1], color: 0xffd23a, bright: 0.3 });
    lines.add(G.plane, { p: [6.55, 0.012, z - 2], r: FLAT, s: [0.12, 4, 1], color: 0xffffff, bright: 0.26 });
  }
  for (let x = -6; x <= 6.01; x += 1) {
    lines.add(G.plane, { p: [x, 0.012, STREET.zebraZ], r: FLAT, s: [0.5, 3.6, 1], color: 0xffffff, bright: 0.32 + R() * 0.1 });
  }
  lines.add(G.plane, { p: [0, 0.012, STREET.zebraZ + 3.2], r: FLAT, s: [13, 0.4, 1], color: 0xffffff, bright: 0.32 });
  // road furniture decals: lane arrows, manhole covers, gutter grates
  for (const z of [-8, -92, -168]) for (const x of STREET.lanes) signs.add(G.plane, { p: [x, 0.014, z], r: FLAT, s: [0.9, 3.2, 1], uv: SD.arrow, bright: 0.34 });
  for (let i = 0; i < 12; i++) signs.add(G.plane, { p: [pick(R, [-4.4, -1.0, 0.9, 2.6, 4.6]), 0.014, 6 - i * 18 - R() * 8], r: [-HALF_PI, 0, R() * 3], s: [0.8, 0.8, 1], uv: SD.manhole, bright: 0.5 });
  for (const side of [-1, 1]) for (let z = 2; z > -250; z -= 22) signs.add(G.plane, { p: [side * 6.75, 0.014, z - R() * 6], r: [-HALF_PI, 0, HALF_PI], s: [0.75, 0.38, 1], uv: SD.grate, bright: 0.6 });

  // -- pavements + worn red/white kerbs ----------------------------------------
  for (const side of [-1, 1]) {
    for (let z = 34; z > -262; z -= 4) {
      city.add(G.box, { p: [side * 8.55, 0.08, z - 2], s: [3.1, 0.16, 4], uv: F.pave, color: 0xffffff, bright: 0.62, shade: 0.2 });
    }
    for (let z = 34, i = 0; z > -262; z -= 1.5, i++) {
      const red = i % 2, wear = 0.8 + R() * 0.3;
      city.add(G.box, { p: [side * 7.0, 0.09, z - 0.75], s: [0.26, 0.2, 1.5], color: red ? 0xd81f2a : 0xe8e4dc, bright: (red ? 0.6 : 0.4) * wear, shade: 0.3, uv: F.gloss });
      if (R() < 0.22) city.add(G.box, { p: [side * 6.875, 0.07 + R() * 0.05, z - 0.3 - R() * 0.9], s: [0.02, 0.04 + R() * 0.05, 0.1 + R() * 0.25], color: 0x4a4648, bright: 0.6 }); // tyre scuffs / chipped paint
    }
  }

  // -- shophouses -----------------------------------------------------------
  const order = [];
  const nextShop = () => { // shuffle-bag so neighbours differ
    if (!order.length) { for (let i = 0; i < SHOPS.length; i++) order.push(i); order.sort(() => R() - 0.5); }
    return order.pop();
  };
  let count = 0;
  const shopList = []; // { kind, side, z, w }: where each shop is (debug + stage 1)
  for (const side of [-1, 1]) {
    let z = STREET.zStart;
    while (z > STREET.gateZ - 62) {
      const w = 3.9 + R() * 0.9, depth = 10;
      let h = 11.5 + R() * 4.5;
      if (Math.abs(z - STREET.gateZ) < 9) h = Math.min(h, 11.8); // keep clear of the gate's roof
      const zc = z - w / 2, si = nextShop(), shop = SHOPS[si], r = F.rects[si];
      const face = [0, -side * HALF_PI, 0];
      // front: the facade picture from the atlas, cut round the shop mouth (upper floors, two tiled piers, the step)
      const U0 = 34 / 512, U1 = 478 / 512, VT = 782 / 1024, VB = 1008 / 1024, DP = 1.5;
      const oTop = h * (1 - VT), oBot = h * (1 - VB), ow = w * (U1 - U0), oh = oTop - oBot;
      const piece = (ua, ub, va, vb) => city.add(G.plane, {
        p: [side * 10, h * (1 - (va + vb) / 2), zc + side * w * ((ua + ub) / 2 - 0.5)], r: face, s: [(ub - ua) * w, (vb - va) * h, 1],
        uv: [r[0] + (r[2] - r[0]) * ua, r[3] - (r[3] - r[1]) * vb, r[0] + (r[2] - r[0]) * ub, r[3] - (r[3] - r[1]) * va], bright: 1.0, shade: 0,
      });
      piece(0, 1, 0, VT); piece(0, U0, VT, 1); piece(U1, 1, VT, 1); piece(U0, U1, VB, 1);
      // body: sides + roof, plain dark wall (it starts behind the shop, and comes forward above it)
      city.add(G.box, { p: [side * (10.02 + DP + (depth - DP) / 2), h / 2, zc], s: [depth - DP, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
      city.add(G.box, { p: [side * (10.02 + DP / 2), (oTop + h) / 2, zc], s: [DP, h - oTop, w], uv: F.wall, bright: 0.4, shade: 0.5 });
      // --- the shop itself: a real recess 1.5 m deep, textured from the shop atlas ---------------
      const kind = si === 9 ? 'diner' : shop.kind, sm = { y0: oBot, y1: oTop, ow, kind };
      shopList.push({ kind, side, z: zc, w });
      if (shop.lit) {
        const lamp = KIND_LIGHT[shop.kind], lite = kind === 'mart' || kind === 'noodle' || kind === 'seafood' ? 0.9 : 1.0; // white-tiled shops are kept from blooming
        shopB.add(G.plane, { p: [side * (10 + DP), (oTop + oBot) / 2, zc], r: face, s: [ow, oh, 1], uv: S.interior[kind], bright: lite, shade: 0 });
        for (const sz of [-1, 1]) { // side walls: the outer part of the back-wall picture, folded round the corner
          const cr = S.side[kind][sz === -side ? 'l' : 'r'], backAtU1 = sz < 0 ? side > 0 : side < 0;
          shopB.add(G.plane, { p: [side * (10 + DP / 2), (oTop + oBot) / 2, zc + sz * ow / 2], r: [0, sz > 0 ? Math.PI : 0, 0], s: [DP, oh, 1], uv: backAtU1 ? [cr[2], cr[1], cr[0], cr[3]] : cr, bright: lite * 0.88, shade: 0 });
        }
        shopB.add(G.plane, { p: [side * (10 + DP / 2), oTop - 0.004, zc], r: [HALF_PI, 0, 0], s: [DP, ow, 1], uv: S.grime, color: 0xfff4e0, bright: 0.62, shade: 0 });
        shopB.add(G.plane, { p: [side * (10 + DP / 2), oBot + 0.004, zc], r: FLAT, s: [DP, ow, 1], uv: S.floor, bright: 0.7, shade: 0 });
        for (const lx of [0.45, 1.05]) shopB.add(rbox(0.07, 0.045, ow * 0.62, 0.015, 1), { p: [side * (10 + lx), oTop - 0.05, zc], color: lamp, bright: 3.0, shade: 0 });
        // roller shutter pulled part-way down, in its guide channels
        const sh = 0.22 + R() * 0.62, su = S.shutters[count % 2];
        shopB.add(G.plane, { p: [side * 10.05, oTop - sh / 2, zc], r: face, s: [ow, sh, 1], uv: [su[0], su[3] - (su[3] - su[1]) * Math.min(1, sh / 2.6), su[2], su[3]], bright: 0.62, shade: 0 });
        shopB.add(G.box, { p: [side * 10.05, oTop - sh, zc], s: [0.07, 0.07, ow], uv: S.steel, bright: 0.6 });
      } else {
        shopB.add(G.plane, { p: [side * 10.05, (oTop + oBot) / 2, zc], r: face, s: [ow, oh, 1], uv: S.shutters[count % 2], bright: 0.46, shade: 0 });
        shopB.add(G.box, { p: [side * 10.04, oBot + 0.03, zc], s: [0.1, 0.06, ow], uv: S.steel, bright: 0.4 });
      }
      for (const sz of [-1, 1]) shopB.add(G.box, { p: [side * 10.04, (oTop + oBot) / 2, zc + sz * (ow / 2 - 0.02)], s: [0.09, oh, 0.05], uv: S.steel, bright: 0.45 });
      // --- real depth on the flat front -------------------------------------
      // party-wall pilaster, parapet coping, projecting signboard fascia (cut from the facade picture)
      city.add(G.box, { p: [side * 9.9, h / 2, z], s: [0.22, h, 0.36], uv: F.wall, bright: 0.62, shade: 0.4 });
      city.add(G.box, { p: [side * 9.86, h - 0.12, zc], s: [0.34, 0.26, w], uv: F.wall, bright: 0.7, shade: 0.4 });
      city.add(G.box, { p: [side * 9.9, h * (1 - 268 / 1024), zc], s: [0.24, 0.14, w], uv: F.wall, bright: 0.66, shade: 0.4 });
      const bu0 = r[0] + (r[2] - r[0]) * (12 / 512), bu1 = r[0] + (r[2] - r[0]) * (500 / 512);
      const bv1 = r[3] - (r[3] - r[1]) * (693 / 1024), bv0 = r[3] - (r[3] - r[1]) * (769 / 1024);
      const by0 = h * (1 - 770 / 1024), by1 = h * (1 - 692 / 1024), bh = by1 - by0, bw = w * (488 / 512);
      city.add(G.box, { p: [side * 9.84, (by0 + by1) / 2, zc], s: [0.32, bh + 0.08, bw + 0.08], color: 0x100e16, shade: 0.3 });
      city.add(G.plane, { p: [side * 9.655, (by0 + by1) / 2, zc], r: face, s: [bw, bh, 1], uv: [bu0, bv0, bu1, bv1], bright: shop.lit ? 1.08 : 1, shade: 0 });
      // air-con condensers on brackets, with a drip pipe
      const nAC = Math.floor(R() * 3);
      for (let a = 0; a < nAC; a++) {
        const ay = by1 + 1.2 + R() * (h - by1 - 3), az = zc + (R() - 0.5) * (w - 1.4);
        city.add(rbox(0.36, 0.56, 0.84, 0.04, 1), { p: [side * 9.78, ay, az], color: 0xb9bdb8, bright: 0.42, uv: F.metal });
        city.add(G.cyl, { p: [side * 9.595, ay, az - 0.12], r: [0, 0, HALF_PI], s: [0.21, 0.02, 0.21], color: 0x1a1c20, bright: 0.7 });
        city.add(G.box, { p: [side * 9.8, ay - 0.33, az], s: [0.42, 0.05, 0.7], color: 0x15131c });
        city.add(G.box, { p: [side * 9.96, ay - 1.2, az + 0.3], s: [0.03, 1.8, 0.03], color: 0x9a9a98, bright: 0.4 });
      }
      // an occasional iron balcony with plants / laundry
      if (R() < 0.3) {
        const fy = h * (1 - 478 / 1024) + 0.05;
        city.add(G.box, { p: [side * 9.6, fy, zc], s: [0.8, 0.08, w * 0.8], uv: F.wall, bright: 0.6 });
        for (const ry of [0.35, 0.7, 1.0]) city.add(G.box, { p: [side * 9.22, fy + ry, zc], s: [0.035, 0.035, w * 0.8], color: 0x0c0c10 });
        for (let pz = -w * 0.4; pz <= w * 0.4 + 0.01; pz += w * 0.8 / 8) city.add(G.box, { p: [side * 9.22, fy + 0.5, zc + pz], s: [0.03, 1.0, 0.03], color: 0x0c0c10 });
        for (let pI = 0; pI < 3; pI++) {
          const pz = zc + (R() - 0.5) * w * 0.6;
          city.add(G.cyl, { p: [side * 9.4, fy + 0.2, pz], s: [0.14, 0.3, 0.14], taper: [1.25, 1.25], color: 0x8a4a2a, bright: 0.5 });
          city.add(G.sph, { p: [side * 9.4, fy + 0.6, pz], s: [0.28, 0.34, 0.28], color: pick(R, [0x1f6a38, 0x2a8a48, 0x3a7a30]), bright: 0.5 });
        }
      }
      // rooftop clutter
      if (R() < 0.45) { // water tank on a stand
        const tx = side * (11.5 + R() * 3);
        city.add(G.cyl, { p: [tx, h + 1.45, zc], s: [0.65, 1.3, 0.65], color: 0x3a4050, bright: 0.7, uv: F.metal });
        city.add(G.dome, { p: [tx, h + 2.1, zc], s: [0.65, 0.2, 0.65], color: 0x3a4050, bright: 0.8, uv: F.gloss });
        city.add(G.box, { p: [tx, h + 0.4, zc], s: [1.1, 0.8, 1.1], color: 0x17151f });
      }
      if (R() < 0.35) city.add(G.box, { p: [side * (12 + R() * 2), h + 1.1, zc], s: [2.4, 2.2, w * 0.7], uv: F.wall, bright: 0.5 });
      if (R() < 0.4) { // TV aerial
        city.add(G.box, { p: [side * 10.6, h + 1.6, zc + 1], s: [0.05, 3.2, 0.05], color: 0x0c0c12 });
        for (const ay of [2.9, 2.5, 2.1]) city.add(G.box, { p: [side * 10.6, h + ay, zc + 1], s: [0.04, 0.04, 1.3 - (2.9 - ay)], color: 0x0c0c12 });
      }
      // canvas awning over the pavement, on a steel frame
      if (shop.lit && R() < 0.45) {
        const ac = pick(R, [0x1f6a48, 0xb01a22, 0x1c4a9a, 0x8a7a5a, 0xd0a020]);
        const ay = Math.max(3.3, oTop + 0.5);
        shopB.add(G.box, { p: [side * 9.0, ay, zc], r: [0, 0, side * 0.22], s: [2.0, 0.05, w - 0.3], color: ac, bright: 0.62, uv: S.canvas });
        shopB.add(G.box, { p: [side * 8.03, ay - 0.3, zc], s: [0.03, 0.24, w - 0.3], color: ac, bright: 0.5, uv: S.canvas }); // valance
        for (const az of [-1, 1]) city.add(G.rod, { ...seg([side * 9.95, ay - 0.6, zc + az * (w / 2 - 0.2)], [side * 8.06, ay - 0.2, zc + az * (w / 2 - 0.2)], 0.04), color: 0x2a2a30 });
      }
      if (z > STREET.gateZ - 4) shopProps(props, glowV, sm, side, zc, R, S);
      // shop light on the pavement and the kerb lane
      const light = KIND_LIGHT[shop.kind];
      if (light) {
        glowH(side * 8.3, zc, 4.6, w + 1.5, light, 0.06, 'dot', 0.2);
        glowH(side * 5.2, zc + 1, 5, w + 4, light, 0.14);
      }
      z -= w; count++;
    }
  }

  // -- projecting neon signs (the Yaowarat look) ----------------------------
  // Light boxes with real depth, a raised neon tube round the face, brackets and
  // stays. No real lights: each sign fakes its light with a halo and a streak.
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
      const D = 0.34;
      // faces stand 2.5 cm proud of the box (plus polygonOffset on the sign material): no z-fighting, however far away
      signs.add(G.plane, { p: [x, y, z + 0.015], s: [w, h, 1], uv: def.uv, bright: def.solid ? 0.95 : 1.3 });
      signs.add(G.plane, { p: [x, y, z - D - 0.015], r: [0, Math.PI, 0], s: [w, h, 1], uv: def.uv, bright: def.solid ? 0.8 : 1.1 }); // back face
      // light-box body: dark painted sheet steel returns with a rim
      city.add(rbox(w + 0.12, h + 0.12, D - 0.02, 0.04, 2), { p: [x, y, z - D / 2], color: 0x2a2630, shade: 0.3, uv: F.metal });
      // raised neon tube round the face
      const tx = w / 2 + 0.03, ty = h / 2 + 0.03, tz = z + 0.06;
      const cn = [[x - tx, y - ty, tz], [x + tx, y - ty, tz], [x + tx, y + ty, tz], [x - tx, y + ty, tz]];
      for (let e = 0; e < 4; e++) city.limb(cn[e], cn[(e + 1) % 4], 0.036, 0.036, { color: def.glow, bright: 2.4, shade: 0, segs: 6 });
      // brackets back to the wall + diagonal stays + junction box
      for (const by of [y + h * 0.36, y - h * 0.36]) {
        city.add(G.box, { p: [side * (10 - (out + w * 0.5) / 2), by, z - D / 2], s: [out + w * 0.5, 0.08, 0.08], color: 0x15131c });
      }
      city.add(G.rod, { ...seg([side * 10, y + h * 0.5 + 1.2, z - D / 2], [x, y + h * 0.5, z - D / 2], 0.03), color: 0x0a0a0e });
      city.add(G.rod, { ...seg([side * 10, y, z - 1.6], [x + side * w * 0.3, y, z - D], 0.03), color: 0x0a0a0e });
      city.add(G.box, { p: [side * 9.9, y - h * 0.36 - 0.25, z - D / 2], s: [0.16, 0.3, 0.22], color: 0x3a3a42, bright: 0.6 });
      glowV(x, y, z + 0.14, w * 2.2 + 1.5, h * 1.4 + 1.5, def.glow, 0.1);
      glowH(x * 0.8, z + 7, w * 1.5 + 1.8, 20, def.glow, 0.6);
      glowH(x * 0.55, z + 12, 1.6, 22, def.glow, 0.3);
    }
  }

  // -- strings of red lanterns across the street -------------------------------
  const lantern = lathe([[0.02, -0.26], [0.12, -0.24], [0.26, -0.1], [0.28, 0.02], [0.24, 0.14], [0.12, 0.24], [0.02, 0.26]], 10);
  for (let z = -22; z > STREET.gateZ + 12; z -= 34) {
    const y0 = 9.2 + R() * 0.8, sag = 1.1 + R() * 0.5, N = 9, pts = [];
    for (let k = 0; k <= N + 1; k++) { const t = k / (N + 1); pts.push([-10 + 20 * t, y0 - sag * 4 * t * (1 - t), z + Math.sin(t * 3.1) * 0.6]); }
    city.add(tube(pts, 0.018, 4, false, 2), { color: 0x050408, shade: 0.1 });
    for (let k = 1; k <= N; k++) {
      const p = pts[k];
      city.add(lantern, { p: [p[0], p[1] - 0.34, p[2]], color: 0xff2a18, bright: 2.3, shade: 0.25 });
      city.add(G.cyl6, { p: [p[0], p[1] - 0.07, p[2]], s: [0.09, 0.05, 0.09], color: 0xf2b422, bright: 1.2 });
      city.add(G.cyl6, { p: [p[0], p[1] - 0.62, p[2]], s: [0.09, 0.05, 0.09], color: 0xf2b422, bright: 1.2 });
      city.add(G.box, { p: [p[0], p[1] - 0.82, p[2]], s: [0.03, 0.34, 0.03], color: 0xffc83a, bright: 1.2 }); // tassel
    }
    glowV(0, y0 - sag - 0.3, z + 0.1, 22, 3.2, 0xff3018, 0.16);
    glowH(0, z + 6, 11, 14, 0xff3018, 0.2);
  }

  // -- utility poles, cable bundles, transformers, sodium lamps -------------
  const SODIUM = 0xff9a3c;
  const poleGeo = lathe([[0.2, 0], [0.19, 0.6], [0.15, 4], [0.11, 9.3], [0.001, 9.32]], 10);
  for (const side of [-1, 1]) {
    const px = side * 7.5;
    const poleZ = [];
    for (let z = 12 + (side > 0 ? -9 : 0); z > -196; z -= 20) poleZ.push(z);
    poleZ.forEach((z, i) => {
      city.add(poleGeo, { p: [px, 0, z], color: 0x55535c, bright: 0.6 }); // tapered concrete pole
      phys.obstacles.push({ shape: 'cyl', x: px, z, r: 0.2, hh: 3 });
      city.add(G.box, { p: [px, 1.0, z], s: [0.36, 0.5, 0.05], color: 0xe8e4dc, bright: 0.3 }); // old posters
      city.add(G.box, { p: [px + side * 0.01, 1.7, z + 0.17], s: [0.3, 0.42, 0.02], color: pick(R, [0xd8c060, 0x60a0d8, 0xd86060]), bright: 0.3 });
      for (const y of [8.6, 7.7, 6.8]) {
        city.add(G.box, { p: [px, y, z], s: [1.5, 0.09, 0.09], color: 0x1a1820 });
        for (const ix of [-0.62, -0.3, 0.3, 0.62]) city.add(G.cyl6, { p: [px + ix, y + 0.11, z], s: [0.045, 0.14, 0.045], color: 0x7a5a48, bright: 0.6 }); // insulators
      }
      // coiled spare cable + a fat telecom splice box hanging on the pole
      city.add(G.torus, { p: [px - side * 0.3, 6.2 + R(), z + 0.1], r: [0, HALF_PI, 0], s: 0.32 + R() * 0.15, color: 0x050408, shade: 0.2 });
      city.add(G.torus, { p: [px - side * 0.34, 5.6 + R() * 0.4, z - 0.1], r: [0.3, HALF_PI, 0], s: 0.24, color: 0x050408, shade: 0.2 });
      city.add(rbox(0.22, 0.3, 0.5, 0.05, 1), { p: [px - side * 0.2, 6.35, z - 0.9], color: 0x0c0c10, shade: 0.3 });
      if (i % 3 === 1) { // transformer with cooling fins + fuse cut-outs
        city.add(G.cyl, { p: [px - side * 0.48, 7.1, z], s: [0.3, 0.85, 0.3], color: 0x5a5e66, bright: 0.6, uv: F.gloss });
        for (let f = 0; f < 6; f++) city.add(G.box, { p: [px - side * 0.48, 7.1, z], r: [0, (f / 6) * Math.PI, 0], s: [0.72, 0.6, 0.02], color: 0x4a4e56, bright: 0.6 });
        city.add(G.box, { p: [px - side * 0.2, 7.1, z], s: [0.5, 0.08, 0.08], color: 0x1a1820 });
        for (const iz of [-0.14, 0.14]) city.add(G.cyl6, { p: [px - side * 0.48, 7.66, z + iz], s: [0.05, 0.26, 0.05], color: 0x8a6a58, bright: 0.6 });
      }
      // sodium street lamp on a curved arm over the road
      const lx = px - side * 2.4;
      city.add(tube([[px, 8.3, z], [px - side * 0.9, 9.25, z], [lx + side * 0.3, 9.45, z]], 0.045, 6), { color: 0x3a3840 });
      city.add(rbox(0.85, 0.16, 0.34, 0.07, 2), { p: [lx, 9.42, z], color: 0x30303a });
      city.add(rbox(0.6, 0.06, 0.24, 0.025, 1), { p: [lx, 9.33, z], color: SODIUM, bright: 3.2, shade: 0 });
      glowV(lx, 9.25, z + 0.05, 3.4, 3.4, SODIUM, 0.4);
      glowH(lx, z, 8, 10, SODIUM, 0.16, 'dot');
      glowH(lx * 0.85, z + 8, 2.2, 20, SODIUM, 0.4);
      // cables to the next pole: power lines on the crossarms + a thick sagging telecom bundle
      const z2 = poleZ[i + 1] ?? z - 20;
      const cables = [[8.75, -0.62], [8.75, -0.3], [8.75, 0.3], [8.75, 0.62], [7.85, -0.62], [7.85, 0.3], [7.85, 0.62], [6.95, -0.3], [6.95, 0.3]];
      for (const [cy, cx] of cables) {
        const sag = 0.3 + R() * 0.7, N = 6, pts = [];
        for (let k = 0; k <= N; k++) { const t = k / N; pts.push([px + cx, cy - sag * 4 * t * (1 - t), z + (z2 - z) * t]); }
        city.add(tube(pts, 0.022, 3, false, 2), { color: 0x040306, shade: 0.15 });
      }
      for (let c = 0; c < 7; c++) { // the famous Bangkok spaghetti
        const cy = 6.3 - c * 0.07 + R() * 0.1, cx = -side * (0.2 + R() * 0.16), sag = 0.7 + R() * 1.0, N = 7, pts = [];
        for (let k = 0; k <= N; k++) { const t = k / N; pts.push([px + cx + Math.sin(t * 9 + c) * 0.04, cy - sag * 4 * t * (1 - t), z + (z2 - z) * t]); }
        city.add(tube(pts, c < 2 ? 0.055 : 0.03, c < 2 ? 5 : 3, false, 2), { color: 0x040306, shade: 0.18 });
      }
      // drop lines from the pole into the shophouses
      for (let c = 0; c < 2; c++) {
        const zb = z - 2 - R() * 5, yb = 5 + R() * 3;
        city.add(tube([[px, 6.6, z], [px + side * 1.3, 5.9 + R() * 0.4, (z + zb) / 2], [side * 10, yb, zb]], 0.02, 3, false, 3), { color: 0x040306, shade: 0.15 });
      }
      // every other pole throws a couple of lines across the street
      if (i % 2 === 0) {
        for (let c = 0; c < 2; c++) {
          const y0 = 7.6 + c * 0.9, zb = z - 6 - R() * 8, sag = 0.5 + R() * 0.8, N = 8, pts = [];
          for (let k = 0; k <= N; k++) { const t = k / N; pts.push([px - side * 15 * t, y0 - sag * 4 * t * (1 - t), z + (zb - z) * t]); }
          city.add(tube(pts, 0.024, 3, false, 2), { color: 0x040306, shade: 0.15 });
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
  for (const s of [-1, 1]) { // gate pillars: the stone plinths
    phys.obstacles.push({ shape: 'box', x: s * 7.7, z: STREET.gateZ, hx: 1.0, hy: 1.5, hz: 1.0 }, { shape: 'box', x: s * 9.55, z: STREET.gateZ, hx: 0.58, hy: 1.5, hz: 0.58 });
  }
  buildStreetLife(props, people, walkers, glowV, glowH, R, S, phys);
  buildTowers(towers, city, signs, glowV, R, tex);

  // -- assemble -------------------------------------------------------------
  const group = new THREE.Group();
  group.name = 'city';
  // The big batches are cut into 64 m slices along the street so whatever is
  // behind the camera is culled. Layer 1 = main camera only (small props and
  // pedestrians are left out of the road-reflection pass).
  const cityMeshes = city.buildChunks(M.city, 'city');
  const shopMeshes = shopB.buildChunks(M.shop, 'shop');
  const propMeshes = props.buildChunks(M.shop, 'props');
  const peopleSpots = people.spots;
  const peopleMeshes = people.buildChunks(M.people, 'people');
  const walkerMesh = walkers.build(M.people, 'walkers');
  walkerMesh.frustumCulled = false;
  const dyn = buildDynamicProps(phys.props, dynGeometry(S), M.shop);
  for (const m of [...propMeshes, ...peopleMeshes, walkerMesh, ...dyn.meshes]) m.layers.set(1);
  for (const m of dyn.meshes) group.add(m);
  const whole = [signs.build(M.sign, 'signs'), lines.build(M.paintLines, 'roadPaint'), towers.build(M.tower, 'towers')];
  const glowMesh = glow.build(M.glow, 'cityGlow');
  const glowRoadMesh = glowRoad.build(M.glowRoad, 'roadStreaks');
  glowMesh.renderOrder = 2; glowRoadMesh.renderOrder = 2;
  whole.push(glowMesh, glowRoadMesh);
  for (const m of whole) m.frustumCulled = false;
  for (const m of [...cityMeshes, ...shopMeshes, ...propMeshes, ...peopleMeshes, walkerMesh, ...whole]) { m.matrixAutoUpdate = false; group.add(m); }

  // sky backdrop: a tall cylinder painted with the far skyline
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(720, 720, 800, 40, 1, true), M.sky);
  sky.position.set(0, 400 - 30, -100);
  sky.renderOrder = -1; sky.frustumCulled = false;
  group.add(sky);

  scene.add(group);
  return {
    group, buildingCount: count, road, shops: shopList, peopleSpots,
    physics: phys, // { obstacles, props } for physics.js
    dyn,           // instanced scatter props: dyn.sync(physicsProps)
    /** Small props and pedestrians more than ~140 m ahead are lost in the haze: skip drawing them. */
    update(camZ) {
      for (const m of propMeshes) m.visible = camZ - (m.userData.k + 1) * 64 < 140;
      for (const m of peopleMeshes) m.visible = camZ - (m.userData.k + 1) * 64 < 140;
    },
    /** lit = PBR city + real reflections (High / Ultra); otherwise the cheap unlit path. */
    setQuality({ lit, reflection, bufW, bufH }) {
      for (const m of cityMeshes) m.material = lit ? M.city : M.cityBasic;
      for (const m of shopMeshes) m.material = lit ? M.shop : M.shopBasic;
      for (const m of propMeshes) m.material = lit ? M.shop : M.shopBasic;
      for (const m of dyn.meshes) m.material = lit ? M.shop : M.shopBasic;
      road.setReflection(reflection, bufW, bufH);
      M.glowRoad.color.setScalar(M.glow.color.r * (reflection > 0 ? 0.38 : 1));
    },
  };
}

// ---------------------------------------------------------------------------
// Things standing in the shop mouths: counters, shelves, tanks, crates.
// ---------------------------------------------------------------------------
function shopProps(b, glowV, sm, side, zc, R, S) {
  const k = sm.kind, w = sm.ow, y0 = sm.y0, x = side * 9.55, gl = { uv: S.gloss };
  const IN = (d) => side * (10 + d); // d metres inside the shop
  const stool = (px, pz, col) => b.add(stoolGeo, { p: [px, 0.16, pz], color: col, bright: 0.8, uv: S.plastic });
  if (k === 'gold' || k === 'nest') {
    // display counter across the mouth: lacquer plinth, glass case full of gold under a strip light, chrome frame
    const cw = w * 0.6, cz = zc - w * 0.16;
    b.add(rbox(0.52, 0.56, cw, 0.02, 1), { p: [IN(0.42), y0 + 0.28, cz], uv: S.lacquer, bright: 0.9 });
    b.add(G.box, { p: [IN(0.42), y0 + 0.74, cz], s: [0.5, 0.34, cw], uv: k === 'gold' ? S.goldTray : S.glass, bright: k === 'gold' ? 1.25 : 1.0, shade: 0.1 });
    for (const dy of [0.57, 0.92]) b.add(G.box, { p: [IN(0.42), y0 + dy, cz], s: [0.54, 0.03, cw + 0.04], uv: S.steel, bright: 0.95 });
    for (let i = 0; i <= 3; i++) b.add(G.box, { p: [IN(0.16), y0 + 0.74, cz - cw / 2 + (i * cw) / 3], s: [0.025, 0.36, 0.025], uv: S.steel, bright: 0.9 });
    b.add(G.box, { p: [IN(0.42), y0 + 0.96, cz], s: [0.3, 0.02, cw * 0.9], color: 0xfff2d0, bright: 2.6, shade: 0 });
    if (k === 'nest') for (let i = 0; i < 5; i++) b.add(rbox(0.3, 0.2, 0.26, 0.02, 1), { p: [IN(0.4), y0 + 1.06 + (i % 2) * 0.2, cz - cw * 0.36 + i * cw * 0.16], r: [0, (R() - 0.5) * 0.4, 0], uv: S.lacquer, bright: 1.0 }); // gift boxes
    else b.add(rbox(0.26, 0.2, 0.3, 0.03, 1), { p: [IN(0.4), y0 + 1.05, cz + cw * 0.3], uv: S.steel, bright: 0.9 }); // gold scale
    for (let i = 0; i < 2; i++) stool(side * 9.55, cz - 0.5 + i * 0.9, 0xd0202a);
    // red lacquer pillars with gold caps + a hanging lantern
    for (const dz of [-w * 0.49, w * 0.49]) {
      b.add(G.cyl, { p: [side * 9.8, 1.6, zc + dz], s: [0.11, 3.2, 0.11], uv: S.lacquer, bright: 0.9 });
      b.add(G.cyl, { p: [side * 9.8, 3.1, zc + dz], s: [0.15, 0.12, 0.15], color: 0xf2b422, bright: 1.2, ...gl });
    }
    b.add(G.sph, { p: [side * 9.3, 2.75, zc], s: [0.2, 0.25, 0.2], color: 0xff3020, bright: 2.2, shade: 0.2 });
    b.add(G.box, { p: [side * 9.3, 3.1, zc], s: [0.02, 0.5, 0.02], color: 0x201010 });
    glowV(side * 9.3, 2.75, zc + 0.3, 1.3, 1.3, 0xff4020, 0.4);
  } else if (k === 'pharm' || k === 'tea') {
    // a chest of drawers / shelving inside, jars and tins on it; sacks and crates spilling onto the pavement
    const cw = w * 0.44, cz = zc - w * 0.24;
    b.add(G.box, { p: [IN(0.5), y0 + 0.5, cz], s: [0.46, 1.0, cw], uv: k === 'pharm' ? S.drawers : S.wood, bright: 0.9 });
    b.add(G.box, { p: [IN(0.5), y0 + 1.02, cz], s: [0.5, 0.04, cw + 0.04], uv: S.wood, bright: 1.0 });
    for (let j = 0; j < 7; j++) {
      const col = pick(R, k === 'tea' ? [0x1d6a43, 0xb4121b, 0xd1a92a, 0x24406a] : [0xffdf9a, 0xc8843a, 0xe8d8b0, 0x8a5a30]), jz = cz - cw * 0.42 + j * cw * 0.14;
      b.add(G.cyl, { p: [IN(0.48), y0 + 1.17, jz], s: [0.075, 0.26, 0.075], color: col, bright: 1.0, ...gl });
      b.add(G.cyl, { p: [IN(0.48), y0 + 1.315, jz], s: [0.06, 0.035, 0.06], color: k === 'tea' ? 0xd8c080 : 0xb0101a, bright: 0.9, ...gl });
    }
    for (let j = 0; j < 4; j++) { // open sacks of dried goods
      const sx = side * (9.42 + (j % 2) * 0.3), sz = zc + w * 0.08 + j * 0.36;
      b.add(lathe([[0.16, 0], [0.24, 0.12], [0.25, 0.3], [0.2, 0.42], [0.21, 0.46]], 10), { p: [sx, 0.16, sz], uv: S.burlap, bright: 0.85 });
      b.add(G.sph8, { p: [sx, 0.6, sz], s: [0.19, 0.06, 0.19], color: pick(R, [0x8a4a20, 0xc8a050, 0x5a3a20, 0xa03020, 0xd8c890]), bright: 0.8 });
    }
    b.add(G.box, { p: [side * 9.5, 0.34, zc + w * 0.45 - 0.3], s: [0.5, 0.36, 0.42], uv: S.wood, bright: 0.7 });
    b.add(G.box, { p: [side * 9.52, 0.68, zc + w * 0.45 - 0.32], r: [0, 0.2, 0], s: [0.46, 0.32, 0.4], uv: S.wood, bright: 0.7 });
    stool(side * 9.5, zc - w * 0.42, 0x2060d0);
  } else if (k === 'noodle' || k === 'seafood' || k === 'diner') {
    // brushed-steel prep counter out front: steamers under a cloud of steam, stock pot, glass cabinet
    const cw = w * 0.42, cz = zc - w * 0.24;
    b.add(G.box, { p: [x, 0.59, cz], s: [0.62, 0.86, cw], uv: S.steel, bright: 0.8 });
    b.add(G.box, { p: [x, 1.04, cz], s: [0.68, 0.045, cw + 0.04], uv: S.steel, bright: 1.0 });
    b.add(G.box, { p: [x, 0.3, cz], s: [0.64, 0.03, cw + 0.02], uv: S.steel, bright: 0.6 });
    if (k !== 'seafood') {
      for (let s2 = 0; s2 < 3; s2++) b.add(G.cyl, { p: [x, 1.14 + s2 * 0.15, cz - cw * 0.3], s: [0.24, 0.14, 0.24], uv: S.bamboo, bright: 0.95 });
      b.add(G.cone, { p: [x, 1.6, cz - cw * 0.3], s: [0.25, 0.14, 0.25], uv: S.bamboo, bright: 0.95 });
      glowV(x, 1.95, cz - cw * 0.3 + 0.3, 1.1, 1.6, 0xd0e0e8, 0.2);
      b.add(G.cyl, { p: [x, 1.24, cz], s: [0.21, 0.36, 0.21], uv: S.steel, bright: 0.95 });
      b.add(G.dome, { p: [x, 1.42, cz], s: [0.215, 0.07, 0.215], uv: S.steel, bright: 1.0 });
      glowV(x, 1.75, cz + 0.3, 0.9, 1.2, 0xd0e0e8, 0.14);
      b.add(G.box, { p: [x, 1.4, cz + cw * 0.33], s: [0.5, 0.66, cw * 0.3], uv: S.ducks, bright: 1.2, shade: 0.1 });
      b.add(G.box, { p: [x, 1.75, cz + cw * 0.33], s: [0.54, 0.04, cw * 0.3 + 0.04], uv: S.steel, bright: 0.9 });
    } else {
      for (const dz of [-0.3, 0.14]) {
        b.add(G.box, { p: [x, 1.3, cz + dz * cw], s: [0.5, 0.46, cw * 0.42], uv: S.tank, bright: 1.35, shade: 0.1 });
        b.add(G.box, { p: [x, 1.55, cz + dz * cw], s: [0.54, 0.04, cw * 0.42 + 0.04], color: 0x20242a });
      }
      // crushed-ice tray of fish out front, on a blue plastic tub
      b.add(G.box, { p: [side * 9.15, 0.84, zc + w * 0.24], r: [0, 0, side * 0.2], s: [0.72, 0.1, 1.05], uv: S.ice, bright: 1.05 });
      b.add(G.box, { p: [side * 9.2, 0.45, zc + w * 0.24], s: [0.6, 0.6, 0.9], uv: S.plastic, color: 0x1c5a9a, bright: 0.7 });
    }
    // steel tables and plastic stools inside
    for (const tz of [zc + w * 0.2, zc - w * 0.2]) {
      b.add(G.box, { p: [IN(0.85), y0 + 0.74, tz], s: [0.7, 0.035, 0.7], uv: S.steel, bright: 0.95 });
      for (const lx of [-0.3, 0.3]) for (const lz of [-0.3, 0.3]) b.add(G.box, { p: [IN(0.85) + lx, y0 + 0.37, tz + lz], s: [0.03, 0.74, 0.03], uv: S.steel, bright: 0.7 });
      for (const [dx, dz] of [[-0.55, 0], [0, 0.55], [0, -0.55]]) b.add(stoolGeo, { p: [IN(0.85) + side * dx, y0, tz + dz], color: R() < 0.5 ? 0xd0202a : 0x2060d0, bright: 0.8, uv: S.plastic });
    }
    for (let s2 = 0; s2 < 4; s2++) b.add(stoolGeo, { p: [side * 9.5, 0.16 + s2 * 0.09, zc + w * 0.44], color: s2 % 2 ? 0xd0202a : 0x2060d0, bright: 0.75, uv: S.plastic });
  } else if (k === 'mart') {
    // gondola of products down the middle, an ice-cream freezer and stacked drinks crates by the door
    b.add(G.box, { p: [IN(0.8), y0 + 0.68, zc - w * 0.05], s: [0.36, 1.36, w * 0.5], uv: S.shelf, bright: 1.0, shade: 0.1 });
    b.add(G.box, { p: [side * 9.5, 0.6, zc - w * 0.3], s: [0.62, 0.86, 1.1], color: 0xf4f6f8, bright: 0.85, ...gl });
    b.add(G.box, { p: [side * 9.5, 1.045, zc - w * 0.3], s: [0.58, 0.03, 1.04], uv: S.glass, bright: 1.1, shade: 0 });
    b.add(G.box, { p: [side * 9.5, 0.75, zc - w * 0.3], s: [0.63, 0.2, 1.11], color: 0xd81c26, bright: 0.8, ...gl });
    for (let j = 0; j < 4; j++) b.add(G.box, { p: [side * 9.55, 0.31 + j * 0.3, zc + w * 0.36], r: [0, (R() - 0.5) * 0.2, 0], s: [0.46, 0.29, 0.36], uv: S.crate, color: pick(R, [0xd81c26, 0x1c5ad8, 0xf0b81c, 0x0f8a4a]), bright: 0.7 });
    b.add(G.box, { p: [side * 9.9, 1.3, zc + w * 0.49], s: [0.05, 1.1, 0.5], uv: S.poster, bright: 0.8 });
  } else {
    // closed: bin bags, a stack of crates, flattened cardboard against the shutter
    for (let j = 0; j < 3; j++) b.add(G.sph, { p: [side * (9.5 + R() * 0.25), 0.36, zc - 0.6 + j * 0.5 + R() * 0.2], s: [0.28, 0.24 + R() * 0.1, 0.26], color: 0x16161a, bright: 0.9, ...gl });
    for (let j = 0; j < 3; j++) b.add(G.box, { p: [side * 9.6, 0.31 + j * 0.3, zc + w * 0.3], r: [0, (R() - 0.5) * 0.3, 0], s: [0.5, 0.29, 0.36], uv: S.crate, color: pick(R, [0x2060a0, 0xa03020, 0xc0a030]), bright: 0.5 });
    b.add(G.box, { p: [side * 9.88, 0.7, zc - w * 0.3], r: [0, 0, side * 0.12], s: [0.04, 1.0, 0.8], uv: S.wood, color: 0xd8b890, bright: 0.45 });
  }
}

// ---------------------------------------------------------------------------
// Chinatown gate (royal jubilee gate style): 26 m tall so it reads from the
// start line, with swept tiled roofs, dragon-wrapped columns and lanterns.
// ---------------------------------------------------------------------------
/** Swept Chinese roof: concave slopes, eaves that lift towards the corners. Top = gold tiles, underside = red. */
function roofGeo(width, depth, rise, lift, NX) {
  const NZ = 8, pos = [], idx = [], uv = [];
  const half = width / 2, hd = depth / 2;
  const at = (i, j) => {
    const u = i / NX, v = j / NZ;
    const x = (u - 0.5) * width, zz = (v - 0.5) * depth;
    const e = Math.abs(zz) / hd;                         // 0 ridge .. 1 eave
    const yy = rise * Math.pow(1 - e, 1.7) + lift * Math.pow(Math.abs(x) / half, 3) * (0.35 + 0.65 * e);
    return [x, yy, zz * (1 + 0.12 * Math.pow(Math.abs(x) / half, 3))];
  };
  for (let side = 0; side < 2; side++) {
    const base = pos.length / 3;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const p = at(i, j); pos.push(p[0], p[1] - side * 0.14, p[2]); uv.push(0.5, side ? 0.2 : 0.8);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const a = base + j * (NX + 1) + i, b2 = a + 1, c = a + NX + 1, d = c + 1;
      if (side) idx.push(a, b2, c, b2, d, c); else idx.push(a, c, b2, b2, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function gateRoof(city, cx, y, z, width, depth, rise, lift) {
  const TILE = 0xf0a818, TILE2 = 0xc87808, RIDGE = 0x1f8a78, GOLD = 0xffc83a;
  const half = width / 2;
  // tiles: alternate light/dark courses across the width read as tile ribs
  const NX = Math.round(width * 2.6 / 2) * 2;
  city.add(roofGeo(width, depth, rise, lift, NX), {
    p: [cx, y, z], bright: 1.7, shade: 0.55,
    colorAt: (x) => (Math.round((x / width + 0.5) * NX) % 2 ? TILE : TILE2),
  });
  // red soffit under the eaves so the underside is never see-through
  city.add(G.box, { p: [cx, y - 0.2, z], s: [width * 0.97, 0.3, depth * 0.72], color: 0xb0141c, bright: 1.1, shade: 0.4 });
  // ridge beam following the sweep, with upturned dragon finials and a pearl
  const rp = [];
  for (let i = 0; i <= 10; i++) { const u = i / 10 - 0.5; rp.push([cx + u * width * 0.96, y + rise + 0.1 + lift * 0.35 * Math.pow(Math.abs(u) * 2, 3), z]); }
  city.add(tube(rp, 0.2, 6, false, 3), { color: RIDGE, bright: 1.5, shade: 0.4 });
  for (const s of [-1, 1]) {
    const ex = cx + s * half * 0.96, ey = y + rise + 0.1 + lift * 0.35;
    city.add(tube([[ex, ey, z], [ex + s * 0.5, ey + 0.3, z], [ex + s * 0.8, ey + 0.9, z], [ex + s * 0.5, ey + 1.5, z]], 0.14, 6, false, 4), { color: GOLD, bright: 2, shade: 0.4 });
    city.add(G.sph, { p: [ex + s * 0.45, ey + 1.6, z], s: 0.2, color: GOLD, bright: 2.2 });
    // hip ridges running down to the lifted corners
    for (const f of [-1, 1]) {
      const cxn = cx + s * half * 1.04, czn = z + f * (depth / 2) * 1.12;
      city.add(tube([[ex, ey - 0.05, z], [(ex + cxn) / 2, y + rise * 0.3 + lift * 0.6, (z + czn) / 2], [cxn, y + lift + 0.05, czn], [cxn + s * 0.25, y + lift + 0.5, czn + f * 0.2]], 0.1, 5, false, 4), { color: GOLD, bright: 1.9, shade: 0.4 });
    }
  }
  city.add(G.sph, { p: [cx, y + rise + 0.6, z], s: 0.34, color: 0xff5030, bright: 2.6, shade: 0.2 });
  city.add(G.cone, { p: [cx, y + rise + 1.15, z], s: [0.2, 0.7, 0.2], color: GOLD, bright: 2.2 });
}

function buildGate(city, signs, glowV, glowH, tex) {
  const z = STREET.gateZ;
  const RED = 0xd4161e, GOLDC = 0xf2b422, TEAL = 0x1f8a78, BLUE = 0x2456c8, STONE = 0x9a948c;
  const up = { shade: 0.35 }; // gate is floodlit: keep it bright and warm
  const col = (x, h, r) => {
    city.add(rbox(r * 3.2, 1.1, r * 3.2, 0.12, 2), { p: [x, 0.55, z], color: STONE, bright: 0.9 });
    city.add(rbox(r * 2.7, 0.5, r * 2.7, 0.1, 2), { p: [x, 1.3, z], color: STONE, bright: 1.0 });
    city.add(G.cyl24, { p: [x, 1.5 + (h - 1.5) / 2, z], s: [r, h - 1.5, r], color: RED, bright: 1.35, ...up });
    for (const ry of [1.75, 2.1, h - 0.9, h - 0.5]) city.add(G.ring, { p: [x, ry, z], r: [HALF_PI, 0, 0], s: [r * 1.05, r * 1.05, 1.4], color: GOLDC, bright: 1.7, ...up });
    city.add(rbox(r * 2.8, 0.45, r * 2.8, 0.1, 2), { p: [x, h - 0.1, z], color: GOLDC, bright: 1.6, ...up });
  };
  // gold dragon coiled round each main column
  const dragon = (x, h, r) => {
    const pts = [];
    for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * Math.PI * 7; pts.push([x + Math.cos(a) * (r + 0.1), 2.4 + t * (h - 4), z + Math.sin(a) * (r + 0.1)]); }
    city.add(tube(pts, 0.13, 6, false, 3), { color: 0xffc83a, bright: 1.9, shade: 0.45 });
    const head = pts[pts.length - 1];
    city.add(G.sph, { p: [head[0], head[1] + 0.1, head[2] + 0.2], s: [0.24, 0.2, 0.34], color: 0xffc83a, bright: 2, shade: 0.4 });
  };
  for (const s of [-1, 1]) {
    col(s * 7.7, 14.2, 0.62); dragon(s * 7.7, 14.2, 0.62);
    col(s * 9.55, 9.6, 0.36);
    // side wing over the pavement: beam, brackets, small roof
    city.add(rbox(2.6, 0.8, 0.8, 0.08, 1), { p: [s * 8.65, 9.2, z], color: TEAL, bright: 1.2, ...up });
    city.add(rbox(2.4, 0.3, 0.9, 0.05, 1), { p: [s * 8.65, 9.75, z], color: GOLDC, bright: 1.6, ...up });
    gateRoof(city, s * 9.1, 10.3, z, 4.6, 3.6, 1.2, 0.7);
    // red lanterns hung under the main beam
    for (const lx of [5.6, 3.9, 2.2]) {
      city.add(lathe([[0.02, -0.5], [0.24, -0.46], [0.5, -0.2], [0.54, 0.04], [0.46, 0.28], [0.24, 0.46], [0.02, 0.5]], 12), { p: [s * lx, 11.1, z + 0.3], color: 0xff3020, bright: 2.7, shade: 0.25 });
      for (const cy of [0.52, -0.52]) city.add(G.cyl, { p: [s * lx, 11.1 + cy, z + 0.3], s: [0.2, 0.1, 0.2], color: GOLDC, bright: 1.6 });
      city.add(G.box, { p: [s * lx, 12.0, z + 0.3], s: [0.04, 0.8, 0.04], color: 0x201010 });
      city.add(G.box, { p: [s * lx, 10.2, z + 0.3], s: [0.06, 0.7, 0.06], color: 0xffc83a, bright: 1.6 });
      glowV(s * lx, 11.1, z + 0.9, 3.2, 3.2, 0xff4020, 0.6);
    }
  }
  // main beams across the road: red, gold fillet, teal, each with painted panels
  city.add(rbox(17.2, 1.5, 1.1, 0.1, 1), { p: [0, 13.2, z], color: RED, bright: 1.35, ...up });
  city.add(rbox(17.6, 0.36, 1.3, 0.08, 1), { p: [0, 14.15, z], color: GOLDC, bright: 1.7, ...up });
  city.add(rbox(16.4, 1.2, 1.0, 0.1, 1), { p: [0, 14.95, z], color: TEAL, bright: 1.25, ...up });
  for (let x = -7.2; x <= 7.21; x += 1.2) {
    if (Math.abs(x) > 3.4) city.add(G.box, { p: [x, 13.2, z + 0.56], s: [0.9, 0.9, 0.04], color: Math.round(x / 1.2) % 2 ? BLUE : 0x1f9a58, bright: 1.3, ...up });
    city.add(G.box, { p: [x, 14.95, z + 0.51], s: [0.8, 0.7, 0.04], color: Math.round(x / 1.2) % 2 ? RED : GOLDC, bright: 1.4, ...up });
  }
  // dougong bracket sets under the eaves (three stepped tiers)
  for (let x = -8.4; x <= 8.41; x += 1.05) {
    const c1 = Math.round(x / 1.05) % 2 ? RED : BLUE;
    city.add(G.box, { p: [x, 15.75, z], s: [0.36, 0.3, 1.5], color: c1, bright: 1.25, ...up });
    city.add(G.box, { p: [x, 16.05, z], s: [0.5, 0.26, 2.2], color: GOLDC, bright: 1.5, ...up });
    city.add(G.box, { p: [x, 16.32, z], s: [0.36, 0.26, 3.0], color: c1, bright: 1.25, ...up });
  }
  gateRoof(city, 0, 16.6, z, 21.5, 6.2, 2.3, 1.6);
  // upper tier
  city.add(rbox(9.2, 2.0, 0.9, 0.1, 1), { p: [0, 20.0, z], color: RED, bright: 1.35, ...up });
  for (const s of [-1, 1]) city.add(G.cyl24, { p: [s * 4.2, 19.8, z], s: [0.32, 2.4, 0.32], color: RED, bright: 1.35, ...up });
  for (let x = -4.8; x <= 4.81; x += 1.2) city.add(G.box, { p: [x, 21.25, z], s: [0.4, 0.3, 2.2], color: Math.round(x / 1.2) % 2 ? BLUE : GOLDC, bright: 1.4, ...up });
  gateRoof(city, 0, 21.5, z, 12.5, 4.8, 2.0, 1.3);
  // plaque: เยาวราช, in a carved gold frame
  city.add(rbox(8.2, 2.9, 0.3, 0.12, 2), { p: [0, 13.25, z + 0.62], color: GOLDC, bright: 1.8, shade: 0.2 });
  signs.add(G.plane, { p: [0, 13.25, z + 0.79], s: [7.7, 2.4, 1], uv: tex.sign.decals.plaque, bright: 1.25 });
  // upper plaque panel (gold on blue)
  city.add(rbox(3.4, 1.4, 0.2, 0.08, 1), { p: [0, 20.0, z + 0.5], color: BLUE, bright: 1.4, ...up });
  city.add(rbox(3.0, 1.0, 0.1, 0.05, 1), { p: [0, 20.0, z + 0.6], color: GOLDC, bright: 1.9, shade: 0.15 });
  // warm floodlight glow + its reflection (big, so the gate reads through the haze from the start)
  glowV(0, 13, z + 1.4, 64, 40, 0xffa040, 0.34);
  glowV(0, 17, z + 1.5, 34, 14, 0xffd080, 0.22);
  glowV(0, 22, z + 1.5, 20, 9, 0xffd080, 0.16);
  glowH(0, z + 14, 14, 36, 0xff9030, 0.5);
  // up-lighters at the column bases
  for (const s of [-1, 1]) { city.add(rbox(0.5, 0.2, 0.4, 0.05, 1), { p: [s * 6.7, 0.3, z + 1.0], color: 0xfff0c0, bright: 4, shade: 0 }); glowV(s * 6.9, 2.2, z + 1.1, 3, 5, 0xffc060, 0.4); }
}

// ---------------------------------------------------------------------------
// Street life: food stalls (static, merged into `city`) + pedestrians (animated)
// ---------------------------------------------------------------------------
const stoolGeo = lathe([[0.14, 0], [0.15, 0.02], [0.12, 0.4], [0.14, 0.43], [0.13, 0.45], [0.001, 0.45]], 8);

const PAVE_Y = 0.165; // top of the pavement (physics.js uses the same height)

/** The scatterable props, modelled once at the origin (base centre) and drawn instanced (props.js). */
function dynGeometry(F) {
  const mk = (fn) => { const b = new Batch({ shade: 0.45, uv: F.grime, uvHot: F.white }); fn(b); return b.geometry(); };
  const gl = { uv: F.gloss };
  return {
    stool: mk((b) => b.add(stoolGeo, { color: 0xffffff, bright: 0.78, uv: F.plastic })), // colour per instance
    table: mk((b) => { // folding steel table with its bowls, tissue box and condiments
      b.add(G.box, { p: [0, 0.74, 0], s: [0.86, 0.035, 0.86], uv: F.steel, bright: 0.95 });
      for (const lx of [-0.36, 0.36]) for (const lz of [-0.36, 0.36]) b.add(G.box, { p: [lx, 0.36, lz], s: [0.03, 0.74, 0.03], color: 0x70767c, bright: 0.8 });
      for (let i = 0; i < 2; i++) b.add(lathe([[0.001, 0], [0.06, 0.01], [0.11, 0.07], [0.105, 0.07], [0.001, 0.03]], 8), { p: [-0.2 + i * 0.4, 0.76, i ? 0.15 : -0.12], color: 0xf0f4f8, bright: 0.95, ...gl });
      b.add(rbox(0.16, 0.1, 0.1, 0.02, 1), { p: [0.05, 0.81, 0.28], color: 0xff8ab8, bright: 0.9 });
      for (let i = 0; i < 3; i++) b.add(G.cyl6, { p: [-0.08 + i * 0.07, 0.83, -0.3], s: [0.025, 0.14, 0.025], color: [0xc03020, 0x403010, 0xe8e0d0][i], bright: 0.9, ...gl });
    }),
    bin: mk((b) => { // green wheelie bin
      b.add(rbox(0.5, 0.9, 0.5, 0.05, 1), { p: [0, 0.455, 0], color: 0x1f7a38, bright: 0.55, uv: F.plastic });
      b.add(rbox(0.54, 0.07, 0.54, 0.03, 1), { p: [0, 0.935, 0], color: 0x18602c, bright: 0.5 });
    }),
  };
}

function addStall(b, people, glowV, glowH, x, z, R, F, phys) {
  const y0 = Math.abs(x) > STREET.halfRoad ? PAVE_Y : 0; // stalls parked in the kerb lane stand on the road
  phys.obstacles.push({ shape: 'box', x, z: z - 0.04, hx: 0.98, hy: 0.92, hz: 0.56 }, { shape: 'cyl', x: x + 1.25, z: z - 0.1, r: 0.18, hh: 0.5 }, { shape: 'box', x: x + 0.9, z: z + 0.75, hx: 0.31, hy: 0.33, hz: 0.21 });
  const canopy = pick(R, [0xd0202a, 0x1f5fd0, 0xe8b020, 0x1f8a48, 0xe85a9a]);
  const STEEL = 0x9aa2aa, gl = { uv: F.gloss };
  // cart: rounded steel body on bicycle wheels, push handle, shelf
  b.add(rbox(1.8, 0.78, 0.9, 0.05, 2), { p: [x, 0.66, z], uv: F.steel, bright: 0.8 });
  b.add(rbox(1.94, 0.05, 1.02, 0.02, 1), { p: [x, 1.07, z], uv: F.steel, bright: 1.0 });
  b.add(G.box, { p: [x, 0.3, z], s: [1.7, 0.04, 0.8], color: 0x5a6068, bright: 0.7 });
  for (const sx of [-0.72, 0.72]) for (const sz of [-0.46, 0.46]) {
    b.add(G.torus, { p: [x + sx, 0.27, z + sz], s: 0.25, color: 0x0c0c0e, shade: 0.2 });
    b.add(G.cyl6, { p: [x + sx, 0.27, z + sz], r: [HALF_PI, 0, 0], s: [0.05, 0.05, 0.05], color: 0xc8ccd4, bright: 0.8 });
  }
  b.add(tube([[x + 0.95, 0.9, z - 0.4], [x + 1.15, 1.0, z - 0.4], [x + 1.15, 1.0, z + 0.4], [x + 0.95, 0.9, z + 0.4]], 0.02, 5), { color: 0xc8ccd4, bright: 0.8 });
  // lit glass case: frame + shelves of food
  b.add(G.box, { p: [x - 0.3, 1.41, z], s: [1.1, 0.62, 0.72], uv: F.food, bright: 1.1, shade: 0.12 });
  for (const sx of [-0.85, 0.25]) for (const sz of [-0.36, 0.36]) b.add(G.box, { p: [x + sx, 1.41, z + sz], s: [0.035, 0.66, 0.035], color: 0x30343a });
  b.add(G.box, { p: [x - 0.3, 1.74, z], s: [1.16, 0.05, 0.78], color: 0x30343a });
  for (let i = 0; i < 6; i++) b.add(G.sph, { p: [x - 0.75 + i * 0.18, 1.2 + (i % 2) * 0.24, z + 0.3], s: [0.07, 0.05, 0.07], color: pick(R, [0xc26a22, 0xe8c060, 0xd04030, 0xf0e0c0, 0x7ab040]), bright: 1.3, shade: 0.1 });
  b.add(G.box, { p: [x - 0.3, 1.38, z + 0.1], s: [1.04, 0.02, 0.5], color: 0xd0d0c8, bright: 1.2 });
  for (let i = 0; i < 4; i++) b.add(G.cyl6, { p: [x - 0.72 + i * 0.26, 1.87, z + 0.2], s: [0.045, 0.2, 0.045], color: pick(R, [0xc03020, 0x403010, 0xe8c040, 0x206030]), bright: 0.9, ...gl }); // sauce bottles
  // wok burner: gas ring, flame, wok with a handle; stock pot with lid
  b.add(G.cyl, { p: [x + 0.55, 1.14, z + 0.1], s: [0.16, 0.1, 0.16], color: 0x202024, bright: 0.8 });
  b.add(G.cone, { p: [x + 0.55, 1.2, z + 0.1], s: [0.12, 0.12, 0.12], color: 0x40a0ff, bright: 3.5, shade: 0 });
  b.add(lathe([[0.001, 0], [0.16, 0.03], [0.27, 0.11], [0.3, 0.16], [0.28, 0.16], [0.16, 0.06], [0.001, 0.03]], 12), { p: [x + 0.55, 1.22, z + 0.1], color: 0x18181c, bright: 1.0, ...gl });
  b.add(G.rod, { ...seg([x + 0.8, 1.38, z + 0.1], [x + 1.08, 1.46, z + 0.2], 0.03), color: 0x6a4a2a });
  glowV(x + 0.55, 1.35, z + 0.4, 0.9, 0.9, 0xff9040, 0.5);
  b.add(G.cyl, { p: [x + 0.6, 1.26, z - 0.28], s: [0.19, 0.34, 0.19], color: 0x80888e, bright: 0.9, ...gl });
  b.add(G.dome, { p: [x + 0.6, 1.43, z - 0.28], s: [0.2, 0.06, 0.2], color: 0xa0a8ae, bright: 0.95, ...gl });
  // gas bottle beside the cart (orange cylinder, domed top, valve + hose)
  const gx = x + 1.25, gz = z - 0.1, gas = pick(R, [0xe86a18, 0x2a8a48, 0xc8c8c0]);
  b.add(G.cyl, { p: [gx, 0.5, gz], s: [0.17, 0.62, 0.17], color: gas, bright: 0.75, ...gl });
  b.add(G.dome, { p: [gx, 0.81, gz], s: [0.17, 0.12, 0.17], color: gas, bright: 0.8, ...gl });
  b.add(G.torus, { p: [gx, 0.2, gz], r: [HALF_PI, 0, 0], s: 0.16, color: 0x202024, shade: 0.2 });
  b.add(G.torus, { p: [gx, 0.98, gz], r: [HALF_PI, 0, 0], s: 0.1, color: gas, bright: 0.7 });
  b.add(tube([[gx, 0.94, gz], [gx - 0.2, 1.12, gz + 0.1], [x + 0.75, 1.05, z + 0.1]], 0.012, 4), { color: 0x0a0a0c });
  // umbrella: 8 striped panels on ribs, pole in a concrete base; fluorescent tube + bare bulb
  const ux = x + 0.2, uz = z - 0.2;
  b.add(G.box, { p: [ux, 1.6, uz - 0.3], s: [0.045, 3.1, 0.045], color: 0x9a9fa6, bright: 0.8 });
  b.add(G.cyl, { p: [ux, 0.24, uz - 0.3], s: [0.2, 0.16, 0.2], color: 0x6a6870, bright: 0.6 });
  const um = new THREE.ConeGeometry(1.85, 0.62, 8, 1, true);
  b.add(um, { p: [ux, 3.02, uz], color: canopy, bright: 0.85, shade: 0.5, uv: F.canvas });
  b.add(new THREE.ConeGeometry(1.83, 0.61, 8, 1, true).scale(-1, 1, 1), { p: [ux, 3.0, uz], color: canopy, bright: 1.0, shade: 0.2, uv: F.canvas }); // lit underside
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; b.add(G.rod, { ...seg([ux, 3.28, uz], [ux + Math.cos(a) * 1.82, 2.72, uz + Math.sin(a) * 1.82], 0.02), color: 0x30343a }); }
  b.add(G.box, { p: [x - 0.3, 2.3, z + 0.3], s: [1.1, 0.045, 0.045], color: 0xf4fff8, bright: 3.4, shade: 0 });
  b.add(G.sph, { p: [ux, 2.5, uz + 0.5], s: 0.07, color: 0xfff2c8, bright: 6, shade: 0 });
  glowV(ux, 2.4, z + 0.5, 3.0, 2.6, 0xffd890, 0.36);
  glowH(x, z + 0.8, 5.5, 5.5, 0xffd890, 0.14, 'dot', 0.2);
  glowH(x, z + 5, 2.2, 9, 0xffd890, 0.14);
  // menu board hanging off the cart
  b.add(G.box, { p: [x - 0.3, 0.72, z + 0.48], s: [0.9, 0.62, 0.04], uv: F.menu, bright: 1.1, shade: 0.1 });
  // ice chest + bucket
  b.add(rbox(0.6, 0.42, 0.4, 0.05, 1), { p: [x + 0.9, 0.37, z + 0.75], color: 0xd02828, bright: 0.7, uv: F.plastic });
  b.add(rbox(0.62, 0.07, 0.42, 0.03, 1), { p: [x + 0.9, 0.61, z + 0.75], color: 0xf0f0f0, bright: 0.75, ...gl });
  // folding steel tables + plastic stools, bowls, condiment caddy, tissue box
  for (const [tx, tz] of [[x - 0.15, z - 2.3], [x + 0.1, z - 3.9]]) {
    phys.props.push({ type: 'table', x: tx, y: y0, z: tz });
    const stools = [[-0.66, 0], [0.66, 0], [0, 0.68], [0, -0.68]];
    stools.forEach(([sx, sz], i) => {
      phys.props.push({ type: 'stool', x: tx + sx, y: y0, z: tz + sz, color: (i + (tz > z - 3 ? 0 : 1)) % 2 ? 0xd0202a : 0x2060d0 });
      if (R() < 0.6) addPerson(people, tx + sx, tz + sz, Math.atan2(sx, sz), R, { sit: true, y: y0, anim: [tx + sx, tz + sz, R() * 6.28, 0] });
    });
  }
  addPerson(people, x + 0.1, z - 0.8, Math.PI, R, { apron: true, pose: 'down', hat: R() < 0.6 ? 'cap' : null, hatColor: 0xf0f0f0, legs: 'long', anim: [x + 0.1, z - 0.8, R() * 6.28, 0] }); // vendor behind the cart
}

function buildStreetLife(b, people, walkers, glowV, glowH, R, F, phys) {
  people.spots = []; // where the standing pedestrians are (debug close-ups)
  // night-market stalls: on the pavements and parked in the kerb lane
  for (const [x, z] of [[-8.6, -14], [8.5, -38], [6.2, -74], [-8.6, -100], [8.5, -122], [-6.3, -158], [8.5, -176], [-8.6, -44]]) {
    addStall(b, people, glowV, glowH, x, z, R, F, phys);
  }
  // pedestrians: half stand about (sway), half stroll along the pavements
  for (let i = 0; i < 64; i++) {
    const side = i % 2 ? 1 : -1, x = side * (7.75 + R() * 1.9), z = 14 - R() * 212;
    if (i % 5 < 2) {
      const dir = R() < 0.5 ? 1 : -1, sp = 0.9 + R() * 0.6;
      addPerson(walkers, x, z, dir > 0 ? 0 : Math.PI, R, { pose: R() < 0.3 ? 'bag' : 'down', anim: [x, z, R() * 6.28, dir * sp] });
    } else {
      people.spots.push([x, z]);
      addPerson(people, x, z, R() * 6.28, R, { anim: [x, z, R() * 6.28, 0] });
      if (R() < 0.5) { const a = R() * 6.28; addPerson(people, x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7, Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI, R, { anim: [x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7, R() * 6.28, 0] }); }
    }
  }
  // a small group waiting at the zebra crossing
  for (const [x, dz] of [[-7.6, 0.4], [-8.1, -0.5], [7.7, 0.2], [7.5, -0.9], [8.2, 0.9]]) {
    addPerson(people, x, STREET.zebraZ + dz, x < 0 ? -HALF_PI : HALF_PI, R, { anim: [x, STREET.zebraZ + dz, R() * 6.28, 0] });
  }
  // street furniture: bins, plant pots, parked motorbikes along the kerb, a phone box
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, z = 6 - i * 12.5 - R() * 5, x = side * 7.45;
    if (i % 4 === 0) { // parked scooters in a row
      phys.obstacles.push({ shape: 'box', x, z: z - 0.75, hx: 0.42, hy: 0.62, hz: 1.2 });
      for (let k = 0; k < 3; k++) {
        const bz = z - k * 0.75, col = pick(R, [0xc01820, 0x1840a0, 0x202024, 0xe8e8e8]);
        const c0 = Math.cos(0.35 * side), s0 = Math.sin(0.35 * side);
        for (const wd of [-0.55, 0.55]) b.add(G.torus, { p: [x + s0 * wd, 0.42, bz + c0 * wd], r: [0, HALF_PI + 0.35 * side, 0], s: 0.26, color: 0x0a0a0c, shade: 0.2 });
        b.add(rbox(0.26, 0.3, 1.0, 0.1, 2), { p: [x, 0.74, bz], r: [0, 0.35 * side, 0], color: col, bright: 0.55, uv: F.gloss });
        b.add(rbox(0.28, 0.1, 0.62, 0.04, 1), { p: [x + s0 * 0.2, 0.95, bz + c0 * 0.2], r: [0, 0.35 * side, 0], color: 0x101014, bright: 0.8 });
        b.add(rbox(0.34, 0.46, 0.14, 0.05, 1), { p: [x - s0 * 0.42, 0.92, bz - c0 * 0.42], r: [0.2, 0.35 * side, 0], color: col, bright: 0.55, uv: F.gloss });
        b.add(G.box, { p: [x - s0 * 0.42, 1.2, bz - c0 * 0.42], r: [0, 0.35 * side, 0], s: [0.6, 0.03, 0.03], color: 0x30303a });
      }
    } else if (i % 4 === 1) { // green wheelie bin + bags
      phys.props.push({ type: 'bin', x: side * 7.8, y: PAVE_Y, z });
      b.add(G.sph, { p: [side * 7.8, 0.4, z + 0.55], s: [0.26, 0.24, 0.26], color: 0x101014, bright: 0.9, uv: F.gloss });
    } else if (i % 4 === 2) { // big ceramic plant pot
      phys.obstacles.push({ shape: 'cyl', x: side * 7.9, z, r: 0.34, hh: 0.4 });
      b.add(lathe([[0.2, 0], [0.3, 0.3], [0.34, 0.5], [0.3, 0.56], [0.001, 0.5]], 10), { p: [side * 7.9, 0.16, z], color: 0x3a5a8a, bright: 0.6, uv: F.gloss });
      for (let k = 0; k < 4; k++) b.add(G.sph, { p: [side * 7.9 + (R() - 0.5) * 0.3, 0.95 + R() * 0.5, z + (R() - 0.5) * 0.3], s: [0.3, 0.34, 0.3], color: pick(R, [0x1f6a38, 0x2a8a48, 0x245a30]), bright: 0.45 });
    } else { // fire hydrant / bollards
      phys.obstacles.push({ shape: 'cyl', x: side * 7.4, z, r: 0.13, hh: 0.4 }, { shape: 'cyl', x: side * 7.4, z: z - 1.4, r: 0.08, hh: 0.45 }, { shape: 'cyl', x: side * 7.4, z: z - 2.8, r: 0.08, hh: 0.45 });
      b.add(lathe([[0.12, 0], [0.1, 0.1], [0.09, 0.5], [0.11, 0.52], [0.08, 0.62], [0.001, 0.66]], 8), { p: [side * 7.4, 0.16, z], color: 0xc8201c, bright: 0.6, uv: F.gloss });
      for (const k of [1, 2]) b.add(G.cyl, { p: [side * 7.4, 0.5, z - k * 1.4], s: [0.07, 0.7, 0.07], color: k % 2 ? 0xe8e4dc : 0xd81f2a, bright: 0.5 });
    }
  }
}

// ---------------------------------------------------------------------------
// Skyline: mid-rise blocks right behind the shophouses, then three rows of
// towers with setbacks, crowns, spires and rooftop signs (real geometry ->
// parallax as you drive), in front of the painted far skyline.
// ---------------------------------------------------------------------------
function buildTowers(b, cb, signs, glowV, R, tex) {
  const Hs = tex.sign.signs.filter((s) => !s.vertical);
  const slab = (x, y0, z, w, d, h, bright, tint) => b.add(G.box, {
    p: [x, y0 + h / 2, z], s: [w, h, d], color: tint, bright,
    uv: [0, 0, Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 12))],
  });
  const add = (x, z, w, d, h, bright, style = Math.floor(R() * 4)) => {
    const tint = pick(R, [0xffffff, 0xffd8c0, 0xc8d8ff, 0xffc0e8, 0xd0fff0]);
    let top = h;
    if (style === 1) { // two setbacks
      slab(x, 0, z, w, d, h * 0.6, bright, tint); slab(x, h * 0.6, z, w * 0.78, d * 0.78, h * 0.28, bright, tint); slab(x, h * 0.88, z, w * 0.5, d * 0.5, h * 0.12, bright, tint);
    } else if (style === 2) { // slab with a bright crown band
      slab(x, 0, z, w, d, h, bright, tint);
      cb.add(G.box, { p: [x, h + 1.2, z], s: [w * 1.02, 2.4, d * 1.02], color: pick(R, [0xff2e9a, 0x2ff3ff, 0xffcf3a]), bright: bright * 1.6, shade: 0 });
      top = h + 2.4;
    } else if (style === 3) { // twin shafts joined by a podium
      slab(x, 0, z, w, d, h * 0.3, bright, tint); slab(x - w * 0.27, h * 0.3, z, w * 0.42, d * 0.8, h * 0.7, bright, tint); slab(x + w * 0.27, h * 0.3, z, w * 0.42, d * 0.8, h * 0.58, bright, tint);
    } else slab(x, 0, z, w, d, h, bright, tint);
    if (h > 60) { // spire + red aircraft-warning light
      cb.add(G.box, { p: [x, top + 5, z], s: [0.6, 10, 0.6], color: 0x202030, bright: 1 });
      glowV(x, top + 10.5, z, 9, 9, 0xff2010, 1.2);
      glowV(x, top + 10.5, z, 2.2, 2.2, 0xff6040, 3);
    }
    return top;
  };
  for (const side of [-1, 1]) {
    // mid-rise apartment blocks just behind the shophouses, some with rooftop neon signs
    for (let z = 22, i = 0; z > -270; z -= 17 + R() * 14, i++) {
      const w = 11 + R() * 7, h = 20 + R() * 20, x = side * (23 + R() * 5);
      slab(x, 0, z, 10, w, h, 0.75, pick(R, [0xffe0c8, 0xd0dcff, 0xffd0e8]));
      if (i % 2 === 0 && z > STREET.gateZ + 20) {
        const def = Hs[Math.floor(R() * Hs.length)], sw = 8.5, sh = 5;
        const sx = x - side * 2, sy = h + sh / 2 + 1.2;
        signs.add(G.plane, { p: [sx, sy, z + w / 2 - 1], s: [sw, sh, 1], uv: def.uv, bright: 1.25 });
        cb.add(G.box, { p: [sx, sy, z + w / 2 - 1.2], s: [sw + 0.4, sh + 0.4, 0.3], color: 0x08080c });
        for (const fx of [-3, 0, 3]) cb.add(G.box, { p: [sx + fx, h + 0.6, z + w / 2 - 1.4], s: [0.2, 1.4, 0.2], color: 0x101018 });
        glowV(sx, sy, z + w / 2 - 0.9, sw * 2, sh * 2, def.glow, 0.2);
      }
    }
    // three rows of towers, further and taller
    for (const [dist, hMin, hVar, step] of [[44, 40, 60, 30], [78, 60, 90, 38], [120, 80, 130, 52]]) {
      for (let z = 40; z > -360; z -= step * (0.7 + R() * 0.6)) add(side * (dist + R() * 26), z, 15 + R() * 14, 15 + R() * 14, hMin + R() * hVar, 1.0 + dist / 120);
    }
  }
  // the cluster seen through and above the gate
  for (const [x, z, h, st] of [[-52, -400, 170, 1], [34, -440, 240, 2], [84, -380, 130, 3], [-110, -430, 190, 2], [130, -450, 160, 1], [-14, -520, 150, 0], [60, -560, 210, 1], [-80, -600, 260, 2], [0, -700, 300, 1]]) {
    add(x, z, 24 + R() * 10, 24, h, 4, st);
  }
}
