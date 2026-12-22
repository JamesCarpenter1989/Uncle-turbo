// vehicles.js — low-poly Bangkok traffic. Each vehicle is its own Group
// (3–5 draw calls) so later stages can drive them around; in stage 0 some are
// parked at the kerb and some trundle forward and wrap round.
// All models face -Z (same way as the player: Yaowarat is one-way).
import * as THREE from 'three';
import { Batch, G, seg, rng } from './kit.js';
import { addPerson, STREET } from './city.js';
import { buildTukTuk } from './tuktuk.js';

const HP = Math.PI / 2, WHEEL = [0, 0, HP], FLAT = [-HP, 0, 0];
const GLASS = 0x0c1018, TYRE = 0x0c0c0e, CH = 0xe0e0e8, TAIL = 0xff0018;

function kit() {
  return { paint: new Batch(), matte: new Batch(), chrome: new Batch(), emis: new Batch(), decal: new Batch(), glow: new Batch() };
}
function finish(k, M, name) {
  const g = new THREE.Group(); g.name = name;
  for (const [key, mat] of [['paint', M.paint], ['matte', M.matte], ['chrome', M.chrome], ['emis', M.emis], ['decal', M.sign], ['glow', M.glow]]) {
    const m = k[key].build(mat, key);
    if (m) { if (key === 'glow') m.renderOrder = 3; g.add(m); }
  }
  return g;
}
function wheels(k, x, zs, r, w) {
  for (const z of zs) for (const s of [-1, 1]) {
    k.matte.add(G.cyl, { p: [s * x, r, z], r: WHEEL, s: [r, w, r], color: TYRE });
    k.chrome.add(G.cyl, { p: [s * (x + w / 2), r, z], r: WHEEL, s: [r * 0.5, 0.02, r * 0.5], color: CH });
  }
}
/** Tail-light halos + the red smear they leave on the wet road behind. */
function tailGlow(k, tex, x, y, z, size, roadW) {
  for (const s of [-1, 1]) k.glow.add(G.plane, { p: [s * x, y, z + 0.04], s: [size, size, 1], color: TAIL, bright: 0.3, uv: tex.glow.dot });
  k.glow.add(G.plane, { p: [0, 0.035, z + 3.6], r: FLAT, s: [roadW, 7.5, 1], color: TAIL, bright: 0.45, uv: tex.glow.streak });
}

function sedanTaxi(M, tex, { body, top, name }) {
  const k = kit(), D = tex.sign.decals;
  k.paint.add(G.box, { p: [0, 0.64, 0], s: [1.78, 0.6, 4.5], color: body });
  k.matte.add(G.box, { p: [0, 0.34, 0], s: [1.72, 0.16, 4.4], color: 0x101014 });
  k.paint.add(G.box, { p: [0, 1.2, 0.2], s: [1.66, 0.56, 2.7], taper: [0.86, 0.68], color: top });
  // glass
  k.paint.add(G.box, { p: [0, 1.2, 1.36], r: [-0.65, 0, 0], s: [1.32, 0.56, 0.04], color: GLASS });
  k.paint.add(G.box, { p: [0, 1.2, -0.96], r: [0.65, 0, 0], s: [1.32, 0.56, 0.04], color: GLASS });
  for (const s of [-1, 1]) k.paint.add(G.box, { p: [s * 0.782, 1.2, 0.2], r: [0, 0, s * 0.2], s: [0.04, 0.4, 1.75], color: GLASS });
  // rear end
  k.matte.add(G.box, { p: [0, 0.42, 2.2], s: [1.8, 0.2, 0.16], color: 0x15151a });
  for (const s of [-1, 1]) {
    k.emis.add(G.box, { p: [s * 0.62, 0.8, 2.26], s: [0.44, 0.14, 0.04], color: TAIL, bright: 1.8 });
    k.emis.add(G.box, { p: [s * 0.62, 0.74, -2.26], s: [0.36, 0.12, 0.04], color: 0xfff2c8, bright: 3 });
  }
  k.decal.add(G.plane, { p: [0, 0.62, 2.262], s: [0.5, 0.25, 1], uv: D.plateTaxi, bright: 0.8 });
  // lit TAXI-METER roof box
  k.emis.add(G.box, { p: [0, 1.6, 0.2], s: [0.66, 0.22, 0.2], color: 0xffe14a, bright: 1.3 });
  k.decal.add(G.plane, { p: [0, 1.6, 0.305], s: [0.64, 0.2, 1], uv: D.taxi, bright: 1.7 });
  k.glow.add(G.plane, { p: [0, 1.6, 0.34], s: [1.6, 0.9, 1], color: 0xffd040, bright: 0.35, uv: tex.glow.dot });
  wheels(k, 0.8, [-1.4, 1.4], 0.31, 0.2);
  tailGlow(k, tex, 0.62, 0.8, 2.26, 1.0, 2.4);
  return finish(k, M, name);
}

