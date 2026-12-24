"""Turn the baked scene into raw little-endian blocks + a json index, for pack.mjs to compress."""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
import numpy as np, pickle, json, os; from scipy.spatial import cKDTree
import place; from crowd import *
T='/home/claude/scratch/opus/tex/'; OUT='/home/claude/scratch/opus/raw/'; os.makedirs(OUT,exist_ok=True)
S=pickle.load(open(T+'scene.pkl','rb')); M,G,parts=S['M'],S['G'],S['parts']; IR={k:np.load(T+f'irr_{k}.npy') for k in('v','p','h','d')} if os.path.exists(T+'irr_h.npy') else None
IRR=float(os.environ.get('IRR','6')) # range of the light encoding
B=[]; J=dict(blocks=[],shared={},inst=[],loose=[],irrRange=IRR); fb=open(OUT+'blocks.bin','wb'); off=0
def blk(a,stride=None,mode='ATTRIBUTES'):
    """stride-4 aligned vertex stream, or an index list"""
    global off; a=np.ascontiguousarray(a); b=a.tobytes(); J['blocks'].append(dict(o=off,n=len(b),count=len(a),stride=a.itemsize*(a.shape[1] if a.ndim>1 else 1),mode=mode,t=a.dtype.str[1:])); fb.write(b); off+=len(b); return len(J['blocks'])-1
yup=lambda P:np.stack([P[:,0],P[:,2],-P[:,1]],1)
def encT(t): return np.clip(np.sqrt(np.clip(t,0,2)/2)*255+.5,0,255).astype(np.uint8)
def encI(i): q=np.sqrt(np.clip(i,0,IRR)/IRR)*255; return np.clip(np.round(q/3)*3,0,255).astype(np.uint8) # 85 steps: smoother than the eye at this brightness, and packs a third smaller
def encE(e): return np.clip(np.sqrt(np.clip(e,0,32)/32)*127+.5,0,127).astype(np.int8)
def weld(o):
    """vertices that share a place and a facing but were split for a texture seam"""
    return np.unique(np.concatenate([np.round(o['P']*2000),np.round(o['N']*6)],1).astype(np.int32),axis=0,return_inverse=True)[1].ravel()
def smooth_w(I,o,F,**k):
    w=weld(o); n=np.bincount(w)[:,None]; J_=np.stack([np.bincount(w,I[:,c]) for c in range(I.shape[1])],1)/n; f=w[F]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; return smooth_irr(J_,f,**k)[w]
def smooth_irr(I,F,k=.35,it=1):
    """take the sampling noise off the vertex light: ease every vertex towards its neighbours"""
    I=np.log1p(I*8)
    for _ in range(it):
        a=np.zeros_like(I); n=np.zeros(len(I)); 
        for x,y in((0,1),(1,2),(2,0)): np.add.at(a,F[:,x],I[F[:,y]]); np.add.at(n,F[:,x],1); np.add.at(a,F[:,y],I[F[:,x]]); np.add.at(n,F[:,y],1)
        n=np.maximum(n,1)[:,None]; I=I*(1-k)+k*a/n
    return np.expm1(I)/8
def order(F,n):
    """first-use order for the vertices (helps the codec)"""
    f=F.ravel(); u,ix=np.unique(f,return_index=True); o=u[np.argsort(ix)]; r=np.zeros(n,int); r[o]=np.arange(len(o)); return o,r[f].reshape(-1,3)
