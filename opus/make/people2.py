"""People with a skeleton: rest pose, four bone weights a vertex, one 2048 atlas each (skin toned, creases shaded in, scalp dyed under the hair).
python3 people2.py [names]      writes people/<name>.pkl (posed P/N for the light bake, rest R/RN + bones for the page)"""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from people import *; import cv2
from scipy.spatial import cKDTree
SIZE_=2048
# the bones the page moves; finger tips and end markers ride on their parents
DROP=lambda n: n.endswith('4') or n in('HeadTop_End','LeftToe_End','RightToe_End','WeaponR','Jaw','LeftEye','RightEye')
SKINL=dict(young_asian_female=(73,9,16),young_asian_male=(66,10,18),middleage_asian_female=(69,10,17),middleage_asian_male=(62,11,18.5),old_asian_male=(58,11.5,19))
TONE=dict(uncle=(57,11.5,18),cook_m=(60,11,18.5),texting_m=(68,9.5,17),walk2=(63,10.5,18.5),diner2=(75,8.5,14.5),clerk_f=(75,9,14),walk3=(61,11,18),talk_f=(71,9.5,16))
def lab(a): return cv2.cvtColor(np.clip(a,0,1).astype(np.float32),cv2.COLOR_RGB2LAB)
def unlab(a): return np.clip(cv2.cvtColor(a.astype(np.float32),cv2.COLOR_LAB2RGB),0,1)
def setco(b,P): b.data.vertices.foreach_set('co',np.asarray(P,np.float32).ravel()); b.data.update()
def getco(b): v=np.zeros(len(b.data.vertices)*3); b.data.vertices.foreach_get('co',v); return v.reshape(-1,3)
def bakepass(b,kind,name,size,flt=True):
    """bake one more map into the atlas: 'pos' the resting position, 'mat' the material number, 'ao' the creases"""
    im=bpy.data.images.new(name,size,size,float_buffer=True); im.colorspace_settings.name='Non-Color'; sc=bpy.context.scene
    for i,m in enumerate(b.data.materials):
        t=m.node_tree; nd=t.nodes['BK']; nd.image=im; [setattr(x,'select',False) for x in t.nodes]; nd.select=True; t.nodes.active=nd; out=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]
        if kind!='ao':
            e=t.nodes['EM']; [t.links.remove(l) for l in list(e.inputs[0].links)]
            if kind=='pos': g=t.nodes.get('GP') or t.nodes.new('ShaderNodeNewGeometry'); g.name='GP'; t.links.new(g.outputs['Position'],e.inputs[0])
            else: e.inputs[0].default_value=(i/64,1,0,1)
            t.links.new(e.outputs[0],out.inputs[0])
    if kind=='ao':
        w=bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.light_settings.distance=.07; sc.cycles.samples=40
        for m in b.data.materials: p=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]; m.node_tree.links.new(p.outputs[0],[n for n in m.node_tree.nodes if n.type=='OUTPUT_MATERIAL'][0].inputs[0])
    b.data.uv_layers.active=b.data.uv_layers['ATLAS']; bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active=b
    bpy.ops.object.bake(type='AO' if kind=='ao' else 'EMIT',margin=10); sc.cycles.samples=1; a=np.array(im.pixels[:],np.float32).reshape(size,size,4)[::-1,:,:3].copy(); bpy.data.images.remove(im); return a
def realise2(ms,hook):
    """freeze the shape in its rest pose, keeping the vertex groups"""
    dg=bpy.context.evaluated_depsgraph_get(); nw=[]
    for o in ms:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); n=bpy.data.objects.new('b',me); n.matrix_world=o.matrix_world; [n.vertex_groups.new(name=g.name) for g in o.vertex_groups] if not n.vertex_groups else None; bpy.context.collection.objects.link(n); nw.append(n)
    bpy.ops.object.select_all(action='DESELECT'); [n.select_set(True) for n in nw]; bpy.context.view_layer.objects.active=nw[0]
    if len(nw)>1: bpy.ops.object.join()
    b=bpy.context.active_object; hook(b); drop=[i for i,m in enumerate(b.data.materials) if any(t in m.name.lower() for t in('tongue','teeth','mouth','skin details','eyelash','camera'))]
    import bmesh; bm=bmesh.new(); bm.from_mesh(b.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index in drop],context='FACES'); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=2e-5); bm.to_mesh(b.data); bm.free(); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return b
