"""A small mesh builder. Everything goes into groups of flat numpy arrays:
  w  walls and slabs, lit by a lightmap (every quad or sheet has its own chart)
  v  small or round things, lit per vertex       p  library props (their own texture array), lit per vertex
  s  sign faces (sign atlas)   g  glass   c  cables (centre line + side, widened on screen)   d  road markings"""
import numpy as np, math, random, json
from layers import IDX, SIZE
def rotz(a): c,s=math.cos(a),math.sin(a); M=np.eye(4); M[0,0]=c;M[0,1]=-s;M[1,0]=s;M[1,1]=c; return M
def rotx(a): c,s=math.cos(a),math.sin(a); M=np.eye(4); M[1,1]=c;M[1,2]=-s;M[2,1]=s;M[2,2]=c; return M
def roty(a): c,s=math.cos(a),math.sin(a); M=np.eye(4); M[0,0]=c;M[0,2]=s;M[2,0]=-s;M[2,2]=c; return M
def tr(x,y,z=0): M=np.eye(4); M[:3,3]=(x,y,z); return M
def scl(x,y=None,z=None): return np.diag([x,x if y is None else y,x if z is None else z,1.])
def hexc(h):
    if isinstance(h,str) and len(h)==4: h='#'+''.join(x*2 for x in h[1:])
    if isinstance(h,str): c=np.array([int(h[i:i+2],16) for i in(1,3,5)])/255.; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
    return np.asarray(h,float)
