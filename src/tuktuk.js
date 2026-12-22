// tuktuk.js — the tuk-tuk MODEL only (no movement code: see controller.js).
// Stage 1 can attach this group to a Rapier rigid body without touching it.
//
// Local axes: forward = -Z, right = +X, ground at y = 0, origin under the
// middle of the chassis. Overall ≈ 3.1 m long, 1.45 m wide, 1.95 m tall.
// group.userData.steer is the front fork/handlebar pivot (rotate .y to steer).
import * as THREE from 'three';
import { Batch, G, seg } from './kit.js';

const HP = Math.PI / 2;
const WHEEL = [0, 0, HP];   // cylinder axis along X
const ROUND = [HP, 0, 0];   // cylinder axis along Z (lamps)

const DEFAULTS = {
  body: 0x1c5fe0, roof: 0x1846c8, seat: 0xd01822, led: 0x2ff3ff, under: 0xff2e9a,
  trim: 0xff2e9a, banner: 'banner', plate: 'plate', driver: 'somchai',
};

export function buildTukTuk(M, tex, options = {}) {
  const c = { ...DEFAULTS, ...options };
  const D = tex.sign.decals, GL = tex.glow;
  const paint = new Batch(), matte = new Batch(), chrome = new Batch(), emis = new Batch(), decal = new Batch(), glow = new Batch();
  const sPaint = new Batch(), sMatte = new Batch(), sChrome = new Batch(); // steering assembly
  const CH = 0xe8e8f0, TYRE = 0x0c0c0e, DARK = 0x15151a;

  // ---- chassis + floor ----------------------------------------------------
  paint.add(G.box, { p: [0, 0.34, 0.1], s: [1.24, 0.1, 2.7], color: DARK });
  paint.add(G.box, { p: [0, 0.42, -0.55], s: [0.9, 0.06, 0.9], color: 0x2a2a30 });

  // ---- nose: curved fairing, leg shield, headlight ------------------------
  paint.add(G.sph, { p: [0, 0.8, -1.16], s: [0.37, 0.44, 0.36], color: c.body });
  paint.add(G.box, { p: [0, 0.74, -1.0], r: [-0.12, 0, 0], s: [0.78, 0.66, 0.08], color: c.body });
  paint.add(G.box, { p: [0, 1.06, -1.04], r: [-0.5, 0, 0], s: [0.7, 0.08, 0.3], color: c.body }); // dash cowl
  chrome.add(G.cyl, { p: [0, 0.92, -1.47], r: ROUND, s: [0.14, 0.08, 0.14], color: CH });
  emis.add(G.sph, { p: [0, 0.92, -1.5], s: [0.11, 0.11, 0.05], color: 0xfff2c8, bright: 5 });
  for (const s of [-1, 1]) emis.add(G.sph, { p: [s * 0.3, 0.86, -1.3], s: 0.045, color: 0xffa020, bright: 3 }); // indicators
  // windscreen frame (no glass: keeps Somchai visible and saves a transparent pass)
  for (const s of [-1, 1]) chrome.add(G.rod, { ...seg([s * 0.4, 1.1, -1.08], [s * 0.6, 1.88, -1.2], 0.045), color: CH });
  chrome.add(G.rod, { ...seg([-0.4, 1.12, -1.08], [0.4, 1.12, -1.08], 0.04), color: CH });

  // ---- driver seat --------------------------------------------------------
  matte.add(G.box, { p: [0, 0.6, -0.42], s: [0.56, 0.16, 0.44], color: 0x1a1a20 });
  matte.add(G.box, { p: [0, 0.48, -0.42], s: [0.46, 0.12, 0.36], color: 0x101014 });
  matte.add(G.box, { p: [0, 0.92, -0.17], r: [0.1, 0, 0], s: [0.56, 0.42, 0.08], color: 0x1a1a20 });
  chrome.add(G.rod, { ...seg([-0.64, 1.12, -0.1], [0.64, 1.12, -0.1], 0.045), color: CH }); // rail behind driver

  // ---- passenger bench (red, white piping) --------------------------------
  matte.add(G.box, { p: [0, 0.62, 0.6], s: [1.14, 0.18, 0.52], color: c.seat });
  matte.add(G.box, { p: [0, 0.98, 0.9], r: [0.14, 0, 0], s: [1.14, 0.56, 0.12], color: c.seat });
  matte.add(G.box, { p: [0, 0.715, 0.34], s: [1.14, 0.02, 0.02], color: 0xf0f0f0 });
  matte.add(G.box, { p: [0, 1.27, 0.87], s: [1.14, 0.025, 0.13], color: 0xf0f0f0 });
  paint.add(G.box, { p: [0, 0.46, 0.6], s: [1.2, 0.16, 0.6], color: DARK });

  // ---- low side panels (open above) + chrome grab rails -------------------
  for (const s of [-1, 1]) {
    paint.add(G.box, { p: [s * 0.65, 0.62, 0.62], s: [0.06, 0.44, 1.3], color: c.body });
    chrome.add(G.rod, { ...seg([s * 0.66, 0.86, -0.05], [s * 0.66, 0.86, 1.3], 0.045), color: CH });
    chrome.add(G.rod, { ...seg([s * 0.67, 1.38, 0.2], [s * 0.67, 1.38, 1.36], 0.04), color: CH }); // grab rail
    chrome.add(G.rod, { ...seg([s * 0.66, 0.4, -0.05], [s * 0.67, 1.9, -0.08], 0.045), color: CH }); // mid post
    chrome.add(G.rod, { ...seg([s * 0.66, 0.9, 1.37], [s * 0.67, 1.9, 1.4], 0.05), color: CH });     // rear post
    // step plate
    chrome.add(G.box, { p: [s * 0.72, 0.36, 0.05], s: [0.14, 0.03, 0.5], color: CH });
  }

  // ---- enclosed rear panel: this is what the chase camera looks at --------
  paint.add(G.box, { p: [0, 0.72, 1.24], s: [1.36, 0.68, 0.4], color: c.body });
  paint.add(G.box, { p: [0, 1.08, 1.22], s: [1.36, 0.06, 0.44], color: c.body });
  chrome.add(G.box, { p: [0, 0.38, 1.46], s: [1.38, 0.09, 0.08], color: CH });  // bumper
  chrome.add(G.box, { p: [0, 1.0, 1.45], s: [1.34, 0.035, 0.03], color: CH }); // trim bars
  chrome.add(G.box, { p: [0, 0.5, 1.45], s: [1.34, 0.03, 0.03], color: CH });
  emis.add(G.box, { p: [0, 1.055, 1.445], s: [1.3, 0.03, 0.02], color: c.trim, bright: 3 });      // neon pinstripe
  for (const s of [-1, 1]) {
    chrome.add(G.cyl, { p: [s * 0.5, 0.82, 1.44], r: ROUND, s: [0.125, 0.03, 0.125], color: CH });
    emis.add(G.cyl, { p: [s * 0.5, 0.82, 1.46], r: ROUND, s: [0.1, 0.03, 0.1], color: 0xff0018, bright: 1.35 });   // tail light
    chrome.add(G.cyl, { p: [s * 0.5, 0.6, 1.44], r: ROUND, s: [0.085, 0.03, 0.085], color: CH });
    emis.add(G.cyl, { p: [s * 0.5, 0.6, 1.46], r: ROUND, s: [0.065, 0.03, 0.065], color: 0xffa020, bright: 1.1 }); // indicator
    emis.add(G.box, { p: [s * 0.25, 0.86, 1.445], s: [0.1, 0.05, 0.02], color: 0xff1818, bright: 2 });           // reflector
    matte.add(G.box, { p: [s * 0.62, 0.2, 1.3], s: [0.2, 0.26, 0.02], color: 0x0a0a0c });                          // mud flap
  }
  decal.add(G.plane, { p: [0, 0.68, 1.456], s: [0.46, 0.23, 1], uv: D[c.plate], bright: 0.85 });
  chrome.add(G.box, { p: [0, 0.68, 1.44], s: [0.5, 0.27, 0.02], color: CH });

  // ---- rear wheels + fenders ---------------------------------------------
  for (const s of [-1, 1]) {
    matte.add(G.cyl, { p: [s * 0.63, 0.25, 0.92], r: WHEEL, s: [0.25, 0.17, 0.25], color: TYRE });
    chrome.add(G.cyl, { p: [s * 0.72, 0.25, 0.92], r: WHEEL, s: [0.12, 0.02, 0.12], color: CH });
    paint.add(G.box, { p: [s * 0.63, 0.53, 0.92], s: [0.24, 0.05, 0.66], color: c.body });
  }

  // ---- long roof canopy with LED edge ------------------------------------
  paint.add(G.box, { p: [0, 1.93, 0.02], s: [1.48, 0.07, 3.0], color: c.roof });
  paint.add(G.box, { p: [0, 1.985, 0.02], s: [1.26, 0.05, 2.74], color: c.body });
  paint.add(G.box, { p: [0, 1.86, -1.52], r: [0.55, 0, 0], s: [1.44, 0.07, 0.3], color: c.roof });  // front peak
  paint.add(G.box, { p: [0, 1.82, 1.51], s: [1.48, 0.2, 0.04], color: c.roof });                     // rear valance
  decal.add(G.plane, { p: [0, 1.82, 1.535], s: [1.3, 0.18, 1], uv: D[c.banner], bright: 1.6 });
  for (const s of [-1, 1]) emis.add(G.box, { p: [s * 0.745, 1.9, 0.02], s: [0.03, 0.035, 3.0], color: c.led, bright: 3.2 });
  emis.add(G.box, { p: [0, 1.9, 1.525], s: [1.5, 0.035, 0.03], color: c.led, bright: 3.2 });
  emis.add(G.box, { p: [0, 1.9, -1.49], s: [1.5, 0.035, 0.03], color: c.led, bright: 3.2 });
  for (const x of [-0.4, 0, 0.4]) emis.add(G.sph, { p: [x, 2.03, -1.3], s: 0.05, color: 0xffa020, bright: 3 }); // roof marker lamps

  // ---- steering assembly (separate pivot) ---------------------------------
  const PZ = -1.12; // pivot z; parts below are authored relative to it
  sMatte.add(G.cyl, { p: [0, 0.23, -0.3], r: WHEEL, s: [0.23, 0.13, 0.23], color: TYRE });
  sChrome.add(G.cyl, { p: [0, 0.23, -0.3], r: WHEEL, s: [0.1, 0.15, 0.1], color: CH });
  sPaint.add(G.box, { p: [0, 0.5, -0.3], s: [0.2, 0.05, 0.56], color: c.body }); // mudguard
  for (const s of [-1, 1]) sChrome.add(G.rod, { ...seg([s * 0.1, 0.23, -0.3], [s * 0.1, 0.95, 0.0], 0.04), color: CH });
  sChrome.add(G.rod, { ...seg([-0.38, 1.14, 0.2], [0.38, 1.14, 0.2], 0.04), color: CH }); // handlebar
  sChrome.add(G.rod, { ...seg([0, 0.95, 0.0], [0, 1.14, 0.2], 0.05), color: CH });
  for (const s of [-1, 1]) {
    sMatte.add(G.rod, { ...seg([s * 0.28, 1.14, 0.2], [s * 0.42, 1.14, 0.2], 0.06), color: 0x101014 }); // grips
    sChrome.add(G.rod, { ...seg([s * 0.34, 1.14, 0.2], [s * 0.5, 1.36, 0.16], 0.025), color: CH });   // mirror stalk
    sChrome.add(G.box, { p: [s * 0.52, 1.4, 0.16], s: [0.13, 0.09, 0.02], color: CH });
  }

  // ---- driver -------------------------------------------------------------
  if (c.driver === 'somchai') addSomchai(matte, paint);
  else addDriver(matte, c.driver);

  // ---- fake lights on the road: underglow, tail-light smear, headlight pool
  const flat = [-HP, 0, 0];
  glow.add(G.plane, { p: [0, 0.035, 0.1], r: flat, s: [3.8, 6, 1], color: c.under, bright: 1.0, uv: GL.dot });
  glow.add(G.plane, { p: [0, 0.035, 0.1], r: flat, s: [2.0, 3.8, 1], color: c.under, bright: 1.0, uv: GL.dot });
  glow.add(G.plane, { p: [0, 0.035, 3.4], r: flat, s: [1.8, 5, 1], color: 0xff1818, bright: 0.28, uv: GL.streak });
  glow.add(G.plane, { p: [0, 0.035, -6.5], r: flat, s: [4.2, 10, 1], color: 0xfff0c8, bright: 0.2, uv: GL.beam });
  for (const s of [-1, 1]) glow.add(G.plane, { p: [s * 0.5, 0.82, 1.49], s: [0.5, 0.5, 1], color: 0xff1818, bright: 0.3, uv: GL.dot });

  // ---- assemble -----------------------------------------------------------
  const group = new THREE.Group();
  group.name = 'tuktuk';
  const body = new THREE.Group();   // roll/pitch this for body lean; keep `group` for position/yaw
  body.name = 'body';
  const steer = new THREE.Group();
  steer.name = 'steer';
  steer.position.set(0, 0, PZ);
  const addTo = (g, batch, mat, name) => { const m = batch.build(mat, name); if (m) g.add(m); return m; };
  addTo(body, paint, M.paint, 'paint'); addTo(body, matte, M.matte, 'matte');
  addTo(body, chrome, M.chrome, 'chrome'); addTo(body, emis, M.emis, 'lamps');
  addTo(body, decal, M.sign, 'decals');
  addTo(steer, sPaint, M.paint, 'steerPaint'); addTo(steer, sMatte, M.matte, 'steerMatte'); addTo(steer, sChrome, M.chrome, 'steerChrome');
  body.add(steer);
  group.add(body);
  const gm = addTo(group, glow, M.glow, 'glow'); // stays flat on the road while the body leans
  gm.renderOrder = 3;
  group.userData = { body, steer, glow: gm, dims: { length: 3.1, width: 1.45, height: 2.0, wheelbase: 2.3, track: 1.26 } };
  return group;
}

