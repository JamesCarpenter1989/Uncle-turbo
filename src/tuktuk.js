// tuktuk.js — the tuk-tuk MODEL only (no movement code: see controller.js).
// Stage 1 can attach this group to a Rapier rigid body without touching it.
//
// Local axes: forward = -Z, right = +X, ground at y = 0, origin under the
// middle of the chassis. Overall ≈ 3.3 m long, 1.45 m wide, 2.1 m tall.
//
// group.userData:
//   body    Group to roll/pitch for body lean (everything except rear wheels + road glow)
//   steer   front fork / handlebar pivot (rotate .y to steer); the front wheel hangs off it
//   wheels  { front, rearL, rearR } separate Meshes, axle = local X: spin with .rotation.x
//   wheelRadius { front, rear }, dims { wheelbase, track, ... }
//   glow    additive road sprites (stays flat on the road)
//
//   halo    additive lamp halos (inside `body`, so they stay glued to the lamps when it leans)
//
// Draw calls: body 1, steering 1, windscreen glass 1, wheels 3, road glow 1, lamp halos 1 = 8.
import * as THREE from 'three';
import { Batch, G, MAT, rbox, tube, lathe, loft } from './kit.js';
import { wheelGeo } from './parts.js';

const HP = Math.PI / 2;
const ROUND = [HP, 0, 0];   // cylinder axis along Z (lamps)
const CH = 0xeeeef4, DARK = 0x15151a;

const DEFAULTS = {
  body: 0x1c5fe0, roof: 0x1846c8, seat: 0xd01822, led: 0x2ff3ff, under: 0xff2e9a,
  trim: 0xff2e9a, banner: 'banner', plate: 'plate', stripes: 'stripes', lettering: 'lettering', driver: 'somchai',
};
const PZ = -1.12;            // steering pivot z
const AXLE_F = -1.42, AXLE_R = 0.92, R_F = 0.235, R_R = 0.255, TRACK = 1.26;