def norm(v): v=np.asarray(v,float); return v/max(np.linalg.norm(v),1e-9)
SIGNS=json.load(open('/home/claude/scratch/opus/tex/signs.json'))
class Geo:
    def __init__(s,seed=1): s.G={}; s.M=np.eye(4); s.st=[]; s.R=random.Random(seed); s.charts=[]; s.lights=[]; s.lib={}; s.parts={}; s.src=None
    def push(s,M): s.st.append(s.M); s.M=s.M@M; return s
    def pop(s): s.M=s.st.pop()
    def tp(s,p): p=np.asarray(p,float); return p@s.M[:3,:3].T+s.M[:3,3]
    def tn(s,n): 
        n=np.asarray(n,float)@np.linalg.inv(s.M[:3,:3]); return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
    def add(s,g,P,N,UV,F,layer=0,tint=(1,1,1),em=0,rough=.5,metal=0,chart=None,cuv=None,extra=None,raw=False):
        P=np.asarray(P,float).reshape(-1,3); n=len(P); N=np.broadcast_to(np.asarray(N,float),(n,3)); UV=np.asarray(UV,float).reshape(-1,2); F=np.asarray(F,int).reshape(-1,3)
        if not raw:
            P=s.tp(P); N=s.tn(N)
            if np.linalg.det(s.M[:3,:3])<0: F=F[:,::-1]
        t=np.broadcast_to(hexc(tint),(n,3)); q=s.G.setdefault(g,[])
        q.append(dict(P=P,N=N,UV=UV,F=F,L=np.full(n,IDX[layer] if isinstance(layer,str) else layer),T=t,E=np.broadcast_to(np.asarray(em,float),(n,)),R=np.broadcast_to(np.asarray(rough,float),(n,)),K=np.broadcast_to(np.asarray(metal,float),(n,)),ch=-1 if chart is None else chart,cuv=np.zeros((n,2)) if cuv is None else np.asarray(cuv,float),X=np.zeros((n,4)) if extra is None else np.asarray(extra,float),src=s.src))
    def chart(s,w,h,dens): s.charts.append((w,h,dens)); return len(s.charts)-1
    # ---- flat things ----
    def quad(s,a,b,c,d,layer='flat',tint=(1,1,1),g='w',uv=None,em=0,rough=.5,metal=0,rnd=True,dens=None,uvrot=False):
        """a b c d counter-clockwise seen from the front; a->b is the u direction, a->d the v direction"""
        a,b,c,d=[np.asarray(p,float) for p in(a,b,c,d)]; w=np.linalg.norm(b-a); h=np.linalg.norm(d-a); n=norm(np.cross(b-a,d-a))
        if uv is None:
            m=SIZE.get(layer,1.); o=(s.R.random(),s.R.random()) if rnd else (0,0); uv=np.array([[0,0],[w,0],[w,h],[0,h]])/m
            if uvrot: uv=uv[:,::-1]
            uv=uv+o
        else: u0,v0,u1,v1=uv; uv=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]]
        ch=cu=None
        if g=='w':
            if dens is None: z=s.tp((a+c)/2)[2]; dens=16 if z<5 else 9 if z<9 else 6
            ch=s.chart(w,h,dens); cu=[[0,0],[1,0],[1,1],[0,1]]
        s.add(g,[a,b,c,d],n,uv,[[0,1,2],[0,2,3]],layer,tint,em,rough,metal,ch,cu)
    def box(s,x0,x1,y0,y1,z0,z1,layer='flat',tint=(1,1,1),g='w',skip='',em=0,rough=.5,metal=0,uvrot=False):
        """faces: f(ront -y) b(ack +y) l(-x) r(+x) t(op) u(nder)"""
        k=dict(layer=layer,tint=tint,g=g,em=em,rough=rough,metal=metal,uvrot=uvrot)
        if 'f' not in skip: s.quad((x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1),**k)
        if 'b' not in skip: s.quad((x1,y1,z0),(x0,y1,z0),(x0,y1,z1),(x1,y1,z1),**k)
        if 'l' not in skip: s.quad((x0,y1,z0),(x0,y0,z0),(x0,y0,z1),(x0,y1,z1),**k)
        if 'r' not in skip: s.quad((x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1),**k)
        if 't' not in skip: s.quad((x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1),**k)
        if 'u' not in skip: s.quad((x0,y1,z0),(x1,y1,z0),(x1,y0,z0),(x0,y0,z0),**k)
    def rbox(s,x0,x1,y0,y1,z0,z1,r=.02,seg=2,layer='flat',tint=(1,1,1),g='v',**k):
        """a box with rounded edges (smooth normals)"""
        c=np.array([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2]); h=np.array([x1-x0,y1-y0,z1-z0])/2; r=min(r,*(h*.98)); i=h-r
        t=np.concatenate([-1+0*np.arange(seg+1),np.zeros(0)]); P=[];N=[];F=[];U=[]; m=SIZE.get(layer,1.)
        ang=np.linspace(-np.pi/4,0,seg+1); prof=[(-1,a) for a in ang]+[(1,-a) for a in ang[::-1]]
        for ax in range(3):
            u,v=(ax+1)%3,(ax+2)%3
            for sg in(-1,1):
                b=len(P)
                for (su,au) in prof:
                    for (sv,av) in prof:
                        d=np.zeros(3); d[ax]=sg; d[u]=math.tan(au); d[v]=math.tan(av); d/=np.linalg.norm(d); p=np.zeros(3); p[ax]=sg*i[ax]; p[u]=su*i[u]; p[v]=sv*i[v]; p=p+d*r; P.append(c+p); N.append(d); U.append((p[u]/m,p[v]/m))
                q=len(prof)
                for a in range(q-1):
                    for e in range(q-1):
                        A=[b+a*q+e,b+(a+1)*q+e,b+(a+1)*q+e+1,b+a*q+e+1]; 
                        if sg<0: A=A[::-1]
                        F+=[[A[0],A[1],A[2]],[A[0],A[2],A[3]]]
        s.add(g,P,N,U,F,layer,tint,**k)
    # ---- round things ----
    def tube(s,path,r,seg=8,layer='flat',tint=(1,1,1),g='v',closed=False,caps=False,**k):
        P=np.asarray(path,float); n=len(P); T=np.gradient(P,axis=0) if not closed else np.roll(P,-1,0)-np.roll(P,1,0); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9)
        up=np.array([0,0,1.]) if abs(T[0][2])<.9 else np.array([1.,0,0]); X=np.zeros_like(P); x=norm(np.cross(up,T[0]))
        for i in range(n): x=norm(x-T[i]*np.dot(x,T[i])); X[i]=x
        Y=np.cross(T,X); a=np.linspace(0,2*np.pi,seg+1); R=np.broadcast_to(np.asarray(r,float),(n,)); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))])
        N=X[:,None]*np.cos(a)[None,:,None]+Y[:,None]*np.sin(a)[None,:,None]; V=P[:,None]+N*R[:,None,None]; m=SIZE.get(layer,1.)
        U=np.stack(np.broadcast_arrays((a/(2*np.pi)*max(1,round(2*np.pi*R.mean()/m*2)/2))[None],(L/m)[:,None]),-1); q=seg+1; F=[]
        rn=n if closed else n-1
        for i in range(rn):
            for j in range(seg): A=i*q+j; B=((i+1)%n)*q+j; F+=[[A,A+1,B+1],[A,B+1,B]]
        s.add(g,V.reshape(-1,3),N.reshape(-1,3),U.reshape(-1,2),F,layer,tint,**k)
        if caps:
            for i,sg in((0,-1),(n-1,1)):
                ring=V[i,:-1]; f=[[0,j+1,j] if sg>0 else [0,j,j+1] for j in range(1,seg-1)]; f=[x[::-1] for x in f]; s.add(g,ring,T[i]*sg,ring[:,:2]/m,f,layer,tint,**k)
    def cyl(s,a,b,r,seg=12,r2=None,caps=True,**k): s.tube([a,b],[r,r if r2 is None else r2],seg,caps=caps,**k)
    def lathe(s,prof,seg=16,layer='flat',tint=(1,1,1),g='v',sharp=35,arc=2*np.pi,**k):
        """prof: [(radius, z)...] bottom to top about the local z axis"""
        pr=np.asarray(prof,float); d=np.diff(pr,axis=0); nn=np.stack([d[:,1],-d[:,0]],1); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)
        a=np.linspace(0,arc,seg+1); L=np.concatenate([[0],np.cumsum(np.linalg.norm(d,axis=1))]); m=SIZE.get(layer,1.); P=[];N=[];U=[];F=[]; cs=math.cos(math.radians(sharp))
        for i in range(len(pr)-1):
            n0=norm(nn[i]+nn[i-1]) if i>0 and np.dot(nn[i],nn[i-1])>cs else nn[i]; n1=norm(nn[i]+nn[i+1]) if i<len(nn)-1 and np.dot(nn[i],nn[i+1])>cs else nn[i]; b=len(P)
            for (rr,z),nq,l in((pr[i],n0,L[i]),(pr[i+1],n1,L[i+1])):
                for t in a: P.append((rr*math.cos(t),rr*math.sin(t),z)); N.append((nq[0]*math.cos(t),nq[0]*math.sin(t),nq[1])); U.append((t*max(pr[:,0])/m,l/m))
            for j in range(seg): F+=[[b+j,b+j+1,b+seg+2+j],[b+j,b+seg+2+j,b+seg+1+j]]
        s.add(g,P,N,U,F,layer,tint,**k)
    def sphere(s,c,r,seg=12,rings=8,**k):
        s.push(tr(*c)); s.push(scl(*(r if hasattr(r,'__len__') else (r,r,r)))); t=np.linspace(-np.pi/2,np.pi/2,rings+1); s.lathe([(max(math.cos(a),1e-4),math.sin(a)) for a in t],seg,sharp=80,**k); s.pop(); s.pop()
    def prism(s,poly,y0,y1,layer='flat',tint=(1,1,1),g='v',smooth=False,caps=True,**k):
        """a polygon in the xz plane (counter-clockwise seen from -y) pulled along y"""
        p=np.asarray(poly,float); n=len(p); m=SIZE.get(layer,1.); d=np.roll(p,-1,0)-p; nn=np.stack([d[:,1],-d[:,0]],1); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9); L=0
        for i in range(n):
            j=(i+1)%n; na=nb=nn[i]
            if smooth: na=norm(nn[i]+nn[i-1]) if np.dot(nn[i],nn[i-1])>.6 else nn[i]; nb=norm(nn[i]+nn[j]) if np.dot(nn[i],nn[j])>.6 else nn[i]
            l=np.linalg.norm(d[i]); a,b=p[i],p[j]
            s.add(g,[(a[0],y0,a[1]),(b[0],y0,b[1]),(b[0],y1,b[1]),(a[0],y1,a[1])],[(na[0],0,na[1]),(nb[0],0,nb[1]),(nb[0],0,nb[1]),(na[0],0,na[1])],np.array([[L,y0],[L+l,y0],[L+l,y1],[L,y1]])/m,[[2,1,0],[3,2,0]],layer,tint,**k); L+=l
        if caps:
            f=tri(p); P0=np.stack([p[:,0],np.full(n,y0),p[:,1]],1); P1=P0.copy(); P1[:,1]=y1
            s.add(g,P0,(0,-1,0),p/m,f,layer,tint,**k); s.add(g,P1,(0,1,0),p/m,[x[::-1] for x in f],layer,tint,**k)
    def sheet(s,P,UV,layer,tint=(1,1,1),g='w',dens=16,N=None,chart=None,cuv=None,**k):
        """a grid of points P[i][j]; one chart for all of it"""
        P=np.asarray(P,float); n,m=P.shape[:2]
        if N is None: du=np.gradient(P,axis=1); dv=np.gradient(P,axis=0); N=np.cross(du,dv); N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-9)
        w=np.linalg.norm(np.diff(P,axis=1),axis=2).sum(1).max(); h=np.linalg.norm(np.diff(P,axis=0),axis=2).sum(0).max()
        if g=='w' and chart is None: chart=s.chart(w,h,dens)
        if cuv is None: cuv=np.stack(np.meshgrid(np.linspace(0,1,m),np.linspace(0,1,n)),-1)
        F=[]; 
        for i in range(n-1):
            for j in range(m-1): A=i*m+j; F+=[[A,A+1,A+m+1],[A,A+m+1,A+m]]
        t=np.asarray(tint) if not isinstance(tint,str) else hexc(tint); t=t.reshape(-1,3) if t.ndim==3 else t
        s.add(g,P.reshape(-1,3),np.broadcast_to(N,P.shape).reshape(-1,3),np.asarray(UV).reshape(-1,2),F,layer,t,chart=chart if g=='w' else None,cuv=np.asarray(cuv).reshape(-1,2),**k); return chart
    # ---- special ----
    def sign(s,name,x0,z0,w=None,h=None,y=0,back=False,em=None,g='s'):
        """a sign face in the xz plane at y, facing -y (or +y when back)"""
        q=SIGNS[name]; w=w or q['w']; h=h or q['h']; u0,v0,u1,v1=q['u0'],q['v0'],q['u1'],q['v1']; x1=x0+w; z1=z0+h
        if back: P=[(x1,y,z0),(x0,y,z0),(x0,y,z1),(x1,y,z1)]; n=(0,1,0)
        else: P=[(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)]; n=(0,-1,0)
        s.add(g,P,n,[(u0,v1),(u1,v1),(u1,v0),(u0,v0)],[[0,1,2],[0,2,3]],q['page'],(1,1,1),q['em'] if em is None else em)
    def cable(s,a,b,sag,r=.012,n=10,raw=False):
        a,b=(np.asarray(a,float),np.asarray(b,float)) if raw else (s.tp(a),s.tp(b)); t=np.linspace(0,1,n+1)[:,None]; P=a*(1-t)+b*t; P[:,2]-=(4*sag*t*(1-t))[:,0]
        T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); V=np.repeat(P,2,0); X=np.zeros((2*(n+1),4)); X[:,:3]=np.repeat(T,2,0); X[:,3]=np.tile([-r,r],n+1); F=[]
        for i in range(n): F+=[[2*i,2*i+1,2*i+3],[2*i,2*i+3,2*i+2]]
        s.add('c',V,(0,0,1),np.zeros((len(V),2)),F,0,(.02,.02,.022),extra=X,raw=True)
    def light(s,kind,p,power,color,size=.3,size2=None,dirn=(0,0,-1)): s.lights.append(dict(kind=kind,p=s.tp(p).tolist(),power=power,color=list(hexc(color)),size=size,size2=size2,dir=(np.asarray(dirn,float)@s.M[:3,:3].T).tolist(),x=(s.M[:3,0]/np.linalg.norm(s.M[:3,0])).tolist()))
    def inst(s,name,M=None,tint=(1,1,1),g='p'):
        q=s.lib[name]; 
        if M is not None: s.push(M)
        o=s.src; s.src=('lib',name,s.M.copy(),hexc(tint)); s.add(g,q['P'],q['N'],q['UV'],q['F'],q['L'],tint,rough=q.get('R',1),metal=q.get('K',0)); s.src=o
        if M is not None: s.pop()
    def part(s,key,fn):
        """something that stands in the street many times over: built once, then placed (its geometry is shared in the download)"""
        if key not in s.parts:
            t=Geo(len(s.parts)+77); t.lib=s.lib; t.parts=s.parts; fn(t); r={}
            for g in t.G:
                if g in('v','p','h') : r[g]=[q for q in t.G[g] if q['src'] is None]
            s.parts[key]=dict(t=t,m={g:Geo.join(r[g]) for g in r if r[g]})
        q=s.parts[key]; t=q['t']
        for g,m in q['m'].items(): s.src=(g,key,s.M.copy(),np.ones(3)); s.add(g,m['P'],m['N'],m['UV'],m['F'],m['L'],m['T'],m['E'],m['R'],m['K']); s.src=None
        for g in t.G:
            for a in t.G[g]:
                if g in q['m'] and a['src'] is None: continue
                b=dict(a); b['P']=s.tp(a['P']); b['N']=s.tn(a['N'])
                if g=='c': b['X']=a['X'].copy(); b['X'][:,:3]=a['X'][:,:3]@s.M[:3,:3].T
                if a['src']: b['src']=(a['src'][0],a['src'][1],s.M@a['src'][2],a['src'][3])
                if a['ch']>=0: s.charts.append(t.charts[a['ch']]); b['ch']=len(s.charts)-1
                s.G.setdefault(g,[]).append(b)
        for l in t.lights: l=dict(l); l['p']=s.tp(l['p']).tolist(); l['dir']=(np.array(l['dir'])@s.M[:3,:3].T).tolist(); l['x']=(np.array(l['x'])@s.M[:3,:3].T).tolist(); s.lights.append(l)
    @staticmethod
    def join(L):
        o={}; b=0; F=[]
        for q in L: F.append(q['F']+b); b+=len(q['P'])
        for k in('P','N','UV','L','T','E','R','K','cuv','X'): o[k]=np.concatenate([q[k] for q in L])
        o['F']=np.concatenate(F); return o
    def merged(s,g):
        o={}; b=0; F=[]; C=[]
        for q in s.G.get(g,[]): F.append(q['F']+b); C.append(np.full(len(q['P']),q['ch'])); b+=len(q['P'])
        for k in('P','N','UV','L','T','E','R','K','cuv','X'): o[k]=np.concatenate([q[k] for q in s.G[g]])
        o['F']=np.concatenate(F); o['ch']=np.concatenate(C); return o
