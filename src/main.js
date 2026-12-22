// main.js — boot, game loop, chase camera, HUD. Stage 0 "look test".
//
// Module map (stage 1 notes in each file):
//   kit.js        geometry batching helpers (merge everything -> few draw calls)
//   textures.js   all canvas-painted textures / atlases
//   materials.js  the shared material set
//   city.js       street, shophouses, signs, poles, gate, street life
//   tuktuk.js     tuk-tuk MODEL (player + rival)        <- keep for stage 1
//   controller.js arcade kinematic controller           <- replace with Rapier in stage 1
//   vehicles.js   taxis, bus, songthaew, motorbike
//   input.js      touch / keyboard
//   post.js       bloom, tone mapping, grain, quality switch
import * as THREE from 'three';
import { buildTextures, FONT_PROBE_CJK, FONT_PROBE_THAI } from './textures.js';
import { buildMaterials } from './materials.js';
import { buildCity, STREET } from './city.js';
import { buildTukTuk } from './tuktuk.js';
import { ArcadeController } from './controller.js';
import { buildTraffic } from './vehicles.js';
import { createInput } from './input.js';
import { createPost } from './post.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Sign textures are painted with these web fonts, so wait for them (but never for long). */
async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const want = [
    document.fonts.load('700 32px Kanit', FONT_PROBE_THAI + ' NOODLE 99.99'),
    document.fonts.load('900 32px "Noto Sans TC"', FONT_PROBE_CJK),
    document.fonts.load('italic 800 32px Kanit', 'ลุงเทอร์โบ'),
    document.fonts.load('32px Bungee', 'UNCLE TURBO'),
  ].map((p) => p.catch(() => null));
  await Promise.race([Promise.all(want), sleep(3500)]);
}

async function boot() {
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.info.autoReset = false; // we reset once per frame so the count includes post passes

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07051a);
  scene.fog = new THREE.FogExp2(0x30103f, 0.0056); // purple-pink night haze
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1800);

  await loadFonts();
  await sleep(30); // let "loading…" paint before the canvas work blocks the thread

  const tex = buildTextures(renderer);
  const M = buildMaterials(tex);
  scene.environment = tex.env; // reflections for chrome / car paint only
  scene.environmentIntensity = 1.1;

  // Only two real lights (vehicles are the only lit objects). Everything else
  // is emissive texture + bloom + additive sprites.
  scene.add(new THREE.HemisphereLight(0x9a7ae0, 0x5a2a4a, 1.5));
  const key = new THREE.DirectionalLight(0xffb8d8, 1.5); // from behind the camera, so rear ends read clearly
  key.position.set(1.5, 5, 8);
  scene.add(key);

  buildCity(scene, tex, M);
  const traffic = buildTraffic(scene, tex, M);
  const player = buildTukTuk(M, tex); // "Neon Tiger"
  scene.add(player);
  const ctrl = new ArcadeController();
  const input = createInput(window);
  const post = createPost(renderer, scene, camera, M.glow);

  // ---- quality toggle -------------------------------------------------------
  const qBtn = $('quality');
  const setQuality = (q, save = true) => {
    post.setQuality(q);
    qBtn.textContent = q === 'high' ? 'Quality: High' : 'Quality: Low';
    $('grainless').hidden = q === 'high';
    if (save) { try { localStorage.setItem('ut-quality', q); } catch (e) { /* private mode */ } }
  };
  let saved = null;
  try { saved = localStorage.getItem('ut-quality'); } catch (e) { /* ignore */ }
  setQuality(saved === 'low' ? 'low' : 'high', false);
  qBtn.addEventListener('click', () => setQuality(post.quality === 'high' ? 'low' : 'high'));
  window.addEventListener('resize', () => post.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => post.resize(), 250));

  // ---- start overlay ----------------------------------------------------------
  const startEl = $('start');
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    startEl.classList.add('gone');
    ctrl.active = true;
    // Fullscreen + landscape lock where the browser allows it (Android Chrome does; iOS refuses).
    try {
      const el = document.documentElement;
      const fs = el.requestFullscreen || el.webkitRequestFullscreen;
      const p = fs ? fs.call(el, { navigationUI: 'hide' }) : null;
      const lock = () => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => {}); } catch (e) { /* refused */ } };
      if (p && p.then) p.then(lock).catch(() => {}); else lock();
    } catch (e) { /* refused: carry on windowed */ }
  };
  $('tap').textContent = 'แตะเพื่อเริ่ม · TAP TO START';
  startEl.classList.add('ready');
  startEl.addEventListener('click', start);
  window.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') start(); });

  // ---- chase camera -----------------------------------------------------------
  const cam = { x: 0 };
  const updateCamera = (dt) => {
    const tx = ctrl.x * 0.8;
    cam.x += (tx - cam.x) * (1 - Math.exp(-dt * 4.5));
    const k = ctrl.speed / ctrl.cruise;
    camera.position.set(cam.x, 2.2, ctrl.z + 6.3 + 0.7 * k);
    camera.lookAt(cam.x + (ctrl.x - cam.x) * 0.5 + ctrl.steer * 0.8, 1.5, ctrl.z - 14);
    camera.rotation.z -= ctrl.steer * 0.014; // a touch of roll into the turn
  };

  // ---- loop -------------------------------------------------------------------
  const fpsEl = $('fps'), speedEl = $('kmh'), flash = $('flash'), hint = $('hint');
  const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
  let last = performance.now(), frames = 0, acc = 0, slowSeconds = 0, autoDropped = false, shownKmh = -1;
  const debug = (window.__UT = { renderer, scene, camera, ctrl, post, fps: 0, calls: 0, tris: 0 });

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden || portrait.matches) return; // paused behind the rotate overlay

    const inp = input.poll();
    if (started && inp.steer !== 0 && !hint.classList.contains('gone')) hint.classList.add('gone');
    ctrl.update(dt, inp);
    if (ctrl.z < STREET.loopAt) { // stage 0: under the gate -> back to the start
      ctrl.z -= STREET.loopAt;
      flash.classList.remove('fade'); void flash.offsetWidth; flash.classList.add('fade');
    }
    ctrl.apply(player);
    traffic.update(dt);
    updateCamera(dt);

    renderer.info.reset();
    post.render(dt);

    const kmh = Math.round(ctrl.speed * 3.6);
    if (kmh !== shownKmh) { shownKmh = kmh; speedEl.textContent = kmh; }

    frames++; acc += dt;
    if (acc >= 0.5) {
      const fps = Math.round(frames / acc);
      debug.fps = fps; debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
      fpsEl.textContent = fps + ' fps';
      // if High can't hold ~30 fps for 3 s, fall back to Low once
      if (started && post.quality === 'high' && !autoDropped) {
        slowSeconds = fps < 27 ? slowSeconds + acc : 0;
        if (slowSeconds >= 3) { autoDropped = true; setQuality('low', false); }
      }
      frames = 0; acc = 0;
    }
  }
  post.resize();
  updateCamera(1);
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  const tap = $('tap');
  if (tap) tap.textContent = 'โหลดไม่สำเร็จ · Could not start (WebGL needed): ' + (err && err.message ? err.message : err);
});