export function buildTukTuk(M, tex, options = {}) {
  const c = { ...DEFAULTS, ...options };
  const V = tex.veh.rects, GL = tex.glow;
  const b = new Batch({ pbr: true, uv: V.white, m: MAT.paint });   // body
  const s = new Batch({ pbr: true, uv: V.white, m: MAT.chrome });  // steering assembly
  const gl = new Batch({ pbr: true, uv: V.white, m: MAT.glass });  // transparent windscreen
  const glow = new Batch();   // lies on the road (does not lean with the body)
  const halo = new Batch();   // lamp halos: part of the body, so they can never slip behind a lamp
  const PAINT = { uv: V.skinPaint }, GRAIN = { uv: V.grain };
  const chrome = (geom, o = {}) => b.add(geom, { color: CH, m: MAT.chrome, ...o });
  const pipe = (pts, r, o = {}) => b.add(tube(pts, r, o.radial ?? 7), { color: CH, m: MAT.chrome, ...o });
  const lamp = (geom, o) => b.add(geom, { m: MAT.emis, ...o });

  // ---- chassis + floor ------------------------------------------------------
  b.add(rbox(1.22, 0.1, 2.62, 0.04, 2), { p: [0, 0.34, 0.12], color: DARK, m: MAT.plastic, ...GRAIN });
  b.add(G.plane, { p: [0, 0.402, -0.52], r: [-HP, 0, 0], s: [1.1, 0.95, 1], uv: V.chequer, color: 0xb8bcc8, m: MAT.steel });
  b.add(rbox(0.5, 0.2, 0.7, 0.06, 2), { p: [0, 0.3, 0.75], color: 0x202026, m: MAT.steel, ...GRAIN }); // engine / diff
  for (const sx of [-1, 1]) { // chassis rails
    b.limb([sx * 0.3, 0.27, -1.0], [sx * 0.42, 0.27, 1.3], 0.035, 0.035, { color: 0x101014, m: MAT.plastic });
    pipe([[sx * 0.74, 0.34, -0.25], [sx * 0.76, 0.33, 0.0], [sx * 0.74, 0.34, 0.25]], 0.022);           // step rail
    b.add(rbox(0.16, 0.025, 0.46, 0.01, 1), { p: [sx * 0.7, 0.36, 0], uv: V.chequer, color: 0xd0d4dc, m: MAT.steel });
  }

  // ---- nose fairing: rounded fibreglass shell --------------------------------
  const nose = loft([
    { z: -1.6, w: 0.1, y0: 0.74, y1: 0.96, n: 2.2 },
    { z: -1.56, w: 0.2, y0: 0.66, y1: 1.02, n: 2.4 },
    { z: -1.47, w: 0.31, y0: 0.6, y1: 1.08, n: 2.6 },
    { z: -1.33, w: 0.4, y0: 0.57, y1: 1.12, n: 2.8, bw: 0.82 },
    { z: -1.17, w: 0.47, y0: 0.52, y1: 1.15, n: 3.2, bw: 0.74 },
    { z: -1.04, w: 0.52, y0: 0.44, y1: 1.16, n: 3.6, bw: 0.8 },
    { z: -0.97, w: 0.535, y0: 0.4, y1: 1.15, n: 4, bw: 0.86 },
    { z: -0.95, w: 0.52, y0: 0.42, y1: 1.13, n: 4, bw: 0.86 },
  ], 24);
  b.add(nose, { color: c.body, uv: V.skinPaint, proj: [-1.6, -0.95, 0.28, 2.3], colorAt: (x, y) => (y > 0.83 && y < 0.875 ? 0xffffff : null) }); // white coachline
  // chrome "moustache" trim + badge
  pipe([[-0.36, 0.72, -1.36], [-0.2, 0.7, -1.5], [0, 0.69, -1.575], [0.2, 0.7, -1.5], [0.36, 0.72, -1.36]], 0.014);
  // headlight: chrome bucket, lens, hot centre
  chrome(lathe([[0.001, -0.07], [0.09, -0.05], [0.125, 0.0], [0.135, 0.06], [0.12, 0.065]], 20).rotateX(-HP), { p: [0, 0.9, -1.56] });
  lamp(G.disc, { p: [0, 0.9, -1.627], r: [0, Math.PI, 0], s: 0.118, uv: V.lensHead, color: 0xfff4d8, bright: 3.4 });
  lamp(G.sph, { p: [0, 0.9, -1.62], s: [0.05, 0.05, 0.03], color: 0xffffff, bright: 7 });
  for (const sx of [-1, 1]) { // indicators + side marker lamps on little chrome stalks
    chrome(G.sph, { p: [sx * 0.33, 0.99, -1.36], s: [0.05, 0.05, 0.06] });
    lamp(G.sph, { p: [sx * 0.33, 0.99, -1.385], s: [0.04, 0.04, 0.045], color: 0xffa020, bright: 3 });
  }
  // dash cowl + instruments facing the driver
  b.add(rbox(0.94, 0.07, 0.3, 0.03, 2), { p: [0, 1.15, -1.02], r: [-0.35, 0, 0], color: c.body, ...PAINT });
  b.add(G.plane, { p: [0, 1.135, -0.895], r: [-0.5, 0, 0], s: [0.42, 0.2, 1], uv: V.dash, color: 0xffffff, bright: 1.4, m: MAT.emis });

  // ---- windscreen: chrome frame, tinted glass, wiper, garland ------------------
  const WS = [[0.47, 1.17, -1.03], [0.5, 1.55, -1.09], [0.52, 1.93, -1.16]];
  for (const sx of [-1, 1]) pipe(WS.map((p) => [sx * p[0], p[1], p[2]]), 0.024);
  pipe([[-0.47, 1.18, -1.03], [0, 1.185, -1.04], [0.47, 1.18, -1.03]], 0.02);
  pipe([[-0.52, 1.9, -1.155], [0, 1.905, -1.165], [0.52, 1.9, -1.155]], 0.02);
  gl.add(G.plane, { p: [0, 1.545, -1.095], r: [-0.17, Math.PI, 0], s: [0.98, 0.72, 1], color: 0x7088b0 });
  gl.add(G.plane, { p: [0, 1.545, -1.094], r: [-0.17, 0, 0], s: [0.98, 0.72, 1], color: 0x7088b0 });
  b.limb([-0.1, 1.2, -1.01], [0.22, 1.5, -1.055], 0.008, 0.008, { color: 0x0a0a0c, m: MAT.plastic }); // wiper
  // phuang malai: jasmine + marigold garland hanging from the top bar
  {
    const gx = 0.26, top = [gx, 1.88, -1.12], N = 16;
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = t * Math.PI;
      const p = [gx + Math.cos(a) * 0.085, top[1] - 0.04 - Math.sin(a) * 0.3, top[2] + 0.02 + Math.sin(a) * 0.03];
      b.add(G.sph, { p, s: i % 4 === 2 ? 0.026 : 0.021, color: i % 4 === 2 ? 0xff5a9a : i % 2 ? 0xfff4e0 : 0xffe9a0, m: MAT.cloth, bright: 1.25 });
    }
    b.add(G.sph, { p: [gx, 1.5, -1.085], s: 0.034, color: 0xff8a10, m: MAT.cloth, bright: 1.3 });
    b.add(G.cone, { p: [gx, 1.43, -1.085], r: [Math.PI, 0, 0], s: [0.03, 0.1, 0.03], color: 0xffb020, m: MAT.cloth, bright: 1.3 });
    b.add(G.sph, { p: [gx, 1.37, -1.085], s: 0.022, color: 0xd01828, m: MAT.cloth });
  }

  // ---- driver seat + the rail behind it ----------------------------------------
  b.add(rbox(0.6, 0.15, 0.46, 0.06, 3), { p: [0, 0.62, -0.42], color: 0x23232a, m: MAT.vinyl, uv: V.tuft });
  b.add(rbox(0.5, 0.14, 0.38, 0.04, 2), { p: [0, 0.48, -0.42], color: 0x101014, m: MAT.plastic, ...GRAIN });
  b.add(rbox(0.6, 0.4, 0.09, 0.04, 3), { p: [0, 0.94, -0.16], r: [0.1, 0, 0], color: 0x23232a, m: MAT.vinyl, uv: V.tuft });
  pipe([[-0.67, 1.14, -0.08], [0, 1.15, -0.09], [0.67, 1.14, -0.08]], 0.024);

  // ---- passenger bench: red diamond-tufted vinyl with white piping ---------------
  b.add(rbox(1.18, 0.22, 0.56, 0.08, 3), { p: [0, 0.65, 0.62], color: c.seat, m: MAT.vinyl, uv: V.tuft });
  b.add(rbox(1.18, 0.6, 0.15, 0.065, 3), { p: [0, 1.02, 0.95], r: [0.16, 0, 0], color: c.seat, m: MAT.vinyl, uv: V.tuft });
  b.add(tube([[-0.56, 0.755, 0.36], [0, 0.76, 0.355], [0.56, 0.755, 0.36]], 0.013, 5), { color: 0xf4f4f0, m: MAT.vinyl });
  b.add(tube([[-0.56, 1.325, 0.975], [0, 1.33, 0.975], [0.56, 1.325, 0.975]], 0.014, 5), { color: 0xf4f4f0, m: MAT.vinyl });
  b.add(rbox(1.2, 0.18, 0.62, 0.03, 1), { p: [0, 0.47, 0.62], color: DARK, m: MAT.plastic, ...GRAIN });

  // ---- rear tub: U-shaped shell with rounded corners ----------------------------
  {
    const o = 0.7, i = 0.645, zr = 1.48, zi = 1.425, cr = 0.26, zf = 0.14, sh = new THREE.Shape();
    sh.moveTo(-o, zf); sh.lineTo(-o, zr - cr); sh.quadraticCurveTo(-o, zr, -o + cr, zr); sh.lineTo(o - cr, zr);
    sh.quadraticCurveTo(o, zr, o, zr - cr); sh.lineTo(o, zf); sh.quadraticCurveTo(o - 0.03, zf - 0.05, i, zf);
    sh.lineTo(i, zi - cr + 0.03); sh.quadraticCurveTo(i, zi, i - cr + 0.03, zi); sh.lineTo(-i + cr - 0.03, zi);
    sh.quadraticCurveTo(-i, zi, -i, zi - cr + 0.03); sh.lineTo(-i, zf); sh.quadraticCurveTo(-o + 0.03, zf - 0.05, -o, zf);
    const tub = new THREE.ExtrudeGeometry(sh, { depth: 0.64, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 8 });
    tub.rotateX(HP).translate(0, 1.06, 0);
    b.add(tub, { color: c.body, uv: V.skinTuk, proj: [0.1, 1.52, 0.4, 1.08], colorAt: (x, y) => (y > 0.955 && y < 0.99 ? 0xffffff : null) });
    // chrome rail round the top of the tub + neon pinstripe under it
    const U = (y, off, zEnd = zf) => [[-o - off, y, zEnd], [-o - off, y, 0.8], [-o - off, y, zr - cr], [-o + cr * 0.3 - off * 0.7, y, zr - cr * 0.3 + off * 0.7], [-o + cr, y, zr + off], [0, y, zr + off],
      [o - cr, y, zr + off], [o - cr * 0.3 + off * 0.7, y, zr - cr * 0.3 + off * 0.7], [o + off, y, zr - cr], [o + off, y, 0.8], [o + off, y, zEnd]];
    b.add(tube(U(1.095, -0.02), 0.024, 7, false, 4), { color: CH, m: MAT.chrome });
    b.add(tube(U(0.905, 0.016), 0.017, 6, false, 4), { color: c.trim, bright: 3.0, m: MAT.emis });
    b.add(tube(U(0.46, 0.014), 0.016, 6, false, 4), { color: CH, m: MAT.chrome });
  }
  // tub floor
  b.add(rbox(1.3, 0.05, 1.3, 0.02, 1), { p: [0, 0.42, 0.8], color: 0x1a1a20, m: MAT.plastic, ...GRAIN });
  // rear panel art: tiger-stripe panel, plate, lamps
  // (every decal sits >= 8 mm proud of the panel behind it: closer than that z-fights at a distance)
  b.add(G.plane, { p: [0, 0.75, 1.508], s: [0.5, 0.3, 1], uv: V[c.stripes], color: 0xffffff, m: [0.3, 0.3, 0.25, 1] });
  chrome(rbox(0.5, 0.26, 0.02, 0.008, 1), { p: [0, 0.75, 1.52] });
  b.add(G.plane, { p: [0, 0.75, 1.54], s: [0.46, 0.23, 1], uv: V[c.plate], color: 0xffffff, m: [0.5, 0, 0.35] });
  b.add(G.plane, { p: [0, 1.005, 1.508], s: [0.3, 0.1, 1], uv: V.stkLove, color: 0xffffff, m: [0.3, 0, 0.12, 0.6] });   // stickers
  for (const sx of [-1, 1]) b.add(G.plane, { p: [sx * 0.728, 0.6, 1.2], r: [0, sx * HP, 0], s: [0.13, 0.13, 1], uv: sx > 0 ? V.stkYant : V.stkGas, color: 0xffffff, m: [0.3, 0, 0.12, 0.6] });
  for (const sx of [-1, 1]) {
    // round tail light + round indicator, in chrome bezels on a chrome plinth
    chrome(lathe([[0.001, 0], [0.135, 0], [0.15, 0.025], [0.12, 0.05], [0.11, 0.02]], 20).rotateX(HP), { p: [sx * 0.46, 0.84, 1.478] });
    lamp(G.disc, { p: [sx * 0.46, 0.84, 1.512], s: 0.112, uv: V.lensTail, color: 0xff2030, bright: 2.0 });
    lamp(G.sph, { p: [sx * 0.46, 0.84, 1.5], s: [0.055, 0.055, 0.034], color: 0xff1020, bright: 2.8 });
    chrome(lathe([[0.001, 0], [0.085, 0], [0.097, 0.02], [0.075, 0.04], [0.068, 0.015]], 16).rotateX(HP), { p: [sx * 0.46, 0.61, 1.48] });
    lamp(G.disc, { p: [sx * 0.46, 0.61, 1.508], s: 0.068, uv: V.lensAmber, color: 0xffa020, bright: 1.7 });
    lamp(rbox(0.1, 0.045, 0.012, 0.01, 1), { p: [sx * 0.24, 0.585, 1.49], color: 0xff1818, bright: 1.6 }); // reflector
    // mud flap with reflector, hanging behind the rear wheel
    b.add(rbox(0.22, 0.3, 0.02, 0.008, 1), { p: [sx * 0.62, 0.22, 1.27], r: [0.12, 0, 0], color: 0x0c0c0e, m: MAT.rubber, ...GRAIN });
    lamp(G.disc, { p: [sx * 0.62, 0.25, 1.292], r: [0.12, 0, 0], s: 0.035, color: 0xff2020, bright: 1.8 });
    chrome(rbox(0.2, 0.03, 0.012, 0.004, 1), { p: [sx * 0.62, 0.35, 1.268] });
    // rear mudguards (half-rings over the wheels)
    b.add(new THREE.TorusGeometry(0.305, 0.05, 6, 16, Math.PI).rotateY(HP).scale(2.3, 1, 1), { p: [sx * 0.63, 0.25, AXLE_R], color: c.body, ...PAINT });
    // side lettering on the tub
    b.add(G.plane, { p: [sx * 0.728, 0.72, 0.82], r: [0, sx * HP, 0], s: [0.74, 0.185, 1], uv: V[c.lettering], color: 0xffffff, bright: 1.25, m: [0.4, 0, 0.9] });
  }
  // chrome bumper with overriders
  pipe([[-0.7, 0.36, 1.4], [-0.62, 0.36, 1.53], [0, 0.36, 1.56], [0.62, 0.36, 1.53], [0.7, 0.36, 1.4]], 0.035, { radial: 8 });
  for (const sx of [-1, 1]) chrome(rbox(0.05, 0.16, 0.06, 0.02, 2), { p: [sx * 0.3, 0.4, 1.57] });
  // exhaust: muffler under the tub, chrome tail pipe out the back
  b.limb([0.4, 0.27, 0.5], [0.42, 0.27, 1.05], 0.075, 0.075, { color: 0x4a4c54, m: MAT.steel });
  pipe([[0.42, 0.27, 1.0], [0.44, 0.25, 1.3], [0.46, 0.27, 1.62]], 0.032, { radial: 8 });
  b.add(G.disc, { p: [0.46, 0.27, 1.625], s: 0.024, color: 0x050506, m: MAT.matte });

  // ---- roof: rounded canopy, peak at the front, slight upturn at the back ---------
  const RS = [
    { z: -1.74, w: 0.6, y0: 1.80, y1: 1.835 }, { z: -1.66, w: 0.69, y0: 1.83, y1: 1.89 },
    { z: -1.45, w: 0.74, y0: 1.9, y1: 1.975 }, { z: -1.15, w: 0.76, y0: 1.945, y1: 2.035 },
    { z: -0.4, w: 0.765, y0: 1.955, y1: 2.06 }, { z: 0.6, w: 0.765, y0: 1.955, y1: 2.06 },
    { z: 1.2, w: 0.76, y0: 1.96, y1: 2.05 }, { z: 1.48, w: 0.745, y0: 1.985, y1: 2.06 },
    { z: 1.64, w: 0.71, y0: 2.03, y1: 2.085 }, { z: 1.7, w: 0.64, y0: 2.065, y1: 2.095 },
  ];
  b.add(loft(RS.map((r) => ({ ...r, n: 5, tw: 0.93 })), 24), { color: c.roof, uv: V.skinPaint, proj: [-1.74, 1.7, 0.9, 2.1], colorAt: (x, y, z) => (Math.abs(x) < 0.52 && y > 2.0 && z > -1.2 && z < 1.3 ? c.body : null) });
  // LED strip all round the rim
  {
    const pts = [];
    for (const r of RS.slice(1, -1)) pts.push([r.w + 0.006, r.y0 + 0.012, r.z]);
    pts.push([0.4, 2.05, 1.725], [-0.4, 2.05, 1.725]);
    for (const r of RS.slice(1, -1).reverse()) pts.push([-r.w - 0.006, r.y0 + 0.012, r.z]);
    pts.push([-0.4, 1.815, -1.76], [0.4, 1.815, -1.76]);
    b.add(tube(pts, 0.023, 6, true, 3), { color: c.led, bright: 3.0, m: MAT.emis }); // fat enough to cover a pixel from the chase camera
  }
  // interior LED strips under the canopy (they are what "lights" the driver)
  for (const sx of [-1, 1]) lamp(rbox(0.036, 0.022, 2.3, 0.008, 1), { p: [sx * 0.55, 1.944, 0.1], color: c.trim, bright: 2.2 });
  // roof-top light box with the name on it (faces backwards: what the chase camera reads)
  b.add(rbox(1.16, 0.2, 0.07, 0.025, 2), { p: [0, 2.2, 1.5], r: [-0.12, 0, 0], color: 0x0a0a12, m: MAT.plastic, ...GRAIN });
  b.add(G.plane, { p: [0, 2.2, 1.5], r: [-0.12, 0, 0], lift: 0.046, s: [1.1, 0.155, 1], uv: V[c.banner], color: 0xffffff, bright: 1.5, m: MAT.emis });
  for (const sx of [-1, 1]) pipe([[sx * 0.4, 2.06, 1.45], [sx * 0.4, 2.12, 1.48]], 0.014);
  // yellow TAXI lamp + amber marker lamps at the front
  b.add(rbox(0.4, 0.17, 0.12, 0.03, 2), { p: [0, 2.11, -1.2], color: 0xffd640, bright: 1.6, m: MAT.emis });
  b.add(G.plane, { p: [0, 2.11, -1.27], r: [0, Math.PI, 0], s: [0.36, 0.15, 1], uv: V.taxiLamp, color: 0xffffff, bright: 1.5, m: MAT.emis });
  b.add(G.plane, { p: [0, 2.11, -1.13], s: [0.36, 0.15, 1], uv: V.taxiLamp, color: 0xffffff, bright: 1.5, m: MAT.emis });
  for (const x of [-0.5, 0.5]) lamp(G.sph, { p: [x, 2.05, -1.3], s: [0.04, 0.03, 0.05], color: 0xffa020, bright: 3 });
  // posts: mid + rear, gently curved chrome tube
  for (const sx of [-1, 1]) {
    pipe([[sx * 0.69, 0.4, -0.06], [sx * 0.7, 1.2, -0.08], [sx * 0.7, 1.97, -0.07]], 0.026);
    pipe([[sx * 0.64, 1.08, 1.36], [sx * 0.66, 1.55, 1.4], [sx * 0.67, 1.99, 1.36]], 0.026);
    // grab rail with bent ends
    pipe([[sx * 0.7, 1.3, -0.07], [sx * 0.72, 1.44, 0.06], [sx * 0.72, 1.45, 0.65], [sx * 0.71, 1.44, 1.24], [sx * 0.67, 1.32, 1.375]], 0.02);
    // low side rail in front of the tub (the step-in gap)
    pipe([[sx * 0.69, 0.86, -0.06], [sx * 0.71, 0.9, 0.05], [sx * 0.7, 0.9, 0.16]], 0.02);
  }
  pipe([[0, 1.955, -0.9], [0, 1.9, -0.6], [0, 1.9, 1.0], [0, 1.955, 1.25]], 0.016); // ceiling grab rail

  // ---- under-body neon tubes ---------------------------------------------------
  for (const sx of [-1, 1]) lamp(rbox(0.035, 0.035, 2.3, 0.015, 1), { p: [sx * 0.58, 0.275, 0.1], color: c.under, bright: 4.5 });
  lamp(rbox(1.0, 0.035, 0.035, 0.015, 1), { p: [0, 0.275, 1.36], color: c.under, bright: 4.5 });
  lamp(rbox(0.8, 0.035, 0.035, 0.015, 1), { p: [0, 0.275, -0.98], color: c.under, bright: 4.5 });

  // ---- steering assembly (authored relative to the pivot) -------------------------
  const sp = (pts, r, o = {}) => s.add(tube(pts, r, 7), { color: CH, m: MAT.chrome, ...o });
  const fz = AXLE_F - PZ; // front axle z in pivot space
  for (const sx of [-1, 1]) {
    sp([[sx * 0.105, R_F, fz], [sx * 0.1, 0.62, fz + 0.14], [sx * 0.085, 0.98, fz + 0.29]], 0.022);
    s.limb([sx * 0.105, R_F + 0.1, fz + 0.035], [sx * 0.1, 0.52, fz + 0.115], 0.032, 0.032, { color: 0x101014, m: MAT.rubber }); // fork gaiter
  }
  s.limb([-0.13, R_F, fz], [0.13, R_F, fz], 0.022, 0.022, { color: CH, m: MAT.chrome }); // axle
  // front mudguard hugging the wheel (turns with it)
  s.add(new THREE.TorusGeometry(R_F + 0.05, 0.035, 6, 16, Math.PI * 1.05).rotateY(HP).scale(2.6, 1, 1), { p: [0, R_F, fz], r: [0.5, 0, 0], color: c.body, m: MAT.paint, uv: V.skinPaint });
  // stem + wide handlebars
  s.limb([0, 0.98, fz + 0.29], [0, 1.2, 0.17], 0.026, 0.022, { color: CH, m: MAT.chrome });
  sp([[-0.085, 0.98, fz + 0.29], [0.085, 0.98, fz + 0.29]], 0.022);
  sp([[-0.42, 1.19, 0.21], [-0.24, 1.23, 0.18], [0, 1.2, 0.15], [0.24, 1.23, 0.18], [0.42, 1.19, 0.21]], 0.019);
  for (const sx of [-1, 1]) {
    s.limb([sx * 0.3, 1.2, 0.2], [sx * 0.43, 1.185, 0.215], 0.03, 0.032, { color: 0x101014, m: MAT.rubber });     // grip
    s.add(G.sph, { p: [sx * 0.455, 1.183, 0.217], s: [0.02, 0.034, 0.034], color: CH, m: MAT.chrome });          // bar end
    sp([[sx * 0.27, 1.22, 0.18], [sx * 0.36, 1.235, 0.13], [sx * 0.45, 1.215, 0.14]], 0.008);                      // brake lever
    sp([[sx * 0.24, 1.23, 0.18], [sx * 0.34, 1.34, 0.17], [sx * 0.5, 1.45, 0.16]], 0.011);                         // mirror stalk
    s.add(G.sph, { p: [sx * 0.55, 1.48, 0.158], s: [0.085, 0.06, 0.02], color: 0x101014, m: MAT.plastic });
    s.add(G.sph, { p: [sx * 0.55, 1.48, 0.168], s: [0.075, 0.05, 0.012], color: 0xd8e4f4, m: [0.02, 1, 0] });   // mirror glass
  }
  s.add(G.sph, { p: [0, 1.22, 0.15], s: 0.04, color: CH, m: MAT.chrome }); // clamp
  s.add(G.dome, { p: [-0.14, 1.25, 0.17], s: 0.034, color: CH, m: MAT.chrome }); // bell

  // ---- driver -------------------------------------------------------------------
  if (c.driver === 'somchai') addSomchai(b, V);
  else addDriver(b, V, c.driver);

  // ---- fake lights on the road: underglow, tail-light smear, headlight pool ------
  const flat = [-HP, 0, 0];
  glow.add(G.plane, { p: [0, 0.035, 0.1], r: flat, s: [4.6, 7, 1], color: c.under, bright: 0.8, uv: GL.dot });
  glow.add(G.plane, { p: [0, 0.04, 0.1], r: flat, s: [2.4, 4.4, 1], color: c.under, bright: 0.95, uv: GL.dot });
  glow.add(G.plane, { p: [0, 0.045, 0.1], r: flat, s: [1.3, 2.8, 1], color: 0xffffff, bright: 0.16, uv: GL.dot });
  glow.add(G.plane, { p: [0, 0.035, 3.6], r: flat, s: [1.9, 5.5, 1], color: 0xff1818, bright: 0.3, uv: GL.streak });
  glow.add(G.plane, { p: [0, 0.035, -7], r: flat, s: [4.4, 11, 1], color: 0xfff0c8, bright: 0.24, uv: GL.beam });
  // lamp halos: well clear of the lamps (they used to sit 5 mm behind the lens tips, while the body
  // shook and they did not: the halo winked in and out of the lens every engine beat)
  for (const sx of [-1, 1]) halo.add(G.plane, { p: [sx * 0.46, 0.84, 1.61], s: [0.62, 0.62, 1], color: 0xff1818, bright: 0.3, uv: GL.dot });
  halo.add(G.plane, { p: [0, 0.9, -1.7], r: [0, Math.PI, 0], s: [1.3, 1.3, 1], color: 0xfff0c8, bright: 0.42, uv: GL.dot });

  // ---- assemble -----------------------------------------------------------------
  const group = new THREE.Group();
  group.name = 'tuktuk';
  const body = new THREE.Group();   // roll/pitch this for body lean; keep `group` for position/yaw
  body.name = 'body';
  const steer = new THREE.Group();
  steer.name = 'steer';
  steer.position.set(0, 0, PZ);
  body.add(b.build(M.veh, 'shell'));
  steer.add(s.build(M.veh, 'steering'));
  const glass = gl.build(M.vehGlass, 'windscreen');
  glass.renderOrder = 1;
  body.add(glass);
  const hm = halo.build(M.glow, 'halo');
  hm.renderOrder = 3;
  body.add(hm);
  body.add(steer);
  group.add(body);

  // wheels: separate meshes so they can spin (and so physics can own them later)
  const gF = wheelGeo(V, R_F, 0.13, { neon: c.under }), gR = wheelGeo(V, R_R, 0.17, { neon: c.under });
  const front = new THREE.Mesh(gF, M.veh); front.name = 'wheelFront'; front.position.set(0, R_F, AXLE_F - PZ);
  steer.add(front);
  const rearL = new THREE.Mesh(gR, M.veh); rearL.name = 'wheelRearL'; rearL.position.set(-TRACK / 2, R_R, AXLE_R);
  const rearR = new THREE.Mesh(gR, M.veh); rearR.name = 'wheelRearR'; rearR.position.set(TRACK / 2, R_R, AXLE_R);
  group.add(rearL, rearR);

  const gm = glow.build(M.glow, 'glow'); // stays flat on the road while the body leans
  gm.renderOrder = 3;
  group.add(gm);
  group.userData = {
    body, steer, glow: gm, halo: hm,
    wheels: { front, rearL, rearR }, wheelRadius: { front: R_F, rear: R_R },
    dims: { length: 3.3, width: 1.45, height: 2.1, wheelbase: AXLE_R - AXLE_F, track: TRACK },
  };
  return group;
}