def thin2(b,target,hz,front):
    """decimate: the face keeps nearly everything, hair most, trims and jewellery least"""
    n=len(b.data.polygons); vg=b.vertex_groups.new(name='thin'); co=getco(b); vm=np.zeros(len(co),int)-1
    for p in b.data.polygons: vm[list(p.vertices)]=p.material_index
    nm=[m.name.lower() for m in b.data.materials]; has=lambda *t:np.isin(vm,[i for i,m in enumerate(nm) if any(x in m for x in t)])
    w=np.full(len(co),.8); w[has('outfit','trouser','singlet','jean','shirt','tee','blouse','shorts','skirt','apron')]=.45; w[has('hair')]=.30; w[has('chain','gold','sole','lace','horsebit','pearl','sneaker','loafer','flip','stitch','drawstring','eyes')]=1; sk=has('skin'); w[sk&(co[:,2]>hz)]=.45; w[sk&(co[:,2]>hz)&front(co)]=.06
    for v in np.unique(w): vg.add(np.nonzero(w==v)[0].tolist(),float(v),'REPLACE')
    d=b.modifiers.new('d','DECIMATE'); d.ratio=min(1,target/n); d.vertex_group='thin'; d.vertex_group_factor=1.0; bpy.context.view_layer.objects.active=b; bpy.ops.object.modifier_apply(modifier='d'); b.vertex_groups.remove(b.vertex_groups['thin'])
def pack_atlas(b,hz,front,bald):
    me=b.data; src=me.uv_layers[0]; src.name='SRC'; at=me.uv_layers.new(name='ATLAS'); me.uv_layers.active=at; at.active_render=False; src.active_render=True
    bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active=b; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    at=me.uv_layers['ATLAS']; nl=len(me.loops); uv=np.zeros(nl*2); at.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); vi=np.zeros(nl,int); me.loops.foreach_get('vertex_index',vi); co=getco(b); mi=np.zeros(len(me.polygons),int); me.polygons.foreach_get('material_index',mi); ls=np.zeros(len(mi),int); lt=ls.copy(); me.polygons.foreach_get('loop_start',ls); me.polygons.foreach_get('loop_total',lt); lm=np.repeat(mi,lt)
    s=np.ones(nl)
    for i,m in enumerate(me.materials):
        lo=m.name.lower(); k=1.
        if lo.startswith('eyes'): k=1.5
        elif 'brow' in lo: k=1.8
        elif 'hair' in lo: k=.95
        elif any(t in lo for t in('gold','chain','watch','ring','pearl','lens','frame','sole','horsebit','lace')): k=.3
        elif any(t in lo for t in('stitch','drawstring','waistband','binding','rib')): k=.55
        s[lm==i]=k
    c=co[vi]; mid=np.add.reduceat(c,ls)/lt[:,None]; fz=np.repeat(mid[:,2],lt); fr=np.repeat(front(mid),lt); skin=np.isin(lm,[i for i,m in enumerate(me.materials) if m.name.lower().startswith('skin')]); head=(fz>hz)&skin
    s[head&fr]*=3.0; uv[head&fr]+=(7.,0); s[head&~fr]*=1.8 if bald else .75; uv[head&~fr]+=(14.,0)
    uv=uv*s[:,None]+np.stack([lm*30.,0*lm],1); at.data.foreach_set('uv',uv.astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0022,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=1; sc.cycles.use_denoising=False; sc.render.bake.margin=10; sc.render.bake.use_clear=True; out={}
    for mode in('col','alpha','nor'):
        im=bpy.data.images.new(mode,SIZE_,SIZE_,float_buffer=(mode!='col'))
        if mode!='col': im.colorspace_settings.name='Non-Color'
        for m in me.materials:
            t=m.node_tree; nd=t.nodes.get('BK') or t.nodes.new('ShaderNodeTexImage'); nd.name='BK'; nd.image=im; [setattr(x,'select',False) for x in t.nodes]; nd.select=True; t.nodes.active=nd
            if mode!='nor': emit(m,mode)
            else:
                p=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; o=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]; t.links.new(p.outputs[0],o.inputs[0])
                for l in list(p.inputs['Alpha'].links): t.links.remove(l)
                p.inputs['Alpha'].default_value=1
        me.uv_layers.active=me.uv_layers['ATLAS']; me.uv_layers['SRC'].active_render=True; bpy.ops.object.bake(type='EMIT' if mode!='nor' else 'NORMAL',margin=10 if mode!='alpha' else 2); out[mode]=np.array(im.pixels[:],np.float32).reshape(SIZE_,SIZE_,4)[::-1].copy()
    return out
