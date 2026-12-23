// main.js — boot, game loop, chase camera, HUD. Stage 0 "look test".
//
// Module map (stage 1 notes in each file):
//   kit.js        geometry batching helpers (merge everything -> few draw calls)
//   textures.js   all canvas-painted textures / atlases
//   materials.js  the shared material set
//   city.js       street, shophouses, signs, poles, gate, street life
//   tuktuk.js     tuk-tuk MODEL (player + rival)        <- keep for stage 1
//   controller.js the tuk-tuk as a Rapier ray-cast vehicle (3 wheels, high CoG, lift / drift / rollover) + TUNE
//   physics.js    Rapier world: street colliders, kinematic traffic, scatter props, fixed 60 Hz step + interpolation
//   props.js      instanced stools / tables / bins that follow their physics bodies
//   vehicles.js   taxis, bus, songthaew, motorbike (lofted bodies, instanced wheels)
//   parts.js      wheels shared by every vehicle
//   human.js      people: sculpted head, textured pedestrians / passengers (walk rig in materials.js)
//   somchai.js    the hero driver, on his own atlas
//   chartex.js    character atlas (Somchai) + the people tiles
//   shoptex.js    shop atlas: interiors, shutters, furniture materials
//   vehtex.js     vehicle atlas: albedo + detail (normal / roughness) map
//   probe.js      environment probes of the real street (fixed + live on Ultra)
//   road.js       wet road: planar reflection (High/Ultra) or plain (Low)
//   input.js      touch / keyboard / gamepad
//   post.js       MSAA scene target, bloom, tone mapping, grain, quality tiers
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildTextures, FONT_PROBE_CJK, FONT_PROBE_THAI } from './textures.js';
import { buildMaterials } from './materials.js';
import { buildCity, STREET } from './city.js';
import { buildTukTuk } from './tuktuk.js';
import { TUNE } from './controller.js';
import { createPhysics } from './physics.js';
import { buildTraffic } from './vehicles.js';
import { createInput } from './input.js';
import { createPost, QUALITY, TIERS, LOOK } from './post.js';
import { createProbes } from './probe.js';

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
  // antialias: the screen buffer itself is multisampled (that is what Low draws into;
  // Ultra / High multisample their own HDR target, see post.js)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.info.autoReset = false; // we reset once per frame so the count includes post passes

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07051a);
  scene.fog = new THREE.FogExp2(0x220b30, 0.0056); // purple-pink night haze
  // near 0.5 (not 0.3) buys ~70% more depth precision down the street: far signs and decals stay put
  const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 1500);
  camera.layers.enable(1); // layer 1 = small props + pedestrians (left out of the road reflection)

  await Promise.all([loadFonts(), RAPIER.init()]);
  await sleep(30); // let "loading…" paint before the canvas work blocks the thread

  const tex = buildTextures(renderer);
  const M = buildMaterials(tex);
  scene.environmentIntensity = 1.0; // the environment itself is captured from the finished street (probe.js)

  // Only two real lights (vehicles are the only lit objects). Everything else
  // is emissive texture + bloom + additive sprites.
  scene.add(new THREE.HemisphereLight(0x9a7ae0, 0x5a2a4a, 1.5));
  const key = new THREE.DirectionalLight(0xffb8d8, 1.5); // from behind the camera, so rear ends read clearly
  key.position.set(1.5, 5, 8);
  scene.add(key);

  const city = buildCity(scene, tex, M);
  const traffic = buildTraffic(scene, tex, M);
  const player = buildTukTuk(M, tex); // "Neon Tiger"
  scene.add(player);
  // ---- physics (stage 1): the street's colliders, the tuk-tuk, kinematic traffic, scatter props ----
  const phys = createPhysics(RAPIER, {
    street: { halfRoad: STREET.halfRoad, sidewalk: STREET.sidewalk, zFront: 34, zBack: -262, zWallFront: 24, zWallBack: -250 },
    obstacles: city.physics.obstacles,
    props: city.physics.props,
    traffic: traffic.list.map((v) => ({ get x() { return v.group.position.x; }, get z() { return v.group.position.z; }, box: v.box })),
    roadHeading: () => 0, // stage 2: the track's direction at (x, z)
  });
  const ctrl = phys.ctrl;
  const input = createInput(window, { buttons: { gas: $('btnGas'), brake: $('btnBrake'), drift: $('btnDrift'), auto: $('btnAuto') } });
  // free the WASM world when the page goes away (and start clean if the browser brings the page back from its cache)
  let dead = false;
  window.addEventListener('pagehide', () => { if (!dead) { dead = true; phys.dispose(); } });
  window.addEventListener('pageshow', (e) => { if (e.persisted && dead) location.reload(); });
  const post = createPost(renderer, scene, camera, M.glow);
  // Environment probes look at the street without the player and with the plain road
  // (the planar-reflection road would re-render itself for every cube face).
  const probes = createProbes(renderer, scene, M, {
    before() {
      const wet = city.road.wet.visible, basic = city.road.basic.visible;
      player.visible = false; city.road.wet.visible = false; city.road.basic.visible = true;
      return () => { player.visible = true; city.road.wet.visible = wet; city.road.basic.visible = basic; };
    },
  });

  // ---- quality tiers: Ultra (default) / High / Low ---------------------------
  // ?q=ultra|high|low in the URL forces a tier and switches the auto step-down off.
  let slowSeconds = 0;
  const qBtn = $('quality');
  const forced = new URLSearchParams(location.search).get('q');
  const setQuality = (q, save = true) => {
    post.setQuality(q);
    const s = QUALITY[q], [bw, bh] = post.buffer;
    city.setQuality({ lit: s.lit, reflection: s.reflection, bufW: bw, bufH: bh });
    M.setVehicleQuality(s.lit);
    probes.setLive(s.probe, ctrl.x, ctrl.z);
    qBtn.textContent = 'Quality: ' + s.label;
    $('grainless').hidden = s.post;
    if (save) { try { localStorage.setItem('ut-quality-v2', q); } catch (e) { /* private mode */ } }
  };
  let saved = null;
  try { saved = localStorage.getItem('ut-quality-v2'); } catch (e) { /* ignore */ }
  let autoStep = !(forced && QUALITY[forced]);   // step down a tier if the phone cannot hold ~50 fps
  setQuality(forced && QUALITY[forced] ? forced : QUALITY[saved] ? saved : 'ultra', false);
  qBtn.addEventListener('click', () => { // Ultra -> High -> Low -> Ultra
    setQuality(TIERS[(TIERS.indexOf(post.quality) + TIERS.length - 1) % TIERS.length]);
    slowSeconds = 0;
  });
  const onResize = () => { post.resize(); const s = post.settings, [bw, bh] = post.buffer; city.setQuality({ lit: s.lit, reflection: s.reflection, bufW: bw, bufH: bh }); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));

  // ---- start overlay ----------------------------------------------------------
  const startEl = $('start');
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    startEl.classList.add('gone');
    document.body.classList.add('playing');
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

  const debug = (window.__UT = {
    renderer, scene, camera, ctrl, post, probes, traffic, player, city, M, fps: 0, calls: 0, tris: 0, cam: null,
    // stage 1: physics, live tuning (__UT.TUNE.cogHeight = 0.9 ...), time on two wheels, cost per frame
    phys, TUNE, input, twoWheel: ctrl.twoWheel, get physMs() { return phys.ms; },
  });

  // ---- chase camera -----------------------------------------------------------
  // The stage 0 camera (smooth, a little behind and above, looking down the street) plus: it swings round when
  // the tuk-tuk really turns, drops back under acceleration, widens a touch with speed, and shakes on a hit.
  const cam = { x: 0, yaw: 0, lag: 0, fov: 60, shake: 0, shakeT: 0 };
  const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const updateCamera = (dt) => {
    const px = ctrl.x, pz = ctrl.z, T = ctrl.T;
    // where it should look: mostly where the tuk-tuk is going (so a drift shows the tail out), a bit where it points
    if (ctrl.upY > 0.6 && !ctrl.recovering) {
      let dir = ctrl.heading;
      if (ctrl.speed > 3) dir += wrapPi(Math.atan2(ctrl.vx, -ctrl.vz) - dir) * 0.6;
      // gentle weaving barely moves the camera (the stage 0 look); a real change of direction brings it round
      cam.yawT = dir - clamp(dir, -0.5, 0.5) * 0.72;
    }
    cam.yaw += wrapPi((cam.yawT || 0) - cam.yaw) * (1 - Math.exp(-dt * 2.4));
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    const k = clamp(Math.abs(ctrl.speed) / T.cruise, 0, 1.6);
    cam.lag += (clamp(ctrl.accel * 0.075, -0.45, 0.7) - cam.lag) * (1 - Math.exp(-dt * 3.2)); // hangs back as it pulls away
    const dist = 6.3 + 0.7 * k + cam.lag;
    const tx = px * (0.8 + 0.2 * Math.abs(sy)) - sy * dist;
    cam.x += (tx - cam.x) * (1 - Math.exp(-dt * 4.5));
    cam.x = clamp(cam.x, -9.2, 9.2); // never inside the shop fronts
    const e = cam.x - (px - sy * dist);
    // impacts: a short, smooth, low-frequency shake (no per-frame noise: that would flicker)
    if (ctrl.impact > 0) { cam.shake = Math.max(cam.shake, clamp(ctrl.impact / 9, 0.12, 1)); ctrl.impact = 0; }
    cam.shake *= Math.exp(-dt * 5.5); cam.shakeT += dt;
    const sh = cam.shake > 0.004 ? cam.shake : 0, st = cam.shakeT;
    camera.position.set(cam.x + Math.sin(st * 38) * 0.035 * sh, 2.2 + Math.max(0, ctrl.pose.y) * 0.5 + Math.sin(st * 47 + 1) * 0.03 * sh, pz + cy * dist);
    camera.lookAt(px + sy * 14 + e * 0.5 + ctrl.steer * 0.8 * cy, 1.5, pz - cy * 14 + ctrl.steer * 0.8 * sy);
    camera.rotateZ(-ctrl.steer * 0.014 + Math.sin(st * 31) * 0.006 * sh); // a touch of roll into the turn
    // slightly wider lens at speed
    const f = clamp((Math.abs(ctrl.speed) - T.cruise * 0.9) / (T.topSpeed * 1.2 - T.cruise * 0.9), 0, 1);
    const fovT = 60 + 7 * f * f * (3 - 2 * f);
    cam.fov += (fovT - cam.fov) * (1 - Math.exp(-dt * 2.5));
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    const o = debug.cam; // debug: __UT.cam = { pos:[x,y,z], look:[x,y,z] } relative to the tuk-tuk
    if (o) { camera.position.set(ctrl.x + o.pos[0], o.pos[1], ctrl.z + o.pos[2]); camera.lookAt(ctrl.x + o.look[0], o.look[1], ctrl.z + o.look[2]); }
  };

  // ---- loop -------------------------------------------------------------------
  const fpsEl = $('fps'), speedEl = $('kmh'), flash = $('flash'), hint = $('hint'), stunt = $('stunt');
  let stuntText = '', stuntHold = 0;
  const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
  let last = performance.now(), frames = 0, acc = 0, shownKmh = -1;

  /** One frame of game time: input -> physics -> model, traffic, camera -> draw. */
  function advance(dt, inp, draw = true) {
    // physics: fixed 60 Hz steps, then the poses are blended for this frame
    phys.update(dt, inp);
    if (ctrl.cur.z < STREET.loopAt) { // under the gate -> back to the start: tuk-tuk and camera move together, speed and attitude kept
      phys.wrap(-STREET.loopAt);
      ctrl.interpolate(phys.alpha);
      flash.classList.remove('fade'); void flash.offsetWidth; flash.classList.add('fade');
    }
    ctrl.apply(player);
    city.dyn.sync(phys.props);
    traffic.update(dt, started ? { x: ctrl.x, z: ctrl.z, speed: -ctrl.vz } : null);
    M.uTime.value += dt;
    M.uPlayer.value.set(ctrl.x, ctrl.z, ctrl.vx, ctrl.vz);
    updateCamera(dt);
    city.update(camera.position.z);
    if (!draw) return;
    renderer.info.reset();
    probes.update(dt, ctrl.x, ctrl.z, ctrl.vz);
    post.render(dt);
  }
  // debug / test rig: __UT.manual = true stops the loop driving the game; __UT.advance(dt, input, draw) steps it by hand
  debug.manual = false; debug.advance = advance;

  function frame(now) {
    requestAnimationFrame(frame);
    // (clamped at 0: the first frame after the long boot can carry a timestamp from BEFORE `last`, and a negative
    // step used to drive the probe cross-fade far out of range: blown-out reflections for the first second or two)
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (dead || debug.manual || document.hidden || portrait.matches) return; // paused behind the rotate overlay

    const inp = input.poll();
    if (started && inp.steer !== 0 && !hint.classList.contains('gone')) hint.classList.add('gone');
    advance(dt, inp);

    const kmh = Math.round(Math.abs(ctrl.speed) * 3.6);
    if (kmh !== shownKmh) { shownKmh = kmh; speedEl.textContent = kmh; }

    // temporary stunt read-out (stage 4 turns these into bonuses)
    const tw = ctrl.twoWheel;
    const text = ctrl.recovering || ctrl.rolled ? 'โอ๊ย! · OOPS' : tw.active && tw.time > 0.35 ? 'TWO WHEELS ' + tw.time.toFixed(1) + 's' : ctrl.drifting && ctrl.driftTime > 0.25 ? 'DRIFT' : '';
    if (text) { stuntHold = 0.6; if (text !== stuntText) { stuntText = text; stunt.textContent = text; stunt.classList.add('show'); } }
    else if (stuntText && (stuntHold -= dt) <= 0) { stuntText = ''; stunt.classList.remove('show'); }

    frames++; acc += dt;
    if (acc >= 0.5) {
      const fps = Math.round(frames / acc);
      debug.fps = fps; debug.calls = renderer.info.render.calls; debug.tris = renderer.info.render.triangles;
      fpsEl.textContent = fps + ' fps';
      // auto step-down: under ~50 fps for 3 s -> drop one tier (Ultra -> High -> Low). Not saved,
      // so the next visit tries the top tier again.
      if (started && autoStep && post.quality !== 'low') {
        slowSeconds = fps < 50 ? slowSeconds + acc : 0;
        if (slowSeconds >= 3) { slowSeconds = 0; setQuality(TIERS[TIERS.indexOf(post.quality) - 1], false); }
      }
      frames = 0; acc = 0;
    }
  }
  onResize();
  updateCamera(1);
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  const tap = $('tap');
  if (tap) tap.textContent = 'โหลดไม่สำเร็จ · Could not start (WebGL needed): ' + (err && err.message ? err.message : err);
});
