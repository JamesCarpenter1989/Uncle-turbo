"""Library props (Poly Haven, CC0): pick the meshes, thin them out, put their textures in one 512 array."""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from quick import *; import numpy as np, glob, json, pickle, os
from PIL import Image
D='/home/claude/scratch/opus/dl/ph/*/'; T='/home/claude/scratch/opus/tex/'
# name: (asset, node filter, triangles)
W=dict(chair=('plastic_monobloc_chair_01','',1300),wstool=('folding_wooden_stool','',900),mstool=('metal_stool_02','',1100),ac=('exterior_aircon_unit','exterior_aircon_unit_rusted',1500),
 pbox=('power_box_01','',500),ubox=('utility_box_01','',500),ccar=('covered_car','',9000),lpg=('small_lpg_tank','',700),crate=('plastic_crate_02','',650),carton=('cardboard_box_01','',500),
 bag=('trashbag','',700),bin=('metal_trash_can','rust',1300),pot=('brass_pot_01','',700),epot=('pot_enamel_01','',800),banana=('bananas','bananas_bunch',900),lychee=('food_lychee_01','',70),pom=('food_pomegranate_01','',140),
 pear=('food_pears_asian_01','_01_a',180),lime=('food_lime_01','',80),planter=('planter_box_01','',500),plant=('anthurium_botany_01','01_a',500),truck=('hand_truck','',1300),tyre=('old_tyre','',900),bowl=('wooden_bowl_02','',350),
 basket=('wicker_basket_01','',900),teapot=('tea_set_01','teapot_01',900),cup=('tea_set_01','cup_small_01',300),vase=('antique_ceramic_vase_01','',800),bvase=('brass_vase_01','',900),till=('CashRegister_01','',900),cstool=('chinese_stool','',500),ctable=('chinese_tea_table','',700),
 tube=('mounted_fluorescent_lights','lights_a',400),manhole=('water_manhole_cover','cover',500))
def main():
    os.makedirs(T+'p',exist_ok=True); lib={}; LT=[]; lay={}
    for n,(a,flt,tn) in W.items():
        reset(); f=glob.glob(D+a+'/1k/*.gltf')[0]; bpy.ops.import_scene.gltf(filepath=f); ms=[o for o in bpy.data.objects if o.type=='MESH']
        if flt: ms=[o for o in ms if flt in o.name and not (flt=='cover' and 'frame' in o.name)] or ms
        if a=='power_box_01' or a=='CashRegister_01': pass
        tot=sum(len(o.data.polygons) for o in ms); out=[]
        dg=None
        for o in ms:
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
            w=o.modifiers.new('w','WELD'); w.merge_threshold=1e-5; r=min(1,tn/max(tot,1)); d=o.modifiers.new('d','DECIMATE'); d.ratio=r
            dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh(); me.calc_loop_triangles(); M=np.array(o.matrix_world)
            nl=len(me.loops); vi=np.zeros(nl,int); me.loops.foreach_get('vertex_index',vi); co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)@M[:3,:3].T+M[:3,3]
            nn=np.zeros(nl*3); me.corner_normals.foreach_get('vector',nn); nn=nn.reshape(-1,3)@np.linalg.inv(M[:3,:3]); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)
            uv=np.zeros(nl*2); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); tl=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',tl); mi=np.zeros(len(me.loop_triangles),int); me.loop_triangles.foreach_get('material_index',mi)
            for k,m in enumerate(o.data.materials):
                t=tl.reshape(-1,3)[mi==k]
                if not len(t): continue
                key=a+'/'+m.name
                if key not in lay:
                    def tex(sub):
                        for nd in m.node_tree.nodes:
                            if nd.type=='TEX_IMAGE' and sub in nd.image.filepath+nd.image.name: return bpy.path.abspath(nd.image.filepath)
                    q=[tex(s) for s in('diff','nor_gl','arm')]; 
                    if not q[0]: q=[(glob.glob(D+a+'/1k/textures/*'+s+'*') or glob.glob(D+a+'/1k/*'+s+'*.jpg') or [None])[0] for s in('diff','nor_gl','arm')]
                    rd=lambda p,c:np.asarray(Image.open(p).convert('RGB').resize((512,512),Image.LANCZOS),np.float32)/255 if p else np.full((512,512,3),c,np.float32)
                    A,NN,AR=rd(q[0],.6),rd(q[1],.5),rd(q[2],.6); 
                    if not q[1]: NN[:]=.5
                    if not q[2]: AR[...,2]=0
                    if a=='food_lychee_01': pass
                    lay[key]=len(LT); LT.append((A*(.5+.5*AR[...,:1]),np.dstack([NN[...,:2],AR[...,1]]),float(AR[...,2].mean())))
                loops,inv=np.unique(t.ravel(),return_inverse=True); K=np.concatenate([np.round(co[vi[loops]],6),np.round(nn[loops],3),np.round(uv[loops],5)],1); u,ix,iv=np.unique(K,axis=0,return_index=True,return_inverse=True)
                out.append((u[:,:3],u[:,3:6],np.stack([u[:,6],1-u[:,7]],1),iv.ravel()[inv].reshape(-1,3),np.full(len(u),lay[key]),np.full(len(u),LT[lay[key]][2])))
        b=0; F=[]
        for q in out: F.append(q[3]+b); b+=len(q[0])
        P=np.concatenate([q[0] for q in out]); lo,hi=P.min(0),P.max(0); P-= [(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]]
        lib[n]=dict(P=P,N=np.concatenate([q[1] for q in out]),UV=np.concatenate([q[2] for q in out]),F=np.concatenate(F),L=np.concatenate([q[4] for q in out]),K=np.concatenate([q[5] for q in out]),R=np.ones(len(P)),size=(hi-lo).round(3).tolist())
        print(n,len(P),sum(map(len,F)),lib[n]['size'],flush=True)
    for i,(A,N,k) in enumerate(LT): Image.fromarray((np.clip(A,0,1)*255).astype(np.uint8)).save(f'{T}p/{i:02d}_a.png'); Image.fromarray((np.clip(N,0,1)*255).astype(np.uint8)).save(f'{T}p/{i:02d}_n.png')
    pickle.dump(lib,open(T+'props.pkl','wb')); print(len(LT),'layers')
main()
