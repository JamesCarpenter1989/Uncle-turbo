// vehicles.js — Bangkok traffic with rounded, lofted bodies.
// Each model is ONE merged geometry on the shared per-vertex PBR material
// (paint, glass, chrome, lamps, decals all in one draw call) plus one additive
// glow mesh. Repeated vehicles share their geometry. Every traffic wheel in the
// scene is an instance of a single InstancedMesh (1 draw call) and spins.
// All models face -Z (same way as the player: Yaowarat is one-way).
import * as THREE from 'three';
import { Batch, G, MAT, rbox, tube, lathe, loft, rng } from './kit.js';
import { buildTukTuk, spinWheels } from './tuktuk.js';
import { wheelGeo } from './parts.js';
import { addPerson } from './human.js';

const HP = Math.PI / 2, FLAT = [-HP, 0, 0];
const GLASS = 0x0b1020, CH = 0xeeeef4, TAIL = 0xff0018, BLACK = 0x0c0c10;

function kit(V) {
  const b = new Batch({ pbr: true, uv: V.white, m: MAT.paint });
  b.T = V.people; // passengers are dressed from the people tiles in the vehicle atlas
  return { b, gl: new Batch({ pbr: true, uv: V.white, m: MAT.glass }), glow: new Batch(), wheels: [], V };
}
/** Tail-light halos + the red smear they leave on the wet road behind + headlight pool. */
function lights(k, tex, x, y, zTail, zHead, size, roadW) {
  const GL = tex.glow;
  for (const s of [-1, 1]) k.glow.add(G.plane, { p: [s * x, y, zTail + 0.05], s: [size, size, 1], color: TAIL, bright: 0.4, uv: GL.dot });
  k.glow.add(G.plane, { p: [0, 0.035, zTail + 3.6], r: FLAT, s: [roadW, 7.5, 1], color: TAIL, bright: 0.45, uv: GL.streak });
  k.glow.add(G.plane, { p: [0, 0.035, zHead - 5], r: FLAT, s: [roadW * 1.5, 9, 1], color: 0xfff0c8, bright: 0.16, uv: GL.beam });
  for (const s of [-1, 1]) k.glow.add(G.plane, { p: [s * x, y - 0.06, zHead - 0.06], r: [0, Math.PI, 0], s: [size, size, 1], color: 0xfff0c8, bright: 0.5, uv: GL.dot });
}
function arches(k, x, zs, r) {
  for (const z of zs) for (const s of [-1, 1]) {
    k.b.add(G.disc, { p: [s * x, r * 0.98, z], r: [0, s * HP, 0], s: r * 1.16, color: 0x050507, m: MAT.matte });
    k.wheels.push({ x: s * (x - 0.075), z, r, w: 1 });
  }
}
const model = (k, name) => ({ name, geometry: k.b.geometry(), glass: k.gl.empty ? null : k.gl.geometry(), glow: k.glow.geometry(), wheels: k.wheels });

