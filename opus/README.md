# Uncle Turbo: the Opus slice

One short stretch of Yaowarat Road at night, just after rain, built from scratch by Claude Opus 5.6 as a
comparison with v1.0 (Claude Fable). It shares no code or art with the game in the folder above.

- `index.html`, `app.js`: the page (`app.js` is bundled from `src/` with esbuild).
- `data/`: packed geometry with baked light (`street.bin`), lightmaps (`lm*`, `ld*`), textures (`*.tex`, KTX2 inside).
  The `_hd` files are fetched after the street is on screen and are skipped on the LOW setting.
- `make/`: the Python and Node scripts that model, light and pack everything (Blender's `bpy`, Cycles). They expect the
  source assets listed in `CREDITS.md` in a scratch folder, so they are here for reference rather than for one-click rebuilding.

Address options: `?q=high|medium|low` forces a quality, `?nohd` skips the finer textures.
