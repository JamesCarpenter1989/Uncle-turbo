// kit.js — tiny geometry "kit" shared by every builder.
//
// Everything static in the scene is built from unit primitives that are
// transformed, vertex-coloured and then MERGED into a handful of meshes
// (one Batch -> one draw call). That is what keeps the draw-call count low
// enough for a phone. Lighting for the city is baked into vertex colours
// (see `shade`), so the city uses unlit MeshBasicMaterial.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Deterministic RNG (mulberry32) so the street looks the same every load. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (R, arr) => arr[Math.floor(R() * arr.length)];

/** Unit primitives. All indexed, all with position/normal/uv, so they merge. */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 10),
  sph: new THREE.SphereGeometry(1, 12, 8),
  sph8: new THREE.SphereGeometry(1, 8, 6),
  // 4-sided open tube lying along Z: cheap cables / rods (10 verts).
  rod: new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true).rotateX(Math.PI / 2),
  torus: new THREE.TorusGeometry(1, 0.08, 4, 10),
  // smoother versions for hero objects (vehicles, people, gate)
  cyl24: new THREE.CylinderGeometry(1, 1, 1, 24),
  sph24: new THREE.SphereGeometry(1, 20, 14),
  dome: new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 24),
  ring: new THREE.TorusGeometry(1, 0.1, 8, 28),
};

/**
 * [roughness, metalness, emissive, clearcoat] presets for the per-vertex PBR material (materials.js: M.veh).
 * Car paint = a slightly metallic, fairly rough base coat under a glossy clear coat: the lacquer
 * carries the sharp neon reflections, the base coat the colour.
 */
export const MAT = {
  paint: [0.36, 0.45, 0, 1], oldPaint: [0.46, 0.3, 0, 0.8], matte: [0.92, 0, 0], rubber: [0.82, 0, 0], plastic: [0.45, 0.05, 0],
  chrome: [0.1, 1, 0], steel: [0.34, 0.9, 0], glass: [0.05, 0.9, 0], skin: [0.55, 0, 0],
  vinyl: [0.38, 0.05, 0, 0.3], cloth: [0.95, 0, 0], emis: [1, 0, 1], gold: [0.22, 1, 0],
};

// ---------------------------------------------------------------------------
// Rounded shape generators. All return geometry that Batch.add() accepts.
// ---------------------------------------------------------------------------
const _cache = new Map();
const cached = (key, make) => { let g = _cache.get(key); if (!g) { g = make(); _cache.set(key, g); } return g; };

/** Box with rounded edges, real size (use with s omitted). */
export function rbox(w, h, d, r = 0.05, segs = 3) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  return cached(`rb${w}|${h}|${d}|${r}|${segs}`, () => new RoundedBoxGeometry(w, h, d, segs, r));
}

/** Smooth tube through points [[x,y,z],...]. */
export function tube(pts, radius = 0.02, radial = 7, closed = false, per = 5) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', 0.35);
  return new THREE.TubeGeometry(curve, Math.max(2, (pts.length - (closed ? 0 : 1)) * per), radius, radial, closed);
}

/** Solid of revolution about Y from a profile [[radius, y], ...] (bottom to top). */
export function lathe(profile, segs = 20, arc = Math.PI * 2, start = 0) {
  return new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), segs, start, arc);
}

/**
 * Lofted body: a skin stretched over cross-sections placed along Z.
 * Each station: { z, w (half width), y0, y1, n (squareness: 2 = ellipse, 6 = boxy),
 *                 tw (top width factor: tumblehome), bw (bottom width factor), x (centre offset) }
 * This is what gives cars, fairings and roofs their rounded shells.
 */