// ---------------------------------------------------------------------------
// Toyota-style saloon taxi
// ---------------------------------------------------------------------------
function sedanTaxi(tex, { body, top, name }) {
  const V = tex.veh.rects, k = kit(V), b = k.b;
  const two = top !== body;
  // lower body shell
  b.add(loft([
    { z: -2.27, w: 0.6, y0: 0.44, y1: 0.7, n: 3 }, { z: -2.21, w: 0.77, y0: 0.33, y1: 0.8, n: 3.4 },
    { z: -2.05, w: 0.85, y0: 0.27, y1: 0.89, n: 4 }, { z: -1.5, w: 0.885, y0: 0.25, y1: 0.955, n: 4.6, tw: 0.94 },
    { z: -0.92, w: 0.89, y0: 0.25, y1: 1.0, n: 4.6, tw: 0.93 }, { z: 0.1, w: 0.89, y0: 0.25, y1: 1.0, n: 4.6, tw: 0.93 },
    { z: 1.35, w: 0.89, y0: 0.25, y1: 1.0, n: 4.6, tw: 0.93 }, { z: 1.92, w: 0.87, y0: 0.27, y1: 0.985, n: 4.4, tw: 0.93 },
    { z: 2.16, w: 0.82, y0: 0.31, y1: 0.95, n: 3.8 }, { z: 2.27, w: 0.7, y0: 0.42, y1: 0.86, n: 3.2 },
  ], 28), { color: body, uv: V.skinTaxi, proj: [-2.27, 2.27, 0.25, 1.0], colorAt: (x, y) => (y < 0.4 ? 0x16161a : two && y > 0.74 ? top : null) });
  // glasshouse (dark reflective glass) + painted roof + pillars
  b.add(loft([
    { z: -1.02, w: 0.79, y0: 0.95, y1: 1.0 }, { z: -0.72, w: 0.775, y0: 0.95, y1: 1.24, tw: 0.9 }, { z: -0.4, w: 0.76, y0: 0.95, y1: 1.42, tw: 0.84 },
    { z: 0.2, w: 0.76, y0: 0.95, y1: 1.465, tw: 0.83 }, { z: 0.95, w: 0.76, y0: 0.95, y1: 1.43, tw: 0.84 },
    { z: 1.3, w: 0.77, y0: 0.95, y1: 1.24, tw: 0.9 }, { z: 1.62, w: 0.79, y0: 0.95, y1: 1.0 },
  ].map((s) => ({ n: 4, ...s })), 24), { color: GLASS, m: MAT.glass });
  b.add(loft([
    { z: -0.5, w: 0.6, y0: 1.39, y1: 1.42 }, { z: -0.38, w: 0.655, y0: 1.385, y1: 1.45 }, { z: 0.2, w: 0.665, y0: 1.4, y1: 1.485 },
    { z: 0.92, w: 0.655, y0: 1.385, y1: 1.455 }, { z: 1.04, w: 0.6, y0: 1.38, y1: 1.41 },
  ].map((s) => ({ n: 5, ...s })), 20), { color: top, uv: V.skinPaint, proj: [-0.5, 1.04, 0.3, 1.49] });
  for (const s of [-1, 1]) {
    b.limb([s * 0.775, 0.99, -1.0], [s * 0.645, 1.41, -0.42], 0.04, 0.035, { color: top });        // A pillar
    b.limb([s * 0.645, 1.41, 0.94], [s * 0.775, 0.99, 1.58], 0.045, 0.04, { color: top });        // C pillar
    b.limb([s * 0.78, 0.99, 0.28], [s * 0.66, 1.43, 0.26], 0.036, 0.03, { color: BLACK, m: MAT.plastic }); // B pillar
    b.limb([s * 0.648, 1.43, -0.4], [s * 0.648, 1.43, 0.93], 0.03, 0.03, { color: top });           // cant rail
    b.add(tube([[s * 0.8, 1.0, -0.98], [s * 0.815, 1.0, 0.2], [s * 0.8, 1.0, 1.58]], 0.014, 5), { color: CH, m: MAT.chrome }); // belt line
    // door seams, handles, mirror
    for (const z of [-0.86, 0.27, 1.28]) b.add(rbox(0.012, 0.56, 0.014, 0.004, 1), { p: [s * 0.884, 0.68, z], color: 0x08080a, m: MAT.matte });
    for (const z of [-0.02, 1.02]) b.add(rbox(0.02, 0.03, 0.13, 0.01, 1), { p: [s * 0.892, 0.88, z], color: CH, m: MAT.chrome });
    b.add(G.sph, { p: [s * 0.95, 1.04, -0.78], s: [0.09, 0.065, 0.05], color: two ? top : body });
    b.add(G.sph, { p: [s * 0.95, 1.04, -0.755], s: [0.075, 0.05, 0.03], color: 0xc8d8f0, m: [0.03, 1, 0] });
    // door lettering
    b.add(G.plane, { p: [s * 0.893, 0.62, -0.3], r: [0, s * HP, 0], s: [0.7, 0.3, 1], uv: V.door, color: body, m: MAT.paint });
    // headlights (swept-back) + fog lamps, tail lamps with amber + reverse segments
    b.add(rbox(0.4, 0.13, 0.16, 0.05, 2), { p: [s * 0.56, 0.76, -2.17], r: [0, s * 0.42, 0], color: 0xfff4d8, bright: 3.2, m: MAT.emis, uv: V.lensHead });
    b.add(G.sph, { p: [s * 0.64, 0.45, -2.2], s: [0.07, 0.045, 0.04], color: 0xfff0c0, bright: 2.2, m: MAT.emis });
    b.add(rbox(0.42, 0.17, 0.14, 0.05, 2), { p: [s * 0.58, 0.84, 2.17], r: [0, -s * 0.38, 0], color: TAIL, bright: 2.1, m: MAT.emis, uv: V.lensTail });
    b.add(rbox(0.14, 0.1, 0.1, 0.03, 1), { p: [s * 0.34, 0.84, 2.235], color: 0xffa020, bright: 1.4, m: MAT.emis });
    b.add(rbox(0.12, 0.04, 0.03, 0.01, 1), { p: [s * 0.6, 0.48, 2.25], color: 0xff1818, bright: 1.3, m: MAT.emis });
  }
  // grille, bumper lip, boot lid seam + chrome strip, plates, exhaust
  b.add(G.plane, { p: [0, 0.6, -2.284], r: [0, Math.PI, 0], s: [0.66, 0.2, 1], uv: V.grille, color: 0xffffff, m: MAT.plastic });
  b.add(tube([[-0.33, 0.71, -2.27], [0, 0.715, -2.285], [0.33, 0.71, -2.27]], 0.012, 5), { color: CH, m: MAT.chrome });
  b.add(tube([[-0.3, 0.955, 2.2], [0, 0.96, 2.235], [0.3, 0.955, 2.2]], 0.012, 5), { color: CH, m: MAT.chrome });
  b.add(G.plane, { p: [0, 0.63, 2.284], s: [0.48, 0.24, 1], uv: V.plateTaxi, color: 0xffffff, m: [0.5, 0, 0.3] });
  b.add(G.plane, { p: [0.47, 0.6, 2.284], s: [0.12, 0.12, 1], uv: V.stkGas, color: 0xffffff, m: [0.3, 0, 0.12, 0.6] });
  b.add(G.plane, { p: [-0.36, 1.13, 1.468], r: [-0.93, 0, 0], s: [0.26, 0.09, 1], uv: V.stkLove, color: 0xffffff, m: [0.3, 0, 0.3, 0.6] }); // rear-screen sticker
  b.add(G.plane, { p: [0, 0.44, -2.3], r: [0, Math.PI, 0], s: [0.48, 0.24, 1], uv: V.plateTaxi, color: 0xffffff, m: [0.5, 0, 0.3] });
  b.limb([0.5, 0.27, 2.0], [0.5, 0.27, 2.3], 0.03, 0.03, { color: CH, m: MAT.chrome });
  b.add(tube([[0, 1.0, 1.75], [0.02, 1.3, 1.8], [0.02, 1.7, 2.0]], 0.006, 4), { color: BLACK, m: MAT.plastic }); // aerial
  // lit TAXI-METER roof box
  b.add(rbox(0.7, 0.2, 0.2, 0.05, 2), { p: [0, 1.6, 0.2], color: 0xffe14a, bright: 1.25, m: MAT.emis });
  b.add(G.plane, { p: [0, 1.6, 0.31], s: [0.62, 0.18, 1], uv: V.taxi, color: 0xffffff, bright: 1.45, m: MAT.emis });
  b.add(G.plane, { p: [0, 1.6, 0.09], r: [0, Math.PI, 0], s: [0.62, 0.18, 1], uv: V.taxi, color: 0xffffff, bright: 1.45, m: MAT.emis });
  k.glow.add(G.plane, { p: [0, 1.6, 0.34], s: [1.6, 0.9, 1], color: 0xffd040, bright: 0.35, uv: tex.glow.dot });
  arches(k, 0.895, [-1.42, 1.38], 0.315);
  lights(k, tex, 0.58, 0.84, 2.27, -2.27, 1.0, 2.4);
  return model(k, name);
}

