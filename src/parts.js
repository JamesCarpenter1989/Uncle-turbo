// parts.js — shared building blocks for vehicles: wheels and rounded people.
// Everything is authored for the per-vertex PBR material (M.veh) but the people
// also work in an unlit Batch (city pedestrians) because they only use colours.
import * as THREE from 'three';
import { Batch, G, MAT, lathe, rbox, pick } from './kit.js';

const HP = Math.PI / 2;
const TYRE = 0x26262a, CH = 0xeeeef4;

/**
 * Wheel with its axle along X, centred on the origin: treaded tyre, dished
 * steel rim, dark slots (so you can see it spin), chrome cap and lug nuts.
 * o.neon = hex colour of an LED ring on both faces (tuk-tuks).
 */
export function wheelGeo(V, r, w, o = {}) {
  const b = new Batch({ pbr: true, uv: V.white });
  const h = w / 2;
  // tyre: lathe about Y, then laid over so the axle is X
  const tyre = lathe([[0.62 * r, -h * 0.8], [0.8 * r, -h], [0.94 * r, -h * 0.92], [r, -h * 0.6], [r, h * 0.6], [0.94 * r, h * 0.92], [0.8 * r, h], [0.62 * r, h * 0.8]], 22).rotateZ(HP);
  b.add(tyre, { color: TYRE, m: MAT.rubber, uv: V.tread });
  for (const s of [-1, 1]) {
    const dish = lathe([[0.64 * r, h * 0.78], [0.6 * r, h * 0.62], [0.52 * r, h * 0.3], [0.3 * r, h * 0.2], [0.2 * r, h * 0.44], [0.001, h * 0.42]], 16).rotateZ(-s * HP);
    b.add(dish, { color: o.rim ?? CH, m: o.rimMat ?? MAT.chrome });
    const n = o.slots ?? 5;
    for (let i = 0; i < n; i++) { // dark slots between the spokes
      const a = (i / n) * Math.PI * 2;
      b.add(G.cyl6, { p: [s * h * 0.36, Math.cos(a) * r * 0.41, Math.sin(a) * r * 0.41], r: [0, 0, HP], s: [r * 0.1, 0.012, r * 0.1], color: 0x08080a, m: MAT.matte });
    }
    for (let i = 0; i < 4; i++) { // lug nuts
      const a = (i / 4) * Math.PI * 2 + 0.4;
      b.add(G.cyl6, { p: [s * h * 0.47, Math.cos(a) * r * 0.14, Math.sin(a) * r * 0.14], r: [0, 0, HP], s: [r * 0.035, 0.02, r * 0.035], color: CH, m: MAT.chrome });
    }
    b.add(G.sph8, { p: [s * h * 0.46, 0, 0], s: [h * 0.16, r * 0.09, r * 0.09], color: CH, m: MAT.chrome });
    if (o.neon) {
      for (let k = 0; k < 2; k++) {
        const arc = new THREE.TorusGeometry(r * 0.7, r * 0.035, 5, 10, Math.PI * 0.62).rotateY(HP).rotateX(k * Math.PI);
        b.add(arc, { p: [s * h * 0.8, 0, 0], color: o.neon, bright: 3.2, m: MAT.emis });
      }
    }
  }
  b.add(G.cyl, { r: [0, 0, HP], s: [0.6 * r, w * 0.5, 0.6 * r], color: 0x101014, m: MAT.matte }); // drum
  return b.geometry();
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------
export const SHIRTS = [0xe8e2d4, 0xc23a3a, 0x3a6ac2, 0xe0b040, 0x4aa878, 0xd070a0, 0x8a8a92, 0xf0f0f0, 0x2a2a30, 0xff7a3a, 0x6a4ac2, 0x2aa0a8, 0xf0c8d8];
export const PANTS = [0x1a1c28, 0x2a3048, 0x3a3028, 0x101014, 0x4a4a52, 0x6a5a40, 0x28405a];
export const SKINS = [0xc08a60, 0xa8744e, 0xd0a078, 0x8f5f3e];
const HAIR = [0x0c0a0a, 0x1a1210, 0x2a2a2e, 0x555558, 0x3a2418];

/**
 * Rounded low-poly person (capsule limbs, ~450 tris).
 * ry = facing (0 = facing -Z). o: { sit, y, dim, shirt, pants, skin, hair, bag, hat, dress, k, anim, pose }
 * `part` colours are multiplied by o.dim (unlit batches bake the night in that way).
 */
export function addPerson(b, x, z, ry, R, o = {}) {
  const k = o.k ?? 0.92 + R() * 0.14, cs = Math.cos(ry), sn = Math.sin(ry);
  const shirt = o.shirt ?? pick(R, SHIRTS), pants = o.pants ?? pick(R, PANTS), skin = o.skin ?? pick(R, SKINS);
  const hair = o.hair ?? pick(R, HAIR);
  const y0 = o.y ?? 0.16, sit = !!o.sit, dim = o.dim ?? 0.8;
  const female = o.dress ?? R() < 0.4, build = 0.9 + R() * 0.25;
  const at = (lx, ly, lz) => [x + (lx * cs + lz * sn) * k, y0 + ly * k, z + (-lx * sn + lz * cs) * k];
  const extra = { anim: o.anim, m: o.m };
  const limb = (a, c, ra, rb, color, bright = 0.75) => b.limb(at(...a), at(...c), ra * k, rb * k, { color, bright: bright * dim, segs: 5, ...extra });
  const ball = (p, s, color, bright = 0.75) => b.add(G.sph8, { p: at(...p), r: [0, ry, 0], s: s.map((v) => v * k), color, bright: bright * dim, ...extra });
  const hip = sit ? 0.47 : 0.88;
  const legCol = female && R() < 0.5 ? skin : pants;
  if (sit) {
    for (const sx of [-0.1, 0.1]) {
      limb([sx, hip + 0.03, 0], [sx * 1.2, hip + 0.05, -0.4], 0.085, 0.07, pants);
      limb([sx * 1.2, hip + 0.03, -0.4], [sx * 1.2, 0.06, -0.44], 0.062, 0.05, legCol);
      limb([sx * 1.2, 0.03, -0.42], [sx * 1.2, 0.03, -0.54], 0.045, 0.04, 0x15151a);
    }
  } else {
    const stride = o.stride ?? (R() - 0.5) * 0.36;
    for (const sx of [-1, 1]) {
      const st = sx * stride;
      limb([sx * 0.095, hip, 0], [sx * 0.1, 0.48, -st * 0.55], 0.088 * build, 0.066, pants);
      limb([sx * 0.1, 0.48, -st * 0.55], [sx * 0.1, 0.07, -st], 0.064, 0.048, legCol);
      limb([sx * 0.1, 0.035, -st + 0.03], [sx * 0.1, 0.035, -st - 0.12], 0.045, 0.04, 0x15151a);
    }
  }
  // torso: hips -> chest (two capsules give a waist), shoulders
  limb([0, hip + 0.02, 0], [0, hip + 0.3, 0.01], 0.15 * build, 0.14 * build, female && !sit ? shirt : shirt);
  limb([0, hip + 0.28, 0.01], [0, hip + 0.5, 0], 0.15 * build, 0.12, shirt);
  limb([-0.15 * build, hip + 0.5, 0], [0.15 * build, hip + 0.5, 0], 0.075, 0.075, shirt);
  if (female && !sit && R() < 0.6) limb([0, hip - 0.05, 0], [0, hip - 0.32, 0], 0.17, 0.2, shirt, 0.7); // skirt / dress
  // arms
  const pose = o.pose ?? (sit ? 'lap' : pick(R, ['down', 'down', 'phone', 'bag', 'wave']));
  for (const sx of [-1, 1]) {
    const sh = [sx * 0.2 * build, hip + 0.5, 0];
    let el = [sx * 0.25 * build, hip + 0.24, 0.02], hand = [sx * 0.24 * build, hip + 0.0, -0.04];
    if (pose === 'lap') { el = [sx * 0.24, hip + 0.26, -0.06]; hand = [sx * 0.12, hip + 0.16, -0.3]; }
    else if (pose === 'phone' && sx > 0) { el = [0.25, hip + 0.26, -0.06]; hand = [0.1, hip + 0.42, -0.24]; }
    else if (pose === 'wave' && sx < 0) { el = [-0.32, hip + 0.56, -0.05]; hand = [-0.36, hip + 0.84, -0.08]; }
    limb(sh, el, 0.058, 0.05, R() < 0.5 ? shirt : skin);
    limb(el, hand, 0.048, 0.04, skin, 0.8);
    if (pose === 'phone' && sx > 0) b.add(G.box, { p: at(0.1, hip + 0.47, -0.27), r: [0, ry, 0], s: [0.06 * k, 0.1 * k, 0.012 * k], color: 0xcfe8ff, bright: 2.2, shade: 0, ...extra });
    if (pose === 'bag' && sx > 0) b.add(rbox(0.26, 0.26, 0.1, 0.03, 1), { p: at(0.27, hip - 0.2, -0.04), r: [0, ry, 0], s: k, color: pick(R, [0xf0f0f0, 0xe85a9a, 0x30c0d0, 0xffd040]), bright: 0.7 * dim, ...extra });
  }
  // neck + head + hair
  limb([0, hip + 0.56, 0], [0, hip + 0.66, -0.01], 0.05, 0.048, skin, 0.8);
  ball([0, hip + 0.78, -0.01], [0.105, 0.125, 0.115], skin, 0.82);
  const hat = o.hat ?? (R() < 0.14 ? 'cap' : null);
  if (hat === 'helmet') ball([0, hip + 0.81, 0], [0.135, 0.125, 0.145], o.hatColor ?? 0xf0f0f0, 0.9);
  else if (hat === 'cap') { ball([0, hip + 0.83, 0], [0.112, 0.085, 0.122], o.hatColor ?? pick(R, SHIRTS)); b.add(rbox(0.16, 0.02, 0.12, 0.008, 1), { p: at(0, hip + 0.82, -0.15), r: [0, ry, 0], s: k, color: 0x202024, bright: 0.6 * dim, ...extra }); }
  else {
    ball([0, hip + 0.82, 0.018], [0.112, 0.105, 0.118], hair, 0.6);
    if (female) limb([0, hip + 0.82, 0.06], [0, hip + 0.56, 0.08], 0.09, 0.06, hair, 0.6);
  }
}
