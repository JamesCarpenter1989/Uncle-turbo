import numpy as np, cv2, os, sys, inspect, pyoidn
from PIL import Image
T='/home/claude/scratch/opus/tex/'; O='/home/claude/uncle-turbo/opus/data/'; IRR=float(os.environ.get('IRR','6'))
def dn(a):
    k={}; ps=inspect.signature(pyoidn.denoise).parameters
    if 'hdr' in ps: k['hdr']=True
    if 'filter_type' in ps: k['filter_type']='RTLightmap'
    return np.asarray(pyoidn.denoise(np.ascontiguousarray(a.astype(np.float32)),**k))
import pickle
sys.path.insert(0,'/home/claude/scratch/opus/build'); import place
RC,_,_=place.pack(place.everything().charts,2048,scale=.86)
def charts(raw,den,pg,k=1):
    """the denoiser works across the whole page; for narrow strips that would mix in their neighbours, so those are only smoothed inside themselves"""
    out=den.copy(); H,W=raw.shape[:2]
    for (p,x,y,w,h,_) in RC:
        if p!=pg or min(w,h)*k>=24: continue
        x0,y0=int(x*k),int(y*k); x1,y1=max(x0+1,int(np.ceil((x+w)*k))),max(y0+1,int(np.ceil((y+h)*k))); a=np.log1p(raw[y0:y1,x0:x1]*8); a=cv2.GaussianBlur(a,(0,0),2.2 if min(w,h)*k>6 else 3.2,borderType=cv2.BORDER_REPLICATE) if a.size else a; a=np.expm1(a)/8; q=2 if k==1 else 1; pad=cv2.copyMakeBorder(a,q,q,q,q,cv2.BORDER_REPLICATE); Y0,X0=y0-q,x0-q; Y1,X1=min(H,y1+q),min(W,x1+q); s0,s1=max(0,-Y0),max(0,-X0); out[max(0,Y0):Y1,max(0,X0):X1]=pad[s0:s0+Y1-max(0,Y0),s1:s1+X1-max(0,X0)]
    return out
L=np.load(T+'lm_raw.npy')
for i,a in enumerate(L):
    d=charts(a,dn(a),i); e=np.sqrt(np.clip(d,0,IRR)/IRR); e=e+(np.random.default_rng(1).random(e.shape)-.5)/255; Image.fromarray(np.clip(e*255+.5,0,255).astype(np.uint8)).save(f'{O}lm{i}.webp',quality=93,method=5); print(i,np.quantile(d,[.5,.9,.99,.999]),os.path.getsize(f'{O}lm{i}.webp')/1e6); Image.fromarray(np.clip(e*255,0,255).astype(np.uint8)).resize((1024,1024)).save(f'/home/claude/scratch/opus/shots/lm{i}.png')
if len(L)<2: Image.new('RGB',L.shape[1:3]).save(O+'lm1.webp')
if os.path.exists(T+'dir_raw.npy'):
    D=np.load(T+'dir_raw.npy')
    for i,q in enumerate(D):
        lum=[charts(x,dn(x),i,.5)@np.array([.3,.55,.15]) for x in q]; e0=np.maximum(lum[0],2e-3); r=[np.clip((l/e0-.7071)/.7071,-1.6,1.6) for l in lum[1:]]; im=np.stack([r[0],r[1],0*r[0]],-1)/1.6*.5+.5; im[...,2]=.5; Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8)).save(f'{O}ld{i}.webp',quality=88,method=5); print('dir',i,os.path.getsize(f'{O}ld{i}.webp')/1e6)
else:
    for i in(0,1): Image.new('RGB',(64,64),(128,128,128)).save(f'{O}ld{i}.webp')
