// instances.js — STAGE 2: things that repeat all along the route (people clusters, stall carts, shop furniture, utility
// poles) are modelled once and drawn INSTANCED: one InstancedMesh per variant, holding only the instances near the
// camera and in front of it. That keeps a 1.4 km street's worth of clutter out of memory and out of the draw.
import * as THREE from 'three';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();

export class InstancedSet {
  /** cap = most instances of one variant drawn at once (the nearest win). */
  constructor(name, material, cap = 64) {
    this.name = name; this.material = material; this.cap = cap;
    this.variants = []; this.group = new THREE.Group(); this.group.name = name;
    this.shown = 0; this.last = null;
  }
  /** Register a geometry. `data` is yours (city.js keeps the recorded glows there). weight = "things" per instance, for counting. */
  variant(geometry, data = null, weight = 1) {
    const v = { geo: geometry, items: [], mesh: null, data, weight };
    this.variants.push(v);
    return v;
  }
  /** Put one in the world. yaw = three.js rotation about Y; sx / sz stretch it across / along. */
  place(v, x, y, z, yaw, sx = 1, sz = 1) {
    m4.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), sc.set(sx, 1, sz));
    v.items.push({ x, z, m: m4.toArray() });
  }
  /** After everything is placed: build the meshes (layer 1 = main camera only: not in the road reflection or the probes). */
  finish(layer = 1) {
    for (const v of this.variants) {
      if (!v.items.length) continue;
      const mesh = new THREE.InstancedMesh(v.geo, this.material, Math.min(v.items.length, this.cap));
      mesh.name = this.name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.layers.set(layer);
      v.mesh = mesh; this.group.add(mesh);
    }
    return this;
  }
  setMaterial(m) { this.material = m; for (const v of this.variants) if (v.mesh) v.mesh.material = m; }
  get total() { return this.variants.reduce((n, v) => n + v.items.length * v.weight, 0); }
  /** Show the instances within `range` metres in front of the camera (fx, fz = the way it looks). Re-done when it has moved or turned. */
  update(cx, cz, range, fx = 0, fz = 0, force = false) {
    const l = this.last;
    if (!force && l && (cx - l[0]) ** 2 + (cz - l[1]) ** 2 < 25 && fx * l[2] + fz * l[3] > 0.985) return;
    this.last = [cx, cz, fx, fz]; this.shown = 0;
    const r2 = range * range, near = [];
    for (const v of this.variants) {
      const mesh = v.mesh; if (!mesh) continue;
      const cap = mesh.instanceMatrix.count, arr = mesh.instanceMatrix.array;
      near.length = 0;
      for (const it of v.items) { const dx = it.x - cx, dz = it.z - cz, d = dx * dx + dz * dz; if (d < r2 && (d < 900 || dx * fx + dz * fz > -14)) near.push(d, it); }
      let n = near.length / 2;
      if (n > cap) { // more than fit: the nearest win
        const pairs = []; for (let i = 0; i < near.length; i += 2) pairs.push([near[i], near[i + 1]]);
        pairs.sort((a, b) => a[0] - b[0]); n = cap;
        for (let i = 0; i < n; i++) arr.set(pairs[i][1].m, i * 16);
      } else for (let i = 0; i < n; i++) arr.set(near[i * 2 + 1].m, i * 16);
      mesh.count = n; mesh.visible = n > 0;
      if (n) mesh.instanceMatrix.needsUpdate = true;
      this.shown += n * v.weight;
    }
  }
}
