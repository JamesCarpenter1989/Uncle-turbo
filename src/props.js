// props.js — STAGE 1: the light street props that scatter when hit (stools, folding tables, wheelie bins).
// They used to be merged into the static `props` batch; now each TYPE is one InstancedMesh (3 extra draw calls in
// total) whose instances follow their Rapier bodies (physics.js). Same geometry, same shop-atlas material.
import * as THREE from 'three';

/**
 * @param items  [{ type, x, y, z, yaw?, color? }] (city.js)
 * @param geos   { type: BufferGeometry }
 * @param material shared shop material (swapped per quality tier by city.setQuality)
 */
export function buildDynamicProps(items, geos, material) {
  const byType = new Map();
  items.forEach((it, i) => { if (!byType.has(it.type)) byType.set(it.type, []); byType.get(it.type).push(i); });
  const slot = new Array(items.length); // item index -> [mesh, instance index]
  const meshes = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [type, list] of byType) {
    const mesh = new THREE.InstancedMesh(geos[type], material, list.length);
    mesh.name = 'dyn-' + type; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    list.forEach((itemIndex, k) => {
      const it = items[itemIndex];
      slot[itemIndex] = [mesh, k];
      m4.compose(p.set(it.x, it.y ?? 0, it.z), q.setFromAxisAngle(up, it.yaw || 0), one);
      mesh.setMatrixAt(k, m4);
      mesh.setColorAt(k, c.set(it.color ?? 0xffffff));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    meshes.push(mesh);
  }
  return {
    meshes, count: items.length,
    /** Copy the poses of the props that moved this frame (physics.js marks them `dirty`). */
    sync(props) {
      for (const pr of props) {
        if (!pr.dirty) continue;
        const s = slot[pr.index], o = pr.pose;
        m4.compose(p.set(o.x, o.y, o.z), q.set(o.q.x, o.q.y, o.q.z, o.q.w), one);
        s[0].setMatrixAt(s[1], m4);
        s[0].instanceMatrix.needsUpdate = true;
        if (!pr.awake) pr.dirty = false; // came to rest: this was its last update
      }
    },
  };
}
