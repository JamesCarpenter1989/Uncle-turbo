// districts/sukhumvit.js — STAGE 6: what makes the street Sukhumvit. city.js builds the common street (ground, kerbs, the rows
// of shophouses, poles and cables, stalls, people, skyline) and calls in here for the rest:
//   themes / themeAt / specials / buildSpecial   what stands along the road: shophouses mixed with glass towers, condos, a hotel,
//                                                convenience stores ("ZIP MART": made up) and the mall on the Asok corner ("JETWAY")
//   signSet                                      its own projecting neon signs (bars, pubs, massage, hostels: original names)
//   paint                                        a two-way road's lines
//   dress                                        the median, the Skytrain viaduct and its pillars, the two stations, Soi Rodeo's
//                                                neon arches, the soi entrances, motorbike-taxi stands, billboards, the junction
//   finish                                       the whole-route pieces: instanced pillars, the trains, the signal lamps, the atlas mesh
// The atlas (suktex.js) and its material are made once, the first time the track is chosen, and kept.
import * as THREE from 'three';
import { Batch, G, rng, pick, seg, rbox, tube } from '../kit.js';
import { InstancedSet } from '../instances.js';
import { buildSukAtlas } from './suktex.js';

const HALF_PI = Math.PI / 2, FLAT = [-HALF_PI, 0, 0];
let ART = null; // { atlas, mat }