function cityBus(M, tex) {
  const k = kit(), D = tex.sign.decals;
  const RED = 0xc81e26, CREAM = 0xe9dfc4, L = 10.5, hz = L / 2;
  k.paint.add(G.box, { p: [0, 1.0, 0], s: [2.5, 1.2, L], color: RED });
  k.paint.add(G.box, { p: [0, 1.64, 0], s: [2.52, 0.1, L + 0.02], color: CREAM });
  k.matte.add(G.box, { p: [0, 2.12, 0], s: [2.46, 0.9, L - 0.04], color: GLASS });
  k.paint.add(G.box, { p: [0, 2.78, 0], s: [2.5, 0.44, L], color: CREAM });
  k.paint.add(G.box, { p: [0, 3.03, 0], s: [2.36, 0.08, L - 0.3], color: 0xbdb49c });
  // fluorescent-lit windows down both sides, cream pillars between
  for (let z = -hz + 1.0; z < hz - 0.6; z += 1.32) {
    for (const s of [-1, 1]) {
      k.emis.add(G.box, { p: [s * 1.236, 2.14, z], s: [0.02, 0.72, 1.1], color: 0xbfe8dc, bright: 0.85 });
      k.paint.add(G.box, { p: [s * 1.24, 2.12, z + 0.66], s: [0.03, 0.9, 0.16], color: CREAM });
    }
  }
  k.emis.add(G.box, { p: [0, 2.16, hz - 0.01], s: [1.9, 0.7, 0.02], color: 0xbfe8dc, bright: 0.8 });
  k.decal.add(G.plane, { p: [0, 2.78, hz + 0.012], s: [1.8, 0.34, 1], uv: D.bus, bright: 1.8 });
  k.matte.add(G.box, { p: [0, 0.95, hz + 0.005], s: [1.5, 0.6, 0.02], color: 0x1a1a1e }); // engine grille
  k.matte.add(G.box, { p: [0, 0.48, hz], s: [2.5, 0.22, 0.2], color: 0x18181c });
  k.decal.add(G.plane, { p: [0, 0.68, hz + 0.02], s: [0.5, 0.25, 1], uv: D.plateWhite, bright: 0.8 });
  for (const s of [-1, 1]) {
    k.emis.add(G.box, { p: [s * 1.02, 1.15, hz + 0.01], s: [0.22, 0.4, 0.03], color: TAIL, bright: 1.8 });
    k.emis.add(G.box, { p: [s * 1.02, 1.5, hz + 0.01], s: [0.22, 0.16, 0.03], color: 0xffa020, bright: 2.4 });
    k.emis.add(G.box, { p: [s * 1.0, 2.92, hz + 0.01], s: [0.14, 0.08, 0.03], color: TAIL, bright: 2.5 });
  }
  wheels(k, 1.1, [-3.3, 3.0], 0.47, 0.3);
  tailGlow(k, tex, 1.02, 1.15, hz, 1.5, 3.4);
  return finish(k, M, 'bus');
}

