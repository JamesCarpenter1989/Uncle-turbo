// data.js — reading the packed street: textures (KTX2 layers joined into one array texture) and geometry (meshopt streams).
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Fetch with progress; `files` = { name: url }. Returns { name: ArrayBuffer }. */
export async function fetchAll(files, sizes, onProgress) {
  const got = {}, total = Object.values(sizes).reduce((a, b) => a + b, 0), out = {}; let last = 0;
  const tell = () => { const d = Object.values(got).reduce((a, b) => a + b, 0), f = Math.min(1, d / total); if (f - last > 0.004 || f === 1) { last = f; onProgress(f, d); } };
  await Promise.all(Object.entries(files).map(async ([k, url]) => {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status);
    const rd = r.body.getReader(), parts = []; got[k] = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[k] += value.length; tell(); }
    const u = new Uint8Array(got[k]); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; } out[k] = u.buffer;
  }));
  return out;
}

export function makeKtx(renderer, base) { return new KTX2Loader().setTranscoderPath(base).setWorkerLimit(3).detectSupport(renderer); }

/** One .tex file -> { a: colour array texture, n: normal/roughness array texture }. */
export async function texSet(ktx, buf, { aniso = 4 } = {}) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n; const by = { a: [], n: [] };
  const jobs = head.map(([k, , len]) => { const b = buf.slice(o, o + len); o += len; return new Promise((res, rej) => ktx.parse(b, res, rej)).then((t) => [k, t]); });
  for (const j of jobs) { const [k, t] = await j; by[k].push(t); }
  const join = (list, srgb) => {
    if (!list.length) return null;
    const L = list[0].mipmaps.length, mips = [];
    for (let m = 0; m < L; m++) {
      const size = list[0].mipmaps[m].data.byteLength, d = new Uint8Array(size * list.length);
      list.forEach((t, i) => d.set(new Uint8Array(t.mipmaps[m].data.buffer, t.mipmaps[m].data.byteOffset, size), i * size)); mips.push({ data: d, width: list[0].mipmaps[m].width, height: list[0].mipmaps[m].height });
    }
    const { width, height } = mips[0]; let T;
    if (list[0].isCompressedTexture) T = new THREE.CompressedArrayTexture(mips, width, height, list.length, list[0].format, list[0].type);
    else { T = new THREE.DataArrayTexture(mips[0].data, width, height, list.length); T.generateMipmaps = true; }
    T.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; T.wrapS = T.wrapT = THREE.RepeatWrapping; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.anisotropy = aniso; T.needsUpdate = true; list.forEach((t) => t.dispose()); return T;
  };
  return { a: join(by.a, true), n: join(by.n, false) };
}

const TA = { i2: Int16Array, i1: Int8Array, u1: Uint8Array, u2: Uint16Array, u4: Uint32Array };
const MODE = { A: 'ATTRIBUTES', T: 'TRIANGLES', I: 'INDICES' };
/** street.bin -> { J: the index, get(i): typed array of block i } */
export async function openPack(buf) {
  await MeshoptDecoder.ready;
  const raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), base = 4 + n, cache = new Map();
  const get = (i) => { if (cache.has(i)) return cache.get(i); const [o, z, count, stride, mode, t] = J.blocks[i], d = new Uint8Array(count * stride); MeshoptDecoder.decodeGltfBuffer(d, count, stride, new Uint8Array(raw, base + o, z), MODE[mode], 'NONE'); const a = new TA[t](d.buffer); cache.set(i, a); return a; };
  return { J, get, drop: () => cache.clear() };
}
