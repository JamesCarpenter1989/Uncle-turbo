// city.js — the city along a route (track.js), built chunk by chunk behind the loading bar.
// STAGE 6: the common street (ground, kerbs, shophouse rows, projecting signs, poles and cables, stalls, people, skyline) is
// built for ANY track description; what makes a district is its recipe, `track.desc.district`:
//   builder: 'yaowarat'   the approved stage 2-5 Chinatown dressing, in this file (gate, temple, shrines, lanterns, Soi Texas)
//   anything else         a district module (src/districts/*.js) passed in as `D`: it supplies the themes, the special
//                         buildings, the sign set and the road paint, and dresses the street through the same helpers (ctx).
//
// Everything is still modelled in "street space" (x across the street, -z along it, exactly as in stage 0 / 1) and
// placed on the curved roads through a frame (kit.js setFrame), so the approved art builders are used as they were.
// The world is cut into ~80 m CHUNKS along each road. Per chunk (culled by frustum + distance, see update()):
//   city     shophouse shells + fronts, pavements, kerbs, poles, lamps, landmarks      (facade atlas)
//   detail   cables, air-con units, balconies, roof clutter: only drawn close up (LOD)      (facade atlas)
//   shop     shop recesses + interiors, shutters, awnings                               (shop atlas)
//   props    shop furniture, stalls, street clutter: main camera only, close up         (shop atlas)
// Whole-route meshes (tiny): signs, road paint, halos, road streaks, skyline towers. People: crowd.js (instanced).
// Physics: each chunk lists its fixed colliders + scatter props; physics.js creates them when the tuk-tuk gets near.
import * as THREE from 'three';
import { Batch, G, rng, pick, seg, rbox, tube, lathe, setFrame } from './kit.js';
import { SHOPS, KIND_LIGHT } from './textures.js';
import { buildRoad } from './road.js';
import { buildDynamicProps } from './props.js';
import { buildCrowd } from './crowd.js';
import { InstancedSet } from './instances.js';

export const CHUNK = 80; // metres of road per chunk
// draw distances (m from the camera to the chunk's edge). The night haze hides the pop: fog is ~97% at 340 m.
export const DRAW = { city: 340, shop: 270, detail: 190, props: 150, crowd: 130, reflect: 170 };

const HALF_PI = Math.PI / 2;
const FLAT = [-HALF_PI, 0, 0]; // rotates a PlaneGeometry to lie on the road, facing up
const PAVE_Y = 0.165; // top of the pavement (physics uses the same height)

/** What sells where: weights per shop kind for each stretch of the route. */
const THEMES = {
  gold: { gold: 5, nest: 2.2, pharm: 1, tea: 1, noodle: 1, closed: 0.6, mart: 0.5, seafood: 0.3 },
  seafood: { seafood: 5, noodle: 3, mart: 1, tea: 0.6, gold: 0.6, closed: 0.5, pharm: 0.4, nest: 0.4 },
  mixed: { gold: 2, nest: 1, pharm: 1.2, tea: 1.2, noodle: 2, closed: 1, mart: 1, seafood: 1 },
  modern: { mart: 3, noodle: 2, gold: 2, tea: 1, closed: 1.2, pharm: 0.6, nest: 0.6, seafood: 0.6 },
  market: { pharm: 3, tea: 3, closed: 2.6, nest: 1, gold: 1, noodle: 1.2, seafood: 0.5, mart: 0.6 },
};

/** Let the browser breathe (paint the loading bar) without the 4 ms+ clamp / background throttling of setTimeout. */
const nextTask = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

/** Oriented rectangles { cx, cz, c, s, hd, hw }: do they overlap? (separating axes) */
function rectsOverlap(a, b) {
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  for (const r of [a, b]) {
    for (const [ux, uz] of [[r.c, r.s], [-r.s, r.c]]) {
      const d = Math.abs(dx * ux + dz * uz);
      const ra = a.hd * Math.abs(a.c * ux + a.s * uz) + a.hw * Math.abs(-a.s * ux + a.c * uz);
      const rb = b.hd * Math.abs(b.c * ux + b.s * uz) + b.hw * Math.abs(-b.s * ux + b.c * uz);
      if (d > ra + rb) return false;
    }
  }
  return true;
}

/**
 * @param track       buildTrack() (track.js)
 * @param onProgress  (0..1) called as the chunks are built; the build yields to the browser between chunks
 */
