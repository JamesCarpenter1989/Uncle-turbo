"""The moving things: bake how much sky each vertex sees and what its own lamps throw on it."""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
import vehicles as V; from geo import *; from crowd import *; from preview import *; import pickle; from orient import orient
SP=int(sys.argv[1]) if len(sys.argv)>1 else 64
def grp(g,k): return Geo.join(g.G[k]) if k in g.G else None
def shift(o,d): o=dict(o); o['P']=o['P']+d; return o
def person_o(n,key='P'): q=person(n); return dict(P=q[key],N=q['N'],UV=q['UV'],F=q['F'],L=np.full(len(q['P']),HI[n]),T=np.ones((len(q['P']),3)),E=np.zeros(len(q['P'])),R=q['R'],K=q['K'])
sets={}
def amulet(g):
    """the amulet in its gold case, hung from the lowest link of the longest chain"""
    q=person('somchai'); ch=[i for i,m in enumerate(q['mats']) if 'hain' in m]; P=q['P'][np.isin(q['mat'],ch)&(np.abs(q['P'][:,0])<.05)]; low=P[P[:,2]<P[:,2].min()+.01]; c=np.array([0,low[:,1].max()+.004,low[:,2].min()]); print('amulet at',c.round(3))
    ve=[i for i,m in enumerate(q['mats']) if 'inglet' in m]; V_=q['P'][np.isin(q['mat'],ve)]; d=lambda z:V_[(np.abs(V_[:,0])<.04)&(np.abs(V_[:,2]-z)<.02)][:,1].max(); a,b=d(c[2]-.01),d(c[2]-.075); tilt=math.atan2(b-a,.065); G_=dict(layer='gloss',tint='#f0b440',metal=1,rough=.16)
    g.push(tr(0,a+.004,c[2])@rotx(tilt)); g.push(rotz(math.pi)); g.tube([(.012*math.cos(t),0,-.004+.012*math.sin(t)) for t in np.linspace(0,6.283,13)],.0028,6,g='h',**G_)
    arch=lambda w,h:[(-w,-.082),(w,-.082),(w,-.05)]+[(w*math.cos(t),-.05+h*math.sin(t)) for t in np.linspace(0,math.pi,11)[1:-1]]+[(-w,-.05)]
    g.prism(arch(.030,.036),-.010,.0,'gloss','#a8741c','h',metal=1,rough=.3); o=arch(.030,.036); g.tube([(x,-.010,z) for x,z in o+[o[0]]],.0034,6,g='h',**G_); g.sphere((0,-.010,-.036),(.0065,.004,.0085),10,7,tint='#6a4a22',g='h',rough=.5); g.sphere((0,-.010,-.055),(.012,.004,.014),10,7,tint='#6a4a22',g='h',rough=.5); g.sphere((0,-.010,-.071),(.021,.005,.0075),10,7,tint='#6a4a22',g='h',rough=.5); g.pop(); g.pop()
