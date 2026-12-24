"""After a small change to the models: carry the baked light over. Untouched vertices keep theirs; new ones take it from the nearest old ones that face the same way."""
import pickle,numpy as np; from scipy.spatial import cKDTree
T='/home/claude/scratch/opus/tex/'; A=pickle.load(open(T+'scene_old.pkl','rb'))['M']; B=pickle.load(open(T+'scene.pkl','rb'))['M']
for k in 'pvhd':
    I=np.load(T+f'irr_{k}.npy'); a,b=A[k],B[k]; assert len(I)==len(a['P']),k
    if len(a['P'])==len(b['P']) and np.allclose(a['P'],b['P'],atol=1e-6): print(k,'same'); continue
    key=lambda o:np.concatenate([o['P'],o['N']*.06],1); d,i=cKDTree(key(a)).query(key(b),k=6,workers=2); w=1/(d+1e-4)**2; w/=w.sum(1,keepdims=True); J=(I[i]*w[...,None]).sum(1); ex=d[:,0]<1e-5; J[ex]=I[i[ex,0]]; np.save(T+f'irr_{k}.npy',J.astype(np.float32)); print(k,len(b['P']),'kept',ex.mean().round(3),'moved',np.quantile(d[~ex][:,0],[.5,.99]).round(3))
import shutil; shutil.copy(T+'scene.pkl',T+'scene_old.pkl')
