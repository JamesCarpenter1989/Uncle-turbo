"""People: pose, thin out, give each a single 1024 atlas (skin, clothes, hair), save arrays.   python3 people.py [names]"""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from quick import *; from people_defs import *; import numpy as np, pickle, os, math, cv2
from PIL import Image
from mathutils import Matrix
O='/home/claude/scratch/opus/people/'; T='/home/claude/scratch/opus/tex/'
def rot(arm,b,axis,deg):
    pb=arm.pose.bones[b]; h=pb.matrix.translation.copy(); R=Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,axis)@Matrix.Translation(-h); pb.matrix=R@pb.matrix; bpy.context.view_layer.update()
def L(arm,b,ax,d,mirror=True):
    """rotate the left bone, and the right one mirrored in x"""
    ax=Vector(ax); rot(arm,'Left'+b,ax,d)
    if mirror: rot(arm,'Right'+b,Vector((ax.x,-ax.y,-ax.z)),d)
X,Y,Z=(1,0,0),(0,1,0),(0,0,1)
def fingers(arm,side,curl,thumb=20):
    f=arm.pose.bones[side+'Hand']; 
    for n in('Index','Middle','Ring','Pinky'):
        for k,c in((1,curl),(2,curl*1.15),(3,curl*.8)):
            b=side+'Hand'+n+str(k); pb=arm.pose.bones[b]
            # curl about the bone's own side axis: found from the hand frame (palm normal x finger direction)
            d=(pb.tail-pb.head).normalized(); th=arm.pose.bones[side+'HandThumb1']; ix=arm.pose.bones[side+'HandIndex1'].head; pk=arm.pose.bones[side+'HandPinky1'].head; ax=(ix-pk).normalized()
            if side=='Right': ax=-ax
            rot(arm,b,ax,c if side=='Left' else c)
def pose(arm,name,ph=0.):
    sgn=1
    if name=='idle': L(arm,'Arm',Y,34); L(arm,'ForeArm',X,-14); rot(arm,'Spine',X,2); fingers(arm,'Left',18); fingers(arm,'Right',18)
    if name in('sit','sit_eat'):
        L(arm,'UpLeg',X,-84); L(arm,'Leg',X,84); L(arm,'UpLeg',Z,-3); rot(arm,'Spine',X,9); rot(arm,'Spine1',X,6); rot(arm,'Head',X,8); L(arm,'Arm',Y,36)
        if name=='sit': L(arm,'Arm',X,-4); L(arm,'ForeArm',X,-44); L(arm,'ForeArm',Z,-16); fingers(arm,'Left',30); fingers(arm,'Right',30)
        else: rot(arm,'LeftArm',X,-12); rot(arm,'LeftForeArm',X,-58); rot(arm,'LeftForeArm',Z,-26); rot(arm,'RightArm',X,-24); rot(arm,'RightForeArm',X,-84); rot(arm,'RightForeArm',Z,26); rot(arm,'Head',X,8); fingers(arm,'Left',30); fingers(arm,'Right',42)
    if name=='cook': L(arm,'Arm',Y,34); L(arm,'Arm',X,-8); L(arm,'ForeArm',X,-50); L(arm,'ForeArm',Z,-14); rot(arm,'Spine',X,9); rot(arm,'Head',X,16); rot(arm,'RightForeArm',X,-10); fingers(arm,'Left',45); fingers(arm,'Right',45)
    if name=='clerk': L(arm,'Arm',Y,36); L(arm,'Arm',X,-12); L(arm,'ForeArm',X,-62); L(arm,'ForeArm',Z,-38); rot(arm,'Head',X,6); fingers(arm,'Left',22); fingers(arm,'Right',22)
    if name=='walk':
        a=2*math.pi*ph
        for s,o in(('Left',0),('Right',math.pi)):
            t=a+o; th=-4-24*math.cos(t); kn=6+54*max(0,math.sin(t))**1.4*(1 if True else 0)+8*max(0,-math.cos(t-1.2)); rot(arm,s+'UpLeg',X,th); rot(arm,s+'Leg',X,kn); rot(arm,s+'Foot',X,-(th+kn)*.55-6*math.cos(t))
            rot(arm,s+'Arm',Y,36 if s=='Left' else -36); rot(arm,s+'Arm',X,19*math.cos(t)); rot(arm,s+'ForeArm',X,-16-12*max(0,-math.cos(t))); rot(arm,s+'UpLeg',Z,-1.5 if s=='Left' else 1.5)
        rot(arm,'Hips',Z,5*math.cos(a)); rot(arm,'Spine1',Z,-9*math.cos(a)); rot(arm,'Neck',Z,4*math.cos(a)); rot(arm,'Spine',X,3); fingers(arm,'Left',20); fingers(arm,'Right',20)
