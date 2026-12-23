// human.js — people. A sculpted head, ears and hands shared by the hero driver
// (somchai.js) and by the street's pedestrians, plus addPerson(): a rounded,
// textured figure (skinned limbs and torso, clothes from the people tiles, face,
// hair) that is merged into a batch like everything else.
//
// Pedestrians are animated in the vertex shader (materials.js: M.people) from two
// per-vertex attributes written here:
//   anim = [pivotX, pivotZ, phase, walkSpeed]   who the vertex belongs to
//   rig  = [part, pivotY, side, pivotY2]        which joint it turns about
//          part 0 body / head, 1 thigh, 2 shin + foot (pivotY2 = knee),
//               3 upper arm, 4 forearm + hand (pivotY2 = elbow), 10 seated (sways above pivotY)
import * as THREE from 'three';
import { G, rbox, pick, ringLoft } from './kit.js';

const _cache = new Map();
const cached = (key, make) => { let g = _cache.get(key); if (!g) { g = make(); _cache.set(key, g); } return g; };
const gs = (dx, dy, dz, cx, cy, cz, s) => { const x = dx - cx, y = dy - cy, z = dz - cz; return Math.exp(-(x * x + y * y + z * z) / (2 * s * s)); };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Sculpted head, facing -Z, centred on the origin at ear height. Built from a sphere whose radius is
 * pushed about by soft bumps: cranium and occiput, brow ridge, eye sockets, nose, cheekbones, lips,
 * chin, jaw corners; the lower half is sheared forward so the jaw hangs under the face and the skull
 * tucks in to the neck behind.
 * uv: u = angle round the head (0.5 = face, seam at the back), v = height (1 = crown).
 * o: { w, h, d: half sizes; nu, nv: grid; jaw: heaviness of the jaw / jowls (0..1); nose: 0..1 }
 */
