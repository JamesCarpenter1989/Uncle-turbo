# (run inside export.py) people with bones: J.rig (shared movement), J.chars (bodies), J.cast (who stands where)
C_=pickle.load(open('/home/claude/scratch/opus/people/clips.pkl','rb')); J['chars']={}; J['cast']=CAST; q0=person('texting_m'); BN=q0['bones']; PAR=[p if p>=0 or b=='Hips' else BN.index('RightHand') for b,p in zip(BN,q0['parent'])]; ix_=[C_['names'].index(b) for b in BN] # (the longest list: some hold a phone)
def qfix(q): # one hemisphere, so clips can be mixed by simple weights
    q=q[:,ix_][:,:,[1,2,3,0]].copy(); s=q[0,:,3]<0; q[:,s]*=-1; return q
J['rig']=dict(names=BN,parent=PAR,clips={})
for k,c in C_['clips'].items():
    q=qfix(c['q']); J['rig']['clips'][k]=dict(n=len(q),dur=round(c['dur'],4),loop=bool(c['loop']),h=np.round(c['h'],5).ravel().tolist(),b=blk(np.round(q.reshape(-1,4)*32767).astype(np.int16)),**({'stride':round(c['stride'],4)} if 'stride' in c else {}))
def body(q,m,hz):
    F=m['F'] if 'mats' not in m else nolash(m); ix,F2=order(F,len(m['R0'])); z=m['R0'][:,2]; h=np.clip(z/1.3,0,1); ao=.62+.33*h # the ground shades the legs
    o=dict(P=m['R0'],N=m['RN'],UV=m['UV'],L=np.zeros(len(z)),T=np.repeat((2*ao**2)[:,None],3,1),E=np.zeros(len(z)),R=m['R'],K=m['K']); P=yup(o['P'][ix]); lo,hi=P.min(0),P.max(0); sc=float((hi-lo).max()*1.0001); r=vb(o,ix,UVS['h'],False,lo,sc)
    w=np.round(m['bw'][ix]*255).astype(int); w[:,0]+=255-w.sum(1); r+=[blk(m['bi'][ix].astype(np.uint8)),blk(np.clip(w,0,255).astype(np.uint8))]; return dict(lo=lo.tolist(),sc=sc,b=r,i=blk(F2.astype(np.uint32).ravel(),mode='TRIANGLES'),n=len(ix))
for n in sorted({c['who'] for c in CAST}|{'rider','cook_m','walk1','walk2','walk3','walk4'}):
    q=person(n); jj=np.array([q['J'][q['bones'].index(b)] if b in q['bones'] else q['J'][q['bones'].index(BN[PAR[i]])] for i,b in enumerate(BN)]); mp=np.array([BN.index(b) for b in q['bones']]); d=body(q,dict(q,bi=mp[q['bi']]),0); l=body(q,dict(q['lo'],bi=mp[q['lo']['bi']]),0); d['far']=l; d['layer']=HI[n]; d['hz']=float(jj[0,2]); d['J']=np.round(yup(jj),5).ravel().tolist(); J['chars'][n]=d
