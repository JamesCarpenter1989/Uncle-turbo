"""Cycles renders of dense shop displays, used as flat panels at the back of the shops."""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from quick import *; import numpy as np, random, bmesh
EXPO=-1.15
T='/home/claude/scratch/opus/tex/'
def mat(n,c,r=.5,m=0,em=0,tr=0,noise=0):
    M=bpy.data.materials.new(n); M.use_nodes=True; b=M.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if em: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=em
    if tr: b.inputs['Transmission Weight'].default_value=tr; b.inputs['IOR'].default_value=1.45
    if noise:
        t=M.node_tree; n1=t.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=noise; mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.7; mx.inputs[6].default_value=(*c,1); t.links.new(n1.outputs['Color'],mx.inputs[7]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
    return M
def obj(me,loc=(0,0,0),s=(1,1,1),rz=0,m=None):
    o=bpy.data.objects.new('o',me); o.location=loc; o.scale=s; o.rotation_euler=(0,rz,0); bpy.context.collection.objects.link(o)
    if m: 
        if not me.materials: me.materials.append(m)
        o.material_slots[0].link='OBJECT'; o.material_slots[0].material=m
    return o
def prim(f,**k):
    bm=bmesh.new(); f(bm,**k); me=bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    return me
def smooth(me): me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); return me
def ortho(w,h,cx,cz,res):
    c=cam((cx,-3,cz),(cx,0,cz)); c.data.type='ORTHO'; c.data.ortho_scale=max(w,h); s=bpy.context.scene; s.render.resolution_x,s.render.resolution_y=res
def finish(p):
    s=setup(64,bpy_res); s.view_settings.view_transform='Standard'; s.view_settings.exposure=EXPO; shot(T+p)