function songthaew(M, tex) {
  const k = kit(), D = tex.sign.decals, R = rng(42);
  const BLUE = 0x1f5fd0;
  k.paint.add(G.box, { p: [0, 0.74, 0], s: [1.72, 0.56, 4.8], color: BLUE });
  k.matte.add(G.box, { p: [0, 0.42, 0], s: [1.66, 0.14, 4.6], color: 0x101014 });
  k.paint.add(G.box, { p: [0, 1.34, -1.25], s: [1.66, 0.66, 1.5], taper: [0.9, 0.8], color: BLUE });
  k.paint.add(G.box, { p: [0, 1.36, -0.5], s: [1.3, 0.4, 0.04], color: GLASS });
  for (const s of [-1, 1]) {
    k.paint.add(G.box, { p: [s * 0.865, 0.8, 0], s: [0.012, 0.12, 4.7], color: 0xf2c81a }); // yellow stripe
    k.matte.add(G.box, { p: [s * 0.6, 1.1, 1.05], s: [0.38, 0.14, 2.5], color: 0xb01a22 }); // benches
    for (const z of [-0.35, 2.36]) k.chrome.add(G.rod, { ...seg([s * 0.84, 1.0, z], [s * 0.84, 2.16, z], 0.05), color: CH });
    for (const y of [1.5, 1.82]) k.chrome.add(G.rod, { ...seg([s * 0.84, y, -0.35], [s * 0.84, y, 2.36], 0.04), color: CH });
    k.chrome.add(G.rod, { ...seg([s * 0.7, 2.3, -0.3], [s * 0.7, 2.3, 2.3], 0.04), color: CH }); // roof rack
    k.emis.add(G.box, { p: [s * 0.74, 0.82, 2.41], s: [0.16, 0.3, 0.03], color: TAIL, bright: 1.8 });
    k.emis.add(G.box, { p: [s * 0.8, 2.12, 2.42], s: [0.12, 0.06, 0.03], color: 0xffa020, bright: 2.5 });
  }
  k.paint.add(G.box, { p: [0, 2.18, 0.98], s: [1.82, 0.08, 2.95], color: BLUE });
  k.paint.add(G.box, { p: [0, 2.23, 0.98], s: [1.6, 0.04, 2.7], color: 0xf0f0f0 });
  k.chrome.add(G.box, { p: [0, 0.44, 2.55], s: [1.3, 0.05, 0.36], color: CH }); // rear step
  k.decal.add(G.plane, { p: [0, 0.74, 2.405], s: [0.5, 0.25, 1], uv: D.plateTaxi, bright: 0.8 });
  // two passengers in the back
  addPerson(k.matte, -0.55, 1.4, -HP, R, { sit: true, y: 0.72, dim: 1.25 });
  addPerson(k.matte, 0.55, 0.7, HP, R, { sit: true, y: 0.72, dim: 1.25 });
  wheels(k, 0.78, [-1.5, 1.45], 0.33, 0.22);
  tailGlow(k, tex, 0.74, 0.82, 2.41, 0.9, 2.2);
  return finish(k, M, 'songthaew');
}

