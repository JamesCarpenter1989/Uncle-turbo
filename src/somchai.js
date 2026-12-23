// somchai.js — Uncle Turbo himself, at realistic proportions for a stocky man of fifty:
// sculpted head (skull, brow, nose, jaw, ears) on a thick neck, gold-rimmed aviators with
// mirror lenses, ribbed white vest over a heavy torso, sak yant on his arms, shoulders and back,
// a three-baht gold chain with a Buddha amulet, a gold watch, fingers wrapped round the grips.
// One mesh on its own character atlas (chartex.js) -> one draw call. Authored in the tuk-tuk's
// body space (forward = -Z), seated on the driver's seat, hands on the handlebar grips.
import * as THREE from 'three';
import { Batch, G, MAT, rbox, tube, ringLoft, smoothRings } from './kit.js';
import { headGeo, earParts } from './human.js';

const HP = Math.PI / 2;
const lerp = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];

export function buildSomchai(M, tex) {
  const C = tex.chara.rects;
  const b = new Batch({ pbr: true, uv: C.white, m: MAT.skin });
  const SKIN = [0.62, 0, 0, 0.05], SWEAT = [0.52, 0, 0, 0.16], CLOTH = [0.92, 0, 0], GOLD = [0.24, 1, 0, 0];
  const skin = (geom, tile, o = {}) => b.add(geom, { uv: tile, color: 0xffffff, m: SKIN, ...o });
  const gold = (geom, o = {}) => b.add(geom, { uv: C.gold, color: 0xffc23a, m: GOLD, ...o });

  // ---- pelvis in shorts, thighs, calves, feet in flip-flops ------------------
  b.add(ringLoft([
    { c: [0, 0.655, -0.4], rx: 0.2, rz: 0.15, n: 2.6 }, { c: [0, 0.72, -0.4], rx: 0.228, rz: 0.168, rzF: 0.19, n: 2.6 }, { c: [0, 0.82, -0.405], rx: 0.224, rz: 0.168, rzF: 0.215, n: 2.4 },
  ], 24, [0, 0, 1]), { uv: C.shorts, color: 0xffffff, m: CLOTH });
  for (const s of [-1, 1]) {
    const hip = [s * 0.115, 0.775, -0.45], knee = [s * 0.215, 0.8, -0.86], ankle = [s * 0.205, 0.5, -0.955];
    b.add(ringLoft([
      { c: lerp(hip, knee, -0.05), rx: 0.112, rz: 0.105 }, { c: lerp(hip, knee, 0.35), rx: 0.112, rz: 0.102 }, { c: lerp(hip, knee, 0.7), rx: 0.1, rz: 0.094 }, { c: lerp(hip, knee, 0.8), rx: 0.098, rz: 0.092, cap: 0.05 },
    ], 16, [0, 1, 0]), { uv: C.shorts, color: 0xffffff, m: CLOTH });
    skin(ringLoft([{ c: lerp(hip, knee, 0.7), rx: 0.082, rz: 0.078 }, { c: lerp(hip, knee, 0.92), rx: 0.072, rz: 0.07 }, { c: lerp(hip, knee, 1.04), rx: 0.064, rz: 0.066, cap: 0.8 }], 14, [0, 1, 0]), C.leg);
    skin(ringLoft([{ c: lerp(knee, ankle, -0.06), rx: 0.064, rz: 0.066, cap: 0.8 }, { c: lerp(knee, ankle, 0.3), rx: 0.064, rz: 0.07 }, { c: lerp(knee, ankle, 0.7), rx: 0.048, rz: 0.05 }, { c: ankle, rx: 0.04, rz: 0.044 }], 14, [0, 0.3, -1]), C.leg);
    // foot + flip-flop (sole, toe post, two straps)
    const fx = s * 0.205;
    skin(ringLoft([{ c: [fx, 0.475, -0.93], rx: 0.036, rz: 0.04 }, { c: [fx, 0.455, -0.99], rx: 0.045, rz: 0.034 }, { c: [fx, 0.44, -1.07], rx: 0.05, rz: 0.022 }, { c: [fx, 0.435, -1.115], rx: 0.044, rz: 0.016, cap: 0.9 }], 12, [0, 1, 0]), C.skin);
    b.add(rbox(0.105, 0.022, 0.275, 0.01, 2), { p: [fx, 0.414, -1.01], uv: C.sole, color: 0x1a58b0, m: [0.8, 0, 0] });
    for (const t of [-1, 1]) b.add(tube([[fx, 0.43, -1.085], [fx + t * 0.03, 0.462, -1.03], [fx + t * 0.05, 0.43, -0.97]], 0.0055, 5), { uv: C.white, color: 0x1a58b0, m: [0.6, 0, 0] });
  }

  // ---- torso: heavy belly, deep chest, sloping trapezius ---------------------
  const TR = [ // y, half width, half depth back, half depth front, centre z
    [0.7, 0.2, 0.15, 0.16, -0.4], [0.78, 0.215, 0.162, 0.195, -0.405], [0.9, 0.217, 0.158, 0.235, -0.41], [1.02, 0.212, 0.152, 0.24, -0.415],
    [1.13, 0.216, 0.15, 0.218, -0.42], [1.23, 0.226, 0.15, 0.192, -0.427], [1.31, 0.226, 0.146, 0.165, -0.433], [1.365, 0.19, 0.122, 0.125, -0.438],
    [1.405, 0.128, 0.094, 0.092, -0.443], [1.432, 0.088, 0.08, 0.076, -0.447],
  ];
  // extra rings between the stations so the silhouette is smooth
  const rings = [];
  for (let i = 0; i < TR.length - 1; i++) for (const t of i === TR.length - 2 ? [0, 0.5, 1] : [0, 0.5]) {
    const a = TR[i], c = TR[i + 1], e = t * t * (3 - 2 * t), y = a[0] + (c[0] - a[0]) * t, mix = (k) => a[k] + (c[k] - a[k]) * e;
    rings.push({ c: [0, y, mix(4)], rx: mix(1), rz: mix(2), rzF: mix(3), n: 2.35, v: (y - 0.7) / 0.732 });
  }
  b.add(ringLoft(rings, 40, [0, 0, 1], false), { uv: C.torso, color: 0xffffff, m: [0.74, 0, 0, 0.1] });

  // ---- neck, head, ears ---------------------------------------------------------
  skin(ringLoft([{ c: [0, 1.405, -0.445], rx: 0.082, rz: 0.084 }, { c: [0, 1.46, -0.455], rx: 0.071, rz: 0.077 }, { c: [0, 1.53, -0.468], rx: 0.068, rz: 0.072 }], 20, [0, 0, 1], false), C.skin);
  const HY = 1.602, HZ = -0.478;
  skin(headGeo({ w: 0.0835, h: 0.128, d: 0.106, jaw: 0.9, nu: 64, nv: 44 }), C.head, { p: [0, HY, HZ], m: SWEAT });
  for (const s of [-1, 1]) for (const e of earParts(s, 1.12, 14)) {
    const p = e.o.p ?? [0, 0, 0];
    skin(e.geom, C.skin, { p: [s * 0.0885 + p[0], HY - 0.006 + p[1], HZ + 0.014 + p[2]], r: e.o.r, s: e.o.s, color: e.inner ? 0xc08a78 : 0xf0d0c4 });
  }

  // ---- gold-rimmed aviators: mirror lenses, double bridge, arms hooked over the ears ----
  const EY = HY + 0.012, EZ = HZ - 0.112;
  for (const s of [-1, 1]) {
    const lx = s * 0.0345, rot = [0.06, -s * 0.16, 0];
    b.add(G.sph, { p: [lx, EY - 0.002, EZ], r: rot, s: [0.0275, 0.0228, 0.0035], uv: C.lens, color: 0xffffff, m: [0.03, 1, 0, 1] });
    gold(new THREE.TorusGeometry(1, 0.075, 6, 28), { p: [lx, EY - 0.002, EZ], r: rot, s: [0.0282, 0.0235, 0.03] });
    b.limb([s * 0.062, EY + 0.006, EZ + 0.006], [s * 0.0895, EY + 0.012, HZ + 0.012], 0.0022, 0.0022, { uv: C.gold, color: 0xffc23a, m: GOLD, segs: 6 });
    b.add(tube([[s * 0.0895, EY + 0.012, HZ + 0.012], [s * 0.0915, EY + 0.008, HZ + 0.034], [s * 0.088, EY - 0.016, HZ + 0.044]], 0.0026, 5), { uv: C.white, color: 0x1a1410, m: [0.4, 0, 0] });
    b.add(G.sph8, { p: [s * 0.011, EY - 0.012, EZ + 0.006], s: [0.004, 0.007, 0.004], uv: C.white, color: 0xe8e0d0, m: [0.3, 0, 0] }); // nose pad
  }
  for (const dy of [0.012, 0.002]) b.limb([-0.012, EY + dy, EZ - 0.001], [0.012, EY + dy, EZ - 0.001], 0.0018, 0.0018, { uv: C.gold, color: 0xffc23a, m: GOLD, segs: 6 });

  // ---- arms: deltoid, biceps, elbow, forearm, wrist --------------------------
  for (const s of [-1, 1]) {
    const sh = [s * 0.236, 1.335, -0.427], el = [s * 0.345, 1.07, -0.555], wr = [s * 0.366, 1.186, -0.798];
    const back = [s * 0.55, 0.45, 0.7];
    b.add(ringLoft(smoothRings([
      // the deltoid grows out of the trapezius (the first rings are inside the torso), then biceps, elbow, forearm, wrist
      { c: [s * 0.15, 1.372, -0.434], rx: 0.05, rz: 0.066, v: 1 }, { c: [s * 0.205, 1.362, -0.431], rx: 0.066, rz: 0.076, v: 0.97 },
      { c: [s * 0.243, 1.322, -0.429], rx: 0.075, rz: 0.082, v: 0.92 }, { c: lerp(sh, el, 0.3), rx: 0.07, rz: 0.076, rzF: 0.07, v: 0.8 }, { c: lerp(sh, el, 0.6), rx: 0.063, rz: 0.07, rzF: 0.064, v: 0.63 },
      { c: lerp(sh, el, 0.86), rx: 0.053, rz: 0.057, v: 0.5 }, { c: [el[0], el[1] - 0.004, el[2] + 0.004], rx: 0.05, rz: 0.054, v: 0.443 },
      { c: lerp(el, wr, 0.2), rx: 0.055, rz: 0.052, v: 0.36 }, { c: lerp(el, wr, 0.55), rx: 0.048, rz: 0.044, v: 0.2 }, { c: lerp(el, wr, 0.88), rx: 0.037, rz: 0.031, v: 0.05 }, { c: wr, rx: 0.035, rz: 0.027, v: 0 },
    ], 3), 24, back, false), { uv: s < 0 ? C.armL : C.armR, color: 0xffffff, m: SKIN });

    // hand on the grip. The grip runs along X at (±0.3..0.43, ~1.19, ~-0.91) in body space.
    const gx = s * 0.366, gy = 1.191, gz = -0.912, rr = 0.0395;
    const at = (dx, deg, rad = rr) => { const a = (deg * Math.PI) / 180; return [gx + s * dx, gy + Math.sin(a) * rad - dx * 0.115, gz + Math.cos(a) * rad + dx * 0.115]; };
    // back of the hand: wrist -> knuckles
    skin(ringLoft([{ c: wr, rx: 0.036, rz: 0.027 }, { c: lerp(wr, at(0, 58, rr + 0.004), 0.5), rx: 0.046, rz: 0.021 }, { c: at(0, 58, rr + 0.002), rx: 0.048, rz: 0.017, cap: 0.3 }], 14, [0, 0.8, 0.6]), C.hand);
    for (let i = 0; i < 4; i++) { // four fingers curled over the top and under the bar, with knuckles
      const dx = -0.036 + i * 0.024, len = i === 3 ? 0.86 : 1, ra = i === 3 ? 0.0098 : 0.0112;
      const k0 = at(dx, 56, rr + 0.002), k1 = at(dx, 56 + 76 * len), k2 = at(dx, 56 + 138 * len), k3 = at(dx, 56 + 190 * len, rr - 0.002);
      b.limb(k0, k1, ra * 1.06, ra, { uv: C.hand, color: 0xffffff, m: SKIN, segs: 8 });
      b.limb(k1, k2, ra, ra * 0.92, { uv: C.hand, color: 0xffffff, m: SKIN, segs: 8 });
      b.limb(k2, k3, ra * 0.92, ra * 0.8, { uv: C.finger, color: 0xffffff, m: SKIN, segs: 8 });
      skin(G.sph8, C.hand, { p: at(dx, 58, rr + 0.0045), s: [0.0125, 0.0085, 0.0125], color: 0xf0d8cc });
    }
    // thumb round the underside
    const t0 = [wr[0] - s * 0.03, wr[1] - 0.012, wr[2] - 0.035], t1 = [gx - s * 0.05, gy - 0.02, gz + 0.03], t2 = [gx - s * 0.05, gy - 0.04, gz - 0.008];
    b.limb(t0, t1, 0.016, 0.0135, { uv: C.hand, color: 0xffffff, m: SKIN, segs: 8 });
    b.limb(t1, t2, 0.0135, 0.0115, { uv: C.finger, color: 0xffffff, m: SKIN, segs: 8 });
    // wrists: gold watch (left), gold bracelet + string of beads (right)
    const dir = new THREE.Vector3(wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const wp = lerp(el, wr, 0.9);
    if (s < 0) {
      gold(new THREE.TorusGeometry(1, 0.16, 6, 24), { p: wp, q, s: [0.039, 0.034, 0.05] });
      const up = new THREE.Vector3(s * 0.4, 0.75, 0.5).addScaledVector(dir, -dir.dot(new THREE.Vector3(s * 0.4, 0.75, 0.5))).normalize();
      const cp = [wp[0] + up.x * 0.034, wp[1] + up.y * 0.034, wp[2] + up.z * 0.034];
      const qf = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      gold(G.cyl24, { p: cp, q: qf, s: [0.021, 0.009, 0.021] });
      b.add(G.cyl24, { p: [cp[0] + up.x * 0.0052, cp[1] + up.y * 0.0052, cp[2] + up.z * 0.0052], q: qf, s: [0.0165, 0.001, 0.0165], uv: C.white, color: 0x0c1a14, m: [0.05, 0.6, 0, 1] });
    } else {
      gold(new THREE.TorusGeometry(1, 0.09, 6, 24), { p: wp, q, s: [0.038, 0.033, 0.04] });
      const bp = lerp(el, wr, 0.8);
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, v = new THREE.Vector3(Math.cos(a) * 0.042, Math.sin(a) * 0.037, 0).applyQuaternion(q); b.add(G.sph8, { p: [bp[0] + v.x, bp[1] + v.y, bp[2] + v.z], s: 0.0075, uv: C.white, color: i % 7 ? 0x3a2412 : 0xffc23a, m: i % 7 ? [0.3, 0, 0, 0.6] : GOLD }); }
    }
  }

  // ---- three-baht gold chain: real links, over the nape and down the chest; Buddha amulet ----
  {
    const pts = [[0, 1.447, -0.352], [0.07, 1.44, -0.385], [0.108, 1.425, -0.455], [0.094, 1.385, -0.535], [0.052, 1.315, -0.598], [0, 1.268, -0.621], [-0.052, 1.315, -0.598], [-0.094, 1.385, -0.535], [-0.108, 1.425, -0.455], [-0.07, 1.44, -0.385]];
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.5);
    const N = 74, link = new THREE.TorusGeometry(1, 0.3, 5, 10);
    const T = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), mid = new THREE.Vector3(0, 1.38, -0.46), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const p = curve.getPointAt(i / N); curve.getTangentAt(i / N, T);
      Nn.copy(p).sub(mid).addScaledVector(T, -T.dot(Nn.copy(p).sub(mid))).normalize(); // away from the neck
      Bn.crossVectors(T, Nn);
      if (i % 2) m4.makeBasis(T, Nn, Bn); else m4.makeBasis(T, Bn, Nn.clone().negate());
      q.setFromRotationMatrix(m4);
      gold(link, { p: [p.x, p.y, p.z], q, s: [0.0078, 0.0052, 0.0052] });
    }
    gold(new THREE.TorusGeometry(1, 0.22, 5, 12), { p: [0, 1.258, -0.626], r: [0, HP, 0], s: 0.0075 });
    const ar = [0.42, 0, 0];
    gold(rbox(0.04, 0.052, 0.009, 0.004, 2), { p: [0, 1.224, -0.636], r: ar });
    b.add(G.plane, { p: [0, 1.224, -0.636], r: [0.42, Math.PI, 0], lift: 0.0052, s: [0.033, 0.045, 1], uv: C.amulet, color: 0xffffff, m: [0.5, 0, 0, 1] });
  }
  const mesh = b.build(M.chara, 'driver');
  return mesh;
}
