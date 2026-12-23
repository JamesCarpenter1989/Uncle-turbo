// crowd.js — STAGE 2: the people of a 1.4 km street without 1.4 km of people geometry.
// A handful of small "clusters" (a knot of bystanders, a few strollers, the diners at one table, a stall vendor) are
// modelled once each with human.js, then drawn INSTANCED wherever the city puts them (instances.js). The walk / sway / jump-clear animation runs in the vertex
// shader in the cluster's own space (materials.js: M.people), so it works at any position and heading.
import { Batch, rng, pick, rbox } from './kit.js';
import { InstancedSet } from './instances.js';
import { addPerson } from './human.js';

export const WALK_RANGE = 12; // m either side of the cluster's centre that a stroller covers (materials.js uses the same number)

export function buildCrowd(tex, M) {
  const PT = tex.people.rects;
  const set = new InstancedSet('crowd', M.people, 72, true);
  set.cull = false; // (people stroll away from where their cluster stands: no per-cluster frustum test)
  const kinds = {};
  const make = (kind, n, seed, fn) => {
    kinds[kind] = [];
    for (let v = 0; v < n; v++) {
      const b = new Batch({ shade: 0, uv: PT.white, anim: true });
      b.T = PT;
      const count = fn(b, rng(seed + v * 101), v);
      kinds[kind].push(set.variant(b.geometry(), { kind }, count));
    }
  };
  // bystanders: a 10 m stretch of pavement (x = across the pavement, + = shop side)
  make('stand', 3, 11, (b, R) => {
    let n = 0;
    for (let i = 0; i < 3; i++) {
      const x = (R() - 0.5) * 1.5, z = -3.6 + i * 3.6 + (R() - 0.5) * 2;
      addPerson(b, x, z, R() * 6.28, R, { anim: [x, z, R() * 6.28, 0] }); n++;
      if (R() < 0.62) { const a = R() * 6.28, x2 = x + Math.cos(a) * 0.7, z2 = z + Math.sin(a) * 0.7; addPerson(b, x2, z2, Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI, R, { anim: [x2, z2, R() * 6.28, 0] }); n++; }
    }
    return n;
  });
  // strollers: up and down the pavement, in and out of the shops at the ends of their beat
  make('walk', 3, 23, (b, R) => {
    for (let i = 0; i < 4; i++) {
      const x = -0.75 + i * 0.5 + (R() - 0.5) * 0.2, z = (R() * 2 - 1) * (WALK_RANGE - 1), dir = (i + (R() < 0.5 ? 1 : 0)) % 2 ? 1 : -1, sp = 0.9 + R() * 0.6;
      addPerson(b, x, z, dir > 0 ? 0 : Math.PI, R, { pose: R() < 0.3 ? 'bag' : 'down', anim: [x, z, R() * 6.28, dir * sp] });
    }
    return 4;
  });
  // the diners at one folding table (origin = the table, standing on y = 0)
  make('tbl', 3, 37, (b, R, v) => {
    let n = 0;
    [[-0.66, 0], [0.66, 0], [0, 0.68], [0, -0.68]].forEach(([sx, sz], i) => {
      if ((i + v) % 4 === 0 || R() < 0.42) { addPerson(b, sx, sz, Math.atan2(sx, sz), R, { sit: true, y: 0, anim: [sx, sz, R() * 6.28, 0] }); n++; }
    });
    return n;
  });
  // a stall vendor in an apron
  make('vendor', 2, 53, (b, R) => {
    addPerson(b, 0, 0, Math.PI, R, { apron: true, pose: 'down', hat: R() < 0.6 ? 'cap' : null, hatColor: 0xf0f0f0, legs: 'long', anim: [0, 0, R() * 6.28, 0] });
    return 1;
  });
  // stage 6: motorbike-taxi riders waiting at their stand, in the orange vests of the "win" (x = along the kerb)
  make('win', 2, 71, (b, R, v) => {
    const n = 2 + v;
    for (let i = 0; i < n; i++) {
      const x = (R() - 0.5) * 0.5, z = -1.3 + i * 1.25 + (R() - 0.5) * 0.3;
      addPerson(b, x, z, Math.PI / 2 + (R() - 0.5) * 0.9, R, { female: false, top: 'singlet', shirt: 0xff6a10, legs: 'long', pants: 0x26262e, pose: i % 2 ? 'phone' : 'hip', hat: i === 0 ? 'cap' : null, hatColor: 0xff6a10, anim: [x, z, R() * 6.28, 0] });
    }
    return n;
  });

  // stage 6b: backpackers on Khao San: a knot of travellers at the edge of the road, rucksacks on (x = towards the shops)
  const TRAVELLER = [0xf0c8a8, 0xe8b890, 0xf4d0b8, 0xd8a880, 0x9a6a46, 0xc89468];
  const rucksack = (b, x, z, ry, k, col, A) => {
    const c = Math.cos(ry), s = Math.sin(ry), bx = x + s * 0.2 * k, bz = z + c * 0.2 * k; // (a person looks down -z: the pack rides on the +z side)
    b.add(rbox(0.36, 0.56, 0.24, 0.09, 2), { p: [bx, 0.16 + 1.2 * k, bz], r: [0, ry, 0], s: k, color: col, bright: 0.8, anim: A });
    b.add(rbox(0.3, 0.16, 0.2, 0.07, 1), { p: [bx, 0.16 + 1.56 * k, bz], r: [0, ry, 0], s: k, color: 0x24242c, bright: 0.8, anim: A });
  };
  make('bp', 3, 89, (b, R, v) => {
    let n = 0;
    for (let i = 0; i < 3 + (v % 2); i++) {
      const x = (R() - 0.5) * 0.7, z = -3.4 + i * 2.3 + (R() - 0.5) * 1.2, ry = R() * 6.28, A = [x, z, R() * 6.28, 0], k = 0.95 + R() * 0.12;
      addPerson(b, x, z, ry, R, { k, skin: pick(R, TRAVELLER), top: pick(R, ['singlet', 'tee', 'floral', 'tee']), legs: pick(R, ['shorts', 'shorts', 'skirt', 'long']), pose: pick(R, ['phone', 'hip', 'down', 'bag']), hat: R() < 0.3 ? 'cap' : null, anim: A }); n++;
      if (R() < 0.75) rucksack(b, x, z, ry, k, pick(R, [0xc02828, 0x1a50a0, 0x2a8a4a, 0xe8a020, 0x5a2a8a, 0x34343c]), A);
    }
    return n;
  });
  // ... and those walking the strip, up and down its edge
  make('bpw', 2, 97, (b, R) => {
    for (let i = 0; i < 4; i++) {
      const x = -0.3 + i * 0.22 + (R() - 0.5) * 0.15, z = (R() * 2 - 1) * (WALK_RANGE - 1), dir = i % 2 ? 1 : -1, sp = 0.8 + R() * 0.5, ry = dir > 0 ? 0 : Math.PI, A = [x, z, R() * 6.28, dir * sp], k = 0.95 + R() * 0.12;
      addPerson(b, x, z, ry, R, { k, skin: pick(R, TRAVELLER), top: pick(R, ['singlet', 'tee', 'floral']), legs: pick(R, ['shorts', 'shorts', 'long']), pose: 'down', anim: A });
      if (i % 2 === 0) rucksack(b, x, z, ry, k, pick(R, [0xc02828, 0x1a50a0, 0x2a8a4a, 0xe8a020]), A);
    }
    return 4;
  });
  // ... and in the foot-massage chairs on the pavement (x = along the row, facing -z: the road)
  make('mass', 2, 113, (b, R, v) => {
    const n = 2 + v;
    for (let i = 0; i < n; i++) { const x = -1.3 + i * 1.3; addPerson(b, x, 0.1, 0, R, { sit: true, seat: 0.46, skin: pick(R, TRAVELLER), legs: 'shorts', pose: 'lap', anim: [x, 0.1, R() * 6.28, 0] }); }
    return n;
  });

  return {
    set, kinds,
    get group() { return set.group; },
    /** Put a cluster in the world. yaw = three.js rotation about Y. */
    add(kind, x, y, z, yaw, R) { set.place(pick(R, kinds[kind]), x, y, z, yaw); },
    finish() { set.finish(1); },
    get shown() { return set.shown; },
    get total() { return set.total; },
    update(cx, cz, range, fx, fz, force) { set.update(cx, cz, range, fx, fz, force); },
  };
}