// ---------------------------------------------------------------------------
// Red-and-cream city bus
// ---------------------------------------------------------------------------
function cityBus(tex) {
  const V = tex.veh.rects, k = kit(V), b = k.b, gl = k.gl, R = rng(2525);
  const RED = 0xc81e26, CREAM = 0xe9dfc4, L = 10.5, hz = L / 2, SILL = 1.7, HEAD = 2.56;
  const sec = (z, w, y0, y1, n) => ({ z, w, y0, y1, n });
  const skin = { uv: V.skinBus, proj: [-hz, hz, 0.38, 3.1], m: MAT.oldPaint };
  // The body is built in three pieces so the side windows are real openings: lower shell up to the
  // window sill (its top is the dark deck you see the seats standing on), roof, and solid end blocks.
  b.add(loft([
    sec(-hz, 1.05, 0.6, SILL - 0.03, 4), sec(-hz + 0.08, 1.2, 0.46, SILL, 5.5), sec(-hz + 0.3, 1.25, 0.4, SILL, 7), sec(-2, 1.25, 0.38, SILL, 8),
    sec(2, 1.25, 0.38, SILL, 8), sec(hz - 0.3, 1.25, 0.4, SILL, 7), sec(hz - 0.08, 1.2, 0.46, SILL, 5.5), sec(hz, 1.05, 0.6, SILL - 0.03, 4),
  ], 32), { color: RED, ...skin, colorAt: (x, y) => (y > SILL - 0.02 && Math.abs(x) < 1.17 ? 0x15161a : y < 0.52 ? 0x16161a : y > 1.56 ? CREAM : y > 1.46 ? 0xf2c81a : null) });
  b.add(loft([
    sec(-hz, 1.05, HEAD, 2.86, 4), sec(-hz + 0.08, 1.2, HEAD, 3.0, 5.5), sec(-hz + 0.3, 1.25, HEAD, 3.08, 7), sec(-2, 1.25, HEAD, 3.1, 8),
    sec(2, 1.25, HEAD, 3.1, 8), sec(hz - 0.3, 1.25, HEAD, 3.08, 7), sec(hz - 0.08, 1.2, HEAD, 3.0, 5.5), sec(hz, 1.05, HEAD, 2.86, 4),
  ], 32), { color: CREAM, ...skin });
  const Z0 = -hz + 0.5, Z1 = hz - 0.9; // the glazed length
  b.add(loft([sec(-hz, 1.05, SILL - 0.02, HEAD + 0.02, 4), sec(-hz + 0.08, 1.2, SILL - 0.02, HEAD + 0.02, 5.5), sec(-hz + 0.3, 1.25, SILL - 0.02, HEAD + 0.02, 7), sec(Z0, 1.25, SILL - 0.02, HEAD + 0.02, 8)], 32), { color: CREAM, ...skin });
  b.add(loft([sec(Z1, 1.25, SILL - 0.02, HEAD + 0.02, 8), sec(hz - 0.3, 1.25, SILL - 0.02, HEAD + 0.02, 7), sec(hz - 0.08, 1.2, SILL - 0.02, HEAD + 0.02, 5.5), sec(hz, 1.05, SILL - 0.02, HEAD + 0.02, 4)], 32), { color: CREAM, ...skin });
  // ---- interior: lit ceiling, tube lights, seats, poles, passengers --------------
  b.add(G.plane, { p: [0, HEAD - 0.004, (Z0 + Z1) / 2], r: [HP, 0, 0], s: [2.44, Z1 - Z0, 1], uv: V.grain, color: 0xd9dccb, m: [0.9, 0, 0.22] });
  for (const x of [-0.55, 0.55]) b.add(rbox(0.07, 0.03, Z1 - Z0 - 0.6, 0.012, 1), { p: [x, HEAD - 0.03, (Z0 + Z1) / 2], color: 0xeafff4, bright: 2.1, m: MAT.emis });
  for (const x of [-0.32, 0.32]) b.add(tube([[x, HEAD - 0.16, Z0 + 0.2], [x, HEAD - 0.16, 0], [x, HEAD - 0.16, Z1 - 0.2]], 0.014, 5), { color: CH, m: MAT.chrome });
  b.add(G.plane, { p: [0, 2.13, Z0 + 0.012], s: [2.44, HEAD - SILL, 1], uv: V.grain, color: 0x8a9488, m: [0.8, 0, 0.14] });               // bulkhead behind the driver
  b.add(G.plane, { p: [0, 2.13, Z1 - 0.012], r: [0, Math.PI, 0], s: [2.44, HEAD - SILL, 1], uv: V.grain, color: 0x8a9488, m: [0.8, 0, 0.14] });
  const lit = { m: [0.9, 0, 0.1], dim: 0.9, bust: true };
  for (let z = Z0 + 1.0, i = 0; z < Z1 - 0.1; z += 0.95, i++) {
    for (const s of [-1, 1]) {
      if (s < 0 && (i === 0 || i === 5)) continue; // door wells
      b.add(rbox(0.88, 0.56, 0.075, 0.035, 2), { p: [s * 0.74, SILL + 0.26, z], r: [0.08, 0, 0], uv: V.busSeat, color: 0x2f62a8, m: [0.5, 0.02, 0.07, 0.3] });
      b.add(tube([[s * 0.34, SILL + 0.5, z + 0.02], [s * 0.5, SILL + 0.585, z + 0.03], [s * 1.1, SILL + 0.585, z + 0.03]], 0.013, 5), { color: CH, m: MAT.chrome });
      for (const px of [0.52, 0.95]) if (R() < 0.5) addPerson(b, s * px, z - 0.2, (R() - 0.5) * 0.5, R, { sit: true, y: SILL - 0.48, ...lit, pose: R() < 0.3 ? 'phone' : 'lap' });
    }
    if (i % 3 === 1) for (const s of [-1, 1]) b.add(G.cyl, { p: [s * 0.3, 2.13, z - 0.3], s: [0.014, HEAD - SILL, 0.014], color: CH, m: MAT.chrome });
  }
  addPerson(b, 0.1, 1.6, Math.PI * 0.6, R, { y: SILL - 0.9, ...lit, pose: 'phone' }); // one strap-hanger in the aisle
  // ---- side glazing: pillars, rails, sliding-pane bar; the glass is real, tinted, reflective -------
  const NW = 7, pitch = (Z1 - Z0) / NW;
  for (const s of [-1, 1]) {
    for (let i = 0; i <= NW; i++) b.add(rbox(0.06, HEAD - SILL + 0.04, i === 0 || i === NW ? 0.12 : 0.085, 0.02, 1), { p: [s * 1.222, (SILL + HEAD) / 2, Z0 + i * pitch], color: CREAM, uv: V.skinPaint, m: MAT.oldPaint });
    for (const y of [SILL + 0.012, HEAD - 0.012]) b.add(rbox(0.05, 0.045, Z1 - Z0, 0.012, 1), { p: [s * 1.232, y, (Z0 + Z1) / 2], color: 0x14161a, m: MAT.rubber, uv: V.grain });
    b.add(rbox(0.022, 0.03, Z1 - Z0, 0.008, 1), { p: [s * 1.243, SILL + 0.44, (Z0 + Z1) / 2], color: 0xb8bcc4, m: MAT.steel });
    for (let i = 0; i < NW; i++) {
      const zc = Z0 + (i + 0.5) * pitch;
      gl.add(G.plane, { p: [s * 1.238, (SILL + HEAD) / 2, zc], r: [0, s * HP, 0], s: [pitch - 0.06, HEAD - SILL - 0.04, 1], color: 0x86b4a6 });
      b.add(rbox(0.016, 0.38, 0.024, 0.006, 1), { p: [s * 1.246, SILL + 0.64, zc + 0.02], color: 0xb8bcc4, m: MAT.steel }); // where the two sliding panes overlap
      if (s < 0 && (i === 0 || i === 4)) { // folding doors on the kerb side: dark leaves with their own lower lights
        b.add(rbox(0.035, SILL - 0.56, pitch - 0.1, 0.012, 1), { p: [s * 1.252, (SILL + 0.56) / 2, zc], color: 0x1a1c22, m: MAT.plastic, uv: V.grain });
        for (const dz of [-0.3, 0.3]) b.add(rbox(0.012, 0.62, 0.42, 0.005, 1), { p: [s * 1.272, 1.2, zc + dz], color: GLASS, m: MAT.glass });
        b.add(rbox(0.03, HEAD - SILL, 0.05, 0.01, 1), { p: [s * 1.246, (SILL + HEAD) / 2, zc], color: 0x1a1c22, m: MAT.rubber });
      }
    }
  }
  for (const s of [-1, 1]) {
    b.add(tube([[s * 1.262, 1.5, -hz + 0.4], [s * 1.262, 1.5, 0], [s * 1.262, 1.5, hz - 0.4]], 0.018, 6), { color: CH, m: MAT.chrome });
    b.add(rbox(0.02, 0.5, 2.6, 0.008, 1), { p: [s * 1.255, 1.02, 0.6], color: 0xf4f0e4, m: MAT.plastic }); // advert panel
    b.add(G.plane, { p: [s * 1.276, 1.02, 0.6], r: [0, s * HP, 0], s: [2.4, 0.42, 1], uv: V.route, color: 0xffffff, m: [0.5, 0, 0.25] });
    // route-number panel + stickers
    b.add(G.plane, { p: [s * 1.262, 1.02, s > 0 ? -4.5 : 3.95], r: [0, s * HP, 0], s: [0.44, 0.44, 1], uv: V.num25, color: 0xffffff, m: [0.4, 0, 0.3, 0.5] });
    b.add(G.plane, { p: [s * 1.262, 0.78, s > 0 ? 3.9 : -2.2], r: [0, s * HP, 0], s: [0.5, 0.18, 1], uv: V.stkSafe, color: 0xffffff, m: [0.4, 0, 0.2, 0.5] });
  }
  // rear: dark reflective window in a rubber frame, LED route board, engine grille, lamp clusters, bumper
  b.add(rbox(2.0, 0.84, 0.03, 0.012, 1), { p: [0, 2.14, hz - 0.005], color: 0x101216, m: MAT.rubber, uv: V.grain });
  b.add(rbox(1.88, 0.72, 0.03, 0.03, 2), { p: [0, 2.14, hz + 0.008], color: GLASS, m: MAT.glass });
  b.add(rbox(1.9, 0.38, 0.05, 0.02, 1), { p: [0, 2.78, hz - 0.02], color: 0x08080a, m: MAT.plastic });
  b.add(G.plane, { p: [0, 2.78, hz + 0.016], s: [1.8, 0.32, 1], uv: V.bus, color: 0xffffff, bright: 1.7, m: MAT.emis });
  b.add(G.plane, { p: [0, 1.0, hz + 0.012], s: [1.5, 0.6, 1], uv: V.grille, color: 0xffffff, m: MAT.plastic });
  b.add(rbox(2.5, 0.24, 0.22, 0.06, 2), { p: [0, 0.5, hz - 0.02], color: 0x18181c, m: MAT.plastic, uv: V.grain });
  b.add(G.plane, { p: [0, 1.5, hz + 0.012], s: [0.56, 0.2, 1], uv: V.stkSafe, color: 0xffffff, m: [0.4, 0, 0.25, 0.5] });
  b.add(G.plane, { p: [-0.62, 1.5, hz + 0.012], s: [0.3, 0.3, 1], uv: V.num25, color: 0xffffff, m: [0.4, 0, 0.3, 0.5] });
  b.add(G.plane, { p: [0.6, 1.5, hz + 0.012], s: [0.17, 0.17, 1], uv: V.stkGas, color: 0xffffff, m: [0.4, 0, 0.2, 0.5] });
  b.add(G.plane, { p: [0, 0.72, hz + 0.02], s: [0.5, 0.25, 1], uv: V.plateWhite, color: 0xffffff, m: [0.5, 0, 0.3] });
  // front: windscreen, route board, headlights
  b.add(rbox(2.2, 1.2, 0.03, 0.02, 1), { p: [0, 2.0, -hz + 0.005], color: GLASS, m: MAT.glass });
  b.add(G.plane, { p: [0, 2.82, -hz - 0.014], r: [0, Math.PI, 0], s: [1.8, 0.3, 1], uv: V.bus, color: 0xffffff, bright: 1.7, m: MAT.emis });
  b.add(rbox(2.5, 0.24, 0.22, 0.06, 2), { p: [0, 0.5, -hz + 0.02], color: 0x18181c, m: MAT.plastic, uv: V.grain });
  for (const s of [-1, 1]) {
    for (const [y, col, br, uv] of [[1.02, TAIL, 2.1, V.lensTail], [1.3, 0xffa020, 2.2, V.lensAmber], [1.58, 0xfff0e0, 0.9, V.lensHead]]) {
      b.add(lathe([[0.001, 0], [0.12, 0], [0.13, 0.02], [0.1, 0.035]], 14).rotateX(HP), { p: [s * 1.0, y, hz - 0.012], color: CH, m: MAT.chrome });
      b.add(G.disc, { p: [s * 1.0, y, hz + 0.018], s: 0.1, uv, color: col, bright: br, m: MAT.emis });
    }
    b.add(G.sph, { p: [s * 1.02, 2.96, hz - 0.03], s: [0.07, 0.04, 0.03], color: TAIL, bright: 2.6, m: MAT.emis });
    b.add(rbox(0.36, 0.2, 0.06, 0.04, 2), { p: [s * 0.86, 0.9, -hz - 0.0], color: 0xfff4d8, bright: 3, m: MAT.emis, uv: V.lensHead });
    // mirrors on arms
    b.add(tube([[s * 1.22, 2.3, -hz + 0.2], [s * 1.5, 2.36, -hz + 0.05], [s * 1.52, 2.1, -hz + 0.02]], 0.02, 5), { color: BLACK, m: MAT.plastic });
    b.add(rbox(0.2, 0.36, 0.05, 0.02, 1), { p: [s * 1.52, 1.95, -hz + 0.02], color: BLACK, m: MAT.plastic });
  }
  // roof: air-con pod + hatches
  b.add(rbox(1.6, 0.26, 2.6, 0.1, 2), { p: [0, 3.2, -0.6], color: 0xd8d0b8, m: MAT.plastic, uv: V.skinPaint });
  for (const z of [-3.6, 2.8]) b.add(rbox(0.8, 0.07, 0.8, 0.03, 1), { p: [0, 3.12, z], color: 0xbdb49c, m: MAT.plastic, uv: V.grain });
  b.limb([-0.7, 0.42, hz - 0.5], [-0.7, 0.42, hz + 0.06], 0.05, 0.05, { color: 0x3a3c44, m: MAT.steel }); // exhaust
  arches(k, 1.255, [-3.3, 3.0], 0.47);
  for (const w of k.wheels) { w.x -= Math.sign(w.x) * 0.06; w.w = 1.5; }
  lights(k, tex, 1.0, 1.02, hz, -hz, 1.5, 3.4);
  return model(k, 'bus');
}

