# Credits

## Art assets

Everything you see in the game is generated in the browser at load time by the code in `src/`:
all textures are painted with canvas 2D (`textures.js`, `vehtex.js`, `chartex.js`, `shoptex.js`) and
all models are built from code (`kit.js`, `human.js`, `somchai.js`, `tuktuk.js`, `vehicles.js`, `city.js`).

**No third-party models, textures, images or audio are used.** (Stage 0.7 considered a CC0 / MIT rigged
human glTF for the pedestrians; the procedural figures in `human.js` were used instead, so there is
nothing to attribute.)

## Libraries and fonts (loaded from CDNs, not copied into this repo)

| What | Used for | Licence |
| --- | --- | --- |
| [three.js](https://github.com/mrdoob/three.js) 0.170.0 | rendering | MIT |
| [Rapier](https://github.com/dimforge/rapier.js) 0.14.0 (`@dimforge/rapier3d-compat`) | physics (stage 1) | Apache-2.0 |
| [Kanit](https://fonts.google.com/specimen/Kanit) | Thai / Latin sign and HUD text | SIL Open Font License 1.1 |
| [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC) | Chinese sign text | SIL Open Font License 1.1 |
| [Bungee](https://fonts.google.com/specimen/Bungee) | title lettering | SIL Open Font License 1.1 |

If a third-party asset is ever added, record its source URL, author and licence here before it is committed.