def tone(col,pos,mat,ao,names,target,front,hz,hairP,haircol):
    """skin to a natural tone, creases, a sharper face, scalp dyed where hair covers it"""
    rgb=np.clip(col[...,:3],0,1); mid=np.round(mat[...,0]*64).astype(int); have=mat[...,1]>.5; skin=have&np.isin(mid,[i for i,m in enumerate(names) if m.lower().startswith('skin')]); P=pos.reshape(-1,3); fr=front(P).reshape(skin.shape)&(pos[...,2]>hz)&skin
    L=lab(rgb); mean=np.median(L[fr],0); T=np.array(target,np.float32); q=L-mean; q=q*np.array([1.0,.80,.62]); L2=T+q; L2[...,0]=np.clip(L2[...,0],8,92)
    s=skin[...,None].astype(np.float32); L=np.where(s>0,L2,L); b=cv2.GaussianBlur(L[...,0],(0,0),2.2); b2=cv2.GaussianBlur(L[...,0],(0,0),9); L[...,0]=np.where(fr,L[...,0]+(L[...,0]-b)*1.0+(b-b2)*.35,L[...,0]); rgb=unlab(L)
    a=np.clip(ao[...,0],0,1); a=cv2.GaussianBlur(a,(0,0),1.0); k=np.where(skin,np.clip(.42+.58*a**.9,0,1),np.clip(.45+.55*a,0,1)); k=np.where(have,k,1.); warm=np.stack([k**.80,k**1.0,k**1.05],-1); rgb=np.where(skin[...,None],rgb*warm,rgb*k[...,None])
    if hairP is not None and len(hairP):
        h=skin&(pos[...,2]>hz+.02); d=np.full(skin.shape,9.,np.float32); d[h]=cKDTree(hairP).query(pos[h],workers=2)[0]; f=np.clip((.020-d)/.010,0,1); f=cv2.GaussianBlur(f,(0,0),3)*np.where(fr&(pos[...,2]<hz+.17),0.,1.); n=np.random.default_rng(1).random(skin.shape).astype(np.float32); n=cv2.GaussianBlur(n,(0,0),1); n=.75+(n-.5)*2.5; rgb=rgb*(1-f[...,None])+haircol*np.clip(n,.4,1.2)[...,None]*f[...,None]
    return np.clip(rgb,0,1)
