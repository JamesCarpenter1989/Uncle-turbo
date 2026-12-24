// main.js — Uncle Turbo, the Opus slice: 150 m of Yaowarat Road just after rain. Load, build, capture reflections, drive.
import * as THREE from 'three';
import { fetchAll, makeKtx, texSet, openPack } from './data.js';
import { buildWorld } from './world.js';
import { buildDyn, poseHero } from './dyn.js';
import { Post } from './post.js';
import * as S from './shaders.js';
import { Controls } from './input.js';
import { Drive } from './drive.js';
import { Sound } from './sound.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), V3 = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), base = new URL('./data/', document.baseURI).href;
const TIERS = {
  high: { w: 2400, ms: 4, mirror: .5, near: 1.7, label: 'HIGH' }, medium: { w: 1440, ms: 4, mirror: .4, near: .9, label: 'MEDIUM' }, low: { w: 960, ms: 2, mirror: 0, near: .6, label: 'LOW' },
};
const ORDER = ['low', 'medium', 'high'];
async function boot() {
  const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true; renderer.info.autoReset = false; renderer.sortObjects = true;
  const bar = $('bar'), say = (t, f) => { $('msg').textContent = t; if (f != null) bar.style.transform = `scaleX(${f})`; };
  const sizes = window.OPUS_SIZES, V = window.OPUS_V || '', files = {}; for (const k in sizes) files[k] = base + k + (V ? '?v=' + V : '');
  say('Loading the street', 0); const got = await fetchAll(files, sizes, (f, d) => say(`Loading the street · ${(d / 1e6).toFixed(0)} MB`, f * .72));
  say('Unpacking textures', .74); const ktx = makeKtx(renderer, base), tex = {}, tick = () => new Promise((r) => setTimeout(r)); const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const [i, k] of ['world', 'props', 'people', 'somchai', 'signs'].entries()) { tex[k] = await texSet(ktx, got[k + '.tex'], { aniso: k === 'world' || k === 'signs' ? aniso : 2 }); say('Unpacking textures', .74 + .03 * (i + 1)); await tick(); }
  const image = async (n) => createImageBitmap(new Blob([got[n]], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const layers = async (names) => { const im = await Promise.all(names.map(image)), w = im[0].width, h = im[0].height, d = new Uint8Array(w * h * 4 * im.length), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); im.forEach((b, i) => { g.globalCompositeOperation = 'copy'; g.drawImage(b, 0, 0); d.set(g.getImageData(0, 0, w, h).data, i * w * h * 4); b.close(); }); const t = new THREE.DataArrayTexture(d, w, h, im.length); t.format = THREE.RGBAFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t; };
  const lm = await layers(['lm0.webp', 'lm1.webp']), lmd = await layers(['ld0.webp', 'ld1.webp']); await tick();
  // one tiling cloud of noise: puddles, wear, steam, the sky
  const noise = (() => { const n = 256, d = new Uint8Array(n * n * 4); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; for (let c = 0; c < 4; c++) { const a = new Float32Array(n * n); for (let o = 0; o < 5; o++) { const f = 4 << o, g = Float32Array.from({ length: f * f }, rnd), amp = .5 ** o; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n * f, Y = y / n * f, i = X | 0, j = Y | 0; let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const G = (p, q) => g[((q % f) * f) + (p % f)]; a[y * n + x] += amp * ((G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v); } } let lo = 9, hi = -9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < n * n; i++) d[i * 4 + c] = (a[i] - lo) / (hi - lo) * 255; } const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
  say('Building Yaowarat Road', .92); await tick(); const pack = await openPack(got['street.bin']); const world = buildWorld(renderer, pack, tex, lm, lmd, noise); await tick(); const dyn = buildDyn(pack, tex, world); pack.drop(); for (const k in got) delete got[k];
  const J = pack.J, R = J.road.R, HR = J.road.HR, U = world.U;
  const scene = new THREE.Scene(); scene.matrixAutoUpdate = false; scene.add(world.group, dyn.scene);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.SKY_VS, fragmentShader: S.SKY_FS, side: THREE.BackSide, depthWrite: false, uniforms: U })); sky.frustumCulled = false; sky.renderOrder = 0.5; scene.add(sky);
  /** metres along the road, metres right of its middle -> world */
  const at = (s, l, y = 0) => { const a = s / R; return new V3(-R * (1 - Math.cos(a)) + l * Math.cos(a), y, -(R * Math.sin(a) + l * Math.sin(a))); };
  const steamAt = [[17.5, 7.55], [50.5, -7.55], [79, 7.55], [27, -7.55], [44, 7.55], [89, -7.55]]; const steam = (() => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = []; for (const [s, l] of steamAt) for (let i = 0; i < 5; i++) { const p = at(s - .4 + i * .15, l, 1.15); a.push(p.x, p.y, p.z, .13 + .02 * (i % 3)); } g.setAttribute('aI0', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = a.length / 4; const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.STEAM_VS, fragmentShader: S.STEAM_FS, transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise } })); m.frustumCulled = false; m.renderOrder = 8; scene.add(m); return m; })();

  // ---- reflections: the street photographed into cubes every 11 m, once
  say('Catching the reflections', .96); await tick(); const PS = [], cubeAt = [-34, -20, -8, 3, 14, 25, 36, 47, 58, 69, 80, 91, 102, 113, 125, 146]; dyn.scene.visible = false; steam.visible = false; world.lod(new V3(0, 2, 0), false, 50); world.meshes.forEach((m) => { if (m.userData.g === 'h') m.visible = m.userData.lod === 2; });
  world.mir.uMirOn.value = 0; for (const s of cubeAt) { const rt = new THREE.WebGLCubeRenderTarget(Q.get('probe') || 128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.1, 500, rt); cc.position.copy(at(s, 0, 1.7)); U.uCam.value.copy(cc.position); cc.update(renderer, scene); PS.push({ s, p: cc.position.clone(), t: rt.texture }); }
  dyn.scene.visible = true; steam.visible = true; world.mir.uMirOn.value = 1; U.uEnvK.value = 1;
  const probeAt = (env, s) => { let i = 0; while (i < PS.length - 2 && PS[i + 1].s < s) i++; const A = PS[i], B = PS[i + 1], t = clamp((s - A.s) / (B.s - A.s), 0, 1); env.uEnvA.value = A.t; env.uEnvB.value = B.t; env.uEnvPA.value.copy(A.p); env.uEnvPB.value.copy(B.p); env.uEnvMix.value = t * t * (3 - 2 * t); };
  world.cu.forEach((e, c) => { probeAt(e, J.road.SOF + (c + .5) * J.road.CH); e.uEnvMix.value = Math.round(e.uEnvMix.value); });
  U.uFogD.value = .0062;

  // ---- picture size and quality
  const post = new Post(renderer), camera = new THREE.PerspectiveCamera(55, 2, .12, 520), mcam = new THREE.PerspectiveCamera(); let mrt = null, tier = 'high', auto = true;
  const setTier = (t, keep) => { tier = t; const T = TIERS[t]; const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, T.w / Math.max(w, h)); const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)); renderer.setPixelRatio(1); renderer.setSize(W, H, false); post.size(W, H, T.ms); U.uRes.value.set(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); if (mrt) mrt.dispose(); mrt = null; if (T.mirror) { mrt = new THREE.WebGLRenderTarget(Math.round(W * T.mirror), Math.round(H * T.mirror), { type: THREE.HalfFloatType, generateMipmaps: true, samples: t === 'high' ? 2 : 0, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); mrt.texture.wrapS = mrt.texture.wrapT = THREE.ClampToEdgeWrapping; } world.mir.uMir.value = mrt && mrt.texture; world.mir.uMirOn.value = mrt ? 1 : 0; $('q').textContent = T.label; if (keep) try { localStorage.setItem('ut-opus-q', t); } catch (e) { /* private mode */ } };
  let saved = null; try { saved = localStorage.getItem('ut-opus-q'); } catch (e) { /* private mode */ } setTier(TIERS[Q.get('q')] ? Q.get('q') : TIERS[saved] ? saved : 'high'); if (saved || Q.get('q')) auto = false; addEventListener('resize', () => setTier(tier));
  $('q').onclick = () => { auto = false; setTier(ORDER[(ORDER.indexOf(tier) + 2) % 3], true); };

  // ---- driving, the others on the road, people walking
  const input = new Controls(canvas), drive = new Drive(J), sound = new Sound(); const cars = [{ o: dyn.taxi, s: 46, l: -1.65, v: 6.2, hl: 2.3, hw: .95, roll: 0 }, { o: dyn.bike, s: -30, l: 3.4, v: 8.2, hl: 1.0, hw: .4, roll: 0 }];
  const walks = [{ o: dyn.walkers[0], s: 6, l: HR + 2.32, d: 1, v: 1.18 }, { o: dyn.walkers[1], s: 41, l: HR + 2.05, d: -1, v: 1.26 }, { o: dyn.walkers[2], s: 34, l: -HR - 2.25, d: 1, v: .95 }, { o: dyn.walkers[3], s: 72, l: -HR - 2.1, d: -1, v: .98 }]; walks.forEach((w, i) => (w.ph = i * 3.7));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1), camS = { yaw: 0, px: 0, look: new V3(), init: false, orbit: 0, tilt: 0, dist: 6.2 }; const api = { free: null, manual: false };
  function place(o, s, l, h, roll = 0) { const p = at(s, l); e.set(0, s / R + h, roll, 'YXZ'); M.compose(p, q.setFromEuler(e), one); o.set(M); probeAt(o.env, s); return p; }
  const blob = (i, p, h, hw, hl, k = .82) => { U.uBlob.value[i].set(p.x, p.y, p.z, k); U.uBlobD.value[i].set(Math.cos(h), -Math.sin(h), hw, hl); };
  function step(dt) {
    const I = input.poll(dt); drive.update(dt, I, cars); U.uTime.value += dt; const D = drive, p = at(D.s, D.l, D.bob); 
    e.set(D.pitch, D.h, D.roll, 'YXZ'); M.compose(p, q.setFromEuler(e), one); poseHero(dyn.hero, M, D.steer, D.spin); probeAt(dyn.hero.env, D.s); dyn.hero.each((m, u) => { u.uLamp.value = 1; }); if (I.brake) dyn.hero.m.body.userData.U.uLamp.value = 1.25;
    blob(0, p, D.h, .60, 1.42, .86); const fw = new V3(-Math.sin(D.h), 0, -Math.cos(D.h)); U.uHead.value.set(p.x + fw.x * 1.55, .80, p.z + fw.z * 1.55, 2.6); const hd = new V3(fw.x, -.10, fw.z).normalize(); U.uHeadD.value.set(hd.x, hd.y, hd.z, 0); U.uGlow.value.set(p.x, 0, p.z, 1.15); U.uGlowD.value.set(Math.cos(D.h), -Math.sin(D.h), 0, 0);
    for (const [i, c] of cars.entries()) { // they keep their lane, and wait behind whatever is in it
      let v = c.v; for (const b of [D, ...cars]) { if (b === c) continue; const ds = b.s - c.s, dl = Math.abs(b.l - c.l); if (ds > 0 && ds < 11 && dl < 1.7) v = Math.min(v, Math.max(0, (ds - 4.4) * 1.1)); } c.cv = (c.cv ?? v) + clamp(v - (c.cv ?? v), -7 * dt, 2.2 * dt); c.s += c.cv * dt; if (c.s > 172) { c.s = -56; c.cv = c.v; } const far = smooth(172, 158, c.s) * smooth(-56, -48, c.s); c.o.show(far > .02); const cp = place(c.o, c.s, c.l + .12 * Math.sin(c.s * .07), .0084 * Math.cos(c.s * .07), 0); blob(1 + i, cp, c.s / R, c.hw - .12, c.hl - .15, .84 * far); }
    for (const [i, w] of walks.entries()) { w.s += w.v * w.d * dt; if (w.s > 122) w.d = -1; if (w.s < -30) w.d = 1; w.ph = (w.ph + w.v * dt / 1.32 * 16) % 16; w.t = (w.t ?? (w.d > 0 ? 0 : Math.PI)); w.t += ((w.d > 0 ? 0 : Math.PI) - w.t) * Math.min(1, dt * 3); const wp = at(w.s, w.l, J.road.KH); e.set(0, w.s / R + w.t, 0, 'YXZ'); M.compose(wp, q.setFromEuler(e), one); w.o.set(M); w.o.m.b.userData.U.uPh.value = w.ph; probeAt(w.o.env, w.s); blob(3 + i, wp, w.s / R, .13, .17, .55); }
    look(dt, I, p); sound.update(D, I, dt);
  }
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function look(dt, I, p) {
    const D = drive; if (api.free) { camera.position.set(...api.free.pos); camera.up.set(0, 1, 0); camera.lookAt(...api.free.look); if (api.free.fov && camera.fov !== api.free.fov) { camera.fov = api.free.fov; camera.updateProjectionMatrix(); } return; }
    const road = D.s / R, turn = D.h - road; const back = Math.abs(turn) > 1.9; const want = road + clamp(turn, -1.9, 1.9) * (Math.abs(D.v) > .6 || back ? .55 : .35) + (back ? Math.sign(turn) * (Math.abs(turn) - 1.9) * 1. : 0); if (!camS.init) { camS.yaw = want; camS.init = true; camS.v = 0; }
    camS.yaw += (want - camS.yaw) * (1 - Math.exp(-dt * 2.6)); camS.orbit = I.orbit; camS.tilt = I.tilt; camS.v += (D.v - camS.v) * (1 - Math.exp(-dt * 2.2));
    const yaw = camS.yaw + camS.orbit, dist = 5.75 + camS.v * .07 + (I.zoom || 0), y = 1.98 + camS.tilt * 3.2; let cx = p.x + Math.sin(yaw) * dist, cz = p.z + Math.cos(yaw) * dist; // keep out of the shop fronts
    const l = Math.hypot(cx + R, cz) - R, lim = HR + 2.55, k = clamp(l, -lim, lim) - l; const a = Math.atan2(-cz, cx + R); cx += Math.cos(a) * k; cz -= Math.sin(a) * k; camera.position.set(cx, Math.max(.35, y), cz); const o = Math.min(1, Math.abs(camS.orbit) * 1.2 + Math.abs(camS.tilt) * 1.5), ah = 9 * (1 - o); camera.up.set(0, 1, 0); camera.lookAt(p.x - Math.sin(yaw) * ah, 1.32 + .12 * (1 - o), p.z - Math.cos(yaw) * ah); camera.rotateZ(D.roll * .18); const f = 55 + clamp(camS.v / 14, 0, 1) * 7; if (Math.abs(camera.fov - f) > .02) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
  // ---- one frame: the mirror first, then the street, then the finish
  const mp = new V3(), md = new V3(), mu = new V3(), stats = { calls: 0, tris: 0 };
  function draw() {
    renderer.info.reset(); camera.updateMatrixWorld(); const T = TIERS[tier];
    if (mrt) { camera.getWorldDirection(md); mp.copy(camera.position); mu.set(0, 1, 0).applyQuaternion(camera.quaternion); mcam.position.set(mp.x, -mp.y, mp.z); mcam.up.set(mu.x, -mu.y, mu.z).negate(); mcam.up.set(-mu.x, mu.y, -mu.z); mcam.lookAt(mp.x + md.x, -mp.y - md.y, mp.z + md.z); mcam.projectionMatrix.copy(camera.projectionMatrix); mcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); mcam.updateMatrixWorld(); world.mir.uMVP.value.multiplyMatrices(mcam.projectionMatrix, mcam.matrixWorldInverse); world.lod(camera.position, true, T.near); U.uCam.value.copy(mcam.position); steam.visible = false; dyn.hero.m.glass.visible = false; renderer.setRenderTarget(mrt); renderer.render(scene, mcam); steam.visible = true; dyn.hero.m.glass.visible = true; }
    world.lod(camera.position, false, T.near); U.uCam.value.copy(camera.position); renderer.setRenderTarget(post.hdr); renderer.render(scene, camera); post.render(U.uTime.value); stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  }
  say('Ready', 1); step(1 / 60); draw(); Object.assign(api, { step, draw, drive, camera, world, dyn, post, stats, at, cars, walks, setTier, U, THREE, input, scene, renderer, probes: PS, }); Object.defineProperty(api, 'tier', { get: () => tier }); window.OPUS = api;
  document.body.classList.add('ready'); setTimeout(() => $('load').remove(), 900); $('snd').onclick = () => $('snd').classList.toggle('off', !sound.toggle()); addEventListener('pointerdown', () => sound.start(), { once: true }); addEventListener('keydown', () => sound.start(), { once: true });
  $('hide').onclick = (ev) => { ev.stopPropagation(); document.body.classList.add('clean'); setTimeout(() => addEventListener('click', function back(e2) { if (e2.clientY < innerHeight * .28 && e2.clientX > innerWidth * .6) { document.body.classList.remove('clean'); removeEventListener('click', back); } }), 60); }; addEventListener('keydown', (k) => { if (k.code === 'KeyH') document.body.classList.toggle('clean'); });
  $('fs').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } } catch (er) { /* not offered here */ } };
  // the finer textures come in behind the game: fetched after the first frames, unpacked off the main thread, swapped in whole
  api.hd = (async () => { if (tier === 'low' || Q.has('nohd')) return ktx.dispose(); document.body.classList.add('hd'); for (const f of window.OPUS_HD || []) { const k = f.replace('_hd.tex', ''), r = await fetch(base + f + (V ? '?v=' + V : '')); if (!r.ok) continue; const T = await texSet(ktx, await r.arrayBuffer(), { aniso }), old = tex[k]; scene.traverse((o) => { const u = o.material && o.material.uniforms; if (!u) return; if (u.tA && u.tA.value === old.a) u.tA.value = T.a; if (u.tN && u.tN.value === old.n) u.tN.value = T.n; }); renderer.initTexture(T.a); if (T.n) renderer.initTexture(T.n); old.a.dispose(); if (old.n) old.n.dispose(); tex[k] = T; } ktx.dispose(); })().catch((er) => console.warn('finer textures:', er.message)).finally(() => document.body.classList.remove('hd'));
  let last = performance.now(), fr = 0, acc = 0, slow = 0, settle = 0; const fps = $('fps');
  function frame(now) {
    requestAnimationFrame(frame); const real = (now - last) / 1000, dt = clamp(real, 0, .05); last = now; if (api.manual || document.hidden) return; step(dt); draw(); fr++; acc += real; settle += real;
    if (acc >= .5) { const f = fr / acc; fps.textContent = Math.round(f) + ' fps'; api.fps = f; if (auto && settle > 4) { slow = f < 44 ? slow + acc : 0; if (slow > 3 && tier !== 'low') { setTier(ORDER[ORDER.indexOf(tier) - 1]); slow = 0; settle = 0; } } fr = 0; acc = 0; }
  }
  requestAnimationFrame(frame);
}
boot().catch((er) => { console.error(er); const m = $('msg'); if (m) { m.textContent = 'Could not load: ' + (er && er.message || er); m.insertAdjacentHTML('beforeend', '<br><button onclick="location.reload()">Try again</button>'); } });
