# ลุงเทอร์โบ · Uncle Turbo

Neon tuk-tuk racing through real Bangkok streets at night, starring Somchai, a 50-year-old Chinatown uncle.
Built with Three.js + Rapier, played in the browser (phone landscape + gamepad), deployed to GitHub Pages on every push to `main`.

## Status

**Stage 0.5 · detail pass** — 200 m of Yaowarat Road at night with simple arcade steering (no physics yet).
Hold the left / right half of the screen to steer (or arrow keys / WASD).

Quality button (top-right) cycles **Ultra → High → Low**. Ultra is the default; if the frame rate stays
under ~50 fps for 3 s the game steps down one tier by itself. Add `?q=ultra`, `?q=high` or `?q=low` to the
URL to force a tier and switch the auto step-down off.

- Ultra / High: PBR city sheen (normal + roughness maps), real planar reflections on the wet road, bloom.
- Low: unlit city, sprite "reflections", no post-processing.

No build step: plain ES modules in `src/`, Three.js r170 from jsDelivr via an import map. Everything
(textures included) is generated in code at load time. To run locally, serve the folder with any static
server, e.g. `npx serve .`