def vb(o,ix,uvs,flipv,lo,sc,irr=None,lm=None):
    """the common vertex record -> blocks: pos i16x4 (w = layer), nrm i8x4 (w = glow), uv i16x4 (zw = metal, page), tint u8x4 (a = rough), light u8x4 / lightmap u16x2"""
    P=yup(o['P'][ix]); q=np.clip(np.round((P-lo)/sc*65535-32768),-32768,32767).astype(np.int16); p4=np.concatenate([q,o['L'][ix][:,None].astype(np.int16)],1); N=yup(o['N'][ix]); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); n4=np.concatenate([np.round(N*127).astype(np.int8),encE(o['E'][ix])[:,None]],1)
    uv=o['UV'][ix].copy(); 
    if flipv: uv[:,1]=-uv[:,1]
    u4=np.concatenate([np.clip(np.round(uv/uvs*32767),-32767,32767).astype(np.int16),np.round(np.clip(o['K'][ix],0,1)*32767).astype(np.int16)[:,None],(o['pg'][ix]*32767 if 'pg' in o else np.zeros(len(ix))).astype(np.int16)[:,None]],1); t4=np.concatenate([encT(o['T'][ix]),np.clip(o['R'][ix]*255+.5,0,255).astype(np.uint8)[:,None]],1)
    r=[blk(p4),blk(n4),blk(u4),blk(t4)]
    if lm is not None: r.append(blk(np.clip(np.round(lm[ix]*65535),0,65535).astype(np.uint16)))
    if irr is not None: r.append(blk(np.concatenate([encI(irr[ix]),np.full((len(ix),1),255,np.uint8)],1)))
    return r
def wrapuv(o,F):
    """bring each triangle patch's tiling uv near zero, so 16 bits are enough"""
    uv=o['UV'].copy(); n=len(uv); par=np.arange(n)
    def f(x):
        while par[x]!=x: par[x]=par[par[x]]; x=par[x]
        return x
    for a,b,c in F: ra,rb,rc=f(a),f(b),f(c); par[rb]=ra; par[rc]=ra
    r=np.array([f(i) for i in range(n)]); u,iv=np.unique(r,return_inverse=True); mid=np.stack([np.bincount(iv,uv[:,k])/np.bincount(iv) for k in(0,1)],1); return uv-np.round(mid)[iv]
