"""Build Blender meshes from a Geo and render it with Cycles (also the scene the light is baked in)."""
from quick import *; import numpy as np, os, json
from layers import L
T='/home/claude/scratch/opus/tex/'
_avg={}
def avg(kind,i):
    if (kind,i) not in _avg:
        from PIL import Image; p=f'{T}{kind}/{i:02d}_a.png'; a=np.asarray(Image.open(p).convert('RGB').resize((64,64),Image.BOX),np.float32)/255; _avg[(kind,i)]=(a**2.2).mean((0,1))
    return _avg[(kind,i)]
def material(name,kind,layer,tex=True,strength=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; m.cycles.emission_sampling='AUTO' if kind=='s' else 'NONE'; t=m.node_tree; n=t.nodes; b=n['Principled BSDF']; at=n.new('ShaderNodeAttribute'); at.attribute_name='tint'; em=n.new('ShaderNodeAttribute'); em.attribute_name='em'; rk=n.new('ShaderNodeAttribute'); rk.attribute_name='rk'
    uv=n.new('ShaderNodeUVMap'); uv.uv_map='UV'; im=n.new('ShaderNodeTexImage'); p={'w':f'{T}w/{layer:02d}_a.png','p':f'{T}p/{layer:02d}_a.png','h':f'{T}h/{layer:02d}_a.png','s':f'{T}sign{layer}.png'}[kind]; im.image=bpy.data.images.load(p,check_existing=True); t.links.new(uv.outputs[0],im.inputs[0])
    if kind=='s':
        e=n.new('ShaderNodeEmission'); t.links.new(im.outputs[0],e.inputs[0]); t.links.new(em.outputs['Fac'],e.inputs[1]); t.links.new(e.outputs[0],n['Material Output'].inputs[0]); return m
    mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; t.links.new(im.outputs[0],mx.inputs[6]); t.links.new(at.outputs[0],mx.inputs[7]); t.links.new(mx.outputs[2],b.inputs['Base Color']); t.links.new(mx.outputs[2],b.inputs['Emission Color']); t.links.new(em.outputs['Fac'],b.inputs['Emission Strength'])
    s=n.new('ShaderNodeSeparateColor'); t.links.new(rk.outputs[0],s.inputs[0]); nt=n.new('ShaderNodeTexImage'); nt.image=bpy.data.images.load(p.replace('_a','_n'),check_existing=True); nt.image.colorspace_settings.name='Non-Color'; t.links.new(uv.outputs[0],nt.inputs[0]); s2=n.new('ShaderNodeSeparateColor'); t.links.new(nt.outputs[0],s2.inputs[0])
    rm=n.new('ShaderNodeMath'); rm.operation='MULTIPLY'; rm2=n.new('ShaderNodeMath'); rm2.operation='MULTIPLY'; rm2.inputs[1].default_value=2; t.links.new(s2.outputs[2],rm.inputs[0]); t.links.new(s.outputs[0],rm.inputs[1]); t.links.new(rm.outputs[0],rm2.inputs[0]); t.links.new(rm2.outputs[0],b.inputs['Roughness']); t.links.new(s.outputs[1],b.inputs['Metallic'])
    return m
def mesh(name,o,flip,kind,tex=True,uv2=None):
    P,F=o['P'],o['F']; me=bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.astype(np.float32).ravel()); nl=len(F)*3; me.loops.add(nl); me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,nl,3,dtype=np.int32)); 
    lay=o['L'][F[:,0]]; ul=np.unique(lay); rm={int(l):i for i,l in enumerate(ul)}; me.polygons.foreach_set('material_index',np.array([rm[int(l)] for l in lay],np.int32)); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    uv=o['UV'].copy(); 
    if flip: uv[:,1]=1-uv[:,1]   # image rows run down; blender's v runs up
    l=me.uv_layers.new(name='UV'); l.data.foreach_set('uv',uv[F.ravel()].astype(np.float32).ravel())
    if uv2 is not None: l=me.uv_layers.new(name='LM'); l.data.foreach_set('uv',uv2[F.ravel()].astype(np.float32).ravel())
    for nm,v in(('tint',o['T']),('rk',np.stack([o['R'],o['K'],0*o['R']],1))): a=me.color_attributes.new(nm,'FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.concatenate([v,np.ones((len(P),1))],1).astype(np.float32).ravel())
    a=me.attributes.new('em','FLOAT','POINT'); a.data.foreach_set('value',o['E'].astype(np.float32))
    for i in ul: me.materials.append(material(f'{name}{i}',kind,int(i)))
    me.validate(); me.update(); me.normals_split_custom_set_from_vertices(o['N'].astype(np.float32)); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob); return ob
def cables(o):
    m=bpy.data.materials.new('cable'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.02,.02,.02,1)
    P=o['P']+np.cross(o['X'][:,:3],(0,1,.3))*o['X'][:,3:4]; me=bpy.data.meshes.new('c'); me.from_pydata(P.tolist(),[],o['F'].tolist()); me.materials.append(m); ob=bpy.data.objects.new('c',me); bpy.context.collection.objects.link(ob); return ob
def glass(o):
    m=bpy.data.materials.new('glass'); m.use_nodes=True; t=m.node_tree; n=t.nodes; g=n.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.02; tr=n.new('ShaderNodeBsdfTransparent'); mx=n.new('ShaderNodeMixShader'); f=n.new('ShaderNodeLayerWeight'); f.inputs[0].default_value=.15; t.links.new(f.outputs[0],mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(g.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],n['Material Output'].inputs[0])
    me=bpy.data.meshes.new('g'); me.from_pydata(o['P'].tolist(),[],o['F'].tolist()); me.materials.append(m); ob=bpy.data.objects.new('glass',me); bpy.context.collection.objects.link(ob); return ob
def lights(g):
    for q in g.lights:
        l=bpy.data.lights.new('l',q['kind']); l.energy=q['power']; l.color=q['color']; o=bpy.data.objects.new('l',l); o.location=q['p']; d=Vector(q['dir'])
        if q['kind']=='AREA': 
            l.shape='RECTANGLE'; l.size=q['size']; l.size_y=q['size2'] or q['size']; z=-d.normalized(); x=Vector(q['x']); x=(x-z*x.dot(z)).normalized(); y=z.cross(x); o.rotation_euler=mathutils.Matrix((x,y,z)).transposed().to_euler()
        else: 
            l.shadow_soft_size=q['size']; o.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
            if q['kind']=='SPOT': l.spot_size=q['size2'] or 1.5; l.spot_blend=.6
        o.visible_camera=False; bpy.context.collection.objects.link(o)
def scene(g,uv2=None):
    reset(); out={}
    for k,kind in(('w','w'),('v','w'),('p','p'),('s','s'),('d','w'),('h','h')):
        if k in g.G: o=g.merged(k); out[k]=mesh(k,o,k in('s','p','h'),kind,uv2=uv2 if k=='w' else None)
    if 'c' in g.G: out['c']=cables(g.merged('c'))
    if 'g' in g.G: out['g']=glass(g.merged('g'))
    lights(g); return out
def preview(g,views,samples=40,exposure=0,wcol=(.010,.012,.022)):
    scene(g); world(wcol,1); s=setup(samples); s.view_settings.exposure=exposure; s.cycles.sample_clamp_indirect=6
    for p,l,lens,res,n in views:
        s.render.resolution_x,s.render.resolution_y=res; cam(p,l,lens); shot(f'/home/claude/scratch/opus/shots/{n}.png'); print('rendered',n,flush=True)
