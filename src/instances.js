// instances.js — STAGE 2: things that repeat all along the route (people clusters, stall carts, shop furniture, utility
// poles) are modelled once and drawn INSTANCED: one InstancedMesh per variant, holding only the instances near the
// camera and in front of it. That keeps a 1.4 km street's worth of clutter out of memory and out of the draw.
// STAGE 6: `batched` sets (shop furniture, stalls, people, poles: 5 to 24 variants each, most of them in view at once) are
// drawn as ONE three.js BatchedMesh instead: every variant's geometry in one buffer, every instance's matrix in a texture,
// one multi-draw for the lot (WEBGL_multi_draw; without it three.js falls back to a draw per visible instance group).
// Same geometry, same material, same picture: ~35 draw calls fewer on a busy street.
import * as THREE from 'three';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();

export class InstancedSet {
  /** cap = most instances of one variant drawn at once (the nearest win). */
  constructor(name, material, cap = 64, batched = false) {
    this.name = name; this.material = material; this.cap = cap; this.batched = batched; this.cull = true; this.bm = null;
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
    if (this.batched) {
      const used = this.variants.filter((v) => v.items.length);
      let nv = 0, ni = 0, n = 0;
      for (const v of used) { nv += v.geo.attributes.position.count; ni += v.geo.index ? v.geo.index.count : 0; n += v.items.length; }
      if (!n) return this;
      const bm = new THREE.BatchedMesh(n, nv, ni, this.material);
      bm.name = this.name; bm.frustumCulled = false; bm.matrixAutoUpdate = false; bm.sortObjects = false; bm.perObjectFrustumCulled = this.cull;
      bm.layers.set(layer);
      for (const v of used) {
        const g = bm.addGeometry(v.geo);
        for (const it of v.items) { it.id = bm.addInstance(g); bm.setMatrixAt(it.id, m4.fromArray(it.m)); bm.setVisibleAt(it.id, false); it.on = false; }
        v.geo.dispose();
      }
      this.bm = bm; this.group.add(bm);
      return this;
    }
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
  setMaterial(m) { this.material = m; if (this.bm) this.bm.material = m; for (const v of this.variants) if (v.mesh) v.mesh.material = m; }
  get total() { return this.variants.reduce((n, v) => n + v.items.length * v.weight, 0); }
  /** Show the instances within `range` metres in front of the camera (fx, fz = the way it looks). Re-done when it has moved or turned. */
  update(cx, cz, range, fx = 0, fz = 0, force = false) {
    const l = this.last;
    if (!force && l && (cx - l[0]) ** 2 + (cz - l[1]) ** 2 < 25 && fx * l[2] + fz * l[3] > 0.985) return;
    this.last = [cx, cz, fx, fz]; this.shown = 0;
    const r2 = range * range, near = [];
    if (this.bm) { // batched: each instance is switched on or off where it stands
      const bm = this.bm; let any = false;
      for (const v of this.variants) for (const it of v.items) {
        const dx = it.x - cx, dz = it.z - cz, d = dx * dx + dz * dz, on = d < r2 && (d < 900 || dx * fx + dz * fz > -14);
        if (on !== it.on) { it.on = on; bm.setVisibleAt(it.id, on); }
        if (on) { this.shown += v.weight; any = true; }
      }
      if (bm.visible !== any) bm.visible = any;
      return;
    }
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
