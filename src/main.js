// main.js — boot (progressive, behind a loading bar), game loop, race / free-drive flow, chase camera, temporary HUD.
//
// Module map (stage 1 notes in each file):
//   kit.js        geometry batching helpers (merge everything -> few draw calls)
//   textures.js   all canvas-painted textures / atlases
//   materials.js  the shared material set
//   track.js      STAGE 2: the route (road splines, junctions, Soi Texas, checkpoints, road heading, recovery spots)
//   city.js       the city along the track, in ~80 m chunks: shophouses, signs, poles, gate, temple, street life
//   crowd.js      people as instanced clusters
//   tuktuk.js     tuk-tuk MODEL (player + rival)        <- keep for stage 1
//   controller.js the tuk-tuk as a Rapier ray-cast vehicle (3 wheels, high CoG, lift / drift / rollover) + TUNE
//   physics.js    Rapier world: per-chunk colliders made near the player, kinematic traffic, scatter props, fixed 60 Hz step
//   props.js      instanced stools / tables / bins that follow their physics bodies
//   vehicles.js   taxis, private cars, bus, songthaew, motorbike: the MODELS (lofted bodies)
//   traffic.js    STAGE 3: the drivers (car-following, lane changes, kerb stops, junction phases), the pool, people crossing
//   audio.js      STAGE 3: placeholder horns (Web Audio, unlocked on the first tap)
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
import { buildCity } from './city.js';
import { buildTrack, wrapPi } from './track.js';
import { buildTukTuk } from './tuktuk.js';
import { TUNE } from './controller.js';
import { createPhysics } from './physics.js';
import { buildTraffic } from './traffic.js';
import { createAudio } from './audio.js';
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

  // ---- loading bar: the world is built in steps, yielding to the browser so the bar can move ----
  const bar = $('barFill'), tapEl = $('tap');
  const progress = (f, label) => { bar.style.width = Math.round(f * 100) + '%'; if (label) tapEl.textContent = label; };
  const breathe = () => new Promise((r) => setTimeout(r, 16));
  progress(0.03, 'กำลังโหลด · LOADING…');
  await Promise.all([loadFonts(), RAPIER.init()]);
  progress(0.1, 'กำลังวาดป้าย · PAINTING THE SIGNS…');
  await breathe(); await breathe(); // let the bar paint before the canvas work blocks the thread

  const t0 = performance.now();
  const tex = buildTextures(renderer);
  const M = buildMaterials(tex);
  const t1 = performance.now();
  scene.environmentIntensity = 1.0; // the environment itself is captured from the finished street (probe.js)
  progress(0.4, 'กำลังสร้างเยาวราช · BUILDING YAOWARAT…');
  await breathe();

  // Only two real lights (vehicles are the only lit objects). Everything else
  // is emissive texture + bloom + additive sprites.
  scene.add(new THREE.HemisphereLight(0x9a7ae0, 0x5a2a4a, 1.5));
  const key = new THREE.DirectionalLight(0xffb8d8, 1.5); // from behind the camera, so rear ends read clearly
  key.position.set(1.5, 5, 8);
  scene.add(key);

  const track = buildTrack();
  const city = await buildCity(scene, tex, M, track, (f) => progress(0.4 + f * 0.5));
  const t2 = performance.now();
  progress(0.92, 'กำลังปล่อยรถ · TRAFFIC…');
  await breathe();
  const audio = createAudio();
  const traffic = buildTraffic(scene, tex, M, track, city, audio);
  const player = buildTukTuk(M, tex); // "Neon Tiger"
  scene.add(player);
  // ---- physics: colliders per chunk of the route (made as the tuk-tuk nears them), the tuk-tuk, traffic, scatter props ----
  // loc = which road the tuk-tuk is on right now (path, metres along it, offset from its centre line, its direction)
  const loc = track.locate(track.start.x, track.start.z, 0, null, {});
  const phys = createPhysics(RAPIER, {
    chunks: city.physics.chunks, props: city.physics.props, traffic: traffic.list, start: track.start,
    roadHeading: (x, z, h) => track.roadHeading(x, z, h, loc.path),
    recoverSpot: (x, z, h) => track.recoverSpot(x, z, h, loc.path),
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
  const fixedAt = track.main.w(0, track.sStart + 64);
  const probes = createProbes(renderer, scene, M, {
    before() {
      const back = city.road.plain(true);
      player.visible = false;
      return () => { player.visible = true; back(); };
    },
    fixedAt,
    /** the street at (x, z), for the reflections' parallax box */
    frame(x, z) { const l = track.locate(x, z, loc.h, loc.path, {}), h = l.path.at(l.s).h; return [Math.cos(h), Math.sin(h), l.lat, l.path.wall + 0.3]; },
  });
  progress(1);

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

  // ---- race / free drive -----------------------------------------------------------------------
  // menu -> countdown (3-2-1-ไป!) -> racing -> finished (time, race again) ; or free (no clock, no finish)
  const game = { state: 'menu', mode: 'race', time: 0, cp: 0, prevS: null, progress: 0, count: 0, best: null, lost: 0, finishedAt: 0 };
  try { const b = parseFloat(localStorage.getItem('ut-best-yaowarat-v1')); if (b > 0) game.best = b; } catch (e) { /* private mode */ }
  const startEl = $('start'), countEl = $('count'), timerEl = $('timer'), progEl = $('progFill'), finishEl = $('finish'), raceHud = $('race');
  const fmt = (t) => { const m = Math.floor(t / 60), sec = t - m * 60; return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(2); };
  let started = false;
  const goFullscreen = () => {
    // Fullscreen + landscape lock where the browser allows it (Android Chrome does; iOS refuses).
    try {
      const el = document.documentElement;
      if (document.fullscreenElement) return;
      const fs = el.requestFullscreen || el.webkitRequestFullscreen;
      const p = fs ? fs.call(el, { navigationUI: 'hide' }) : null;
      const lock = () => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => {}); } catch (e) { /* refused */ } };
      if (p && p.then) p.then(lock).catch(() => {}); else lock();
    } catch (e) { /* refused: carry on windowed */ }
  };
  /** Everything back to the start line: tuk-tuk, traffic, props, camera. No flash, no fade. */
  const toStart = () => {
    const st = track.start;
    traffic.reset(game.mode, track.sStart);
    phys.reset(st.x, st.z, st.heading);
    track.locate(st.x, st.z, st.heading, null, loc);
    game.time = 0; game.cp = 0; game.prevS = track.mainS(loc); game.progress = 0; game.lost = 0;
    cam.snap = true;
    if (probes.live) probes.snap(st.x, st.z);
    timerEl.textContent = fmt(0); progEl.style.width = '0%';
  };
  const begin = (mode) => {
    started = true;
    audio.unlock(); // (a tap or a key press: the browser lets the horns sound from here on)
    game.mode = mode;
    startEl.classList.add('gone'); finishEl.classList.remove('show');
    document.body.classList.add('playing');
    document.body.classList.toggle('free', mode === 'free');
    goFullscreen();
    toStart();
    if (mode === 'race') { game.state = 'countdown'; game.count = 0; ctrl.active = false; }
    else { game.state = 'free'; ctrl.active = true; countEl.classList.remove('show'); }
  };
  const finish = () => {
    game.state = 'finished'; game.finishedAt = performance.now(); ctrl.active = false; // it brakes itself to a stop past the line
    const record = game.best === null || game.time < game.best;
    if (record) { game.best = game.time; try { localStorage.setItem('ut-best-yaowarat-v1', String(game.time)); } catch (e) { /* private mode */ } }
    $('finTime').textContent = fmt(game.time);
    $('finBest').textContent = record ? 'สถิติใหม่! · NEW BEST' : 'BEST ' + fmt(game.best);
    finishEl.classList.add('show');
  };
  tapEl.textContent = 'เลือกโหมด · CHOOSE';
  startEl.classList.add('ready');
  const press = (el, fn) => el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  press($('btnRace'), () => begin('race'));
  press($('btnFree'), () => begin('free'));
  press($('btnAgain'), () => begin('race'));
  press($('btnFinFree'), () => begin('free'));
  press($('btnMenu'), () => { // back to the mode choice (the game idles behind it)
    game.state = 'menu'; ctrl.active = false; started = false;
    document.body.classList.remove('playing'); startEl.classList.remove('gone'); finishEl.classList.remove('show'); countEl.classList.remove('show');
  });
  window.addEventListener('keydown', (e) => {
    if (game.state === 'menu' && (e.code === 'Enter' || e.code === 'Space')) begin('race');
    else if (game.state === 'menu' && e.code === 'KeyF') begin('free');
    else if (game.state === 'finished' && e.code === 'Enter') begin('race');
    else if (e.code === 'KeyR' && (game.state === 'racing' || game.state === 'free')) begin(game.mode);
  });
  /** Clock, checkpoints, finish. Called once per frame with that frame's dt. */
  const COUNT = ['3', '2', '1', 'ไป!'];
  let shownCount = '';
  const updateRace = (dt) => {
    if (game.state === 'countdown') {
      game.count += dt;
      const i = Math.min(3, Math.floor(game.count / 0.8));
      if (COUNT[i] !== shownCount) { shownCount = COUNT[i]; countEl.textContent = shownCount; countEl.classList.remove('show'); void countEl.offsetWidth; countEl.classList.add('show'); countEl.classList.toggle('go', i === 3); }
      if (i === 3) { game.state = 'racing'; ctrl.active = true; game.count = 0; }
    } else if (shownCount) { game.count += dt; if (game.count > 0.9) { shownCount = ''; countEl.classList.remove('show'); } }
    const s = loc.inside ? track.mainS(loc) : null;
    if (game.state === 'racing') {
      game.time += dt;
      // checkpoints: invisible lines across the route (Yaowarat or Soi Texas), taken in order, driving forwards
      if (s !== null && game.prevS !== null) {
        let cp = track.checkpoints[game.cp];
        while (cp && game.prevS < cp.s && s >= cp.s && s - game.prevS < 40) {
          game.cp++;
          if (cp.finish) { finish(); break; }
          cp = track.checkpoints[game.cp];
        }
      }
      if (s !== null) game.progress = Math.max(0, Math.min(1, (s - track.sStart) / track.raceLen));
    }
    if (s !== null) game.prevS = s;
    // off the map (it should not happen: every road is walled): hop back onto the road
    if (ctrl.active && !ctrl.recovering && loc.off > 5) { game.lost += dt; if (game.lost > 0.8) { game.lost = 0; ctrl._startRecover(); } } else game.lost = 0;
  };

  const debug = (window.__UT = {
    renderer, scene, camera, ctrl, post, probes, traffic, audio, player, city, M, fps: 0, calls: 0, tris: 0, cam: null,
    track, loc, game, begin, toStart, // stage 2: the route, where the tuk-tuk is on it, the race state
    bootMs: { textures: Math.round(t1 - t0), city: Math.round(t2 - t1), rest: Math.round(performance.now() - t2) },
    // stage 1: physics, live tuning (__UT.TUNE.cogHeight = 0.9 ...), time on two wheels, cost per frame
    phys, TUNE, input, twoWheel: ctrl.twoWheel, get physMs() { return phys.ms; },
  });

  // ---- chase camera -----------------------------------------------------------
  // The stage 0 / 1 camera (smooth, a little behind and above, looking down the street; swings round when the tuk-tuk
  // really turns, drops back under acceleration, widens a touch with speed, shakes on a hit), now worked out in ROAD
  // space: "down the street" is the direction of the road the tuk-tuk is on (loc.h), and its sideways position is its
  // offset from that road's centre line (loc.lat), so the same camera follows the curves, the roundabout and Soi Texas.
  const cam = { h: 0, rel: 0, relS: 0, latS: 0, lat0: 0, lag: 0, fov: 60, shake: 0, shakeT: 0, snap: true };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const updateCamera = (dt) => {
    const px = ctrl.x, pz = ctrl.z, T = ctrl.T, lat = loc.lat;
    if (cam.snap) { cam.h = loc.h; cam.rel = cam.relS = 0; cam.latS = cam.lat0 = lat; cam.lag = 0; cam.shake = 0; cam.snap = false; }
    if (Math.abs(lat - cam.lat0) > 2.5) cam.latS += lat - cam.lat0; // changed road at a junction: no sideways lurch
    cam.lat0 = lat;
    cam.h += wrapPi(loc.h - cam.h) * (1 - Math.exp(-dt * 3.5)); // the road's direction, eased (junctions, the fork into the soi)
    // where it should look: mostly where the tuk-tuk is going (so a drift shows the tail out), a bit where it points
    if (ctrl.upY > 0.6 && !ctrl.recovering) {
      let dir = ctrl.heading;
      if (ctrl.speed > 3) dir += wrapPi(Math.atan2(ctrl.vx, -ctrl.vz) - dir) * 0.6;
      // gentle weaving barely moves the camera (the stage 0 look); a real change of direction brings it round
      const rel = wrapPi(dir - cam.h);
      cam.rel = rel - clamp(rel, -0.5, 0.5) * 0.72;
    }
    cam.relS += wrapPi(cam.rel - cam.relS) * (1 - Math.exp(-dt * 2.4));
    const yaw = cam.h + cam.relS, sy = Math.sin(yaw), cy = Math.cos(yaw), sr = Math.sin(cam.relS);
    const rx = Math.cos(cam.h), rz = Math.sin(cam.h); // the road's "right"
    const k = clamp(Math.abs(ctrl.speed) / T.cruise, 0, 1.6);
    cam.lag += (clamp(ctrl.accel * 0.075, -0.45, 0.7) - cam.lag) * (1 - Math.exp(-dt * 3.2)); // hangs back as it pulls away
    const dist = 6.3 + 0.7 * k + cam.lag;
    cam.latS += (lat - cam.latS) * (1 - Math.exp(-dt * 4.5));
    // sideways: it sits a little towards the middle of the road and lags the tuk-tuk's lane changes; never inside the shop fronts
    let e = -0.2 * (1 - Math.abs(sr)) * cam.latS - (lat - cam.latS);
    const lim = loc.path.wall - 0.8, camLat = lat + e - sr * dist;
    e += clamp(camLat, -lim, lim) - camLat;
    // impacts: a short, smooth, low-frequency shake (no per-frame noise: that would flicker)
    if (ctrl.impact > 0) { cam.shake = Math.max(cam.shake, clamp(ctrl.impact / 9, 0.12, 1)); ctrl.impact = 0; }
    cam.shake *= Math.exp(-dt * 5.5); cam.shakeT += dt;
    const sh = cam.shake > 0.004 ? cam.shake : 0, st = cam.shakeT;
    const jx = Math.sin(st * 38) * 0.035 * sh;
    camera.position.set(px - sy * dist + rx * (e + jx), 2.2 + Math.max(0, ctrl.pose.y) * 0.5 + Math.sin(st * 47 + 1) * 0.03 * sh, pz + cy * dist + rz * (e + jx));
    const sw = ctrl.steer * 0.8;
    camera.lookAt(px + sy * 14 + rx * e * 0.5 + sw * cy, 1.5, pz - cy * 14 + rz * e * 0.5 + sw * sy);
    camera.rotateZ(-ctrl.steer * 0.014 + Math.sin(st * 31) * 0.006 * sh); // a touch of roll into the turn
    // slightly wider lens at speed
    const f = clamp((Math.abs(ctrl.speed) - T.cruise * 0.9) / (T.topSpeed * 1.2 - T.cruise * 0.9), 0, 1);
    const fovT = 60 + 7 * f * f * (3 - 2 * f);
    cam.fov += (fovT - cam.fov) * (1 - Math.exp(-dt * 2.5));
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    // debug: __UT.cam = { pos:[x,y,z], look:[x,y,z] } relative to the tuk-tuk, in road space (x = across, -z = along); world: true = world axes
    const o = debug.cam;
    if (o) {
      const c = o.world ? 1 : rx, s2 = o.world ? 0 : rz, W = (v) => [ctrl.x + v[0] * c - v[2] * s2, v[1], ctrl.z + v[0] * s2 + v[2] * c];
      camera.position.set(...W(o.pos)); camera.lookAt(...W(o.look));
    }
  };
  debug.camState = cam;

  // ---- loop -------------------------------------------------------------------
  const fpsEl = $('fps'), speedEl = $('kmh'), hint = $('hint'), stunt = $('stunt');
  let stuntText = '', stuntHold = 0;
  const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
  let last = performance.now(), frames = 0, acc = 0, shownKmh = -1, shownT = '', shownP = -1;
  const _pl = { x: 0, z: 0, vx: 0, vz: 0, heading: 0, path: null, s: 0, lat: 0, inside: false, ms: null, active: false };

  /** One frame of game time: input -> physics -> where on the route -> race -> model, traffic, camera -> draw. */
  function advance(dt, inp, draw = true) {
    // physics: fixed 60 Hz steps, then the poses are blended for this frame
    phys.update(dt, inp);
    ctrl.apply(player);
    track.locate(ctrl.x, ctrl.z, ctrl.heading, loc.path, loc);
    updateRace(dt);
    city.dyn.sync(phys.props);
    // the tuk-tuk as the traffic sees it (ms = how far along Yaowarat, Soi Texas included: the traffic lives around that)
    _pl.x = ctrl.x; _pl.z = ctrl.z; _pl.vx = ctrl.vx; _pl.vz = ctrl.vz; _pl.heading = ctrl.heading;
    _pl.path = loc.path; _pl.s = loc.s; _pl.lat = loc.lat; _pl.inside = loc.inside; _pl.ms = track.mainS(loc); _pl.active = true; // (behind the menu too: the traffic goes round the waiting tuk-tuk)
    updateCamera(dt);
    traffic.update(dt, _pl, camera);
    M.uTime.value += dt;
    M.uPlayer.value.set(ctrl.x, ctrl.z, ctrl.vx, ctrl.vz);
    debug.chunksDrawn = city.update(camera);
    if (!draw) return;
    renderer.info.reset();
    probes.update(dt, ctrl.x, ctrl.z, ctrl.vx, ctrl.vz);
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
    // temporary race read-out: clock + how far along the route (stage 4 builds the real HUD)
    if (game.mode === 'race' && game.state !== 'menu') {
      const t = fmt(game.time).slice(0, -1); // tenths are enough while driving
      if (t !== shownT) { shownT = t; timerEl.textContent = t; }
      const pr = Math.round(game.progress * 200);
      if (pr !== shownP) { shownP = pr; progEl.style.width = pr / 2 + '%'; }
    }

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
  city.update(camera);
  updateCamera(1);
  city.update(camera);
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  const tap = $('tap');
  if (tap) tap.textContent = 'โหลดไม่สำเร็จ · Could not start (WebGL needed): ' + (err && err.message ? err.message : err);
});