def clean(im,name):
    """the stock tee has a printed badge: take it off, and dye the cloth"""
    return im
def load(name,file=None):
    reset(); bpy.ops.import_scene.gltf(filepath=file or f'{O}out/{name}.glb')
    for o in list(bpy.data.objects):
        if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
    arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; ms=[o for o in bpy.data.objects if o.type=='MESH']; return arm,ms
def badge(m,name,col):
    """repaint the tee: remove the printed badge and trim, dye the cloth (the jeans in the lower part stay)"""
    for nd in m.node_tree.nodes:
        if nd.type!='TEX_IMAGE' or not nd.image or 'casualsuit' not in nd.image.name or 'normal' in nd.image.name.lower(): continue
        im=nd.image; w,h=im.size; a=np.array(im.pixels[:],np.float32).reshape(h,w,4)[::-1].copy(); u=np.linspace(0,1,w)[None]; v=np.linspace(0,1,h)[:,None]; R=(v<.407)|((u>.72)&(v>.36))
        rgb=a[...,:3]; mx,mn=rgb.max(2),rgb.min(2); r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]; lum=rgb.mean(2)
        white=col and name=='phone_m'; good=(mx-mn<.10) if white else ((b>r*1.6)&(b>g*1.2)&(b>.38)); bad=R&~good; k=max(1,w//512); sm=lambda q,i:cv2.resize(q,(w//k,h//k),interpolation=i)
        bd=cv2.dilate(sm(bad.astype(np.uint8),cv2.INTER_NEAREST),np.ones((5,5),np.uint8)); f=cv2.inpaint((sm(np.clip(lum,0,1).astype(np.float32),cv2.INTER_AREA)*255).astype(np.uint8),bd,5,cv2.INPAINT_TELEA).astype(np.float32)/255; f=cv2.resize(f,(w,h),interpolation=cv2.INTER_LINEAR); bB=cv2.resize(bd,(w,h),interpolation=cv2.INTER_NEAREST)>0
        l=np.where(bB,f,lum); md=np.median(l[R&good]); s=np.clip(1+(l/md-1)*1.6,.35,1.7); c=np.array([int(col[i:i+2],16) for i in(1,3,5)])/255; out=np.where(R[...,None],np.clip(s[...,None]*c,0,1),rgb); a[...,:3]=out; im.pixels.foreach_set(a[::-1].astype(np.float32).ravel()); im.update()
def emit(m,mode):
    """rewire a material to emit its base colour, or its alpha"""
    t=m.node_tree; b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; s=b.inputs['Base Color' if mode=='col' else 'Alpha']; out=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]; e=t.nodes.get('EM') or t.nodes.new('ShaderNodeEmission'); e.name='EM'
    for l in list(e.inputs[0].links): t.links.remove(l)
    if s.links: t.links.new(s.links[0].from_socket,e.inputs[0])
    else: v=s.default_value; e.inputs[0].default_value=tuple(v) if mode=='col' else (v,v,v,1)
    t.links.new(e.outputs[0],out.inputs[0])
def snapshot(ms):
    dg=bpy.context.evaluated_depsgraph_get(); r=[]
    for o in ms:
        e=o.evaluated_get(dg); me=e.to_mesh(); co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); M=np.array(o.matrix_world); r.append(co.reshape(-1,3)@M[:3,:3].T+M[:3,3]); e.to_mesh_clear()
    return np.concatenate(r)
def realise(ms,name='body',hook=None):
    """freeze the pose into a plain mesh"""
    dg=bpy.context.evaluated_depsgraph_get(); nw=[]
    for o in ms:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); n=bpy.data.objects.new('b',me); n.matrix_world=o.matrix_world; bpy.context.collection.objects.link(n); nw.append(n)
    bpy.ops.object.select_all(action='DESELECT'); [n.select_set(True) for n in nw]; bpy.context.view_layer.objects.active=nw[0]; bpy.ops.object.join() if len(nw)>1 else None
    b=bpy.context.active_object
    if hook: hook(b)
    drop=[i for i,m in enumerate(b.data.materials) if any(t in m.name.lower() for t in('tongue','camera'))]
    import bmesh; bm=bmesh.new(); bm.from_mesh(b.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in drop],context='FACES'); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=2e-5); bm.to_mesh(b.data); bm.free()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return b
def attach(b,name,P):
    a=b.data.attributes.new(name,'FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',np.asarray(P,np.float32).ravel())
