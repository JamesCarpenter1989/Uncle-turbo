// main.js (v1.0) — boot (progressive, behind a loading bar), game loop, race / free-drive flow, chase camera, and the glue between
// the HUD, the Yaba boost, the scoring and the sound (stage 4).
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
//   audio.js      the audio manager: synthesised engine, tyres, thuds, boost, heartbeat, horns, a placeholder 3cha beat,
//                 and playTrack(name) for the real MP3s (assets/music/<name>.mp3, listed in assets/music/tracks.json)
//   hud.js        STAGE 4: the HUD (race read-outs, minimap, speed, Yaba meter, popups, finish + pause / settings sheets)
//   settings.js   STAGE 4: the player's settings, kept in localStorage
//   yaba.js       STAGE 4: pills on the road, the boost and the comedown (YABA = its tuning)
//   score.js      STAGE 4: near misses, two wheels, drifts, red lights, clean sections, the combo (RULES = its tuning)
//   parts.js      wheels shared by every vehicle
//   human.js      people: sculpted head, textured pedestrians / passengers (walk rig in materials.js)
//   somchai.js    the hero driver, on his own atlas
//   chartex.js    character atlas (Somchai) + the people tiles
//   shoptex.js    shop atlas: interiors, shutters, furniture materials
//   vehtex.js     vehicle atlas: albedo + detail (normal / roughness) map
//   probe.js      environment probes of the real street (fixed + live on Ultra)
//   road.js       wet road: planar reflection (High/Ultra) or plain (Low)
//   roster.js     STAGE 5: the five rivals (liveries, drivers, personalities, taunts), the difficulty table
//   rivals.js     STAGE 5: the rival tuk-tuks: models, the AI, contact with the player, the standings (RIVAL = its tuning)
//   input.js      touch (two thumbs) / keyboard / gamepad
//   post.js       MSAA scene target, bloom, tone mapping, grain, quality tiers
//   ui.js         v1.0: the how-to-play card, the toast, the error screen, menu navigation by keyboard / gamepad
//   pwa.js        v1.0: the service worker (../sw.js) and the INSTALL button
//   tracks/       STAGE 6: one TRACK DESCRIPTION per file (roads, race, rivals' lines, traffic, pills, district) + index.js (the list)
//   districts/    STAGE 6: district modules: what dresses a track that is not Yaowarat (sukhumvit.js) and its own atlas (suktex.js)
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
import { loadSettings, store } from './settings.js';
import { createHud } from './hud.js';
import { createYaba, YABA } from './yaba.js';
import { createScore, RULES } from './score.js';
import { createRivals, RIVAL } from './rivals.js';
import { PLAYER, DIFFICULTY, ORDINAL } from './roster.js';
import { TRACKS, loadTrackDef } from './tracks/index.js';
import { fmtTime } from './hud.js';
import { createUi } from './ui.js';
import { initPwa } from './pwa.js';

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

  // Only two real lights (vehicles are the only lit objects). Everything else
  // is emissive texture + bloom + additive sprites.
  scene.add(new THREE.HemisphereLight(0x9a7ae0, 0x5a2a4a, 1.5));
  const key = new THREE.DirectionalLight(0xffb8d8, 1.5); // from behind the camera, so rear ends read clearly
  key.position.set(1.5, 5, 8);
  scene.add(key);

  const settings = loadSettings();
  const audio = createAudio();
  audio.set({ sound: settings.sound, music: settings.music });
  const player = buildTukTuk(M, tex); // "Neon Tiger"
  scene.add(player);
  const input = createInput(window, { settings, pad: $('steerPad'), buttons: { gas: $('btnGas'), brake: $('btnBrake'), drift: $('btnDrift'), yaba: $('btnYaba') } });
  const hud = createHud({ settings });
  const post = createPost(renderer, scene, camera, M.glow);
  const startEl = $('start'), countEl = $('count');
  // v1.0: the how-to card, the toast, menu navigation (ui.js); installing and the service worker (pwa.js)
  const ui = createUi({ store, click: () => audio.click(), hooks: {
    title: () => enterMenu(), resume: () => setPaused(false), menu: () => toMenu(), back: () => hidePick(),
    howClosed: () => input.take('pause'), // (Esc shut the card: it is not also the pause key this time)
  } });
  const pwa = initPwa({ button: $('btnInstall'), tip: $('tip'), canReload: () => !startEl.classList.contains('ready') || startEl.classList.contains('title') });

  // ---- STAGE 6: the world of ONE track. Everything below is made when a track is chosen and thrown away when another is:
  // the route, the city along it, its traffic, pills and rivals, the physics world, the score. (The renderer, the shared
  // atlases and materials, the player's tuk-tuk, the HUD, the sound and the input are made once, above.)
  let track = null, desc = null, city = null, traffic = null, yaba = null, rivals = null, phys = null, ctrl = null, score = null, probes = null;
  const loc = {};  // which road the tuk-tuk is on right now (path, metres along it, offset from its centre line, its direction)
  let t2 = t1, loading = false;
  const disposeWorld = () => {
    if (!track) return;
    phys.dispose(); yaba.dispose(); rivals.dispose(); traffic.dispose(); city.dispose();
    track = city = traffic = yaba = rivals = phys = ctrl = score = null;
  };
  /** Build a track's world behind the loading bar. `pf(0..1, label)` moves the bar. */
  const loadTrack = async (id, pf) => {
    loading = true;
    try {
      const def = await loadTrackDef(id);
      desc = def.desc;
      const T = TRACKS.find((t) => t.id === id);
      if (T && T.lapChoice) { // v1.0: the laps chosen on the card; par goes with them
        const r = desc.race; r.lapsBase ??= r.laps; r.parBase ??= r.par;
        r.laps = lapsFor(T); r.par = Math.round(r.parBase * r.laps / r.lapsBase);
      }
      pf(0.02, desc.district.loading || 'กำลังโหลด · LOADING…');
      await breathe(); await breathe();
      disposeWorld();
      // a district's own art (its atlas, its materials) is made the first time its track is chosen, and kept
      const D = def.district ? await def.district(renderer, tex, M) : null;
      pf(0.1);
      await breathe();
      scene.fog.color.set(desc.district.fog.color); scene.fog.density = desc.district.fog.density; scene.background.set(desc.district.background);
      track = buildTrack(desc);
      city = await buildCity(scene, tex, M, track, (f) => pf(0.1 + f * 0.78), D);
      t2 = performance.now();
      pf(0.92, 'กำลังปล่อยรถ · TRAFFIC…');
      await breathe();
      traffic = buildTraffic(scene, tex, M, track, city, audio);
      // ---- physics: colliders per chunk of the route (made as the tuk-tuk nears them), the tuk-tuk, traffic, scatter props ----
      track.locate(track.start.x, track.start.z, track.start.heading, null, loc);
      yaba = createYaba(scene, track, traffic, player);
      // stage 5: the rivals. Kinematic, like the traffic: physics.js follows them with boxes, the traffic's drivers see them as they see the player.
      rivals = createRivals(scene, tex, M, track, traffic, yaba, settings);
      traffic.rivals = rivals.list;
      const ph = phys = createPhysics(RAPIER, {
        chunks: city.physics.chunks, props: city.physics.props, traffic: [...traffic.list, ...rivals.bodies], start: track.start,
        roadHeading: (x, z, h) => track.roadHeading(x, z, h, loc.path),
        recoverSpot: (x, z, h) => track.recoverSpot(x, z, h, loc.path),
        onStep: (h) => { traffic.step(h); rivals.step(h, ph.ctrl, _pl, game); }, // the drivers (and the rivals) move in the physics' own fixed steps (what is drawn is the blend, like the tuk-tuk)
      });
      ctrl = phys.ctrl;
      score = createScore(track, traffic, rivals);
      hud.setTrack({ track, traffic, yaba, score, rivals });
      // Environment probes look at the street without the player and with the plain road
      // (the planar-reflection road would re-render itself for every cube face).
      if (!probes) probes = createProbes(renderer, scene, M, {
        before() {
          const back = city.road.plain(true);
          player.visible = false;
          return () => { player.visible = true; back(); };
        },
        fixedAt: () => track.main.w(0, track.sOf(desc.district.probeAt || { start: 64 })),
        /** the street at (x, z), for the reflections' parallax box */
        frame(x, z) { const l = track.locate(x, z, loc.h, loc.path, {}), h = l.path.at(l.s).h; return [Math.cos(h), Math.sin(h), l.lat, l.path.wallAt(l.s) + 0.3]; },
      });
      else probes.refresh(track.start.x, track.start.z);
      // records
      game.best = null; game.bestScore = 0; game.bestFree = 0; game.bestPos = 0;
      const rec = readRecords(desc);
      Object.assign(game, { best: rec.best, bestScore: rec.bestScore, bestFree: rec.bestFree, bestPos: rec.bestPos, bestLap: rec.bestLap });
      hud.records(game.best, game.bestScore, game.bestFree, game.bestPos);
      Object.assign(debug, { track, desc, city, traffic, yaba, rivals, phys, ctrl, score, probes, twoWheel: ctrl.twoWheel });
      debug.bootMs = { textures: Math.round(t1 - t0), city: Math.round(t2 - t1), rest: Math.round(performance.now() - t2) };
      game.state = 'menu'; game.mode = 'race'; game.result = null;
      if (!qualitySet) { qualitySet = true; setQuality(firstQuality, false); } else applyQuality();
      started = false;
      cam.snap = true; city.update(camera); updateCamera(1); city.update(camera);
      pf(1);
    } finally { loading = false; }
  };
  /** A track's saved bests. (Yaowarat keeps the keys it has had since stage 4.) */
  // v1.0: where the laps can be chosen (Monument Loop), the best time, score and place are kept per lap count
  // (the count the track first had keeps its keys); the best LAP and the free-drive score are the same whatever the count.
  const lapsFor = (T) => { if (!T || !T.lapChoice) return 0; const v = parseInt(store.get('ut-laps-' + T.id), 10); return T.lapChoice.includes(v) ? v : T.lapDefault; };
  const recKeys = (d, laps) => {
    const T = TRACKS.find((t) => t.id === d.id), L = laps ?? (track && track.id === d.id && d === desc ? track.laps : lapsFor(T));
    const x = T && T.lapChoice && L !== T.lapBase ? '-l' + L : '';
    return { lap: 'ut-bestlap-' + d.key, best: 'ut-best-' + d.key + x, score: 'ut-bestscore-' + d.key + x, pos: 'ut-bestpos-' + d.key + x, free: d.id === 'yaowarat' ? 'ut-bestscore-free-v1' : 'ut-bestscore-free-' + d.key };
  };
  const readRecords = (d, laps) => {
    const k = recKeys(d, laps), r = { best: null, bestScore: 0, bestFree: 0, bestPos: 0, bestLap: null };
    const bl = parseFloat(store.get(k.lap)); if (bl > 0) r.bestLap = bl;
    const b = parseFloat(store.get(k.best)); if (b > 0) r.best = b;
    const sc = parseInt(store.get(k.score), 10); if (sc > 0) r.bestScore = sc;
    const sf = parseInt(store.get(k.free), 10); if (sf > 0) r.bestFree = sf;
    const bp = parseInt(store.get(k.pos), 10); if (bp >= 1 && bp <= 6) r.bestPos = bp;
    return r;
  };
  /** Haptics, where the phone has them and the player wants them. (Browsers may refuse: never let that throw.) */
  const buzz = (pattern) => { if (!settings.vibrate) return; try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* refused */ } };
  // free the WASM world when the page goes away (and start clean if the browser brings the page back from its cache)
  let dead = false;
  window.addEventListener('pagehide', () => { if (!dead) { dead = true; if (phys) phys.dispose(); } });
  window.addEventListener('pageshow', (e) => { if (e.persisted && dead) location.reload(); });

  // ---- quality tiers: Ultra (default) / High / Low ---------------------------
  // ?q=ultra|high|low in the URL forces a tier and switches the auto step-down off.
  let slowSeconds = 0, inSet = false;
  const forced = new URLSearchParams(location.search).get('q');
  /** (Re)apply the tier in use to the world that has just been built. */
  const applyQuality = () => {
    const s = post.settings, [bw, bh] = post.buffer;
    city.setQuality({ lit: s.lit, reflection: s.reflection, bufW: bw, bufH: bh });
    probes.setLive(s.probe, ctrl.x, ctrl.z);
  };
  const setQuality = (q, save = true) => {
    post.setQuality(q);
    const s = QUALITY[q], [bw, bh] = post.buffer;
    if (city) city.setQuality({ lit: s.lit, reflection: s.reflection, bufW: bw, bufH: bh });
    M.setVehicleQuality(s.lit);
    if (probes) probes.setLive(s.probe, ctrl.x, ctrl.z);
    $('grainless').hidden = s.post;
    document.body.classList.toggle('lowfx', !s.post); // no post pass on Low: the boost / comedown tint is CSS there
    settings.tier = q; // (the panel shows the tier in use; it is saved only when the player chose it)
    inSet = true; if (save) settings.set('quality', q); else settings.notify('tier'); inSet = false;
  };
  let autoStep = !(forced && QUALITY[forced]) && !settings.quality;   // step down a tier if the phone cannot hold ~50 fps (until the player picks one)
  const firstQuality = forced && QUALITY[forced] ? forced : QUALITY[settings.quality] ? settings.quality : 'ultra'; // (applied once the first world is built)
  let qualitySet = false;
  let redraw = false; // a frame is owed while paused (the quality changed behind the pause sheet)
  settings.on((k, v) => {
    if (k === 'quality' && !inSet) { setQuality(v); autoStep = false; slowSeconds = 0; redraw = true; }
    else if (k === 'sound' || k === 'music') audio.set({ sound: settings.sound, music: settings.music });
    else if (k === 'steer') input.releaseAll();
  });
  const onResize = () => { post.resize(); const s = post.settings, [bw, bh] = post.buffer; if (city) city.setQuality({ lit: s.lit, reflection: s.reflection, bufW: bw, bufH: bh }); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));

  // ---- race / free drive -----------------------------------------------------------------------
  // menu -> countdown (3-2-1-ไป!) -> racing -> finished (time, race again) ; or free (no clock, no finish)
  const game = { state: 'menu', mode: 'race', lapTimes: [], lapFrom: 0, bestLap: null, recLap: false, raceS: null, time: 0, cp: 0, lap: 0, prevS: null, progress: 0, count: 0, best: null, bestScore: 0, bestFree: 0, lost: 0, finishedAt: 0, paused: false, result: null, pos: 0, bestPos: 0 };
  const events = []; // this frame's score / pickup / crash events (score.js, yaba.js) -> HUD, sound, haptics
  let started = false, tracks = [], trackTried = null, fsAt = -1e9, hintDone = false, hintT = 0;
  const GRID_POS = () => desc.race.gridPos ?? 4;
  // the real music, when it arrives: list the file names (without .mp3) in assets/music/tracks.json; 'race' is the race track
  fetch('assets/music/tracks.json').then((r) => (r.ok ? r.json() : [])).then((l) => { if (Array.isArray(l)) tracks = debug.tracks = l; }).catch(() => {});
  /** FREE DRIVE has no finish: its best score is kept whenever the drive ends (menu, restart, pause, leaving the page). */
  const keepFree = () => {
    if (score && game.mode === 'free' && score.points > game.bestFree) { game.bestFree = score.points; store.set(recKeys(desc).free, game.bestFree); hud.records(game.best, game.bestScore, game.bestFree, game.bestPos); }
  };
  const goFullscreen = () => {
    // Fullscreen + landscape lock where the browser allows it (Android Chrome does; iOS refuses).
    try {
      const el = document.documentElement;
      if (document.fullscreenElement) return;
      fsAt = performance.now();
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
    rivals.reset(game.mode); // (before the physics: their boxes are put on the grid with everything else)
    phys.reset(st.x, st.z, st.heading);
    track.locate(st.x, st.z, st.heading, null, loc);
    game.time = 0; game.cp = 0; game.lap = 0; game.rel = null; game.prevS = track.lapLen ? null : track.mainS(loc); game.progress = 0; game.lost = 0;
    game.lapTimes = []; game.lapFrom = 0; game.raceS = null;
    game.recLap = false;
    game.pos = game.mode === 'race' ? GRID_POS() : 0; pos.shown = game.pos; pos.cand = game.pos; pos.t = 0;
    cam.snap = true;
    if (probes.live) probes.snap(st.x, st.z);
    yaba.reset(game.mode); score.reset(game.mode); hud.reset(game.mode); events.length = 0;
    phys.vmax = phys.VMAX; ctrl.boost = 0;
    fx.crashes = traffic.stats.crashes; fx.rolled = false; fx.recovers = ctrl.rollovers;
  };
  const begin = (mode) => {
    keepFree();
    started = true;
    audio.unlock(); // (a tap or a key press: the browser lets the sound start from here on)
    if (trackTried !== desc.music && tracks.includes(desc.music)) { trackTried = desc.music; audio.playTrack(desc.music); }
    else if (trackTried && trackTried !== desc.music) { trackTried = null; audio.stopTrack(); } // (no file for this track yet: the placeholder beat plays)
    audio.click(); audio.music(false); audio.music(true);
    game.mode = mode; game.result = null;
    setPaused(false);
    startEl.classList.remove('title'); startEl.classList.add('gone'); hud.hideFinish();
    document.body.classList.add('playing');
    document.body.classList.toggle('free', mode === 'free');
    goFullscreen();
    toStart();
    if (mode === 'race') {
      // the grid card first (longer the first time), then 3-2-1
      game.state = 'countdown'; game.count = -(gridSeen ? 1.6 : 2.8); gridSeen = true; ctrl.active = false; shownCount = ''; countEl.classList.remove('show');
      const order = rivals.list.map((r) => ({ def: r.def, n: r.grid })); order.push({ def: PLAYER, n: GRID_POS(), you: true });
      hud.grid(order.sort((a, b) => a.n - b.n));
    }
    else { game.state = 'free'; ctrl.active = true; countEl.classList.remove('show'); hud.gridHide(); }
    if (hintDone) hint.classList.add('gone');
    ui.clearCursor();
    if (!ui.howSeen) ui.showHow(); // the first drive ever: how to play, before anything moves (the loop waits behind the card)
  };
  const finish = () => {
    game.state = 'finished'; game.finishedAt = performance.now(); ctrl.active = false; // it brakes itself to a stop past the line
    yaba.stop(ctrl); phys.vmax = phys.VMAX;
    const order = rivals.results(game.time), place = order.find((o) => o.you).pos; game.pos = place;
    const r = score.finish(game.time, place);
    const recPos = !game.bestPos || place < game.bestPos;
    const RK = recKeys(desc);
    if (recPos) { game.bestPos = place; store.set(RK.pos, place); }
    const recTime = game.best === null || game.time < game.best, recScore = r.total > game.bestScore;
    if (recTime) { game.best = game.time; store.set(RK.best, game.time); }
    if (recScore) { game.bestScore = r.total; store.set(RK.score, r.total); }
    game.result = { time: game.time, ...r, best: game.best, bestScore: game.bestScore, recTime, recScore, counts: { ...score.counts }, crashes: score.crashes, pos: place, order, bestPos: game.bestPos, recPos,
      laps: game.lapTimes.slice(), bestLap: game.bestLap, recLap: game.recLap };
    hud.finish(game.result); hud.records(game.best, game.bestScore, game.bestFree, game.bestPos);
    audio.music(false); if (place <= 3) audio.fanfare(); buzz([40, 60, 40, 60, 120]);
  };
  // ---- pause (the settings live on the pause sheet) ----
  const setPaused = (on) => {
    on = !!on && document.body.classList.contains('playing');
    if (on === game.paused) return;
    game.paused = on; hud.pause(on); input.releaseAll();
    if (on) keepFree(); else audio.resume(); // (after an auto-pause the sound is held until the player comes back: RESUME, RESTART, MENU)
  };
  // ---- v1.0: auto-pause. Another app, a call, the screen off, the window losing focus: the game, its clock and the sound stop,
  // the pause sheet is up, and nothing starts again until the player taps RESUME. ----
  const live = () => game.state === 'racing' || game.state === 'countdown' || game.state === 'free';
  const goneAway = () => { if (live() && !ui.howOpen) setPaused(true); input.releaseAll(); audio.suspend(); };
  const cameBack = () => { if (!document.hidden && !game.paused) audio.resume(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? goneAway() : cameBack()));
  // (a blur that is not the window really losing focus, such as going fullscreen on some browsers, is let go)
  window.addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus() && performance.now() - fsAt > 1500) goneAway(); }, 120));
  window.addEventListener('focus', cameBack);
  // (blur: a button that keeps the focus would be "clicked" again by Enter / Space, which are START and DRIFT here)
  const press = (el, fn) => el.addEventListener('click', (e) => { e.stopPropagation(); el.blur(); fn(); });
  // ---- STAGE 6: the track select. RACE / FREE DRIVE -> five neon cards -> (the loading bar, if it is another track) -> go ----
  const tracksEl = $('tracks'), cards = new Map();
  let pickMode = 'race';
  /** The title screen was tapped: on to RACE / FREE DRIVE. (A tap: sound and fullscreen are allowed from here.) */
  const enterMenu = (quiet) => {
    if (!startEl.classList.contains('title')) return;
    startEl.classList.remove('title'); tapEl.textContent = 'เลือกโหมด · CHOOSE';
    audio.unlock(); if (!quiet) audio.click(); goFullscreen();
  };
  for (const t of TRACKS) {
    // (a card is a div that acts as a button: Monument Loop's card has the LAPS buttons inside it)
    const b = document.createElement('div'); b.setAttribute('role', 'button'); b.tabIndex = -1; b.className = 'card' + (t.playable ? '' : ' soon'); b.style.setProperty('--c', t.css);
    if (!t.playable) b.setAttribute('aria-disabled', 'true');
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; b.appendChild(e); return e; };
    mk('i', 'n', String(t.n)); mk('b', '', t.name); mk('span', 'pl', t.place + ' · ' + t.thai); mk('small', '', t.tagline);
    let lapBtns = null;
    if (t.lapChoice) { // v1.0: how many laps
      const row = mk('div', 'lapsel', ''); const lb = document.createElement('span'); lb.textContent = 'LAPS · รอบ'; row.appendChild(lb);
      lapBtns = t.lapChoice.map((n) => {
        const q = document.createElement('button'); q.type = 'button'; q.textContent = String(n); q.setAttribute('aria-label', n + ' laps'); row.appendChild(q);
        q.addEventListener('click', (e) => { e.stopPropagation(); q.blur(); audio.click(); store.set('ut-laps-' + t.id, n); cardText(); });
        return q;
      });
    }
    const rec = mk('em', '', t.playable ? '' : 'COMING SOON · เร็ว ๆ นี้');
    tracksEl.appendChild(b); cards.set(t.id, { t, b, rec, lapBtns });
    if (t.playable) press(b, () => choose(t.id));
    else press(b, () => ui.toast('🔒 ' + t.name + ' · เร็ว ๆ นี้ · COMING SOON')); // locked: a gentle word, nothing else
  }
  /** What each card says under its name: the bests (for the laps chosen), the laps buttons. */
  const cardText = () => {
    for (const { t, rec, lapBtns } of cards.values()) {
      if (!t.playable) continue;
      const L = lapsFor(t), r = readRecords(t, L || undefined);
      if (lapBtns) lapBtns.forEach((q, i) => q.classList.toggle('on', t.lapChoice[i] === L));
      rec.textContent = pickMode === 'free' ? (r.bestFree ? 'BEST ' + r.bestFree.toLocaleString('en-US') + ' PTS' : 'FREE DRIVE · ขับเล่น')
        : r.best ? 'BEST ' + fmtTime(r.best, r.bestLap ? 1 : 2) + (r.bestLap ? ' · LAP ' + fmtTime(r.bestLap, 1) : '') + (r.bestPos ? ' · ' + ORDINAL[r.bestPos - 1] : '') : 'NO TIME YET · ยังไม่มีสถิติ';
    }
  };
  const showPick = (mode) => {
    if (loading) return;
    if (startEl.classList.contains('title')) enterMenu(true);
    pickMode = mode; audio.unlock(); audio.click();
    const last = store.get('ut-track-v1'), curId = TRACKS.some((t) => t.id === last && t.playable) ? last : track ? track.id : TRACKS[0].id; // the track played last is the one picked out
    for (const { t, b } of cards.values()) b.classList.toggle('cur', t.id === curId);
    tracksEl.classList.toggle('freepick', mode === 'free');
    cardText();
    startEl.classList.add('pick'); tapEl.textContent = (mode === 'free' ? 'FREE DRIVE' : 'RACE') + ' · เลือกสนาม · CHOOSE A TRACK';
  };
  const hidePick = () => { startEl.classList.remove('pick'); tapEl.textContent = 'เลือกโหมด · CHOOSE'; };
  /** A card was tapped: load that track if it is not the one standing behind the menu, then start. */
  const choose = async (id, mode = pickMode) => {
    const t = TRACKS.find((q) => q.id === id);
    if (!t || !t.playable || loading) return false;
    audio.unlock(); audio.click(); goFullscreen(); // (inside the tap: the browser allows sound and fullscreen from here)
    if (!track || track.id !== id || (t.lapChoice && track.laps !== lapsFor(t))) { // another track (or the same one over another number of laps)
      keepFree();
      startEl.classList.remove('ready', 'pick', 'title'); startEl.classList.add('loading'); progress(0, 'กำลังโหลด · LOADING…');
      try { await loadTrack(id, progress); }
      catch (err) { console.error(err); ui.fail('Could not load the track: ' + (err && err.message ? err.message : err)); return false; }
      finally { startEl.classList.remove('loading'); }
      startEl.classList.add('ready');
    }
    store.set('ut-track-v1', id);
    hidePick();
    begin(mode);
    return true;
  };
  press($('btnRace'), () => showPick('race'));
  press($('btnFree'), () => showPick('free'));
  press($('btnBack'), () => { audio.click(); hidePick(); });
  press($('btnAgain'), () => begin('race'));
  press($('btnFinFree'), () => begin('free'));
  press($('btnFinMenu'), () => { audio.click(); toMenu(); });
  press($('btnHow'), () => { audio.click(); ui.showHow(); }); // (over the pause sheet: GOT IT comes back to it)
  const toMenu = () => { // back to the mode choice (the game idles behind it)
    keepFree(); setPaused(false); hidePick(); startEl.classList.remove('title');
    game.state = 'menu'; ctrl.active = false; started = false; audio.music(false);
    document.body.classList.remove('playing'); startEl.classList.remove('gone'); hud.hideFinish(); hud.gridHide(); countEl.classList.remove('show');
  };
  press($('btnMenu'), () => { audio.click(); toMenu(); });
  press($('btnPause'), () => { audio.click(); setPaused(!game.paused); });
  press($('btnResume'), () => { audio.click(); setPaused(false); });
  press($('btnRestart'), () => begin(game.mode));
  hud.onClick = () => audio.click();
  window.addEventListener('pagehide', keepFree);
  // (keys on the menus: ui.js. Arrows / d-pad move the cursor, Enter / A press, Esc / B go back.)
  window.addEventListener('keydown', (e) => {
    if (loading || !track || e.repeat) return;
    if (game.state === 'menu' && e.code === 'KeyF' && !startEl.classList.contains('pick')) showPick('free');
    else if (e.code === 'KeyR' && !game.paused && !ui.howOpen && (game.state === 'racing' || game.state === 'free')) begin(game.mode);
  });
  /** Swallow a pill (button, Shift / E, X / RB). */
  const useYaba = () => {
    if (game.paused || ui.howOpen || !ctrl.active || (game.state !== 'racing' && game.state !== 'free')) return false;
    const was = yaba.state;
    if (!yaba.use()) return false;
    phys.vmax = YABA.vmax;
    score.add('pill', RULES.pill, events, { cancel: was === 'down' });
    audio.whoosh(); buzz([30, 30, 90]);
    return true;
  };
  /** Clock, checkpoints, finish. Called once per frame with that frame's dt. */
  const COUNT = ['3', '2', '1', 'ไป!'];
  let shownCount = '', gridSeen = false;
  const pos = { shown: 0, cand: 0, t: 0 }; // the place shown in the HUD: a change must last a moment before it counts
  const updateRace = (dt) => {
    if (game.state === 'countdown') {
      game.count += dt;
      const i = Math.min(3, Math.floor(game.count / 0.8));
      if (game.count > -0.35) hud.gridHide(); // v1.0: the grid list is gone before the 3 (nothing over the front row)
      if (i >= 0 && COUNT[i] !== shownCount) { audio.countBeep(i === 3); shownCount = COUNT[i]; countEl.textContent = shownCount; countEl.classList.remove('show'); void countEl.offsetWidth; countEl.classList.add('show'); countEl.classList.toggle('go', i === 3); }
      if (i === 3) { game.state = 'racing'; ctrl.active = true; game.count = 0; hud.gridHide(); }
    } else if (shownCount) { game.count += dt; if (game.count > 0.9) { shownCount = ''; countEl.classList.remove('show'); } }
    let s = loc.inside ? track.mainS(loc) : null;
    if (s !== null && track.lapLen) { // lap races: count the laps, and measure in "race metres" (every lap counted) from here on
      const L = track.lapLen, rel = ((s - track.sStart) % L + L) % L;
      if (game.rel === null) game.lap = rel > L / 2 ? -1 : 0; else if (rel < game.rel - L / 2) game.lap++; else if (rel > game.rel + L / 2) game.lap--;
      game.rel = rel; s = track.sStart + game.lap * L + rel;
    }
    game.raceS = s;
    if (game.state === 'racing') {
      game.time += dt;
      // checkpoints: invisible lines across the route (Yaowarat or Soi Texas), taken in order, driving forwards
      if (s !== null && game.prevS !== null) {
        let cp = track.checkpoints[game.cp];
        while (cp && game.prevS < cp.s && s >= cp.s && s - game.prevS < 40) {
          game.cp++;
          score.checkpoint(events, !!cp.finish);
          if (cp.line) { // lap races: over the line. The lap's time, the best lap (kept), and the call for the last one
            const t = game.time - game.lapFrom, n = game.lapTimes.length + 1, rec = game.bestLap === null || t < game.bestLap;
            game.lapTimes.push(t); game.lapFrom = game.time;
            if (rec) { game.bestLap = t; game.recLap = true; store.set(recKeys(desc).lap, t); }
            hud.lap(n, track.laps, t, rec, !!cp.finish);
            if (!cp.finish) { audio.countBeep(n === track.laps - 1); buzz(n === track.laps - 1 ? [30, 40, 30, 40, 80] : 30); }
          }
          if (cp.finish) { finish(); break; }
          cp = track.checkpoints[game.cp];
        }
      }
      if (s !== null) game.progress = Math.max(0, Math.min(1, (s - track.sStart) / track.raceLen));
      // stage 5: the place in the race (a pass has to stick for 0.4 s; nothing is announced in the scramble off the line)
      if (game.state === 'racing') {
        const now = rivals.standings(track.sStart + game.progress * track.raceLen, null);
        if (now !== pos.cand) { pos.cand = now; pos.t = 0; } else if ((pos.t += dt) > 0.4 && now !== pos.shown) {
          if (game.time > 3.5) events.push({ type: 'pos', d: pos.shown - now, pos: now });
          pos.shown = now;
        }
        game.pos = pos.shown;
      }
    }
    if (s !== null) game.prevS = s;
    // off the map (it should not happen: every road is walled): hop back onto the road
    if (ctrl.active && !ctrl.recovering && loc.off > 5) { game.lost += dt; if (game.lost > 0.8) { game.lost = 0; ctrl._startRecover(); } } else game.lost = 0;
  };

  // (the per-track things, __UT.track / .city / .traffic / .phys / .ctrl / .yaba / .score / .rivals, are put in by loadTrack())
  const debug = (window.__UT = {
    renderer, scene, camera, post, audio, player, M, fps: 0, calls: 0, tris: 0, cam: null,
    loc, game, begin, toStart, // stage 2: the route, where the tuk-tuk is on it, the race state
    // stage 1: physics, live tuning (__UT.TUNE.cogHeight = 0.9 ...), time on two wheels, cost per frame
    TUNE, input, get physMs() { return phys.ms; },
    // stage 4: HUD, settings, the boost, the score (live tuning: __UT.YABA.boostTime = 5, __UT.RULES.near = 150 ...)
    hud, settings, YABA, RULES, events, useYaba, setPaused, tracks, buzz,
    // stage 5: the rivals (live tuning: __UT.RIVAL.emptyRoad = 0.85, __UT.DIFFICULTY.normal.pace = 1.05, __UT.rivals.list[0].p.top = 18 ...)
    RIVAL, DIFFICULTY,
    // stage 6: the tracks. __UT.selectTrack('sukhumvit') loads one (a promise); __UT.choose(id, mode) = what a card does
    TRACKS, choose, showPick, selectTrack: async (id) => { if (!track || track.id !== id) { startEl.classList.remove('ready'); await loadTrack(id, progress); startEl.classList.add('ready'); } return track; },
  });

  // ---- chase camera -----------------------------------------------------------
  // The stage 0 / 1 camera (smooth, a little behind and above, looking down the street; swings round when the tuk-tuk
  // really turns, drops back under acceleration, widens a touch with speed, shakes on a hit), now worked out in ROAD
  // space: "down the street" is the direction of the road the tuk-tuk is on (loc.h), and its sideways position is its
  // offset from that road's centre line (loc.lat), so the same camera follows the curves, the roundabout and Soi Texas.
  const cam = { h: 0, rel: 0, relS: 0, latS: 0, lat0: 0, lag: 0, fov: 60, shake: 0, shakeT: 0, snap: true };
  const fx = { impact: 0, crashes: 0, rolled: false, recovers: 0, mapN: 0 }; // this frame's hit (for the sound, the haptics and the score)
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
    const lim = loc.path.wallAt(loc.s) - 0.8, camLat = lat + e - sr * dist;
    e += clamp(camLat, -lim, lim) - camLat;
    // impacts: a short, smooth, low-frequency shake (no per-frame noise: that would flicker)
    if (ctrl.impact > 0) { cam.shake = Math.max(cam.shake, clamp(ctrl.impact / 9, 0.12, 1)); fx.impact = Math.max(fx.impact, ctrl.impact); ctrl.impact = 0; }
    cam.shake *= Math.exp(-dt * 5.5); cam.shakeT += dt;
    const sh = cam.shake > 0.004 ? cam.shake : 0, st = cam.shakeT;
    const jx = Math.sin(st * 38) * 0.035 * sh;
    camera.position.set(px - sy * dist + rx * (e + jx), 2.2 + Math.max(0, ctrl.pose.y) * 0.5 + Math.sin(st * 47 + 1) * 0.03 * sh, pz + cy * dist + rz * (e + jx));
    const sw = ctrl.steer * 0.8;
    camera.lookAt(px + sy * 14 + rx * e * 0.5 + sw * cy, 1.5, pz - cy * 14 + rz * e * 0.5 + sw * sy);
    camera.rotateZ(-ctrl.steer * 0.014 + Math.sin(st * 31) * 0.006 * sh); // a touch of roll into the turn
    // slightly wider lens at speed
    const f = clamp((Math.abs(ctrl.speed) - T.cruise * 0.9) / (T.topSpeed * 1.2 - T.cruise * 0.9), 0, 1);
    const fovT = 60 + 7 * f * f * (3 - 2 * f) + YABA.fov * yaba.boost - 2.5 * yaba.down; // the boost stretches the street, the comedown closes in a little
    cam.fov += (fovT - cam.fov) * (1 - Math.exp(-dt * (2.5 + 5 * yaba.boost)));
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    // debug: __UT.cam = { pos:[x,y,z], look:[x,y,z] } relative to the tuk-tuk, in road space (x = across, -z = along); world: true = world axes
    const o = debug.cam;
    if (o) {
      const c = o.world ? 1 : rx, s2 = o.world ? 0 : rz, W = (v) => [ctrl.x + v[0] * c - v[2] * s2, v[1], ctrl.z + v[0] * s2 + v[2] * c];
      camera.position.set(...W(o.pos)); camera.lookAt(...W(o.look));
    }
  };
  debug.camState = cam;
  // ---- v1.0: behind the title and the menus, a slow drift down the street instead of the chase camera: forwards along the first
  // ~150 m, easing to a stop and back, swaying a lane's width, rising and sinking a little. (prefers-reduced-motion: it stands still.) ----
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  const tc = { t: 0 };
  const titleCamera = (dt) => {
    if (!(still && still.matches)) tc.t += dt;
    const m = track.main, t = tc.t, span = Math.min(150, (track.lapLen || track.sFinish - track.sStart) * 0.4);
    const s0 = track.sStart + 12 + span * (0.5 - 0.5 * Math.cos(t * 0.05)), lat0 = desc.race.startLat || 0;
    const a = m.w(lat0 + Math.sin(t * 0.11) * 1.3, s0), ax = a[0], az = a[1];
    const b = m.w(lat0 * 0.4 - Math.sin(t * 0.083) * 1.6, s0 + 32);
    camera.position.set(ax, 3.3 + Math.sin(t * 0.07) * 0.8, az);
    camera.lookAt(b[0], 4.6 + Math.sin(t * 0.05 + 1) * 0.9, b[1]);
    camera.rotateZ(Math.sin(t * 0.06) * 0.012);
    if (camera.fov !== 58) { camera.fov = cam.fov = 58; camera.updateProjectionMatrix(); }
  };
  debug.titleCam = tc;

  // ---- loop -------------------------------------------------------------------
  const fpsEl = $('fps'), hint = $('hint');
  const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
  let last = performance.now(), frames = 0, acc = 0;
  const _pl = { x: 0, z: 0, vx: 0, vz: 0, heading: 0, path: null, s: 0, lat: 0, inside: false, ms: null, active: false };
  const _in = { steer: 0, gas: 0, brake: 0, drift: false, auto: true };
  const hudState = { kmh: 0, time: 0, progress: 0, cp: 0, pos: 0, mode: 'race', state: 'menu', oops: false, lowfx: false };
  const audioState = { speed: 0, gas: 0, drift: 0, boost: 0, run: false };

  /** This frame's events: popups, sound, haptics. (Events may add events: a pill picked up with a full pocket is a bonus.) */
  const handle = () => {
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.type === 'score') { hud.pop(e); audio.blip(e.mult); }
      else if (e.type === 'pickup') { hud.pop(e); audio.pickup(); buzz(25); }
      else if (e.type === 'full') { audio.pickup(); score.add('full', 100, events); }
      else if (e.type === 'crash') { hud.pop(e); }
      else if (e.type === 'pos') { hud.pop(e); if (e.d > 0) { audio.blip(3); buzz(20); } }
      else if (e.type === 'boostEnd') { hud.pop(e); buzz(60); }
      else if (e.type === 'downEnd') { phys.vmax = phys.VMAX; }
      else if (e.type === 'beat') { audio.heartbeat(e.k); if (e.k < 1) buzz(18); }
    }
    events.length = 0;
  };

  /** One frame of game time: input -> physics -> where on the route -> race -> boost, score -> model, traffic, camera -> draw. */
  function advance(dt, inp, draw = true) {
    // the comedown makes the steering sway and run a little late (yaba.js); everything else goes straight through
    _in.steer = yaba.steer(inp.steer, dt); _in.gas = inp.gas; _in.brake = inp.brake; _in.drift = inp.drift; _in.auto = inp.auto;
    // physics: fixed 60 Hz steps (the traffic drivers step with it), then the poses are blended for this frame
    phys.update(dt, _in);
    ctrl.apply(player);
    track.locate(ctrl.x, ctrl.z, ctrl.heading, loc.path, loc);
    updateRace(dt);
    city.dyn.sync(phys.props);
    // the tuk-tuk as the traffic sees it (ms = how far along Yaowarat, Soi Texas included: the traffic lives around that)
    _pl.x = ctrl.x; _pl.z = ctrl.z; _pl.vx = ctrl.vx; _pl.vz = ctrl.vz; _pl.heading = ctrl.heading;
    _pl.path = loc.path; _pl.s = loc.s; _pl.lat = loc.lat; _pl.inside = loc.inside; _pl.ms = track.mainS(loc); _pl.raceS = track.lapLen ? game.raceS : null; _pl.active = true; // (behind the menu too: the traffic goes round the waiting tuk-tuk)
    updateCamera(dt);
    if (game.state === 'menu' && !debug.cam && !debug.noTitleCam) titleCamera(dt);
    traffic.update(dt, _pl, camera, undefined, phys.alpha);
    rivals.update(dt, phys.alpha, camera);
    // stage 5: what the rivals did this frame: a ram is a small bonus, a boost / a crash nearby is heard
    for (let i = 0; i < rivals.events.length; i++) {
      const e = rivals.events[i], near = (e.rival.x - ctrl.x) ** 2 + (e.rival.z - ctrl.z) ** 2 < 1600;
      if (e.type === 'ram' && game.state === 'racing') score.add('ram', e.hard ? RULES.ramHard : RULES.ram, events, { hard: e.hard });
      else if (e.type === 'rammed' && game.state === 'racing') { hud.pop(e); audio.clank(); buzz([50, 30, 50]); cam.shake = Math.max(cam.shake, 0.5); } // v1.0: a rival put its shoulder in
      else if (e.type === 'boost' && near) audio.whoosh();
      else if (e.type === 'crash' && near) audio.thud(e.big ? 6 : 3.5);
    }
    rivals.events.length = 0;
    // ---- stage 4: hits, the boost, the score ----
    if (fx.impact > 0.9) { audio.thud(fx.impact); buzz(Math.round(clamp(fx.impact * 9, 15, 90))); }
    const rolled = ctrl.rolled || !!ctrl.recovering;
    // (stage 5: trading paint with a rival is racing, not a crash: the combo survives it unless it was a really big one)
    const hard = fx.impact > (rivals.touchT > 0 ? 7 : RULES.crashDv);
    if ((hard || traffic.stats.crashes !== fx.crashes || (rolled && !fx.rolled)) && (game.state === 'racing' || game.state === 'free')) score.crash(events);
    fx.impact = 0; fx.crashes = traffic.stats.crashes; fx.rolled = rolled;
    yaba.update(dt, ctrl, loc, camera, events);
    score.update(dt, ctrl, loc, _pl.ms, game, events);
    handle();
    post.setFx(yaba.boost, yaba.down, yaba.pulse, M.uTime.value, clamp((Math.abs(ctrl.speed) - 8) / 22, 0, 1));
    M.uTime.value += dt;
    M.uPlayer.value.set(ctrl.x, ctrl.z, ctrl.vx, ctrl.vz);
    debug.chunksDrawn = city.update(camera, dt, traffic);
    if (!draw) return;
    renderer.info.reset();
    probes.update(dt, ctrl.x, ctrl.z, ctrl.vx, ctrl.vz);
    post.render(dt);
  }
  // debug / test rig: __UT.manual = true stops the loop driving the game; __UT.advance(dt, input, draw) steps it by hand
  debug.manual = false; debug.advance = advance;
  /** The HUD for this frame (also called by the test rig after stepping by hand). */
  const drawHud = (dt) => {
    hudState.kmh = Math.abs(ctrl.speed) * 3.6; hudState.time = game.time; hudState.progress = game.progress; hudState.cp = game.cp; hudState.pos = game.pos; hudState.lap = game.lap;
    hudState.mode = game.mode; hudState.state = game.state; hudState.oops = !!(ctrl.recovering || ctrl.rolled); hudState.lowfx = !post.settings.post;
    hud.frame(dt, hudState);
    if (fx.mapN++ % 3 === 0) hud.map(ctrl, loc);
  };
  debug.drawHud = (dt = 1 / 60) => { fx.mapN = 0; drawHud(dt); };

  function frame(now) {
    requestAnimationFrame(frame);
    // (clamped at 0: the first frame after the long boot can carry a timestamp from BEFORE `last`, and a negative
    // step used to drive the probe cross-fade far out of range: blown-out reflections for the first second or two)
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (dead || debug.manual || document.hidden || portrait.matches || loading || !track) return; // paused behind the rotate overlay / a track is being built

    const inp = input.poll();
    const pz = input.take('pause');
    if (pz && document.body.classList.contains('playing') && !ui.howOpen) setPaused(!game.paused);
    const pill = input.take('yaba');
    if (game.paused || ui.howOpen) { // the world stands still behind the pause sheet; the sound holds its breath
      audioState.run = false; audio.frame(dt, audioState);
      if (redraw) { redraw = false; renderer.info.reset(); post.render(0); }
      return;
    }
    if (pill) useYaba();
    // the line of help over the speedometer: gone once the player steers, and for good ~8 s into the session
    if (started && !hintDone && (game.state === 'racing' || game.state === 'free') && (hintT += dt) > 8) hintDone = true;
    if (started && (hintDone || inp.steer !== 0 || inp.gas > 0) && !hint.classList.contains('gone')) hint.classList.add('gone');
    advance(dt, inp, !debug.noDraw); // (__UT.noDraw: the test rig's software renderer is slow; the game itself runs on)
    drawHud(dt);
    audioState.speed = ctrl.speed; audioState.gas = ctrl.active ? Math.max(inp.gas, inp.auto ? 0.35 : 0) : 0; audioState.boost = yaba.boost;
    audioState.drift = ctrl.drifting && Math.abs(ctrl.speed) > 4 ? clamp(Math.abs(ctrl.slip) * 2.2, 0.25, 1) : 0;
    audioState.run = started && game.state !== 'menu';
    audioState.rumble = city.extra && city.extra.rumble ? city.extra.rumble : 0; // (stage 6: a Skytrain overhead)
    audio.frame(dt, audioState);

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
  // ---- the first screen: the title, over Yaowarat (?track=... puts another street behind it) ----
  const wantId = new URLSearchParams(location.search).get('track');
  const first = TRACKS.find((t) => t.id === wantId && t.playable) || TRACKS[0];
  await loadTrack(first.id, progress);
  tapEl.textContent = 'แตะเพื่อเริ่ม · TAP TO START';
  startEl.classList.add('ready', 'title');
  onResize();
  city.update(camera);
  updateCamera(1);
  city.update(camera);
  requestAnimationFrame(frame);
  debug.ui = ui; debug.pwa = pwa; debug.enterMenu = enterMenu; debug.toMenu = toMenu; debug.lapsFor = lapsFor; debug.recKeys = recKeys; debug.finish = finish;
  pwa.register(); // (after the first screen is up: caching the files never slows the first load)
}

boot().catch((err) => {
  console.error(err);
  if (window.__utFail) window.__utFail((err && err.message ? err.message : err) + '');
});
