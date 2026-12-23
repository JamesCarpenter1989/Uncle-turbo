# ลุงเทอร์โบ · Uncle Turbo

Neon tuk-tuk racing through real Bangkok streets at night, starring Somchai, a 50-year-old Chinatown uncle.
Built with Three.js + Rapier, played in the browser (phone landscape + gamepad), deployed to GitHub Pages on every push to `main`.

## Status

**Stage 6a · tracks: the framework, the track select, and Sukhumvit** (`src/tracks/`, `src/districts/`):

- **Track select**: RACE / FREE DRIVE now opens five neon cards (name, Thai name, tagline, your best time and place).
  **1 Dragon Gold Run · Yaowarat** and **2 Skytrain Sprint · Sukhumvit** are playable; Monument Loop · Khao San,
  Golden Bridge · Rama VIII and Victory Circle · Victory Monument say COMING SOON. Keys: arrows + Enter, Esc = back.
  The track played last stands behind the menu at the next visit (`?track=sukhumvit` forces one).
- **A track is a description** (`src/tracks/<id>.js`, plain data; `tracks/index.js` lists them and loads one when its card
  is tapped, behind the loading bar):
  `roads` (main spline with `lanes`, `halfRoad`, `sidewalk`, `oneWay` / `twoWay`; `ring`; `shortcuts[]` with where they
  leave and rejoin; `cross[]`), `marks` (named places), `race` (start, finish or `laps`, checkpoints, grid slots, par),
  `median` (two-way roads), `rivals` (their lines across the road, kerbs, where they take a shortcut, where they park after
  the flag), `traffic` (density per mode and per side, lane slots, the fleet, parked vehicles, red-light phases, bus stops,
  shortcut bikes), `pills`, `music`, and `district` (which dressing builds the city, fog, stations ...). Places are
  written as metres or `{ mark, off }` / `{ z }` / `{ start: n }` / `{ finish: n }` (`track.sOf`).
  `track.js`, `traffic.js`, `rivals.js`, `yaba.js`, `score.js`, `hud.js` and `city.js` read everything from it; bests are
  kept per track (`ut-best-<key>` ...). Lap races are in the framework (a closed main road + `race.laps`: lap counter in
  the HUD, checkpoints and progress over every lap, rivals count laps) for the loop tracks to come.
- **One world at a time**: the route, the city, its traffic, pills, rivals, the physics world and the score are built when
  a track is chosen and disposed when another is (GPU buffers freed; the shared atlases and materials stay).
  `__UT.selectTrack(id)` / `__UT.choose(id, mode)` from the console.
- **Skytrain Sprint · ถนนสุขุมวิท** (`tracks/sukhumvit.js`, `districts/sukhumvit.js`, `districts/suktex.js`): ~1.37 km from
  **Nana** station east to the finish just past the **Asok** junction. A TWO-WAY road: the race runs down the left
  (three lanes), the oncoming traffic comes up the far side of the median, in its own mirrored road coordinates
  (`track.opp`), so the same drivers work both ways. The **Skytrain viaduct** stands on the median on instanced concrete
  pillars; where the median **opens** (six stretches, chevrons on the road) there is no barrier: slalom between the pillars
  into the oncoming lanes (pills over there, and a HEAD-ON MISS bonus) and back. Lit **trains** run along the viaduct both
  ways with a rumble; **Nana** and **Asok** stations span the road with stairs and lit name boards. **Soi Rodeo**, a lane of
  neon arches and bar signs (made-up names), cuts the inside of the road's long bow from the left kerb (~50 m shorter).
  Glass towers, condos, a hotel, ZIP MART convenience stores, LED billboards, motorbike-taxi stands with riders in orange
  vests, neon soi entrances, and the JETWAY mall with its departures-board screen on the Asok corner (all original: no
  real brands). **Asok** is a big junction: floodlit, signal masts whose lamps follow the phase, heavy cross traffic.
- **Fewer draw calls**: shop furniture, stalls, people and utility poles (5 to 24 variants each) are each ONE three.js
  `BatchedMesh` now (one multi-draw instead of a draw per variant), and a traffic tuk-tuk is three draws lighter.
  Ultra in a race: Yaowarat ~190-215 (was ~210-265), Sukhumvit ~190-205. Same geometry, same materials, same picture.


**Stage 4 · HUD, touch controls, the Yaba boost, scoring, sound** (`src/hud.js`, `input.js`, `settings.js`, `yaba.js`,
`score.js`, `audio.js`):

- **HUD**: top left POS (stage 5) · TIME · BEST; top centre the track name, a progress bar with the checkpoints (the
  Soi Texas stretch marked under it) and SCORE + combo; top right PAUSE and a heading-up minimap (route gold, Soi
  Texas green, pills pink, traffic as dots, red lights red); bottom centre speed and the YABA meter with the pills
  in your pocket. Bonuses pop up under the score.