export async function buildCity(scene, tex, M, track, onProgress = () => {}, D = null) {
  const F = tex.facade, GL = tex.glow, SD = tex.sign.decals, S = tex.shop.rects;
  const YW = !D; // the Yaowarat dressing (this file); otherwise the district module dresses the street
  const mk = () => new Batch({ shade: 0.45, uv: F.grime, uvHot: F.white });
  // flat-coloured parts sample a grimy painted-surface tile (never a dead-flat colour); glowing parts stay clean
  const city = mk(), detail = mk();
  const shopB = new Batch({ shade: 0.3, uv: S.grime, uvHot: S.white });
  const props = new Batch({ shade: 0.45, uv: S.grime, uvHot: S.white });
  const signs = new Batch(), glow = new Batch(), glowRoad = new Batch(), lines = new Batch();
  const towers = new Batch({ shade: 0.3 });
  const crowd = buildCrowd(tex, M);
  const dynItems = []; // every scatter prop of the route: { type, x, y, z, yaw, color, chunk }
  const main = track.main, soi = track.soi, ring = track.ring, MK = track.marks;
  const group = new THREE.Group();
  group.name = 'city';
  scene.add(group);

  // -- chunks -----------------------------------------------------------------
  const chunks = [];
  for (const p of track.paths) {
    p.chunk0 = chunks.length; p.nChunks = Math.max(1, Math.round(p.len / CHUNK));
    for (let k = 0; k < p.nChunks; k++) {
      const s0 = (k * p.len) / p.nChunks, s1 = ((k + 1) * p.len) / p.nChunks, o = p.at((s0 + s1) / 2, {});
      chunks.push({ id: chunks.length, path: p, s0, s1, x: o.x, z: o.z, r: (s1 - s0) / 2 + 16, jobs: [], statics: [], props: [], meshes: {} });
    }
  }
  const chunkAt = (p, s) => chunks[p.chunk0 + Math.min(p.nChunks - 1, Math.max(0, Math.floor(p.wrapS(s) / (p.len / p.nChunks))))];
  let seed = 1;
  /** Queue a piece of the city for the chunk that holds (path, s). fn gets its own RNG. */
  const job = (p, s, fn) => chunkAt(p, s).jobs.push({ fn, seed: (seed++) * 7919 + 13 });

  // -- frames: where "street space" sits in the world ---------------------------------
  const FM = new THREE.Matrix4(), _o = {};
  let fo = null, cur = null;
  const frameAt = (x, z, h) => { fo = { x, z, h, c: Math.cos(h), s: Math.sin(h) }; FM.makeRotationY(-h).setPosition(x, 0, z); setFrame(FM); };
  /** Street space at s along a path. side = -1 / +1: shifted so that side's shop fronts are at x = side * 10 (as on the main road). */
  const frame = (p, s, side = 0) => { const h = p.at(s, _o).h, [x, z] = p.w(side * (p.wallAt(s) - 10), s); frameAt(x, z, h); };
  const world = () => { fo = null; setFrame(null); };
  const toW = (lx, lz) => [fo.x + lx * fo.c - lz * fo.s, fo.z + lx * fo.s + lz * fo.c];
  // physics + people, given in the current frame
  const C = {
    ob: (o) => { const [x, z] = toW(o.x, o.z); cur.statics.push({ ...o, x, z, yaw: (o.yaw || 0) - fo.h }); },
    prop: (o) => { const [x, z] = toW(o.x, o.z); cur.props.push(dynItems.length); dynItems.push({ ...o, x, z, yaw: (o.yaw || 0) - fo.h, chunk: cur.id }); },
    person: (kind, lx, lz, R, y = 0, yaw = 0) => { const [x, z] = toW(lx, lz); crowd.add(kind, x, y, z, yaw - fo.h, R); },
  };
  /** Is the point `lat` right of path p at s on some OTHER road? */
  const other = (p, lat, s, o) => { const [x, z] = p.w(lat, s); return track.inCorridor(x, z, { except: p, ...o }); };
  const junction = (p, lat, s, margin = 2) => other(p, lat, s, { margin });

  // -- glow helpers ---------------------------------------------------------
  /** Upright halo facing the oncoming driver (+Z in street space). */
  const glowV = (x, y, z, w, h, color, k, cell = 'dot') =>
    glow.add(G.plane, { p: [x, y, z], s: [w, h, 1], color, bright: k, uv: GL[cell] });
  /** Reflection lying on the wet road, `len` metres along the street. `pool` = light pool (kept at full strength). */
  const glowH = (x, z, w, len, color, k, cell = 'streak', y = 0.03) =>
    (cell === 'streak' || cell === 'puddle' ? glowRoad : glow).add(G.plane, { p: [x, y, z], r: FLAT, s: [w, len, 1], color, bright: k, uv: GL[cell] });

  const road = buildRoad(scene, tex, M, track);

  // -- kits: the clutter that repeats (shop furniture per kind of shop, stall carts, utility poles) is modelled once per
  // variant and instanced (instances.js). The halos a kit throws are recorded when it is modelled and replayed, in the
  // street's frame, wherever one is placed.
  const kits = new InstancedSet('kit', M.shop, 56, true), poleSet = new InstancedSet('pole', M.city, 40, true);
  const makeKit = (set, batch, build) => {
    setFrame(null);
    const calls = [], rec = { glowV: (...a) => calls.push([0, a]), glowH: (...a) => calls.push([1, a]) };
    build(batch, rec);
    return set.variant(batch.geometry(), { calls, set });
  };
  /** Place a kit at (lx, lz) of the current frame. flip = turned half round (the other side of the street); sz = stretch along the street. */
  const placeKit = (v, lx = 0, lz = 0, flip = false, sz = 1) => {
    const [x, z] = toW(lx, lz), f = flip ? -1 : 1;
    v.data.set.place(v, x, 0, z, -fo.h + (flip ? Math.PI : 0), 1, sz);
    for (const [t, a] of v.data.calls) {
      const q = a.slice(), zi = t ? 1 : 2; // glowV(x, y, z, ...) / glowH(x, z, ...)
      q[0] = lx + f * a[0]; q[zi] = lz + f * a[zi] * sz;
      (t ? glowH : glowV)(...q);
    }
  };
  const KIT_W = 4.35 * (444 / 512), KIT_Y0 = 0.21; // the shop mouth the furniture kits are modelled for
  const shopKits = {};
  for (const kind of ['gold', 'nest', 'pharm', 'tea', 'noodle', 'seafood', 'diner', 'mart', 'closed']) {
    shopKits[kind] = [0, 1].map((v) => makeKit(kits, new Batch({ shade: 0.45, uv: S.grime, uvHot: S.white }),
      (b, rec) => shopProps(b, rec.glowV, { y0: KIT_Y0, ow: KIT_W, kind }, 1, 0, rng(310 + v * 7 + kind.length * 13 + kind.charCodeAt(0)), S)));
  }
  const stallKits = [0, 1, 2, 3].map((v) => makeKit(kits, new Batch({ shade: 0.45, uv: S.grime, uvHot: S.white }), (b, rec) => stallCart(b, rec.glowV, rec.glowH, rng(520 + v * 11), S, v)));
  // poles: [reach of the lamp arm, how far in from the kerb, transformer?]; modelled for the right-hand side
  const X0 = track.cross[0] || { sidewalk: 2.4, wall: 7.4 }, SOI0 = soi || { sidewalk: 1.3, wall: 4.7 };
  const POLE = { main: { reach: 2.4, inset: 0.5, sidewalk: main.sidewalk, wall: main.wall }, cross: { reach: 1.9, inset: 0.5, sidewalk: YW ? 2.4 : X0.sidewalk, wall: YW ? 7.4 : X0.wall }, soi: { reach: 1.1, inset: 0.42, sidewalk: SOI0.sidewalk, wall: SOI0.wall, slim: true } };
  const poleKits = {
    main: [0, 1, 2].map((v) => makeKit(poleSet, mk(), (b, rec) => poleKit(b, rec.glowV, rec.glowH, POLE.main, v === 2, rng(610 + v), F))),
    cross: [makeKit(poleSet, mk(), (b, rec) => poleKit(b, rec.glowV, rec.glowH, POLE.cross, false, rng(620), F))],
    soi: [makeKit(poleSet, mk(), (b, rec) => poleKit(b, rec.glowV, rec.glowH, POLE.soi, false, rng(630), F))],
  };

  /** A world-space quad that faces `up` (+Y) or the direction [nx, nz]. pts: 4 corners in order round the quad. */
  const quad = (b, pts, o, face = null) => {
    const [a, b2, c] = pts;
    const ux = b2[0] - a[0], uy = b2[1] - a[1], uz = b2[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const ok = face ? nx * face[0] + nz * face[1] > 0 : ny > 0;
    if (ok) b.quad(pts[0], pts[1], pts[2], pts[3], o); else b.quad(pts[1], pts[0], pts[3], pts[2], o);
  };

  // what a district module works with: the same helpers this file dresses Yaowarat with
  const ctx = {
    scene, tex, M, track, main, soi, MK, group, chunks, chunkAt, job, frame, frameAt, world, toW, C, other, junction, quad, glowV, glowH,
    B: { city, detail, shop: shopB, props, signs, glow, glowRoad, lines, towers, mk }, F, S, SD, GL, PAVE_Y, FLAT, HALF_PI,
    kits, makeKit, placeKit, shopKits, stallKits, poleKits, addStall, addTable, stoolGeo, extra: {},
  };
  const noGround = D && D.noGround ? (p, side, s) => D.noGround(ctx, p, side, s) : null; // (a district may lay a stretch of pavement itself)
  // a lap track (stage 6b): the route has no ends. Things laid out "from the start to the finish" go once round it instead.
  const LOOP = !!main.closed, S_END = LOOP ? track.sStart + main.len : MK.finish;
  if (D && D.begin) D.begin(ctx);

  // ===========================================================================
  // 1. Ground: pavements, kerbs, road paint, and the colliders that go with them
  // ===========================================================================
  const sidesOf = (p) => (p.kind === 'ring' ? [1] : [-1, 1]);
  const groundwork = (p, c) => (R) => {
    world();
    const SW = p.sidewalk, len = c.s1 - c.s0, eAt = (s) => p.halfAt(s); // (stage 6b: the kerb is where the road's width puts it, metre by metre)
    let e = p.halfRoad, wl = p.wall;
    for (const side of sidesOf(p)) {
      // pavement slabs (~4 m)
      const fine = p.kind === 'ring' ? 0.4 : 1, n = Math.ceil(len / (4 * fine)), ds = len / n;
      for (let i = 0; i < n; i++) {
        const a = c.s0 + i * ds, b = a + ds, m = (a + b) / 2;
        if (other(p, side * (eAt(m) + SW / 2), m, { road: true, above: p.prio }) || (noGround && noGround(p, side, m))) continue;
        const P = (lat, s, y) => { const [x, z] = p.w(side * (lat + eAt(s)), s); return [x, y, z]; };
        quad(city, [P(0.12, a, 0.16), P(0.12, b, 0.16), P(SW + 0.12, b, 0.16), P(SW + 0.12, a, 0.16)], { uv: F.pave, bright: 0.62, shade: 0.2 });
      }
      // the collider under them: one wedge-fronted slab per ~8 m (the kerb is a bump the wheels can climb)
      const nh = Math.ceil(len / (8 * fine)), dh = len / nh;
      for (let i = 0; i < nh; i++) {
        const a = c.s0 + i * dh, b = a + dh;
        const P = (lat, s, y) => { const [x, z] = p.w(side * (lat + eAt(s)), s); return [x, y, z]; };
        const skipA = other(p, side * (eAt(a) + SW / 2), a + dh * 0.25, { road: true, above: p.prio }), skipB = other(p, side * (eAt(b) + SW / 2), b - dh * 0.25, { road: true, above: p.prio });
        if (skipA && skipB) continue;
        const a2 = skipA ? (a + b) / 2 : a, b2 = skipB ? (a + b) / 2 : b;
        const pts = [];
        for (const s of [a2 - 0.05, (a2 + b2) / 2, b2 + 0.05]) pts.push(...P(-0.2, s, 0), ...P(0.03, s, PAVE_Y), ...P(SW + 0.6, s, PAVE_Y), ...P(SW + 0.6, s, -0.6), ...P(-0.2, s, -0.6));
        c.statics.push({ shape: 'hull', pts, ground: true });
      }
      // worn red / white kerb stones (1.5 m)
      const nk = Math.ceil(len / (1.5 * fine)), dk = len / nk, k0 = Math.round(c.s0 / (1.5 * fine));
      for (let i = 0; i < nk; i++) {
        const a = c.s0 + i * dk, b = a + dk;
        if (other(p, side * (eAt((a + b) / 2) + 0.3), (a + b) / 2, { road: true, above: p.prio })) continue;
        const red = (k0 + i) % 2, wear = 0.8 + R() * 0.3, o = { color: red ? 0xd81f2a : 0xe8e4dc, bright: (red ? 0.6 : 0.4) * wear, shade: 0.3, uv: F.gloss };
        const P = (lat, s, y) => { const [x, z] = p.w(side * (lat + eAt(s)), s); return [x, y, z]; };
        quad(city, [P(-0.13, a, 0.19), P(-0.13, b, 0.19), P(0.13, b, 0.19), P(0.13, a, 0.19)], o);
        const hh = p.at((a + b) / 2, _o).h;
        quad(city, [P(-0.13, a, 0), P(-0.13, b, 0), P(-0.13, b, 0.19), P(-0.13, a, 0.19)], o, [-side * Math.cos(hh), -side * Math.sin(hh)]);
      }
      // the shop fronts: one smooth wall of short boxes (low friction, so a glancing hit slides along). Open where another road comes in.
      const nw = Math.ceil(len / (6 * fine)), dw = len / nw, K = 12;
      for (let i = 0; i < nw; i++) {
        const a = c.s0 + i * dw;
        wl = p.wallAt(a + dw / 2);
        // trimmed to the part that is not across another road's mouth (sampled every ~0.5 m)
        for (let k = 0, run = -1; k <= K + 1; k++) {
          const shut = k <= K && !other(p, side * (wl + 0.15), a + (dw * k) / K);
          if (shut && run < 0) run = k;
          if (!shut && run >= 0) {
            const s0 = a + (dw * run) / K, s1 = a + (dw * (k - 1)) / K, m = (s0 + s1) / 2; run = -1;
            const [x, z] = p.w(side * (wl + 1.5), m), kk = 1 - side * p.curv(m) * (wl + 1.5);
            c.statics.push({ shape: 'box', x, z, hx: 1.5, hy: 6, hz: ((s1 - s0) / 2) * Math.max(0.4, kk) + 0.3, yaw: -p.at(m, _o).h, friction: 0.12, restitution: 0.15 });
          }
        }
      }
    }
    // dead ends: a wall across the road (the buildings that close the street stand on it)
    e = p.halfAt((c.s0 + c.s1) / 2); wl = e + SW;
    for (const [cap, s] of [[p.capStart, -1.2], [p.capEnd, p.len + 1.2]]) {
      if (!cap || chunkAt(p, s) !== c) continue;
      const [x, z] = p.w(0, s);
      c.statics.push({ shape: 'box', x, z, hx: wl + 3, hy: 6, hz: 1, yaw: -p.at(s, _o).h, friction: 0.2 });
    }
    // ---- road paint ----
    const lineCol = () => 0.26 + R() * 0.12; // worn paint, never pure white
    const dash = (lat, s, w, l, color, bright) => { frame(p, s); lines.add(G.plane, { p: [lat, 0.012, 0], r: FLAT, s: [w, l, 1], color, bright }); };
    if (D && D.paint && D.paint(ctx, p, c, R, dash, lineCol)) { /* the district painted this road itself */ }
    else if (p.kind === 'main') {
      for (let s = Math.ceil(c.s0 / 9) * 9; s < c.s1; s += 9) {
        if (zebras.some((zs) => Math.abs(s - zs) < 5)) continue;
        for (const x of [-3.5, 0, 3.5]) dash(x, s, 0.14, 3, 0xffffff, lineCol());
      }
      for (let s = Math.ceil(c.s0 / 4) * 4; s < c.s1; s += 4) for (const side of [-1, 1]) {
        if (other(p, side * 7.6, s, { road: true })) continue;
        dash(side * 6.55, s, 0.12, 4.05, side < 0 ? 0xffd23a : 0xffffff, side < 0 ? 0.3 : 0.26);
      }
    } else if (p.kind === 'cross') {
      for (let s = Math.ceil(c.s0 / 8) * 8; s < c.s1; s += 8) if (!other(p, 0, s, { road: true, margin: 2 })) dash(0, s, 0.13, 3, 0xffd23a, 0.26);
    } else if (p.kind === 'soi') {
      for (let s = Math.ceil(c.s0 / 4) * 4; s < c.s1; s += 4) if (!other(p, 0, s, { margin: 1 })) for (const side of [-1, 1]) dash(side * (e - 0.3), s, 0.1, 4.05, 0xffd23a, 0.2);
    }
    // road furniture decals: manhole covers, gutter grates
    if (p.kind !== 'ring') {
      for (let i = 0; i < len / 20; i++) { frame(p, c.s0 + R() * len); signs.add(G.plane, { p: [(R() * 2 - 1) * (e - 1.6), 0.014, 0], r: [-HALF_PI, 0, R() * 3], s: [0.8, 0.8, 1], uv: SD.manhole, bright: 0.5 }); }
      for (const side of [-1, 1]) for (let s = c.s0 + 6 + R() * 8; s < c.s1; s += 22) {
        if (other(p, side * (e + 0.5), s, { road: true, above: p.prio })) continue;
        frame(p, s); signs.add(G.plane, { p: [side * (e - 0.25), 0.014, 0], r: [-HALF_PI, 0, HALF_PI], s: [0.75, 0.38, 1], uv: SD.grate, bright: 0.6 });
      }
    }
    // wet road: puddles + long sheens (dimmed when the real reflection is on)
    for (let i = 0; i < len / 7; i++) {
      frame(p, c.s0 + R() * len);
      glowH((R() * 2 - 1) * (e - 0.7), 0, 1.2 + R() * 2.2, 2 + R() * 3.5, pick(R, [0x8a3aa8, 0xb0407a, 0x4a7ac0, 0xc07a40]), 0.07 + R() * 0.1, 'puddle');
    }
    frame(p, (c.s0 + c.s1) / 2); glowH(0, 0, e * 2.1, len * 1.2, 0x8a2a90, 0.14, 'dot'); // sky glow on wet asphalt
  };
  // zebra crossings on the main road: before every junction
  const zebras = track.zebras, twoWay = !!track.opp;
  for (const zs of zebras) job(main, zs, (R) => {
    const HR = main.halfAt(zs), ZE = HR - 1;
    frame(main, zs);
    for (let x = -ZE; x <= ZE + 0.01; x += 1) lines.add(G.plane, { p: [x, 0.012, 0], r: FLAT, s: [0.5, 3.6, 1], color: 0xffffff, bright: 0.32 + R() * 0.1 });
    if (twoWay) lines.add(G.plane, { p: [-ZE / 2 - 0.5, 0.012, 3.2], r: FLAT, s: [ZE, 0.4, 1], color: 0xffffff, bright: 0.32 }); // (each side has its own stop line)
    else lines.add(G.plane, { p: [0, 0.012, 3.2], r: FLAT, s: [ZE * 2 + 1, 0.4, 1], color: 0xffffff, bright: 0.32 });
    for (const [x, dz] of [[-HR - 0.6, 0.4], [HR + 0.7, 0.2]]) C.person('stand', x + Math.sign(x) * 0.9, dz, R, 0, x < 0 ? Math.PI : 0);
  });
  // lane arrows, and the chequered start / finish lines
  for (let s = track.sStart + 40; s < S_END - 30; s += 84) {
    if (junction(main, 0, s, 8) || zebras.some((zs) => Math.abs(main.wrapS(s) - zs) < 8) || (D && D.noArrows && D.noArrows(ctx, main.wrapS(s)))) continue;
    job(main, s, () => { frame(main, s); for (const x of main.lanes) if (!main.hr || Math.abs(x) < main.halfAt(s) - 0.8) signs.add(G.plane, { p: [x, 0.014, 0], r: FLAT, s: [0.9, 3.2, 1], uv: SD.arrow, bright: 0.34 }); });
  }
  const CQ = Math.round((main.halfRoad * 2 - 1) / 0.5);
  const chequer = (s) => job(main, s, () => {
    frame(main, s);
    for (let i = 0; i < CQ; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) lines.add(G.plane, { p: [-(main.halfRoad - 0.5) + i * 0.5 + 0.25, 0.012, j * 0.5 - 0.5], r: FLAT, s: [0.5, 0.5, 1], color: 0xffffff, bright: 0.42 });
  });
  chequer(track.sStart - 2.6); if (!LOOP) chequer(MK.finish);

  for (const c of chunks) c.jobs.push({ fn: groundwork(c.path, c), seed: 5000 + c.id * 31 });

  // ===========================================================================
  // 2. Shophouses (and the special buildings among them)
  // ===========================================================================
  const themeAt = (p, s) => (D ? D.themeAt(ctx, p, s) : p.kind === 'soi' ? 'seafood' : p.kind === 'ring' ? 'gold' : p.kind === 'cross' ? (p.name === 'ratchawong' ? 'modern' : p.name === 'mangkon' ? 'market' : 'mixed')
    : s < MK.soiTexas - 30 ? 'gold' : s < MK.plaengNam - 60 ? 'seafood' : s < MK.mangkon ? 'mixed' : s < MK.ratchawong ? 'modern' : 'market');
  const kindCount = {}; SHOPS.forEach((sh) => { kindCount[sh.kind] = (kindCount[sh.kind] || 0) + 1; });
  const recent = [];
  const nextShop = (R, theme) => { // weighted by the stretch's theme; never the same front twice within three lots
    const W = THEMES[theme] || D.themes[theme], w = SHOPS.map((sh, i) => (recent.includes(i) ? 0 : W[sh.kind] / kindCount[sh.kind]));
    let t = R() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < w.length - 1 && (t -= w[i]) > 0) i++;
    recent.push(i); if (recent.length > 3) recent.shift();
    return i;
  };
  // special buildings: { p, side, s, w, type, h }
  const specials = D ? D.specials(ctx) : [
    { p: main, side: -1, s: MK.soiTexas - 96, w: 15, type: 'modern', h: 46 },
    { p: main, side: 1, s: MK.plaengNam + 64, w: 10, type: 'shrine' },
    { p: main, side: -1, s: MK.mangkon - 52, w: 11, type: 'shrine' },
    { p: main, side: 1, s: MK.mangkon + 44, w: 17, type: 'modern', h: 38 },
    { p: main, side: -1, s: MK.ratchawong - 118, w: 15, type: 'modern', h: 50 },
    { p: main, side: 1, s: MK.ratchawong - 74, w: 19, type: 'hotel', h: 82 },
    { p: main, side: -1, s: MK.ratchawong + 46, w: 14, type: 'modern', h: 40 },
    { p: soi, side: 1, s: 318, w: 8, type: 'shrine' },
  ];
  const lotsReg = [];              // footprints of everything built, so streets that meet do not build into each other
  const lotSpans = new Map();      // path.index * 2 + (side > 0) -> [[s0, s1, depth]]: where a real front stands (signs hang there)
  let lotCount = 0;
  /** Try to fit a lot whose front runs from s0 to s1 on `side` of p. Returns the lot (deepest that fits) or null. */
  const fitLot = (p, side, s0, s1, grp, depths = [10, 6.5, 3.5, 1.4, 0.6]) => {
    const A = p.w(side * p.wallAt(s0), s0), B = p.w(side * p.wallAt(s1), s1), sm = (s0 + s1) / 2;
    const w = Math.hypot(B[0] - A[0], B[1] - A[1]); if (w < 1.2) return null;
    const H = Math.atan2(B[0] - A[0], -(B[1] - A[1])), c = Math.cos(H), sn = Math.sin(H), mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
    const hit = (ld, lz) => { const x = mx + side * ld * c - lz * sn, z = mz + side * ld * sn + lz * c; return track.inCorridor(x, z, { except: p, margin: 0.25 }) || (p.closed && !p.circle && track.selfCorridor(p, x, z, sm, 45, 0.25)); }; // (a loop comes back past itself)
    for (const lz of [-w * 0.46, 0, w * 0.46]) if (hit(0.3, lz)) return null;
    for (const depth of depths) {
      let bad = false;
      for (const ld of [depth * 0.5, depth - 0.15]) for (const lz of [-w * 0.46, 0, w * 0.46]) bad = bad || !!hit(ld, lz);
      const rect = { cx: mx + side * (depth / 2 + 0.05) * c, cz: mz + side * (depth / 2 + 0.05) * sn, c, s: sn, hd: depth / 2, hw: w / 2 - 0.06, grp, sm };
      if (!bad) for (const o of lotsReg) if ((o.grp !== grp || (LOOP && p === main && Math.abs(o.sm - sm) > 14)) && Math.abs(o.cx - rect.cx) + Math.abs(o.cz - rect.cz) < 60 && rectsOverlap(o, rect)) { bad = true; break; }
      if (!bad) return { p, side, s0, s1, w, depth, H, ox: mx - side * 10 * c, oz: mz - side * 10 * sn, rect };
    }
    return null;
  };
  const placeLots = (p, side) => {
    const R = rng(900 + p.index * 17 + (side > 0 ? 5 : 0)), grp = p.index * 2 + (side > 0 ? 1 : 0), spans = [];
    lotSpans.set(grp, spans);
    let s = 0, prevLot = null;
    const stretch = (s) => Math.max(0.3, 1 - side * p.curv(s) * p.wallAt(s)); // how much longer / shorter the shop line is than the centre line
    while (s < p.len - 0.5) {
      if (D && D.lotMask) { const m = D.lotMask(ctx, p, side, s); if (m > 0) { s += m; prevLot = null; continue; } } // (nothing is built here: a median, a square, a temple's ground)
      const sp = specials.find((q) => q.p === p && q.side === side && !q.done && s >= q.s - 2.5);
      const w = sp ? sp.w : 3.9 + R() * 0.9;
      let ds = Math.min(w / stretch(s + 2), p.len - s);
      let L = fitLot(p, side, s, s + ds, grp, sp ? [sp.depth || 10] : undefined);
      if (!L && !sp) { // a road comes in here: end the row exactly at its edge with a narrower lot if one fits
        let lo = 0, hi = ds;
        for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (fitLot(p, side, s, s + m, grp)) lo = m; else hi = m; }
        if (lo * stretch(s) >= 2.2) { ds = lo; L = fitLot(p, side, s, s + ds, grp); }
      }
      if (sp) sp.done = true;
      if (!L) { s += sp ? 0.01 : 0.6; continue; }
      lotsReg.push(L.rect);
      // stage 3: the ends of a row (a road comes in beside it) show their flank: buildLot carries the facade round the corner
      L.open0 = !prevLot || s - prevLot.s1 > 0.4; L.open1 = true;
      if (prevLot && !L.open0) prevLot.open1 = false;
      prevLot = L;
      L.h = 11.5 + R() * 4.5; L.special = sp || null; L.n = lotCount++;
      if (!sp) { L.si = nextShop(R, themeAt(p, s)); if (L.depth >= 3) spans.push([s, s + ds]); }
      job(p, (L.s0 + L.s1) / 2, sp ? (R2) => buildSpecial(L, R2) : D && D.buildLot ? (R2) => { if (!D.buildLot(ctx, L, R2)) buildLot(L, R2); } : (R2) => buildLot(L, R2));
      s += ds;
    }
  };
  /** The row of buildings that closes a dead end (facing back down the street). */
  const capLots = (p, atEnd) => {
    const s = atEnd ? p.len + 0.4 : -0.4, o = p.at(s, {}), h = o.h + (atEnd ? 0 : Math.PI), [ex, ez] = p.w(0, s);
    const c = Math.cos(h), sn = Math.sin(h), R = rng(700 + p.index * 3 + (atEnd ? 1 : 0)), n = Math.ceil((p.wall * 2 + 3) / 4.4), w = (p.wall * 2 + 3) / n;
    for (let i = 0; i < n; i++) {
      const lat = -p.wall - 1.5 + (i + 0.5) * w;
      // street space for this lot: +x = the way the street was going, the front at x = +10 facing back
      const mx = ex + c * lat, mz = ez + sn * lat, H = h - HALF_PI;
      const L = { p, side: 1, w, depth: 10, H, ox: mx - 10 * Math.cos(H), oz: mz - 10 * Math.sin(H), h: 12 + R() * 5, si: nextShop(R, themeAt(p, p.len / 2)), n: lotCount++, cap: true };
      lotsReg.push({ cx: mx + 5 * Math.cos(H), cz: mz + 5 * Math.sin(H), c: Math.cos(H), s: Math.sin(H), hd: 5, hw: w / 2, grp: -1 - p.index });
      job(p, atEnd ? p.len : 0, D && D.buildLot ? (R2) => { if (!D.buildLot(ctx, L, R2)) buildLot(L, R2); } : (R2) => buildLot(L, R2));
    }
    // red and white barriers + a sign: this way is closed
    job(p, atEnd ? p.len : 0, (R2) => {
      frameAt(...p.w(0, atEnd ? p.len - 15 : 15), h);
      for (let x = -p.halfRoad + 1; x <= p.halfRoad - 0.99; x += 2.1) {
        const red = Math.round(x / 2.1) % 2 === 0;
        props.add(rbox(1.9, 0.8, 0.5, 0.12, 2), { p: [x, 0.42, 0], color: red ? 0xd82028 : 0xeeeae2, bright: 0.7, uv: S.plastic });
        props.add(rbox(1.5, 0.16, 0.42, 0.06, 1), { p: [x, 0.9, 0], color: red ? 0xd82028 : 0xeeeae2, bright: 0.7, uv: S.plastic });
        C.ob({ shape: 'box', x, z: 0, hx: 0.96, hy: 0.5, hz: 0.27 });
      }
      for (const x of [-2.2, 2.2]) { props.add(G.box, { p: [x, 0.9, -1.0], s: [0.06, 1.8, 0.06], color: 0x50545c }); }
      props.add(G.box, { p: [0, 1.75, -1.0], s: [4.8, 1.0, 0.08], color: 0x15131c });
      signs.add(G.plane, { p: [0, 1.75, -0.94], s: [4.6, 0.9, 1], uv: SD.closed, bright: 1.25 });
      for (const x of [-2.3, 2.3]) { props.add(G.sph8, { p: [x, 2.4, -1.0], s: 0.11, color: 0xffa020, bright: 5, shade: 0 }); glowV(x, 2.4, -0.9, 1.6, 1.6, 0xff9020, 0.5); }
      void R2;
    });
  };

  /** One shophouse, in its own frame: the front is at x = side * 10, the lot runs from z = +w/2 to -w/2 (stage 0 art). */
  function buildLot(L, R) {
    frameAt(L.ox, L.oz, L.H);
    const side = L.side, w = L.w, depth = L.depth, zc = 0, z = w / 2, shallow = depth < 3;
    const h = shallow ? Math.min(L.h, 12.5) : L.h, si = L.si, shop = SHOPS[si], r = F.rects[si];
    const face = [0, -side * HALF_PI, 0];
    // front: the facade picture from the atlas, cut round the shop mouth (upper floors, two tiled piers, the step)
    const U0 = 34 / 512, U1 = 478 / 512, VT = 782 / 1024, VB = 1008 / 1024, DP = 1.5;
    const oTop = h * (1 - VT), oBot = h * (1 - VB), ow = w * (U1 - U0), oh = oTop - oBot;
    const piece = (ua, ub, va, vb) => city.add(G.plane, {
      p: [side * 10, h * (1 - (va + vb) / 2), zc + side * w * ((ua + ub) / 2 - 0.5)], r: face, s: [(ub - ua) * w, (vb - va) * h, 1],
      uv: [r[0] + (r[2] - r[0]) * ua, r[3] - (r[3] - r[1]) * vb, r[0] + (r[2] - r[0]) * ub, r[3] - (r[3] - r[1]) * va], bright: 1.0, shade: 0,
    });
    piece(0, 1, 0, VT); piece(0, U0, VT, 1); piece(U1, 1, VT, 1); piece(U0, U1, VB, 1);
    const lit = shop.lit && !shallow;
    // body: sides + roof, plain dark wall (it starts behind the shop, and comes forward above it)
    if (lit) {
      city.add(G.box, { p: [side * (10.02 + DP + (depth - DP) / 2), h / 2, zc], s: [depth - DP, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
      city.add(G.box, { p: [side * (10.02 + DP / 2), (oTop + h) / 2, zc], s: [DP, h - oTop, w], uv: F.wall, bright: 0.4, shade: 0.5 });
    } else city.add(G.box, { p: [side * (10.02 + depth / 2), h / 2, zc], s: [depth, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
    // --- the shop itself: a real recess 1.5 m deep, textured from the shop atlas ---------------
    const kind = si === 9 ? 'diner' : shop.kind, sm = { y0: oBot, y1: oTop, ow, kind: lit ? kind : 'closed' };
    if (lit) {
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
      const sh = 0.22 + R() * 0.62, su = S.shutters[L.n % 2];
      shopB.add(G.plane, { p: [side * 10.05, oTop - sh / 2, zc], r: face, s: [ow, sh, 1], uv: [su[0], su[3] - (su[3] - su[1]) * Math.min(1, sh / 2.6), su[2], su[3]], bright: 0.62, shade: 0 });
      shopB.add(G.box, { p: [side * 10.05, oTop - sh, zc], s: [0.07, 0.07, ow], uv: S.steel, bright: 0.6 });
    } else {
      shopB.add(G.plane, { p: [side * 10.05, (oTop + oBot) / 2, zc], r: face, s: [ow, oh, 1], uv: S.shutters[L.n % 2], bright: 0.46, shade: 0 });
      shopB.add(G.box, { p: [side * 10.04, oBot + 0.03, zc], s: [0.1, 0.06, ow], uv: S.steel, bright: 0.4 });
    }
    for (const sz of [-1, 1]) shopB.add(G.box, { p: [side * 10.04, (oTop + oBot) / 2, zc + sz * (ow / 2 - 0.02)], s: [0.09, oh, 0.05], uv: S.steel, bright: 0.45 });
    // --- stage 3: an end-of-row flank is not a blank dark wall: upper floors from the facade picture, a shutter below ----
    for (const [open, sz] of [[L.open0, 1], [L.open1, -1]]) {
      if (!open || L.cap) continue;
      const n = Math.max(1, Math.round(depth / w)), dw = depth / n, ub = Math.min(1, dw / w), rot = [0, sz > 0 ? 0 : Math.PI, 0];
      for (let i = 0; i < n; i++) {
        const cx = side * (10.05 + dw * (i + 0.5));
        city.add(G.plane, { p: [cx, (oTop + h) / 2, sz * (z + 0.05)], r: rot, s: [dw, h - oTop, 1], uv: [r[0], r[3] - (r[3] - r[1]) * VT, r[0] + (r[2] - r[0]) * ub, r[3]], bright: 0.82, shade: 0 });
        if (dw > 1.6) {
          shopB.add(G.plane, { p: [cx, oTop / 2 + 0.05, sz * (z + 0.05)], r: rot, s: [dw - 0.5, oTop - 0.3, 1], uv: S.shutters[(L.n + i) % 2], bright: 0.44, shade: 0 });
          city.add(G.box, { p: [cx, oTop + 0.02, sz * (z + 0.07)], s: [dw, 0.2, 0.12], uv: F.wall, bright: 0.66, shade: 0.4 });
        }
      }
    }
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
      detail.add(G.box, { p: [side * 9.78, ay, az], s: [0.36, 0.56, 0.84], color: 0xb9bdb8, bright: 0.42, uv: F.metal });
      detail.add(G.cyl6, { p: [side * 9.595, ay, az - 0.12], r: [0, 0, HALF_PI], s: [0.21, 0.02, 0.21], color: 0x1a1c20, bright: 0.7 });
      detail.add(G.box, { p: [side * 9.8, ay - 0.33, az], s: [0.42, 0.05, 0.7], color: 0x15131c });
      detail.add(G.box, { p: [side * 9.96, ay - 1.2, az + 0.3], s: [0.03, 1.8, 0.03], color: 0x9a9a98, bright: 0.4 });
    }
    // an occasional iron balcony with plants / laundry
    if (R() < 0.3) {
      const fy = h * (1 - 478 / 1024) + 0.05;
      detail.add(G.box, { p: [side * 9.6, fy, zc], s: [0.8, 0.08, w * 0.8], uv: F.wall, bright: 0.6 });
      for (const ry of [0.35, 0.7, 1.0]) detail.add(G.box, { p: [side * 9.22, fy + ry, zc], s: [0.035, 0.035, w * 0.8], color: 0x0c0c10 });
      for (let pz = -w * 0.4; pz <= w * 0.4 + 0.01; pz += w * 0.8 / 4) detail.add(G.box, { p: [side * 9.22, fy + 0.5, zc + pz], s: [0.03, 1.0, 0.03], color: 0x0c0c10 });
      for (let pI = 0; pI < 3; pI++) {
        const pz = zc + (R() - 0.5) * w * 0.6;
        detail.add(G.cyl6, { p: [side * 9.4, fy + 0.2, pz], s: [0.14, 0.3, 0.14], taper: [1.25, 1.25], color: 0x8a4a2a, bright: 0.5 });
        detail.add(G.sph8, { p: [side * 9.4, fy + 0.6, pz], s: [0.28, 0.34, 0.28], color: pick(R, [0x1f6a38, 0x2a8a48, 0x3a7a30]), bright: 0.5 });
      }
    }
    // rooftop clutter
    if (!shallow) {
      const back = Math.min(3, depth - 3.5);
      if (R() < 0.45) { // water tank on a stand
        const tx = side * (11.5 + R() * back);
        detail.add(G.cyl, { p: [tx, h + 1.45, zc], s: [0.65, 1.3, 0.65], color: 0x3a4050, bright: 0.7, uv: F.metal });
        detail.add(G.cone, { p: [tx, h + 2.2, zc], s: [0.65, 0.2, 0.65], color: 0x3a4050, bright: 0.8, uv: F.gloss });
        detail.add(G.box, { p: [tx, h + 0.4, zc], s: [1.1, 0.8, 1.1], color: 0x17151f });
      }
      if (R() < 0.35) city.add(G.box, { p: [side * (12 + R() * Math.max(0, back - 1)), h + 1.1, zc], s: [2.4, 2.2, w * 0.7], uv: F.wall, bright: 0.5 });
      if (R() < 0.4) { // TV aerial
        detail.add(G.box, { p: [side * 10.6, h + 1.6, zc + 1], s: [0.05, 3.2, 0.05], color: 0x0c0c12 });
        for (const ay of [2.9, 2.5, 2.1]) detail.add(G.box, { p: [side * 10.6, h + ay, zc + 1], s: [0.04, 0.04, 1.3 - (2.9 - ay)], color: 0x0c0c12 });
      }
    }
    // canvas awning over the pavement, on a steel frame
    if (lit && R() < 0.45) {
      const ac = pick(R, [0x1f6a48, 0xb01a22, 0x1c4a9a, 0x8a7a5a, 0xd0a020]);
      const ay = Math.max(3.3, oTop + 0.5);
      shopB.add(G.box, { p: [side * 9.0, ay, zc], r: [0, 0, side * 0.22], s: [2.0, 0.05, w - 0.3], color: ac, bright: 0.62, uv: S.canvas });
      shopB.add(G.box, { p: [side * 8.03, ay - 0.3, zc], s: [0.03, 0.24, w - 0.3], color: ac, bright: 0.5, uv: S.canvas }); // valance
      for (const az of [-1, 1]) detail.add(G.rod, { ...seg([side * 9.95, ay - 0.6, zc + az * (w / 2 - 0.2)], [side * 8.06, ay - 0.2, zc + az * (w / 2 - 0.2)], 0.04), color: 0x2a2a30 });
    }
    if (w > 2.6) placeKit(pick(R, shopKits[sm.kind]), 0, 0, side < 0, Math.min(1.12, ow / KIT_W)); // the furniture in the shop mouth
    // shop light on the pavement and the kerb lane
    const light = lit ? KIND_LIGHT[shop.kind] : null;
    if (light) {
      glowH(side * 8.3, zc, 4.6, w + 1.5, light, 0.06, 'dot', 0.2);
      glowH(side * 5.2, zc + 1, 5, w + 4, light, 0.14);
    }
  }

  function buildSpecial(L, R) {
    frameAt(L.ox, L.oz, L.H);
    const sp = L.special, side = L.side, w = L.w;
    if (sp.type === 'shrine') return buildShrine(L, R);
    if (sp.type !== 'modern' && sp.type !== 'hotel') return D.buildSpecial(ctx, L, R);
    // ---- a modern block / the hotel: glazed lobby under a canopy, a tower of lit windows, a crown and a roof sign ----
    const h = sp.h, hotel = sp.type === 'hotel', tint = hotel ? 0xffe2c0 : pick(R, [0xc8d8ff, 0xd0fff0, 0xffd8e8]);
    const face = [0, -side * HALF_PI, 0], PH = 6.4;
    city.add(G.box, { p: [side * 15.05, PH / 2, 0], s: [10, PH, w], color: 0x2a2630, bright: 0.7, uv: F.wall });         // podium
    shopB.add(G.plane, { p: [side * 9.98, 2.2, 0], r: face, s: [w - 1.6, 3.6, 1], uv: S.glass, color: hotel ? 0xffe0b0 : 0xd8f0ff, bright: 1.25, shade: 0 }); // lobby glazing
    for (let i = 0; i <= 4; i++) city.add(G.box, { p: [side * 9.95, 2.2, -w / 2 + 0.8 + (i * (w - 1.6)) / 4], s: [0.12, 3.7, 0.14], color: 0x15131c });
    city.add(rbox(3.2, 0.34, w - 0.6, 0.08, 1), { p: [side * 8.5, 4.4, 0], color: 0x1a1820, shade: 0.3, uv: F.metal });      // canopy
    city.add(G.box, { p: [side * 8.5, 4.2, 0], s: [2.6, 0.05, w - 1.6], color: 0xfff0d0, bright: 2.6, shade: 0 });
    glowH(side * 8.4, 0, 5, w + 2, 0xffe0b0, 0.1, 'dot', 0.2); glowH(side * 5, 1, 5, w + 5, 0xffe0b0, 0.16);
    towers.add(G.box, { p: [side * 15.05, PH + (h - PH) / 2, 0], s: [10, h - PH, w], color: tint, bright: 1.0, uv: [0, 0, Math.max(1, Math.round(w / 6)), Math.max(1, Math.round((h - PH) / 9))] });
    const crown = hotel ? 0xff2e9a : pick(R, [0x2ff3ff, 0xffcf3a, 0xff2e9a]);
    city.add(G.box, { p: [side * 15.05, h + 0.9, 0], s: [10.2, 1.8, w + 0.2], color: crown, bright: 1.7, shade: 0 });
    city.add(G.box, { p: [side * 9.9, PH + 0.5, 0], s: [0.3, 1.0, w + 0.1], color: crown, bright: 1.5, shade: 0 });
    // the name over the door, facing the street; a tall blade sign on the corner for the hotel
    (hotel ? signs : signB).add(G.plane, { p: [side * 6.86, 4.98, 0], r: face, s: [hotel ? 5.6 : 4.2, hotel ? 1.6 : 1.2, 1], uv: hotel ? SD.hotel : pick(R, Hs).uv, bright: 1.3 });
    city.add(G.box, { p: [side * 6.95, 4.98, 0], s: [0.14, hotel ? 1.8 : 1.4, hotel ? 5.8 : 4.4], color: 0x100e16 });
    if (hotel) {
      // (stage 3: the blade reads downwards, a letter at a time, from both sides)
      for (const [zz, rr] of [[0.2, 0], [-0.2, Math.PI]]) SD.hotelLetters.forEach((L5, i) => signs.add(G.plane, { p: [side * 8.2, 16 + (2 - i) * 2.5, w / 2 - 1 + zz * 0.5], r: [0, rr, 0], s: [Math.min(2.5, 2.1 * L5.aspect), 2.1, 1], uv: L5.uv, bright: 1.35 }));
      for (const e of [-1, 1]) city.add(G.box, { p: [side * 8.2 + e * 1.38, 16, w / 2 - 1], s: [0.07, 13.2, 0.2], color: 0xff2e9a, bright: 1.5, shade: 0 });
      city.add(G.box, { p: [side * 8.2, 16, w / 2 - 1], s: [2.9, 13.4, 0.16], color: 0x100e16 });
      city.add(G.box, { p: [side * 9.5, 21, w / 2 - 1], s: [1.2, 0.12, 0.12], color: 0x15131c }); city.add(G.box, { p: [side * 9.5, 11, w / 2 - 1], s: [1.2, 0.12, 0.12], color: 0x15131c });
      glowV(side * 8.2, 16, w / 2 - 0.7, 8, 17, 0xff2e9a, 0.16); glowH(side * 5.5, w / 2 + 6, 4, 22, 0xff2e9a, 0.5);
    }
    void w;
  }

  /** A Chinese shrine set back from the pavement: swept gold roof on red columns, lanterns, an incense urn, candles. */
  function buildShrine(L, R) {
    // its own frame: x along the street, +z out towards the road (so the gate's roof builder can be used as it is)
    const c0 = Math.cos(L.H), s0 = Math.sin(L.H), fx = L.ox + L.side * 10 * c0, fz = L.oz + L.side * 10 * s0;
    frameAt(fx, fz, L.H + (L.side > 0 ? HALF_PI : -HALF_PI));
    const w = L.w, RED = 0xc4161e, GOLDC = 0xf2b422, TEAL = 0x1f8a78, up = { shade: 0.35 };
    city.add(G.box, { p: [0, 0.2, -3.4], s: [w, 0.4, 6.8], color: 0x9a948c, bright: 0.8 });                                  // stone platform
    city.add(G.box, { p: [0, 3.2, -6.6], s: [w, 6.0, 0.5], color: RED, bright: 0.95, ...up });                               // back wall
    for (const s of [-1, 1]) city.add(G.box, { p: [s * (w / 2 - 0.2), 3.2, -3.6], s: [0.4, 6.0, 6.2], color: RED, bright: 0.8, ...up });
    city.add(G.box, { p: [0, 3.3, -6.3], s: [3.0, 3.6, 0.1], color: 0x180608 });                                              // altar niche
    city.add(rbox(2.2, 1.0, 0.8, 0.06, 1), { p: [0, 1.0, -5.7], color: RED, bright: 1.2, ...up });
    city.add(rbox(1.0, 1.5, 0.5, 0.2, 2), { p: [0, 2.3, -5.8], color: GOLDC, bright: 1.9, shade: 0.3 });                     // the gilded figure
    city.add(G.sph, { p: [0, 3.25, -5.8], s: [0.3, 0.34, 0.3], color: GOLDC, bright: 1.9, shade: 0.3 });
    for (let i = -4; i <= 4; i++) city.add(G.box, { p: [i * 0.22, 1.62, -5.4], s: [0.05, 0.22, 0.05], color: 0xffd080, bright: 4, shade: 0 }); // candles
    for (const s of [-1, 1]) for (const zz of [-0.5, -3.2]) {
      const x = s * (w / 2 - 0.9);
      city.add(G.cyl24, { p: [x, 2.9, zz], s: [0.24, 5.0, 0.24], color: RED, bright: 1.3, ...up });
      for (const ry of [0.6, 5.1]) city.add(G.ring, { p: [x, ry, zz], r: [HALF_PI, 0, 0], s: [0.26, 0.26, 1.4], color: GOLDC, bright: 1.7, ...up });
      if (zz > -1) C.ob({ shape: 'cyl', x, z: zz, r: 0.3, hh: 2.5 });
    }
    city.add(rbox(w - 0.6, 0.6, 0.5, 0.06, 1), { p: [0, 5.5, -0.5], color: TEAL, bright: 1.2, ...up });
    city.add(rbox(w - 0.4, 0.2, 0.6, 0.05, 1), { p: [0, 5.9, -0.5], color: GOLDC, bright: 1.6, ...up });
    city.add(rbox(3.2, 0.9, 0.16, 0.06, 1), { p: [0, 5.5, -0.2], color: 0x1a3a8a, bright: 1.3, ...up });                    // name board (gold on blue)
    city.add(rbox(2.6, 0.5, 0.1, 0.04, 1), { p: [0, 5.5, -0.1], color: GOLDC, bright: 1.9, shade: 0.15 });
    gateRoof(city, 0, 6.2, -3.3, w + 1.6, 8.2, 1.9, 1.1);
    for (let i = -2; i <= 2; i++) { // lanterns under the eave
      const x = i * (w - 2.4) / 4;
      city.add(lathe([[0.02, -0.3], [0.14, -0.27], [0.3, -0.1], [0.32, 0.03], [0.27, 0.17], [0.14, 0.27], [0.02, 0.3]], 10), { p: [x, 4.5, 0.1], color: 0xff2a18, bright: 2.4, shade: 0.25 });
      city.add(G.box, { p: [x, 5.0, 0.1], s: [0.03, 0.5, 0.03], color: 0x201010 });
      city.add(G.box, { p: [x, 4.0, 0.1], s: [0.04, 0.36, 0.04], color: 0xffc83a, bright: 1.3 });
    }
    // bronze incense urn out front, stone lions either side of the steps
    city.add(lathe([[0.2, 0], [0.26, 0.1], [0.2, 0.3], [0.46, 0.7], [0.5, 0.95], [0.44, 1.0], [0.001, 0.9]], 12), { p: [0, 0.16, 1.2], color: 0x8a6a2a, bright: 0.9, uv: F.gloss });
    C.ob({ shape: 'cyl', x: 0, z: 1.2, r: 0.5, hh: 0.55, y: 0.16 });
    for (let i = 0; i < 5; i++) city.add(G.box, { p: [(R() - 0.5) * 0.5, 1.32, 1.2 + (R() - 0.5) * 0.5], r: [(R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3], s: [0.02, 0.5, 0.02], color: 0xff5030, bright: 2.2, shade: 0 });
    for (const s of [-1, 1]) {
      city.add(rbox(0.7, 0.7, 0.9, 0.08, 1), { p: [s * 2.2, 0.75, 0.3], color: 0x9a948c, bright: 0.9 });
      city.add(G.sph, { p: [s * 2.2, 1.45, 0.3], s: [0.34, 0.42, 0.44], color: 0xb0aaa0, bright: 0.9 });
      city.add(G.sph8, { p: [s * 2.2, 1.95, 0.48], s: [0.26, 0.26, 0.26], color: 0xb0aaa0, bright: 0.9 });
    }
    // red glow spilling onto the pavement and the road
    frameAt(L.ox, L.oz, L.H);
    glowV(L.side * 9.6, 4.4, 0.4, w * 1.6, 6, 0xff3018, 0.22);
    glowH(L.side * 8.3, 0, 5, w + 2, 0xff5030, 0.1, 'dot', 0.2); glowH(L.side * 5.2, 1, 5, w + 5, 0xff4020, 0.2);
  }

  for (const p of track.paths) for (const side of sidesOf(p)) if (!(p.kind === 'ring')) placeLots(p, side);
  // the buildings round Odeon Circle; the sector on the far left is the wall of Wat Traimit instead
  const TEMPLE = { s0: 6.5, s1: 21.5, x: 0, z: 1e7 };
  if (ring) { // (placeLots with a gap for the temple)
    const p = ring, side = 1, R = rng(4242), grp = p.index * 2 + 1, spans = []; lotSpans.set(grp, spans);
    const k = 1 + p.wall / p.circle.r;
    for (let s = 0; s < p.len - 0.2;) {
      const ds = Math.min((3.9 + R() * 0.9) / k, p.len - s);
      const inTemple = s + ds > TEMPLE.s0 && s < TEMPLE.s1;
      const L = inTemple ? null : fitLot(p, side, s, s + ds, grp);
      if (L) { lotsReg.push(L.rect); L.h = 11.5 + R() * 3; L.n = lotCount++; L.si = nextShop(R, 'gold'); if (L.depth >= 3) spans.push([s, s + ds]); job(p, s + ds / 2, (R2) => buildLot(L, R2)); s += ds; } else s += inTemple ? ds : 0.25;
    }
  }
  for (const p of track.paths) { if (p.capStart) capLots(p, false); if (p.capEnd) capLots(p, true); }
  const hasFront = (p, side, s0) => { const s = p.closed && !p.circle ? p.wrapS(s0) : s0; return (lotSpans.get(p.index * 2 + (side > 0 ? 1 : 0)) || []).some(([a, b]) => s >= a + 0.3 && s <= b - 0.3); };
  ctx.hasFront = hasFront; ctx.lotsReg = lotsReg; ctx.fitLot = fitLot; ctx.buildLot = buildLot; ctx.nextShop = nextShop; ctx.gateRoof = gateRoof;

  // ===========================================================================
  // 3. Projecting neon signs (the Yaowarat look)
  // ===========================================================================
  // Light boxes with real depth, a raised neon tube round the face, brackets and stays. No real lights: each sign
  // fakes its light with a halo and a streak.
  const SG = D && D.signSet ? D.signSet(ctx) : null; // a district's own projecting signs: { V, H, batch } on its own atlas
  const V = SG ? SG.V : tex.sign.signs.filter((s) => s.vertical), Hs = SG ? SG.H : tex.sign.signs.filter((s) => !s.vertical), signB = SG ? SG.batch : signs;
  const addSign = (p, side, s, i, R, small) => {
    frame(p, s, side);
    const z = 0;
    const vertical = small ? true : (i + (side > 0 ? 1 : 0)) % 2 === 0 ? R() < 0.8 : R() < 0.2;
    const def = vertical ? V[(i * 3 + (side > 0 ? 5 : 0) + Math.floor(R() * 2)) % V.length] : Hs[(i * 5 + (side > 0 ? 3 : 0) + Math.floor(R() * 2)) % Hs.length];
    const sc = small ? 0.62 + R() * 0.2 : vertical ? 1.2 + R() * 0.55 : 1.0 + R() * 0.4;
    const w = def.w * sc, h = def.h * sc;
    const out = small ? 0.15 + R() * 0.5 : vertical ? 0.4 + R() * 3.0 : 0.3 + R() * 1.6; // gap from the facade
    const x = side * (10 - out - w / 2);
    const y = small ? 5.2 + R() * 2.2 : vertical ? 7 + R() * 3.4 : 5.8 + R() * 3.6;
    const D = small ? 0.22 : 0.34; // (the box's depth)
    // faces stand 2.5 cm proud of the box (plus polygonOffset on the sign material): no z-fighting, however far away
    signB.add(G.plane, { p: [x, y, z + 0.015], s: [w, h, 1], uv: def.uv, bright: def.solid ? 0.95 : 1.3 });
    signB.add(G.plane, { p: [x, y, z - D - 0.015], r: [0, Math.PI, 0], s: [w, h, 1], uv: def.uv, bright: def.solid ? 0.8 : 1.1 }); // back face
    // light-box body: dark painted sheet steel returns with a rim
    city.add(rbox(w + 0.12, h + 0.12, D - 0.02, 0.04, 2), { p: [x, y, z - D / 2], color: 0x2a2630, shade: 0.3, uv: F.metal });
    // raised neon tube round the face
    const tx = w / 2 + 0.03, ty = h / 2 + 0.03, tz = z + 0.06;
    const cn = [[x - tx, y - ty, tz], [x + tx, y - ty, tz], [x + tx, y + ty, tz], [x - tx, y + ty, tz]];
    for (let e = 0; e < 4; e++) city.limb(cn[e], cn[(e + 1) % 4], 0.036, 0.036, { color: def.glow, bright: 2.4, shade: 0, segs: 6 });
    // brackets back to the wall + diagonal stays + junction box
    for (const by of [y + h * 0.36, y - h * 0.36]) {
      detail.add(G.box, { p: [side * (10 - (out + w * 0.5) / 2), by, z - D / 2], s: [out + w * 0.5, 0.08, 0.08], color: 0x15131c });
    }
    detail.add(G.rod, { ...seg([side * 10, y + h * 0.5 + 1.2, z - D / 2], [x, y + h * 0.5, z - D / 2], 0.03), color: 0x0a0a0e });
    detail.add(G.rod, { ...seg([side * 10, y, z - 1.6], [x + side * w * 0.3, y, z - D], 0.03), color: 0x0a0a0e });
    detail.add(G.box, { p: [side * 9.9, y - h * 0.36 - 0.25, z - D / 2], s: [0.16, 0.3, 0.22], color: 0x3a3a42, bright: 0.6 });
    glowV(x, y, z + 0.14, w * 2.2 + 1.5, h * 1.4 + 1.5, def.glow, 0.1);
    const mid = side * (10 - p.wallAt(s)); // the road's centre line in this frame
    glowH(mid + (x - mid) * 0.8, z + 7, w * 1.5 + 1.8, small ? 12 : 20, def.glow, small ? 0.4 : 0.6);
    if (!small) glowH(mid + (x - mid) * 0.55, z + 12, 1.6, 22, def.glow, 0.3);
  };
  for (const p of track.paths) {
    const small = p.kind === 'soi', step = small ? 10.5 : p.kind === 'cross' ? 16 : 13.4, R = rng(77 + p.index);
    for (const side of sidesOf(p)) {
      const k = p.kind === 'ring' ? 1 + p.wall / p.circle.r : 1;
      for (let i = 0, s = 4 + (side > 0 ? 6 : 0); s < p.len - 2; i++, s += (step + R() * 6) / k) {
        if (!hasFront(p, side, s) || (D && D.noSign && D.noSign(ctx, p, side, s))) continue;
        const ii = i, ss = s;
        job(p, s, (R2) => addSign(p, side, ss, ii, R2, small));
      }
    }
  }

  // ===========================================================================
  // 4. Strings of red lanterns across the street
  // ===========================================================================
  const lantern = lathe([[0.02, -0.26], [0.12, -0.24], [0.26, -0.1], [0.28, 0.02], [0.24, 0.14], [0.12, 0.24], [0.02, 0.26]], 10);
  const lanternString = (p, s, R) => {
    frame(p, s);
    const hs = p.wall, soiLane = p.kind === 'soi';
    const y0 = (soiLane ? 6.6 : 9.2) + R() * 0.8, sag = (soiLane ? 0.6 : 1.1) + R() * 0.5, N = soiLane ? 5 : 9, pts = [];
    for (let k = 0; k <= N + 1; k++) { const t = k / (N + 1); pts.push([-hs + 2 * hs * t, y0 - sag * 4 * t * (1 - t), Math.sin(t * 3.1) * 0.6]); }
    detail.add(tube(pts, 0.018, 4, false, 2), { color: 0x050408, shade: 0.1 });
    for (let k = 1; k <= N; k++) {
      const q = pts[k];
      city.add(lantern, { p: [q[0], q[1] - 0.34, q[2]], color: 0xff2a18, bright: 2.3, shade: 0.25 });
      detail.add(G.cyl6, { p: [q[0], q[1] - 0.07, q[2]], s: [0.09, 0.05, 0.09], color: 0xf2b422, bright: 1.2 });
      detail.add(G.cyl6, { p: [q[0], q[1] - 0.62, q[2]], s: [0.09, 0.05, 0.09], color: 0xf2b422, bright: 1.2 });
      detail.add(G.box, { p: [q[0], q[1] - 0.82, q[2]], s: [0.03, 0.34, 0.03], color: 0xffc83a, bright: 1.2 }); // tassel
    }
    glowV(0, y0 - sag - 0.3, 0.1, hs * 2.2, 3.2, 0xff3018, 0.16);
    glowH(0, 6, hs * 1.1, 14, 0xff3018, 0.2);
  };
  if (YW) for (const p of [main, soi, ...track.cross]) {
    const step = p.kind === 'soi' ? 21 : 34;
    for (let s = p.kind === 'main' ? track.sStart + 70 : 16; s < p.len - 12; s += step) {
      if (junction(p, 0, s, 4) || (p === main && Math.abs(s - MK.finish) < 14)) continue;
      const ss = s; job(p, s, (R) => lanternString(p, ss, R));
    }
  }

  // ===========================================================================
  // 5. Utility poles, cable bundles, transformers, sodium lamps
  // ===========================================================================
  /** pole at x = px (street space of `side`): an instanced kit; then the cables on to s2 (the next pole on this side, if there is one). */
  const addPole = (p, side, s, s2, i, R) => {
    frame(p, s, side);
    const K = p.kind === 'soi' ? 'soi' : p.kind === 'cross' ? 'cross' : 'main', slim = K === 'soi';
    const px = side * (10 - p.sidewalk + POLE[K].inset);
    placeKit(K === 'main' ? poleKits.main[i % 3 === 1 ? 2 : i % 2] : poleKits[K][0], 0, 0, side < 0);
    C.ob({ shape: 'cyl', x: px, z: 0, r: 0.2, hh: 3 });
    // cables to the next pole: power lines on the crossarms + a thick sagging telecom bundle. They follow the road.
    if (s2 === null) return;
    world();
    const lat0 = side * (p.wall - 10) + px, run = (cx, cy, sag, N, wob, rad, radial) => {
      const pts = [];
      for (let k = 0; k <= N; k++) { const t = k / N, sk = s + (s2 - s) * t, [wx, wz] = p.w((p.hr ? side * (p.wallAt(sk) - 10) + px : lat0) + cx + (wob ? Math.sin(t * 9 + wob) * 0.04 : 0), sk); pts.push([wx, cy - sag * 4 * t * (1 - t), wz]); }
      detail.add(tube(pts, rad, radial, false, 2), { color: 0x040306, shade: 0.15 });
    };
    for (const [cy, cx] of slim ? [[8.75, -0.3], [8.75, 0.3], [7.85, 0.3]] : [[8.75, -0.62], [8.75, -0.3], [8.75, 0.3], [8.75, 0.62], [7.85, -0.62], [7.85, 0.62], [6.95, -0.3], [6.95, 0.3]]) run(cx, cy, 0.3 + R() * 0.7, 4, 0, 0.022, 3);
    for (let c = 0; c < (slim ? 4 : 6); c++) run(-side * (0.2 + R() * 0.16), 6.3 - c * 0.07 + R() * 0.1, 0.7 + R() * 1.0, 5, c + 1, c < 2 ? 0.055 : 0.03, c < 2 ? 4 : 3); // the famous Bangkok spaghetti
  };
  for (const p of track.paths) {
    if (p.kind === 'ring') continue;
    for (const side of [-1, 1]) {
      const list = [], step = p.kind === 'soi' ? 26 : 20;
      for (let s = 6 + (side > 0 ? step * 0.45 : 0); s < p.len - 3; s += step) {
        if (junction(p, side * (p.halfAt(s) + 0.5), s, 1.2) || !hasFront(p, side, s) || (D && D.noPole && D.noPole(ctx, p, side, s))) continue;
        list.push(s);
      }
      list.forEach((s, i) => { const nx = list[i + 1], s2 = nx !== undefined && nx - s < 64 ? nx : null; job(p, s, (R) => addPole(p, side, s, s2, i, R)); });
    }
  }

  // ===========================================================================
  // 6. Street life: stalls, street furniture, people
  // ===========================================================================
  const furniture = (p, side, s, i, R) => {
    frame(p, s, side);
    const b = props, z = 0, k0 = side * (10 - p.sidewalk), x = k0 + side * 0.45;
    if (i % 4 === 0) { // parked scooters in a row
      C.ob({ shape: 'box', x, z: z - 0.75, hx: 0.42, hy: 0.62, hz: 1.2 });
      for (let k = 0; k < 3; k++) {
        const bz = z - k * 0.75, col = pick(R, [0xc01820, 0x1840a0, 0x202024, 0xe8e8e8]);
        const c0 = Math.cos(0.35 * side), s0 = Math.sin(0.35 * side);
        for (const wd of [-0.55, 0.55]) b.add(G.torus, { p: [x + s0 * wd, 0.42, bz + c0 * wd], r: [0, HALF_PI + 0.35 * side, 0], s: 0.26, color: 0x0a0a0c, shade: 0.2 });
        b.add(rbox(0.26, 0.3, 1.0, 0.1, 2), { p: [x, 0.74, bz], r: [0, 0.35 * side, 0], color: col, bright: 0.55, uv: S.gloss });
        b.add(rbox(0.28, 0.1, 0.62, 0.04, 1), { p: [x + s0 * 0.2, 0.95, bz + c0 * 0.2], r: [0, 0.35 * side, 0], color: 0x101014, bright: 0.8 });
        b.add(rbox(0.34, 0.46, 0.14, 0.05, 1), { p: [x - s0 * 0.42, 0.92, bz - c0 * 0.42], r: [0.2, 0.35 * side, 0], color: col, bright: 0.55, uv: S.gloss });
        b.add(G.box, { p: [x - s0 * 0.42, 1.2, bz - c0 * 0.42], r: [0, 0.35 * side, 0], s: [0.6, 0.03, 0.03], color: 0x30303a });
      }
    } else if (i % 4 === 1) { // green wheelie bin + bags
      C.prop({ type: 'bin', x: k0 + side * 0.8, y: PAVE_Y, z });
      b.add(G.sph8, { p: [k0 + side * 0.8, 0.4, z + 0.55], s: [0.26, 0.24, 0.26], color: 0x101014, bright: 0.9, uv: S.gloss });
    } else if (i % 4 === 2) { // big ceramic plant pot
      C.ob({ shape: 'cyl', x: k0 + side * 0.9, z, r: 0.34, hh: 0.4 });
      b.add(lathe([[0.2, 0], [0.3, 0.3], [0.34, 0.5], [0.3, 0.56], [0.001, 0.5]], 10), { p: [k0 + side * 0.9, 0.16, z], color: 0x3a5a8a, bright: 0.6, uv: S.gloss });
      for (let k = 0; k < 4; k++) b.add(G.sph8, { p: [k0 + side * 0.9 + (R() - 0.5) * 0.3, 0.95 + R() * 0.5, z + (R() - 0.5) * 0.3], s: [0.3, 0.34, 0.3], color: pick(R, [0x1f6a38, 0x2a8a48, 0x245a30]), bright: 0.45 });
    } else { // fire hydrant / bollards
      const hx = k0 + side * 0.4;
      [{ shape: 'cyl', x: hx, z, r: 0.13, hh: 0.4 }, { shape: 'cyl', x: hx, z: z - 1.4, r: 0.08, hh: 0.45 }, { shape: 'cyl', x: hx, z: z - 2.8, r: 0.08, hh: 0.45 }].forEach(C.ob);
      b.add(lathe([[0.12, 0], [0.1, 0.1], [0.09, 0.5], [0.11, 0.52], [0.08, 0.62], [0.001, 0.66]], 8), { p: [hx, 0.16, z], color: 0xc8201c, bright: 0.6, uv: S.gloss });
      for (const k of [1, 2]) b.add(G.cyl, { p: [hx, 0.5, z - k * 1.4], s: [0.07, 0.7, 0.07], color: k % 2 ? 0xe8e4dc : 0xd81f2a, bright: 0.5 });
    }
  };
  ctx.addSign = addSign; ctx.signs = { V, H: Hs, batch: signB };
  const clearOfRoads = (p, side, s, half = 5) => { const l = side * (p.halfAt(s) + 1.5); return !junction(p, l, s - half, 1.5) && !junction(p, l, s + half, 1.5) && !junction(p, l, s, 1.5); };
  { // the main road + the crossing roads
    const R = rng(31337);
    for (const p of [main, ...track.cross]) {
      const isMain = p === main;
      // stage 3: the stretch before Odeon Circle (the start line) is busy too: stalls on the pavements, knots of people
      if (isMain) for (let s = track.sStart - 34, i = 0; s < track.sStart + 12; i++, s += 9.5 + R() * 3) {
        const side = i % 2 ? 1 : -1, ss = s;
        if (!clearOfRoads(p, side, s - 2, 4) || !hasFront(p, side, s) || (D && D.noStall && D.noStall(ctx, p, side, p.wrapS(s)))) continue;
        job(p, s, (R2) => { frame(p, ss, side); addStall(C, placeKit, pick(R2, stallKits), side * 8.55, 0, R2, { onRoad: false }); });
        job(p, s, (R2) => { frame(p, ss + 4.5, -side); C.person(i % 3 ? 'stand' : 'walk', -side * 8.3, 0, R2, 0, side > 0 ? Math.PI : 0); });
      }
      // night-market stalls: on the pavements, some parked in the kerb lane. Thick on the seafood stretch.
      if (isMain) for (let s = track.sStart + 66, i = 0; s < S_END - 20; i++) {
        const th = themeAt(p, LOOP ? p.wrapS(s) : s), side = i % 2 ? 1 : -1, onRoad = i % 4 === 2, ss = s;
        if (clearOfRoads(p, side, s - 2, 4) && hasFront(p, side, s) && !(D && D.noStall && D.noStall(ctx, p, side, LOOP ? p.wrapS(s) : s))) job(p, s, (R2) => { frame(p, ss, side); addStall(C, placeKit, pick(R2, stallKits), side * (onRoad ? 10 - p.sidewalk - 0.75 : 8.55), 0, R2, { onRoad }); });
        s += (D ? D.stallGap(th) : th === 'seafood' ? 17 : th === 'modern' ? 40 : 27) + R() * 9;
      }
      // street furniture: bins, plant pots, parked motorbikes along the kerb
      for (let s = isMain ? track.sStart - 30 : 9, i = 0; s < p.len - 6; i++, s += 12.5 + R() * 5) {
        const side = i % 2 ? 1 : -1, ii = i, ss = s;
        if (clearOfRoads(p, side, s - 1.4, 2.2) && hasFront(p, side, s) && !(D && D.noStall && D.noStall(ctx, p, side, s, 'furniture'))) job(p, s, (R2) => furniture(p, side, ss, ii, R2));
      }
      // people: knots of bystanders and strollers on both pavements
      for (const side of [-1, 1]) for (let s = (isMain ? 20 : 12) + (side > 0 ? 9 : 0), i = 0; s < p.len - 8; i++, s += (isMain ? 19 : 26) + R() * 8) {
        const kind = i % 2 ? 'walk' : 'stand', ss = s, half = kind === 'walk' ? 12 : 5;
        if (!clearOfRoads(p, side, s, half) || !hasFront(p, side, s)) continue;
        if (D && D.noStall && D.noStall(ctx, p, side, s, 'people')) continue;
        if (isMain && YW && Math.abs(s - MK.gate) < 34) continue;
        job(p, s, (R2) => { frame(p, ss, side); C.person(kind, side * (10 - p.sidewalk / 2 - 0.1), 0, R2, 0, side > 0 ? 0 : Math.PI); });
      }
    }
  }

  // ---- stage 3: Odeon Circle is not an empty roundabout: stalls and knots of people on its pavement, all the way round ----
  if (ring) {
    const R = rng(6161), p = ring;
    for (let s = 2, i = 0; s < p.len - 4; i++, s += 6.5 + R() * 2.5) {
      const ss = s, ii = i;
      if (!clearOfRoads(p, 1, s - 2, 4) || !hasFront(p, 1, s)) continue;
      job(p, s, (R2) => {
        frame(p, ss, 1);
        if (ii % 3 === 0) addStall(C, placeKit, pick(R2, stallKits), 8.55, 0, R2, { onRoad: false, tables: [[8.4, -2.2]] });
        else if (ii % 3 === 1) C.person('stand', 8.4, 0, R2, 0, 0);
        else addTable(C, 8.3, 0, R2, PAVE_Y); // a table of diners
      });
    }
  }

  // ---- Soi Texas: seafood carts, plastic stools and folding tables right out into the lane -----------------------
  if (YW) {
    const R = rng(8088), p = soi;
    for (let s = 34, i = 0; s < p.len - 30; i++, s += 5.6 + R() * 2.2) {
      const side = i % 2 ? 1 : -1, ss = s, pinch = i % 7 === 5, cart = i % 5 === 2;
      if (junction(p, 0, s, 3)) continue;
      job(p, s, (R2) => {
        frame(p, ss);
        if (cart) { // a seafood cart against the shop fronts, its tables beside it
          const cx = side * (p.wall - 0.75);
          frameAt(...toW(cx, 0), p.at(ss, _o).h + side * HALF_PI);
          addStall(C, placeKit, pick(R2, stallKits), 0, 0, R2, { onRoad: false, tables: [] });
          frame(p, ss);
          // crushed-ice display of fish + stacked crates
          props.add(G.box, { p: [side * 3.1, 0.84, -1.9], r: [0, 0, side * 0.2], s: [0.72, 0.1, 1.05], uv: S.ice, bright: 1.05 });
          props.add(G.box, { p: [side * 3.15, 0.42, -1.9], s: [0.6, 0.6, 0.9], uv: S.plastic, color: 0x1c5a9a, bright: 0.7 });
          C.ob({ shape: 'box', x: side * 3.15, z: -1.9, hx: 0.36, hy: 0.45, hz: 0.5 });
        } else {
          addTable(C, side * (2.25 + R2() * 0.35), 0, R2, 0, (R2() - 0.5) * 0.5);
          if (pinch) addTable(C, -side * (0.7 + R2() * 0.5), 1.6, R2, 0, (R2() - 0.5) * 0.5); // one right out in the lane
          if (R2() < 0.35) { // stack of spare stools
            for (let k = 0; k < 4; k++) props.add(stoolGeo, { p: [side * 3.2, k * 0.09, 1.3], color: k % 2 ? 0xd0202a : 0x2060d0, bright: 0.75, uv: S.plastic });
          }
        }
        if (R2() < 0.3) C.prop({ type: 'bin', x: -side * 3.0, y: 0, z: 2.2 });
        if (R2() < 0.4) C.person('stand', -side * 4.0, 0, R2, 0, side > 0 ? Math.PI : 0);
        // a bare bulb on a wire over each table
        frame(p, ss);
        props.add(G.sph8, { p: [side * 2.3, 3.3, 0], s: 0.07, color: 0xfff2c8, bright: 6, shade: 0 });
        props.add(G.box, { p: [side * 3.5, 3.6, 0], r: [0, 0, side * 0.25], s: [2.5, 0.015, 0.015], color: 0x050408 });
        glowV(side * 2.3, 3.2, 0.2, 2.2, 2.2, 0xffd890, 0.3);
        glowH(side * 2.0, 0.5, 4.5, 4.5, 0xffd890, 0.12, 'dot', 0.05);
      });
    }
  }

  // ===========================================================================
  // 7. Landmarks
  // ===========================================================================
  if (D) D.dress(ctx);
  // the Chinatown Gate, in the middle of Odeon Circle (you race through it)
  if (YW) job(main, MK.gate, () => {
    frame(main, MK.gate);
    buildGate(city, signs, glowV, glowH, tex, 0);
    glowH(0, 40, 8, 90, 0xffb050, 0.3); // the gate, reflected down the road towards the start
    for (const s of [-1, 1]) [{ shape: 'box', x: s * 7.7, z: 0, hx: 1.0, hy: 1.5, hz: 1.0 }, { shape: 'box', x: s * 9.55, z: 0, hx: 0.58, hy: 1.5, hz: 0.58 }].forEach(C.ob);
  });
  // Wat Traimit (the Golden Buddha temple): white, gold-topped mondop behind a white wall on the circle
  const tm = YW ? ring.at((TEMPLE.s0 + TEMPLE.s1) / 2, {}) : { x: 0, z: 1e7, h: 0 }, tOut = [Math.cos(tm.h), Math.sin(tm.h)];
  if (YW) { TEMPLE.x = tm.x + tOut[0] * (ring.wall + 22); TEMPLE.z = tm.z + tOut[1] * (ring.wall + 22); }
  if (YW) job(ring, (TEMPLE.s0 + TEMPLE.s1) / 2, (R) => {
    // compound wall round the circle, with gold-capped posts
    const k = 1 + ring.wall / ring.circle.r, n = 9, ds = (TEMPLE.s1 - TEMPLE.s0) / n;
    for (let i = 0; i < n; i++) {
      const s = TEMPLE.s0 + (i + 0.5) * ds, w = ds * k + 0.1, gate = i === 4;
      frame(ring, s, 1);
      if (!gate) {
        city.add(G.box, { p: [10.3, 1.3, 0], s: [0.5, 2.6, w], color: 0xf4f0e6, bright: 0.8, shade: 0.3 });
        city.add(G.box, { p: [10.3, 2.7, 0], s: [0.7, 0.2, w], color: 0xf2b422, bright: 1.3, shade: 0.3 });
        city.add(G.box, { p: [10.02, 0.5, 0], s: [0.1, 0.6, w], color: 0xb0141c, bright: 0.9 });
      } else { // the entrance: red doors under a little gold roof, the temple's name over them
        city.add(G.box, { p: [10.4, 1.9, 0], s: [0.3, 3.8, w - 0.6], color: 0x8a1016, bright: 0.9, shade: 0.3 });
        city.add(G.box, { p: [10.2, 4.1, 0], s: [0.9, 0.5, w + 0.6], color: 0xf2b422, bright: 1.5, shade: 0.3 });
        signs.add(G.plane, { p: [9.7, 4.1, 0], r: [0, -HALF_PI, 0], s: [Math.min(w, 5.2), 1.2, 1], uv: SD.wat, bright: 1.3 });
        city.add(G.box, { p: [9.8, 4.1, 0], s: [0.12, 1.4, Math.min(w, 5.2) + 0.3], color: 0x7c0a10, bright: 1 });
      }
      for (const e of [-1, 1]) { city.add(G.box, { p: [10.3, 1.6, e * w / 2], s: [0.7, 3.2, 0.7], color: 0xf4f0e6, bright: 0.9, shade: 0.3 }); city.add(G.cone, { p: [10.3, 3.6, e * w / 2], s: [0.5, 0.9, 0.5], color: 0xf2b422, bright: 1.7, shade: 0.3 }); }
      glowH(8.3, 0, 4, w + 1, 0xfff0d0, 0.05, 'dot', 0.2);
    }
    // the mondop: three white marble tiers with red-and-gold swept roofs, and a gold spire
    frameAt(TEMPLE.x, TEMPLE.z, tm.h + HALF_PI); // +z faces the circle
    const WHITE = 0xf6f2e8, GOLDC = 0xf2b422, up = { shade: 0.4 };
    let y = 0;
    for (const [w, h, cols] of [[26, 9, 7], [19, 9, 5], [12.5, 8, 3]]) {
      city.add(G.box, { p: [0, y + 0.5, 0], s: [w + 3, 1.0, w + 3], color: WHITE, bright: 1.0, ...up });           // terrace
      city.add(G.box, { p: [0, y + 1.15, 0], s: [w + 3.2, 0.3, w + 3.2], color: GOLDC, bright: 1.5, ...up });
      city.add(G.box, { p: [0, y + 1.3 + h / 2, 0], s: [w - 2, h, w - 2], color: WHITE, bright: 1.05, ...up });      // the hall
      for (const e of [-1, 1]) for (let i = 0; i < cols; i++) { // columns along the front and the sides
        const t = (i / (cols - 1) - 0.5) * (w - 0.8);
        city.add(G.cyl, { p: [t, y + 1.3 + h / 2, e * (w / 2 - 0.4)], s: [0.42, h, 0.42], color: WHITE, bright: 1.15, ...up });
        city.add(G.cyl, { p: [e * (w / 2 - 0.4), y + 1.3 + h / 2, t], s: [0.42, h, 0.42], color: WHITE, bright: 1.15, ...up });
        city.add(G.box, { p: [t, y + 1.3 + h - 0.3, e * (w / 2 - 0.4)], s: [1.1, 0.5, 1.1], color: GOLDC, bright: 1.7, ...up });
      }
      for (let i = 0; i < cols - 1; i++) { // tall windows glowing warm between the columns
        const t = ((i + 0.5) / (cols - 1) - 0.5) * (w - 0.8);
        city.add(G.box, { p: [t, y + 1.3 + h * 0.48, w / 2 - 0.98], s: [1.5, h * 0.55, 0.1], color: 0xffd890, bright: 1.9, shade: 0 });
        city.add(G.box, { p: [t, y + 1.3 + h * 0.8, w / 2 - 0.95], s: [1.9, 0.3, 0.16], color: GOLDC, bright: 1.6, ...up });
      }
      gateRoof(city, 0, y + 1.3 + h, 0, w + 2.6, w + 2.6, 2.2, 1.3);
      y += 1.3 + h + 0.9;
    }
    // gold spire: lotus base, bell, rings, needle
    city.add(lathe([[3.4, 0], [3.6, 0.6], [2.6, 1.4], [2.9, 2.0], [2.0, 3.2], [1.5, 5.0], [1.55, 5.4], [1.0, 6.6], [0.9, 7.6], [0.5, 9.5], [0.42, 10.2], [0.16, 13.5], [0.02, 17]], 16), { p: [0, y + 1.6, 0], color: 0xffc83a, bright: 1.9, shade: 0.5 });
    for (const ry of [5.6, 7.9, 10.4]) city.add(G.ring, { p: [0, y + 1.6 + ry, 0], r: [HALF_PI, 0, 0], s: [1.7 - ry * 0.11, 1.7 - ry * 0.11, 1.6], color: 0xffe07a, bright: 2.2, ...up });
    // floodlights
    for (const s of [-1, 1]) city.add(rbox(0.7, 0.3, 0.5, 0.06, 1), { p: [s * 9, 0.4, 16.2], color: 0xfff0c0, bright: 4, shade: 0 });
    frameAt(TEMPLE.x, TEMPLE.z, main.at(track.sStart, _o).h); // halos face the start line
    glowV(0, 22, 8, 60, 52, 0xffe0a0, 0.22);
    glowV(0, y + 9, 3, 16, 26, 0xffd060, 0.3);
    void R;
  });
  // the finish: a steel gantry over the road with the banner, floodlights and a chequered line
  // (GX = where its legs stand: just behind the kerbs. Yaowarat: 8.3)
  const GX = main.halfRoad + 1.3, GXF = Math.floor(GX);
  job(main, MK.finish, () => {
    frame(main, MK.finish);
    for (const s of [-1, 1]) {
      for (const dz of [-0.35, 0.35]) city.add(G.box, { p: [s * GX, 4.5, dz], s: [0.16, 9, 0.16], color: 0x8a9098, bright: 0.8, uv: F.metal });
      for (let y = 0.8; y < 8.8; y += 1.2) city.add(G.rod, { ...seg([s * GX, y, -0.35], [s * GX, y + 1.2, 0.35], 0.07), color: 0x70767e });
      city.add(rbox(1.0, 0.5, 1.2, 0.06, 1), { p: [s * GX, 0.25, 0], color: 0xd8c020, bright: 0.7 });
      C.ob({ shape: 'box', x: s * GX, z: 0, hx: 0.5, hy: 2.5, hz: 0.6 });
    }
    for (const y of [7.0, 9.0]) for (const dz of [-0.35, 0.35]) city.add(G.box, { p: [0, y, dz], s: [GX * 2 + 0.2, 0.16, 0.16], color: 0x8a9098, bright: 0.8, uv: F.metal });
    for (let x = -GXF; x < GXF; x += 1.6) city.add(G.rod, { ...seg([x, 7.0, 0.35], [x + 1.6, 9.0, 0.35], 0.07), color: 0x70767e });
    city.add(G.box, { p: [0, 8.0, 0.2], s: [14.6, 2.0, 0.1], color: 0x100e16 });
    signs.add(G.plane, { p: [0, 8.0, 0.46], s: [8.6, 1.98, 1], uv: SD.finish, bright: 1.5 });
    signs.add(G.plane, { p: [0, 8.0, -0.06], r: [0, Math.PI, 0], s: [8.6, 1.98, 1], uv: SD.finish, bright: 1.0 });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) city.add(G.box, { p: [s * (4.75 + i * 0.5), 7.25 + j * 0.5, 0.27], s: [0.5, 0.5, 0.04], color: 0xf4f4f0, bright: 1.25, shade: 0 });
    for (let x = -6; x <= 6; x += 3) { city.add(rbox(0.5, 0.22, 0.3, 0.05, 1), { p: [x, 6.85, 0.3], color: 0xfff4e0, bright: 4.5, shade: 0 }); glowV(x, 6.8, 0.5, 2.4, 2.4, 0xfff0d0, 0.5); }
    glowV(0, 8, 0.6, 24, 6, 0xffe0a0, 0.2);
    glowH(0, 8, 13, 26, 0xfff0d0, 0.3); glowH(0, 2, 14, 10, 0xfff0d0, 0.12, 'dot');
  });
  // "SOI TEXAS" on the corner where Phadung Dao leaves
  if (YW) job(main, MK.soiTexas - 9, () => {
    frame(main, MK.soiTexas - 9);
    city.add(G.box, { p: [7.5, 3.4, 0], s: [0.14, 6.8, 0.14], color: 0x50545c, bright: 0.8 });
    C.ob({ shape: 'cyl', x: 7.5, z: 0, r: 0.1, hh: 3 });
    city.add(G.box, { p: [4.4, 5.9, 0], s: [6.6, 1.6, 0.14], color: 0x100e16 });
    signs.add(G.plane, { p: [4.4, 5.9, 0.09], s: [6.4, 1.4, 1], uv: SD.texas, bright: 1.4 });
    signs.add(G.plane, { p: [4.4, 5.9, -0.09], r: [0, Math.PI, 0], s: [6.4, 1.4, 1], uv: SD.texas, bright: 1.0 });
    glowV(4.4, 5.9, 0.2, 11, 3.6, 0xff2e9a, 0.18); glowH(4.0, 7, 6, 16, 0xff2e9a, 0.45);
  });

  // ===========================================================================
  // 8. Skyline: mid-rise blocks right behind the shophouses, then rows of towers with setbacks, crowns, spires and
  // rooftop signs (real geometry -> parallax as you drive), in front of the painted far skyline.
  // ===========================================================================
  {
    const R = rng(1888), b = towers, cb = city, SKY_H = D && D.skyline ? D.skyline.h : 1, SKY_OUT = main.wall - 10; // (a wider road: the rows stand that much further out)
    /** Is the footprint (half extents hx across, hz along a street heading h) clear of every road and of the temple? Sampled every ~4 m. */
    const free = (x, z, hx, hz, h) => {
      if ((x - TEMPLE.x) ** 2 + (z - TEMPLE.z) ** 2 < (Math.max(hx, hz) + 24) ** 2) return false;
      if (D && D.reserved && D.reserved(ctx, x, z, Math.max(hx, hz))) return false; // (a square, a monument's island, a temple's ground)
      const c = Math.cos(h), sn = Math.sin(h), nx = Math.ceil(hx / 2), nz = Math.ceil(hz / 2);
      for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) {
        const lx = (i / nx) * hx, lz = (j / nz) * hz;
        if (track.inCorridor(x + lx * c - lz * sn, z + lx * sn + lz * c, { margin: 2.5 })) return false;
      }
      return true;
    };
    const slab = (x, y0, z, w, d, h, bright, tint) => b.add(G.box, {
      p: [x, y0 + h / 2, z], s: [w, h, d], color: tint, bright,
      uv: [0, 0, Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 12))],
    });
    const add = (w, d, h, bright, style = Math.floor(R() * 4)) => { // at the frame's origin
      const tint = pick(R, [0xffffff, 0xffd8c0, 0xc8d8ff, 0xffc0e8, 0xd0fff0]), x = 0, z = 0;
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
    };
    for (const side of [-1, 1]) {
      // mid-rise apartment blocks just behind the shophouses, some with rooftop neon signs
      for (let s = 10, i = 0; s < main.len + (LOOP ? -8 : 20); s += 17 + R() * 14, i++) {
        const w = 11 + R() * 7, h = (20 + R() * 20) * SKY_H, lat = side * (main.wallAt(s) + 13 + R() * 5), [x, z] = main.w(lat, s), tint = pick(R, [0xffe0c8, 0xd0dcff, 0xffd0e8]), sign = i % 2 === 0, r0 = R(), def = Hs[Math.floor(R() * Hs.length)];
        if (!free(x, z, 5, w / 2, main.at(s, _o).h)) continue;
        const ss = s;
        job(main, s, () => {
          frame(main, ss);
          slab(lat, 0, 0, 10, w, h, 0.75, tint);
          if (sign) {
            const sw = 8.5, sh = 5, sx = lat - side * 2, sy = h + sh / 2 + 1.2;
            signB.add(G.plane, { p: [sx, sy, w / 2 - 1], s: [sw, sh, 1], uv: def.uv, bright: 1.25 });
            cb.add(G.box, { p: [sx, sy, w / 2 - 1.2], s: [sw + 0.4, sh + 0.4, 0.3], color: 0x08080c });
            for (const fx of [-3, 0, 3]) cb.add(G.box, { p: [sx + fx, h + 0.6, w / 2 - 1.4], s: [0.2, 1.4, 0.2], color: 0x101018 });
            glowV(sx, sy, w / 2 - 0.9, sw * 2, sh * 2, def.glow, 0.2);
          }
          void r0;
        });
      }
      // three rows of towers, further and taller
      for (const [dist, hMin, hVar, step] of [[44, 40, 60, 30], [78, 60, 90, 38], [120, 80, 130, 52]].slice(0, D && D.skyline && D.skyline.rows !== undefined ? D.skyline.rows : 3)) {
        for (let s = LOOP ? 0 : -40; s < main.len + (LOOP ? -step * 0.5 : 60); s += step * (0.7 + R() * 0.6)) {
          const lat = side * (dist + SKY_OUT + R() * 26), [x, z] = main.w(lat, s), w = 15 + R() * 14, d = 15 + R() * 14, h = (hMin + R() * hVar) * SKY_H, st = Math.floor(R() * 4), h0 = main.at(s, _o).h;
          if (!free(x, z, w / 2, d / 2, h0)) continue;
          job(main, s, () => { frameAt(x, z, h0); add(w, d, h, 1.0 + dist / 120, st); });
        }
      }
    }
    // the far cluster beyond Saphan Han, seen down the last straight
    const e = main.at(main.len, {}), ec = Math.cos(e.h), es = Math.sin(e.h);
    if (!LOOP) for (const [lx, lz, h, st] of [[-52, 200, 170, 1], [34, 240, 240, 2], [84, 180, 130, 3], [-110, 230, 190, 2], [130, 250, 160, 1], [-14, 320, 150, 0], [60, 360, 210, 1], [-80, 400, 260, 2], [0, 500, 300, 1]]) {
      const x = e.x + ec * lx + es * lz, z = e.z + es * lx - ec * lz, w = 24 + R() * 10;
      job(main, main.len, () => { frameAt(x, z, e.h); add(w, 24, h, 4, st); });
    }
  }

  // ===========================================================================
  // 9. Build it, a chunk at a time (the loading bar moves; the browser stays alive)
  // ===========================================================================
  const lit = { city: M.city, shop: M.shop }, basic = { city: M.cityBasic, shop: M.shopBasic };
  let useLit = true, tick = performance.now();
  for (let i = 0; i < chunks.length; i++) {
    const c = cur = chunks[i];
    for (const j of c.jobs) j.fn(rng(j.seed));
    c.jobs = null;
    world();
    const put = (b, mat, name, layer) => { const m = b.flush(mat, name + c.id); if (m) { m.layers.set(layer); m.userData.mat = mat === M.city ? 'city' : 'shop'; group.add(m); } return m; };
    c.meshes = { city: put(city, M.city, 'city', 0), detail: put(detail, M.city, 'detail', 1), shop: put(shopB, M.shop, 'shop', 0), props: put(props, M.shop, 'props', 1) };
    onProgress((i + 1) / chunks.length);
    if (performance.now() - tick > 45) { await nextTask(); tick = performance.now(); }
  }
  cur = null;
  const chunkMeshes = chunks.flatMap((c) => Object.values(c.meshes).filter(Boolean));
  // the district's own whole-route pieces (instanced pillars, a viaduct, a train ...): { objects, update(dt, camera), setQuality(lit) }
  const extra = D && D.finish ? D.finish(ctx) : null;
  if (extra) for (const m of extra.objects || []) group.add(m);

  const dyn = buildDynamicProps(dynItems, dynGeometry(S), M.shop);
  for (const m of dyn.meshes) { m.layers.set(1); group.add(m); }
  crowd.finish(); group.add(crowd.group);
  group.add(kits.finish(1).group, poleSet.finish(1).group);
  const whole = [signs.build(M.sign, 'signs'), lines.build(M.paintLines, 'roadPaint'), towers.build(M.tower, 'towers')];
  const glowMesh = glow.build(M.glow, 'cityGlow');
  const glowRoadMesh = glowRoad.build(M.glowRoad, 'roadStreaks');
  glowMesh.renderOrder = 2; glowRoadMesh.renderOrder = 2;
  whole.push(glowMesh, glowRoadMesh);
  for (const m of whole) { m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); }

  // the dark ground under everything (between and behind the buildings), and the painted far skyline, which follows the camera
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial({ color: 0x07060c }));
  ground.rotation.x = -HALF_PI; ground.position.set(0, -0.04, -650); ground.name = 'ground'; ground.layers.set(1); ground.frustumCulled = false;
  group.add(ground);
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(720, 720, 800, 40, 1, true), M.sky);
  sky.position.set(0, 400 - 30, -100);
  sky.renderOrder = -1; sky.frustumCulled = false; sky.name = 'sky';
  group.add(sky);

  const show = (m, on) => { if (m && m.visible !== on) m.visible = on; };
  const DR = D && D.draw ? { ...DRAW, ...D.draw } : DRAW; // (a district may draw less far: a compact loop has every chunk within reach)
  const _dir = new THREE.Vector3();
  return {
    group, road, chunks, crowd, kits, poleSet, sky, buildingCount: lotCount, temple: TEMPLE, extra,
    /** Leaving this track: everything out of the scene, the GPU buffers freed (the shared materials and atlases stay). */
    dispose() {
      scene.remove(group); road.dispose();
      const keep = new Set(Object.values(M));
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.isInstancedMesh || o.isBatchedMesh) o.dispose();
        if (o.material && !keep.has(o.material) && !o.material.userData.shared) o.material.dispose();
      });
      if (extra && extra.dispose) extra.dispose();
    },
    physics: { chunks, props: dynItems }, // per chunk: statics [...], props [indices into dynItems]
    dyn,                                  // instanced scatter props: dyn.sync(physicsProps)
    /** Per frame: draw only the chunks near the camera (the frustum test is three.js's own, from each mesh's bounding sphere). */
    update(camera, dt = 0, traffic = null) {
      const cx = camera.position.x, cz = camera.position.z;
      if (extra && extra.update) extra.update(dt, camera, traffic);
      let n = 0;
      for (const c of chunks) {
        const d = Math.hypot(c.x - cx, c.z - cz) - c.r, m = c.meshes;
        show(m.city, d < DR.city); show(m.shop, d < DR.shop); show(m.detail, d < DR.detail); show(m.props, d < DR.props);
        // the road only mirrors what is close: far chunks move to layer 1 (main camera only)
        const near = d < DR.reflect;
        if (c.near !== near) { c.near = near; for (const q of [m.city, m.shop]) if (q) q.layers.mask = (q.layers.mask & ~3) | (near ? 1 : 2); }
        if (d < DR.city) n++;
      }
      camera.getWorldDirection(_dir);
      const fl = Math.hypot(_dir.x, _dir.z) || 1;
      crowd.update(cx, cz, DR.crowd, _dir.x / fl, _dir.z / fl);
      kits.update(cx, cz, DR.props, _dir.x / fl, _dir.z / fl);
      poleSet.update(cx, cz, DR.detail + 30, _dir.x / fl, _dir.z / fl);
      sky.position.x = cx; sky.position.z = cz;
      return n;
    },
    /** lit = PBR city + real reflections (High / Ultra); otherwise the cheap unlit path. */
    setQuality({ lit: on, reflection, bufW, bufH }) {
      useLit = on;
      for (const m of chunkMeshes) m.material = (on ? lit : basic)[m.userData.mat];
      for (const m of dyn.meshes) m.material = on ? M.shop : M.shopBasic;
      kits.setMaterial(on ? M.shop : M.shopBasic); poleSet.setMaterial(on ? M.city : M.cityBasic);
      if (extra && extra.setQuality) extra.setQuality(on);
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

function buildGate(city, signs, glowV, glowH, tex, z = 0) {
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

/**
 * A night-market stall: the cart is an instanced kit (stallCart below), its colliders, tables and people are placed here.
 * C = { ob, prop, person } (city.js: placed through the current frame). o: { onRoad, tables: [[x, z], ...] }
 */
function addStall(C, placeKit, kit, x, z, R, o = {}) {
  const y0 = o.onRoad ? 0 : PAVE_Y; // stalls parked in the kerb lane stand on the road
  [{ shape: 'box', x, z: z - 0.04, hx: 0.98, hy: 0.92, hz: 0.56 }, { shape: 'cyl', x: x + 1.25, z: z - 0.1, r: 0.18, hh: 0.5 }, { shape: 'box', x: x + 0.9, z: z + 0.75, hx: 0.31, hy: 0.33, hz: 0.21 }].forEach(C.ob);
  placeKit(kit, x, z);
  // folding steel tables + plastic stools (they scatter: physics props), with whoever is eating at them
  for (const [tx, tz] of o.tables ?? [[x - 0.15, z - 2.3], [x + 0.1, z - 3.9]]) addTable(C, tx, tz, R, y0);
  C.person('vendor', x + 0.1, z - 0.8, R, y0 - PAVE_Y); // behind the cart
}

/** The cart itself, modelled at the origin: steel body, lit glass case, wok burner, gas bottle, umbrella, menu board, ice chest. */
function stallCart(b, glowV, glowH, R, F, variant = 0) {
  const x = 0, z = 0;
  const canopy = [0xd0202a, 0x1f5fd0, 0xe8b020, 0x1f8a48, 0xe85a9a][variant % 5];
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
}

/** A folding table with four stools and a few diners. */
function addTable(C, tx, tz, R, y0, yaw = 0) {
  C.prop({ type: 'table', x: tx, y: y0, z: tz, yaw });
  const c = Math.cos(yaw), s = Math.sin(yaw), k = R() < 0.5 ? 0 : 1;
  [[-0.66, 0], [0.66, 0], [0, 0.68], [0, -0.68]].forEach(([sx, sz], i) => {
    C.prop({ type: 'stool', x: tx + sx * c + sz * s, y: y0, z: tz - sx * s + sz * c, color: (i + k) % 2 ? 0xd0202a : 0x2060d0 });
  });
  C.person('tbl', tx, tz, R, y0, yaw);
}


/** A utility pole with its crossarms, insulators, splice box, coiled cable, sodium lamp and drop lines: modelled for the right-hand side of the street. */
function poleKit(b, glowV, glowH, o, transformer, R, F) {
  const SODIUM = 0xff9a3c, side = 1, z = 0, px = 10 - o.sidewalk + o.inset, reach = o.reach, mid = 10 - o.wall;
  b.add(lathe([[0.2, 0], [0.19, 0.6], [0.15, 4], [0.11, 9.3], [0.001, 9.32]], 10), { p: [px, 0, z], color: 0x55535c, bright: 0.6 }); // tapered concrete pole
  b.add(G.box, { p: [px, 1.0, z], s: [0.36, 0.5, 0.05], color: 0xe8e4dc, bright: 0.3 }); // old posters
  b.add(G.box, { p: [px + side * 0.01, 1.7, z + 0.17], s: [0.3, 0.42, 0.02], color: pick(R, [0xd8c060, 0x60a0d8, 0xd86060]), bright: 0.3 });
  for (const y of [8.6, 7.7, 6.8]) {
    b.add(G.box, { p: [px, y, z], s: [1.5, 0.09, 0.09], color: 0x1a1820 });
    for (const ix of [-0.62, -0.3, 0.3, 0.62]) b.add(G.cyl6, { p: [px + ix, y + 0.11, z], s: [0.045, 0.14, 0.045], color: 0x7a5a48, bright: 0.6 }); // insulators
  }
  // coiled spare cable + a fat telecom splice box hanging on the pole
  b.add(G.torus, { p: [px - side * 0.3, 6.2 + R(), z + 0.1], r: [0, HALF_PI, 0], s: 0.32 + R() * 0.15, color: 0x050408, shade: 0.2 });
  b.add(G.torus, { p: [px - side * 0.34, 5.6 + R() * 0.4, z - 0.1], r: [0.3, HALF_PI, 0], s: 0.24, color: 0x050408, shade: 0.2 });
  b.add(rbox(0.22, 0.3, 0.5, 0.05, 1), { p: [px - side * 0.2, 6.35, z - 0.9], color: 0x0c0c10, shade: 0.3 });
  if (transformer) { // transformer with cooling fins + fuse cut-outs
    b.add(G.cyl, { p: [px - side * 0.48, 7.1, z], s: [0.3, 0.85, 0.3], color: 0x5a5e66, bright: 0.6, uv: F.gloss });
    for (let f = 0; f < 6; f++) b.add(G.box, { p: [px - side * 0.48, 7.1, z], r: [0, (f / 6) * Math.PI, 0], s: [0.72, 0.6, 0.02], color: 0x4a4e56, bright: 0.6 });
    b.add(G.box, { p: [px - side * 0.2, 7.1, z], s: [0.5, 0.08, 0.08], color: 0x1a1820 });
    for (const iz of [-0.14, 0.14]) b.add(G.cyl6, { p: [px - side * 0.48, 7.66, z + iz], s: [0.05, 0.26, 0.05], color: 0x8a6a58, bright: 0.6 });
  }
  // sodium street lamp on a curved arm over the road
  const lx = px - side * reach;
  b.add(tube([[px, 8.3, z], [px - side * reach * 0.38, 9.25, z], [lx + side * 0.3, 9.45, z]], 0.045, 6), { color: 0x3a3840 });
  b.add(rbox(0.85, 0.16, 0.34, 0.07, 2), { p: [lx, 9.42, z], color: 0x30303a });
  b.add(rbox(0.6, 0.06, 0.24, 0.025, 1), { p: [lx, 9.33, z], color: SODIUM, bright: 3.2, shade: 0 });
  glowV(lx, 9.25, z + 0.05, 3.4, 3.4, SODIUM, 0.4);
  glowH(lx, z, o.slim ? 5 : 8, 10, SODIUM, 0.16, 'dot');
  glowH(mid + (lx - mid) * 0.85, z + 8, 2.2, 20, SODIUM, 0.4);
  // drop lines from the pole into the shophouses
  for (let c = 0; c < 2; c++) {
    const zb = z - 2 - R() * 5, yb = 5 + R() * 3;
    b.add(tube([[px, 6.6, z], [px + side * (10 - px) * 0.5, 5.9 + R() * 0.4, (z + zb) / 2], [side * 10, yb, zb]], 0.02, 3, false, 3), { color: 0x040306, shade: 0.15 });
  }
  // a couple of lines thrown across the street
  const span = 2 * (px - mid);
  for (let c = 0; c < 2; c++) {
    const y0 = 7.6 + c * 0.9, zb = z - 6 - R() * 8, sag = 0.5 + R() * 0.8, N = 6, pts = [];
    for (let k = 0; k <= N; k++) { const t = k / N; pts.push([px - side * span * t, y0 - sag * 4 * t * (1 - t), z + (zb - z) * t]); }
    b.add(tube(pts, 0.024, 3, false, 2), { color: 0x040306, shade: 0.15 });
  }
}
