"""Bakes the street's light with Cycles.   python3 bake.py <samples lightmap> <samples vertex> [nodir]
Outputs: tex/lm.npy (pages,H,W,3), tex/lmdir.npy (pages,h,w,2), tex/irr_<group>.npy, tex/probes.npy, tex/scene.pkl"""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
import place, time; from preview import *; import pickle, glob
SL,SV=int(sys.argv[1]),int(sys.argv[2]); NODIR='nodir' in sys.argv; PS=2048; T0=time.time(); say=lambda *a:print(f'[{time.time()-T0:.0f}s]',*a,flush=True)
if 'fresh' in sys.argv: [os.remove(f) for f in glob.glob(T+f'*_{SL}_{SV}_*')]
g=place.everything(); rects,npg,fill=place.pack(g.charts,PS,scale=.86); say('pages',npg,round(fill,2)); assert npg<=2
M={k:g.merged(k) for k in g.G}
# lightmap uv
w=M['w']; R=np.array([r[:5] for r in rects],float); rot=np.array([r[5] for r in rects]); c=w['ch']; q=R[c]; uv=w['cuv'].copy(); ro=rot[c]; uv[ro]=uv[ro][:,::-1]; px=q[:,1]+.5+uv[:,0]*(q[:,3]-1); py=q[:,2]+.5+uv[:,1]*(q[:,4]-1); w['lm']=np.stack([px/PS,py/PS],1); w['pg']=q[:,0].astype(int)
if not os.path.exists(T+'scene.pkl') or 'fresh' in sys.argv: pickle.dump(dict(M={k:{a:b for a,b in v.items() if a not in('cuv',)} for k,v in M.items()},G={k:[dict(n=len(q['P']),f=len(q['F']),src=q['src'],c=q['P'].mean(0),d=float(np.linalg.norm(np.ptp(q['P'],axis=0)))) for q in v] for k,v in g.G.items()},parts={k:v['m'] for k,v in g.parts.items()},park=place.PARK,cast=place.CAST),open(T+'scene.pkl','wb')); say('scene saved')
if 'geo' in sys.argv: sys.exit()
reset(); sc=setup(SL); sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.cycles.max_bounces=4; sc.cycles.diffuse_bounces=3; sc.cycles.sample_clamp_indirect=4; sc.cycles.sample_clamp_direct=0; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False
world((.030,.0140,.048),1)
from layers import L
def albedo(o,kind):
    a=np.zeros((len(o['P']),3))
    for l in np.unique(o['L']): m=o['L']==l; a[m]=avg(kind,int(l))
    return np.clip(a*o['T'],0,.9)
def simple(name,sampled=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; m.cycles.emission_sampling='AUTO' if sampled else 'NONE'; t=m.node_tree; n=t.nodes; n.remove(n['Principled BSDF']); d=n.new('ShaderNodeBsdfDiffuse'); a=n.new('ShaderNodeAttribute'); a.attribute_name='alb'; e=n.new('ShaderNodeEmission'); ea=n.new('ShaderNodeAttribute'); ea.attribute_name='emi'; ad=n.new('ShaderNodeAddShader'); t.links.new(a.outputs[0],d.inputs[0]); t.links.new(ea.outputs[0],e.inputs[0]); t.links.new(d.outputs[0],ad.inputs[0]); t.links.new(e.outputs[0],ad.inputs[1]); t.links.new(ad.outputs[0],n['Material Output'].inputs[0]); return m
def obj(name,P,N,F,alb,emi,uv=None,uv0=None):
    me=bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.astype(np.float32).ravel()); nl=len(F)*3; me.loops.add(nl); me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,nl,3,dtype=np.int32)); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if uv is not None: l=me.uv_layers.new(name='LM'); l.data.foreach_set('uv',uv[F.ravel()].astype(np.float32).ravel())
    if uv0 is not None: l=me.uv_layers.new(name='UV'); l.data.foreach_set('uv',uv0[F.ravel()].astype(np.float32).ravel())
    for n,v in(('alb',alb),('emi',emi)): a=me.color_attributes.new(n,'FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.concatenate([v,np.ones((len(P),1))],1).astype(np.float32).ravel())
    me.update(); me.normals_split_custom_set_from_vertices(N.astype(np.float32)); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
OB={}
for k,kind in(('w','w'),('v','w'),('p','p'),('d','w')):
    o=M[k]; a=albedo(o,kind); e=a*np.clip(o['E'],0,.9)[:,None]; m=simple(k)
    if k=='w':
        for pg in range(npg):
            f=o['F'][o['pg'][o['F'][:,0]]==pg]; u,iv=np.unique(f,return_inverse=True); b=obj(f'w{pg}',o['P'][u],o['N'][u],iv.reshape(-1,3),a[u],e[u],np.stack([o['lm'][u][:,0],1-o['lm'][u][:,1]],1),o['UV'][u]); b.data.materials.append(m); OB[f'w{pg}']=b
    else: b=obj(k,o['P'],o['N'],o['F'],a,e); b.data.materials.append(m); OB[k]=b
M['s']['E']=M['s']['E']*3.0; S_=mesh('s',M['s'],True,'s')
# probes: a tiny face for each of six directions, on a grid along the road
lats=[-13.0,-11.0,-9.0,-6.2,-3.2,0,3.2,6.2,9.0,11.0,13.0]; ss=np.arange(-48,150,3.); zs=[.55,1.9]; PP=[];PN=[];PF=[]
D=np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],float)
for z in zs:
    for l in lats:
        for s in ss:
            c=place.W(s,l,z)
            for d in D: u=np.roll(np.abs(d),1); v=np.cross(d,u); b=len(PP); p=c+d*.02; PP+=[p-u*.004-v*.004,p+u*.004-v*.004,p+v*.004]; PN+=[d]*3; PF.append([b,b+1,b+2])
