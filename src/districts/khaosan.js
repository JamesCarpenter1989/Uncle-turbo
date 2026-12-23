// districts/khaosan.js — STAGE 6b: what makes the loop Khao San, Ratchadamnoen Klang and Democracy Monument. city.js builds
// the common street (ground, kerbs, the rows of lots, poles and cables, people, skyline) and calls in here for the rest:
//   lotMask / reserved      where NOTHING is built: the avenue's planted median, the monument's island, the Khok Wua square,
//                           the temple's ground (a lap track runs past itself: the right-hand side of half the lap is not a street)
//   buildLot                every building: this district paints its own (kstex.js). Three kinds: the backpacker strip's
//                           guesthouses over open fronts (ks), the avenue's uniform cream-and-ochre 1930s blocks (ratt), the plain
//                           old-town rows of the connecting streets (old)
//   signSet / paint         its own neon (hostels, massage, tattoo, roti: made-up names); the road's lines
//   dress                   the median (hedges, trees, ornate lamps, gilded frames with patterned panels, flags), Democracy
//                           Monument on its island, the square, the strip (carts, banners, lanterns, massage chairs, tuk-tuk
//                           ranks, backpackers), the temple behind its white wall, Soi Rambutan under its trees
//   finish                  the whole-route meshes on the district's atlas
// The atlas and its materials are made once, the first time the track is chosen, and kept.
import * as THREE from 'three';
import { Batch, G, rng, pick, seg, rbox, tube, lathe } from '../kit.js';
import { buildKsAtlas } from './kstex.js';

const HALF_PI = Math.PI / 2, FLAT = [-HALF_PI, 0, 0];
/** turned `a` about the vertical, then tipped `lean` about its own cross axis */
const yx = (a, lean) => new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, a, 0, 'YXZ'));
let ART = null; // { atlas, sign, fac, facBasic }