// Somchai, seen from behind: shaved head, white vest, tattooed arms, gold chain.
function addSomchai(matte, paint) {
  const SKIN = 0xb97a50, VEST = 0xf4f4f0, INK = 0x1c3a4c;
  // shorts + thighs
  matte.add(G.box, { p: [0, 0.74, -0.44], s: [0.46, 0.2, 0.38], color: 0x20222c });
  for (const s of [-1, 1]) {
    matte.add(G.box, { ...seg([s * 0.14, 0.72, -0.5], [s * 0.2, 0.7, -0.86], 0.15), color: 0x20222c });
    matte.add(G.box, { ...seg([s * 0.2, 0.7, -0.86], [s * 0.2, 0.42, -0.92], 0.11), color: SKIN });
  }
  // torso: white vest, bare shoulders with vest straps
  matte.add(G.box, { p: [0, 1.06, -0.4], r: [-0.1, 0, 0], s: [0.5, 0.5, 0.28], color: VEST });
  matte.add(G.box, { p: [0, 0.86, -0.38], s: [0.52, 0.16, 0.3], color: VEST }); // belly
  matte.add(G.box, { p: [0, 1.34, -0.44], s: [0.6, 0.13, 0.27], color: SKIN });
  for (const s of [-1, 1]) matte.add(G.box, { p: [s * 0.13, 1.345, -0.43], s: [0.1, 0.14, 0.285], color: VEST });
  // neck (with a roll), shaved head, ears
  matte.add(G.cyl, { p: [0, 1.44, -0.45], s: [0.085, 0.1, 0.085], color: SKIN });
  matte.add(G.box, { p: [0, 1.46, -0.38], s: [0.16, 0.035, 0.05], color: 0xa86c46 });
  matte.add(G.sph, { p: [0, 1.6, -0.47], s: [0.14, 0.155, 0.15], color: SKIN });
  matte.add(G.sph, { p: [0, 1.625, -0.455], s: [0.143, 0.135, 0.15], color: 0x7a5038 }); // stubble
  for (const s of [-1, 1]) matte.add(G.box, { p: [s * 0.14, 1.58, -0.47], s: [0.03, 0.06, 0.04], color: SKIN });
  paint.add(G.box, { p: [0, 1.41, -0.345], s: [0.2, 0.028, 0.03], color: 0xffc830 }); // gold chain
  // arms out to the handlebars, with tattoo bands
  for (const s of [-1, 1]) {
    const sh = [s * 0.31, 1.3, -0.44], el = [s * 0.4, 1.05, -0.68], hand = [s * 0.34, 1.14, -0.93];
    matte.add(G.box, { ...seg(sh, el, 0.13), color: SKIN });
    matte.add(G.box, { ...seg(el, hand, 0.105), color: SKIN });
    matte.add(G.sph, { p: sh, s: 0.085, color: SKIN });
    const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    for (const [t0, t1] of [[0.15, 0.4], [0.5, 0.62], [0.72, 0.9]]) matte.add(G.box, { ...seg(lerp(sh, el, t0), lerp(sh, el, t1), 0.138), color: INK });
    for (const [t0, t1] of [[0.1, 0.3], [0.42, 0.7]]) matte.add(G.box, { ...seg(lerp(el, hand, t0), lerp(el, hand, t1), 0.112), color: INK });
  }
}

/** Generic rival driver: shirt colour + cap. */
function addDriver(matte, shirt = 0xe8c020) {
  const SKIN = 0xa8744e;
  matte.add(G.box, { p: [0, 0.74, -0.44], s: [0.42, 0.2, 0.36], color: 0x181a22 });
  matte.add(G.box, { p: [0, 1.08, -0.4], r: [-0.1, 0, 0], s: [0.44, 0.58, 0.24], color: shirt });
  matte.add(G.sph, { p: [0, 1.56, -0.46], s: [0.12, 0.135, 0.125], color: SKIN });
  matte.add(G.sph, { p: [0, 1.6, -0.45], s: [0.128, 0.1, 0.132], color: 0x101010 });
  for (const s of [-1, 1]) {
    matte.add(G.box, { ...seg([s * 0.27, 1.3, -0.44], [s * 0.38, 1.05, -0.68], 0.11), color: shirt });
    matte.add(G.box, { ...seg([s * 0.38, 1.05, -0.68], [s * 0.34, 1.14, -0.93], 0.09), color: SKIN });
  }
}
