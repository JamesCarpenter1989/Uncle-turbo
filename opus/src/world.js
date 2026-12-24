// world.js — the baked street as three.js meshes: shared parts are copied into place once, at load, chunk by chunk (24 m of road),
// so a chunk costs a handful of draw calls however many stools and tins stand in it.
import * as THREE from 'three';
import * as S from './shaders.js';

const V3 = THREE.Vector3;
/** what can be knocked about: kind, weight (kg), what it sounds like, how it rolls (round things have more corners) */
const LOOSE = { crate: [3, 'plastic'], carton: [2, 'card'], bag: [4, 'soft'], bin: [6, 'metal', 1], lpg: [14, 'metal', 1], chair: [4, 'plastic'], wstool: [3, 'wood'], vase: [8, 'pot', 1], epot: [3, 'metal', 1], pot: [3, 'metal', 1], bvase: [4, 'metal', 1], truck: [12, 'metal'], planter: [22, 'pot'], plant: [1, 'soft'], ubox: [45, 'metal'] };
function movable(nm, m, R) {
  const l = Math.hypot(m[9] + R, m[11]) - R, y = m[10], a = Math.abs(l); if (a > 9.75) return null; let k = nm.startsWith('lib|') ? nm.slice(4) : (/^v\|\('(\w+)'/.exec(nm) || [])[1];
  if (k === 'taxi' || k === 'ccar') return { kind: 'car', m: 1250, hl: 2.3, hw: .95 }; if (k === 'green_tuk') return { kind: 'car', m: 430, hl: 1.75, hw: .72, tuk: 1 }; if (k === 'bike') return { kind: 'bike', m: 105, snd: 'bike' };
  if (k === 'stool') return { kind: 'loose', m: 1.4, snd: 'plastic' }; if (k === 'table' && y < .4) return { kind: 'loose', m: 16, snd: 'table' }; if (k === 'potplant' && y < .5) return { kind: 'loose', m: 3, snd: 'pot', round: 1 };
  const q = LOOSE[k]; if (!q || y > (k === 'crate' || k === 'carton' ? 1.35 : .5)) return null; return { kind: 'loose', m: q[0], snd: q[1], round: q[2] };
}
export function buildWorld(renderer, pack, tex, lm, lmdir, noise) {
  const { J, get } = pack, U = { // uniforms every surface shares
    uTime: { value: 0 }, uFogD: { value: 0.0085 }, uFogC: { value: new THREE.Color(0.030, 0.019, 0.020) }, uFogC2: { value: new THREE.Color(0.016, 0.013, 0.020) }, uCam: { value: new V3() }, uEnvK: { value: 0 }, uRoadR: { value: J.road.R },
    uHead: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Vector4() }, uGlowD: { value: new THREE.Vector4() },
    uBlob: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uBlobD: { value: Array.from({ length: 8 }, () => new THREE.Vector4(1, 0, .5, .5)) }, uRange: { value: J.irrRange }, uRes: { value: new THREE.Vector2(1, 1) }, uNoise: { value: noise }, uExtra: { value: 1 },
  };
  const mir = { uMir: { value: null }, uMirOn: { value: 1 }, uMVP: { value: new THREE.Matrix4() } };
  const group = new THREE.Group(), mats = {}, probesOf = (c) => ({ uEnvA: { value: null }, uEnvB: { value: null }, uEnvPA: { value: new V3() }, uEnvPB: { value: new V3() }, uEnvMix: { value: 0 } });
  const NC = 11, cu = Array.from({ length: NC }, () => probesOf());
  const mk = (o) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, ...o });
  const cache = {};
  function material(kind, c) { // one program per kind, one material per chunk (each chunk has its own reflection probe)
    const key = kind + c; if (cache[key]) return cache[key]; const base = { ...U, ...cu[c] }; const t = { w: tex.world, v: tex.world, k: tex.world, p: tex.props, h: tex.people }[kind] || tex.world;
    let m;
    if (kind === 'w' || kind === 'road') m = mk({ vertexShader: S.STATIC_VS, fragmentShader: kind === 'w' ? S.STATIC_FS : S.ROAD_FS, defines: { LM: 1, DETAIL: 1 }, uniforms: { ...base, tA: { value: t.a }, tN: { value: t.n }, uLm: { value: lm }, uDir: { value: lmdir }, uUvs: { value: J.uvs.w }, ...mir } });
    else if (kind === 'd') m = mk({ vertexShader: S.STATIC_VS, fragmentShader: S.MARK_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...base, tA: { value: t.a }, tN: { value: t.n }, uUvs: { value: J.uvs.d } } });
    else if (kind === 's') m = mk({ vertexShader: S.SIGN_VS, fragmentShader: S.SIGN_FS, uniforms: { ...base, tA: { value: tex.signs.a }, uUvs: { value: J.uvs.s } } });
    else if (kind === 'g') m = mk({ vertexShader: S.GLASS_VS, fragmentShader: S.GLASS_FS, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: base });
    else if (kind === 'c') m = mk({ vertexShader: S.CABLE_VS, fragmentShader: S.CABLE_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: base });
    else m = mk({ vertexShader: S.STATIC_VS, fragmentShader: S.STATIC_FS, side: kind === 'h' ? THREE.DoubleSide : THREE.FrontSide, defines: { DETAIL: 1, ...(kind === 'h' ? { CUT: 1, SWAY: 1 } : {}), ...(kind === 'k' ? { NOSPEC: 1 } : {}) }, alphaToCoverage: kind === 'h', uniforms: { ...base, tA: { value: t.a }, tN: { value: t.n }, uUvs: { value: J.uvs[kind] } } });
    m.name = kind; return (cache[key] = m);
  }
  const irrAll = get(J.irr);
  /** the bare shape of a movable thing, ready to be drawn on its own */
  const typeOf = (s) => { const [p, nn, u, t] = s.b.map(get), k = s.sc / 65535, pos = new Float32Array(s.n * 3), lay = new Uint8Array(s.n), lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < s.n; i++) { for (let c = 0; c < 3; c++) { const v = (pos[i * 3 + c] = (p[i * 4 + c] + 32768) * k + s.lo[c]); lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); } lay[i] = p[i * 4 + 3]; } const A = (a, n, z = true) => new THREE.BufferAttribute(a, n, z);
    return { g: s.g, lo, hi, at: { position: A(pos, 3, false), aN: A(new Int8Array(nn), 4), aU: A(new Int16Array(u), 4), aT: A(new Uint8Array(t), 4), aL: A(lay, 1, false) }, ix: new THREE.BufferAttribute(new (s.n > 65535 ? Uint32Array : Uint16Array)(get(s.i)), 1) }; };
  // where everything goes: bucket = group | chunk | near-only
  const items = [], types = {}, solids = [];
  const buckets = new Map(), bucket = (g, c, lod) => { const k = g + '|' + c + '|' + lod; if (!buckets.has(k)) buckets.set(k, { g, c, lod, inst: [], loose: [], nv: 0, ni: 0 }); return buckets.get(k); };
  J.inst.forEach(([nm, m, t, io, c], n) => {
    const s = J.shared[nm], sc = Math.hypot(m[0], m[1], m[2]), size = s.r * sc, mv = movable(nm, m, J.road.R); let ref = null;
    if (mv) { ref = { ...mv, nm, mx: m, t, n, hide: [], light: irrAll.slice(io * 4, (io + s.n) * 4), extra: [] }; items.push(ref); types[nm] = types[nm] || typeOf(s); }
    else { const k = /^v\|\('(pole|cart)'/.exec(nm); if (k) solids.push({ kind: k[1], m }); }
    const add = (sh, lod, map) => { const b = bucket(s.g, c, lod); b.inst.push([sh, m, t, io, map, ref]); b.nv += sh.n; b.ni += J.blocks[sh.i][2]; };
    if (s.g === 'h') { const a = Math.atan2(-m[11], m[9] + J.road.R) * J.road.R, hc = c + (((a - J.road.SOF) / J.road.CH) % 1 > .5 ? .5 : 0); const put = (sh, lod, map) => { const b = bucket('h', hc, lod); b.inst.push([sh, m, t, io, map]); b.nv += sh.n; b.ni += J.blocks[sh.i][2]; }; put(s, 1); put(J.shared[s.lo_], 2, get(J.shared[s.lo_].map)); } else add(s, size < 0.62 ? 1 : s.far ? 3 : 0);
  });
  for (const l of J.loose) { const b = bucket(l.g, l.c, l.small); b.loose.push(l); b.nv += l.n; b.ni += J.blocks[l.i][2]; }
  const meshes = [], lists = new Map();
  for (const [key_, b] of buckets) {
    const tail = [];
    const n = b.nv, pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), uv = new Int16Array(n * 4), tint = new Uint8Array(n * 4), lay = new Uint8Array(n), isLm = b.g === 'w', lig = isLm ? new Uint16Array(n * 2) : new Uint8Array(n * 4), X = b.g === 'c' ? new Int16Array(n * 4) : null, IA = n > 65535 ? Uint32Array : Uint16Array, idx = new IA(b.ni), farIdx = b.lod === 3 ? [] : null; let v = 0, f = 0;
    for (const l of b.loose) {
      const [p, nn, u, t, x] = l.b.map(get), k = l.sc / 65535; for (let i = 0; i < l.n; i++) { pos[(v + i) * 3] = (p[i * 4] + 32768) * k + l.lo[0]; pos[(v + i) * 3 + 1] = (p[i * 4 + 1] + 32768) * k + l.lo[1]; pos[(v + i) * 3 + 2] = (p[i * 4 + 2] + 32768) * k + l.lo[2]; lay[v + i] = p[i * 4 + 3]; }
      nrm.set(nn.subarray(0, l.n * 4), v * 4); uv.set(u, v * 4); tint.set(t, v * 4); if (x) lig.set(x, v * (isLm ? 2 : 4)); if (X) X.set(get(l.x), v * 4); const ii = get(l.i); for (let i = 0; i < ii.length; i++) idx[f + i] = ii[i] + v; if (l.veh !== undefined) tail.push([l, f, ii.length]); v += l.n; f += ii.length;
    }
    for (const [sh, m, tt, io, map, ref] of b.inst) {
      const [p, nn, u, t] = sh.b.map(get), k = sh.sc / 65535, il = 1 / Math.hypot(m[0], m[1], m[2]), one = tt[0] === 1 && tt[1] === 1 && tt[2] === 1, T = tt.map(Math.sqrt), h = sh.g === 'h';
      for (let i = 0; i < sh.n; i++) {
        const x = (p[i * 4] + 32768) * k + sh.lo[0], y = (p[i * 4 + 1] + 32768) * k + sh.lo[1], z = (p[i * 4 + 2] + 32768) * k + sh.lo[2], q = v + i; pos[q * 3] = m[0] * x + m[3] * y + m[6] * z + m[9]; pos[q * 3 + 1] = m[1] * x + m[4] * y + m[7] * z + m[10]; pos[q * 3 + 2] = m[2] * x + m[5] * y + m[8] * z + m[11]; lay[q] = p[i * 4 + 3];
        const a = nn[i * 4], bb = nn[i * 4 + 1], c = nn[i * 4 + 2]; nrm[q * 4] = (m[0] * a + m[3] * bb + m[6] * c) * il; nrm[q * 4 + 1] = (m[1] * a + m[4] * bb + m[7] * c) * il; nrm[q * 4 + 2] = (m[2] * a + m[5] * bb + m[8] * c) * il; nrm[q * 4 + 3] = nn[i * 4 + 3];
        const j = (io + (map ? map[i] : i)) * 4; lig[q * 4] = irrAll[j]; lig[q * 4 + 1] = irrAll[j + 1]; lig[q * 4 + 2] = irrAll[j + 2]; lig[q * 4 + 3] = h ? Math.max(0, Math.min(255, (y - .3) * 180)) : 255;
      }
      uv.set(u, v * 4); if (one) tint.set(t, v * 4); else for (let i = 0; i < sh.n; i++) { const q = (v + i) * 4; tint[q] = Math.min(255, t[i * 4] * T[0]); tint[q + 1] = Math.min(255, t[i * 4 + 1] * T[1]); tint[q + 2] = Math.min(255, t[i * 4 + 2] * T[2]); tint[q + 3] = t[i * 4 + 3]; }
      const ii = get(sh.i); for (let i = 0; i < ii.length; i++) idx[f + i] = ii[i] + v; if (ref) ref.hide.push([key_, 0, f, ii.length]); if (farIdx) { const fi = get(sh.far); if (ref) ref.hide.push([key_, 1, farIdx.length, fi.length]); for (let i = 0; i < fi.length; i++) farIdx.push(fi[i] + v); } v += sh.n; f += ii.length;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(uv, 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aL', new THREE.BufferAttribute(lay, 1)); g.setAttribute(isLm ? 'aLm' : 'aI', new THREE.BufferAttribute(lig, isLm ? 2 : 4, true)); if (X) g.setAttribute('aX', new THREE.BufferAttribute(X, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const add = (kind, order = 0) => { const m = new THREE.Mesh(g, material(kind, Math.floor(b.c))); m.matrixAutoUpdate = false; m.renderOrder = order; m.userData = { g: kind, c: b.c, lod: b.lod, r: g.boundingSphere.radius, p: g.boundingSphere.center }; m.frustumCulled = b.g !== 'k'; group.add(m); meshes.push(m); return m; };
    if (b.g === 'w') { // the asphalt (layer 0) has a shader of its own
      const A = [], B = []; for (let i = 0; i < idx.length; i += 3) (lay[idx[i]] === 0 ? B : A).push(idx[i], idx[i + 1], idx[i + 2]); const Ar = n > 65535 ? Uint32Array : Uint16Array; g.setIndex(new THREE.BufferAttribute(new Ar(A), 1)); if (A.length) add('w');
      if (B.length) { const g2 = new THREE.BufferGeometry(); for (const k in g.attributes) g2.setAttribute(k, g.attributes[k]); g2.setIndex(new THREE.BufferAttribute(new Ar(B), 1)); g2.computeBoundingSphere(); const m = add('road', -1); m.geometry = g2; m.userData.r = g2.boundingSphere.radius; m.userData.p = g2.boundingSphere.center; }
    } else { add(b.g, { d: 2, c: 6, g: 5 }[b.g] || 0); if (farIdx) { const g2 = new THREE.BufferGeometry(); for (const k in g.attributes) g2.setAttribute(k, g.attributes[k]); g2.setIndex(new THREE.BufferAttribute(new IA(farIdx), 1)); g2.boundingSphere = g.boundingSphere; const m = add(b.g); m.geometry = g2; m.userData.lod = 4; lists.set(key_ + 1, g2.index); } }
    lists.set(key_ + 0, g.index); for (const [l, a, n2] of tail) { const it = items.find((q) => q.n === l.veh); if (it) { it.hide.push([key_, 0, a, n2]); it.extra.push({ g: l.g, l: { ...l, d: l.b.map(get), i: get(l.i).slice() } }); } }
    g.attributes.position.onUploadCallback = g.attributes.aN.onUploadCallback = g.attributes.aU.onUploadCallback = g.attributes.aT.onUploadCallback = function () { this.array = null; };
  }
  /** take a thing out of the baked street (its triangles collapse to nothing), or put it back */
  const swap = (it, away) => { if (it.away === away) return; it.away = away; for (const h of it.hide) { const ix = lists.get(h[0] + h[1]); if (!ix) continue; if (away) { h[4] = h[4] || ix.array.slice(h[2], h[2] + h[3]); ix.array.fill(0, h[2], h[2] + h[3]); } else ix.array.set(h[4], h[2]); ix.addUpdateRange(h[2], h[3]); ix.needsUpdate = true; } };
  pack.drop();
  /** choose what is worth drawing from here: small things only near by, people in two levels of detail */
  function lod(cam, mirror, near = 1) {
    for (const m of meshes) {
      const u = m.userData, d = Math.max(0, cam.distanceTo(u.p) - u.r); let on = true;
      if (u.g === 'h') on = u.lod === 1 ? d < 7 * near && !mirror : (d >= 7 * near || mirror) && d < (mirror ? 45 : 80); else if (u.lod === 1) on = d < (mirror ? 5 : 26) * near; else if (u.lod === 2) on = d < (mirror ? 18 : 52) * near; else if (u.lod === 3) on = d < 8 * near && !mirror; else if (u.lod === 4) on = d >= 8 * near || mirror;
      if (mirror && (u.g === 'road' || u.g === 'd' || u.g === 'c' || u.g === 'g')) on = false; m.visible = on;
    }
  }
  return { group, U, mir, cu, meshes, lod, material, items, types, solids, swap, probesOf };
}
