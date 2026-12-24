# Credits: the Opus slice

Everything in `opus/` was made for this page or comes from the sources below. Every licence here allows
redistribution in a public repository. Each licence file was read, for every repository an asset came from (24 December 2026): the 21 Poly Haven
and 2 ambientCG copies each carry the full CC0 1.0 text; `ara3d-data`'s `assets/LICENSE.txt` names the MakeHuman authors and CC0 1.0, and says exported
characters may be used without attribution; `ara3d` is MIT (LICENSE in [its repository](https://github.com/olatunde85/3d-gen)); each font carries the OFL 1.1. No brand names, logos or
real people's likenesses are used: all shop names, signs and number plates are made up.

## Assets

| What | Used for | Source | Licence |
| --- | --- | --- | --- |
| MakeHuman base body, skins, hair, clothes, shoes (Data Collection AB, Joel Palmius, Jonas Hauquier; hair and dress packs by Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski) | Somchai and everyone in the street | [`ara3d-data`](https://www.npmjs.com/package/ara3d-data) on npm, from [MakeHuman](http://www.makehumancommunity.org) | CC0 1.0 |
| Procedural garments, chains, sunglasses, helmet and rig | the same people | [`ara3d`](https://www.npmjs.com/package/ara3d) 0.34.0 | MIT |
| Poly Haven textures (listed below) | walls, road, pavement, shutters, wood, cloth | [Poly Haven](https://polyhaven.com), via the [zuujis-cc0](https://github.com/zuujis-cc0) GitHub copies | CC0 1.0 |
| Poly Haven models (listed below) | props | the same | CC0 1.0 |
| ambientCG Facade017, Facade018B, Facade025B | lit windows of the skyline | [ambientCG](https://ambientcg.com), via the same GitHub copies | CC0 1.0 |

Poly Haven textures: asphalt_04, concrete_pavers_02, floor_pavement, concrete_floor_worn_001, painted_plaster_wall,
worn_mossy_plasterwall, dirty_concrete, concrete_wall_008, rounded_square_tiled_wall, long_white_tiles,
painted_metal_shutter, rusty_metal_shutter, corrugated_iron, rusty_metal_04, dark_wood, dark_paneled_wood,
granite_tile, marble_01, rough_linen, clay_roof_tiles_02, fabric_leather_02, interior_tiles, denim_fabric, cotton_jersey.

Poly Haven models: plastic_monobloc_chair_01, folding_wooden_stool, exterior_aircon_unit, power_box_01, utility_box_01,
covered_car, small_lpg_tank, plastic_crate_02, cardboard_box_01, trashbag, metal_trash_can, brass_pot_01, pot_enamel_01,
bananas, food_lychee_01, food_pomegranate_01, food_lime_01, planter_box_01, anthurium_botany_01, hand_truck,
food_pears_asian_01, metal_stool_02, chinese_stool, chinese_tea_table, old_tyre, mounted_fluorescent_lights, wooden_bowl_02, wicker_basket_01, tea_set_01, antique_ceramic_vase_01, brass_vase_01, CashRegister_01, water_manhole_cover.

The MakeHuman tees had a printed MakeHuman badge, which was painted out. Only poses written by the ara3d
authors or for this page are used (none of the CMU motion capture that ara3d also carries). Sampled from ara3d: talk, talk with gestures, phone call,
texting, take a picture, look around, laugh, lean on wall, stumble, side dodges, ride motorcycle. This page's own: walk, stroll, sit, eat, cook, clerk, leap, fist, stand.

## Lettering (drawn into textures; no font files are shipped)

Yuji Boku, Dela Gothic One, LXGW WenKai TC, Kanit, Noto Serif CJK (sign lettering): SIL Open Font License 1.1, from
[google/fonts](https://github.com/google/fonts).

Licence texts of everything below and of ara3d: `LICENSES.txt`.

## Libraries in `app.js`

| What | Licence |
| --- | --- |
| [three.js](https://github.com/mrdoob/three.js) 0.184 | MIT |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) decoder | MIT |
| [Basis Universal](https://github.com/BinomialLLC/basis_universal) transcoder (`data/basis_transcoder.*`) | Apache-2.0 |
| zstddec, ktx-parse (bundled with three.js's KTX2 loader) | MIT |

## Tools used to make it

Blender 5.3 as the Python module `bpy` (Cycles, for the baked light), Intel Open Image Denoise, ktx2-encoder,
esbuild, sharp, playwright-core, NumPy, SciPy, OpenCV and Pillow. None of their code is shipped.

## Made for this page

The shophouses, gate, signs, stalls, poles, cables, lanterns, the Neon Tiger, the taxi, the motorbike, Somchai's tattoos
and amulet chain layout, the gold, tray, herb, pharmacy and corner-shop displays (every product name on them is invented), all light, shaders, sound and driving. The scripts are in `opus/make/`.