export function headGeo(o = {}) {
  const W = o.w ?? 0.078, H = o.h ?? 0.12, D = o.d ?? 0.098, NU = o.nu ?? 56, NV = o.nv ?? 40;
  const jaw = Math.round((o.jaw ?? 0.5) * 5) / 5, nose = o.nose ?? 1, fine = NU >= 32;
  return cached(`head${W}|${H}|${D}|${NU}|${NV}|${jaw}|${nose}`, () => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= NV; i++) {
      const ph = Math.PI * (i / NV), dy = Math.cos(ph), sr = Math.sin(ph);
      for (let j = 0; j <= NU; j++) {
        const t = j / NU - 0.5, th = Math.PI * 2 * t - (fine ? 0.38 * Math.sin(Math.PI * 2 * t) : 0); // finer mesh over the face
        const dx = sr * Math.sin(th), dz = -sr * Math.cos(th), ax = Math.abs(dx);
        const front = sstep(0.35, 0.8, -dz);
        let r = 1;
        r += 0.07 * gs(dx, dy, dz, 0, 0.12, 1, 0.55);                       // occiput
        r -= 0.2 * gs(dx, dy, dz, 0, -0.78, 0.63, 0.36);                    // skull tucks in above the nape
        r += 0.025 * gs(dx, dy, dz, 0, 0.55, -0.83, 0.35);                  // forehead
        r += 0.05 * Math.exp(-(((dy - 0.2) / 0.075) ** 2)) * front * (1 - 0.5 * gs(ax, 0, 0, 0, 0, 0, 0.1)); // brow ridge
        r -= 0.065 * gs(ax, dy, dz, 0.37, 0.085, -0.92, 0.13);              // eye sockets
        r += nose * (fine ? 0.25 : 0.16) * Math.exp(-(dx * dx) / (2 * (fine ? 0.085 : 0.16) ** 2) - ((dy + 0.12) ** 2) / (2 * 0.11 ** 2)) * sstep(0, 0.6, -dz); // nose
        r += nose * 0.07 * Math.exp(-(dx * dx) / (2 * 0.06 ** 2) - ((dy - 0.05) ** 2) / (2 * 0.13 ** 2)) * sstep(0, 0.6, -dz);                                   // bridge
        r += 0.05 * gs(ax, dy, dz, 0.6, -0.06, -0.78, 0.2);                 // cheekbones
        r += 0.05 * Math.exp(-(dx * dx) / (2 * 0.2 ** 2) - ((dy + 0.45) ** 2) / (2 * 0.085 ** 2)) * sstep(0, 0.6, -dz); // mouth
        r += (0.07 + 0.06 * jaw) * gs(dx, dy, dz, 0, -0.8, -0.6, 0.22);     // chin
        r += (0.05 + 0.12 * jaw) * gs(ax, dy, dz, 0.72, -0.56, -0.12, 0.28); // jaw corners / jowls
        r += 0.1 * jaw * gs(dx, dy, dz, 0, -0.93, -0.25, 0.33);             // fullness under the chin
        r -= 0.02 * gs(ax, dy, dz, 0.9, 0.28, -0.42, 0.2);                  // temples
        let x = W * dx * r, y = H * dy * r, z = D * dz * r;
        if (dy < 0) z -= 0.33 * D * dy * dy;                                // the face hangs forward of the neck
        pos.push(x, y, z);
        uv.push(th / (Math.PI * 2) + 0.5, 0.5 + 0.5 * dy);
      }
    }
    const S = NU + 1;
    for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) {
      const a = i * S + j, b = a + 1, c = a + S, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    for (let i = 0; i <= NV; i++) { // weld the seam's normals
      const a = i * S, b = a + NU, nx = nor.getX(a) + nor.getX(b), ny = nor.getY(a) + nor.getY(b), nz = nor.getZ(a) + nor.getZ(b), l = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(a, nx / l, ny / l, nz / l); nor.setXYZ(b, nx / l, ny / l, nz / l);
    }
    // make sure it faces outwards
    let dot = 0; const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 7) dot += p.getX(i) * nor.getX(i) + p.getY(i) * nor.getY(i) + p.getZ(i) * nor.getZ(i);
    if (dot < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  });
}

/**
 * One ear for side s (+1 = his right, +X): helix rim, bowl and lobe, standing off the head.
 * Returns [{ geom, o }] pieces to add at the ear position.
 */
export function earParts(s, size = 1, segs = 12) {
  const k = size, out = [];
  const rim = cached(`earRim${segs}`, () => new THREE.TorusGeometry(1, 0.26, 6, segs, Math.PI * 1.55).rotateZ(Math.PI * 0.72).rotateY(Math.PI / 2));
  const tilt = [0.12, -s * 0.5, s * 0.08]; // top leans back a touch, the whole ear stands out from the skull
  out.push({ geom: rim, o: { r: tilt, s: [0.02 * k, 0.03 * k, 0.019 * k] } });
  out.push({ geom: G.sph8, o: { p: [-s * 0.002 * k, 0, 0.002 * k], r: tilt, s: [0.006 * k, 0.026 * k, 0.016 * k] }, inner: true });
  out.push({ geom: G.sph8, o: { p: [s * 0.001 * k, -0.027 * k, -0.004 * k], r: tilt, s: [0.007 * k, 0.012 * k, 0.01 * k] } });
  return out;
}

// ---------------------------------------------------------------------------
// Pedestrians
// ---------------------------------------------------------------------------
export const SHIRTS = [0xe8e2d4, 0xc23a3a, 0x3a6ac2, 0xe0b040, 0x4aa878, 0xd070a0, 0x9a9aa2, 0xf0f0f0, 0x34343c, 0xff7a3a, 0x6a4ac2, 0x2aa0a8, 0xf0c8d8, 0x8ab0d8, 0xb8d070];
export const PANTS = [0x2a2c38, 0x2a3a5a, 0x4a4038, 0x1c1c22, 0x5a5a62, 0x8a7a58, 0x38506a, 0xb0a890];
export const SKINS = [0xc89468, 0xb07c54, 0xd8a880, 0x9a6a46, 0xc08a5e];
const HAIR = [0x16110f, 0x1e1612, 0x2a2a2e, 0x6a6a6e, 0x3a2418, 0x16110f];
const TOPS = ['tee', 'tee', 'print', 'print', 'polo', 'check', 'football', 'singlet', 'floral'];

