"""Turn round any patch that was wound inside out: the right side of a panel is the one that sees more sky."""
import bpy, numpy as np, math
from mathutils.bvhtree import BVHTree; from mathutils import Vector
def orient(groups,G,offs=None,n=10,nd=18):
    P=[];F=[];b=0
    for k in groups:
        for q in G.get(k,[]): o=(offs or {}).get(k,(0,0,0)); P.append(q['P']+np.array(o)); F.append(q['F']+b); b+=len(q['P'])
    P=np.concatenate(P); F=np.concatenate(F); T=BVHTree.FromPolygons([tuple(p) for p in P],[tuple(int(i) for i in f) for f in F]); r=np.random.default_rng(3); cnt=0
    def vis(c,m):
        h=0
        for _ in range(nd):
            d=r.normal(size=3); d/=np.linalg.norm(d); d=d if d@m>0 else -d; d=d+m*.6; d/=np.linalg.norm(d)
            hit=T.ray_cast(Vector(c+m*.004),Vector(d)); h+=1 if hit[0] is None else min(1,hit[3]/1.2)*.8
        return h/nd
    for k in groups:
        for q in G.get(k,[]):
            f=q['F']; 
            if len(f)<2 : continue
            o=np.array((offs or {}).get(k,(0,0,0))); s=f[r.integers(0,len(f),n)]; A,B,C=[q['P'][s[:,i]]+o for i in range(3)]; N=np.cross(B-A,C-A); L=np.linalg.norm(N,axis=1); ok=L>1e-9; 
            if not ok.any(): continue
            c=((A+B+C)/3)[ok]; N=N[ok]/L[ok][:,None]; a=np.mean([vis(x,m) for x,m in zip(c,N)]); z=np.mean([vis(x,-m) for x,m in zip(c,N)])
            if z>a+.12: q['F']=f[:,::-1].copy(); q['N']=-q['N']; cnt+=1
            else: # the winding may be right while the shading normals point the other way
                vn=(q['N'][s[ok][:,0]]*N).sum(1).mean()
                if vn<0: q['N']=-q['N']
    return cnt