export async function createDistrict(renderer, tex, M) {
  if (!ART) {
    const atlas = buildSukAtlas(renderer.capabilities.getMaxAnisotropy());
    const mat = new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 });
    mat.userData.shared = true;
    ART = { atlas, mat };
  }
  const A = ART.atlas, AD = A.decals;
  const NEON = [0xff2e9a, 0x2ff3ff, 0xb06aff, 0xffcf3a, 0x3dff8a, 0xff8a2a];
  let dsigns = null, pillarSet = null, pillarKit = null, sigB = null, st = null;

  const D = {
    themes: {
      suk: { mart: 3.2, noodle: 3, closed: 1.6, pharm: 1, tea: 1, seafood: 1.2, gold: 0.5, nest: 0.3 },
      bars: { closed: 2.4, noodle: 2, mart: 1.6, seafood: 1.2, tea: 0.6, pharm: 0.4, gold: 0.2, nest: 0.2 },
      side: { mart: 2, noodle: 2, closed: 2, pharm: 1, tea: 1, seafood: 0.6, gold: 0.4, nest: 0.4 },
    },
    themeAt: (ctx, p) => (p.kind === 'soi' ? 'bars' : p.kind === 'cross' ? 'side' : 'suk'),
    stallGap: () => 31,
    skyline: { h: 1.35 },

    begin(ctx) {
      const { track, main } = ctx, desc = track.desc, MD = desc.median, DD = desc.district;
      dsigns = new Batch();
      // the median: where it is open (the slalom), where a road or a zebra goes through it
      const open = MD.openings.map(([at, len]) => { const s = track.sOf(at); return [s - len / 2, s + len / 2]; });
      for (const zs of track.zebras) open.push([zs - 3.2, zs + 3.2]);
      for (const c of track.cross) { if (c.def.right > 0) open.push([c.sMain - c.wall - 9, c.sMain + c.wall + 9]); else open.push([c.sMain + c.wall + 5 - 3.2, c.sMain + c.wall + 5 + 3.2]); }
      const pillars = [];
      for (let s = MD.pitch / 2; s < main.len - 4; s += MD.pitch) if (!track.cross.some((c) => c.def.right > 0 && Math.abs(s - c.sMain) < c.halfRoad + 2.5)) pillars.push(s);
      st = { open, pillars, isOpen: (s) => open.some(([a, b]) => s > a && s < b), VY: DD.viaduct.y, VW: DD.viaduct.width / 2, MH: MD.half, stations: DD.stations.map((q) => ({ ...q, s: track.marks[q.mark] })) };
      ctx.extra.suk = st;
      // the pillar: modelled once, instanced along the median (the up-lighters and their pools are replayed wherever one stands)
      pillarSet = new InstancedSet('pillar', M.city, 26);
      pillarKit = ctx.makeKit(pillarSet, ctx.B.mk(), (b, rec) => {
        const VY = st.VY, top = VY - 1.4;
        b.add(rbox(2.3, 1.0, 2.9, 0.12, 2), { p: [0, 0.5, 0], bright: 0.62, shade: 0.3, colorAt: (x, y, z) => (Math.floor((y * 2.4 + z * 1.5 + 20)) % 2 ? 0xe8c020 : 0x16161a) }); // striped plinth
        b.add(rbox(1.8, top - 2.4, 2.2, 0.28, 2), { p: [0, 1.0 + (top - 2.4) / 2, 0], color: 0x9a98a6, bright: 0.56, shade: 0.4 });
        b.add(G.box, { p: [0, top - 0.7, 0], s: [2.2, 1.4, 2.3], taper: [2.9, 1], color: 0x9a98a6, bright: 0.5, shade: 0.4 });                   // the hammerhead
        b.add(G.box, { p: [0, 1.42, 0], s: [1.84, 0.16, 2.24], color: 0xf0f0f0, bright: 0.95, shade: 0.2 });                                       // reflective band
        for (const sx of [-1, 1]) { b.add(rbox(0.16, 0.34, 0.5, 0.05, 1), { p: [sx * 0.98, 3.3, 0], color: 0xffe2b0, bright: 3.4, shade: 0 }); rec.glowV(sx * 1.1, 3.3, 0.3, 2.6, 3.4, 0xffc890, 0.34); }
        rec.glowH(0, 0, 9, 9, 0xffc890, 0.1, 'dot');
      });
    },

    /** What stands in for a shophouse here and there: [z on the main road, side, type, width, height]. */
    specials(ctx) {
      const { track, main } = ctx, a = track.marks.asok;
      const L = [[-48, 'conv', 9], [-170, 'glass', 20, 96], [-400, 'condo', 22, 120], [-520, 'hotel', 19, 82], [-640, 'conv', 9], [-760, 'glass', 20, 110], [-940, 'modern', 17, 60], [-1070, 'condo', 22, 130], [-1290, 'glass', 18, 90]];
      const Rt = [[-30, 'modern', 17, 64], [-150, 'condo', 22, 110], [-290, 'glass', 20, 84], [-450, 'conv', 9], [-560, 'modern', 17, 70], [-690, 'condo', 22, 140], [-830, 'glass', 20, 100], [-1000, 'conv', 9], [-1110, 'modern', 17, 58], [-1190, 'glass', 22, 120], [-1300, 'condo', 20, 100]];
      const out = [];
      for (const [side, list] of [[-1, L], [1, Rt]]) list.forEach(([z, type, w, h], i) => out.push({ p: main, side, s: track.sOfZ(z) - w / 2, w, type, h, i }));
      const c = track.cross.find((q) => q.def.heavy);
      out.push({ p: main, side: -1, s: a - c.wall - 4 - 54, w: 54, type: 'mall', h: 24 }); // the mall on the corner before the junction
      return out.sort((p, q) => p.s - q.s);
    },

    buildSpecial(ctx, L, R) {
      const { B, F, S, glowV, glowH } = ctx, sp = L.special, side = L.side, w = L.w, h = sp.h, face = [0, -side * HALF_PI, 0];
      ctx.frameAt(L.ox, L.oz, L.H);
      const fz = side < 0 ? 1 : -1; // which way a board must face to be read by whoever drives up this side of the road
      /** An LED billboard standing out over the pavement, facing the traffic that comes up this side. */
      const billboard = (key, y, bw, bh, zz) => {
        const x = side * (9.7 - bw / 2);
        dsigns.add(G.plane, { p: [x, y, zz + fz * 0.14], r: [0, fz > 0 ? 0 : Math.PI, 0], s: [bw, bh, 1], uv: AD[key], bright: 1.3 });
        B.city.add(G.box, { p: [x, y, zz], s: [bw + 0.3, bh + 0.3, 0.24], color: 0x0c0c12 });
        for (const dy of [-bh * 0.3, bh * 0.3]) B.detail.add(G.box, { p: [side * 9.9, y + dy, zz], s: [0.5, 0.16, 0.16], color: 0x15131c });
        glowV(x, y, zz + fz * 0.3, bw * 1.7, bh * 1.8, 0xbfd8ff, 0.12);
      };
      if (sp.type === 'conv') {
        B.city.add(G.box, { p: [side * 15.05, 7, 0], s: [10, 14, w], uv: F.wall, bright: 0.42, shade: 0.5 });
        B.towers.add(G.plane, { p: [side * 9.96, 9.2, 0], r: face, s: [w - 1, 8.4, 1], color: 0xffe0c0, bright: 0.75, uv: [0, 0, 2, 2] });
        B.city.add(G.box, { p: [side * 9.9, 4.55, 0], s: [0.3, 0.5, w], color: 0x101018 });
        dsigns.add(G.plane, { p: [side * 9.93, 1.82, 0], r: face, s: [w - 1.2, 3.1, 1], uv: AD.convWin, bright: 1.3 });
        const fw = w - 0.4, fh = fw * 110 / 512;
        dsigns.add(G.plane, { p: [side * 9.78, 3.4 + fh / 2, 0], r: face, s: [fw, fh, 1], uv: AD.conv, bright: 1.35 });
        B.city.add(G.box, { p: [side * 9.86, 3.4 + fh / 2, 0], s: [0.2, fh + 0.16, fw + 0.16], color: 0x0c0c12 });
        B.city.add(G.box, { p: [side * 9.92, 0.22, 0], s: [0.3, 0.44, w - 1.2], color: 0x303844, bright: 0.7 });
        for (const e of [-1, 1]) B.city.add(G.box, { p: [side * 9.92, 1.9, e * (w / 2 - 0.5)], s: [0.3, 3.4, 0.4], color: 0xe8eef4, bright: 0.7 });
        glowV(side * 9.4, 2.4, 0.3 * fz, w * 1.5, 5, 0xdff0ff, 0.16);
        glowH(side * 8.3, 0, 5, w + 2, 0xeaf4ff, 0.18, 'dot', 0.2); glowH(side * 5, 1, 6, w + 6, 0xdff0ff, 0.34);
        return;
      }
      if (sp.type === 'mall') {
        const PH = h;
        B.city.add(G.box, { p: [side * 15.05, PH / 2, 0], s: [10, PH, w], color: 0x1a1e30, bright: 0.75, uv: F.wall });
        for (let i = 0; i < 8; i++) { // the ground floor: shop windows between glazed doors
          const zz = -w / 2 + 1 + (i + 0.5) * (w - 2) / 8, pw = (w - 2) / 8 - 0.5;
          if (i % 2) dsigns.add(G.plane, { p: [side * 9.96, 2.6, zz], r: face, s: [pw, pw * 0.5, 1], uv: AD.convWin, bright: 1.05 });
          else B.shop.add(G.plane, { p: [side * 9.97, 3.2, zz], r: face, s: [pw, 5.4, 1], uv: S.glass, color: 0xbfe0ff, bright: 0.36, shade: 0 });
          B.city.add(G.box, { p: [side * 9.9, 3.2, zz + (w - 2) / 16], s: [0.3, 6, 0.5], color: 0x10121c });
        }
        B.towers.add(G.plane, { p: [side * 9.96, 6.6 + (PH - 7.4) / 2, 0], r: face, s: [w - 1, PH - 7.4, 1], color: 0xc8e0ff, bright: 0.9, uv: [0, 0, 9, 3] });
        B.city.add(rbox(3.4, 0.4, w - 1, 0.1, 1), { p: [side * 8.4, 6.5, 0], color: 0x10121c, shade: 0.3, uv: F.metal });                         // canopy
        B.city.add(G.box, { p: [side * 8.4, 6.26, 0], s: [1.2, 0.06, w - 2], color: 0xeaf6ff, bright: 1.7, shade: 0 });
        for (let i = 0; i <= 6; i++) { // colour-washed fins up the front
          const zz = -w / 2 + 0.6 + (i * (w - 1.2)) / 6, col = NEON[i % 3];
          B.city.add(G.box, { p: [side * 9.8, PH / 2 + 3.2, zz], s: [0.36, PH - 6.4, 0.5], color: col, bright: 1.5, shade: 0 });
          glowV(side * 9.5, PH / 2 + 3, zz, 3, PH, col, 0.1);
        }
        B.city.add(G.box, { p: [side * 15.05, PH + 0.7, 0], s: [10.2, 1.4, w + 0.2], color: 0x2ff3ff, bright: 1.6, shade: 0 });
        // the name and the big screen on the front; the name again on a board over the pavement, for whoever is driving up to the junction
        dsigns.add(G.plane, { p: [side * 9.7, 17.6, -w * 0.2], r: face, s: [24, 6, 1], uv: AD.mall, bright: 1.35 });
        B.city.add(G.box, { p: [side * 9.82, 17.6, -w * 0.2], s: [0.2, 6.3, 24.3], color: 0x070914 });
        dsigns.add(G.plane, { p: [side * 9.7, 13.2, w * 0.27], r: face, s: [18, 9, 1], uv: AD.screen, bright: 1.4 });
        B.city.add(G.box, { p: [side * 9.82, 13.2, w * 0.27], s: [0.2, 9.3, 18.3], color: 0x070914 });
        billboard('mall', 10.6, 9.4, 2.35, w / 2 - 1.2);
        B.towers.add(G.box, { p: [side * 15.6, PH + 1.4 + 29, -w * 0.12], s: [8.6, 58, w * 0.5], color: 0xd0e4ff, bright: 1.1, uv: [0, 0, 5, 8] }); // the tower over it
        B.city.add(G.box, { p: [side * 15.6, PH + 60.4, -w * 0.12], s: [8.8, 2.4, w * 0.5 + 0.2], color: 0xff2e9a, bright: 1.7, shade: 0 });
        glowV(side * 9.2, 13, 0, w * 1.2, 30, 0x8fd4ff, 0.14);
        glowH(side * 8.2, 0, 6, w + 2, 0xdff0ff, 0.16, 'dot', 0.2); glowH(side * 4.5, 0, 8, w + 8, 0xbfe0ff, 0.34);
        for (let i = 0; i < 5; i++) ctx.C.person(i % 2 ? 'walk' : 'stand', side * 8.3, -w / 2 + 6 + i * (w - 12) / 4, R, 0, side > 0 ? 0 : Math.PI);
        return;
      }
      // ---- a glass tower / a condominium: a podium with a glazed lobby, the shaft, a crown ----
      const glass = sp.type === 'glass', PH = glass ? 7 : 5.4, crown = glass ? pick(R, [0x2ff3ff, 0xff2e9a, 0xb06aff]) : pick(R, [0xffcf3a, 0xff8a2a, 0x3dff8a]);
      B.city.add(G.box, { p: [side * 15.05, PH / 2, 0], s: [10, PH, w], color: glass ? 0x1c2030 : 0x2a2630, bright: 0.7, uv: F.wall });
      for (let i = 0; i < 4; i++) B.shop.add(G.plane, { p: [side * 9.98, PH / 2 - 0.3, -w / 2 + 0.7 + ((i + 0.5) * (w - 1.4)) / 4], r: face, s: [(w - 1.4) / 4 - 0.3, PH - 1.6, 1], uv: S.glass, color: glass ? 0xbfe8ff : 0xffe0b0, bright: 0.62, shade: 0 });
      for (let i = 0; i <= 4; i++) B.city.add(G.box, { p: [side * 9.95, PH / 2 - 0.3, -w / 2 + 0.7 + (i * (w - 1.4)) / 4], s: [0.3, PH - 1.5, 0.16], color: 0x15131c });
      B.city.add(G.box, { p: [side * 9.95, PH / 2 - 0.3, 0], s: [0.14, 0.14, w - 1.4], color: 0x15131c });
      B.city.add(G.box, { p: [side * 9.84, PH - 0.36, 0], s: [0.3, 0.26, w], color: crown, bright: 1.7, shade: 0 });
      glowH(side * 8.4, 0, 5, w + 2, glass ? 0xbfe8ff : 0xffe0b0, 0.1, 'dot', 0.2); glowH(side * 5, 1, 5, w + 5, glass ? 0xbfe8ff : 0xffe0b0, 0.2);
      const tint = glass ? pick(R, [0xbfe0ff, 0xd0f0ff, 0xc8c8ff]) : pick(R, [0xffe0c0, 0xffd8b0, 0xfff0d8]);
      B.towers.add(G.box, { p: [side * 15.3, PH + (h - PH) / 2, 0], s: [9, h - PH, w - (glass ? 2 : 1)], color: tint, bright: glass ? 1.15 : 1.0, uv: [0, 0, Math.max(1, Math.round(w / (glass ? 5 : 4))), Math.max(1, Math.round((h - PH) / (glass ? 7 : 6)))] });
      if (glass) for (const e of [-1, 1]) B.city.add(G.box, { p: [side * 10.74, PH + (h - PH) / 2, e * (w / 2 - 1.05)], s: [0.22, h - PH, 0.22], color: crown, bright: 1.6, shade: 0 });
      else for (let y = PH + 6; y < h - 2; y += 6) B.detail.add(G.box, { p: [side * 10.55, y, 0], s: [0.5, 0.34, w - 0.8], color: 0x4a4658, bright: 0.8 }); // balcony bands
      B.city.add(G.box, { p: [side * 15.3, h + 1.1, 0], s: [9.2, 2.2, w - (glass ? 1.8 : 0.8)], color: crown, bright: 1.75, shade: 0 });
      glowV(side * 12, h + 1, 0, w * 2.2, 14, crown, 0.16);
      if (glass || sp.i % 2 === 0) billboard('ad' + ((sp.i + (side > 0 ? 2 : 0)) % 4), PH + 3.4, 8.4, 4.2, fz * (w / 2 - 0.9));
    },

    signSet: () => ({ V: A.signs.filter((s) => s.vertical), H: A.signs.filter((s) => !s.vertical), batch: dsigns }),

    /** Road paint. The main road: lane lines for both sides, edge lines, yellow lines either side of the median. */
    paint(ctx, p, c, R, dash, lineCol) {
      if (p.kind !== 'main') return false;
      const zebras = ctx.track.zebras, e = p.halfRoad;
      for (let s = Math.ceil(c.s0 / 9) * 9; s < c.s1; s += 9) {
        if (zebras.some((zs) => Math.abs(s - zs) < 5) || ctx.track.cross.some((q) => Math.abs(s - q.sMain) < q.halfRoad + 6)) continue;
        for (const x of [-8.5, -5, 5, 8.5]) dash(x, s, 0.14, 3, 0xffffff, lineCol());
      }
      for (let s = Math.ceil(c.s0 / 4) * 4; s < c.s1; s += 4) for (const side of [-1, 1]) {
        if (!ctx.other(p, side * (e + 0.6), s, { road: true })) dash(side * (e - 0.45), s, 0.12, 4.05, 0xffffff, 0.26);
        if (!ctx.track.cross.some((q) => q.def.right > 0 && Math.abs(s - q.sMain) < q.halfRoad + 2)) dash(side * (st.MH + 0.42), s, 0.12, 4.05, 0xffd23a, st.isOpen(s) ? 0.2 : 0.3);
      }
      return true;
    },

    dress(ctx) {
      const { track, main, job, frame, frameAt, C, B, F, S, glowV, glowH } = ctx, VY = st.VY, VW = st.VW, MH = st.MH;
      const P = (lat, s, y) => { const [x, z] = main.w(lat, s); return [x, y, z]; };
      /** A world-space quad wound so that it faces the direction n. */
      const quadN = (b, a, b2, c2, d, n, o) => {
        const ux = b2[0] - a[0], uy = b2[1] - a[1], uz = b2[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nx * n[0] + ny * n[1] + nz * n[2] > 0) b.quad(a, b2, c2, d, o); else b.quad(b2, a, d, c2, o);
      };
      // ---- 1. the viaduct over the median (a box girder under a deck with parapets), and the median itself, chunk by chunk ----
      for (const c of ctx.chunks) {
        if (c.path !== main) continue;
        job(main, (c.s0 + c.s1) / 2, () => {
          ctx.world();
          const n = Math.ceil((c.s1 - c.s0) / 5), ds = (c.s1 - c.s0) / n;
          const CONC = { color: 0x9a98a6, shade: 0 };
          for (let i = 0; i < n; i++) {
            const a = c.s0 + i * ds, b = a + ds, o = main.at((a + b) / 2, {}), rx = Math.cos(o.h), rz = Math.sin(o.h);
            const strip = (l0, y0, l1, y1, nrm, bright) => quadN(B.city, P(l0, a, y0), P(l0, b, y0), P(l1, b, y1), P(l1, a, y1), nrm, { ...CONC, bright });
            strip(-2, VY - 1.4, 2, VY - 1.4, [0, -1, 0], 0.5);                                       // girder soffit (lit from the street)
            for (const sd of [-1, 1]) {
              strip(sd * 2, VY - 1.4, sd * 2, VY, [sd * rx, 0, sd * rz], 0.42);                        // girder web
              strip(sd * 2, VY, sd * VW, VY, [0, -1, 0], 0.4);                                          // deck wing, from below
              strip(sd * VW, VY - 0.15, sd * VW, VY + 0.8, [sd * rx, 0, sd * rz], 0.52);               // parapet, outer face (low: the trains show over it)
            }
          }
          // the median: a planted concrete barrier between the pillars, except where it opens
          const m0 = Math.ceil(c.s0 / 5.5) * 5.5;
          for (let s = m0; s < c.s1 - 0.01; s += 5.5) {
            const mid = s + 2.75;
            if (st.isOpen(s + 0.3) || st.isOpen(mid) || st.isOpen(s + 5.2)) continue;
            const o = main.at(mid, {}), rx = Math.cos(o.h), rz = Math.sin(o.h), yel = Math.round(s / 5.5) % 2 === 0;
            const a = s, b = s + 5.5, KC = { color: yel ? 0xe8c020 : 0x1c1c22, bright: yel ? 0.5 : 0.8, shade: 0, uv: F.gloss };
            quadN(B.city, P(-1.25, a, 0.62), P(-1.25, b, 0.62), P(1.25, b, 0.62), P(1.25, a, 0.62), [0, 1, 0], { color: 0x8a8690, bright: 0.5, shade: 0, uv: F.pave });
            for (const sd of [-1, 1]) {
              quadN(B.city, P(sd * 1.25, a, 0), P(sd * 1.25, b, 0), P(sd * 1.25, b, 0.62), P(sd * 1.25, a, 0.62), [sd * rx, 0, sd * rz], KC);
              quadN(B.detail, P(sd * 0.8, a, 0.62), P(sd * 0.8, b, 0.62), P(sd * 0.8, b, 1.2), P(sd * 0.8, a, 1.2), [sd * rx, 0, sd * rz], { color: 0x1f6a38, bright: 0.42, shade: 0 }); // the hedge
            }
            quadN(B.detail, P(-0.8, a, 1.2), P(-0.8, b, 1.2), P(0.8, b, 1.2), P(0.8, a, 1.2), [0, 1, 0], { color: 0x2a8a48, bright: 0.4, shade: 0 });
            frame(main, mid);
            C.ob({ shape: 'box', x: 0, z: 0, hx: 1.3, hy: 0.62, hz: 2.85, friction: 0.12, restitution: 0.15 });
            ctx.world();
          }
          // the pillars that stand in this chunk
          for (const s of st.pillars) {
            if (s < c.s0 || s >= c.s1) continue;
            frame(main, s);
            ctx.placeKit(pillarKit, 0, 0);
            C.ob({ shape: 'box', x: 0, z: 0, hx: 1.12, hy: 5, hz: 1.42, friction: 0.15, restitution: 0.2 });
            if (st.isOpen(s)) { // in an opening: chevrons on the road either side, so the gap reads from a distance
              for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) B.lines.add(G.plane, { p: [sd * (0.5 + k * 0.2), 0.012, sd * 0 + 3.2 + k * 1.5], r: [-HALF_PI, 0, sd * 0.6], s: [0.22, 2.2, 1], color: 0xffd23a, bright: 0.34 });
              glowH(0, 0, 5, 16, 0xffd890, 0.1, 'dot');
            }
            ctx.world();
          }
        });
      }

      // ---- 2. the stations: a concourse over the whole road with stairs down to both pavements, the platforms above it ----
      for (const q of st.stations) job(main, q.s, (R) => {
        frame(main, q.s);
        const L = q.len, CL = L * 0.62, e = main.halfRoad, SX = e + 1.75, GREY = 0x8e8c9a, DARK = 0x23222e;
        B.city.add(G.box, { p: [0, 8.1, 0], s: [(e + 2.6) * 2, 1.0, CL], color: GREY, bright: 0.5 });                       // concourse slab
        for (const sx of [-1, 1]) {
          B.city.add(G.box, { p: [sx * (e + 2.5), 9.9, 0], s: [0.2, 2.6, CL], color: 0xbfe3ff, bright: 1.15, shade: 0 });             // its lit glazing
          B.city.add(G.box, { p: [sx * (e + 2.5), 11.3, 0], s: [0.5, 0.3, CL + 0.4], color: DARK });
          for (let z = -CL / 2; z <= CL / 2 + 0.01; z += CL / 12) B.detail.add(G.box, { p: [sx * (e + 2.62), 9.9, z], s: [0.1, 2.6, 0.16], color: DARK });
          for (const k of [-0.42, -0.14, 0.14, 0.42]) { // columns on the pavement
            B.city.add(G.cyl, { p: [sx * (e + 1.0), 3.8, k * CL], s: [0.34, 7.6, 0.34], color: GREY, bright: 0.55, shade: 0.4 });
            B.city.add(G.box, { p: [sx * (e + 1.0), 0.5, k * CL], s: [0.8, 1.0, 0.8], color: 0xe8c020, bright: 0.5, uv: F.gloss });
            C.ob({ shape: 'cyl', x: sx * (e + 1.0), z: k * CL, r: 0.42, hh: 3 });
          }
          B.city.add(G.box, { p: [sx * 6.35, VY + 2.2, 0], s: [0.16, 2.6, L], color: 0xffe2b0, bright: 1.05, shade: 0 });            // platform screens, lit from inside
          B.city.add(G.box, { p: [sx * 6.9, VY + 6.0, 0], s: [0.14, 0.32, L + 1.6], color: 0x8fe8ff, bright: 2.1, shade: 0 });         // the canopy's edge light
          for (let z = -L / 2 + 3; z <= L / 2 - 2.9; z += 10) B.detail.add(G.box, { p: [sx * 6.4, VY + 4.6, z], s: [0.2, 2.4, 0.2], color: DARK });
        }
        B.city.add(G.box, { p: [0, VY + 0.3, 0], s: [13.4, 0.6, L], color: GREY, bright: 0.46 });                          // platform level
        B.city.add(G.box, { p: [0, VY + 6.2, 0], s: [14, 0.4, L + 1.6], color: DARK, bright: 0.9 });                                    // canopy
        for (const x of [-9, -4, 4, 9]) B.city.add(G.box, { p: [x, 7.57, 0], s: [0.26, 0.06, CL * 0.86], color: 0xeaf4ff, bright: 3, shade: 0 }); // tube lights under the concourse
        for (const x of [-6.5, 6.5]) { glowH(x, 0, 12, CL, 0xcfe4ff, 0.2, 'dot'); glowH(x, CL * 0.5, 6, 26, 0xcfe4ff, 0.3); }
        glowV(0, 9.5, CL / 2 + 0.5, 34, 7, 0xbfe3ff, 0.14); glowV(0, VY + 4, L / 2 + 0.5, 20, 9, 0xffe2b0, 0.12);
        // the name, on the concourse's edges: towards whoever drives up either side
        const bw = 10.6, bh = bw * 110 / 768;
        for (const [x, zz, ry] of [[-6.6, CL / 2 + 0.16, 0], [6.6, -CL / 2 - 0.16, Math.PI]]) {
          dsigns.add(G.plane, { p: [x, 9.9, zz], r: [0, ry, 0], s: [bw, bh, 1], uv: AD[q.name], bright: 1.3 });
          B.city.add(G.box, { p: [x, 9.9, zz - Math.sign(zz) * 0.1], s: [bw + 0.3, bh + 0.3, 0.14], color: 0x070914 });
        }
        // stairs: four flights, from each pavement up to each end of the concourse
        const RUN = 12.4, RISE = 7.6, ang = Math.atan2(RISE, RUN), len = Math.hypot(RUN, RISE);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const z0 = sz * (CL / 2 + RUN / 2), x = sx * (SX + 0.75);
          B.city.add(G.box, { p: [x, RISE / 2 + 0.2, z0], r: [sz * ang, 0, 0], s: [1.5, 0.36, len], color: GREY, bright: 0.52 });
          for (const ex of [-0.75, 0.75]) B.detail.add(G.box, { p: [x + ex, RISE / 2 + 1.2, z0], r: [sz * ang, 0, 0], s: [0.06, 1.0, len], color: 0x30323e, bright: 0.9 });
          B.city.add(G.box, { p: [x, RISE / 2 + 2.9, z0], r: [sz * ang, 0, 0], s: [1.7, 0.1, len], color: DARK });                    // its little roof
          B.city.add(G.box, { p: [x, RISE / 2 + 2.82, z0], r: [sz * ang, 0, 0], s: [0.2, 0.05, len * 0.9], color: 0xeaf4ff, bright: 2.6, shade: 0 });
          C.ob({ shape: 'box', x, z: sz * (CL / 2 + 2.6), hx: 0.8, hy: 3, hz: 2.6 }); C.ob({ shape: 'box', x, z: sz * (CL / 2 + 7.6), hx: 0.8, hy: 1.5, hz: 2.4 });
          dsigns.add(G.plane, { p: [x - sx * 0.9, 3.4, sz * (CL / 2 + RUN + 0.6)], r: [0, sz > 0 ? 0 : Math.PI, 0], s: [2.4, 0.8, 1], uv: AD.sky, bright: 1.25 });
          B.detail.add(G.box, { p: [x - sx * 0.9, 1.7, sz * (CL / 2 + RUN + 0.5)], s: [0.1, 3.4, 0.1], color: 0x50545c });
          glowH(x - sx * 1.2, sz * (CL / 2 + RUN), 4, 5, 0xeaf4ff, 0.1, 'dot', 0.2);
        }
        for (let i = 0; i < 4; i++) C.person(i % 2 ? 'stand' : 'walk', (i < 2 ? -1 : 1) * (e + 2.3), (i % 2 ? -1 : 1) * CL * 0.2, R, 0, i < 2 ? Math.PI : 0);
      });

      // ---- 3. Soi Rodeo: a neon arch every few doors, bar tables at the edges of the lane, the big arch at its mouth ----
      for (const sc of track.shortcuts) {
        const p = sc.path, R = rng(9099);
        for (let s = 34, i = 0; s < p.len - 30; i++, s += 24 + R() * 8) {
          if (ctx.junction(p, 0, s, 3)) continue;
          const ss = s, ii = i;
          job(p, s, (R2) => {
            frame(p, ss);
            const x0 = p.halfRoad + 0.4, c1 = NEON[ii % NEON.length], c2 = NEON[(ii + 2) % NEON.length], big = ii === 0;
            for (const sx of [-1, 1]) { B.city.add(G.box, { p: [sx * x0, 2.6, 0], s: [0.14, 5.2, 0.14], color: 0x2a2830, bright: 0.9 }); C.ob({ shape: 'cyl', x: sx * x0, z: 0, r: 0.12, hh: 2.6 }); }
            const arc = (y, r) => [[-x0, 5.2, 0], [-x0 * 0.62, 5.2 + y * 0.7, 0], [0, 5.2 + y, 0], [x0 * 0.62, 5.2 + y * 0.7, 0], [x0, 5.2, 0]].map(([x, yy, z]) => [x, yy, z + r]);
            B.city.add(tube(arc(1.5, 0), 0.055, 5, false, 5), { color: c1, bright: 2.6, shade: 0 });
            B.city.add(tube(arc(1.15, 0.05), 0.04, 5, false, 5), { color: c2, bright: 2.4, shade: 0 });
            if (big) { // the soi's own name over its mouth
              for (const [zz, ry] of [[0.12, 0], [-0.12, Math.PI]]) dsigns.add(G.plane, { p: [0, 5.15, zz], r: [0, ry, 0], s: [6.6, 0.83, 1], uv: AD.arch, bright: 1.4 });
              B.city.add(G.box, { p: [0, 5.15, 0], s: [6.8, 0.95, 0.14], color: 0x100e16 });
            } else {
              const def = A.signs.filter((q) => !q.vertical)[ii % 8], k = 0.56;
              for (const [zz, ry] of [[0.1, 0], [-0.1, Math.PI]]) dsigns.add(G.plane, { p: [0, 5.55, zz], r: [0, ry, 0], s: [def.w * k, def.h * k, 1], uv: def.uv, bright: 1.25 });
              B.city.add(G.box, { p: [0, 5.55, 0], s: [def.w * k + 0.1, def.h * k + 0.1, 0.12], color: 0x100e16 });
            }
            glowV(0, 6, 0.2, 10, 3.6, c1, 0.2); glowH(0, 5, 5.5, 13, c1, 0.42); glowH(0, -4, 4, 8, c2, 0.2);
            // bar tables, stools and whoever is out for the evening
            const side = ii % 2 ? 1 : -1;
            if (ii % 3 !== 0) ctx.addTable(C, side * (2.3 + R2() * 0.3), -7 - R2() * 4, R2, 0, (R2() - 0.5) * 0.5);
            if (ii % 4 === 1) ctx.addTable(C, -side * (2.4 + R2() * 0.3), 6 + R2() * 3, R2, 0, (R2() - 0.5) * 0.5);
            if (ii % 5 === 3) { frameAt(...ctx.toW(side * (p.wall - 0.75), -12), p.at(ss, {}).h + side * HALF_PI); ctx.addStall(C, ctx.placeKit, pick(R2, ctx.stallKits), 0, 0, R2, { onRoad: false, tables: [] }); frame(p, ss); }
            if (R2() < 0.5) C.person('stand', -side * 4.0, -3, R2, 0, side > 0 ? Math.PI : 0);
          });
        }
        // on Sukhumvit, where the soi leaves: its name on a post at the kerb
        job(main, sc.sIn - 9, () => {
          frame(main, sc.sIn - 9);
          const x = -(main.halfRoad + 0.6);
          B.city.add(G.box, { p: [x, 3.4, 0], s: [0.14, 6.8, 0.14], color: 0x50545c, bright: 0.8 }); C.ob({ shape: 'cyl', x, z: 0, r: 0.1, hh: 3 });
          B.city.add(G.box, { p: [x + 3.6, 5.9, 0], s: [7.0, 1.02, 0.14], color: 0x100e16 });
          for (const [zz, ry] of [[0.09, 0], [-0.09, Math.PI]]) dsigns.add(G.plane, { p: [x + 3.6, 5.9, zz], r: [0, ry, 0], s: [6.8, 0.85, 1], uv: AD.arch, bright: 1.4 });
          glowV(x + 3.6, 5.9, 0.2, 11, 3.4, 0xff2e9a, 0.18); glowH(x + 4, 7, 6, 16, 0xff2e9a, 0.45);
        });
      }

      // ---- 4. the soi entrances off Sukhumvit: an arch of neon over each mouth, its number on a plate ----
      for (const c of track.cross) {
        if (c.def.heavy) continue;
        const s = c.len - main.wall - 2.5, key = c.name.replace('-', '');
        job(c, s, () => {
          frame(c, s);
          const x0 = c.halfRoad + 0.5, col = c.name === 'soi-11' ? 0x2ff3ff : 0xff2e9a;
          for (const sx of [-1, 1]) { B.city.add(G.box, { p: [sx * x0, 2.9, 0], s: [0.16, 5.8, 0.16], color: 0x2a2830, bright: 0.9 }); C.ob({ shape: 'cyl', x: sx * x0, z: 0, r: 0.12, hh: 2.9 }); }
          B.city.add(tube([[-x0, 5.8, 0], [-x0 * 0.6, 7.0, 0], [0, 7.4, 0], [x0 * 0.6, 7.0, 0], [x0, 5.8, 0]], 0.06, 5, false, 5), { color: col, bright: 2.6, shade: 0 });
          B.city.add(G.box, { p: [0, 5.75, 0], s: [x0 * 2, 0.12, 0.12], color: 0x2a2830 });
          for (const [zz, ry] of [[-0.1, Math.PI], [0.1, 0]]) dsigns.add(G.plane, { p: [0, 6.45, zz], r: [0, ry, 0], s: [2.2, 1.1, 1], uv: AD[key] || AD.soi11, bright: 1.3 });
          glowV(0, 6.6, -0.3, 11, 4, col, 0.2); glowH(0, -6, 6, 12, col, 0.4);
        });
      }

      // ---- 5. motorbike-taxi stands: an orange canopy at the kerb, a row of bikes, riders in orange vests ----
      const winKit = ctx.makeKit(ctx.kits, new Batch({ shade: 0.45, uv: S.grime, uvHot: S.white }), (b, rec) => {
        // (modelled for the right-hand side of the street, like the other kits: the kerb at x = 10 - sidewalk)
        const k0 = 10 - main.sidewalk, x = k0 + 1.0;
        for (const dz of [-1.5, 1.5]) for (const dx of [-0.6, 0.6]) b.add(G.box, { p: [x + dx, 1.25, dz], s: [0.06, 2.5, 0.06], color: 0x8a9098, bright: 0.8 });
        b.add(G.box, { p: [x, 2.56, 0], r: [0, 0, 0.1], s: [1.7, 0.06, 3.5], color: 0xff6a10, bright: 0.9, uv: S.canvas });
        b.add(G.box, { p: [x, 2.42, 0], s: [0.06, 0.04, 2.6], color: 0xf4fff8, bright: 3.2, shade: 0 });
        b.add(rbox(0.5, 0.42, 2.6, 0.05, 1), { p: [x + 0.55, 0.38, 0], color: 0x3a3a44, bright: 0.7 }); // the bench
        for (let k = 0; k < 4; k++) { // the bikes, nose to the road
          const bz = -1.6 + k * 0.82, bx = k0 + 0.1, col = [0xc01820, 0x1840a0, 0x202024, 0xe8e8e8][k];
          for (const wd of [-0.55, 0.55]) b.add(G.torus, { p: [bx + wd, 0.26, bz], r: [0, 0, 0], s: 0.26, color: 0x0a0a0c, shade: 0.2 });
          b.add(rbox(1.0, 0.3, 0.26, 0.1, 2), { p: [bx, 0.58, bz], color: col, bright: 0.55, uv: S.gloss });
          b.add(rbox(0.62, 0.1, 0.28, 0.04, 1), { p: [bx + 0.2, 0.79, bz], color: 0x101014, bright: 0.8 });
          b.add(rbox(0.14, 0.46, 0.34, 0.05, 1), { p: [bx - 0.42, 0.76, bz], r: [0, 0, 0.2], color: col, bright: 0.55, uv: S.gloss });
          b.add(G.box, { p: [bx - 0.44, 1.04, bz], s: [0.03, 0.03, 0.6], color: 0x30303a });
        }
        rec.glowV(x, 2.3, 0.2, 3.4, 2.4, 0xffd0a0, 0.3); rec.glowH(x - 0.6, 0, 5, 6, 0xffd0a0, 0.14, 'dot', 0.2);
      });
      for (const [z, side] of [[-84, -1], [-250, 1], [-470, -1], [-960, 1], [-1120, -1]]) {
        const s = track.sOfZ(z);
        if (!ctx.hasFront(main, side, s) || ctx.junction(main, side * (main.halfRoad + 1.5), s, 4)) continue;
        job(main, s, (R) => {
          frame(main, s, side);
          const k0 = side * (10 - main.sidewalk);
          ctx.placeKit(winKit, 0, 0, side < 0);
          C.ob({ shape: 'box', x: k0 + side * 0.6, z: 0, hx: 0.9, hy: 0.6, hz: 1.9 });
          dsigns.add(G.plane, { p: [k0 + side * 1.0, 3.25, side < 0 ? 1.9 : -1.9], r: [0, side < 0 ? 0 : Math.PI, 0], s: [2.4, 0.8, 1], uv: AD.win, bright: 1.2 });
          C.person('win', k0 + side * 2.0, side * 0.4, R, 0, side > 0 ? HALF_PI : -HALF_PI);
        });
      }

      // ---- 6. billboards on masts at the roadside ----
      [[-225, 1, 'ad2'], [-610, -1, 'ad0'], [-890, 1, 'ad3'], [-1010, -1, 'ad1']].forEach(([z, side, key]) => {
        const s = track.sOfZ(z);
        job(main, s, () => {
          frame(main, s, side);
          const fz = side < 0 ? 1 : -1, x = side * 9.3, bw = 9, bh = 4.5, y = 12.5;
          B.city.add(G.cyl, { p: [x, 5.2, 0], s: [0.3, 10.4, 0.3], color: 0x50545c, bright: 0.7 }); C.ob({ shape: 'cyl', x, z: 0, r: 0.34, hh: 3 });
          B.city.add(G.box, { p: [x - side * (bw / 2 - 0.6), y, 0], s: [bw + 0.4, bh + 0.4, 0.4], color: 0x0c0c12 });
          dsigns.add(G.plane, { p: [x - side * (bw / 2 - 0.6), y, fz * 0.22], r: [0, fz > 0 ? 0 : Math.PI, 0], s: [bw, bh, 1], uv: AD[key], bright: 1.35 });
          for (const dx of [-3, 0, 3]) B.detail.add(G.box, { p: [x - side * (bw / 2 - 0.6) + dx, y - bh / 2 - 0.5, fz * 0.8], s: [0.3, 0.14, 0.5], color: 0xfff4e0, bright: 3, shade: 0 });
          glowV(x - side * (bw / 2 - 0.6), y, fz * 0.4, bw * 1.8, bh * 2, 0xbfd8ff, 0.14);
        });
      });

      // ---- 7. the junctions: signal masts (the lamps themselves are switched: finish()), the far side's zebra and stop
      // line, and at Asok floodlights on the four corners and the junction's name over the road ----
      sigB = [];
      track.cross.forEach((c, ci) => {
        const zA = c.sMain - c.wall - 5, zB = c.sMain + c.wall + 5, e = main.halfRoad, sig = { red: new Batch(), green: new Batch(), c };
        sigB.push(sig);
        job(main, c.sMain, (R) => {
          for (const [s, side, fz] of [[zA - 3.4, -1, 1], [zB + 3.4, 1, -1]]) { // one mast per side, on the kerb, its arm out over that side's lanes
            frame(main, s);
            const x = side * (e + 0.7), ax = side * (e - 7.6);
            B.city.add(G.cyl, { p: [x, 3.3, 0], s: [0.13, 6.6, 0.13], color: 0x3a3c46, bright: 0.8 }); C.ob({ shape: 'cyl', x, z: 0, r: 0.16, hh: 3 });
            B.city.add(G.box, { p: [(x + ax) / 2, 6.5, 0], s: [Math.abs(x - ax), 0.14, 0.14], color: 0x3a3c46, bright: 0.8 });
            for (const hx of [ax + side * 0.5, ax + side * 4.4, x]) {
              const hy = hx === x ? 3.4 : 6.0;
              B.city.add(rbox(0.42, 1.2, 0.3, 0.06, 1), { p: [hx, hy, 0], color: 0x101014 });
              B.city.add(G.box, { p: [hx, hy, -fz * 0.2], s: [0.7, 1.5, 0.05], color: 0xe8c020, bright: 0.4 });
              for (const [bt, dy, col] of [[sig.red, 0.36, 0xff2a20], [sig.green, -0.36, 0x30ff70]]) {
                bt.add(G.plane, { p: [hx, hy + dy, fz * 0.17], r: [0, fz > 0 ? 0 : Math.PI, 0], s: [0.5, 0.5, 1], color: col, bright: 3.2, uv: ctx.GL.dot });
                bt.add(G.plane, { p: [hx, hy + dy, fz * 0.2], r: [0, fz > 0 ? 0 : Math.PI, 0], s: [2.6, 2.6, 1], color: col, bright: 0.7, uv: ctx.GL.dot });
              }
            }
          }
          // the far side's zebra and stop line (city.js paints the near side's)
          frame(main, zB);
          for (let x = 1; x <= e - 1 + 0.01; x += 1) B.lines.add(G.plane, { p: [x, 0.012, 0], r: FLAT, s: [0.5, 3.6, 1], color: 0xffffff, bright: 0.32 + R() * 0.1 });
          for (let x = -(e - 1); x <= -1 + 0.01; x += 1) B.lines.add(G.plane, { p: [x, 0.012, 0], r: FLAT, s: [0.5, 3.6, 1], color: 0xffffff, bright: 0.3 });
          B.lines.add(G.plane, { p: [(e - 1) / 2 + 0.5, 0.012, -3.2], r: FLAT, s: [e - 1, 0.4, 1], color: 0xffffff, bright: 0.32 });
          if (!c.def.heavy) return;
          frame(main, c.sMain);
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // floodlights on the four corners
            const x = sx * (e + 1.2), z = sz * (c.halfRoad + 1.4);
            B.city.add(G.cyl, { p: [x, 7, z], s: [0.2, 14, 0.2], color: 0x50545c, bright: 0.7 }); C.ob({ shape: 'cyl', x, z, r: 0.24, hh: 3 });
            B.city.add(rbox(1.5, 0.3, 0.7, 0.06, 1), { p: [x - sx * 0.6, 14, z - sz * 0.3], color: 0xfff4e0, bright: 4.2, shade: 0 });
            glowV(x - sx * 0.6, 13.8, z, 7, 7, 0xfff0d8, 0.42);
            glowH(sx * e * 0.5, sz * c.halfRoad * 0.5, e * 1.2, c.halfRoad * 1.6, 0xfff0d8, 0.16, 'dot');
          }
          glowH(0, 0, e * 2.4, c.wall * 2.6, 0xffe8d0, 0.12, 'dot');
          // box-junction hatching
          for (let k = -4; k <= 4; k++) B.lines.add(G.plane, { p: [k * 2.4, 0.012, 0], r: [-HALF_PI, 0, 0.78], s: [0.14, c.halfRoad * 2.3, 1], color: 0xffd23a, bright: 0.22 });
          // its name over the near side, on an arm from the kerb
          frame(main, zA - 30);
          const x = -(e + 0.7);
          B.city.add(G.cyl, { p: [x, 3.9, 0], s: [0.16, 7.8, 0.16], color: 0x50545c, bright: 0.8 }); C.ob({ shape: 'cyl', x, z: 0, r: 0.18, hh: 3 });
          B.city.add(G.box, { p: [x + 3.6, 7.3, 0], s: [7.2, 0.18, 0.18], color: 0x50545c, bright: 0.8 });
          B.city.add(G.box, { p: [x + 5.4, 6.1, 0], s: [4.4, 2.34, 0.12], color: 0x0c0c12 });
          dsigns.add(G.plane, { p: [x + 5.4, 6.1, 0.08], s: [4.2, 2.22, 1], uv: AD.asokPlate, bright: 1.15 });
          void ci;
        });
      });
    },

    /** The whole-route pieces, once the chunks are built. */
    finish(ctx) {
      const { track, main, M: MM } = ctx, DD = track.desc.district, TR = DD.train, VY = st.VY;
      const objects = [];
      const dmesh = dsigns.build(ART.mat, 'signsDistrict');
      if (dmesh) { dmesh.frustumCulled = false; dmesh.matrixAutoUpdate = false; objects.push(dmesh); }
      pillarSet.finish(0); objects.push(pillarSet.group);
      // the signal lamps: two small additive meshes per junction, one of them drawn
      const signals = sigB.map((q) => {
        const red = q.red.build(MM.glow, 'signalRed'), green = q.green.build(MM.glow, 'signalGreen');
        for (const m of [red, green]) { m.matrixAutoUpdate = false; m.renderOrder = 3; m.layers.set(1); objects.push(m); }
        green.visible = false;
        return { c: q.c, red, green, X: null };
      });
      // ---- the Skytrain: lit cars running along the viaduct, both ways. One instanced mesh for all of them. ----
      const cb = ctx.B.mk(), CL = 21.4;
      cb.add(rbox(2.96, 3.5, CL, 0.32, 2), { p: [0, 2.05, 0], color: 0xe8ecf4, bright: 1.05, shade: 0.35 });
      cb.add(G.box, { p: [0, 2.6, 0], s: [3.0, 1.25, CL - 2.2], color: 0xfff0cc, bright: 2.8, shade: 0 });    // the windows: a band of light
      cb.add(G.box, { p: [0, 1.5, 0], s: [3.0, 0.34, CL - 0.3], color: 0x2a6af0, bright: 1.5, shade: 0 });
      cb.add(G.box, { p: [0, 1.12, 0], s: [3.0, 0.2, CL - 0.3], color: 0xff3a2a, bright: 1.5, shade: 0 });
      for (let k = -3; k <= 3; k++) cb.add(G.box, { p: [0, 2.3, k * 3.0], s: [3.02, 2.0, 0.6], color: 0xc8ccd6, bright: 0.9 }); // doors / pillars between the windows
      for (const e of [-1, 1]) cb.add(G.box, { p: [0, 1.2, e * (CL / 2 + 0.02)], s: [2.2, 0.3, 0.06], color: 0xfff4e0, bright: 3.2, shade: 0 }); // head / tail lights
      cb.add(G.box, { p: [0, 0.15, 0], s: [2.4, 0.5, CL - 1], color: 0x15151c });
      const cars = TR.cars, trains = [{ dir: 1, lat: -3.0, ph: 0.1 }, { dir: 1, lat: -3.0, ph: 0.43 }, { dir: 1, lat: -3.0, ph: 0.77 }, { dir: -1, lat: 3.0, ph: 0.3 }];
      // (the tracks run along the edges of the deck: from the street a train shows over the low parapet. Three go the race's way, faster
      // than the tuk-tuk, so one comes past every minute or so; one comes the other way, seen from the far side of the road.)
      const N = cars * trains.length;
      const train = new THREE.InstancedMesh(cb.geometry(), MM.city, N);
      train.name = 'skytrain'; train.frustumCulled = false; train.matrixAutoUpdate = false; train.layers.set(1); train.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      objects.push(train);
      const span = main.len + 500, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), o = {};
      let time = 7;
      const api = {
        objects, train, trains, signals, pillarSet, suk: st, rumble: 0, time: () => time,
        /** Where each train is (s along the main road), for the test rig. */
        where: () => trains.map((t) => t.s),
        setQuality(lit) { pillarSet.setMaterial(lit ? MM.city : MM.cityBasic); train.material = lit ? MM.city : MM.cityBasic; },
        update(dt, camera, traffic) {
          time += dt;
          const cx = camera.position.x, cz = camera.position.z;
          camera.getWorldDirection(pv); const fl = Math.hypot(pv.x, pv.z) || 1;
          pillarSet.update(cx, cz, 300, pv.x / fl, pv.z / fl);
          let n = 0, near = 1e9;
          for (const t of trains) {
            const u = ((time * TR.speed) / span + t.ph) % 1;
            t.s = t.dir > 0 ? -250 + u * span : main.len + 250 - u * span;
            for (let k = 0; k < cars; k++) {
              const s = t.s - t.dir * k * (CL + 0.8), w = main.w(t.lat, s), h = main.at(s, o).h;
              m4.compose(pv.set(w[0], VY + 0.8, w[1]), q.setFromAxisAngle(up, -h), one); train.setMatrixAt(n++, m4);
              const d = Math.hypot(w[0] - cx, w[1] - cz); if (d < near) near = d;
            }
          }
          train.instanceMatrix.needsUpdate = true;
          api.rumble = Math.max(0, Math.min(1, 1 - (near - 14) / 150));
          if (traffic) for (const g of signals) {
            if (!g.X) g.X = traffic.crossings.find((X) => X.c === g.c) || null;
            const red = !!(g.X && g.X.red);
            if (g.red.visible !== red) { g.red.visible = red; g.green.visible = !red; }
          }
        },
        dispose() { /* (the meshes are in the city's group: city.dispose() frees them; the atlas and its material are kept) */ },
      };
      return api;
    },
  };
  return D;
}
