"""contact sheet: python3 seepeople.py out.png who:clip:t[:yaw] ...   (skinned with the page's own method)"""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from preview import *; import pickle; from crowd import HI
from mathutils import Quaternion
C=pickle.load(open('/home/claude/scratch/opus/people/clips.pkl','rb')); 
def skin(n,clip,t,lo=False):
    q=pickle.load(open(f'/home/claude/scratch/opus/people/{n}.pkl','rb')); m=q['lo'] if lo else q; c=C['clips'][clip]; i=t*len(c['q']); i0=int(i)%len(c['q']); qs=c['q'][i0]; h=c['h'][i0]; ix=[C['names'].index(b) for b in q['bones']]
    D=[np.array(Quaternion((w,x,-z,y)).to_matrix()) for w,x,y,z in qs[ix]]; J=q['J']; P=np.zeros_like(J)
    for b,p in enumerate(q['parent']): P[b]=J[b]+np.array([h[0],-h[2],h[1]])*J[0,2] if p<0 else P[p]+D[p]@(J[b]-J[p])
    X,N=m['R0'],m['RN']; o=np.zeros_like(X); on=o.copy()
    for k in range(4):
        for b in np.unique(m['bi'][:,k]): s=m['bi'][:,k]==b; o[s]+=m['bw'][s,k:k+1]*((X[s]-J[b])@D[b].T+P[b]); on[s]+=m['bw'][s,k:k+1]*(N[s]@D[b].T)
    return dict(P=o,N=on,UV=m['UV'],F=m['F'],L=np.full(len(o),HI[n]),T=np.ones((len(o),3)),E=np.zeros(len(o)),R=m['R'],K=m['K'])
if __name__=='__main__':
    out=sys.argv[1]; items=sys.argv[2:]; reset(); W=0
    face=os.environ.get('FACE'); st=1.05 if not face else .42
    for i,a in enumerate(items):
        n,c,t,*r=a.split(':'); o=skin(n,c,float(t),'LO' in os.environ); y=math.radians(float(r[0]) if r else 25); R=np.array([[math.cos(y),-math.sin(y),0],[math.sin(y),math.cos(y),0],[0,0,1]]); o['P']=o['P']@R.T+np.array([i*st,0,0]); o['N']=o['N']@R.T; b=mesh(f'{i}_{n}',o,True,'h')
        for m in b.data.materials: t_=m.node_tree; im=[x for x in t_.nodes if x.type=='TEX_IMAGE'][0]; t_.links.new(im.outputs[1],t_.nodes['Principled BSDF'].inputs['Alpha'])
    w=(len(items)-1)*st; bpy.ops.mesh.primitive_plane_add(size=60); world((.5,.5,.55),.7); area((w/2-3,-5,4),(w/2,0,1),3,420,(1,.95,.9)); area((w/2+4,3,3),(w/2,0,1),2,250,(.8,.9,1)); hh=1.42 if face else .95
    c=cam((w/2,-8,hh+.1),(w/2,0,hh)); c.data.type='ORTHO'; c.data.ortho_scale=w+st; s=setup(16,(min(1900,int(len(items)*(260 if not face else 380))),560 if not face else 480)); s.view_settings.view_transform='Standard'; s.view_settings.exposure=-.6; shot(out)