/**
 * A person, ~1300 triangles. ry = facing (0 = facing -Z). The batch must carry the tile rects: b.T
 * (people atlas for the street, the copy in the vehicle atlas for passengers).
 * o: { sit, y, dim, k (height), build, female, top, shirt, pants, skin, hair, hat, hatColor, pose, legs: 'shorts' | 'long' | 'skirt',
 *      apron, bust (upper body only), bars: [x, y, z] grip position for pose 'bars', anim: [x, z, phase, walkSpeed], m (pbr preset for lit batches) }
 */
export function addPerson(b, x, z, ry, R, o = {}) {
  const T = b.T;
  const female = o.female ?? R() < 0.42;
  const k = o.k ?? (female ? 0.89 : 0.94) + R() * 0.13;
  const build = o.build ?? (R() < 0.2 ? 1.14 + R() * 0.22 : 0.88 + R() * 0.2);
  const belly = Math.max(0, build - 1) * 0.22 + (o.belly ?? 0);
  const shirt = o.shirt ?? pick(R, SHIRTS), pants = o.pants ?? pick(R, PANTS), skin = o.skin ?? pick(R, SKINS), hair = o.hair ?? pick(R, HAIR);
  const top = o.apron ? 'apron' : o.top ?? pick(R, TOPS);
  const legs = o.legs ?? (female ? pick(R, ['skirt', 'shorts', 'long', 'long']) : pick(R, ['shorts', 'shorts', 'long', 'long', 'shorts']));
  const y0 = o.y ?? 0.16, sit = !!o.sit, dim = o.dim ?? 0.86;
  const pose = o.pose ?? (sit ? 'lap' : pick(R, ['down', 'down', 'down', 'phone', 'bag', 'hip']));
  const A = o.anim, walking = A && Math.abs(A[3]) > 0.01;
  const wy = (ly) => y0 + ly * k;
  const base = { p: [x, y0, z], r: [0, ry, 0], s: k, anim: A, m: o.m };
  const rigOf = (part, pivot = 0, side = 0, pivot2 = 0) => (sit ? [10, wy(o.seat ?? 0.5), 0, 0] : [part, wy(pivot), side, wy(pivot2)]);
  const put = (geom, tile, color, rig, bright = 1, extra = {}) => b.add(geom, { ...base, uv: tile, color, bright: bright * dim, rig, ...extra });
  const skinT = T.skin, shirtT = T[top] ?? T.tee;
  const shirtCol = top === 'football' || top === 'floral' || top === 'check' ? pick(R, [0xffffff, 0xf0e8e0, 0xe0f0ff, 0xffe8d8]) : shirt;
  const sleeveT = [shirtT[0], shirtT[1], shirtT[0] + (shirtT[2] - shirtT[0]) * 0.22, shirtT[1] + (shirtT[3] - shirtT[1]) * 0.3];
  const pantsT = legs === 'skirt' ? T.sarong : legs === 'long' ? T.denim : T.shorts;
  const pantsCol = legs === 'skirt' ? pick(R, [0xc8506a, 0x4a6ac8, 0xd8a040, 0x5aa888, 0xf0f0f0]) : pants;
  const shW = (female ? 0.158 : 0.178) * (0.92 + build * 0.08), hipW = (female ? 0.158 : 0.146) * build;
  const hip = sit ? (o.seat ?? 0.5) : 0.88;
  const F = [0, 0, -1]; // the middle of every clothing tile faces forward

  // ---- legs ---------------------------------------------------------------
  const shoe = R() < 0.6 ? 'flip' : 'shoe', shoeCol = pick(R, [0x1a50a0, 0x202024, 0xc02828, 0xe8e8e8, 0x2a8a4a, 0x6a4a2a]);
  if (!o.bust) for (const s of [-1, 1]) {
    const hx = s * 0.085 * (0.9 + build * 0.1);
    const H0 = [hx, hip, 0];
    const K = sit ? [hx * 1.25, hip + 0.02, -0.42] : [hx * 1.08, 0.48, -0.005];
    const An = sit ? [hx * 1.25, 0.085, -0.45] : [hx * 1.08, 0.085, 0.012];
    const th = 0.079 * (0.8 + build * 0.2), sideK = s;
    const mid = [(H0[0] + K[0]) / 2, (H0[1] + K[1]) / 2, (H0[2] + K[2]) / 2];
    const cutT = legs === 'shorts' ? 0.62 : 1; // where the shorts end along the thigh
    const lerp = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
    const thighRig = rigOf(1, 0.88, sideK), shinRig = rigOf(2, 0.88, sideK, 0.48);
    if (legs !== 'skirt' || sit) {
      const flare = legs === 'shorts' ? 1.16 : 1.06;
      put(ringLoft([
        { c: lerp(H0, K, -0.04), rx: th * 1.02, rz: th * 1.1 }, { c: lerp(H0, K, 0.3), rx: th * flare, rz: th * 1.04 * flare },
        { c: lerp(H0, K, cutT * 0.99), rx: (cutT < 1 ? th * 0.98 : 0.056) * flare, rz: (cutT < 1 ? th * 0.98 : 0.058) * flare, cap: 0.05 },
      ], 8, sit ? [0, 1, 0] : F), pantsT, pantsCol, thighRig);
    }
    if (cutT < 1 || legs === 'skirt') put(ringLoft([{ c: lerp(H0, K, 0.5), rx: th * 0.86, rz: th * 0.9 }, { c: lerp(H0, K, 0.8), rx: 0.057, rz: 0.06 }, { c: K, rx: 0.049, rz: 0.052 }], 8, F), skinT, skin, thighRig);
    void mid;
    // shin: knee, calf, ankle (trousers or bare)
    const long = legs === 'long';
    put(ringLoft([
      { c: lerp(K, An, -0.06), rx: long ? 0.056 : 0.05, rz: long ? 0.058 : 0.053 }, { c: lerp(K, An, 0.3), rx: long ? 0.054 : 0.05, rz: long ? 0.056 : 0.056 },
      { c: lerp(K, An, 0.75), rx: long ? 0.05 : 0.036, rz: long ? 0.052 : 0.038 }, { c: An, rx: long ? 0.05 : 0.031, rz: long ? 0.054 : 0.034, cap: 0.1 },
    ], 8, [0, 0, 1]), long ? pantsT : skinT, long ? pantsCol : skin, shinRig);
    // foot + flip-flop / shoe
    const fz = An[2], fy = 0.02;
    if (shoe === 'flip') {
      b.add(G.box, { ...place(base, [An[0], fy - 0.008, fz - 0.06]), s: [0.088 * k, 0.02 * k, 0.25 * k], uv: T.white, color: shoeCol, bright: 0.9 * dim, anim: A, rig: shinRig, m: o.m });
      put(ringLoft([{ c: [An[0], 0.07, fz + 0.035], rx: 0.03, rz: 0.03 }, { c: [An[0], 0.052, fz - 0.04], rx: 0.038, rz: 0.028 }, { c: [An[0], 0.035, fz - 0.13], rx: 0.042, rz: 0.016 }, { c: [An[0], 0.03, fz - 0.165], rx: 0.036, rz: 0.012 }], 8, [0, 1, 0]), skinT, skin, shinRig);
    } else {
      put(ringLoft([{ c: [An[0], 0.055, fz + 0.05], rx: 0.04, rz: 0.05, n: 3 }, { c: [An[0], 0.055, fz - 0.05], rx: 0.046, rz: 0.05, n: 3 }, { c: [An[0], 0.04, fz - 0.15], rx: 0.046, rz: 0.036, n: 3 }, { c: [An[0], 0.034, fz - 0.19], rx: 0.036, rz: 0.028 }], 8, [0, 1, 0]), T.white, shoeCol, shinRig, 0.9);
    }
  }
  // ---- pelvis / skirt, then the torso in its shirt ---------------------------
  const bodyRig = rigOf(0);
  if (o.bust) { /* upper body only (seen through a window) */ } else if (legs === 'skirt' && !sit) {
    put(ringLoft([{ c: [0, 0.43, 0], rx: hipW * 1.12, rz: 0.13, v: 0 }, { c: [0, 0.7, 0], rx: hipW * 1.1, rz: 0.125, v: 0.5 }, { c: [0, 0.9, 0], rx: hipW * 1.02, rz: 0.11, v: 0.85 }, { c: [0, 1.0, 0], rx: hipW * 0.9, rz: 0.1, v: 1 }], 12, F, false), pantsT, pantsCol, bodyRig);
  } else {
    put(ringLoft([{ c: [0, hip - 0.1, sit ? -0.03 : 0], rx: hipW * 0.82, rz: 0.1, v: 0.3 }, { c: [0, hip - 0.01, 0], rx: hipW * 1.04, rz: 0.112, v: 0.6 }, { c: [0, hip + 0.1, 0], rx: hipW * 0.98, rz: 0.106, v: 1 }], 10, F), pantsT, pantsCol, bodyRig);
  }
  const lean = sit ? -0.02 : 0;
  const bz = 0.1 + belly, cz = female ? 0.118 : 0.108;
  put(ringLoft([
    { c: [0, hip + 0.0, 0], rx: hipW * 1.1, rz: 0.118, rzF: 0.115 + belly * 0.8, v: 0 },
    { c: [0, hip + 0.14, lean], rx: hipW * (female ? 0.94 : 1.04) + belly * 0.3, rz: 0.108, rzF: bz, v: 0.26 },
    { c: [0, hip + 0.3, lean * 2], rx: shW * 0.93, rz: 0.106, rzF: cz + belly * 0.4, v: 0.55 },
    { c: [0, hip + 0.42, lean * 2.5], rx: shW * 1.0, rz: 0.102, rzF: cz * 0.98, v: 0.78 },
    { c: [0, hip + 0.5, lean * 3], rx: shW * 0.92, rz: 0.085, rzF: 0.085, v: 0.92 },
    { c: [0, hip + 0.545, lean * 3], rx: 0.07, rz: 0.058, v: 1, cap: 0.2 },
  ], 12, F), shirtT, shirtCol, bodyRig);
  // ---- arms ---------------------------------------------------------------
  const shY = hip + 0.495, sleeveless = top === 'singlet';
  for (const s of [-1, 1]) {
    const sh = [s * (shW + 0.022), shY, lean * 3];
    let el = [s * (shW + 0.06), shY - 0.27, 0.015], hand = [s * (shW + 0.055), shY - 0.52, -0.035];
    if (pose === 'lap') { el = [s * (shW + 0.04), shY - 0.25, -0.05]; hand = [s * 0.11, hip + 0.13, -0.28]; }
    else if (pose === 'phone' && s > 0) { el = [shW + 0.05, shY - 0.25, -0.05]; hand = [0.1, shY - 0.1, -0.25]; }
    else if (pose === 'hip' && s < 0) { el = [-(shW + 0.15), shY - 0.2, 0.06]; hand = [-(hipW + 0.03), hip + 0.08, 0.02]; }
    else if (pose === 'bag' && s > 0) { el = [shW + 0.055, shY - 0.27, 0.0]; hand = [shW + 0.06, shY - 0.53, -0.02]; }
    else if (pose === 'bars') { el = [s * (shW + 0.1), shY - 0.2, -0.2]; hand = [s * o.bars[0], o.bars[1], o.bars[2]]; } // hands on handlebars at [x, y, z] (local)
    const lerp = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
    const ua = 0.049 * (0.85 + build * 0.15), upRig = rigOf(3, shY, s), foreRig = rigOf(4, shY, s, shY - 0.27);
    const cut = sleeveless ? 0 : 0.52;
    if (cut) put(ringLoft([{ c: lerp(sh, el, -0.08), rx: ua * 1.12, rz: ua * 1.12, cap: 0.7 }, { c: lerp(sh, el, 0.25), rx: ua * 1.1, rz: ua * 1.1 }, { c: lerp(sh, el, cut), rx: ua * 1.08, rz: ua * 1.08, cap: 0.05 }], 8, F), sleeveT, shirtCol, upRig);
    put(ringLoft([{ c: lerp(sh, el, cut ? 0.4 : -0.06), rx: ua * 0.92, rz: ua * 0.92, cap: 0.7 }, { c: lerp(sh, el, 0.75), rx: ua * 0.84, rz: ua * 0.84 }, { c: el, rx: 0.036, rz: 0.036 }], 8, F), skinT, skin, upRig);
    put(ringLoft([{ c: lerp(el, hand, -0.04), rx: 0.036, rz: 0.036 }, { c: lerp(el, hand, 0.3), rx: 0.038, rz: 0.036 }, { c: lerp(el, hand, 0.85), rx: 0.027, rz: 0.023 }, { c: hand, rx: 0.026, rz: 0.02, cap: 0.1 }], 8, F), skinT, skin, foreRig);
    // hand: palm + thumb, hanging on along the forearm's line
    const d = new THREE.Vector3(hand[0] - el[0], hand[1] - el[1], hand[2] - el[2]).normalize();
    const hp = [hand[0] + d.x * 0.05, hand[1] + d.y * 0.05, hand[2] + d.z * 0.05];
    put(ringLoft([{ c: hand, rx: 0.024, rz: 0.02 }, { c: lerp(hand, hp, 0.7), rx: 0.016, rz: 0.04 }, { c: lerp(hand, hp, 1.9), rx: 0.013, rz: 0.034, cap: 0.8 }], 6, [s, 0, 0]), skinT, skin, foreRig);
    if (pose === 'phone' && s > 0) b.add(G.box, { ...place(base, [0.1, shY - 0.03, -0.285]), s: [0.068 * k, 0.13 * k, 0.012 * k], color: 0xcfe8ff, bright: 2.2, shade: 0, uv: T.white, anim: A, rig: foreRig, m: o.m });
    if (pose === 'bag' && s > 0) put(rbox(0.3, 0.3, 0.11, 0.03, 1), T.bag, pick(R, [0xf0f0f0, 0xffd8e8, 0xd8f0ff, 0xfff0c0]), foreRig, 0.9, place(base, [shW + 0.07, shY - 0.72, -0.02]));
  }
  // ---- neck, head, ears, hair -----------------------------------------------
  const hy = hip + 0.68, hz = lean * 3 - 0.012, hs = o.head ?? (female ? 0.95 : 1);
  put(ringLoft([{ c: [0, hip + 0.52, lean * 3 + 0.005], rx: 0.05, rz: 0.05 }, { c: [0, hip + 0.6, hz + 0.012], rx: 0.04, rz: 0.043 }], 8, F, false), skinT, skin, bodyRig);
  const old = o.old ?? (!female && R() < 0.3);
  put(headGeo({ w: 0.072, h: 0.112, d: 0.092, nu: 16, nv: 12, jaw: female ? 0.15 : 0.3 + R() * 0.5 }), female ? T.faceF : old ? T.faceO : T.faceM, skin, bodyRig, 1, { ...place(base, [0, hy, hz]), s: k * hs });
  for (const s of [-1, 1]) put(cached('pedEar', () => new THREE.SphereGeometry(1, 6, 4)), skinT, skin, bodyRig, 0.92, { ...place(base, [s * 0.075 * hs, hy - 0.008, hz + 0.014]), r: [0.1, ry - s * 0.45, 0], s: [0.008 * k * hs, 0.027 * k * hs, 0.017 * k * hs] });
  const hat = o.hat ?? (R() < 0.12 ? 'cap' : null), hairCol = old && R() < 0.6 ? 0x8a8a8e : hair; // (hat: 'none' = bare-headed for sure)
  const HP = Math.PI / 2;
  if (hat === 'cap') {
    put(cached('capDome', () => new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, HP * 1.02)), T.tee, o.hatColor ?? pick(R, SHIRTS), bodyRig, 1, { ...place(base, [0, hy + 0.028 * hs, hz + 0.004]), s: [0.079 * k * hs, 0.092 * k * hs, 0.099 * k * hs] });
    put(rbox(0.13, 0.012, 0.1, 0.005, 1), T.white, 0x202024, bodyRig, 0.8, place(base, [0, hy + 0.04 * hs, hz - 0.13 * hs]));
    put(cached('hairNape', () => new THREE.SphereGeometry(1, 12, 5, 0, Math.PI, HP * 0.7, HP * 0.75).rotateY(-HP)), T.hair, hairCol, bodyRig, 0.9, { ...place(base, [0, hy + 0.0, hz + 0.008]), s: [0.076 * k * hs, 0.105 * k * hs, 0.097 * k * hs] });
  } else if (hat !== 'bald') {
    // hair: a cap over the crown that comes lower at the back, plus a style
    const styleR = female ? pick(R, ['bob', 'long', 'bun', 'long']) : pick(R, ['short', 'short', 'crop', 'side']), style = o.style ?? styleR;
    const drop = style === 'crop' ? 0.5 : 0.62;
    put(cached(`hairCap${drop}`, () => new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * drop).rotateX(0.5)), T.hair, hairCol, bodyRig, 1, { ...place(base, [0, hy + 0.012 * hs, hz + 0.01 * hs]), s: [0.078 * k * hs, (style === 'crop' ? 0.112 : 0.118) * k * hs, 0.1 * k * hs] });
    if (style === 'side') put(G.sph8, T.hair, hairCol, bodyRig, 1, { ...place(base, [0.02, hy + 0.092 * hs, hz - 0.045 * hs]), s: [0.07 * k, 0.035 * k, 0.06 * k] });
    if (style === 'bob' || style === 'long') {
      const len = style === 'long' ? 0.3 : 0.15;
      put(ringLoft([{ c: [0, hy + 0.05, hz + 0.035], rx: 0.08, rz: 0.066, rzF: 0.02, v: 1 }, { c: [0, hy - 0.06, hz + 0.045], rx: 0.086, rz: 0.062, rzF: 0.012, v: 0.6 }, { c: [0, hy - len, hz + 0.055], rx: 0.078, rz: 0.04, rzF: 0.0, v: 0.05, cap: 0.4 }], 10, [0, 0, 1]), T.hair, hairCol, bodyRig, 0.95, { ...base, s: k * hs, p: [x, y0 + (1 - hs) * hy * k, z] });
    }
    if (style === 'bun') put(G.sph8, T.hair, hairCol, bodyRig, 1, { ...place(base, [0, hy + 0.07 * hs, hz + 0.1 * hs]), s: 0.045 * k });
  }
}

/** Batch.add placement for a part authored at local point `lp` of a person (base = the person's own placement). */
function place(base, lp) {
  const ry = base.r[1], k = base.s, cs = Math.cos(ry), sn = Math.sin(ry);
  return { p: [base.p[0] + (lp[0] * cs + lp[2] * sn) * k, base.p[1] + lp[1] * k, base.p[2] + (-lp[0] * sn + lp[2] * cs) * k], r: [0, ry, 0], s: k };
}