CH=24.; SOF=-60.
sof=lambda c:float(np.arctan2(c[1],c[0]+place.RAD)*place.RAD) # metres along the road of a point
chunk=lambda s:int(np.clip((s-SOF)//CH,0,10))
UVS=dict(w=16,v=16,p=2,h=2,s=2,d=64,g=16,k=16)
# ---- shared parts
def share(name,o,F,g,extra=None):
    ix,F2=order(F,len(o['P'])); P=yup(o['P'][ix]); lo,hi=P.min(0),P.max(0); sc=float((hi-lo).max()*1.0001); r=vb(o,ix,UVS[g],g=='v',lo,sc); d=dict(g=g,lo=lo.tolist(),sc=sc,b=r,i=blk(F2.astype(np.uint32).ravel(),mode='TRIANGLES'),n=len(ix),r=float(np.linalg.norm(hi-lo))); d.update(extra or {}); J['shared'][name]=d; return ix
def nolash(q): m=np.array(['lash' in x.lower() or x=='Skin details' for x in q['mats']]); return q['F'][~m[q['mat'][q['F'][:,0]]]] # lashes and the make-up overlay are soft films over the skin: cut hard they turn into black smears
def faces(q,P,N,I):
    isf=lambda i:any(t in q['mats'][i] for t in('Skin','Eye','Mouth','Teeth')); f=np.isin(q['mat'],[i for i in range(len(q['mats'])) if isf(i)]); h=f&(q['P'][:,2]>q['P'][:,2].max()-.31); hair=np.isin(q['mat'],[i for i,m in enumerate(q['mats']) if m.startswith('Hair')])
    if not hair.any() or not h.any(): return I
    o=(q['P'][:,2]>q['P'][:,2].max()-.75)&~f; A=np.concatenate([np.ones((len(N),1)),N],1); w=o.astype(float); c=None
    for _ in range(6): # lean towards the lit side of the scatter: creases and folds are not the light we want
        c=np.linalg.lstsq(A[o]*w[o,None],I[o]*w[o,None],rcond=None)[0]; r=(I-A@c).mean(1); w=np.where(r>0,1.,.35)
    e=np.maximum(A@c,.02)*.88; yc=np.median(q['P'][q['P'][:,2]>q['P'][:,2].max()-.2,1]); e=e*np.clip((yc+.015-q['P'][:,1])/.03,0,1)[:,None]; J_=I.copy(); J_[h]=np.maximum(I[h],e[h]*np.clip(.62+.38*(q['P'][h,2]-(q['P'][:,2].max()-.31))/.12,.62,1)[:,None]); return J_
SH={}; lib=pickle.load(open(T+'props.pkl','rb'))
OUT_=lambda q:q['src'] and q['src'][0]=='h' and abs(float(np.hypot(q['c'][0]+place.RAD,q['c'][1])-place.RAD))<place.HR+place.SW
used={(q['src'][0],q['src'][1]) for k in G for q in G[k] if q['src'] and not OUT_(q)}
for k,n in sorted(used,key=str):
    nm=f'{k}|{n}'
    if k=='lib': o=dict(lib[n]); o['T']=np.ones((len(o['P']),3)); o['E']=np.zeros(len(o['P'])); SH[(k,n)]=(nm,share(nm,o,o['F'],'p'))
    elif k=='h':
        q=person(n); o=dict(P=q['P'],N=q['N'],UV=q['UV'],L=np.full(len(q['P']),HI[n]),T=np.ones((len(q['P']),3)),E=np.zeros(len(q['P'])),R=q['R'],K=q['K']); ix=share(nm,o,nolash(q),'h'); l=q['lo']; o2=dict(P=l['P'],N=l['N'],UV=l['UV'],L=np.full(len(l['P']),HI[n]),T=np.ones((len(l['P']),3)),E=np.zeros(len(l['P'])),R=l['R'],K=l['K']); ix2=share(nm+'|lo',o2,nolash(l),'h')
        near=cKDTree(q['P'][ix]).query(l['P'][ix2])[1]; J['shared'][nm]['lo_']=nm+'|lo'; J['shared'][nm+'|lo']['map']=blk(near.astype(np.uint32),mode='INDICES'); SH[(k,n)]=(nm,ix)
    else:
        o=dict(parts[n][k]); o['UV']=wrapuv(o,o['F']) if k=='v' else o['UV']; SH[(k,n)]=(nm,share(nm,o,o['F'],k))
# ---- instances and loose geometry
irrs=[]; io=0
loose={}; CAST=[]; CLIP=dict(tourist_f='photo',texting_m='text',uncle='look',cook_f='cook',cook_m='cook',diner1='eat',diner4='eat',diner2='sit',diner3='sit',talk_f='gest',talk_m='talk',phone_m='phone',clerk_f='clerk',clerk_m='clerk')
latof=lambda c:float(np.hypot(c[0]+place.RAD,c[1])-place.RAD)
VEH=[(q['src'][2],np.array(q['src'][2])[:3,3],2.45 if q['src'][1][0]!='bike' else 1.05) for q in G['v'] if q['src'] and q['src'][1][0] in('taxi','green_tuk','bike')]; VI={}
def vehof(q): # number plates, roof signs and glass that belong to a parked vehicle go with it when it is shoved
    if q['c'][2]>2.1: return None
    b=[(np.linalg.norm(q['c'][:2]-c[:2]),i) for i,(m,c,r) in enumerate(VEH) if np.linalg.norm(q['c'][:2]-c[:2])<r]; return min(b)[1] if b else None
OUT_=lambda q:q['src'] and q['src'][0]=='h' and abs(latof(q['c']))<place.HR+place.SW
for g in G:
    if g in('p','v','h'):
        I=smooth_w(IR[g],M[g],M[g]['F'],it=3 if g!='h' else 4) if IR else np.full((len(M[g]['P']),3),.4)
        if g=='h': # the bake saw hair cards as solid, so faces under a fringe came out black: judge each person's light from the open parts of the body
            vo=0
            for q in G[g]:
                n=q['n']
                if q['src']: I[vo:vo+n]=faces(person(q['src'][1]),M[g]['P'][vo:vo+n],M[g]['N'][vo:vo+n],I[vo:vo+n])
                vo+=n
        if g=='v': # car bodies show every blotch: ease their light much further
            vo=fo=0
            for q in G[g]:
                n,f=q['n'],q['f']
                if q['src'] and q['src'][1][0] in('taxi','green_tuk','bike'): o_={k:M[g][k][vo:vo+n] for k in('P','N')}; I[vo:vo+n]=smooth_w(I[vo:vo+n],o_,M[g]['F'][fo:fo+f]-vo,k=.55,it=14)
                vo+=n; fo+=f
    else: I=IR['d'] if g=='d' and IR else None
    vo=fo=0
    for q in G[g]:
        n,f=q['n'],q['f']; s=sof(q['c']); c=chunk(s)
        if OUT_(q): m=q['src'][2]; A=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1.]]); m=A@m@np.linalg.inv(A); CAST.append(dict(who=q['src'][1],clip=CLIP[q['src'][1]],m=[round(float(x),4) for x in m[:3].T.ravel()]))
        elif q['src']:
            if q['src'][0]=='v' and q['src'][1][0] in('taxi','green_tuk','bike'): VI[[i for i,(m_,c_,r_) in enumerate(VEH) if np.allclose(m_,q['src'][2])][0]]=len(J['inst'])
            nm,ix=SH[(q['src'][0],q['src'][1])]; m=q['src'][2]; A=np.array([[1,0,0,0],[0,0,1,0],[0,-1,0,0],[0,0,0,1.]]); m=A@m@np.linalg.inv(A); irrs.append(encI(I[vo:vo+n][ix])); J['inst'].append([nm,[round(float(x),5) for x in m[:3].T.ravel()],[round(float(x),3) for x in q['src'][3]],io,c]); io+=len(ix)
        else: loose.setdefault((g,c if g!='k' else 0,(0 if g!='v' else 1 if q['d']<.75 else 2 if q['d']<1.9 else 0),vehof(q) if g in('s','g') else None),[]).append((vo,n,fo,f))
        vo+=n; fo+=f
    if g in('p','v','h','d'): M[g]['I']=I