// ---------------------------------------------------------------------------
// Blue songthaew: pick-up with a covered rear, two benches and passengers
// ---------------------------------------------------------------------------
function songthaew(tex) {
  const V = tex.veh.rects, k = kit(V), b = k.b, R = rng(42);
  const BLUE = 0x1f5fd0, YEL = 0xf2c81a;
  b.add(loft([
    { z: -2.45, w: 0.6, y0: 0.52, y1: 0.8, n: 3 }, { z: -2.38, w: 0.78, y0: 0.42, y1: 0.94, n: 3.6 }, { z: -2.15, w: 0.845, y0: 0.37, y1: 1.02, n: 4.2 },
    { z: -1.5, w: 0.865, y0: 0.35, y1: 1.09, n: 4.6, tw: 0.95 }, { z: -0.42, w: 0.865, y0: 0.35, y1: 1.09, n: 4.6, tw: 0.95 },
    { z: -0.38, w: 0.865, y0: 0.35, y1: 1.02, n: 5.5 }, { z: 2.36, w: 0.865, y0: 0.35, y1: 1.02, n: 5.5 }, { z: 2.44, w: 0.82, y0: 0.4, y1: 0.98, n: 5 },
  ], 28), { color: BLUE, uv: V.skinSong, proj: [-2.45, 2.44, 0.35, 1.09], m: MAT.oldPaint, colorAt: (x, y) => (y < 0.46 ? 0x16161a : y > 0.76 && y < 0.86 ? YEL : null) });
  // cab glasshouse + roof + pillars
  b.add(loft([
    { z: -1.52, w: 0.8, y0: 1.04, y1: 1.09 }, { z: -1.2, w: 0.78, y0: 1.04, y1: 1.4, tw: 0.9 }, { z: -0.98, w: 0.765, y0: 1.04, y1: 1.62, tw: 0.86 },
    { z: -0.5, w: 0.77, y0: 1.04, y1: 1.67, tw: 0.87 }, { z: -0.4, w: 0.77, y0: 1.04, y1: 1.62, tw: 0.87 },
  ].map((s) => ({ n: 4, ...s })), 24), { color: GLASS, m: MAT.glass });
  b.add(loft([{ z: -1.08, w: 0.62, y0: 1.58, y1: 1.61 }, { z: -0.96, w: 0.675, y0: 1.585, y1: 1.66 }, { z: -0.5, w: 0.685, y0: 1.6, y1: 1.7 }, { z: -0.36, w: 0.66, y0: 1.58, y1: 1.66 }].map((s) => ({ n: 5, ...s })), 20), { color: BLUE, uv: V.skinPaint, proj: [-1.08, -0.36, 0.5, 1.7], m: MAT.oldPaint });
  for (const s of [-1, 1]) {
    b.limb([s * 0.78, 1.08, -1.5], [s * 0.665, 1.61, -1.0], 0.04, 0.035, { color: BLUE });
    b.limb([s * 0.78, 1.06, -0.42], [s * 0.675, 1.63, -0.42], 0.05, 0.045, { color: BLUE });
    b.add(G.sph, { p: [s * 0.93, 1.14, -1.3], s: [0.09, 0.07, 0.05], color: BLACK, m: MAT.plastic });
    for (const z of [-1.36, -0.44]) b.add(rbox(0.012, 0.6, 0.014, 0.004, 1), { p: [s * 0.862, 0.74, z], color: 0x08080a, m: MAT.matte });
    b.add(rbox(0.02, 0.03, 0.13, 0.01, 1), { p: [s * 0.87, 0.95, -0.62], color: CH, m: MAT.chrome });
    b.add(rbox(0.38, 0.14, 0.14, 0.05, 2), { p: [s * 0.58, 0.86, -2.36], r: [0, s * 0.36, 0], color: 0xfff4d8, bright: 3, m: MAT.emis, uv: V.lensHead });
  }
  b.add(rbox(1.3, 0.5, 0.05, 0.02, 1), { p: [0, 1.32, -0.385], color: BLUE, uv: V.skinPaint, m: MAT.oldPaint });                         // back of cab
  b.add(rbox(0.9, 0.3, 0.02, 0.01, 1), { p: [0, 1.38, -0.355], color: GLASS, m: MAT.glass });
  b.add(G.plane, { p: [0, 0.66, -2.462], r: [0, Math.PI, 0], s: [0.7, 0.22, 1], uv: V.grille, color: 0xffffff, m: MAT.plastic });
  // load bed: dark floor, two tufted benches, passengers
  b.add(rbox(1.56, 0.04, 2.7, 0.01, 1), { p: [0, 1.03, 1.0], color: 0x14141a, m: MAT.plastic, uv: V.grain });
  for (const s of [-1, 1]) {
    b.add(rbox(0.36, 0.14, 2.5, 0.05, 2), { p: [s * 0.6, 1.14, 1.05], color: 0xb01a22, m: MAT.vinyl, uv: V.tuft });
    b.add(rbox(0.07, 0.34, 2.5, 0.03, 2), { p: [s * 0.8, 1.38, 1.05], color: 0xb01a22, m: MAT.vinyl, uv: V.tuft });
    // frame hoops, side rails, roof rack, grab handles
    for (const y of [1.56, 1.84]) b.add(tube([[s * 0.845, y, -0.32], [s * 0.85, y, 1.0], [s * 0.845, y, 2.36]], 0.02, 6), { color: CH, m: MAT.chrome });
    b.add(tube([[s * 0.72, 2.34, -0.25], [s * 0.72, 2.4, 0.0], [s * 0.72, 2.4, 2.1], [s * 0.72, 2.34, 2.35]], 0.018, 6), { color: CH, m: MAT.chrome });
    b.add(tube([[s * 0.8, 1.7, 2.42], [s * 0.86, 1.4, 2.5], [s * 0.8, 1.1, 2.42]], 0.016, 6), { color: CH, m: MAT.chrome });
    // tail lamps + high-level indicators
    b.add(lathe([[0.001, 0], [0.11, 0], [0.12, 0.02], [0.09, 0.035]], 14).rotateX(HP), { p: [s * 0.72, 0.84, 2.425], color: CH, m: MAT.chrome });
    b.add(G.disc, { p: [s * 0.72, 0.84, 2.455], s: 0.09, uv: V.lensTail, color: TAIL, bright: 2.2, m: MAT.emis });
    b.add(G.disc, { p: [s * 0.72, 0.62, 2.455], s: 0.06, uv: V.lensAmber, color: 0xffa020, bright: 1.6, m: MAT.emis });
    b.add(G.sph, { p: [s * 0.82, 2.16, 2.47], s: [0.06, 0.035, 0.03], color: 0xffa020, bright: 2.6, m: MAT.emis });
    // route board along the canopy
    b.add(G.plane, { p: [s * 0.925, 2.1, 1.0], r: [0, s * HP, 0], s: [1.9, 0.2, 1], uv: V.route, color: 0xffffff, m: [0.5, 0, 0.3] });
  }
  for (const z of [-0.32, 1.02, 2.36]) {
    b.add(tube([[-0.845, 1.0, z], [-0.85, 2.0, z], [-0.74, 2.18, z], [0, 2.22, z], [0.74, 2.18, z], [0.85, 2.0, z], [0.845, 1.0, z]], 0.024, 6, false, 3), { color: CH, m: MAT.chrome });
  }
  b.add(loft([
    { z: -0.62, w: 0.8, y0: 2.2, y1: 2.24 }, { z: -0.5, w: 0.9, y0: 2.19, y1: 2.29 }, { z: 1.0, w: 0.92, y0: 2.19, y1: 2.31 }, { z: 2.5, w: 0.9, y0: 2.19, y1: 2.29 }, { z: 2.62, w: 0.8, y0: 2.2, y1: 2.24 },
  ].map((s) => ({ n: 5, ...s })), 24), { color: BLUE, uv: V.skinPaint, proj: [-0.62, 2.62, 1.2, 2.31], m: MAT.oldPaint, colorAt: (x, y) => (y > 2.27 ? 0xf0f0f0 : null) });
  b.add(rbox(1.3, 0.05, 0.4, 0.02, 1), { p: [0, 0.46, 2.6], uv: V.chequer, color: 0xd0d4dc, m: MAT.steel }); // rear step
  for (const s of [-1, 1]) b.limb([s * 0.5, 0.46, 2.4], [s * 0.5, 0.46, 2.6], 0.02, 0.02, { color: CH, m: MAT.chrome });
  b.add(G.plane, { p: [0, 0.64, 2.456], s: [0.5, 0.25, 1], uv: V.plateTaxi, color: 0xffffff, m: [0.5, 0, 0.3] });
  b.add(G.plane, { p: [0, 0.89, 2.452], s: [0.42, 0.15, 1], uv: V.stkLove, color: 0xffffff, m: [0.4, 0, 0.2, 0.5] });
  b.add(G.plane, { p: [-0.5, 0.7, 2.452], s: [0.15, 0.15, 1], uv: V.stkYant, color: 0xffffff, m: [0.4, 0, 0.2, 0.5] });
  const lit = { m: [0.9, 0, 0.12], dim: 1.0 };
  addPerson(b, -0.52, 1.6, -HP, R, { sit: true, y: 0.74, ...lit });
  addPerson(b, 0.52, 0.5, HP, R, { sit: true, y: 0.74, ...lit, pose: 'phone' });
  addPerson(b, 0.52, 1.5, HP, R, { sit: true, y: 0.74, ...lit });
  arches(k, 0.87, [-1.55, 1.45], 0.335);
  lights(k, tex, 0.72, 0.84, 2.45, -2.45, 0.9, 2.2);
  return model(k, 'songthaew');
}