export async function createDistrict(renderer, tex, M) {
  if (!ART) {
    const atlas = buildKsAtlas(renderer.capabilities.getMaxAnisotropy());
    const sign = new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 });
    // the facades: "baked + sheen" like the city's own (materials.js), on this atlas
    const fac = new THREE.MeshStandardMaterial({ map: atlas.texture, vertexColors: true, roughness: 0.82, metalness: 0 });
    fac.envMapIntensity = 0.6;
    fac.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = diffuseColor.rgb;\n  diffuseColor.rgb *= 0.22;'); };
    fac.customProgramCacheKey = () => 'cityBaked';
    const facBasic = new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true });
    for (const m of [sign, fac, facBasic]) m.userData.shared = true;
    ART = { atlas, sign, fac, facBasic };
  }
  const A = ART.atlas, AD = A.decals;
  const NEON = [0xff2e9a, 0x2ff3ff, 0xffcf3a, 0x3dff8a, 0xff8a2a, 0xb06aff];
  const GF_KS = ['gfBar', 'gfGuest', 'gfMassage', 'gfClothes', 'gfBar', 'gfTattoo', 'gfMart', 'gfGuest'], GF_OLD = ['gfMart', 'gfGuest', 'gfClothes', 'gfTattoo', 'gfMassage'];
  const GF_LIGHT = { gfBar: 0xff5ac8, gfGuest: 0xffd890, gfMassage: 0xb8ffd0, gfClothes: 0xffe2b0, gfTattoo: 0xc89aff, gfMart: 0xe8f4ff };
  let dsigns = null, kfac = null, Z = null, K = null;

  const D = {
    themes: { any: { gold: 1, nest: 1, pharm: 1, tea: 1, noodle: 1, seafood: 1, mart: 1, closed: 1 } },
    themeAt: () => 'any',
    stallGap: () => 34,
    skyline: { h: 0.45, rows: 1 },
    // the loop is compact (every chunk is within reach of the camera) and its bright fronts are one whole-route mesh, so the
    // chunks' own meshes (the dark bodies, roofs, street clutter) are drawn less far than on the long straight roads
    draw: { city: 250, shop: 190, detail: 150, props: 170 }, // the old town is low: nothing tall behind the avenue

    begin(ctx) {
      const { track, main } = ctx, mk = track.marks, L = main.len, DM = track.desc.monument;
      dsigns = new Batch(); kfac = new Batch({ shade: 0 });
      const wrap = (s) => ((s % L) + L) % L, inS = (s, a, b) => { s = wrap(s); return a <= b ? s >= a && s <= b : s >= a || s <= b; };
      const xz = (e, n) => [-n, -e];
      Z = {
        wrap, inS, xz, mon: { x: DM.at[0], z: DM.at[1], r: DM.r },
        open: [wrap(mk.tanao + 38), wrap(mk.khokwua + 12)],        // the right-hand side is the square, the median, the island, the median again
        temple: [mk.templeA, mk.templeB],
        ratt: [wrap(mk.avenueIn - 22), wrap(mk.khokwua - 14)],
        ks: [mk.khaoIn - 6, mk.khaoOut + 6],
        medN: [wrap(mk.avenueIn + 4), mk.monIn - 10], medS: [mk.monOut + 10, mk.medianEnd],
        square: xz(-88, 12), templeAt: xz(-252, 10), chedi: xz(-271, 25),
      };
      Z.style = (p, s) => (p === main ? (inS(s, Z.ks[0], Z.ks[1]) ? 'ks' : inS(s, Z.ratt[0], Z.ratt[1]) ? 'ratt' : 'old') : p.name === 'ratchadamnoen-east' ? 'ratt' : 'old');
      ctx.extra.ks = Z;

      // ---- kits (instanced, on the shop atlas): a street tree, the avenue's ornate lamp, four carts, a parked tuk-tuk, massage chairs ----
      const S = ctx.S, kb = () => new Batch({ shade: 0.45, uv: S.grime, uvHot: S.white });
      const tree = (v) => ctx.makeKit(ctx.kits, kb(), (b, rec) => {
        const R = rng(4100 + v * 17), h = 4.6 + v * 0.8;
        b.add(G.cyl6, { p: [0, h / 2, 0], s: [0.2, h, 0.2], taper: [0.7, 0.7], color: 0x6a5038, bright: 0.9 });
        b.add(rbox(1.3, 0.34, 1.3, 0.06, 1), { p: [0, 0.2, 0], color: 0x8a8690, bright: 0.5 });
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + v, r = k < 5 ? 1.5 + R() * 0.5 : 0; b.add(G.sph8, { p: [Math.cos(a) * r, h + 0.5 + (k % 2) * 1.0 + (k === 5 ? 1.5 : 0), Math.sin(a) * r], s: [1.7 + R() * 0.5, 1.25 + R() * 0.4, 1.7 + R() * 0.5], colorAt: (x, y) => (y < -0.25 ? 0x6ad070 : y < 0.3 ? 0x3a9a4a : 0x226a34), bright: 0.95, shade: 0.4 }); }
        if (v === 2) for (let k = 0; k < 14; k++) { const a = k * 2.4, y = 1.2 + k * 0.26; b.add(G.sph8, { p: [Math.cos(a) * 0.24, y, Math.sin(a) * 0.24], s: 0.05, color: 0xfff0c0, bright: 5, shade: 0 }); } // fairy lights round the trunk
        rec.glowH(0, 0, 6, 6, v === 2 ? 0xffe0a0 : 0x6ad08a, 0.05, 'dot', 0.2);
      });
      const lamp = ctx.makeKit(ctx.kits, kb(), (b, rec) => {
        b.add(lathe([[0.34, 0], [0.36, 0.5], [0.24, 0.7], [0.16, 1.1], [0.11, 1.3], [0.1, 6.2], [0.16, 6.3], [0.1, 6.5], [0.001, 6.9]], 10), { p: [0, 0.16, 0], color: 0x24382e, bright: 0.8, uv: S.gloss });
        for (const y of [1.3, 3.4, 6.2]) b.add(G.cyl, { p: [0, y + 0.16, 0], s: [0.15, 0.12, 0.15], color: 0xe8b828, bright: 1.3, shade: 0.3 });
        b.add(G.sph8, { p: [0, 7.12, 0], s: [0.13, 0.2, 0.13], color: 0xe8b828, bright: 1.5, shade: 0.3 });
        for (const sz of [-1, 1]) {
          b.add(tube([[0, 5.9, 0], [0, 6.25, sz * 0.5], [0, 6.1, sz * 1.0], [0, 5.72, sz * 1.12]], 0.035, 5, false, 4), { color: 0xe8b828, bright: 1.2, shade: 0.3 });
          b.add(G.sph8, { p: [0, 5.42, sz * 1.12], s: [0.26, 0.3, 0.26], color: 0xfff0c8, bright: 4.2, shade: 0 });
          b.add(G.cone, { p: [0, 5.76, sz * 1.12], s: [0.2, 0.2, 0.2], color: 0x24382e, bright: 0.8 });
          rec.glowV(0, 5.42, sz * 1.12, 2.6, 2.6, 0xffe2a8, 0.42);
        }
        rec.glowH(0, 0, 9, 11, 0xffdca0, 0.13, 'dot');
      });
      /** A street cart, front towards -x (the road, on the right-hand side). v: 0 pad thai, 1 fruit shakes, 2 spring rolls, 3 scorpions on sticks */
      const cart = (v) => ctx.makeKit(ctx.kits, kb(), (b, rec) => {
        const body = [0xc8ccd0, 0xe8731a, 0x1f7a48, 0x2a2630][v], top = [0xb01a22, 0xf4f0e0, 0xd0a020, 0x8a2aa8][v];
        b.add(rbox(0.9, 0.7, 1.7, 0.04, 1), { p: [0, 0.7, 0], color: body, bright: 0.6, uv: S.steel });
        for (const [x, z] of [[-0.3, -0.7], [-0.3, 0.7]]) b.add(G.torus, { p: [x, 0.3, z], r: [0, HALF_PI, 0], s: 0.28, color: 0x0a0a0c, shade: 0.2 });
        b.add(G.box, { p: [0.36, 0.2, 0], s: [0.05, 0.4, 0.05], color: 0x30303a });
        for (const z of [-0.8, 0.8]) for (const x of [-0.4, 0.4]) b.add(G.box, { p: [x, 1.65, z], s: [0.04, 1.3, 0.04], color: 0x8a9098, bright: 0.8 });
        b.add(G.box, { p: [0, 2.32, 0], r: [0, 0, -0.08], s: [1.25, 0.05, 1.95], color: top, bright: 0.7, uv: S.canvas });       // the canopy
        b.add(G.box, { p: [-0.6, 2.2, 0], s: [0.03, 0.22, 1.95], color: top, bright: 0.6, uv: S.canvas });
        b.add(G.box, { p: [0, 2.22, 0], s: [0.05, 0.04, 1.4], color: 0xfff4e0, bright: 3.4, shade: 0 });                           // a strip light under it
        if (v === 0) { // a wok on a burner, noodles, a gas bottle
          b.add(lathe([[0.02, 0], [0.26, 0.05], [0.34, 0.14], [0.35, 0.16]], 10), { p: [-0.05, 1.06, -0.35], color: 0x1a1a1e, bright: 0.9, uv: S.steel });
          b.add(G.sph8, { p: [-0.05, 1.13, -0.35], s: [0.24, 0.07, 0.24], color: 0xe8a040, bright: 0.9 });
          b.add(G.box, { p: [0, 1.12, 0.4], s: [0.6, 0.14, 0.6], color: 0xf0f0e8, bright: 0.8 });
          b.add(G.cyl, { p: [0.7, 0.42, 0.5], s: [0.17, 0.52, 0.17], color: 0x2a8a4a, bright: 0.6, uv: S.gloss });
        } else if (v === 1) { // a blender, cups of cut fruit in rows
          b.add(G.cyl, { p: [0.1, 1.28, -0.55], s: [0.1, 0.42, 0.1], taper: [1.35, 1.35], color: 0xd0f0ff, bright: 0.9, uv: S.glass });
          b.add(G.box, { p: [0.1, 1.1, -0.55], s: [0.2, 0.14, 0.2], color: 0x202024 });
          for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.add(G.cyl6, { p: [-0.28 + j * 0.2, 1.14, -0.15 + i * 0.24], s: [0.07, 0.17, 0.07], taper: [1.2, 1.2], color: [0xff8a20, 0xff3a5a, 0xffd83a, 0x5ad04a][(i + j) % 4], bright: 1.1 });
        } else if (v === 2) { // a glass case of spring rolls and satay
          b.add(G.box, { p: [-0.1, 1.3, 0], s: [0.6, 0.5, 1.4], color: 0xdff0ff, bright: 0.7, uv: S.glass });
          for (let i = 0; i < 6; i++) b.add(G.cyl6, { p: [-0.1, 1.14, -0.55 + i * 0.22], r: [0, 0, HALF_PI], s: [0.045, 0.4, 0.045], color: 0xd89a3a, bright: 1.0 });
          b.add(G.box, { p: [-0.1, 1.56, 0], s: [0.64, 0.03, 1.44], color: 0x8a9098 });
        } else { // a tray of scorpions on sticks, under a lamp
          b.add(G.box, { p: [-0.1, 1.08, 0], r: [0, 0, 0.3], s: [0.7, 0.04, 1.3], color: 0xf0f0e8, bright: 0.9 });
          for (let i = 0; i < 9; i++) { const z = -0.52 + i * 0.13; b.add(G.box, { p: [-0.1, 1.2, z], r: [0, 0, 0.3], s: [0.5, 0.012, 0.012], color: 0xd8b070 }); b.add(G.sph8, { p: [-0.26, 1.16, z], s: [0.045, 0.025, 0.03], color: 0x1a0c08, bright: 1 }); b.add(G.box, { p: [-0.33, 1.15, z], r: [0, 0.4, 0.9], s: [0.07, 0.012, 0.012], color: 0x1a0c08 }); }
          b.add(G.sph8, { p: [-0.2, 1.9, 0], s: 0.08, color: 0xfff2c8, bright: 6, shade: 0 });
        }
        rec.glowV(-0.3, 1.7, 0.2, 2.6, 2.2, [0xffd890, 0xffc8a0, 0xfff0c0, 0xd8a0ff][v], 0.26);
        rec.glowH(-1.5, 0, 3.6, 4, [0xffd890, 0xffc8a0, 0xfff0c0, 0xd8a0ff][v], 0.12, 'dot', 0.05);
      });
      /** A tuk-tuk waiting at the rank, nose towards -z (the way the street runs). */
      const tuk = (v) => ctx.makeKit(ctx.kits, kb(), (b, rec) => {
        const col = [0x1a50c8, 0xd8201c, 0x16a04a][v], roof = [0xffd02a, 0xf0f0f0, 0xffd02a][v];
        b.add(rbox(1.32, 0.62, 1.9, 0.12, 2), { p: [0, 0.72, 0.45], color: col, bright: 0.6, uv: S.gloss });           // the passengers' tub
        b.add(rbox(0.8, 0.7, 0.9, 0.16, 2), { p: [0, 0.74, -0.95], taper: [0.7, 0.8], color: col, bright: 0.6, uv: S.gloss }); // the nose
        b.add(rbox(1.2, 0.22, 0.6, 0.08, 1), { p: [0, 1.12, 0.9], color: 0x7a1420, bright: 0.7 });                          // the bench
        b.add(rbox(0.5, 0.2, 0.4, 0.06, 1), { p: [0, 1.1, -0.2], color: 0x26262c, bright: 0.7 });
        b.add(rbox(1.42, 0.1, 2.7, 0.04, 1), { p: [0, 2.02, 0.1], color: roof, bright: 0.7, uv: S.canvas });
        for (const [x, z] of [[-0.62, -0.9], [0.62, -0.9], [-0.64, 1.3], [0.64, 1.3]]) b.add(G.box, { p: [x, 1.5, z], s: [0.045, 1.0, 0.045], color: 0xc8ccd0, bright: 0.8, uv: S.steel });
        b.add(G.torus, { p: [0, 0.27, -1.3], r: [0, HALF_PI, 0], s: 0.27, color: 0x0a0a0c, shade: 0.2 });
        for (const x of [-0.66, 0.66]) b.add(G.torus, { p: [x, 0.3, 0.85], r: [0, HALF_PI, 0], s: 0.3, color: 0x0a0a0c, shade: 0.2 });
        b.add(G.sph8, { p: [0, 1.0, -1.4], s: [0.13, 0.13, 0.06], color: 0xfff4d8, bright: 3.2, shade: 0 });
        b.add(G.box, { p: [0, 1.93, 0.1], s: [1.44, 0.03, 2.72], color: [0x3dff8a, 0xff5a8a, 0xffe14a][v], bright: 2.4, shade: 0 });   // LED strip round the roof
        for (const x of [-0.5, 0.5]) b.add(G.box, { p: [x, 0.86, 1.41], s: [0.2, 0.1, 0.04], color: 0xff2018, bright: 2.2, shade: 0 });
        rec.glowH(0, 0, 3.4, 4.6, [0x3dff8a, 0xff5a8a, 0xffe14a][v], 0.1, 'dot', 0.05);
      });
      const chairs = ctx.makeKit(ctx.kits, kb(), (b, rec) => { // three reclining chairs in a row along x, facing -z, with footstools
        for (let i = 0; i < 3; i++) {
          const x = -1.3 + i * 1.3;
          b.add(rbox(0.72, 0.3, 0.8, 0.1, 2), { p: [x, 0.5, 0], color: 0x7a4a2a, bright: 0.7 });
          b.add(rbox(0.72, 0.9, 0.24, 0.1, 2), { p: [x, 1.0, 0.44], r: [0.32, 0, 0], color: 0x7a4a2a, bright: 0.7 });
          b.add(rbox(0.6, 0.06, 0.3, 0.02, 1), { p: [x, 1.38, 0.52], r: [0.32, 0, 0], color: 0xf4f0e0, bright: 0.9 });
          for (const ax of [-0.4, 0.4]) b.add(rbox(0.1, 0.3, 0.7, 0.04, 1), { p: [x + ax, 0.72, 0.05], color: 0x5a3418, bright: 0.7 });
          b.add(rbox(0.5, 0.3, 0.4, 0.08, 1), { p: [x, 0.31, -0.85], color: 0x5a3418, bright: 0.7 });
        }
        rec.glowH(0, -0.4, 5, 3, 0xb8ffd0, 0.1, 'dot', 0.2);
      });
      K = { trees: [tree(0), tree(1), tree(2)], lamp, carts: [cart(0), cart(1), cart(2), cart(3)], tuks: [tuk(0), tuk(1), tuk(2)], chairs };
    },

    /** Nothing is built on the right of the avenue (the median, the island, the square), on the temple's ground or on its side of the soi. */
    lotMask(ctx, p, side, s) {
      if (p === ctx.main && side > 0 && (Z.inS(s, Z.open[0], Z.open[1]) || Z.inS(s, Z.temple[0], Z.temple[1]))) return 3;
      if (p.kind === 'soi' && side < 0) return 3;
      return 0;
    },
    /** The skyline keeps off the island, the square and the temple. */
    reserved(ctx, x, z, r) {
      const d = (q, rr) => (x - q[0]) ** 2 + (z - q[1]) ** 2 < (rr + r) ** 2;
      return d([Z.mon.x, Z.mon.z], 24) || d(Z.square, 20) || d(Z.templeAt, 36) || d(Z.chedi, 14);
    },
    noSign: (ctx, p, side, s) => Z.style(p, s) === 'ratt',
    noPole: (ctx, p, side, s) => Z.style(p, s) !== 'old',
    noStall: (ctx, p, side, s, what) => { const st = Z.style(p, s); return st === 'ks' || (st === 'ratt' && what !== 'people'); },
    noArrows: (ctx, s) => Z.inS(s, Z.ks[0] - 20, Z.ks[1] + 10),

    specials: () => [],
    buildSpecial() {},

    /** One building, in the lot's own frame (front at x = side * 10, the lot from z = +w/2 to -w/2). */
    buildLot(ctx, L, R) {
      const { B, F, S, glowV, glowH } = ctx, side = L.side, w = L.w, depth = L.depth, shallow = depth < 3, face = [0, -side * HALF_PI, 0];
      const sm = (L.s0 + L.s1) / 2, st = Z.style(L.p, sm);
      ctx.frameAt(L.ox, L.oz, L.H);
      /** the row's end: the upper facade carried round the corner */
      const flanks = (uv, tint, y0, h, bright) => {
        for (const [open, sz] of [[L.open0, 1], [L.open1, -1]]) {
          if (!open || depth < 1.2) continue;
          const n = Math.max(1, Math.round(depth / w)), dw = depth / n, ub = Math.min(1, dw / w);
          for (let i = 0; i < n; i++) kfac.add(G.plane, { p: [side * (10.05 + dw * (i + 0.5)), y0 + (h - y0) / 2, sz * (w / 2 + 0.05)], r: [0, sz > 0 ? 0 : Math.PI, 0], s: [dw, h - y0, 1], uv: [uv[0], uv[1] + (uv[3] - uv[1]) * (y0 > 0.1 ? 0.14 : 0), uv[0] + (uv[2] - uv[0]) * ub, uv[3]], color: tint, bright });
        }
      };
      if (st === 'ratt') { // ---- the avenue: one bay of a long, uniform block. Cream, then ochre, block by block. ----
        const h = shallow ? 9.5 : 12.6, ochre = Math.floor(sm / 44) % 2 === 0, tint = ochre ? 0xf2bc5a : 0xfff0cc, trim = 0xfff6e2;
        B.city.add(G.box, { p: [side * (10.02 + depth / 2), h / 2, 0], s: [depth, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
        kfac.add(G.plane, { p: [side * 10, h / 2, 0], r: face, s: [w, h, 1], uv: AD.ratt, color: tint, bright: 0.92 });
        B.city.add(G.box, { p: [side * 9.78, h + 0.12, 0], s: [0.8, 0.5, w + 0.04], color: trim, bright: 0.72, shade: 0.4 });          // the cornice
        B.city.add(G.box, { p: [side * 9.86, h / 2, w / 2], s: [0.34, h, 0.56], color: tint, bright: 0.66, shade: 0.45 });            // a flat pilaster on the party line
        B.city.add(G.box, { p: [side * 9.9, h * 0.292, 0], s: [0.26, 0.2, w], color: trim, bright: 0.7, shade: 0.4 });
        flanks(AD.ratt, tint, 0, h, 0.74);
        if (L.n % 3 === 0 && !shallow) { // a flag on a staff, out over the pavement
          const fy = h * 0.52, yel = L.n % 2 === 0;
          B.detail.add(G.rod, { ...seg([side * 9.9, fy, 0], [side * 8.1, fy + 1.7, 0], 0.05), color: 0xd8d8e0, bright: 0.9 });
          dsigns.add(G.plane, { p: [side * 8.55, fy + 0.55, 0.03], s: [1.5, 1.0, 1], uv: yel ? AD.flagY : AD.flag, bright: 0.95 });
          dsigns.add(G.plane, { p: [side * 8.55, fy + 0.55, -0.03], r: [0, Math.PI, 0], s: [1.5, 1.0, 1], uv: yel ? AD.flagY : AD.flag, bright: 0.8 });
        }
        if (L.n % 2 === 0) glowV(side * 9.4, 4.6, 0.2, w * 1.7, 9.5, 0xffd8a0, 0.11);                                                  // up-lighters along the front
        glowH(side * 8.3, 0, 5, w + 2, 0xffe2b0, 0.07, 'dot', 0.2);
        return true;
      }
      // ---- the strip (ks) and the plain rows of the other streets (old): a painted front over an open shop ----
      const ks = st === 'ks', gh = 3.5, h = shallow ? Math.min(L.h, 11) : ks ? L.h - 1.2 : L.h - 0.6, vi = (L.n * 3 + (side > 0 ? 2 : 0)) % 5, uvU = AD['ks' + vi], DP = 1.3;
      const lit = !shallow && w > 2.8 && R() < (ks ? 0.9 : 0.46), kind = pick(R, ks ? GF_KS : GF_OLD);
      const tint = ks ? pick(R, [0xffffff, 0xfff0e0, 0xf0f4ff]) : pick(R, [0xb8b4c4, 0xc8c0b8, 0xa8b0c0]), ub = ks ? 0.98 : 0.74;
      if (lit) {
        B.city.add(G.box, { p: [side * (10.02 + DP + (depth - DP) / 2), h / 2, 0], s: [depth - DP, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
        B.city.add(G.box, { p: [side * (10.02 + DP / 2), (gh + h) / 2, 0], s: [DP, h - gh, w], uv: F.wall, bright: 0.4, shade: 0.5 });
        kfac.add(G.plane, { p: [side * (10 + DP), gh / 2 + 0.1, 0], r: face, s: [w - 0.44, gh - 0.2, 1], uv: AD[kind], bright: ks ? 1.2 : 0.95 });   // you look into the shop
        B.city.add(G.plane, { p: [side * (10 + DP / 2), 0.17, 0], r: FLAT, s: [DP, w, 1], uv: F.pave, bright: 0.6 });
        for (const sz of [-1, 1]) B.city.add(G.box, { p: [side * (10 + DP / 2), gh / 2, sz * (w / 2 - 0.11)], s: [DP + 0.04, gh, 0.22], color: ks ? pick(R, [0x3a2a44, 0x2a3a4a, 0x4a2a2a]) : 0x2a2830, bright: 0.8, shade: 0.4 });
        B.detail.add(G.box, { p: [side * 10.3, gh - 0.1, 0], s: [0.05, 0.05, w * 0.7], color: GF_LIGHT[kind], bright: 3, shade: 0 });              // the tube over the door
      } else {
        B.city.add(G.box, { p: [side * (10.02 + depth / 2), h / 2, 0], s: [depth, h, w], uv: F.wall, bright: 0.4, shade: 0.5 });
        B.city.add(G.plane, { p: [side * 10.05, gh / 2, 0], r: face, s: [w - 0.3, gh, 1], uv: F.metal, color: pick(R, [0x6a7078, 0x58606a, 0x7a6a5a]), bright: 0.5, shade: 0 });   // shut for the night
        for (let k = 1; k < 7; k++) B.city.add(G.box, { p: [side * 10.02, (gh * k) / 7, 0], s: [0.05, 0.035, w - 0.34], color: 0x1c1c22 });
      }
      kfac.add(G.plane, { p: [side * 10, (gh + h) / 2, 0], r: face, s: [w, h - gh, 1], uv: uvU, color: tint, bright: ub });
      flanks(uvU, tint, gh, h, ub * 0.82);
      B.city.add(G.box, { p: [side * 9.9, h / 2 + gh / 2, w / 2], s: [0.2, h - gh, 0.3], uv: F.wall, bright: 0.6, shade: 0.4 });     // party-wall rib
      B.city.add(G.box, { p: [side * 9.86, h - 0.12, 0], s: [0.34, 0.26, w], uv: F.wall, bright: 0.7, shade: 0.4 });
      B.city.add(G.box, { p: [side * 9.86, gh + 0.16, 0], s: [0.3, 0.34, w], color: 0x16121c, shade: 0.3 });                         // the fascia over the shop
      if (lit && ks) B.city.add(G.box, { p: [side * 9.7, gh + 0.16, 0], s: [0.05, 0.07, w - 0.5], color: NEON[(L.n + vi) % 6], bright: 2.5, shade: 0 }); // ... with a neon tube along it
      if (lit && R() < (ks ? 0.6 : 0.4)) { // an awning out over the pavement
        const ac = pick(R, ks ? [0xff5a8a, 0x2ab8c8, 0xe8a020, 0x8a5ae0, 0x1f6a48] : [0x1f6a48, 0xb01a22, 0x8a7a5a]);
        B.city.add(G.box, { p: [side * 9.05, gh + 0.42, 0], r: [0, 0, side * 0.2], s: [1.9, 0.05, w - 0.3], color: ac, bright: 0.62, shade: 0.3 });
        B.city.add(G.box, { p: [side * 8.13, gh + 0.14, 0], s: [0.03, 0.24, w - 0.3], color: ac, bright: 0.5, shade: 0.3 });
      }
      if (!shallow && R() < 0.4) { const tx = side * (11.6 + R() * 2); B.detail.add(G.cyl, { p: [tx, h + 1.45, 0], s: [0.65, 1.3, 0.65], color: 0x3a4050, bright: 0.7, uv: F.metal }); B.detail.add(G.box, { p: [tx, h + 0.4, 0], s: [1.1, 0.8, 1.1], color: 0x17151f }); }
      if (lit) { const lc = GF_LIGHT[kind]; glowH(side * 8.3, 0, 4.6, w + 1.5, lc, ks ? 0.09 : 0.06, 'dot', 0.2); glowH(side * (ks ? 6.2 : 5.2), 1, ks ? 4 : 5, w + 4, lc, ks ? 0.22 : 0.14); }
      return true;
    },

    signSet: () => ({ V: A.signs.filter((s) => s.vertical), H: A.signs.filter((s) => !s.vertical), batch: dsigns }),

    /** Road paint: lane lines where there are four lanes, a worn centre line down the strip. */
    paint(ctx, p, c, R, dash, lineCol) {
      if (p !== ctx.main) return false;
      const zebras = ctx.track.zebras;
      for (let s = Math.ceil(c.s0 / 9) * 9; s < c.s1; s += 9) {
        if (zebras.some((zs) => Math.abs(s - zs) < 5) || ctx.track.cross.some((q) => Math.abs(s - q.sMain) < q.halfRoad + 4)) continue;
        if (p.halfAt(s) > 6.6) for (const x of [-3.5, 0, 3.5]) dash(x, s, 0.14, 3, 0xffffff, lineCol());
        else if (p.halfAt(s) < 4.6) dash(0, s, 0.12, 2.4, 0xffd23a, 0.16);
      }
      for (let s = Math.ceil(c.s0 / 4) * 4; s < c.s1; s += 4) for (const side of [-1, 1]) {
        const e = p.halfAt(s);
        if (e < 6.6 || ctx.other(p, side * (e + 0.6), s, { road: true })) continue;
        dash(side * (e - 0.45), s, 0.12, 4.05, side > 0 ? 0xffd23a : 0xffffff, side > 0 ? 0.3 : 0.26);
      }
      return true;
    },

    dress(ctx) {
      const { track, main, job, frame, frameAt, C, B, F, S, glowV, glowH } = ctx, mk = track.marks, inS = Z.inS, LEN = main.len;
      const face = (side) => [0, -side * HALF_PI, 0];
      /** underlays: ground laid a hair under the road (the road and the pavements cover it where they are) */
      const under = (pts, color, bright, y = -0.02) => ctx.quad(B.city, pts.map(([x, z]) => [x, y, z]), { color, bright, shade: 0, uv: F.pave });
      const along = (a, b, step, fn) => { const n = Math.max(1, Math.round((((b - a) % LEN) + LEN) % LEN / step)); for (let i = 0; i <= n; i++) fn(Z.wrap(a + (i * ((((b - a) % LEN) + LEN) % LEN)) / n), i, n); };
      const post = (x, h, col = 0x50545c) => { B.city.add(G.box, { p: [x, h / 2, 0], s: [0.12, h, 0.12], color: col, bright: 0.8 }); C.ob({ shape: 'cyl', x, z: 0, r: 0.1, hh: Math.min(3, h / 2) }); };
      /** a street plate on a post at the kerb, read from both ways */
      const plate = (s, side, key, w = 2.6) => job(main, s, () => {
        frame(main, s);
        const x = side * (main.halfAt(s) + 0.6), hgt = w * 54 / 170;
        post(x, 3.6);
        for (const [zz, ry] of [[0.07, 0], [-0.07, Math.PI]]) dsigns.add(G.plane, { p: [x - side * (w / 2 + 0.1), 3.2, zz], r: [0, ry, 0], s: [w, hgt, 1], uv: AD[key], bright: 1.15 });
        B.city.add(G.box, { p: [x - side * (w / 2 + 0.1), 3.2, 0], s: [w + 0.1, hgt + 0.1, 0.08], color: 0x0c0c12 });
      });

      // ---- 1. Ratchadamnoen Klang: the planted median (a hedge, trees, lamps, gilded frames and flags), lamps down the pavement ----
      job(main, mk.avenueIn + 60, () => { // lawn under the whole median, out to the monument's island
        const q = (e, n) => Z.xz(e, n);
        under([q(-50, -4), q(-50, -24), q(124, -24), q(124, -4)], 0x1c5230, 0.42);
        under([q(86, 10), q(86, -38), q(124, -38), q(124, 10)], 0x1c5230, 0.42);
      });
      for (const [a, b, off] of [[Z.medN[0], Z.medN[1], 0], [Z.medS[0], Z.medS[1], 7]]) {
        along(a, b, 5.4, (s) => job(main, s, () => { // the hedge along the back of the pavement
          frame(main, s);
          B.city.add(G.box, { p: [10.75, 0.72, 0], s: [1.1, 1.1, 5.6], colorAt: (x, y) => (y > 0.3 ? 0x2f8a4a : 0x1a5a30), bright: 0.46, shade: 0.5 });
        }));
        along(a + 6 + off, b - 4, 14.5, (s, i) => job(main, s, () => {
          frame(main, s);
          ctx.placeKit(K.trees[i % 2], 12.6, 0);
          if (i % 2 === 0) { ctx.placeKit(K.lamp, 7.75, 3.5); C.ob({ shape: 'cyl', x: 7.75, z: 3.5, r: 0.2, hh: 3 }); }
        }));
        along(a + 22 + off * 3, b - 20, 58, (s, i) => job(main, s, () => { // a gilded frame on a stand, flags either side: it faces whoever drives up
          frame(main, s);
          const x = 11.9, w = 3.3, h = w * 320 / 192;
          B.city.add(rbox(4.2, 1.5, 1.2, 0.08, 1), { p: [x, 0.75, -0.3], color: 0xf4ecd8, bright: 0.7, shade: 0.4 });
          B.city.add(G.box, { p: [x, 1.6, -0.3], s: [4.4, 0.2, 1.4], color: 0xe8b828, bright: 1.2, shade: 0.3 });
          B.city.add(G.box, { p: [x, 1.7 + h / 2, -0.24], s: [w + 0.3, h + 0.3, 0.3], color: 0x8a5a10, bright: 0.9, shade: 0.3 });
          dsigns.add(G.plane, { p: [x, 1.7 + h / 2, -0.08], s: [w, h, 1], uv: AD.frame, bright: 1.25 });
          B.city.add(lathe([[0.5, 0], [0.3, 0.3], [0.42, 0.6], [0.12, 1.0], [0.001, 1.5]], 8), { p: [x, 1.85 + h, -0.24], color: 0xffc83a, bright: 1.8, shade: 0.4 });
          for (const sx of [-1, 1]) {
            for (let k = 0; k < 3; k++) { const fx = x + sx * (2.5 + k * 0.5), top = 5.4 + k * 0.7; B.detail.add(G.rod, { ...seg([x + sx * 2.3, 0.2, -0.3], [fx, top, -0.3], 0.04), color: 0xd8d8e0, bright: 0.9 }); dsigns.add(G.plane, { p: [fx + sx * 0.62, top - 0.45, -0.28], s: [1.2, 0.8, 1], uv: (k + i) % 2 ? AD.flag : AD.flagY, bright: 0.95 }); }
            B.city.add(rbox(0.4, 0.2, 0.3, 0.05, 1), { p: [x + sx * 1.4, 1.82, 0.5], color: 0xfff4e0, bright: 4, shade: 0 });
          }
          glowV(x, 4.4, 0.3, 9, 9, 0xffe0a0, 0.2); glowH(4, 4, 9, 16, 0xffd890, 0.22);
        }));
      }
      // lamps down the avenue's own pavement (the left-hand kerb), round the monument too
      along(Z.ratt[0] + 8, Z.ratt[1] - 6, 29, (s) => {
        if (ctx.junction(main, -(main.halfAt(s) + 1.5), s, 4)) return;
        job(main, s, () => { frame(main, s); ctx.placeKit(K.lamp, -7.75, 0, true); C.ob({ shape: 'cyl', x: -7.75, z: 0, r: 0.2, hh: 3 }); });
      });

      // ---- 2. Democracy Monument, on its island: the turret with the constitution on its golden trays, the four wings ----
      job(main, mk.monTop, (R) => {
        const mon = Z.mon;
        frameAt(mon.x, mon.z, 0);
        const STONE = 0xfff0d4, GOLDC = 0xffc83a;
        under([[mon.x - 27, mon.z - 27], [mon.x - 27, mon.z + 27], [mon.x + 27, mon.z + 27], [mon.x + 27, mon.z - 27]], 0x8a8690, 0.5);
        B.city.add(G.disc, { p: [0, 0.175, 0], r: FLAT, s: [20.6, 20.6, 1], color: 0x1f5a34, bright: 0.46, shade: 0 });                       // lawn inside the apron
        B.city.add(lathe([[16.4, 0], [16.4, 0.45], [15.4, 0.45], [15.4, 0.9], [14.4, 0.9], [14.4, 1.35], [0.01, 1.35]], 40), { p: [0, 0.17, 0], color: STONE, bright: 0.62, shade: 0.45 });
        C.ob({ shape: 'cyl', x: 0, z: 0, r: 16.4, hh: 2.5 });
        const Y0 = 1.52;
        // the turret: a drum with six doors, a stepped cap, the two trays (phan) and the folded constitution on top
        B.city.add(G.cyl24, { p: [0, Y0 + 2.9, 0], s: [3.5, 5.8, 3.5], color: STONE, bright: 1.0, shade: 0.5 });
        B.city.add(G.cyl24, { p: [0, Y0 + 0.3, 0], s: [4.3, 0.6, 4.3], color: STONE, bright: 0.7, shade: 0.5 });
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + 0.26, sx = Math.sin(a), cz = Math.cos(a);
          B.city.add(G.box, { p: [sx * 3.42, Y0 + 2.5, cz * 3.42], r: [0, a, 0], s: [1.35, 3.4, 0.3], color: 0x3a1c10, bright: 0.9 });
          B.city.add(G.box, { p: [sx * 3.6, Y0 + 2.6, cz * 3.6], r: [0, a, 0], s: [0.1, 2.6, 0.06], color: GOLDC, bright: 1.9, shade: 0.2 });   // a sword on each door
          B.city.add(G.box, { p: [sx * 3.6, Y0 + 3.3, cz * 3.6], r: [0, a, 0], s: [0.5, 0.09, 0.06], color: GOLDC, bright: 1.9, shade: 0.2 });
        }
        B.city.add(G.cyl24, { p: [0, Y0 + 6.0, 0], s: [3.95, 0.5, 3.95], color: STONE, bright: 0.82, shade: 0.45 });
        B.city.add(G.cyl24, { p: [0, Y0 + 6.6, 0], s: [3.0, 0.7, 3.0], color: STONE, bright: 0.84, shade: 0.45 });
        B.city.add(G.cyl24, { p: [0, Y0 + 7.2, 0], s: [2.2, 0.5, 2.2], color: STONE, bright: 0.86, shade: 0.45 });
        const phan = lathe([[0.55, 0], [1.0, 0.1], [0.5, 0.42], [0.42, 0.7], [1.3, 1.05], [1.75, 1.42], [1.6, 1.5], [0.01, 1.4]], 20);
        B.city.add(phan, { p: [0, Y0 + 7.45, 0], s: 1.15, color: GOLDC, bright: 1.9, shade: 0.45 });
        B.city.add(phan, { p: [0, Y0 + 9.1, 0], s: 0.86, color: GOLDC, bright: 2.0, shade: 0.45 });
        B.city.add(rbox(1.7, 0.42, 1.1, 0.08, 1), { p: [0, Y0 + 10.6, 0], color: 0xfff0b0, bright: 1.9, shade: 0.35 });
        B.city.add(G.box, { p: [0, Y0 + 10.6, 0], s: [1.74, 0.16, 1.14], color: 0x8a5a10, bright: 1.2 });
        // the four wings: tall, ribbed, leaning in over the turret, each on a plinth with a band of relief
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2, sx = Math.sin(a), cz = Math.cos(a), at = (r, y) => [sx * r, y, cz * r];
          B.city.add(rbox(4.6, 3.3, 5.6, 0.14, 2), { p: at(11.2, Y0 + 1.65), r: [0, a, 0], color: STONE, bright: 0.72, shade: 0.5 });
          B.city.add(G.box, { p: at(11.2, Y0 + 2.2), r: [0, a, 0], s: [4.7, 1.3, 5.7], color: 0xd8b888, bright: 0.74, shade: 0.5 });                // the relief band
          B.city.add(lathe([[1.5, 0], [1.6, 0.3], [1.2, 0.5], [0.001, 0.4]], 12), { p: at(14.6, 1.6), color: STONE, bright: 0.8, shade: 0.4 });      // a fountain basin at its foot
          const N = 11, H = 17.5;
          for (let i = 0; i < N; i++) {
            const t = i / (N - 1), y = Y0 + 3.3 + t * H, r = 11.9 - 3.4 * t * t, wd = 3.9 - 2.9 * t ** 1.4, th = 1.9 - 1.3 * t, lean = 0.4 * t;
            B.city.add(rbox(wd, H / (N - 1) + 0.5, th, 0.12, 1), { p: at(r, y), q: yx(a, -lean), color: STONE, bright: 1.12 - 0.3 * t, shade: 0.45 });
            for (const fx of [-0.34, 0, 0.34]) { const ox = fx * wd; B.city.add(G.box, { p: [sx * (r + th / 2) + Math.cos(a) * ox, y, cz * (r + th / 2) - Math.sin(a) * ox], q: yx(a, -lean), s: [wd * 0.12, H / (N - 1) + 0.5, 0.26], color: 0xfff8e8, bright: 1.25 - 0.3 * t, shade: 0.45 }); } // the feathers' ribs
          }
          B.city.add(G.cone, { p: at(8.4, Y0 + 3.3 + H + 1.3), q: yx(a, -0.4), s: [0.5, 2.2, 0.3], color: STONE, bright: 0.72, shade: 0.5 });
          B.city.add(rbox(0.7, 0.3, 0.5, 0.06, 1), { p: at(15.6, 1.75), r: [0, a, 0], color: 0xfff4e0, bright: 4.4, shade: 0 });                    // a floodlight
        }
        for (let k = 0; k < 28; k++) { const a = (k / 28) * 6.283; B.detail.add(G.cyl6, { p: [Math.sin(a) * 16.9, 0.52, Math.cos(a) * 16.9], s: [0.13, 0.7, 0.13], color: 0x2a2620, bright: 0.9 }); } // the little cannons round it
        for (let k = 0; k < 44; k++) { const a = (k / 44) * 6.283, r = 21.5; B.city.add(G.cyl6, { p: [Math.sin(a) * r, 0.5, Math.cos(a) * r], s: [0.1, 0.7, 0.1], color: 0x24382e, bright: 0.9 }); B.city.add(G.sph8, { p: [Math.sin(a) * r, 0.9, Math.cos(a) * r], s: 0.12, color: GOLDC, bright: 1.6, shade: 0.3 }); }
        for (const hh of [0, HALF_PI, Math.PI, -HALF_PI]) { frameAt(mon.x, mon.z, hh); glowV(0, 9, 1, 40, 28, 0xffe6b0, 0.26); glowV(0, Y0 + 9.4, 1, 9, 7, 0xffd060, 0.36); }
        frameAt(mon.x, mon.z, 0);
        glowH(0, 0, 76, 76, 0xffe0a8, 0.1, 'dot'); glowH(0, 0, 44, 44, 0xffe6b0, 0.12, 'dot', 0.2);
        void R;
      });
      // the name of the place on a board over the way in
      job(main, mk.monIn - 30, () => {
        frame(main, mk.monIn - 30);
        post(-7.7, 7.4); B.city.add(G.box, { p: [-4.2, 7.0, 0], s: [7.0, 0.16, 0.16], color: 0x50545c, bright: 0.8 });
        B.city.add(G.box, { p: [-3.2, 6.0, 0], s: [4.5, 1.5, 0.1], color: 0x0c0c12 });
        dsigns.add(G.plane, { p: [-3.2, 6.0, 0.07], s: [4.3, 1.37, 1], uv: AD.pRatch, bright: 1.15 });
      });

      // ---- 3. the Khok Wua square, on the corner where Tanao meets the avenue: paving, trees, planters, a frame, people ----
      job(main, mk.avenueIn - 18, (R) => {
        const [qx, qz] = Z.square;
        under([[qx - 30, qz - 26], [qx - 30, qz + 30], [qx + 26, qz + 30], [qx + 26, qz - 26]], 0x9a94a0, 0.5);
        frameAt(qx, qz, 0);
        glowH(0, 0, 40, 40, 0xffdca0, 0.1, 'dot', 0.02);
        for (const [x, z, v] of [[-6, -8, 0], [7, -9, 1], [-8, 7, 1], [6, 9, 0], [0, 0, 2]]) ctx.placeKit(K.trees[v], x, z);
        for (const [x, z] of [[-11, 0], [0, -12], [10, 2]]) ctx.placeKit(K.lamp, x, z);
        for (let i = 0; i < 4; i++) C.person(i % 2 ? 'stand' : 'bp', -4 + i * 3.2, (i % 2 ? -3 : 4), R, -0.16, i * 1.3);
      });
      along(Z.open[0] + 4, mk.avenueIn + 2, 3.2, (s) => job(main, s, () => { // planters along its edge (where the kerb's wall is)
        frame(main, s);
        B.city.add(rbox(0.9, 0.7, 2.6, 0.08, 1), { p: [10.6, 0.5, 0], color: 0x8a8690, bright: 0.55 });
        B.detail.add(G.box, { p: [10.6, 1.05, 0], s: [0.7, 0.5, 2.4], colorAt: (x, y) => (y > 0 ? 0x2f8a4a : 0x1a5a30), bright: 0.46, shade: 0.5 });
      }));

      // ---- 4. Khao San: carts on the pavements, banners and lanterns across, massage chairs, backpackers, music, tuk-tuk ranks ----
      {
        const a0 = mk.khaoIn + 12, a1 = mk.khaoOut - 10, R0 = rng(5150);
        let n = 0;
        for (let s = a0; s < a1; s += 5.2 + R0() * 2.2, n++) {
          const side = n % 2 ? 1 : -1, what = n % 9, ss = s, nn = n;
          if (!ctx.hasFront(main, side, s)) continue;
          job(main, s, (R) => {
            frame(main, ss);
            const e = main.halfAt(ss), kx = side * (e + 0.95), bx = side * (e + 2.35), toRoad = -side * HALF_PI;
            if (what === 0 || what === 2 || what === 4 || what === 6) { // a cart at the kerb, its board, whoever runs it, someone queueing
              const v = (nn >> 1) % 4, key = ['cPad', 'cShake', 'cRoll', 'cScorp'][v];
              ctx.placeKit(K.carts[v], kx, 0, side < 0);
              C.ob({ shape: 'box', x: kx, z: 0, hx: 0.55, hy: 0.9, hz: 0.95 });
              dsigns.add(G.plane, { p: [kx, 2.72, 0.99], s: [1.5, 0.63, 1], uv: AD[key], bright: 1.2 });
              dsigns.add(G.plane, { p: [kx - side * 0.66, 2.72, 0], r: face(side), s: [1.5, 0.63, 1], uv: AD[key], bright: 1.2 });
              C.person('vendor', kx + side * 0.75, 0.1, R, 0, toRoad);
              if (R() < 0.7) C.person('bp', side * (e - 0.55), 0.5, R, -0.16, side > 0 ? 0 : Math.PI);
            } else if (what === 1) { // foot massage out on the pavement
              frameAt(...ctx.toW(bx, 0), main.at(ss, {}).h - side * HALF_PI);
              ctx.placeKit(K.chairs, 0, 0);
              C.ob({ shape: 'box', x: 0, z: 0, hx: 2.0, hy: 0.5, hz: 0.5 });
              C.person('mass', 0, 0, R, 0, 0);
              frame(main, ss);
              dsigns.add(G.plane, { p: [bx, 2.5, 2.4], s: [1.5, 0.63, 1], uv: AD.mass, bright: 1.2 }); B.detail.add(G.box, { p: [bx, 1.25, 2.38], s: [0.06, 2.5, 0.06], color: 0x50545c });
            } else if (what === 3 || what === 7) { // a knot of backpackers at the edge of the road, more of them walking
              C.person('bp', side * (e - 0.5), 0, R, -0.16, side > 0 ? 0 : Math.PI);
              C.person('bpw', side * (e + 1.9), 0, R, 0, side > 0 ? 0 : Math.PI);
            } else if (what === 5) { // a music bar: speakers on the pavement, coloured light out over the road, a crowd
              for (const dz of [-1.5, 1.5]) { B.props.add(rbox(0.7, 1.5, 0.6, 0.05, 1), { p: [bx, 0.92, dz], color: 0x16161a, bright: 0.9 }); for (const y of [0.6, 1.25]) B.props.add(G.cyl, { p: [bx - side * 0.36, y, dz], r: [0, 0, HALF_PI], s: [0.22, 0.03, 0.22], color: 0x3a3a44, bright: 0.9 }); C.ob({ shape: 'box', x: bx, z: dz, hx: 0.36, hy: 0.75, hz: 0.32 }); }
              const c1 = NEON[nn % 6], c2 = NEON[(nn + 3) % 6];
              glowV(side * (e + 1), 3.2, 0.4, 9, 6, c1, 0.22); glowH(side * 1.6, -2, 6, 9, c1, 0.3); glowH(-side * 1.2, 3, 5, 8, c2, 0.22);
              C.person('bp', side * (e - 0.55), -2.5, R, -0.16, side > 0 ? 0 : Math.PI); C.person('stand', side * (e + 1.7), 3, R, 0, side > 0 ? 0 : Math.PI);
            } else { // a rack of clothes, a board on the pavement
              B.props.add(G.box, { p: [bx, 1.7, 0], s: [0.05, 0.05, 2.4], color: 0x8a9098 }); for (const dz of [-1.2, 1.2]) B.props.add(G.box, { p: [bx, 0.95, dz], s: [0.05, 1.6, 0.05], color: 0x8a9098 });
              for (let k = 0; k < 9; k++) B.props.add(G.box, { p: [bx, 1.2, -1.0 + k * 0.25], s: [0.5, 0.9, 0.05], color: pick(R, [0x2a3a8a, 0xb02a5a, 0x1a7a5a, 0xd88a1a, 0x5a2a8a, 0xe8e0d0]), bright: 0.7 });
              C.ob({ shape: 'box', x: bx, z: 0, hx: 0.3, hy: 0.85, hz: 1.25 });
              C.person('bpw', side * (e + 1.2), 0, R, 0, side > 0 ? 0 : Math.PI);
            }
          });
        }
        // across the road: strings of paper lanterns, bunting, the banners
        let k = 0;
        for (let s = a0 - 6; s < a1 + 6; s += 11.5, k++) {
          const ss = s, kk = k;
          job(main, s, (R) => {
            frame(main, ss);
            const hs = main.wallAt(ss), y0 = 7.6 + R() * 0.7, sag = 0.8 + R() * 0.4, N = 7, pts = [];
            for (let i = 0; i <= N + 1; i++) { const t = i / (N + 1); pts.push([-hs + 2 * hs * t, y0 - sag * 4 * t * (1 - t), Math.sin(t * 3.1) * 0.4]); }
            B.detail.add(tube(pts, 0.016, 4, false, 2), { color: 0x050408, shade: 0.1 });
            if (kk % 3 === 1) { // bunting
              dsigns.add(G.plane, { p: [0, y0 - sag - 0.36, 0.2], s: [hs * 1.9, 1.0, 1], uv: AD.bunting, bright: 1.05 });
            } else if (kk % 6 === 0) { // a banner
              const key = kk % 12 === 0 ? 'banKhao' : 'banLive', bw = 7.4, bh = bw * 96 / 512;
              dsigns.add(G.plane, { p: [0, y0 - sag - bh / 2 - 0.1, 0.1], s: [bw, bh, 1], uv: AD[key], bright: 1.25 });
              B.detail.add(G.box, { p: [0, y0 - sag - bh / 2 - 0.1, 0.05], s: [bw + 0.1, bh + 0.1, 0.04], color: 0x0c0c12 });
              glowV(0, y0 - sag - 1, 0.3, 12, 4, kk % 12 === 0 ? 0xff5030 : 0x5a8aff, 0.14);
            } else { // paper lanterns: globes in mixed colours
              for (let i = 1; i <= N; i++) { const q = pts[i], col = NEON[(i + kk) % 6]; B.city.add(G.sph8, { p: [q[0], q[1] - 0.3, q[2]], s: [0.26, 0.3, 0.26], color: col, bright: 2.1, shade: 0.2 }); }
              const col = NEON[kk % 6]; glowV(0, y0 - sag - 0.3, 0.1, hs * 2.1, 2.6, col, 0.13); glowH(0, 5, hs * 0.9, 11, col, 0.22);
            }
          });
        }
        plate(mk.khaoIn + 4, -1, 'pKhao'); plate(mk.khaoOut - 6, 1, 'pKhao'); plate(mk.tanao - 20, -1, 'pTanao'); plate(mk.khokwua - 24, -1, 'pRatch');
        // the tuk-tuk ranks: on Chakrabongse before the strip, on Tanao after it (left-hand kerb), under a yellow board
        // (never on the outside of a corner's way out: that is where a tuk-tuk that has overcooked it ends up)
        for (const [s0, sd] of [[mk.khaoIn - 68, -1], [mk.tanao - 8, 1]]) {
          for (let i = 0; i < 3; i++) { const s = s0 + i * 4.6, ii = i; job(main, s, () => { frame(main, s); ctx.placeKit(K.tuks[ii], sd * 5.95, 0); C.ob({ shape: 'box', x: sd * 5.95, z: 0, hx: 0.72, hy: 1.0, hz: 1.55 }); }); }
          job(main, s0 - 3.4, (R) => {
            frame(main, s0 - 3.4);
            post(sd * 7.6, 3.4, 0x3a3c46);
            for (const [zz, ry] of [[0.07, 0], [-0.07, Math.PI]]) dsigns.add(G.plane, { p: [sd * 7.6, 3.0, zz], r: [0, ry, 0], s: [1.9, 0.8, 1], uv: AD.rank, bright: 1.2 });
            C.person('win', sd * 8.6, 6, R, 0, sd * HALF_PI);
          });
        }
      }

      // ---- 5. the temple behind its white wall (Chakrabongse and the street before it), and Soi Rambutan under the trees ----
      {
        const wallSeg = (p, s, side, len) => {
          frame(p, s, side);
          kfac.add(G.plane, { p: [side * 10.0, 1.35, 0], r: face(side), s: [len, 2.7, 1], uv: AD.wall, bright: 0.9 });
          B.city.add(G.box, { p: [side * 10.3, 1.35, 0], s: [0.56, 2.7, len], color: 0xe8e2d4, bright: 0.6, shade: 0.4 });
          B.city.add(G.box, { p: [side * 10.3, 2.8, 0], s: [0.76, 0.2, len], color: 0xf2b422, bright: 1.25, shade: 0.3 });
        };
        const gateAt = Z.wrap(mk.templeB - 26);
        along(Z.temple[0] + 2, Z.temple[1] - 2, 4.0, (s, i, n) => job(main, s, () => {
          const len = (Z.temple[1] - Z.temple[0] - 4) / n + 0.25;
          if (Math.abs(s - gateAt) < 3.2) return;
          wallSeg(main, s, 1, len);
          if (i % 3 === 0) { B.city.add(G.box, { p: [10.3, 1.6, len / 2], s: [0.8, 3.2, 0.8], color: 0xf4f0e6, bright: 0.72, shade: 0.4 }); B.city.add(lathe([[0.5, 0], [0.34, 0.3], [0.4, 0.5], [0.1, 0.9], [0.001, 1.3]], 8), { p: [10.3, 3.2, len / 2], color: 0xffc83a, bright: 1.7, shade: 0.4 }); glowV(10.0, 2.2, len / 2 + 0.3, 3, 4, 0xffe6b0, 0.14); }
        }));
        job(main, gateAt, () => { // the gate: red doors under a little tiled roof
          frame(main, gateAt, 1);
          B.city.add(G.box, { p: [10.4, 2.0, 0], s: [0.3, 4.0, 4.4], color: 0x8a1016, bright: 0.95, shade: 0.3 });
          for (const dz of [-2.6, 2.6]) B.city.add(G.box, { p: [10.3, 2.4, dz], s: [0.9, 4.8, 0.9], color: 0xf4f0e6, bright: 0.75, shade: 0.4 });
          B.city.add(G.box, { p: [10.2, 4.9, 0], s: [1.6, 0.4, 6.6], color: 0xf2b422, bright: 1.5, shade: 0.3 });
          B.city.add(G.box, { p: [10.2, 5.5, 0], s: [1.2, 0.9, 5.6], taper: [0.2, 0.9], color: 0xc8501a, bright: 0.95, shade: 0.4 });
          for (const dz of [-0.9, 0.9]) B.city.add(G.sph8, { p: [10.2, 2.1, dz], s: 0.12, color: 0xffc83a, bright: 1.8 });
          glowV(9.6, 3, 0.4, 9, 8, 0xffd890, 0.2); glowH(8, 0, 6, 9, 0xffd890, 0.16, 'dot', 0.2);
        });
        // the ordination hall: white walls and columns, three tiers of tiled roof with gilded gables, finials on the ridge; a gilded chedi
        job(main, mk.templeA + 70, () => {
          const [tx, tz] = Z.templeAt, [cx, cz] = Z.chedi, TW = 5.2, TL = 11.5, WH = 6.4;
          under([[tx - 34, tz - 30], [tx - 34, tz + 34], [tx + 30, tz + 34], [tx + 30, tz - 30]], 0xa8a2a0, 0.48);
          frameAt(tx, tz, 0); // (the hall's long axis is east-west: along z)
          B.city.add(G.box, { p: [0, 0.5, 0], s: [TW * 2 + 2.6, 1.0, TL * 2 + 2.6], color: 0xe8e2d4, bright: 0.6, shade: 0.4 });
          B.city.add(G.box, { p: [0, 1.0 + WH / 2, 0], s: [TW * 2, WH, TL * 2], color: 0xfaf4e6, bright: 0.78, shade: 0.45 });
          for (const sx of [-1, 1]) for (let k = -3; k <= 3; k++) { B.city.add(G.cyl, { p: [sx * (TW + 0.9), 1.0 + WH / 2, k * 3.4], s: [0.3, WH, 0.3], color: 0xfaf4e6, bright: 0.82, shade: 0.45 }); if (k % 2) B.city.add(G.box, { p: [sx * (TW + 0.02), 3.4, k * 3.4 + 1.7], s: [0.1, 2.6, 1.2], color: 0xffd890, bright: 1.6, shade: 0 }); }
          for (const sz of [-1, 1]) B.city.add(G.box, { p: [0, 3.0, sz * (TL + 0.04)], s: [2.2, 4.0, 0.12], color: 0x8a1016, bright: 0.95 });
          const W = (lx, y, lz) => { const [x, z] = ctx.toW(lx, lz); return [x, y, z]; };
          for (let t = 0; t < 3; t++) {
            const hw = TW + 1.9 - t * 1.5, hl = TL + 1.6 - t * 3.3, y0 = 1.0 + WH + t * 1.55, rise = 3.4 - t * 0.2, yr = y0 + rise;
            for (const sx of [-1, 1]) {
              for (let k = 0; k < 4; k++) { const z0 = -hl + (k * hl) / 2, z1 = z0 + hl / 2; ctx.quad(kfac, [W(sx * hw, y0, z0), W(sx * hw, y0, z1), W(0, yr, z1), W(0, yr, z0)], { uv: AD.tiles, bright: 0.9 - t * 0.05 }, null); }
              B.city.add(G.box, { p: [sx * hw, y0 + 0.02, 0], s: [0.24, 0.2, hl * 2], color: 0xf2b422, bright: 1.4, shade: 0.3 });
            }
            for (const sz of [-1, 1]) {
              ctx.quad(kfac, [W(-hw, y0, sz * hl), W(hw, y0, sz * hl), W(0, yr, sz * hl), W(0, yr, sz * hl)], { uv: AD.gable, bright: 1.15, uvs: [0, 0, 1, 0, 0.5, 1, 0.5, 1] }, [0, sz]);
              B.city.add(G.cone, { p: [0, yr + 0.9, sz * (hl + 0.25)], r: [sz * 0.55, 0, 0], s: [0.16, 2.3, 0.16], color: 0xffc83a, bright: 1.9, shade: 0.3 });   // the chofa
              for (const sx of [-1, 1]) B.city.add(G.box, { ...seg([sx * hw, y0, sz * (hl + 0.05)], [0, yr, sz * (hl + 0.05)], 0.22, 0.2), color: 0xf2b422, bright: 1.5, shade: 0.3 });
            }
          }
          for (const hh of [0, HALF_PI, Math.PI, -HALF_PI]) { frameAt(tx, tz, hh); glowV(0, 7, 1, 34, 20, 0xffe0a0, 0.16); }
          frameAt(cx, cz, 0);
          B.city.add(lathe([[3.4, 0], [3.6, 0.7], [2.9, 1.3], [3.0, 2.0], [2.2, 3.4], [1.9, 4.4], [1.2, 5.6], [1.25, 6.0], [0.8, 6.9], [0.7, 8.0], [0.4, 9.6], [0.14, 12.4], [0.02, 15]], 16), { p: [0, 0.1, 0], colorAt: (x, y) => (y < 2.1 ? 0xfaf4e6 : 0xffc83a), bright: 1.5, shade: 0.5 });
          for (const hh of [0, HALF_PI, Math.PI, -HALF_PI]) { frameAt(cx, cz, hh); glowV(0, 7, 1, 13, 18, 0xffd060, 0.22); }
          C.ob({ shape: 'box', x: 0, z: 0, hx: 3.6, hy: 3, hz: 3.6 });
        });
        // Soi Rambutan: the wall and its trees on the left, café tables and lanterns on the right, an arch at each end
        for (const sc of track.shortcuts) {
          const p = sc.path, R0 = rng(7373);
          for (let s = 16, i = 0; s < p.len - 14; s += 4.0, i++) {
            if (ctx.junction(p, -(p.halfRoad + 1.5), s, 1.5)) continue;
            const ss = s, ii = i;
            job(p, s, () => { wallSeg(p, ss, -1, 4.25); if (ii % 3 === 1) { frame(p, ss); ctx.placeKit(K.trees[2 - (ii % 2) * 2], -(p.wall + 1.9), 0); } });
          }
          for (let s = 26, i = 0; s < p.len - 22; i++, s += 9 + R0() * 4) {
            if (ctx.junction(p, 0, s, 3)) continue;
            const ss = s, ii = i;
            job(p, s, (R) => {
              frame(p, ss);
              if (ii % 3 !== 2) ctx.addTable(C, 2.35 + R() * 0.3, 0, R, 0, (R() - 0.5) * 0.5); else C.person('bp', 2.6, 0, R, -0.16, 0);
              const y0 = 5.6, pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([-p.wall + 2 * p.wall * t, y0 - 2.4 * t * (1 - t), 0]); }
              B.detail.add(tube(pts, 0.014, 4, false, 2), { color: 0x050408, shade: 0.1 });
              for (let k = 1; k < 6; k++) B.city.add(G.sph8, { p: [pts[k][0], pts[k][1] - 0.24, 0], s: [0.2, 0.24, 0.2], color: ii % 2 ? 0xffd890 : NEON[(k + ii) % 6], bright: 2.2, shade: 0.2 });
              glowV(0, 5, 0.1, 8, 2.4, 0xffd890, 0.14); glowH(0, 3, 5, 8, 0xffd890, 0.2);
            });
          }
          for (const [s, big] of [[30, true], [p.len - 26, false]]) job(p, s, () => {
            frame(p, s);
            const x0 = p.halfRoad + 0.4;
            for (const sx of [-1, 1]) { B.city.add(G.box, { p: [sx * x0, 2.5, 0], s: [0.14, 5.0, 0.14], color: 0x24382e, bright: 0.9 }); C.ob({ shape: 'cyl', x: sx * x0, z: 0, r: 0.12, hh: 2.5 }); }
            B.city.add(tube([[-x0, 5.0, 0], [-x0 * 0.6, 6.0, 0], [0, 6.3, 0], [x0 * 0.6, 6.0, 0], [x0, 5.0, 0]], 0.05, 5, false, 5), { color: 0x3dff8a, bright: 2.5, shade: 0 });
            const bw = 5.4, bh = bw * 100 / 512;
            for (const [zz, ry] of [[0.1, 0], [-0.1, Math.PI]]) dsigns.add(G.plane, { p: [0, 5.0, zz], r: [0, ry, 0], s: [bw, bh, 1], uv: AD.arch, bright: 1.35 });
            B.city.add(G.box, { p: [0, 5.0, 0], s: [bw + 0.2, bh + 0.14, 0.12], color: 0x100e16 });
            glowV(0, 5.4, 0.2, 9, 3.4, 0x3dff8a, 0.18); glowH(0, big ? 5 : -5, 5, 10, 0x3dff8a, 0.32);
          });
          plate(sc.sIn - 12, 1, 'pSoi', 2.4);
        }
      }
    },

    /** The whole-route pieces, once the chunks are built. */
    finish() {
      const objects = [];
      const fmesh = kfac.build(ART.fac, 'facadesDistrict');
      if (fmesh) { fmesh.frustumCulled = false; fmesh.matrixAutoUpdate = false; objects.push(fmesh); }
      const dmesh = dsigns.build(ART.sign, 'signsDistrict');
      if (dmesh) { dmesh.frustumCulled = false; dmesh.matrixAutoUpdate = false; objects.push(dmesh); }
      return {
        objects, ks: Z,
        setQuality(lit) { if (fmesh) fmesh.material = lit ? ART.fac : ART.facBasic; },
        update() {},
        dispose() { /* (the meshes are in the city's group: city.dispose() frees them; the atlas and its materials are kept) */ },
      };
    },
  };
  return D;
}