function motorbikeTaxi(M, tex) {
  const k = kit(), D = tex.sign.decals;
  const SKIN = 0xa8744e, VEST = 0xff6a00;
  for (const z of [-0.64, 0.64]) {
    k.matte.add(G.cyl, { p: [0, 0.29, z], r: WHEEL, s: [0.29, 0.1, 0.29], color: TYRE });
    k.chrome.add(G.cyl, { p: [0, 0.29, z], r: WHEEL, s: [0.12, 0.11, 0.12], color: CH });
  }
  k.paint.add(G.box, { p: [0, 0.6, 0.05], s: [0.26, 0.3, 0.95], color: 0xc01820 });
  k.paint.add(G.box, { p: [0, 0.8, -0.45], r: [-0.3, 0, 0], s: [0.34, 0.5, 0.16], color: 0xc01820 });
  k.matte.add(G.box, { p: [0, 0.8, 0.28], s: [0.28, 0.09, 0.74], color: 0x101014 });
  k.chrome.add(G.rod, { ...seg([0.16, 0.36, 0.1], [0.16, 0.42, 0.85], 0.08), color: CH }); // exhaust
  k.chrome.add(G.rod, { ...seg([-0.34, 1.08, -0.42], [0.34, 1.08, -0.42], 0.035), color: CH });
  k.emis.add(G.box, { p: [0, 0.8, 0.68], s: [0.16, 0.07, 0.04], color: TAIL, bright: 1.8 });
  k.decal.add(G.plane, { p: [0, 0.62, 0.72], s: [0.24, 0.12, 1], uv: D.plateWhite, bright: 0.8 });
  // rider: orange numbered vest, helmet
  for (const s of [-1, 1]) {
    k.matte.add(G.box, { ...seg([s * 0.12, 0.9, 0.16], [s * 0.2, 0.84, -0.22], 0.14), color: 0x1c2030 });
    k.matte.add(G.box, { ...seg([s * 0.2, 0.84, -0.22], [s * 0.2, 0.45, -0.12], 0.11), color: 0x1c2030 });
    k.matte.add(G.box, { ...seg([s * 0.25, 1.42, 0.08], [s * 0.34, 1.2, -0.2], 0.1), color: 0x2a3a6a });
    k.matte.add(G.box, { ...seg([s * 0.34, 1.2, -0.2], [s * 0.3, 1.1, -0.42], 0.085), color: SKIN });
  }
  k.matte.add(G.box, { p: [0, 1.2, 0.1], r: [-0.14, 0, 0], s: [0.42, 0.58, 0.24], color: VEST });
  k.decal.add(G.plane, { p: [0, 1.22, 0.235], r: [-0.14, 0, 0], s: [0.32, 0.32, 1], uv: D.vest, bright: 0.9 });
  k.matte.add(G.sph, { p: [0, 1.66, 0.0], s: [0.145, 0.15, 0.16], color: 0xf0f0f0 });
  k.glow.add(G.plane, { p: [0, 0.8, 0.72], s: [0.7, 0.7, 1], color: TAIL, bright: 0.6, uv: tex.glow.dot });
  k.glow.add(G.plane, { p: [0, 0.035, 2.6], r: FLAT, s: [1.0, 4.5, 1], color: TAIL, bright: 0.25, uv: tex.glow.streak });
  return finish(k, M, 'motorbikeTaxi');
}

export function buildTraffic(scene, tex, M) {
  const L = STREET.lanes;
  const list = [];
  const put = (group, x, z, speed) => { group.position.set(x, 0, z); scene.add(group); list.push({ group, speed }); return group; };
  // parked at the kerb
  put(sedanTaxi(M, tex, { body: 0xff3fa4, top: 0xff3fa4, name: 'pinkTaxi' }), 5.35, -24, 0);
  put(cityBus(M, tex), -5.35, -58, 0);
  put(songthaew(M, tex), -5.4, -116, 0);
  // moving (slower than the player, so you overtake them)
  put(sedanTaxi(M, tex, { body: 0x1e9a48, top: 0xf2c81a, name: 'greenYellowTaxi' }), L[2] + 0.2, -46, 8);
  put(motorbikeTaxi(M, tex), 3.7, -78, 10);
  put(buildTukTuk(M, tex, {
    body: 0x16a04a, roof: 0x0f7a38, seat: 0x26262c, led: 0x3dff8a, under: 0x3dff8a, trim: 0xffe14a,
    banner: 'rivalBanner', plate: 'plateTaxi', driver: 0xe8c020,
  }), L[1] - 0.3, -20, 11.5);

  return {
    list,
    /** Stage-0 traffic "AI": roll forward, wrap from beyond the gate to behind the start. */
    update(dt) {
      for (const v of list) {
        if (!v.speed) continue;
        v.group.position.z -= v.speed * dt;
        if (v.group.position.z < -232) v.group.position.z += 256;
      }
    },
  };
}
