#!/bin/bash
# Fetches everything the build needs into $R (about 700 MB). Safe to run again; what is there is kept.
# The scripts have this path written into them. For another place: sed -i 's#/home/claude/scratch/opus#/your/path#g' make/*.* make/tests/*  (and /home/claude/uncle-turbo likewise)
set -e; R=${R:-/home/claude/scratch/opus}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p $R/{build,dl/ph,dl/acg,npm,rig,rigs,people/out,tex/w,tex/p,tex/h,raw,shots}
cp $HERE/*.{py,mjs,sh} $R/build/; cp $HERE/tests/* $R/rig/; cp $HERE/ref.json $R/rigs/; cp $HERE/package.json $R/npm/
pip install -q bpy==5.3.1 numpy scipy opencv-python-headless pillow pyoidn==2.5.1.0
(cd $R/npm && npm install --silent --no-audit --no-fund)
# the character data (MakeHuman, CC0); ARA3D_DATA points at it when people_export.py and somchai.py run
[ -d $R/dl/ara/package ] || { mkdir -p $R/dl/ara; (cd $R/dl/ara && npm pack --silent ara3d-data@1.4.0 && tar xzf ara3d-data-1.4.0.tgz && rm ara3d-data-1.4.0.tgz); }
# textures and models: CC0 copies on GitHub, at the commits this street was made from; only the 1k files of the named assets are downloaded
get(){ d=$R/dl/$1; r=$2; c=$3; shift 3; git -C $d rev-parse -q --verify HEAD >/dev/null 2>&1 || { rm -rf $d; mkdir -p $d; git -C $d init -q; git -C $d remote add origin https://github.com/zuujis-cc0/$r; git -C $d config remote.origin.promisor true; git -C $d config remote.origin.partialclonefilter blob:none; git -C $d fetch -q --depth 1 --filter=blob:none origin $c; git -C $d update-ref HEAD $c; }
 for a in "$@"; do [ -d $d/$a ] && continue; git -C $d ls-tree -r --name-only HEAD $a/ | grep -E '/1k/|/1K-JPG/' | grep -vE 'nor_dx|_disp_|_spec_|\.exr$' | xargs -d '\n' git -C $d checkout -q HEAD --; echo "$a"; done; }
get acg/facade ambientcg-materials-facade 3379c73c79c241d52e3a25355356186125d53acc Facade018B Facade017
get acg/facade-2 ambientcg-materials-facade-2 978d1cb67eec327f9452531197acd0bba599a80a Facade025B
get ph/polyhaven-models-containers-and-storage polyhaven-models-containers-and-storage d89e0a55fbf5f46f4991ac72221ac9cef963e1aa cardboard_box_01 metal_trash_can planter_box_01 plastic_crate_02 small_lpg_tank trashbag wicker_basket_01
get ph/polyhaven-models-decor-and-art polyhaven-models-decor-and-art 3f9d80e2759c8f0940d39aef55d6408c13c379e7 antique_ceramic_vase_01 brass_vase_01
get ph/polyhaven-models-electronics-and-appliances polyhaven-models-electronics-and-appliances 95bfc12e621076280c23c01a852cec6b6af43b9e CashRegister_01
get ph/polyhaven-models-food-and-kitchen polyhaven-models-food-and-kitchen 33cd0a1a44cb29ec77ebee0b752dbea59383dbcc bananas brass_pot_01 food_lime_01 food_lychee_01 food_pears_asian_01 food_pomegranate_01 pot_enamel_01 tea_set_01 wooden_bowl_02
get ph/polyhaven-models-furniture polyhaven-models-furniture fd6b632966e74fc85721a912077fdd70d070fc04 chinese_stool chinese_tea_table folding_wooden_stool hand_truck metal_stool_02 plastic_monobloc_chair_01
get ph/polyhaven-models-industrial-and-infrastructure polyhaven-models-industrial-and-infrastructure 776f9d5712af8b4dd8244cf9b6006f5d42157de8 exterior_aircon_unit power_box_01 utility_box_01 water_manhole_cover
get ph/polyhaven-models-lighting polyhaven-models-lighting 716e50ce0bccf3f965b20b50873c5704b70fde30 mounted_fluorescent_lights
get ph/polyhaven-models-nature polyhaven-models-nature 5ee24cbc9ecffd4b83c6ef56191fc839acadd397 anthurium_botany_01
get ph/polyhaven-models-vehicles-and-transport polyhaven-models-vehicles-and-transport 9ba3ecc2d25c0c5129c88264a329eb88f70b51f8 covered_car old_tyre
get ph/polyhaven-textures-asphalt-and-bitumen polyhaven-textures-asphalt-and-bitumen a6078abb83dd42a754203a3df95007e2735b0159 asphalt_04
get ph/polyhaven-textures-brick-and-block-2 polyhaven-textures-brick-and-block-2 013b5fb83ffbd348e47fc11a0f5b272fee5a1bf8 concrete_pavers_02 floor_pavement
get ph/polyhaven-textures-ceramic polyhaven-textures-ceramic 382076081c566400f685327f9fe92f6f1b09d0d8 rounded_square_tiled_wall long_white_tiles clay_roof_tiles_02 interior_tiles
get ph/polyhaven-textures-concrete polyhaven-textures-concrete aec5170acc4bcfe672a09f5103e2bb5f016db73d concrete_floor_worn_001 concrete_wall_008
get ph/polyhaven-textures-concrete-2 polyhaven-textures-concrete-2 649af73ea794f276f17806c7ba4a4cd8b3021fe4 painted_plaster_wall dirty_concrete
get ph/polyhaven-textures-concrete-4 polyhaven-textures-concrete-4 bfedef595de644de81de892daff3e88fbebccb16 worn_mossy_plasterwall
get ph/polyhaven-textures-metal polyhaven-textures-metal 71e052980d6e7ef1adf83dadd58d993af5f93192 painted_metal_shutter rusty_metal_shutter corrugated_iron rusty_metal_04
get ph/polyhaven-textures-stone polyhaven-textures-stone 23c97006b0473a12d97188c5d9b05d098819091c granite_tile
get ph/polyhaven-textures-stone-2 polyhaven-textures-stone-2 58b6d0dc907e4e5f137801a59c2a12709a56b99d marble_01
get ph/polyhaven-textures-textiles-and-leather polyhaven-textures-textiles-and-leather 2dd8f809852102bc16d85956adedb52b5bf7c4b7 fabric_leather_02 denim_fabric cotton_jersey
get ph/polyhaven-textures-textiles-and-leather-2 polyhaven-textures-textiles-and-leather-2 027e0b7af6b56f78c4516e8b707412aecb42b146 rough_linen
get ph/polyhaven-textures-wood polyhaven-textures-wood f05c7edfe1f7c7a88ede052ad82093f87498b760 dark_wood dark_paneled_wood
# fonts for the signs, all SIL OFL 1.1; Noto Serif CJK comes from the system package fonts-noto-cjk
F=$R/dl/gf; git -C $F rev-parse -q --verify HEAD >/dev/null 2>&1 || { rm -rf $F; mkdir -p $F; git -C $F init -q; git -C $F remote add origin https://github.com/google/fonts; git -C $F config remote.origin.promisor true; git -C $F config remote.origin.partialclonefilter blob:none; git -C $F fetch -q --depth 1 --filter=blob:none origin ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9; git -C $F update-ref HEAD FETCH_HEAD; for n in yujiboku delagothicone lxgwwenkaitc kanit chonburi mitr sriracha pattaya; do git -C $F checkout -q HEAD -- ofl/$n; done; }
[ -f /usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc ] || echo "MISSING: apt install fonts-noto-cjk"
echo "ready in $R"
