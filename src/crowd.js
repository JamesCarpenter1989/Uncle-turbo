// crowd.js — STAGE 2: the people of a 1.4 km street without 1.4 km of people geometry.
// A handful of small "clusters" (a knot of bystanders, a few strollers, the diners at one table, a stall vendor) are
// modelled once each with human.js, then drawn INSTANCED wherever the city puts them (instances.js). The walk / sway / jump-clear animation runs in the vertex
// shader in the cluster's own space (materials.js: M.people), so it works at any position and heading.
import { Batch, rng, pick } from './kit.js';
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