/** Spin the wheels for `distance` metres travelled in total (call with the odometer). */
export function spinWheels(group, distance) {
  const { wheels, wheelRadius } = group.userData;
  wheels.front.rotation.x = -distance / wheelRadius.front;
  wheels.rearL.rotation.x = wheels.rearR.rotation.x = -distance / wheelRadius.rear;
}

// ---------------------------------------------------------------------------
// Somchai, seen from behind: big uncle, shaved head, shades, white vest,
// gold chain, tattooed arms and shoulders, hands on the bars.
// ---------------------------------------------------------------------------
function addSomchai(b, V) {
  const SKIN = 0xb97a50, VEST = 0xf6f6f2, SHORTS = 0x20222c;
  const skin = { color: SKIN, m: MAT.skin }, vest = { color: VEST, m: MAT.cloth };
  // shorts, thighs, calves, flip-flops
  b.add(rbox(0.52, 0.24, 0.42, 0.1, 3), { p: [0, 0.78, -0.4], color: SHORTS, m: MAT.cloth });
  for (const s of [-1, 1]) {
    b.limb([s * 0.15, 0.78, -0.46], [s * 0.23, 0.76, -0.84], 0.105, 0.085, { color: SHORTS, m: MAT.cloth });
    b.limb([s * 0.23, 0.74, -0.86], [s * 0.22, 0.45, -0.93], 0.075, 0.055, skin);
    b.add(rbox(0.11, 0.03, 0.26, 0.012, 1), { p: [s * 0.22, 0.41, -0.97], color: 0x1050a0, m: MAT.rubber });
    b.limb([s * 0.22, 0.44, -0.95], [s * 0.22, 0.43, -1.06], 0.045, 0.04, skin);
  }
  // belly + chest in the vest; bare upper back and shoulders above the scoop
  b.add(G.sph24, { p: [0, 0.98, -0.44], s: [0.31, 0.27, 0.27], color: VEST, m: MAT.cloth });
  b.add(rbox(0.56, 0.4, 0.33, 0.14, 4), { p: [0, 1.17, -0.42], r: [-0.08, 0, 0], ...vest });
  b.add(rbox(0.6, 0.27, 0.3, 0.125, 4), { p: [0, 1.36, -0.435], r: [-0.1, 0, 0], ...skin });
  // tattooed back panel (a shell just proud of the skin) + vest straps over it
  b.add(new THREE.SphereGeometry(1, 12, 8, HP - 0.9, 1.8, HP - 0.62, 1.1), { p: [0, 1.36, -0.44], s: [0.3, 0.2, 0.172], uv: V.backTat, color: 0xffffff, m: MAT.skin });
  for (const s of [-1, 1]) {
    b.add(tube([[s * 0.15, 1.24, -0.27], [s * 0.165, 1.4, -0.3], [s * 0.17, 1.5, -0.44], [s * 0.16, 1.38, -0.58]], 0.03, 6), { ...vest });
  }
  // neck with a roll, gold chain
  b.limb([0, 1.46, -0.45], [0, 1.58, -0.47], 0.1, 0.092, skin);
  b.add(G.sph, { p: [0, 1.535, -0.385], s: [0.1, 0.025, 0.05], color: 0xa86c46, m: MAT.skin });
  b.add(G.ring, { p: [0, 1.5, -0.47], r: [HP + 0.32, 0, 0], s: [0.125, 0.14, 0.16], color: 0xffc830, m: MAT.gold });
  // shaved head: skin with a sheen, stubble shadow, ears
  b.add(G.sph24, { p: [0, 1.71, -0.49], s: [0.158, 0.178, 0.172], color: SKIN, m: [0.34, 0, 0] });
  b.add(G.dome, { p: [0, 1.722, -0.485], r: [0.18, 0, 0], s: [0.161, 0.172, 0.175], color: 0x8e6044, m: [0.4, 0, 0] });
  for (const s of [-1, 1]) {
    b.add(G.sph, { p: [s * 0.158, 1.7, -0.48], s: [0.022, 0.045, 0.03], color: 0xa86c46, m: MAT.skin });
    // sunglasses: arm over the ear + wrap-round lens
    b.limb([s * 0.164, 1.735, -0.47], [s * 0.15, 1.74, -0.61], 0.011, 0.011, { color: 0x08080a, m: MAT.plastic });
    b.add(G.sph, { p: [s * 0.075, 1.735, -0.635], s: [0.072, 0.042, 0.03], color: 0x101420, m: MAT.glass });
  }
  b.limb([-0.03, 1.74, -0.655], [0.03, 1.74, -0.655], 0.01, 0.01, { color: 0x08080a, m: MAT.plastic });
  b.add(G.sph, { p: [0, 1.69, -0.655], s: [0.03, 0.04, 0.035], ...skin });                       // nose
  b.limb([-0.06, 1.645, -0.64], [0.06, 1.645, -0.64], 0.018, 0.018, { color: 0x1c1410, m: MAT.cloth }); // moustache
  // arms out to the grips, tattoo sleeves
  const SL = V.sleeve, vm = (SL[1] + SL[3]) / 2;
  for (const s of [-1, 1]) {
    const sh = [s * 0.34, 1.4, -0.44], el = [s * 0.46, 1.12, -0.66], hand = [s * 0.38, 1.2, -0.9];
    b.add(G.sph24, { p: sh, s: [0.118, 0.115, 0.12], uv: [SL[0], SL[3], SL[2], vm], color: 0xffffff, m: MAT.skin });
    b.limb(sh, el, 0.1, 0.08, { uv: [SL[0], SL[3], SL[2], vm], color: 0xffffff, m: MAT.skin, segs: 14 });
    b.limb(el, hand, 0.078, 0.056, { uv: [SL[0], vm, SL[2], SL[1]], color: 0xffffff, m: MAT.skin, segs: 14 });
    b.add(G.sph, { p: [s * 0.37, 1.2, -0.915], s: [0.062, 0.05, 0.055], ...skin }); // fist on the grip
    b.add(G.ring, { p: [s * 0.385, 1.195, -0.87], r: [0.3, 0, 0], s: [0.058, 0.058, 0.06], color: 0xffc830, m: MAT.gold }); // bracelet
  }
}