for (g,c,small,vh),L in sorted(loose.items(),key=str):
    o=M[g]; vi=np.concatenate([np.arange(a,a+n) for a,n,_,_ in L]); F=np.concatenate([o['F'][b:b+f] for _,_,b,f in L]); r=np.zeros(len(o['P']),int); r[vi]=np.arange(len(vi)); F=r[F]; q={k:o[k][vi] for k in o if k!='F' and len(o[k])==len(o['P'])}
    if g in('w','v','k'): q['UV']=wrapuv(q,F)
    ix,F=order(F,len(vi)); P=yup(q['P'][ix]); lo,hi=P.min(0),P.max(0); sc=float((hi-lo).max()*1.0001); d=dict(g=g,c=c,small=small,lo=lo.tolist(),sc=sc,n=len(ix))
    if vh is not None: d['veh']=VI[vh]
    d['b']=vb(q,ix,UVS.get(g,16),g in('w','v','k','d'),lo,sc,irr=q.get('I'),lm=q.get('lm')); d['i']=blk(F.astype(np.uint32).ravel(),mode='TRIANGLES')
    if g=='c': X=q['X'][ix]; x=yup(X[:,:3]); d['x']=blk(np.concatenate([np.round(x*32767),np.round(X[:,3:4]/.05*32767)],1).astype(np.int16))
    J['loose'].append(d)
J['irr']=blk(np.concatenate([np.concatenate(irrs),np.full((io,1),255,np.uint8)],1))
if IR:
    pm=np.load(T+'probe_meta.npy'); ns,s0,ds,nl,nz=int(pm[0]),pm[1],pm[2],int(pm[3]),int(pm[4]); p=np.load(T+'irr_pr.npy').reshape(nz,nl,ns,6,3,3).mean(4); J['probe']=dict(ns=ns,s0=float(s0),ds=float(ds),nl=nl,nz=nz,lats=[-9.0,-6.2,-3.2,0,3.2,6.2,9.0],b=blk(np.concatenate([encI(p.reshape(-1,3)),np.full((nz*nl*ns*6,1),255,np.uint8)],1)))
J['uvs']=UVS; J['park']=S['park']; J['road']=dict(R=place.RAD,HR=place.HR,SW=place.SW,KH=place.KH,CH=CH,SOF=SOF)
exec(open('/home/claude/scratch/opus/build/export_people.py').read())
exec(open('/home/claude/scratch/opus/build/export_dyn.py').read()) if os.path.exists(T+'dyn.pkl') else None
fb.close(); json.dump(J,open(OUT+'index.json','w')); print('raw MB',off/1e6,'instances',len(J['inst']),'irr verts',io,'loose',len(J['loose']))
