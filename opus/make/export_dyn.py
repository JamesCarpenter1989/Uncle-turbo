# (run inside export.py) the moving things
D=pickle.load(open(T+'dyn.pkl','rb')); J['dyn']={}; SR=2.
def dynrec(k,o,g,flip,extra=None):
    ix,F2=order(o['F'],len(o['P'])); 
    if g=='v': o=dict(o); o['UV']=wrapuv(o,o['F'])
    P=yup(o['P'][ix]); lo,hi=P.min(0),P.max(0); sc=float((hi-lo).max()*1.0001); r=vb(o,ix,UVS[g],flip,lo,sc)
    if 'ao' in o: sm=smooth_w(np.concatenate([o['self'],o['ao'][:,None]],1),o,o['F'],k=.5,it=9 if k in('som','rider','taxi') else 3)[ix]; r.append(blk(np.concatenate([np.clip(np.sqrt(np.clip(sm[:,:3],0,SR)/SR)*255+.5,0,255),np.clip(sm[:,3:]*255+.5,0,255)],1).astype(np.uint8)))
    d=dict(g=g,lo=lo.tolist(),sc=sc,b=r,i=blk(F2.astype(np.uint32).ravel(),mode='TRIANGLES'),n=len(ix)); d.update(extra or {}); J['dyn'][k]=d; return ix,lo,sc
for k,o in D['obj'].items():
    if k in('rider','som') or k.startswith('walk'): o=dict(o); o['F']=nolash({**person('somchai' if k=='som' else k),'F':o['F']})
    h=k in('som','rider') or k.startswith('walk'); ix,lo,sc=dynrec(k,o,'h' if h else 'v',not h)
    if k=='som':
        q=person('somchai')
        for p in('PL','PR'): d=yup((q[p]-q['P'])[ix]); J['dyn'][k][p]=blk(np.concatenate([np.clip(np.round(d*65535/1.),-32767,32767),np.zeros((len(ix),1))],1).astype(np.int16)) # half-metre range, 1/65535 m steps
    if k.startswith('walk'):
        fr=person(k)['frames']; A=np.stack([yup(f*np.array([-1,-1,1.]))[ix] for f in fr]); l=A.reshape(-1,3).min(0); s=float(np.ptp(A.reshape(-1,3),axis=0).max()*1.0001); J['dyn'][k]['fr']=dict(n=len(fr),lo=l.tolist(),sc=s,b=blk(np.concatenate([np.clip(np.round((A.reshape(-1,3)-l)/s*65535-32768),-32768,32767),np.zeros((A.shape[0]*A.shape[1],1))],1).astype(np.int16)))
for k,o in D['ex'].items(): dynrec(k,o,'s' if 'sign' in k else 'g',False)
