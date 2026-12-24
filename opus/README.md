# Uncle Turbo 2.0: Yaowarat after rain

About 170 m of Yaowarat Road at night, just after rain, built from scratch by Claude Opus 5.6. It began as a comparison slice and is
becoming version 2.0 of the game. It shares no code or art with v1.0 in the folder above.

- `index.html`, `app.js`: the page (`app.js` is bundled from `src/` with esbuild).
- `data/`: packed geometry with baked light (`street.bin`), lightmaps (`lm*`, `ld*`), textures (`*.tex`, KTX2 inside).
  The `_hd` files are fetched after the street is on screen and are skipped on the LOW setting.
- `make/`: the Python and Node scripts that model, light and pack everything (Blender's `bpy`, Cycles). They expect the
  source assets listed in `CREDITS.md` in a scratch folder, so they are here for reference rather than for one-click rebuilding.

What does what in `src/`: `drive.js` the tuk-tuk (path, drift, two wheels, springs), `things.js` everything it can hit, by weight,
`traffic.js` the taxi and the motorbike, `people.js` everyone with bones and what they do, `fx.js` spray, sparks, tyre tracks and soft
shadows, `road.js` the street's coordinates, `world.js` the baked street, `dyn.js` the vehicles, `shaders.js`, `post.js`, `sound.js`, `input.js`.

A new kind of obstacle needs a weight: loose things are listed in `LOOSE` in `world.js`; a moving vehicle is an entry in `things.movers`
with a mass and a footprint (see `traffic.js`), so heavier traffic such as a bus only has to say how much it weighs.

Controls: the left thumb steers. On the right, GAS with DRIFT above it and BRAKE (also reverse) to the left; one thumb can slide between them, and
DRIFT keeps the gas on. Keyboard: arrows or WASD, Space to drift (hold the gas key as well), C centres the view, H hides the controls.

Address options: `?q=high|medium|low` forces a quality, `?nohd` skips the finer textures.