def shared(fn,key,place=None):
    """wrap a builder so that repeated calls reuse one part; key(g, *args) -> (variant key, args to build it with)"""
    def w(g,*a,**k):
        ky,aa=key(g,*a,**k); M=place(*a) if place else None
        if M is not None: g.push(M)
        g.part((fn.__name__,)+ky,lambda t:fn(t,*aa)); 
        if M is not None: g.pop()
    return w
def tri(p):
    """ear clipping"""
    idx=list(range(len(p))); f=[]; area=lambda a,b,c:(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]); it=0
    while len(idx)>3 and it<5000:
        ok=False
        for k in range(len(idx)):
            i,j,l=idx[k-1],idx[k],idx[(k+1)%len(idx)]
            if area(p[i],p[j],p[l])<=1e-12: continue
            if any(area(p[i],p[j],p[q])>=0 and area(p[j],p[l],p[q])>=0 and area(p[l],p[i],p[q])>=0 for q in idx if q not in(i,j,l)): continue
            f.append([i,j,l]); idx.pop(k); ok=True; break
        it+=1
        if not ok: idx.pop(0)
    f.append(idx[:3]); return f
def pack(charts,P=2048,pages=2,pad=2,scale=1.):
    """shelf-pack the charts; returns page, x, y, w, h (texels) for each"""
    q=[(max(2,int(round(w*d*scale))),max(2,int(round(h*d*scale)))) for w,h,d in charts]; rot=[h>w for w,h in q]; out=[None]*len(q); order=sorted(range(len(q)),key=lambda i:-min(q[i])); x=y=sh=0; pg=0
    for i in order:
        w,h=q[i]; 
        if rot[i]: w,h=h,w
        w=min(w,P-2*pad); 
        if x+w+2*pad>P: x=0;y+=sh;sh=0
        if y+h+2*pad>P: pg+=1;x=y=sh=0
        out[i]=(pg,x+pad,y+pad,w,h,rot[i]); x+=w+2*pad; sh=max(sh,h+2*pad)
    return out,pg+1,(y+sh)/P