def gold():
    global bpy_res; reset(); bpy_res=(1024,1024); R=random.Random(4)
    G=[mat('g0',(1,.62,.14),.22,1),mat('g1',(1,.70,.25),.16,1),mat('g2',(.95,.52,.08),.3,1)]
    red=mat('red',(.42,.008,.012),.95); red2=mat('red2',(.62,.015,.02),.8); wh=mat('w',(.9,.88,.8),.6); trim=mat('trim',(1,.7,.3),.25,1)
    cube=prim(bmesh.ops.create_cube,size=1); sph=smooth(prim(bmesh.ops.create_icosphere,subdivisions=2,radius=1)); tor=None
    obj(cube,(0,.06,0),(2.2,.1,2.2),0,red)
    # four padded boards of necklaces, two rows of bangles and rings
    def necklace(cx,z,w,h,r,m,pend):
        n=int((w+2*h)/(r*1.9)); vs=[]
        for i in range(n+1):
            t=i/n*2-1; x=w/2*np.sign(t)*abs(t)**.62; y=-h*(1-abs(t)**2.1); vs.append((cx+x,-.012,z+y))
        for i,v in enumerate(vs): obj(sph,v,(r*1.25,r*.8,r*.95) if i%2 else (r*.8,r*1.1,r*1.1),0,m)
        if pend: obj(sph,(cx,-.016,z-h-r*2.2),(r*2.6,r*1.2,r*3),0,G[1])
    for row,(z,h,w,rr) in enumerate([(.985,.215,.105,.0062),(.70,.185,.092,.0052),(.445,.155,.080,.0046)]):
        n=int(2/(w*.80)); 
        obj(cube,(0,.0,z+.012),(2,.03,.012),0,trim); obj(cube,(0,.008,z-h*.62),(2,.012,h+.05),0,red2)
        for i in range(n):
            cx=-1+(i+.5)*2/n; necklace(cx,z-.006,w*.9,h*R.uniform(.88,1),rr*R.uniform(.9,1.6),G[R.randrange(3)],R.random()<.55)
            if i%2==0: obj(cube,(cx,-.02,z+.012),(.022,.004,.016),0,wh)
    bm=bmesh.new(); 
    import math
    def torus(R0,r):
        me=bpy.data.meshes.new('t'); n,m=40,10; v=[((R0+r*math.cos(b))*math.cos(a),r*math.sin(b),(R0+r*math.cos(b))*math.sin(a)) for a in np.linspace(0,2*np.pi,n,False) for b in np.linspace(0,2*np.pi,m,False)]
        f=[(i*m+j,((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m,i*m+(j+1)%m) for i in range(n) for j in range(m)]; me.from_pydata(v,[],f); return smooth(me)
    ban=torus(1,.12); ring=torus(1,.2)
    z=.215
    for row in range(2):
        obj(cube,(0,0,z+.052),(2,.03,.008),0,trim)
        n=26
        for i in range(n): obj(ban,(-1+(i+.5)*2/n,-.02,z),(.034,.034,.034),R.uniform(-.2,.2),G[R.randrange(3)])
        z-=.125
    for row in range(3):
        n=44; obj(cube,(0,0,z+.035),(2,.03,.006),0,trim)
        for i in range(n):
            x=-1+(i+.5)*2/n; obj(ring,(x,-.02,z),(.0125,.0125,.0125),0,G[R.randrange(3)]); obj(sph,(x,-.03,z+.0135),(.006,.006,.006),0,G[1])
        z-=.085
    for row,(h,w,rr) in enumerate([(.19,.10,.0058),(.17,.085,.005)]):
        n=int(2/(w*.80)); obj(cube,(0,.0,z+.03),(2,.03,.010),0,trim)
        for i in range(n): necklace(-1+(i+.5)*2/n,z+.018,w*.9,h*R.uniform(.88,1),rr*R.uniform(.9,1.6),G[R.randrange(3)],R.random()<.5)
        z-=h+.075
    world((.9,.85,.75),.35)
    for x in(-1,-.33,.33,1): area((x,-1.0,1.3),(x*.9,0,.2),.12,14,(1,.9,.72)); area((x,-1.2,-.6),(x,0,-.3),.2,5,(1,.92,.78))
    ortho(2,2,0,0,bpy_res); finish('p_gold.png')
def shelves(kind,out):
    global bpy_res; reset(); bpy_res=(1024,1024); R=random.Random(9 if kind=='herb' else 5)
    wood=mat('wood',(.16,.06,.025) if kind=='herb' else (.75,.72,.66),.45,noise=8); cube=prim(bmesh.ops.create_cube,size=1); cyl=smooth(prim(bmesh.ops.create_cone,cap_ends=True,segments=28,radius1=1,radius2=1,depth=1))
    cy=lambda x,z,r,h,m:(lambda o:(setattr(o,'rotation_euler',(0,0,0))))(obj(cyl,(x,-.12,z+h/2),(r,r,h),0,m))
    obj(cube,(0,.12,0),(2.2,.02,2.2),0,wood)
    glass=mat('gl',(.95,.97,.95),.05,0,0,.92); red=mat('lab',(.7,.03,.03),.5); wh=mat('wh',(.92,.9,.84),.5); goldm=mat('go',(.95,.65,.2),.25,1); blk=mat('bk',(.03,.03,.03),.4)
    cont=[mat(f'c{i}',c,.8,noise=120) for i,c in enumerate([(.45,.22,.08),(.62,.38,.15),(.30,.10,.05),(.70,.55,.30),(.18,.22,.08),(.75,.70,.58),(.55,.12,.06),(.35,.28,.2)])]
    gay=[mat(f'g{i}',c,.35) for i,c in enumerate([(.75,.04,.05),(.9,.62,.08),(.05,.32,.14),(.85,.82,.75),(.08,.16,.42),(.62,.08,.28),(.92,.35,.05),(.1,.1,.11)])]
    n=6 if kind=='herb' else 7; st=2/n
    for r in range(n+1):
        z=-1+r*st; obj(cube,(0,-.03,z),(2.2,.3,.022),0,wood)
    for x in(-1,-.333,.333,1): obj(cube,(x,-.03,0),(.03,.3,2.2),0,wood)
    for r in range(n):
        z=-1+r*st+.012; x=-.97
        if kind=='herb' and r<2:
            for i in range(12):
                for j in range(2): cx=-1+(i+.5)/6; zz=z+st*(.25+.5*j); obj(cube,(cx,-.17,zz),(.155,.02,st*.44),0,wood); obj(cube,(cx,-.183,zz+.03),(.07,.004,.045),0,wh); obj(cyl,(cx,-.19,zz-.04),(.009,.009,.02),0,goldm)
            continue
        while x<.95:
            if kind=='herb':
                rr=R.uniform(.045,.062); h=R.uniform(.17,.25); cx=x+rr
                cy(cx,z,rr*.93,h*R.uniform(.55,.9),R.choice(cont)); cy(cx,z,rr,h,glass); cy(cx,z+h,rr*.95,.028,R.choice([red,goldm,blk])); obj(cube,(cx,-.12-rr,z+h*.42),(rr*1.1,.004,rr*1.0),0,R.choice([red,wh])); x+=2*rr+R.uniform(.012,.03)
            else:
                w=R.uniform(.05,.13); h=st*R.uniform(.5,.86); m=R.choice(gay); k=R.randint(1,3)
                for _ in range(k):
                    if x+w>.98: break
                    if w<.08: cy(x+w/2,z,w/2*.95,h,m); cy(x+w/2,z+h*.3,w/2*.96,h*.35,R.choice([wh,goldm]))
                    else: obj(cube,(x+w/2,-.1,z+h/2),(w*.95,.12,h),0,m); obj(cube,(x+w/2,-.162,z+h*.6),(w*.7,.004,h*.4),0,R.choice([wh,goldm,gay[1]]))
                    x+=w+.004
                x+=R.uniform(.0,.02)
    world((1,.93,.82),.5); 
    for x in(-.7,0,.7): area((x,-1.4,1.2),(x,0,0),.4,26,(1,.88,.68)); area((x,-1.4,-1),(x,0,-.4),.4,12,(1,.9,.75))
    ortho(2,2,0,0,bpy_res); finish(out)
w=sys.argv[1:]
if 'gold' in w: gold()
if 'herb' in w: shelves('herb','p_herb.png')
if 'goods' in w: shelves('goods','p_goods.png')
