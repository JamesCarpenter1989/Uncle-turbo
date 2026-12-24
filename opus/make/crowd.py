import pickle, os, numpy as np
from geo import *
O='/home/claude/scratch/opus/people/'; T='/home/claude/scratch/opus/tex/'
NAMES='tourist_f texting_m uncle cook_f cook_m diner1 diner2 diner3 diner4 clerk_f clerk_m talk_f talk_m phone_m rider walk1 walk2 walk3 walk4'.split()
HI={n:i for i,n in enumerate(NAMES)}; HI['somchai']=30
_c={}
def person(n):
    if n not in _c:
        _c[n]=pickle.load(open(O+n+'.pkl','rb'))
        for k in 'an':
            l=f'{T}h/{HI[n]:02d}_{k}.png'; 
            if not os.path.lexists(l): os.symlink(f'{T}h/{n}_{k}.png',l)
    return _c[n]
def put(g,n,M=None,grp='h',key='P'):
    q=person(n); 
    if M is not None: g.push(M)
    o=g.src; g.src=('h',n,g.M.copy(),np.ones(3)) if grp=='h' and key=='P' else None
    g.add(grp,q[key],q['N'],q['UV'],q['F'],HI[n],(1,1,1),rough=q['R'],metal=q['K']); g.src=o
    if M is not None: g.pop()