g=Geo(1); V.tuktuk(g); amulet(g); print('turned',orient(['h','bar'],g.G),flush=True); H=dict(body=grp(g,'h'),bar=grp(g,'bar'),wf=grp(g,'wf'),wr=grp(g,'wr'),som=person_o('somchai')); EX=dict(tuk_glass=grp(g,'hg'),tuk_sign=grp(g,'hs'))
sets['hero']=(H,dict(wf=(0,1.42,.235),wr=(-.63,-.92,.255)))
g=Geo(1); V.taxi(g); print('turned',orient(['h'],g.G)); sets['taxi']=(dict(taxi=grp(g,'h')),{}); EX['taxi_sign']=grp(g,'hs')
g=Geo(1); V.bike(g); print('turned',orient(['h'],g.G)); r=person_o('rider'); 
# the rider: turned to face forward, sat on the saddle
P=r['P']*np.array([-1,-1,1.]); r['N']=r['N']*np.array([-1,-1,1.]); q=np.array(P); hip=q[(q[:,2]<np.median(q[:,2])+.05)&(q[:,2]>np.median(q[:,2])-.25)]; r['P']=P
sets['bike']=(dict(bike=grp(g,'h'),rider=r),{}); EX['bike_sign']=grp(g,'hs')
for n in('walk1','walk2','walk3','walk4'): sets[n]=({n:person_o(n)},{})
print('rider bounds',P.min(0),P.max(0),flush=True)
SEAT=(0,-.33,.80); lo=P[:,2].min(); 
if 'fit' in sys.argv: sys.exit()
P=P*1.0; r['P']=P+np.array([0,float(os.environ.get('RY','0')),float(os.environ.get('RZ','0'))])
from layers import L
def bake(objs,off):
    reset(); sc=setup(SP); sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.cycles.max_bounces=3; bk=sc.render.bake; bk.target='VERTEX_COLORS'; bk.use_pass_color=False; OB={}
    def ob(name,o,d):
        a=np.zeros((len(o['P']),3)); kind='h' if o['L'].max()>=0 and name in('som','rider') or name.startswith('walk') else 'w'
        for l in np.unique(o['L']): m=o['L']==l; a[m]=avg(kind,int(l))
        a=np.clip(a*o['T'],0,.9); em=np.clip(o['T'],0,1)*np.where(o['E']>1.5,o['E'],0)[:,None]
        me=bpy.data.meshes.new(name); me.from_pydata((o['P']+d).tolist(),[],o['F'].tolist()); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.update(); me.normals_split_custom_set_from_vertices(o['N'].astype(np.float32))
        for n,v in(('alb',a),('emi',em),('irr',a*0)): q=me.color_attributes.new(n,'FLOAT_COLOR','POINT'); q.data.foreach_set('color',np.concatenate([v,np.ones((len(v),1))],1).astype(np.float32).ravel())
        m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; n=t.nodes; n.remove(n['Principled BSDF']); D=n.new('ShaderNodeBsdfDiffuse'); A=n.new('ShaderNodeAttribute'); A.attribute_name='alb'; E=n.new('ShaderNodeEmission'); E.name='E'; B_=n.new('ShaderNodeAttribute'); B_.attribute_name='emi'; S_=n.new('ShaderNodeAddShader'); t.links.new(A.outputs[0],D.inputs[0]); t.links.new(B_.outputs[0],E.inputs[0]); t.links.new(D.outputs[0],S_.inputs[0]); t.links.new(E.outputs[0],S_.inputs[1]); t.links.new(S_.outputs[0],n['Material Output'].inputs[0]); m.cycles.emission_sampling='AUTO'; me.materials.append(m); b=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(b); return b
    for k,o in objs.items(): OB[k]=ob(k,o,np.array(off.get(k,(0,0,0)),float))
    if 'wr' in objs: ob('wr2',objs['wr'],np.array((.63,-.92,.255)))
    bpy.ops.mesh.primitive_plane_add(size=30); 
    res={}
    for ps in(0,1):
        world((1,1,1) if ps==0 else (0,0,0),1)
        for m in bpy.data.materials:
            if m.node_tree and 'E' in m.node_tree.nodes: m.node_tree.nodes['E'].inputs[1].default_value=ps
        for k in objs:
            b=OB[k]; b.data.color_attributes.active_color=b.data.color_attributes['irr']; bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active=b; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'}); v=np.zeros(len(b.data.vertices)*4,np.float32); b.data.color_attributes['irr'].data.foreach_get('color',v); res.setdefault(k,[]).append(v.reshape(-1,4)[:,:3].copy())
    return res
D=dict(obj={},ex=EX)
for n,(o,off) in sets.items():
    r_=bake(o,off)
    for k in o: q=o[k]; q['ao']=r_[k][0].mean(1); q['self']=r_[k][1]; D['obj'][k]=q; print(n,k,len(q['P']),len(q['F']),'ao',q['ao'].mean().round(2),'self',np.quantile(q['self'],[.5,.95]).round(3),flush=True)
pickle.dump(D,open(T+'dyn.pkl','wb'))