// ---------------------------------------------------------------------------
// Motorbike taxi: step-through scooter, rider in the orange numbered vest
// ---------------------------------------------------------------------------
function motorbikeTaxi(tex) {
  const V = tex.veh.rects, k = kit(V), b = k.b;
  const RED = 0xc01820, SKIN = 0xa8744e, VEST = 0xff6a00, r = 0.29;
  k.wheels.push({ x: 0, z: -0.66, r, w: 0.5 }, { x: 0, z: 0.62, r, w: 0.55 });
  // forks, front mudguard, headlight cowl, leg shield
  for (const s of [-1, 1]) b.add(tube([[s * 0.075, r, -0.66], [s * 0.07, 0.7, -0.52], [s * 0.06, 1.0, -0.42]], 0.018, 6), { color: CH, m: MAT.chrome });
  b.add(new THREE.TorusGeometry(r + 0.04, 0.03, 6, 14, Math.PI * 0.9).rotateY(HP).scale(2.6, 1, 1), { p: [0, r, -0.66], r: [0.35, 0, 0], color: RED });
  b.add(loft([{ z: -0.62, w: 0.07, y0: 0.94, y1: 1.08, n: 2.4 }, { z: -0.56, w: 0.15, y0: 0.86, y1: 1.14, n: 2.6 }, { z: -0.44, w: 0.17, y0: 0.82, y1: 1.14, n: 3 }, { z: -0.36, w: 0.12, y0: 0.9, y1: 1.1, n: 3 }], 14), { color: RED, uv: V.skinPaint });
  b.add(G.disc, { p: [0, 1.01, -0.625], r: [0, Math.PI, 0], s: [0.07, 0.065, 1], uv: V.lensHead, color: 0xfff4d8, bright: 3.4, m: MAT.emis });
  b.add(loft([{ z: -0.42, w: 0.2, y0: 0.42, y1: 0.9, n: 3, bw: 0.7 }, { z: -0.34, w: 0.23, y0: 0.38, y1: 0.92, n: 3.5, bw: 0.7 }, { z: -0.26, w: 0.18, y0: 0.4, y1: 0.86, n: 3 }], 14), { color: RED, uv: V.skinPaint });
  // frame spine, engine, footpegs, seat, tail
  b.limb([0, 0.5, -0.3], [0, 0.62, 0.2], 0.07, 0.09, { color: RED, uv: V.skinPaint });
  b.add(rbox(0.24, 0.24, 0.4, 0.07, 2), { p: [0, 0.38, 0.02], color: 0x5a5c64, m: MAT.steel });
  b.limb([-0.24, 0.3, 0.06], [0.24, 0.3, 0.06], 0.016, 0.016, { color: BLACK, m: MAT.rubber });
  b.add(loft([{ z: -0.12, w: 0.1, y0: 0.72, y1: 0.8, n: 3 }, { z: 0.05, w: 0.15, y0: 0.72, y1: 0.86, n: 3 }, { z: 0.45, w: 0.16, y0: 0.74, y1: 0.89, n: 3 }, { z: 0.82, w: 0.12, y0: 0.78, y1: 0.9, n: 3 }], 12), { color: 0x16161a, m: MAT.vinyl });
  b.add(loft([{ z: 0.1, w: 0.13, y0: 0.56, y1: 0.74, n: 3 }, { z: 0.5, w: 0.16, y0: 0.6, y1: 0.78, n: 3 }, { z: 0.88, w: 0.1, y0: 0.7, y1: 0.82, n: 2.6 }, { z: 0.98, w: 0.05, y0: 0.74, y1: 0.8, n: 2.4 }], 12), { color: RED, uv: V.skinPaint });
  b.add(new THREE.TorusGeometry(r + 0.04, 0.025, 6, 12, Math.PI * 0.7).rotateY(HP).scale(2.6, 1, 1), { p: [0, r, 0.62], r: [-0.5, 0, 0], color: BLACK, m: MAT.plastic });
  b.limb([0.14, 0.34, 0.1], [0.16, 0.4, 0.92], 0.035, 0.05, { color: CH, m: MAT.chrome });                // exhaust
  b.add(tube([[-0.13, 0.86, 0.6], [-0.15, 0.92, 0.9], [0, 0.94, 0.98], [0.15, 0.92, 0.9], [0.13, 0.86, 0.6]], 0.014, 5), { color: CH, m: MAT.chrome }); // grab rail
  for (const s of [-1, 1]) {
    b.add(tube([[s * 0.11, 0.66, 0.3], [s * 0.12, 0.5, 0.48], [s * 0.1, r, 0.62]], 0.016, 5), { color: CH, m: MAT.chrome }); // shocks
    b.add(G.sph, { p: [s * 0.1, 0.78, 0.97], s: 0.025, color: 0xffa020, bright: 2.2, m: MAT.emis });
  }
  b.add(rbox(0.14, 0.06, 0.04, 0.02, 1), { p: [0, 0.8, 0.99], color: TAIL, bright: 2.3, m: MAT.emis });
  b.add(G.plane, { p: [0, 0.6, 1.0], r: [-0.2, 0, 0], s: [0.22, 0.11, 1], uv: V.plateWhite, color: 0xffffff, m: [0.5, 0, 0.3] });
  // handlebars + mirrors
  b.add(tube([[-0.33, 1.1, -0.36], [-0.16, 1.13, -0.42], [0, 1.1, -0.44], [0.16, 1.13, -0.42], [0.33, 1.1, -0.36]], 0.016, 6), { color: CH, m: MAT.chrome });
  for (const s of [-1, 1]) {
    b.limb([s * 0.24, 1.115, -0.39], [s * 0.34, 1.1, -0.355], 0.024, 0.024, { color: BLACK, m: MAT.rubber });
    b.add(tube([[s * 0.2, 1.13, -0.41], [s * 0.26, 1.3, -0.4], [s * 0.34, 1.38, -0.4]], 0.008, 4), { color: BLACK, m: MAT.plastic });
    b.add(G.sph, { p: [s * 0.37, 1.4, -0.4], s: [0.06, 0.04, 0.012], color: 0xc8d8f0, m: [0.03, 1, 0] });
  }
  // rider
  const cloth = (c) => ({ color: c, m: MAT.cloth }), skin = { color: SKIN, m: MAT.skin };
  for (const s of [-1, 1]) {
    b.limb([s * 0.11, 0.94, 0.2], [s * 0.2, 0.86, -0.18], 0.085, 0.07, cloth(0x1c2030));
    b.limb([s * 0.2, 0.84, -0.18], [s * 0.2, 0.4, -0.08], 0.06, 0.048, cloth(0x1c2030));
    b.limb([s * 0.2, 0.34, -0.04], [s * 0.2, 0.33, -0.2], 0.045, 0.04, cloth(0x101014));
    const sh = [s * 0.21, 1.47, 0.1], el = [s * 0.31, 1.25, -0.14], hand = [s * 0.29, 1.12, -0.37];
    b.limb(sh, el, 0.062, 0.052, cloth(0x2a3a6a));
    b.limb(el, hand, 0.048, 0.04, skin);
    b.add(G.sph, { p: hand, s: 0.045, ...skin });
  }
  b.add(rbox(0.4, 0.56, 0.26, 0.11, 3), { p: [0, 1.22, 0.12], r: [-0.16, 0, 0], ...cloth(VEST) });
  b.limb([-0.16, 1.47, 0.09], [0.16, 1.47, 0.09], 0.07, 0.07, cloth(0x2a3a6a));
  b.add(new THREE.SphereGeometry(1, 10, 6, HP - 0.8, 1.6, HP - 0.7, 1.4), { p: [0, 1.24, 0.12], r: [-0.16, 0, 0], s: [0.21, 0.26, 0.138], uv: V.vest, color: 0xffffff, m: [0.9, 0, 0.12] });
  b.limb([0, 1.5, 0.08], [0, 1.6, 0.06], 0.05, 0.048, skin);
  b.add(G.sph24, { p: [0, 1.7, 0.04], s: [0.14, 0.145, 0.155], color: 0xf2f2f2, m: [0.25, 0.1, 0] });            // helmet
  b.add(G.sph, { p: [0, 1.67, -0.085], s: [0.1, 0.055, 0.05], color: 0x101420, m: MAT.glass });                 // visor
  b.add(rbox(0.2, 0.02, 0.1, 0.008, 1), { p: [0, 1.73, -0.14], color: 0xf2f2f2, m: MAT.plastic });
  k.glow.add(G.plane, { p: [0, 0.8, 1.03], s: [0.8, 0.8, 1], color: TAIL, bright: 0.6, uv: tex.glow.dot });
  k.glow.add(G.plane, { p: [0, 0.035, 2.8], r: FLAT, s: [1.0, 4.5, 1], color: TAIL, bright: 0.25, uv: tex.glow.streak });
  k.glow.add(G.plane, { p: [0, 0.035, -3.6], r: FLAT, s: [1.6, 6, 1], color: 0xfff0c8, bright: 0.14, uv: tex.glow.beam });
  return model(k, 'motorbikeTaxi');
}

