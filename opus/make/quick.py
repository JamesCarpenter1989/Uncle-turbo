import bpy, sys, math, mathutils
from mathutils import Vector
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def setup(samples=32,res=(900,900)):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True
    s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=0.05
    s.render.resolution_x,s.render.resolution_y=res; s.render.threads_mode='FIXED'; s.render.threads=2
    s.view_settings.view_transform='AgX'; s.cycles.max_bounces=5
    return s
def cam(pos,look,lens=50):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o)
    o.location=pos; o.rotation_euler=(Vector(look)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o; return o
def area(pos,look,size,power,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o)
    o.location=pos; o.rotation_euler=(Vector(look)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); return o
def world(c,s=1):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*c,1); w.node_tree.nodes['Background'].inputs[1].default_value=s
def studio():
    world((.35,.38,.45),.5); area((-3,-4,4),(0,0,1),2,250,(1,.9,.8)); area((4,-1,2.5),(0,0,1),1.5,200,(.6,.8,1)); area((0,4,3),(0,0,1.2),1.5,200,(1,.5,.8))
def shot(path): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
