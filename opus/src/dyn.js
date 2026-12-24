// dyn.js — the things that move: the Neon Tiger with Somchai at the bars, a taxi, a motorbike.
import * as THREE from 'three';
import * as S from './shaders.js';
const M4 = THREE.Matrix4, V3 = THREE.Vector3;
export function buildDyn(pack, tex, world) {
  const { J, get } = pack, scene = new THREE.Group(), all = [];
  const p = J.probe, pd = get(p.b), pt = new THREE.DataTexture(new Uint8Array(pd), p.ns * 6, p.nl * p.nz, THREE.RGBAFormat); pt.minFilter = pt.magFilter = THREE.NearestFilter; pt.needsUpdate = true;
  const shared = { uPr: { value: pt }, uPg: { value: new THREE.Vector4(p.ns, p.s0, p.ds, p.nl) } };
  const envs = () => ({ uEnvA: { value: null }, uEnvB: { value: null }, uEnvPA: { value: new V3() }, uEnvPB: { value: new V3() }, uEnvMix: { value: 0 } });
  const keyD = { value: new V3(0, 1, 0) };
  /** one mesh of the pack; `env` is shared by all the parts of one vehicle */
  function part(key, env, o = {}) {
    const d = J.dyn[key], [ps, nn, u, t, s] = d.b.map(get), n = d.n, k = d.sc / 65535, pos = new Float32Array(n * 3), lay = new Uint8Array(n); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) pos[i * 3 + c] = (ps[i * 4 + c] + 32768) * k + d.lo[c]; lay[i] = o.layer ?? ps[i * 4 + 3]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(nn), 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(new Int16Array(u), 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(new Uint8Array(t), 4, true)); g.setAttribute('aL', new THREE.BufferAttribute(lay, 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(get(d.i)), 1)); if (s && d.g !== 's' && d.g !== 'g') g.setAttribute('aS', new THREE.BufferAttribute(new Uint8Array(s), 4, true));
    const U = { ...world.U, ...shared, ...env, uM: { value: new M4() }, uUvs: { value: J.uvs[d.g] }, uLamp: { value: 1 }, uSelf: { value: 1 }, uGain: { value: o.gain || 1.15 }, uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) }, uKey: { value: new V3(...(o.key || [0, 0, 0])) }, uKeyD: keyD, uShine: { value: o.shine || 1 } }, def = {}; let vs = S.DYN_VS, fs = S.DYN_FS, extra = {};
    if (d.g === 's') { vs = S.DSIGN_VS; fs = S.SIGN_FS; U.tA = { value: tex.signs.a }; }
    else if (d.g === 'g') { vs = S.GLASS_VS; fs = S.GLASS_FS; def.DYN = 1; extra = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }; }
    else {
      const T = o.tex || (d.g === 'h' ? tex.people : tex.world); U.tA = { value: T.a }; U.tN = { value: T.n }; if (d.g === 'h') { def.CUT = 1; extra.alphaToCoverage = true; extra.side = THREE.DoubleSide; } else def.PAINT = 1;
      if (d.PL !== undefined) { def.STEER = 1; U.uSteer = { value: 0 }; g.setAttribute('aPL', new THREE.BufferAttribute(new Int16Array(get(d.PL)), 4, true)); g.setAttribute('aPR', new THREE.BufferAttribute(new Int16Array(get(d.PR)), 4, true)); }
    }
    const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, defines: def, uniforms: U, ...extra })); m.frustumCulled = false; m.renderOrder = d.g === 'g' ? 7 : 1; m.userData.U = U; scene.add(m); return m;
  }
  const obj = (parts) => { const env = envs(), o = { env, m: {}, M: new M4(), set(M) { this.M.copy(M); for (const k in this.m) this.m[k].userData.U.uM.value.copy(M); }, each(f) { for (const k in this.m) f(this.m[k], this.m[k].userData.U); }, show(v) { this.each((m) => (m.visible = v)); } }; for (const [k, key, opt] of parts) o.m[k] = part(key, env, opt); all.push(o); return o; };
  const HK = [.25, .27, .40], P = { gain: 1.75, key: HK, shine: 1.95 };
  const hero = obj([['body', 'body', P], ['bar', 'bar', P], ['wf', 'wf', { gain: 1.4, key: [.2, .2, .28], shine: 1.3 }], ['wr', 'wr', { gain: 1.4, key: [.2, .2, .28], shine: 1.3 }], ['wl', 'wr', { gain: 1.4, key: [.2, .2, .28], shine: 1.3 }], ['som', 'som', { layer: 0, tex: tex.somchai, gain: 1.7, key: [.42, .41, .46], tint: [.98, 1.0, 1.04] }], ['sign', 'tuk_sign'], ['glass', 'tuk_glass']]);
  const taxi = obj([['b', 'taxi', { shine: 1.2 }], ['s', 'taxi_sign'], ['g', 'taxi_glass']]), bike = obj([['b', 'bike'], ['s', 'bike_sign']]);
  return { scene, all, hero, taxi, bike, shared, key: keyD };
}
/** pose the tuk-tuk: root matrix, steering (+ = left), wheel roll */
const PV = new V3(0, .70, -1.30), AX = new V3(0, 1, .24).normalize(), a = new M4(), b = new M4(), c = new M4();
export function poseHero(h, root, steer, spin, spinF = spin * 1.085) {
  const u = (k) => h.m[k].userData.U, set = (k, M) => u(k).uM.value.copy(M); set('body', root); set('som', root); set('sign', root); set('glass', root); u('som').uSteer.value = Math.max(-1, Math.min(1, steer / .42));
  a.makeTranslation(PV.x, PV.y, PV.z); b.makeRotationAxis(AX, steer); a.multiply(b).multiply(b.makeTranslation(-PV.x, -PV.y, -PV.z)); c.multiplyMatrices(root, a); set('bar', c); c.multiply(a.makeTranslation(0, .235, -1.42)).multiply(b.makeRotationX(-spinF)); set('wf', c);
  for (const [k, x] of [['wr', .63], ['wl', -.63]]) { c.copy(root).multiply(a.makeTranslation(x, .255, .92)).multiply(b.makeRotationX(-spin)); set(k, c); }
}
