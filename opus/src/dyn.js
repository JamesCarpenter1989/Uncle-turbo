// dyn.js — the things that move: the Neon Tiger with Somchai at the bars, a taxi, a motorbike and its rider, people walking.
import * as THREE from 'three';
import * as S from './shaders.js';
const M4 = THREE.Matrix4, V3 = THREE.Vector3;
export function buildDyn(pack, tex, world) {
  const { J, get } = pack, scene = new THREE.Group(), all = [];
  const p = J.probe, pd = get(p.b), pt = new THREE.DataTexture(new Uint8Array(pd), p.ns * 6, p.nl * p.nz, THREE.RGBAFormat); pt.minFilter = pt.magFilter = THREE.NearestFilter; pt.needsUpdate = true;
  const shared = { uPr: { value: pt }, uPg: { value: new THREE.Vector4(p.ns, p.s0, p.ds, p.nl) } };
  const envs = () => ({ uEnvA: { value: null }, uEnvB: { value: null }, uEnvPA: { value: new V3() }, uEnvPB: { value: new V3() }, uEnvMix: { value: 0 } });
  /** one mesh of the pack; `env` is shared by all the parts of one vehicle */
  function part(key, env, o = {}) {
    const d = J.dyn[key], [ps, nn, u, t, s] = d.b.map(get), n = d.n, k = d.sc / 65535, pos = new Float32Array(n * 3), lay = new Uint8Array(n); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) pos[i * 3 + c] = (ps[i * 4 + c] + 32768) * k + d.lo[c]; lay[i] = o.layer ?? ps[i * 4 + 3]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(nn), 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(new Int16Array(u), 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(new Uint8Array(t), 4, true)); g.setAttribute('aL', new THREE.BufferAttribute(lay, 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(get(d.i)), 1)); if (s && d.g !== 's' && d.g !== 'g') g.setAttribute('aS', new THREE.BufferAttribute(new Uint8Array(s), 4, true));
    const U = { ...world.U, ...shared, ...env, uM: { value: new M4() }, uUvs: { value: J.uvs[d.g] }, uLamp: { value: 1 }, uSelf: { value: 1 }, uGain: { value: o.gain || 1.15 }, uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) } }, def = {}; let vs = S.DYN_VS, fs = S.DYN_FS, extra = {};
    if (d.g === 's') { vs = S.DSIGN_VS; fs = S.SIGN_FS; U.tA = { value: tex.signs.a }; }
    else if (d.g === 'g') { vs = S.GLASS_VS; fs = S.GLASS_FS; def.DYN = 1; extra = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }; }
    else {
      const T = o.tex || (d.g === 'h' ? tex.people : tex.world); U.tA = { value: T.a }; U.tN = { value: T.n }; if (d.g === 'h') { def.CUT = 1; extra.alphaToCoverage = true; extra.side = THREE.DoubleSide; } else def.PAINT = 1;
      if (d.PL !== undefined) { def.STEER = 1; U.uSteer = { value: 0 }; g.setAttribute('aPL', new THREE.BufferAttribute(new Int16Array(get(d.PL)), 4, true)); g.setAttribute('aPR', new THREE.BufferAttribute(new Int16Array(get(d.PR)), 4, true)); }
      if (d.fr) { // a walk, 16 poses in a texture
        const f = d.fr, q = get(f.b), N = f.n * n, w = 1024, h = Math.ceil(N / w), a = new Float32Array(w * h * 4), nb = new Uint8Array(w * h * 4), kk = 1 / 65535; for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) a[i * 4 + c] = (q[i * 4 + c] + 32768) * kk;
        const ix = get(d.i), A = new V3(), B = new V3(), C = new V3(), at = (v, i) => v.set(a[i * 4], a[i * 4 + 1], a[i * 4 + 2]);
        for (let fr = 0; fr < f.n; fr++) { const acc = new Float32Array(n * 3), o0 = fr * n; for (let i = 0; i < ix.length; i += 3) { at(A, o0 + ix[i]); at(B, o0 + ix[i + 1]); at(C, o0 + ix[i + 2]); B.sub(A); C.sub(A); B.cross(C); for (let e = 0; e < 3; e++) { const v = ix[i + e] * 3; acc[v] += B.x; acc[v + 1] += B.y; acc[v + 2] += B.z; } }
          // (vertices split at texture seams share a place: weld their normals)
          const map = new Map(); for (let i = 0; i < n; i++) { const kq = q[(o0 + i) * 4] + ',' + q[(o0 + i) * 4 + 1] + ',' + q[(o0 + i) * 4 + 2]; const e = map.get(kq); if (e) { e[0] += acc[i * 3]; e[1] += acc[i * 3 + 1]; e[2] += acc[i * 3 + 2]; e[3].push(i); } else map.set(kq, [acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2], [i]]); }
          for (const [x, y, z, l] of map.values()) { const m = 1 / (Math.hypot(x, y, z) || 1); for (const i of l) { const j = (o0 + i) * 4; nb[j] = (x * m * .5 + .5) * 255; nb[j + 1] = (y * m * .5 + .5) * 255; nb[j + 2] = (z * m * .5 + .5) * 255; } } }
        const mk = (dd, ty) => { const t2 = new THREE.DataTexture(dd, w, h, THREE.RGBAFormat, ty); t2.minFilter = t2.magFilter = THREE.NearestFilter; t2.needsUpdate = true; return t2; };
        def.VAT = 1; U.uFr = { value: mk(a, THREE.FloatType) }; U.uFn = { value: mk(nb, THREE.UnsignedByteType) }; U.uFl = { value: new V3(...f.lo) }; U.uFs = { value: f.sc }; U.uPh = { value: 0 }; U.uNf = { value: n };
      }
    }
    const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, defines: def, uniforms: U, ...extra })); m.frustumCulled = false; m.renderOrder = d.g === 'g' ? 7 : 1; m.userData.U = U; scene.add(m); return m;
  }
  const obj = (parts) => { const env = envs(), o = { env, m: {}, M: new M4(), set(M) { this.M.copy(M); for (const k in this.m) this.m[k].userData.U.uM.value.copy(M); }, each(f) { for (const k in this.m) f(this.m[k], this.m[k].userData.U); }, show(v) { this.each((m) => (m.visible = v)); } }; for (const [k, key, opt] of parts) o.m[k] = part(key, env, opt); all.push(o); return o; };
  const hero = obj([['body', 'body', { gain: 1.45 }], ['bar', 'bar', { gain: 1.45 }], ['wf', 'wf'], ['wr', 'wr'], ['wl', 'wr'], ['som', 'som', { layer: 0, tex: tex.somchai, gain: 1.5, tint: [.90, 1.02, 1.20] }], ['sign', 'tuk_sign'], ['glass', 'tuk_glass']]);
  const taxi = obj([['b', 'taxi'], ['s', 'taxi_sign']]), bike = obj([['b', 'bike'], ['r', 'rider'], ['s', 'bike_sign']]), walkers = ['walk1', 'walk2', 'walk3', 'walk4'].map((k) => obj([['b', k]]));
  return { scene, all, hero, taxi, bike, walkers };
}
/** pose the tuk-tuk: root matrix, steering (+ = left), wheel roll */
const PV = new V3(0, .70, -1.30), AX = new V3(0, 1, .24).normalize(), a = new M4(), b = new M4(), c = new M4();
export function poseHero(h, root, steer, spin) {
  const u = (k) => h.m[k].userData.U, set = (k, M) => u(k).uM.value.copy(M); set('body', root); set('som', root); set('sign', root); set('glass', root); u('som').uSteer.value = Math.max(-1, Math.min(1, steer / .42));
  a.makeTranslation(PV.x, PV.y, PV.z); b.makeRotationAxis(AX, steer); a.multiply(b).multiply(b.makeTranslation(-PV.x, -PV.y, -PV.z)); c.multiplyMatrices(root, a); set('bar', c); c.multiply(a.makeTranslation(0, .235, -1.42)).multiply(b.makeRotationX(-spin * 1.085)); set('wf', c);
  for (const [k, x] of [['wr', .63], ['wl', -.63]]) { c.copy(root).multiply(a.makeTranslation(x, .255, .92)).multiply(b.makeRotationX(-spin)); set(k, c); }
}