- **Touch, two thumbs**: left = the ◀ ▶ pad (slide across without lifting; slide **up** into its DRIFT strip to steer
  and drift with one thumb). Right = GAS (big), BRAKE / REVERSE, and the YABA pill. PAUSE opens the settings:
  steering (pad / hold the screen sides), AUTO GAS, sound, music volume, quality, vibration, button size and opacity.
  Saved in `localStorage` (`ut-settings-v1`).
- **Keys**: arrows / WASD, Space drift, Shift or E Yaba, P or Esc pause, R restart. **Gamepad**: left stick, RT gas,
  LT brake, A drift, X or RB Yaba, Start pause.
- **Yaba** (`YABA` in `src/yaba.js`, live at `__UT.YABA`): pink pills float over the road (13 of them: lane lines,
  junction boxes, three down Soi Texas). You start with 1 and carry up to 3. One pill = 4 s of nitrous to ~160 km/h:
  wider lens, chromatic aberration, pink / cyan push, speed lines, a pounding heart, a cyan flame from the tail pipe.
  Then 3 s of **comedown**: washed-out picture, heavy vignette, slow heartbeat, steering that sways and runs a touch
  late. A second pill during the comedown cancels it, but the next comedown is longer (up to 7.5 s).
- **Score** (`RULES` in `src/score.js`, live at `__UT.RULES`): near misses (closer = more, cutting them up = more),
  seconds on two wheels, seconds of drift, red lights run, pills, clean sections. Every bonus raises the combo
  (x1..x8, 6 s to keep it going); a crash drops it to x1. RACE adds a time bonus under 2:30 and keeps best time and
  best score; FREE DRIVE scores too (best kept), nothing is timed.
- **Sound** (all synthesised for now): two-stroke engine putter, tyre squeal, thuds, the boost rush and heartbeat,
  UI clicks, and a light 3cha beat as race music. **Real tracks**: drop `assets/music/race.mp3` in and list it in
  `assets/music/tracks.json` (`["race"]`); `audio.playTrack(name)` plays `assets/music/<name>.mp3` on a loop
  through the music volume and switches the placeholder beat off.
- **Traffic**: the drivers now move in the physics' fixed 60 Hz steps and are drawn blended between steps (smooth on a
  90 Hz screen, and the kinematic bodies match the picture). A RACE carries 25 movers on Yaowarat instead of 36
  (`DENSITY.race` / `.free`). At the far end of the road traffic queues instead of vanishing in view.

Stage 3 · traffic and street life — Yaowarat at night is busy now (`src/traffic.js`):

- **Drivers**: every mover follows whatever is ahead of it with a safe gap (IDM car-following), changes lane when the
  next one is faster and there is room (indicators blink), and uses all four lanes: the kerb lanes are for getting
  round things, stopping and turning off, so they are usually your way through. Brake, indicator, hazard and
  reversing lights are driven by what the driver is doing.
- **Personalities**: motorbike taxis ride the lane lines and filter to the front of a queue; pink and green-yellow
  taxis pull in to the kerb with their hazards on to drop someone off; the red-and-cream buses call at bus stops
  (blue signs), songthaews stop where they like; tuk-tuks push in; private cars plod. A driver boxed in behind a
  parked car backs off and pulls out.
- **Junctions** (Plaeng Nam, Mangkon, Ratchawong): a simple phase. Yaowarat is held at the zebra, people cross, and
  traffic from the side road goes straight over or turns in; some of Yaowarat's traffic turns off. Run the red if you
  dare. The two zebras away from junctions have their own little phase.
- **You**: cut someone up and they brake, beep (placeholder Web Audio horns, unlocked on the first tap) and swerve if
  they can; hit them and they stop with their hazards on for a moment, then carry on. They still shove the tuk-tuk.
- **Soi Texas**: slow motorbikes going up and down, people wandering across the lane.
- **Density**: a pool of 48 driven vehicles, ~36 of them on Yaowarat around you (spawned beyond the haze ahead or
  behind the camera, never in view; `DENSITY` at the top of `src/traffic.js`), plus the soi and the side roads.
  RACE: the start is clear for the countdown and the traffic is already flowing ahead. FREE DRIVE: it never ends.
- Vehicles are drawn instanced per model (near ones also in the wet-road reflection), all wheels in one draw call,
  all switched lights in one. `__UT.traffic.stats` / `.ms` (driver cost per frame) / `.crossings` / `.pool`.

