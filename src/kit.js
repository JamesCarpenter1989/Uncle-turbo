// kit.js — tiny geometry "kit" shared by every builder.
//
// Everything static in the scene is built from unit primitives that are
// transformed, vertex-coloured and then MERGED into a handful of meshes
// (one Batch -> one draw call). That is what keeps the draw-call count low
// enough for a phone. Lighting for the city is baked into vertex colours
// (see `shade`), so the city uses unlit MeshBasicMaterial.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  // 4-sided open tube lying along Z: cheap cables / rods (10 verts).
  rod: new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true).rotateX(Math.PI / 2),
  torus: new THREE.TorusGeometry(1, 0.08, 4, 10),
};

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
  }

  /**
   * Add a transformed, coloured copy of a unit primitive.
   * o: { p:[x,y,z], r:[rx,ry,rz] | q:Quaternion, s:number|[sx,sy,sz],
   *      color:hex, bright:number (HDR multiplier, >1 blooms), shade, uv:[u0,v0,u1,v1],
   *      taper:[sx,sz] (scales the top half: car cabins, roofs) }
   */
  add(geom, o = {}) {
    const g = geom.clone();
    if (o.taper) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > 0) pos.setXYZ(i, pos.getX(i) * o.taper[0], pos.getY(i), pos.getZ(i) * o.taper[1]);
      }
    }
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
      if (shade) { _n.fromBufferAttribute(nor, i).normalize(); f *= 1 - shade + shade * (0.5 + 0.5 * _n.dot(LIGHT)); }
      col[i * 3] = _c.r * f; col[i * 3 + 1] = _c.g * f; col[i * 3 + 2] = _c.b * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const r = o.uv || this.uv;
    if (r) {
      const uv = g.attributes.uv;
      for (let i = 0; i < n; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
    }
    this.geoms.push(g);
    return this;
  }

  get empty() { return this.geoms.length === 0; }

  /** Merge everything into one mesh (one draw call). Returns null if empty. */
  build(material, name = '') {
    if (!this.geoms.length) return null;
    const merged = mergeGeometries(this.geoms, false);
    this.geoms.forEach((g) => g.dispose());
    this.geoms = [];
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    return mesh;
  }
}