PP,PN,PF=np.array(PP),np.array(PN),np.array(PF); PF[np.einsum('ij,ij->i',np.cross(PP[PF[:,1]]-PP[PF[:,0]],PP[PF[:,2]]-PP[PF[:,0]]),PN[PF[:,0]])<0]=PF[np.einsum('ij,ij->i',np.cross(PP[PF[:,1]]-PP[PF[:,0]],PP[PF[:,2]]-PP[PF[:,0]]),PN[PF[:,0]])<0][:,::-1]
OB['pr']=obj('pr',PP,PN,PF,np.full((len(PP),3),.5),np.zeros((len(PP),3))); OB['pr'].data.materials.append(simple('pr'))
lights(g); say('scene built',{k:len(o.data.polygons) for k,o in OB.items()})
bk=sc.render.bake; bk.use_pass_direct=True; bk.use_pass_indirect=True; bk.use_pass_color=False; bk.margin=2; bk.margin_type='EXTEND'; bk.use_clear=True
def sel(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
bk.target='VERTEX_COLORS'; sc.cycles.samples=SV
TAG=f'{SL}_{SV}'
fin=lambda n: os.path.exists(T+f'done_{TAG}_{n}')
def mark(n): open(T+f'done_{TAG}_{n}','w').close()
for k in('pr','d','p','v'):
    if fin(k): say('kept',k); continue
    o=OB[k]; a=o.data.color_attributes.new('irr','FLOAT_COLOR','POINT'); o.data.color_attributes.active_color=a; sel(o); sc.cycles.samples=SV*4 if k=='pr' else SV; bpy.ops.object.bake(type='DIFFUSE'); a=o.data.color_attributes['irr']; v=np.zeros(len(o.data.vertices)*4,np.float32); a.data.foreach_get('color',v); np.save(T+f'irr_{k}.npy',v.reshape(-1,4)[:,:3]); mark(k); say(k,'baked',v.reshape(-1,4)[:,:3].mean(0),np.quantile(v.reshape(-1,4)[:,:3],[.5,.9,.99]))
np.save(T+'probe_meta.npy',np.array([len(ss),ss[0],3.,len(lats),len(zs)]))
import pyoidn
def dn(a):
    sys.path.insert(0,'/home/claude/scratch/opus/build'); from oid import denoise; return denoise(a)
bk.target='IMAGE_TEXTURES'
def tilt(m,ax,sgn=1):
    t=m.node_tree; n=t.nodes; d=[x for x in n if x.type=='BSDF_DIFFUSE'][0]
    for l in list(d.inputs['Normal'].links): t.links.remove(l)
    if ax is None: return
    tg=n.get('TG') or n.new('ShaderNodeTangent'); tg.name='TG'; tg.direction_type='UV_MAP'; tg.uv_map='UV'; ge=n.get('GE') or n.new('ShaderNodeNewGeometry'); ge.name='GE'; cr=n.get('CR') or n.new('ShaderNodeVectorMath'); cr.name='CR'; cr.operation='CROSS_PRODUCT'; t.links.new(ge.outputs['Normal'],cr.inputs[0]); t.links.new(tg.outputs[0],cr.inputs[1]); ad=n.get('AD') or n.new('ShaderNodeVectorMath'); ad.name='AD'; ad.operation='ADD'; t.links.new(ge.outputs['Normal'],ad.inputs[0]); t.links.new((tg if ax==0 else cr).outputs[0],ad.inputs[1]); nr=n.get('NR') or n.new('ShaderNodeVectorMath'); nr.name='NR'; nr.operation='NORMALIZE'; t.links.new(ad.outputs[0],nr.inputs[0]); t.links.new(nr.outputs[0],d.inputs['Normal'])
def bakeimg(pg,size,samples):
    o=OB[f'w{pg}']; m=o.data.materials[0]; im=bpy.data.images.new('b',size,size,float_buffer=True); im.colorspace_settings.name='Non-Color'; t=m.node_tree; nd=t.nodes.get('BK') or t.nodes.new('ShaderNodeTexImage'); nd.name='BK'; nd.image=im; [setattr(x,'select',False) for x in t.nodes]; nd.select=True; t.nodes.active=nd; o.data.uv_layers.active=o.data.uv_layers['LM']; o.data.uv_layers['LM'].active_render=True; sc.cycles.samples=samples; sel(o); bpy.ops.object.bake(type='DIFFUSE'); a=np.zeros(size*size*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(size,size,4)[::-1,:,:3].copy(); bpy.data.images.remove(im); return a
mat=OB['w0'].data.materials[0]; LMs=[]
for pg in range(npg):
    f=T+f'lm_{TAG}_{pg}.npy'
    if not os.path.exists(f): np.save(f,bakeimg(pg,PS,SL))
    LMs.append(np.load(f)); np.save(T+'lm_raw.npy',np.stack(LMs)); say('lightmap',pg,np.quantile(LMs[-1],[.5,.9,.99]))
if not NODIR:
    DR=[]
    for pg in range(npg):
        q=[]
        for ax in(None,0,1):
            f=T+f'dir_{TAG}_{pg}_{ax}.npy'
            if not os.path.exists(f): tilt(mat,ax); np.save(f,bakeimg(pg,PS//2,max(16,SL//2)))
            q.append(np.load(f))
        DR.append(np.stack(q)); say('direction',pg)
    np.save(T+'dir_raw.npy',np.stack(DR))
say('done')
