// parts.js — shared building blocks for vehicles: wheels. (People live in human.js.)
import * as THREE from 'three';
import { Batch, G, MAT, lathe } from './kit.js';

const HP = Math.PI / 2;
const TYRE = 0x26262a, CH = 0xeeeef4;

/**
 * Wheel with its axle along X, centred on the origin: treaded tyre, dished
 * steel rim, dark slots (so you can see it spin), chrome cap and lug nuts.
 * o.neon = hex colour of an LED ring on both faces (tuk-tuks).
 */
export function wheelGeo(V, r, w, o = {}) {
  const b = new Batch({ pbr: true, uv: V.white });
  const h = w / 2;
  // tyre: lathe about Y, then laid over so the axle is X
  const tyre = lathe([[0.62 * r, -h * 0.8], [0.8 * r, -h], [0.94 * r, -h * 0.92], [r, -h * 0.6], [r, h * 0.6], [0.94 * r, h * 0.92], [0.8 * r, h], [0.62 * r, h * 0.8]], 22).rotateZ(HP);
  b.add(tyre, { color: TYRE, m: MAT.rubber, uv: V.tread });
  for (const s of [-1, 1]) {
    const dish = lathe([[0.64 * r, h * 0.78], [0.6 * r, h * 0.62], [0.52 * r, h * 0.3], [0.3 * r, h * 0.2], [0.2 * r, h * 0.44], [0.001, h * 0.42]], 16).rotateZ(-s * HP);
    b.add(dish, { color: o.rim ?? CH, m: o.rimMat ?? MAT.chrome });
    const n = o.slots ?? 5;
    for (let i = 0; i < n; i++) { // dark slots between the spokes
      const a = (i / n) * Math.PI * 2;
      b.add(G.cyl6, { p: [s * h * 0.36, Math.cos(a) * r * 0.41, Math.sin(a) * r * 0.41], r: [0, 0, HP], s: [r * 0.1, 0.012, r * 0.1], color: 0x08080a, m: MAT.matte });
    }
    for (let i = 0; i < 4; i++) { // lug nuts
      const a = (i / 4) * Math.PI * 2 + 0.4;
      b.add(G.cyl6, { p: [s * h * 0.47, Math.cos(a) * r * 0.14, Math.sin(a) * r * 0.14], r: [0, 0, HP], s: [r * 0.035, 0.02, r * 0.035], color: CH, m: MAT.chrome });
    }
    b.add(G.sph8, { p: [s * h * 0.46, 0, 0], s: [h * 0.16, r * 0.09, r * 0.09], color: CH, m: MAT.chrome });
    if (o.neon) {
      for (let k = 0; k < 2; k++) {
        const arc = new THREE.TorusGeometry(r * 0.7, r * 0.035, 5, 10, Math.PI * 0.62).rotateY(HP).rotateX(k * Math.PI);
        b.add(arc, { p: [s * h * 0.8, 0, 0], color: o.neon, bright: 3.2, m: MAT.emis });
      }
    }
  }
  b.add(G.cyl, { r: [0, 0, HP], s: [0.6 * r, w * 0.5, 0.6 * r], color: 0x101014, m: MAT.matte }); // drum
  return b.geometry();
}