def one2(p,target=17000):
    name=p['name']; arm,ms=load(name); clip=p['clip']; sc=bpy.context.scene; par=p['params']; bald=par['hair']=='none'; Mw=np.array(arm.matrix_world); act=arm.animation_data.action if arm.animation_data else None
    if name in DYE:
        for o in ms: [badge(m,name,DYE[name]) for m in o.data.materials]
    if clip in('cook','sit','sit_eat','clerk','walk'): arm.animation_data_clear(); pose(arm,clip,0.)
    else: f0,f1=act.frame_range if act else (0,1); sc.frame_set(int(f0+(f1-f0)*p['t']))
    bpy.context.view_layer.update(); posed=snapshot(ms); arm.animation_data_clear()
    for pb in arm.pose.bones: pb.matrix_basis=Matrix()
    bpy.context.view_layer.update(); names=[b.name for b in arm.data.bones if not DROP(b.name)]; J={b.name:(Mw@np.array([*b.head_local,1]))[:3] for b in arm.data.bones}; parent={b.name:(b.parent.name if b.parent else None) for b in arm.data.bones}
    hd=J['Head']; hz=J['Neck'][2]+.02; ey=J['LeftEye']; front=lambda P:(np.asarray(P)[...,1]<hd[1]+.0)&(np.abs(np.asarray(P)[...,0])<.075)&(np.asarray(P)[...,2]<ey[2]+.075)&(np.asarray(P)[...,2]>J['Neck'][2]+.035)
    b=realise2(ms,lambda b:attach(b,'posed',posed)); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o is not b]; rk=matprops(b); thin2(b,target,hz,front); mats=[m.name for m in b.data.materials]
    out=pack_atlas(b,hz,front,bald); pos=bakepass(b,'pos','pos',SIZE_); mat=bakepass(b,'mat','mat',SIZE_); ao=bakepass(b,'ao','ao',SIZE_)
    hi=[i for i,m in enumerate(mats) if m.lower().startswith('hair')]; hv=np.unique([v for q in b.data.polygons if q.material_index in hi for v in q.vertices]).astype(int); hp=getco(b)[hv] if len(hv) else None
    hc=None
    if hp is not None: mid=np.round(mat[...,0]*64).astype(int); m_=np.isin(mid,hi)&(mat[...,1]>.5)&(out['alpha'][...,0]>.5); hc=np.median(out['col'][m_][:,:3],0)*.8
    rgb=tone(out['col'],pos,mat,ao,mats,TONE.get(name,SKINL[par['skin']]),front,hz,hp,hc); al=np.clip(out['alpha'][...,:1],0,1); os.makedirs(T+'h',exist_ok=True)
    Image.fromarray((np.dstack([rgb,al])*255+.5).astype(np.uint8)).save(f'{T}h/{name}_a.png'); n=np.clip(out['nor'][...,:3],0,1); n[...,2]=1; Image.fromarray((n*255+.5).astype(np.uint8)).save(f'{T}h/{name}_n.png')
    q=rigged(b,rk,names,parent); fz=q['P'][:,2].min(); 
    if clip not in('sit','sit_eat','ride_motorcycle'): q['P'][:,2]-=fz
    q.update(name=name,clip=clip,bones=names,parent=[names.index(parent[n]) if parent[n] in names else -1 for n in names],J=np.array([J[n] for n in names]))
    d=b.modifiers.new('lo','DECIMATE'); d.ratio=3400/len(b.data.polygons); bpy.context.view_layer.objects.active=b; bpy.ops.object.modifier_apply(modifier='lo'); l=rigged(b,rk,names,parent)
    if clip not in('sit','sit_eat','ride_motorcycle'): l['P'][:,2]-=l['P'][:,2].min()
    q['lo']=l; pickle.dump(q,open(f'{O}{name}.pkl','wb')); print(name,len(q['P']),len(q['F']),len(l['F']),'tone',flush=True); return b
def rigged(b,rk,names,parent):
    q=arrays(b,rk); vi=q['vi']; q['R0']=getco(b)[vi]; q['P']=fetchattr(b,'posed')[vi]; q['RN']=q['N']; gn=[g.name for g in b.vertex_groups]
    def up(n):
        while n not in names: n=parent[n]
        return names.index(n)
    mp=[up(n) if n in parent else 0 for n in gn]; W=np.zeros((len(b.data.vertices),len(names)),np.float32)
    for v in b.data.vertices:
        for g in v.groups: W[v.index,mp[g.group]]+=g.weight
    W=W[vi]; ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); s=w.sum(1,keepdims=True); w=np.where(s>1e-6,w/np.maximum(s,1e-6),np.array([1,0,0,0])); q['bi']=ix.astype(np.uint8); q['bw']=w.astype(np.float32)
    # smooth normals of the posed shape, across texture seams
    F=q['F']; A,B,C=[q['P'][F[:,i]] for i in range(3)]; fn=np.cross(B-A,C-A); vn=np.zeros((vi.max()+1,3)); [np.add.at(vn,vi[F[:,i]],fn) for i in range(3)]; vn/=np.maximum(np.linalg.norm(vn,axis=1,keepdims=True),1e-12); q['N']=vn[vi]; return q
if __name__=='__main__':
    for p in PEOPLE:
        if len(sys.argv)<2 or p['name'] in sys.argv[1:]: one2(p)
