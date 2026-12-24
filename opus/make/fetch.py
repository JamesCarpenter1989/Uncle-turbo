import subprocess,os,glob
R='/home/claude/scratch/opus/dl/ph/'; A='/home/claude/scratch/opus/dl/acg/'
def find(name):
    for r in sorted(glob.glob(R+'*'))+sorted(glob.glob(A+'*')):
        o=subprocess.run(['git','-C',r,'ls-tree','--name-only','HEAD'],capture_output=True,text=True).stdout.split('\n')
        if name in o: return r
def get(name,res='1k'):
    r=find(name); assert r,name
    ls=subprocess.run(['git','-C',r,'ls-tree','-r','--name-only','HEAD',name+'/'],capture_output=True,text=True).stdout.split('\n')
    if '/acg/' in r or 'ambientcg' in r: want=[x for x in ls if '/'+res.upper()+'-JPG/' in x and x.endswith('.jpg')] or [x for x in ls if '/'+res.upper()+'-PNG/' in x and x.endswith('.png')]
    else: want=[x for x in ls if f'/{res}/' in x and not any(k in x for k in('nor_dx','_disp_','_spec_','.exr'))]
    subprocess.run(['git','-C',r,'checkout','HEAD','--']+want,capture_output=True)
    print(name,os.path.basename(r),[os.path.basename(w) for w in want]); return r+'/'+name
T='asphalt_04 asphalt_02 concrete_pavers_02 floor_pavement concrete_floor_worn_001 painted_plaster_wall dirty_concrete worn_mossy_plasterwall concrete_wall_008 rounded_square_tiled_wall long_white_tiles painted_metal_shutter rusty_metal_shutter corrugated_iron blue_metal_plate dark_wood dark_paneled_wood granite_tile marble_01 rough_linen clay_roof_tiles_02 fabric_leather_02 Facade018B Facade025B Facade017 interior_tiles ManholeCover004 Leaking007 RoadLines001 cotton_jersey denim_fabric rusty_metal_04'.split()
M='plastic_monobloc_chair_01 folding_wooden_stool metal_stool_02 exterior_aircon_unit power_box_01 utility_box_01 security_camera_01 WetFloorSign_01 covered_car small_lpg_tank plastic_crate_02 plastic_crate_03 cardboard_box_01 trashbag metal_trash_can brass_pot_01 pot_enamel_01 bananas food_lychee_01 food_pomegranate_01 food_pears_asian_01 food_lime_01 planter_box_01 anthurium_botany_01 hand_truck old_tyre rusted_wheel_rim_01 wooden_bowl_02 wicker_basket_01 modular_electric_cables modular_electricity_poles modular_pipes_plastic_01 water_manhole_cover fire_hydrant rollershutter_door rollershutter_window_01 CashRegister_01 chinese_stool chinese_tea_table steel_frame_shelves_01 tea_set_01 antique_ceramic_vase_01 ceramic_vase_01 brass_vase_01 mounted_fluorescent_lights plastic_bottle_gallon trashbag wine_bottles_01'.split()
if __name__=='__main__':
    for t in T+M: get(t)