// ---------------------------------------------------------------------------
/**
 * STAGE 2: traffic lives on the track (track.js). Every vehicle has a path, a distance along it (s) and an offset from
 * the centre line (lat); its position and yaw come from the spline. Movers drive the main road's lanes and go round
 * again from the start when they reach the end; the rest are parked along the kerbs. Vehicles far from the camera are
 * hidden (and their wheels are not drawn). Smart behaviour (lane changes, horns) is stage 3.
 */
export function buildTraffic(scene, tex, M, track) {
  const main = track.main, L = main.lanes, V = tex.veh.rects;
  const list = [];
  const R0 = 0.315, W0 = 0.2; // the shared wheel is modelled at taxi size and scaled per instance
  const slots = [];
  const _o = {};

  const setPose = (v) => {
    const p = v.path, o = p.at(v.s, _o), [x, z] = p.w(v.lat, v.s);
    v.x = x; v.z = z; v.yaw = -(o.h + (v.rev ? Math.PI : 0)); // three.js rotation about Y
    v.group.position.set(x, 0, z); v.group.rotation.y = v.yaw;
  };
  /** m = model, path + s + lat = where, speed = cruise (0 = parked), rev = parked facing the other way. */
  const put = (m, path, s, lat, speed = 0, rev = false) => {
    const group = new THREE.Group(); group.name = m.name;
    const body = new THREE.Mesh(m.geometry, M.veh); body.name = 'body';
    const glow = new THREE.Mesh(m.glow, M.glow); glow.name = 'glow'; glow.renderOrder = 3;
    group.add(body, glow);
    if (m.glass) { const glass = new THREE.Mesh(m.glass, M.vehGlass); glass.name = 'glass'; glass.renderOrder = 1; group.add(glass); }
    scene.add(group);
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    // cruise = the speed it wants to do; speed = what it is doing now; box = its size for physics.js
    const v = { group, path, s, lat, rev, speed, cruise: speed, odo: 0, x: 0, z: 0, yaw: 0, home: { s, lat }, box: { min: bb.min.toArray(), max: bb.max.toArray() }, wheels: m.wheels };
    for (const w of m.wheels) slots.push({ v, ...w });
    setPose(v);
    list.push(v);
    return v;
  };
  const pink = sedanTaxi(tex, { body: 0xff3fa4, top: 0xff3fa4, name: 'pinkTaxi' });
  const green = sedanTaxi(tex, { body: 0x1e9a48, top: 0xf2c81a, name: 'greenYellowTaxi' });
  const bike = motorbikeTaxi(tex), bus = cityBus(tex), song = songthaew(tex);
  const S0 = track.sStart, R = rng(2024);
  // parked at the kerb, all along the route (never across a junction mouth)
  const parked = [pink, bus, song, pink, green, song, pink, bus, green, pink, song, green, bus, pink];
  for (let i = 0, s = S0 + 62; i < parked.length && s < track.sFinish - 30; i++, s += 78 + R() * 40) {
    const side = i % 2 ? -1 : 1;
    let ss = s;
    for (let k = 0; k < 8 && (track.inCorridor(...main.w(side * 8, ss - 7), { except: main, margin: 3 }) || track.inCorridor(...main.w(side * 8, ss + 7), { except: main, margin: 3 })); k++) ss += 9;
    put(parked[i], main, ss, side * 5.38);
  }
  // a couple parked just inside the crossing roads
  track.cross.forEach((c, i) => { if (c.sMain !== undefined) { const far = c.capEnd ? c.len - 26 : 24; put(i % 2 ? green : pink, c, far, (i % 2 ? -1 : 1) * (c.halfRoad - 1.15), 0, i % 2 === 1); } });
  // moving (slower than the player, so you overtake them): spread along the main road, lanes mixed
  const movers = [[green, 8], [bike, 10], [green, 11.5], [bike, 12.5], [pink, 9], [song, 8.5], [bike, 11], [green, 10.5], [pink, 12], [bike, 9.5], [bus, 7.5], [green, 11], [bike, 12], [pink, 10]];
  movers.forEach(([m, sp], i) => { // (the kerb lanes are left to the parked cars and the stalls)
    const s = S0 + 96 + i * ((track.sFinish - S0 - 120) / movers.length) + R() * 20;
    put(m, main, s, m === bike ? [0.1, 3.6, -3.5, 0.3][i % 4] : (i % 2 ? L[1] - 0.2 : L[2] + 0.2) + (R() - 0.5) * 0.3, sp);
  });
  const rival = buildTukTuk(M, tex, {
    body: 0x16a04a, roof: 0x0f7a38, seat: 0x26262c, led: 0x3dff8a, under: 0x3dff8a, trim: 0xffe14a,
    banner: 'rivalBanner', plate: 'plateTaxi', stripes: 'rivalStripes', lettering: 'rivalLettering', driver: 0xe8c020,
  });
  scene.add(rival);
  { const v = { group: rival, path: main, s: S0 + 44, lat: L[1] - 0.3, rev: false, speed: 11.5, cruise: 11.5, odo: 0, x: 0, z: 0, yaw: 0, home: { s: S0 + 44, lat: L[1] - 0.3 }, tuk: true, wheels: [], box: { min: [-0.72, 0, -1.65], max: [0.72, 2.05, 1.6] } }; setPose(v); list.push(v); }

  const wheelMesh = new THREE.InstancedMesh(wheelGeo(V, R0, W0, { slots: 5 }), M.veh, slots.length);
  wheelMesh.name = 'trafficWheels'; wheelMesh.frustumCulled = false;
  wheelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(wheelMesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  /** Wheels of the vehicles that are being drawn (the rest are left out of the instance list). */
  const place = () => {
    let n = 0;
    for (const w of slots) {
      const v = w.v; if (!v.group.visible) continue;
      const k = w.r / R0, c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
      q.setFromEuler(e.set(-v.odo / w.r, 0, 0)).premultiply(qy.setFromAxisAngle(up, v.yaw));
      m4.compose(p.set(v.x + w.x * c + w.z * sn, w.r, v.z - w.x * sn + w.z * c), q, sc.set(w.w, k, k));
      wheelMesh.setMatrixAt(n++, m4);
    }
    wheelMesh.count = n;
    wheelMesh.instanceMatrix.needsUpdate = true;
  };
  place();

  return {
    list, wheelMesh,
    /** Everything back where it started (race again). */
    reset() { for (const v of list) { v.s = v.home.s; v.lat = v.home.lat; v.speed = v.cruise; v.odo = 0; setPose(v); } place(); },
    /**
     * Stage-0 traffic "AI": roll forward along the lane; round again from the start at the end of the road.
     * Stage 1 manner: brake for the tuk-tuk if it is in the way just ahead (`player` = { s, lat on the main road, or
     * s = null when it is somewhere else; speed along the road in m/s }), so traffic shoves it but does not bulldoze it.
     * `cam` = { x, z }: vehicles more than `range` m from it are not drawn. Stage 3 replaces all of this.
     */
    update(dt, player, cam, range = 230) {
      const end = main.len - 34;
      for (const v of list) {
        if (v.cruise) {
          let want = v.cruise;
          if (player && player.s !== null) {
            const gap = (player.s - 1.6) - (v.s - v.box.min[2]); // road between its nose and the tuk-tuk's tail
            const side = Math.abs(player.lat - v.lat) - (v.box.max[0] - v.box.min[0]) / 2 - 0.75;
            if (side < 0.25 && gap > -3.5 && gap < 3 + v.speed * 0.9) want = Math.min(want, Math.max(0, Math.max(0, player.speed) + (gap - 1.5) * 1.2));
          }
          v.speed += Math.max(-9 * dt, Math.min(3 * dt, want - v.speed));
          if (v.speed > 0) {
            v.s += v.speed * dt; v.odo += v.speed * dt;
            if (v.s > end) v.s = 4;
            setPose(v);
            if (v.tuk) spinWheels(v.group, v.odo);
          } else v.speed = 0;
        }
        if (cam) v.group.visible = (v.x - cam.x) ** 2 + (v.z - cam.z) ** 2 < range * range;
      }
      place();
    },
  };
}
