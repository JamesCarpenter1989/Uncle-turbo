# ลุงเทอร์โบ · Uncle Turbo

Neon tuk-tuk racing through real Bangkok streets at night, starring Somchai, a 50-year-old Chinatown uncle.
Built with Three.js + Rapier, played in the browser (phone landscape + gamepad), deployed to GitHub Pages on every push to `main`.

## Status

**Stage 0.7 · realism pass** — 200 m of Yaowarat Road at night with simple arcade steering (no physics yet).
Hold the left / right half of the screen to steer (or arrow keys / WASD).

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

No build step: plain ES modules in `src/`, Three.js r170 from jsDelivr via an import map. Everything
(textures included) is generated in code at load time. To run locally, serve the folder with any static
server, e.g. `npx serve .`