Stage 2 · the full Yaowarat road — a point-to-point race of ~1.37 km from the Chinatown Gate on Odeon Circle
(Wat Traimit's gold-topped mondop beside it) west along Yaowarat's dragon curves to the finish banner near Saphan Han.

- **Route** (`src/track.js`): the main road is a spline (one-way, four lanes) through the roundabout, past Soi Texas,
  Plaeng Nam, Mangkon and Ratchawong (crossing roads you can turn into; they are closed off after a block).
  **Phadung Dao / Soi Texas** is the shortcut: a narrow seafood lane full of carts, folding tables and plastic stools
  that cuts straight across Yaowarat's long left-hand belly (~40 m shorter, tighter, slower, messier).
- **RACE**: 3-2-1-ไป! countdown, a clock, invisible checkpoints (either route counts), the time and your best at the
  finish, RACE AGAIN puts everything back at the start. **FREE DRIVE**: no clock, go anywhere. `R` restarts, `MENU`
  goes back to the choice.
- **City**: built along the splines in ~80 m chunks behind a loading bar: a gold-shop stretch, a seafood stretch,
  shrines, modern blocks and a hotel tower, an old market stretch. Chunks are culled by frustum + distance, far ones
  drop their small detail; people, stall carts, shop furniture and utility poles are instanced (`src/instances.js`).
- **Physics**: colliders (kerbs, pavements, shop fronts, poles, carts, props) are generated per chunk from the spline and
  only exist near the tuk-tuk. Steering assists, rollover recovery (back onto the nearest lane, facing along the road)
  and the camera all work from the road's direction where you are.
- **Road**: less shiny than stage 1 (`ROAD` in `src/road.js`: reflection strength, wetness, roughness).

Stage 1 driving, unchanged: the tuk-tuk is a real three-wheeler
(Rapier ray-cast vehicle: one steered front wheel, two driven rear wheels, high centre of gravity, soft springs).

- **Steer**: the ◀ ▶ pad (or, as a setting, hold the left / right half of the screen), arrows / A-D, or the left stick. A tap is a lane change;
  the steering self-centres along the road.
- **GAS / BRAKE / DRIFT** buttons (W-Up / S-Down / Space, RT / LT / A on a gamepad). `AUTO GAS` (in the settings, on by
  default) cruises at ~49 km/h by itself; GAS takes it to ~70. BRAKE stops, then reverses.
- **Two-wheel lift**: hold a hard turn at speed and the inside rear wheel comes up. Keep steering into it to hold
  it there, ease off to drop it. Time on two wheels is tracked (`__UT.twoWheel`).
- **Drift**: hold DRIFT and steer; the tail swings out. Let go (or counter-steer) and it comes back into line.
- **Rollover**: flick it or corner flat out with GAS held and it goes over; after 1.5 s it hops back onto its wheels.
- Kerbs can be mounted, poles / carts / shop fronts are solid, traffic shoves you, stools, tables and bins scatter,
  pedestrians jump out of the way.

Debug: `window.__UT` (`track` (+ `track.desc`), `loc` = where the tuk-tuk is on the route, `game`, `city.chunks`, `phys`, `TUNE`,
`bootMs`, `manual` + `advance(dt, input, draw)` to step it by hand, `cam` for a fixed camera in road space).

Tuning: `TUNE` at the top of `src/controller.js` (CoG height, grip, drift, lift, steering assists). It is live:
`__UT.TUNE.cogHeight = 0.9` in the console takes effect at once. Physics runs at a fixed 60 Hz with
interpolation (`src/physics.js`); `__UT.physMs` is its cost per frame.

Quality (PAUSE → settings): **Ultra / High / Low**. Ultra is the default; until you pick one, the game steps
down a tier by itself if the frame rate stays under ~50 fps for 3 s. Add `?q=ultra`, `?q=high` or `?q=low` to the
URL to force a tier and switch the auto step-down off.

- Ultra / High: multisampled HDR rendering (4x / 2x), threshold bloom, PBR city sheen, real planar
  reflections on the wet road, clear-coated car paint reflecting a live probe of the street.
- Low: unlit city, sprite "reflections", fixed reflection probe, no post-processing (screen MSAA only).

Stage 0.7 added: Somchai as a sculpted, realistically proportioned figure on his own atlas (`somchai.js`,
`chartex.js`); textured pedestrians with jointed walk animation (`human.js`); shop mouths as real recesses with
interiors, shutters and furniture from a shop atlas (`shoptex.js`); see-through reflective bus windows with an
interior. Asset and licence notes: `CREDITS.md`.

Look tuning lives in one place: `LOOK` in `src/post.js` (exposure, bloom threshold / strength / spread, grain).

No build step: plain ES modules in `src/`, Three.js r170 and Rapier 0.14.0 (`@dimforge/rapier3d-compat`) from
jsDelivr via an import map. Everything
(textures included) is generated in code at load time. To run locally, serve the folder with any static
server, e.g. `npx serve .`