def fetchattr(b,name): a=b.data.attributes[name]; v=np.zeros(len(b.data.vertices)*3); a.data.foreach_get('vector',v); return v.reshape(-1,3)
def thin(b,target,headz,frames=None):
    """decimate, sparing the face and hands"""
    n=len(b.data.polygons); vg=b.vertex_groups.new(name='thin'); co=np.zeros(len(b.data.vertices)*3); b.data.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    face=(co[:,2]>headz); w=np.where(face,.25,1.0)
    mi=np.zeros(n,int); b.data.polygons.foreach_get('material_index',mi); gold=[i for i,m in enumerate(b.data.materials) if any(t in m.name.lower() for t in('chain','gold','sole','lace','horsebit','eyelash'))]; soft=[i for i,m in enumerate(b.data.materials) if any(t in m.name.lower() for t in('outfit','trouser','singlet','jean','shirt','tee','blouse','shorts','skirt','apron'))]
    vm=np.zeros(len(co),int)-1; 
    for p in b.data.polygons: vm[list(p.vertices)]=p.material_index
    w=np.where(np.isin(vm,gold),1.0,np.where(np.isin(vm,soft),.45,w*.8))
    for v in np.unique(w): vg.add(np.nonzero(w==v)[0].tolist(),float(v),'REPLACE')
    d=b.modifiers.new('d','DECIMATE'); d.ratio=min(1,target/n); d.vertex_group='thin'; d.vertex_group_factor=1.0; bpy.context.view_layer.objects.active=b; bpy.ops.object.modifier_apply(modifier='d')
def atlas(b,name,size=1024,headz=1.4,imp=None,outdir='h',margin=.004):
    """second uv set: every island scaled by how much it matters, packed; colours, alpha and normals baked across"""
    me=b.data; src=me.uv_layers[0]; src.name='SRC'; at=me.uv_layers.new(name='ATLAS'); me.uv_layers.active=at; at.active_render=False; src.active_render=True
    # scale by true size first (average_islands_scale), then boost the head
    bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active=b; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    at=me.uv_layers['ATLAS']; nl=len(me.loops); uv=np.zeros(nl*2); at.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); vi=np.zeros(nl,int); me.loops.foreach_get('vertex_index',vi); co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); mi=np.zeros(len(me.polygons),int); me.polygons.foreach_get('material_index',mi)
    names=[m.name for m in me.materials]; ls=np.zeros(len(me.polygons),int); lt=ls.copy(); me.polygons.foreach_get('loop_start',ls); me.polygons.foreach_get('loop_total',lt); lm=np.repeat(mi,lt)
    s=np.ones(nl)
    for i,m in enumerate(names):
        q=lm==i; lo=m.lower(); k=1.
        if 'eye' in lo and 'brow' not in lo and 'lash' not in lo: k=1.6
        elif 'lash' in lo or 'brow' in lo: k=2.0
        elif 'teeth' in lo or 'tongue' in lo or 'mouth' in lo or 'gum' in lo: k=.15
        elif 'hair' in lo or 'bob' in lo or 'short' in lo and 'shorts' not in lo or 'long' in lo or 'pony' in lo or 'bun' in lo: k=.8
        elif any(t in lo for t in('gold','chain','watch','ring','pearl','lens','frame')): k=.35
        elif 'skin' in lo or 'body' in lo: k=1.
        if imp: k*=imp(m)
        s[q]=k
    # faces: the head part of the skin is its own island set only if cut, so cut the uv at the neck by offsetting it
    pz=co[vi][:,2]; fz=np.repeat(np.add.reduceat(pz,ls)/lt,lt); head=(fz>headz)&np.isin(lm,[i for i,m in enumerate(names) if 'skin' in m.lower() or 'body' in m.lower()]); s[head]*=2.3; uv[head]+=(7.,0)
    uv=uv*s[:,None]+np.stack([lm*20.,0*lm],1); at.data.foreach_set('uv',uv.astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=margin,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=1; sc.cycles.use_denoising=False; sc.render.bake.margin=10; sc.render.bake.use_clear=True
    out={}
    for mode in('col','alpha','nor'):
        im=bpy.data.images.new(mode,size,size,float_buffer=(mode!='col')); 
        if mode!='col': im.colorspace_settings.name='Non-Color'
        for m in me.materials:
            t=m.node_tree; nd=t.nodes.get('BK') or t.nodes.new('ShaderNodeTexImage'); nd.name='BK'; nd.image=im; [setattr(x,'select',False) for x in t.nodes]; nd.select=True; t.nodes.active=nd
            if mode!='nor': emit(m,mode)
            else: 
                p=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; o=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]; t.links.new(p.outputs[0],o.inputs[0])
                for l in list(p.inputs['Alpha'].links): t.links.remove(l)
                p.inputs['Alpha'].default_value=1
        me.uv_layers.active=me.uv_layers['ATLAS']; me.uv_layers['SRC'].active_render=True; bpy.ops.object.bake(type='EMIT' if mode!='nor' else 'NORMAL',margin=10 if mode!='alpha' else 2)
        a=np.array(im.pixels[:],np.float32).reshape(size,size,4)[::-1]; out[mode]=a
    os.makedirs(T+outdir,exist_ok=True)
    c=np.clip(out['col'][...,:3],0,1); al=np.clip(out['alpha'][...,:1],0,1)
    Image.fromarray((np.dstack([c,al])*255+.5).astype(np.uint8)).save(f'{T}{outdir}/{name}_a.png'); n=np.clip(out['nor'][...,:3],0,1); n[...,2]=1; Image.fromarray((n*255+.5).astype(np.uint8)).save(f'{T}{outdir}/{name}_n.png')