export function loft(st, ring = 20, caps = true) {
  const pos = [], uv = [], idx = [];
  const S = st.length;
  for (let i = 0; i < S; i++) {
    const a = st[i], n = a.n ?? 4, tw = a.tw ?? 1, bw = a.bw ?? 1, e = 2 / n;
    for (let j = 0; j < ring; j++) {
      const ang = ((j + 0.5) / ring) * Math.PI * 2;
      const c = Math.cos(ang), s = Math.sin(ang);
      const ux = Math.sign(c) * Math.pow(Math.abs(c), e), uy = Math.sign(s) * Math.pow(Math.abs(s), e);
      const t = (uy + 1) / 2;
      pos.push((a.x ?? 0) + a.w * ux * (bw + (tw - bw) * t), a.y0 + (a.y1 - a.y0) * t, a.z);
      uv.push(j / ring, i / (S - 1));
    }
  }
  for (let i = 0; i < S - 1; i++) for (let j = 0; j < ring; j++) {
    const a = i * ring + j, b = i * ring + ((j + 1) % ring), c = a + ring, d = b + ring;
    idx.push(a, b, c, b, d, c);
  }
  if (caps) {
    for (const [i, flip] of [[0, true], [S - 1, false]]) {
      const a = st[i], ci = pos.length / 3;
      pos.push(a.x ?? 0, (a.y0 + a.y1) / 2, a.z); uv.push(0.5, i ? 1 : 0);
      for (let j = 0; j < ring; j++) {
        const p = i * ring + j, q = i * ring + ((j + 1) % ring);
        if (flip) idx.push(ci, q, p); else idx.push(ci, p, q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // make sure the skin faces outwards (+X side of the middle ring must have normal.x > 0)
  const mid = Math.floor(S / 2) * ring, zf = st[S - 1].z > st[0].z ? 1 : -1;
  let nx = 0; for (let j = 0; j < ring; j++) nx += g.attributes.normal.getX(mid + j) * Math.sign(g.attributes.position.getX(mid + j) - (st[Math.floor(S / 2)].x ?? 0));
  if (nx < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  void zf;
  return g;
}

/** Tapered capsule from a to b (rounded both ends): limbs, pipes, lamps. Returns Batch.add options + geometry. */
export function limbGeo(len, ra, rb, segs = 10) {
  return cached(`lb${len.toFixed(3)}|${ra}|${rb}|${segs}`, () => {
    const prof = [], K = segs <= 6 ? 2 : 4;
    for (let i = 0; i <= K; i++) { const t = (i / K) * Math.PI / 2; prof.push([Math.max(1e-4, ra * Math.sin(t)), -ra * Math.cos(t)]); }
    for (let i = K; i >= 0; i--) { const t = (i / K) * Math.PI / 2; prof.push([Math.max(1e-4, rb * Math.sin(t)), len + rb * Math.cos(t)]); }
    return lathe(prof, segs).rotateX(Math.PI / 2); // axis: +Z from a to b
  });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _n = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
// Fake "key light": faces pointing up and towards the chase camera (+Z) are brighter.
const LIGHT = new THREE.Vector3(0.3, 0.75, 0.6).normalize();

/**
 * Options for a part stretched from point a to point b (local Z along a->b).
 * Use with G.box or G.rod: batch.add(G.rod, { ...seg(a, b, 0.05), color })
 */
export function seg(a, b, thick, thickY = thick) {
  _a.fromArray(a); _b.fromArray(b);
  const len = _a.distanceTo(_b);
  const dir = _b.clone().sub(_a).normalize();
  return {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    q: new THREE.Quaternion().setFromUnitVectors(_z, dir),
    s: [thick, thickY, len],
  };
}

export class Batch {
  /**
   * @param {object} o
   * @param {number} [o.shade]  0..1 amount of baked directional shading (for unlit materials)
   * @param {number[]} [o.uv]   default uv rect [u0,v0,u1,v1] (e.g. a white swatch in an atlas)
   */
  constructor(o = {}) {
    this.geoms = [];
    this.shade = o.shade ?? 0;
    this.uv = o.uv ?? null;
    this.uvHot = o.uvHot ?? null; // uv rect for glowing parts (bright > 1.2): they stay clean, no grime
    this.pbr = !!o.pbr;      // adds a per-vertex `pbr` attribute [roughness, metalness, emissive, clearcoat]
    this.m = o.m ?? MAT.matte;
    this.anim = !!o.anim;    // adds a per-vertex `anim` attribute (people sway, see materials.js)
  }

  /** Rounded limb / pipe from a to b. */
  limb(a, b, ra, rb = ra, o = {}) {
    _a.fromArray(a); _b.fromArray(b);
    const len = _a.distanceTo(_b);
    const dir = _b.clone().sub(_a).normalize();
    return this.add(limbGeo(len, ra, rb, o.segs ?? 10), { ...o, p: a, q: new THREE.Quaternion().setFromUnitVectors(_z, dir) });
  }

  /**
   * Add a transformed, coloured copy of a unit primitive.
   * o: { p:[x,y,z], r:[rx,ry,rz] | q:Quaternion, s:number|[sx,sy,sz],
   *      color:hex, bright:number (HDR multiplier, >1 blooms), shade, uv:[u0,v0,u1,v1],
   *      taper:[sx,sz] (scales the top half: car cabins, roofs),
   *      proj: true | [z0, z1, y0, y1]  side-projected uvs (u = along Z, v = height) so a body "skin"
   *            (panel lines, rivets, grime towards the sills) lies flat along the vehicle,
   *      lift: metres to push the part out along its own +Z (decals: keeps them clear of the panel below) }
   */
  add(geom, o = {}) {
    const g = geom.clone();
    if (!g.index) { const ix = new Array(g.attributes.position.count); for (let i = 0; i < ix.length; i++) ix[i] = i; g.setIndex(ix); }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.morphAttributes = {};
    const colorAt = o.colorAt ? new Array(g.attributes.position.count) : null;
    if (colorAt) { const ps = g.attributes.position; for (let i = 0; i < colorAt.length; i++) colorAt[i] = o.colorAt(ps.getX(i), ps.getY(i), ps.getZ(i)); }
    if (o.taper) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > 0) pos.setXYZ(i, pos.getX(i) * o.taper[0], pos.getY(i), pos.getZ(i) * o.taper[1]);
      }
    }
    if (o.lift) g.translate(0, 0, o.lift);
    _p.fromArray(o.p || [0, 0, 0]);
    if (o.q) _q.copy(o.q); else { const r = o.r || [0, 0, 0]; _q.setFromEuler(_e.set(r[0], r[1], r[2])); }
    if (typeof o.s === 'number') _s.setScalar(o.s); else _s.fromArray(o.s || [1, 1, 1]);
    g.applyMatrix4(_m.compose(_p, _q, _s));

    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(o.color ?? 0xffffff); // hex is sRGB -> stored linear
    const bright = o.bright ?? 1, shade = o.shade ?? this.shade, nor = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      let f = bright;
      if (colorAt) _c.set(colorAt[i] ?? o.color ?? 0xffffff);
      if (shade) { _n.fromBufferAttribute(nor, i).normalize(); f *= 1 - shade + shade * (0.5 + 0.5 * _n.dot(LIGHT)); }
      col[i * 3] = _c.r * f; col[i * 3 + 1] = _c.g * f; col[i * 3 + 2] = _c.b * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const r = o.uv || (bright > 1.2 && this.uvHot) || this.uv;
    if (r && o.proj) {
      const uv = g.attributes.uv, ps = g.attributes.position;
      g.computeBoundingBox();
      const bb = g.boundingBox, q = o.proj === true ? [bb.min.z, bb.max.z, bb.min.y, bb.max.y] : o.proj;
      for (let i = 0; i < n; i++) {
        const u = Math.min(1, Math.max(0, (ps.getZ(i) - q[0]) / (q[1] - q[0]))), v = Math.min(1, Math.max(0, (ps.getY(i) - q[2]) / (q[3] - q[2])));
        uv.setXY(i, r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1]));
      }
    } else if (r) {
      const uv = g.attributes.uv;
      // extruded shapes carry world-space uvs: flatten them so they sample the swatch
      let bad = false; for (let i = 0; i < n && !bad; i++) { const u = uv.getX(i), v = uv.getY(i); bad = u < -0.001 || u > 1.001 || v < -0.001 || v > 1.001; }
      if (bad) for (let i = 0; i < n; i++) uv.setXY(i, 0.5, 0.5);
      for (let i = 0; i < n; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
    }
    if (this.pbr) {
      const m = o.m ?? this.m, a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { a[i * 4] = m[0]; a[i * 4 + 1] = m[1]; a[i * 4 + 2] = m[2]; a[i * 4 + 3] = m[3] ?? 0; }
      g.setAttribute('pbr', new THREE.BufferAttribute(a, 4));
    }
    if (this.anim) {
      const m = o.anim ?? [0, 0, 0, 0], a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) a.set(m, i * 4);
      g.setAttribute('anim', new THREE.BufferAttribute(a, 4));
    }
    g.computeBoundingBox();
    g.userData.cz = (g.boundingBox.min.z + g.boundingBox.max.z) / 2;
    this.geoms.push(g);
    return this;
  }

  get empty() { return this.geoms.length === 0; }

  /** Merge into one BufferGeometry (for shared / instanced geometry). */
  merge() { return mergeGeometries(this.geoms, false); }
  geometry() { const g = this.merge(); this.geoms.forEach((x) => x.dispose()); this.geoms = []; return g; }

  /**
   * Merge into one mesh per `size`-metre slice of the street (along Z), so the
   * slices behind the camera are frustum-culled instead of being transformed
   * every frame. Returns an array of meshes.
   */
  buildChunks(material, name = '', size = 64) {
    const groups = new Map();
    for (const g of this.geoms) { const k = Math.floor(g.userData.cz / size); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); }
    const out = [];
    for (const [k, list] of [...groups].sort((a, b) => b[0] - a[0])) {
      const merged = mergeGeometries(list, false);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${name}${k}`;
      mesh.userData.k = k; // slice index: covers z in [k*size, (k+1)*size]
      out.push(mesh);
    }
    this.geoms.forEach((g) => g.dispose());
    this.geoms = [];
    return out;
  }

  /** Merge everything into one mesh (one draw call). Returns null if empty. */
  build(material, name = '') {
    if (!this.geoms.length) return null;
    const merged = this.merge();
    this.geoms.forEach((g) => g.dispose());
    this.geoms = [];
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    return mesh;
  }
}
