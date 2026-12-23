# ลุงเทอร์โบ · Uncle Turbo

Neon tuk-tuk racing through real Bangkok streets at night, starring Somchai, a 50-year-old Chinatown uncle.
Built with Three.js + Rapier, played in the browser (phone landscape + gamepad), deployed to GitHub Pages on every push to `main`.

## Status

**Stage 3 · traffic and street life** — Yaowarat at night is busy now (`src/traffic.js`, `src/audio.js`):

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

- **Steer**: hold the left / right half of the screen, arrows / A-D, or the left stick. A tap is a lane change;
  the steering self-centres along the road.
- **GAS / BRAKE / DRIFT** buttons (W-Up / S-Down / Space, RT / LT / A on a gamepad). `AUTO GAS` (top-right, on by
  default) cruises at ~49 km/h by itself; GAS takes it to ~70. BRAKE stops, then reverses.
- **Two-wheel lift**: hold a hard turn at speed and the inside rear wheel comes up. Keep steering into it to hold
  it there, ease off to drop it. Time on two wheels is tracked (`__UT.twoWheel`).
- **Drift**: hold DRIFT and steer; the tail swings out. Let go (or counter-steer) and it comes back into line.
- **Rollover**: flick it or corner flat out with GAS held and it goes over; after 1.5 s it hops back onto its wheels.
- Kerbs can be mounted, poles / carts / shop fronts are solid, traffic shoves you, stools, tables and bins scatter,
  pedestrians jump out of the way.

Debug: `window.__UT` (`track`, `loc` = where the tuk-tuk is on the route, `game`, `city.chunks`, `phys`, `TUNE`,
`bootMs`, `manual` + `advance(dt, input, draw)` to step it by hand, `cam` for a fixed camera in road space).

Tuning: `TUNE` at the top of `src/controller.js` (CoG height, grip, drift, lift, steering assists). It is live:
`__UT.TUNE.cogHeight = 0.9` in the console takes effect at once. Physics runs at a fixed 60 Hz with
interpolation (`src/physics.js`); `__UT.physMs` is its cost per frame.

Quality button (top-right) cycles **Ultra → High → Low**. Ultra is the default; if the frame rate stays
under ~50 fps for 3 s the game steps down one tier by itself. Add `?q=ultra`, `?q=high` or `?q=low` to the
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