/** Generic rival driver: shirt colour + cap. */
function addDriver(b, V, shirt = 0xe8c020) {
  const SKIN = 0xa8744e, skin = { color: SKIN, m: MAT.skin }, sh = { color: shirt, m: MAT.cloth };
  b.add(rbox(0.46, 0.22, 0.4, 0.09, 2), { p: [0, 0.77, -0.4], color: 0x181a22, m: MAT.cloth });
  for (const s of [-1, 1]) {
    b.limb([s * 0.13, 0.77, -0.46], [s * 0.2, 0.75, -0.84], 0.09, 0.075, { color: 0x181a22, m: MAT.cloth });
    b.limb([s * 0.2, 0.73, -0.86], [s * 0.2, 0.45, -0.93], 0.065, 0.05, { color: 0x181a22, m: MAT.cloth });
  }
  b.add(rbox(0.46, 0.6, 0.27, 0.11, 3), { p: [0, 1.14, -0.42], r: [-0.08, 0, 0], ...sh });
  b.limb([0, 1.44, -0.45], [0, 1.54, -0.46], 0.065, 0.06, skin);
  b.add(G.sph24, { p: [0, 1.65, -0.47], s: [0.13, 0.15, 0.14], ...skin });
  b.add(G.dome, { p: [0, 1.68, -0.47], s: [0.138, 0.12, 0.148], color: 0x101010, m: MAT.cloth });
  b.add(rbox(0.2, 0.02, 0.14, 0.008, 1), { p: [0, 1.69, -0.62], color: 0x101010, m: MAT.cloth });
  for (const s of [-1, 1]) {
    const s0 = [s * 0.28, 1.36, -0.44], el = [s * 0.42, 1.1, -0.66], hand = [s * 0.38, 1.2, -0.9];
    b.limb(s0, el, 0.085, 0.07, sh);
    b.limb(el, hand, 0.062, 0.05, skin);
    b.add(G.sph, { p: hand, s: 0.055, ...skin });
  }
}
