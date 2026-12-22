# ลุงเทอร์โบ · Uncle Turbo

Neon tuk-tuk racing through real Bangkok streets at night, starring Somchai, a 50-year-old Chinatown uncle.
Built with Three.js + Rapier, played in the browser (phone landscape + gamepad), deployed to GitHub Pages on every push to `main`.

## Status

**Stage 0 · look test** — 200 m of Yaowarat Road at night with simple arcade steering (no physics yet).
Hold the left / right half of the screen to steer (or arrow keys / WASD). Quality toggle top-right.

No build step: plain ES modules in `src/`, Three.js r170 from jsDelivr via an import map. Everything
(textures included) is generated in code at load time. To run locally, serve the folder with any static
server, e.g. `npx serve .`