def matprops(b):
    r=[];k=[]
    for m in b.data.materials: p=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]; r.append(p.inputs['Roughness'].default_value if not p.inputs['Roughness'].links else .6); k.append(p.inputs['Metallic'].default_value if not p.inputs['Metallic'].links else (1. if 'gold' in m.name.lower() or 'chain' in m.name.lower() else 0))
    return np.array(r),np.array(k)
def arrays(b,rk,extra=None):
    """unsplit loops into gl vertices; extra: list of per-vertex position sets that must follow (animation frames)"""
    me=b.data; me.calc_loop_triangles(); nl=len(me.loops); vi=np.zeros(nl,int); me.loops.foreach_get('vertex_index',vi); co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); nn=np.zeros(nl*3); me.corner_normals.foreach_get('vector',nn); nn=nn.reshape(-1,3); uv=np.zeros(nl*2); me.uv_layers['ATLAS'].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); uv=np.stack([uv[:,0],1-uv[:,1]],1)
    tl=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',tl); mi=np.zeros(len(me.loop_triangles),int); me.loop_triangles.foreach_get('material_index',mi); lmi=np.zeros(nl,int); lmi[tl]=np.repeat(mi,3)
    vn=np.zeros((len(co),3)); np.add.at(vn,vi,nn); vn/=np.maximum(np.linalg.norm(vn,axis=1,keepdims=True),1e-9); nn=vn[vi]
    K=np.concatenate([vi[:,None],np.round(uv*4096),lmi[:,None]],1); u,ix,iv=np.unique(K,axis=0,return_index=True,return_inverse=True); F=iv.ravel()[tl].reshape(-1,3)
    return dict(P=co[vi[ix]],N=nn[ix],UV=uv[ix],F=F,R=rk[0][lmi[ix]],K=rk[1][lmi[ix]],vi=vi[ix],mat=lmi[ix],mats=[m.name for m in me.materials])
DYE=dict(texting_m='#2d3038',diner4='#c8b27a',talk_m='#6a7a5e',walk1='#8e3b46',phone_m='#cfc8b8')
def one(p):
    name=p['name']; arm,ms=load(name); clip=p['clip']; sc=bpy.context.scene
    if clip in('cook','sit','sit_eat','clerk','walk'): arm.animation_data_clear(); pose(arm,clip,0.)
    else:
        a=arm.animation_data.action if arm.animation_data else None; f0,f1=(a.frame_range if a else (0,1)); sc.frame_set(int(f0+(f1-f0)*p['t']))
    if name in DYE:
        for o in ms: [badge(m,name,DYE[name]) for m in o.data.materials]
    bpy.context.view_layer.update(); hz=(arm.matrix_world@arm.pose.bones['Neck'].matrix).translation.z+.02
    hook=None
    if clip=='walk':
        fr=[]
        for i in range(16):
            for pb in arm.pose.bones: pb.matrix_basis=Matrix()
            bpy.context.view_layer.update(); pose(arm,'walk',i/16); q=snapshot(ms); q[:,2]-=q[:,2].min(); fr.append(q)
        hook=lambda b:[attach(b,f'f{i}',q) for i,q in enumerate(fr)]
    b=realise(ms,hook=hook); rk=matprops(b); thin(b,13000 if hook else 15000,hz)
    atlas(b,name,2048,hz,margin=.002); q=arrays(b,rk); q['name']=name; q['clip']=clip
    if hook: q['frames']=[fetchattr(b,f'f{i}')[q['vi']] for i in range(16)]
    elif clip not in('sit','sit_eat','ride_motorcycle'): q['P'][:,2]-=q['P'][:,2].min()
    if not hook:
        b.vertex_groups.clear(); d=b.modifiers.new('lo','DECIMATE'); d.ratio=3000/len(b.data.polygons); bpy.context.view_layer.objects.active=b; bpy.ops.object.modifier_apply(modifier='lo'); l=arrays(b,rk); l['P'][:,2]-=0 if clip in('sit','sit_eat','ride_motorcycle') else l['P'][:,2].min(); q['lo']=l
    pickle.dump(q,open(f'{O}{name}.pkl','wb')); print(name,len(q['P']),len(q['F']),q['mats'],flush=True); return b
if __name__=='__main__':
    for p in PEOPLE:
        if len(sys.argv)<2 or p['name'] in sys.argv[1:]: one(p)
