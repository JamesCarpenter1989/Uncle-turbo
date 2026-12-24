# Uncle Turbo 2.0: Yaowarat after rain

About 170 m of Yaowarat Road at night, just after rain, built from scratch by Claude Opus 5.6: the demo that the full version 2.0 will be
built from. It shares no code or art with v1.0 in the folder above, which must keep working as it is. Live at
https://jamescarpenter1989.github.io/Uncle-turbo/opus/ (every push to main deploys; if the Pages step fails, push an empty commit).

**Controls.** The left thumb steers. On the right, GAS with DRIFT above it and BRAKE (also reverse) to the left; one thumb can slide between
them, and DRIFT keeps the gas on. Keyboard: arrows or WASD, Space to drift (hold the gas key as well), C centres the view, H hides the controls.
Address options: `?q=high|medium|low` forces a quality, `?nohd` skips the finer textures, `?probe=64` makes smaller reflections (loads faster in tests).

## What lives where

- `index.html`, `app.js`: the page. **`app.js` is generated from `src/`; never edit it.** `index.html` holds the file sizes and version stamp, also generated.
- `src/`: `main.js` (load, one step, one frame, camera, quality tiers), `drive.js` the tuk-tuk (path, drift, two wheels, getting unstuck, springs), `things.js` everything
  it can hit, by weight, `traffic.js` the taxi and the motorbike, `people.js` everyone with bones and what they do, `fx.js` spray, sparks, tyre tracks,
  soft shadows, `road.js` the street's coordinates (s metres along, l metres right of the middle), `world.js` the baked street, `dyn.js` the vehicles,
  `shaders.js`, `post.js`, `sound.js` (all synthesised), `input.js`, `data.js`.
- `data/`: generated. `street.bin` geometry with baked light, the people and their movement; `lm*`/`ld*` lightmaps and light direction; `*.tex` textures (KTX2).
  `_hd` files are fetched after the street is on screen and skipped on LOW.
- `make/`: what generates `data/`. `make/tests/`: the test page driver and the scripted runs.
- `CREDITS.md` sources and licences; `LICENSES.txt` the licence texts that have to travel with the code.

## Rebuilding

Paths are written into the scripts: the repo at `/home/claude/uncle-turbo`, working files at `/home/claude/scratch/opus`. Elsewhere, change both with `sed` first.

1. **Tools and sources**: `bash make/setup.sh` (Python 3.13, Node 22, the `fonts-noto-cjk` package). It copies the scripts to the working folder and downloads the
   sources, about 700 MB, at pinned versions. They are not in the repo because of their size (166 MB of textures and models, 100 MB of character data); all are public.
2. **Code only** (a change in `src/`): `bash make/esb.sh`. Needs `setup.sh` once, for esbuild and three.js. This is all most changes need.
3. **Everything**: `bash make/build_all.sh`, about two and a half hours on two cores, most of it the light bake. It can be stopped and started. To redo one
   part delete its mark in `tex/marks/` and those after it. The working copy of the scripts is what runs, so copy changes back here.
   - Texture change: `node tex.mjs <set>`, then `esb.sh`. A person: `people2.py <name>`, `export.py`, `pack.mjs`, `tex.mjs people people_hd`, `esb.sh`.
   - Anything that moves walls, signs or lights needs the bake again: delete the marks from `scene` on. The bake keys its saved parts by sample count, so also
     delete `tex/done_*`, `tex/lm_*` and `tex/dir_*`, or it will reuse the old light.
   - Order matters: `hero.py` and `export.py` read `scene.pkl` from `bake.py ... geo`; new sign faces (`signs.py`) move every sign's texture place, so export again.
   - `make/build_all.sh` puts the steps in the order they were run by hand; it has not itself been run end to end.

What each script makes: `layers.py` wall textures, `panels*.py` shop displays, `signs.py` signs, `props.py` small props, `geo.py` the mesh builder, `shops.py` shophouses,
`street.py` road, carts, gate, skyline, `vehicles.py`, `place.py` who and what stands where, `people_defs.py` the cast, `people2.py` bodies with bones, `clips.py` movement,
`somchai.py`, `hero.py` light on vehicles, `bake.py`/`lmtex.py` the street's light, `export*.py` and `pack.mjs` -> `street.bin`, `tex.mjs` -> `*.tex`.

Only in the working folder, and lost with it: baked light and other intermediates. All can be made again; nothing hand-made is missing from the repo.

## Testing

`node serve.mjs` (port 8899), then `node lab.mjs` keeps a page open in headless Chrome; `bash lab.sh < script.js` runs a script in it (`L` has helpers) and saves its pictures.
`t_stuck.js` drives into every pole, cart and car from eight sides, `hits.sh bike,taxi` gives speeds before and after, `t_moving.js` moving traffic, `t_escape.js` reversing out,
`t_people.js` that nobody is ever inside the tuk-tuk, `t_flicker.js` shimmer, `ui4.mjs` touch controls and layout, `v1boot.mjs` that v1.0 still starts, `shots.js` views (define WHICH, GS, GL first, as its callers did). Without a graphics chip a HIGH frame takes seconds.

## Adding to it

A new obstacle needs a weight: loose things are listed in `LOOSE` in `world.js`; a moving vehicle is an entry in `things.movers` with a mass and a footprint (see `traffic.js`).
Vehicles, people, collisions and spray all work in road coordinates, so another street is another `road.js` curve, another `street.py` and another pack.

## Known weak spots

- Driving straight at some poles or a wall with only the gas held, it can take up to about six seconds to work itself free; reversing always gets out.
- In a packed crowd against a wall people are moved clear by up to 60 cm in one frame, which shows as a jump.
- Movement on the pavement is simple: people leap, shake a fist, walk home in a straight line. Their faces do not move, and there are 18 bodies for 160 people.
- Mirrors in the gold shops show a blurred street (a cube reflection), not the shop. The taxi's bodywork is plain and its driver is one of the cooks.
- One taxi and one motorbike drive; the rest are parked. No bus exists yet, though the weights allow for one.
- Skyline towers are simple boxes with lit windows. Shop names still repeat a few times along the street.
- `lab.mjs` tests use software rendering, so speed can only be judged on a real phone (85 to 90 fps on a 90 Hz Android at HIGH, 24 December 2026).
