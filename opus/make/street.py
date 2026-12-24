"""The stretch of Yaowarat Road. s = metres along the centre line, lat = metres to the right of it."""
from shops import *; import pickle
RAD=760.; HR=6.6; SW=3.1; KW=.18; KH=.16; S0,S1=-52.,128.   # radius of the bend, half road, pavement, kerb
def path(s):
    a=s/RAD; return -RAD*(1-math.cos(a)),RAD*math.sin(a),a   # x, y, heading (bends gently to the left)
def frame_at(s,lat=0,z=0): x,y,a=path(s); return tr(x+lat*math.cos(a),y+lat*math.sin(a),z)@rotz(a)
def W(s,lat,z=0): x,y,a=path(s); return np.array([x+lat*math.cos(a),y+lat*math.sin(a),z])
def ground(g):
    # the road and both pavements: long sheets with one lightmap chart each, so there are no seams between slabs
    def strip(s0,s1,lats,zs,layer,tint,dens,ds=2.,uvm=None,rough=.5,g_='w'):
        ss=np.linspace(s0,s1,int(round((s1-s0)/ds))+1); P=[[W(s,l,z) for l,z in zip(lats,zs)] for s in ss]; m=SIZE[layer]; U=[[(l/m,s/m) for l in lats] for s in ss]
        t=np.array([[hexc(tint(s,l)) if callable(tint) else hexc(tint) for l in lats] for s in ss]); return g.sheet(P,U,layer,t,g_,dens,rough=rough)
    cam=lambda l:.05*(1-(l/HR)**2)
    lt=np.linspace(-HR,HR,9)
    for a,b in((S0-6,8),(8,68),(68,S1)): strip(a,b,lt,[cam(l) for l in lt],'asphalt',(1,1,1),20,rough=.5)
    for sd in(-1,1):
        for a,b in((S0-6,8),(8,68),(68,S1)):
            L=[sd*(HR+KW),sd*(HR+KW+1.0),sd*(HR+SW)]; L=L if sd>0 else L[::-1]; strip(a,b,L,[KH]*3,'paver',lambda s,l:(1.0,.93,.88),20)
            L=[sd*HR,sd*(HR+KW)]; L=L if sd>0 else L[::-1]
        # kerb stones, one metre each, red and white by turns (chipped paint comes from the texture)
        s=S0
        while s<S1:
            i=int(math.floor(s)); red=i%2==0; j=g.R.uniform(.88,1.05); c=np.array(hexc('#a5201c') if red else hexc('#d9d6cc'))*j
            A,B=W(s,sd*HR,0),W(s+1-.012,sd*HR,0); C,D=W(s,sd*(HR+KW),KH),W(s+1-.012,sd*(HR+KW),KH); a1,b1=W(s,sd*(HR+.03),KH),W(s+1-.012,sd*(HR+.03),KH); lo=lambda p:p-np.array([0,0,.0])
            if sd>0: g.quad(B,A,a1,b1,'kerb',c,dens=18,rough=.9); g.quad(a1,C,D,b1,'kerb',c,dens=18,rough=.9)
            else: g.quad(A,B,b1,a1,'kerb',c,dens=18,rough=.9); g.quad(C,a1,b1,D,'kerb',c,dens=18,rough=.9)
            s+=1
    # lane lines and an old zebra: thin quads just over the road, worn away in the shader
    def mark(s0,s1,l0,l1,c=(.62,.60,.55)):
        n=max(1,int((s1-s0)/3)); 
        for i in range(n):
            a=s0+(s1-s0)*i/n; b=s0+(s1-s0)*(i+1)/n; P=[W(a,l0,cam(l0)+.006),W(a,l1,cam(l1)+.006),W(b,l1,cam(l1)+.006),W(b,l0,cam(l0)+.006)]; g.add('d',P,(0,0,1),[(l0/2,a/2),(l1/2,a/2),(l1/2,b/2),(l0/2,b/2)],[[0,1,2],[0,2,3]],'plaster_dirty',c)
    for l in(-3.3,0,3.3):
        s=S0+2
        while s<S1-6: 
            if not 87<s<95: mark(s,s+3,l-.06,l+.06)
            s+=9
    for sd in(-1,1): mark(S0,S1,sd*(HR-.32)-.06,sd*(HR-.32)+.06,(.60,.44,.08))
    for i in range(16): l=-HR+.45+i*(2*HR-.9)/15; mark(88.5,92.5,l-.22,l+.22)
    for l in(-3.3,3.3): mark(86.6,87.0,l-3,l+3)
    # gullies and manholes
    for s,l in((14,-1.6),(37,2.2),(63,-3.6),(101,1.2)): g.push(frame_at(s,l,cam(l)-.012)); g.inst('manhole',scl(1.15),(.55,.55,.55)); g.pop()
    for sd in(-1,1):
        for s in np.arange(-40,126,14): 
            g.push(frame_at(s,sd*(HR-.17),.004)); g.box(-.16,.16,-.32,.32,-.02,.006,'flat','#17181a','v',skip='u'); [g.box(-.13,.13,-.28+.08*k,-.245+.08*k,.006,.014,'brushed','#6a6a6a','v',skip='u',metal=.6,rough=.8) for k in range(8)]; g.pop()
    # the open space round the gate
    n=9; ss=np.linspace(S1,S1+52,n); wd=HR+SW
    def lat(s): t=min(1,(s-S1)/14); return wd+t*13
    P=[[W(s,l*lat(s)/wd if True else l,cam(0)*.4) for l in np.linspace(-wd,wd,13)] for s in ss]; U=[[(p[0]/3,p[1]/3) for p in r] for r in P]; g.sheet(P,U,'asphalt',(1,1,1),'w',10)
    P=[[W(s,l,0.0) for l in np.linspace(-26,26,9)] for s in(S0-24,S0-14,S0-6)]; g.sheet(P,[[(p[0]/3,p[1]/3) for p in r] for r in P],'asphalt',(1,1,1),'w',8)
def pole(g,s,sd,tf=False):
    """a concrete utility pole at the kerb: crossarms, insulators, sometimes a transformer, and the street lamp"""
    g.push(frame_at(s,sd*(HR+.62),KH)); H=9.6
    g.prism([(-.13,0),(.13,0),(.13,.13),(-.13,.13)],-.13,.13,'concrete','#a8a59c')
    for a,b in(((-.12,-.12),(.12,-.12)),((.12,-.12),(.12,.12)),((.12,.12),(-.12,.12)),((-.12,.12),(-.12,-.12))):
        k=.72; n=norm((b[1]-a[1],-(b[0]-a[0]),0)); 
        for z0,z1 in((0,2.4),(2.4,5),(5,H)): f=lambda z:1-(1-k)*z/H; m=SIZE['concrete']; g.add('v',[(a[0]*f(z0),a[1]*f(z0),z0),(b[0]*f(z0),b[1]*f(z0),z0),(b[0]*f(z1),b[1]*f(z1),z1),(a[0]*f(z1),a[1]*f(z1),z1)],n,[(0,z0/m),(.24/m,z0/m),(.24/m,z1/m),(0,z1/m)],[[0,1,2],[0,2,3]],'concrete','#b4b0a6')
    for z in(7.0,8.3,9.2):
        g.box(-1.0,1.0,-.16,-.08,z,z+.09,'paint','#6d6a62','v')
        for x in(-.9,-.45,.45,.9): g.push(tr(x,-.12,z+.09)); g.lathe([(.02,0),(.05,.03),(.025,.06),(.05,.09),(.03,.13),(.001,.14)],7,tint='#6a4632',rough=.25); g.pop()
    g.box(-.2,.2,-.2,-.12,5.4,6.2,'flat','#54585a','v'); g.box(-.14,.14,-.24,-.12,4.4,5.0,'flat','#8d9290','v')
    if tf:
        for x in(-.62,.62): g.push(tr(x,-.12,6.05)); g.lathe([(.001,0),(.27,0),(.29,.05),(.29,.78),(.25,.86),(.001,.9)],14,'paint','#8f979a'); [g.box(-.31,.31,-.02+dy,.02+dy,.1,.7,'flat','#7d8588','v') for dy in(-.3,.3)]; [g.lathe([(.03,.88),(.05,.92),(.03,.96),(.05,1.0),(.02,1.08)],6,tint='#5e3a2a') for _ in(0,)]; g.pop()
        g.box(-1.0,1.0,-.3,.06,5.95,6.05,'paint','#6d6a62','v')
    # stickers and wound cable at eye level
    for i in range(3): z=1.25+i*.24; a=g.R.choice([-1,1]); g.quad((-.10*.9,-.1215*.96,z),(.09*.9,-.1215*.96,z),(.09*.9,-.118*.96,z+.17),(-.10*.9,-.118*.96,z+.17),'flat',g.R.choice(['#a8a294','#8f8a7c','#b0a890']),'v')
    # lamp arm over the road: two LED heads
    d=-sd; 
    g.tube([(0,0,8.0),(d*.5,0,8.9),(d*1.3,0,9.25),(d*2.2,0,9.3)],.04,7,tint='#7d8282',metal=.5); g.rbox(min(d*2.0,d*2.85),max(d*2.0,d*2.85),-.15,.15,9.24,9.35,.04,2,tint='#80868a',metal=.4); g.quad((min(d*2.1,d*2.8),.11,9.235),(max(d*2.1,d*2.8),.11,9.235),(max(d*2.1,d*2.8),-.11,9.235),(min(d*2.1,d*2.8),-.11,9.235),'flat','#ffdfb4','v',em=30)
    g.light('SPOT',(d*2.45,0,9.2),950,'#ffdcb4',.18,2.7,(d*.12,0,-1)); g.pop()
def cables(g,S,sd):
    R=g.R; H={7.0:4,8.3:3,9.2:3}
    P=[(s,frame_at(s,sd*(HR+.62),KH)) for s in S]
    for (s0,A),(s1,B) in zip(P[:-1],P[1:]):
        pt=lambda M,x,z:(M@np.array([x,-.12,z,1]))[:3]
        for z in(8.3,9.2):
            for x in(-.9,-.45,.45,.9): g.cable(pt(A,x,z+.23),pt(B,x,z+.23),R.uniform(.35,.6),.009,8,raw=True)
        for i in range(15): # the black tangle of telephone lines
            x0,x1=R.uniform(-.28,.28),R.uniform(-.28,.28); z0,z1=R.uniform(5.2,6.9),R.uniform(5.2,6.9); g.cable(pt(A,x0,z0),pt(B,x1,z1),R.uniform(.25,1.15),R.choice([.008,.011,.016,.022]),10,raw=True)
        for i in range(5): # to the houses
            t=R.random(); s=s0+(s1-s0)*t; q=W(s,sd*(HR+SW-.05),R.uniform(4.4,7.2)); g.cable(pt(A,0,R.uniform(5.4,6.8)),q,R.uniform(.2,.7),.008,7,raw=True)
    for s,M in P: # loops hung on the pole
        for i in range(4): c=(M@np.array([R.uniform(-.1,.1),-.2,R.uniform(4.9,6.4),1]))[:3]; r=R.uniform(.2,.38); a=np.linspace(0,2*np.pi,15); u=M[:3,0]; pts=[c+u*r*math.cos(t)+np.array([0,0,1])*r*1.2*math.sin(t) for t in a]; [g.cable(p,q,0,.009,1,raw=True) for p,q in zip(pts[:-1],pts[1:])]
GLOW=dict(p_kimhou='#ff4a1c',p_seafood='#1cff90',p_hotel='#ff3fb0',p_herb='#5aff7a',p_kimyue='#ff6a20',p_kimleaf='#ff8a28',p_dragon='#ff2fa8',p_foot='#7a5bff',p_karaoke='#e030ff',p_dimsum='#ff7a2a',p_cinema='#22c8ff',p_lotus='#20e0d0',p_kimfeng='#ff3a68',p_open24='#30ffa0',p_kimhun='#ff2010',p_noodle='#ffb010',p_congee='#ff6a10')
def projecting(g,s,sd,name,z,off=.35,scale=1.):
    """a double-faced sign held out over the pavement on a steel frame"""
    q=SIGNS[name]; w,h=q['w']*scale,q['h']*scale; g.push(frame_at(s,sd*(HR+SW),z)@(rotz(math.pi) if sd<0 else np.eye(4)))
    # local x points from the road to the wall here, so the sign spans x = -off-w .. -off
    x0,x1=-off-w,-off; d=.13; g.sign(name,x0,0,w,h,y=-d); g.sign(name,x0,0,w,h,y=d,back=True)
    c='#3a1c1c' if 'kim' in name or name=='p_china' else '#2b2f30'
    g.box(x0-.03,x1+.03,-d+.004,d-.004,-.03,h+.03,'paint',c,'v',skip='fb')
    if name in GLOW: # the sign throws its colour along the fronts beside it
        for yy in(-1,1): g.light('AREA',((x0+x1)/2,yy*(d+.22),h*.5),34*w*h**.7,GLOW[name],w*.8,h*.8,(.75,yy,-.05))
    for zz in(.12*h,.88*h): g.box(x1,.05,-.03,.03,zz-.03,zz+.03,'paint','#6a6258','v'); g.tube([(x1-.2,0,zz+.02),(.0,0,zz+.85)],.012,5,tint='#4a4a48')
    for xx in np.linspace(x0+.1,x1-.1,4): 
        for yy in(-d-.012,d+.012): pass
    g.box(x0,x1+.35,-.02,.02,h+.14,h+.18,'paint','#5a544c','v'); [g.box(x-.015,x+.015,-.02,.02,h,h+.16,'paint','#5a544c','v') for x in(x0+.1,x1-.1)]; g.pop()
def lantern(g,p,r=.2,em=2.6):
    g.push(tr(*p)); g.lathe([(r*.42,-r*.78),(r*.72,-r*.62),(r*.93,-r*.3),(r,0),(r*.93,r*.3),(r*.72,r*.62),(r*.42,r*.78)],12,'canvas','#e8160c',em=em*.55,rough=.6)
    for z in(-r*.84,r*.72): g.lathe([(.001,z),(r*.44,z),(r*.44,z+r*.13),(.001,z+r*.13)],10,tint='#d9a02c',metal=.8,rough=.35)
    g.lathe([(.008,-r*1.9),(.03,-r*1.75),(.02,-r*.9)],6,'canvas','#d8301a',em=.2); g.pop()
def lanternstring(g,s,z=7.2,n=9):
    A,B=W(s,-(HR+SW)+.1,z),W(s+1.5,HR+SW-.1,z+.3); g.cable(A,B,.95,.008,14,raw=True)
    for i in range(n): t=(i+.9)/(n+.8); p=A*(1-t)+B*t; p[2]-=4*.95*t*(1-t)+.26; lantern(g,p,.21)
def bulb(g,p): g.push(tr(*p)); g.lathe([(.012,.06),(.014,.03),(.034,-.005),(.034,-.03),(.018,-.05),(.001,-.055)],8,tint='#ffd48a',em=26); g.lathe([(.016,.11),(.016,.055)],6,tint='#222'); g.pop()
def umbrella(g,x,y,z,r,c1,c2='#e9e2d2'):
    """a market umbrella: eight ribs, cloth sagging between them, a scalloped valance, a vent cap"""
    g.push(tr(x,y,z)); n=8; sub=5; M=n*sub; h=.46; V_=[]; 
    def pt(i,v): a=2*math.pi*i/M; f=(i%sub)/sub; sag=math.sin(f*math.pi); rr=r*v*(1-.050*sag*v); return (rr*math.cos(a),rr*math.sin(a),h*(1-v**1.45)-.055*sag*v*(1-.35*v))
    vs=[.10,.28,.46,.64,.82,1.0]
    for k in range(n):
        col=c1 if k%2 else c2; P=np.array([[pt(k*sub+j,v) for j in range(sub+1)] for v in vs[::-1]]); U=np.array([[(p[0]*1.6,p[1]*1.6) for p in q] for q in P]); du=np.gradient(P,axis=1); dv=np.gradient(P,axis=0); N=np.cross(du,dv); N/=np.linalg.norm(N,axis=2,keepdims=True); g.sheet(P,U,'canvas',col,'v',N=N); g.sheet((P-N*.006)[:,::-1],U[:,::-1],'canvas',np.array(hexc(col))*.85,'v',N=-N[:,::-1])
        e=np.array([pt(k*sub+j,1.) for j in range(sub+1)]); f=np.arange(sub+1)/sub; lo=e+np.stack([0*f,0*f,-.13-.05*np.abs(np.sin(f*math.pi*2))],1); W_=np.array([lo,e]); o=norm((e[2][0],e[2][1],.15)); g.sheet(W_,np.stack(np.meshgrid(f*.8,[0,.2]),-1),'canvas',c2 if k%2 else c1,'v',N=np.broadcast_to(o,W_.shape)); g.sheet(W_[:,::-1]-o*.004,np.stack(np.meshgrid(f*.8,[0,.2]),-1),'canvas',c2 if k%2 else c1,'v',N=np.broadcast_to(-o,W_.shape)); g.tube(lo,.004,4,tint='#f2ead8')
        g.tube([(0,0,h-.05),tuple(np.array(pt(k*sub,.5))-(0,0,.018)),tuple(np.array(pt(k*sub,1.))-(0,0,.012))],.008,5,tint='#b8bcc0',metal=.8,rough=.3); g.tube([(0,0,h-.42),tuple(np.array(pt(k*sub,.52))-(0,0,.02))],.006,4,tint='#a8acb0',metal=.8,rough=.3)
    g.lathe([(.19,h-.028),(.12,h+.035),(.02,h+.075),(.001,h+.08)],16,'canvas',c1); g.sphere((0,0,h+.10),.025,8,6,tint='#d8a040',metal=1,rough=.3); g.cyl((0,0,h-.44),(0,0,h-.38),.035,10,tint='#333')
    g.tube([(0,0,h),(0,0,-z+.02)],.021,10,tint='#b8bcc0',metal=.8,rough=.3); g.lathe([(.001,-z),(.24,-z),(.24,-z+.05),(.05,-z+.09),(.04,-z+.25)],16,'concrete','#8a8780'); g.pop()
def pile(g,name,x0,x1,y0,y1,z,n,s=1.,h=.12,tint=(1,1,1)):
    R=g.R; 
    for i in range(n): u,v=R.random(),R.random(); g.inst(name,tr(x0+(x1-x0)*u,y0+(y1-y0)*v,z+h*(1-abs(2*u-1))*(1-abs(2*v-1))*R.random()**.5)@rotz(R.random()*6)@rotx(R.random()*6)@scl(s),tint)
def durian(g,p,s): 
    """a spiny fruit on a short stalk: rows of blunt thorns pushed out of an uneven ovoid"""
    g.push(tr(*p)@rotz(g.R.random()*6)@rotx(g.R.uniform(-.7,.7))@scl(s*.108,s*.108,s*.142)); n,m=26,15; ph=g.R.random()*6; P=np.zeros((m+1,n+1,3))
    for j in range(m+1):
        for i in range(n+1):
            a=2*math.pi*(i%n)/n+(math.pi/n if j%2 else 0); b=-math.pi/2+math.pi*j/m; lob=1+.07*math.cos(5*a+ph)*math.cos(b); r=lob*(1.15 if (i%n+(j//2))%2==0 and 0<j<m else .95); P[j,i]=(r*math.cos(b)*math.cos(a),r*math.cos(b)*math.sin(a),r*math.sin(b))
    U=np.stack(np.meshgrid(np.linspace(0,1,n+1),np.linspace(0,1,m+1)),-1); c=np.array(hexc(g.R.choice(['#8f8a2c','#a09a38','#7c7c2a','#99872f']))); d=np.linalg.norm(P,axis=2,keepdims=True); T=c*np.clip(.45+(d-.95)*3.2,.35,1.35); g.sheet(P,U,'flat',T,'v',rough=.7); g.tube([(0,0,.95),(.05,0,1.35)],.09,6,tint='#5a4a22'); g.pop()
def canopy(g,L):
    """the cart's tin roof: real corrugations, a folded edge, brackets"""
    x=np.linspace(-L/2-.12,L/2+.12,61); wv=.011*np.sin((x-x[0])/.076*2*np.pi)
    for sg in(1,-1): P=np.array([[(a,b,2.085+.04*(b+.62)+w+(0 if sg>0 else -.004)) for a,w in zip(x,wv)] for b in np.linspace(-.64,.52,3)]); P=P if sg>0 else P[:,::-1]; g.sheet(P,P[:,:,:2]*1.2,'paint','#c3cac8','v',metal=.5,rough=.5)
    for y in(-.60,.48): g.tube([(-L/2-.1,y,2.06+.04*(y+.62)),(L/2+.1,y,2.06+.04*(y+.62))],.014,6,tint='#8d9498',metal=.8,rough=.35)
    for a in(-L/2+.03,L/2-.03): g.tube([(a,-.60,2.05),(a,.48,2.09)],.012,6,tint='#8d9498',metal=.8,rough=.35); g.tube([(a,-.33,1.72),(a,-.58,2.04)],.009,5,tint='#8d9498',metal=.8,rough=.35)
def dress(g,L,kind,col):
    """what makes a cart somebody's cart: a gathered cloth skirt, a glass case, hooks, bags, ladles, a menu card"""
    R=g.R
    for sd in(-1,1): # the skirt, front and back, in soft folds
        u=np.linspace(0,1,49); ph=R.random()*6; fold=.016*np.sin(u*2*np.pi*13+ph)+.008*np.sin(u*2*np.pi*7.3+ph*2); P=np.array([[((q-.5)*(L-.02),sd*(.372+(.35+.65*(1-v))*(f+.018)),.31+.50*v) for q,f in zip(u,fold)] for v in(0,.25,.5,.75,1)]); P=P if sd<0 else P[:,::-1]; g.sheet(P,np.stack(np.meshgrid(u*3.2,np.linspace(0,.8,5)),-1),'canvas',col,'v',rough=.8); g.tube([(-L/2+.01,sd*.392,.815),(L/2-.01,sd*.392,.815)],.010,6,tint='#e8d9a8'); g.quad(*[((-L/2+.02 if (sd<0)==(e in(0,3)) else L/2-.02),sd*.402,z) for e,z in((0,.335),(1,.335),(2,.365),(3,.365))],'canvas','#e8d9a8','v')
    if kind in('noodle','satay','chest'): # a little glass case at one end
        x0,x1,y0,y1,z0,z1=L/2-.58,L/2-.06,-.38,-.06,.90,1.30
        for x in(x0,x1):
            for y in(y0,y1): g.box(x-.007,x+.007,y-.007,y+.007,z0,z1,'brushed','#c8cdd0','v',metal=.9,rough=.5)
        for z in(z0,(z0+z1)/2,z1): [g.box(x0,x1,y-.006,y+.006,z-.006,z+.006,'brushed','#c8cdd0','v',metal=.9,rough=.5) for y in(y0,y1)]; [g.box(x-.006,x+.006,y0,y1,z-.006,z+.006,'brushed','#c8cdd0','v',metal=.9,rough=.5) for x in(x0,x1)]
        g.quad((x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1),'flat',(.02,.02,.02),'g'); g.quad((x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1),'flat',(.02,.02,.02),'g'); g.quad((x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1),'flat',(.02,.02,.02),'g')
        for z in(z0+.012,(z0+z1)/2+.01): 
            for i in range(9): g.sphere((x0+.05+.053*i,y0+.09+.12*(i%2),z+.035),(.030,.045,.028),9,6,tint=R.choice(['#c98a3a','#e6c98a','#a8461e','#d9b06a','#8a9a3a']),rough=.4)
    for i in range(4): x=-L/2+.16+.085*i; g.tube([(x,.34,1.92),(x,.34,1.62)],.004,5,tint='#b8bcc0',metal=.9,rough=.3); g.push(tr(x,.34,1.58)@rotx(.5)); g.lathe([(.001,-.028),(.022,-.022),(.036,-.004),(.036,0),(.030,-.004),(.001,-.022)],10,tint='#c8cdd0',metal=.9,rough=.25); g.pop()
    g.tube([(-L/2+.05,.34,1.92),(-L/2+.55,.34,1.92)],.006,5,tint='#8d9498',metal=.8)
    for i in range(3): # carrier bags on a hook
        g.push(tr(L/2+.03,-.18+.17*i,.62)); w=np.linspace(0,2*np.pi,13); P=np.array([[(.035+.040*(1+.3*np.cos(3*a+i))*np.cos(a)*(1.1-abs(v-.4)),.055*np.sin(a)*(1.1-abs(v-.4)),.26*v-.05) for a in w] for v in(0,.3,.6,.85,1)]); g.sheet(P,np.zeros((5,13,2)),'gloss',R.choice(['#e8e6de','#d8404a','#e8e6de','#4a78b8']),'v',rough=.35); g.pop()
    g.push(tr(-L/2-.012,.0,1.15)@rotz(-math.pi/2)); g.box(-.15,.15,-.006,.006,0,.36,'gloss','#f2ead2','v',rough=.5); [g.box(-.12,.12-.05*(k%3),-.009,-.006,.29-.045*k,.305-.045*k,'gloss','#a01c14' if k==0 else '#3a3a3a','v') for k in range(6)]; g.pop()
def cart(g,s,sd,kind,menu,uc,lat=None):
    """a street-food cart on the pavement by the kerb, serving towards the shops; local -y is the customers' side"""
    R=g.R; lat=lat or HR+.95; g.push(frame_at(s,sd*lat,KH)@rotz(math.pi/2 if sd<0 else -math.pi/2)); L=1.9; st=dict(layer='brushed',tint='#d4d8da',metal=.9,rough=.8)
    dress(g,L,kind,uc or {'noodle':'#b3261e','pom':'#a01538','chest':'#6a2a16','durian':'#2f6a2f'}.get(kind,'#2a5fa0'))
    g.rbox(-L/2,L/2,-.36,.36,.30,.86,.018,2,**st); g.rbox(-L/2-.04,L/2+.04,-.42,.42,.86,.90,.012,1,**st); g.box(-L/2,L/2,-.34,.34,.14,.17,g='v',**st)
    for x in(-L/2+.03,L/2-.03):
        for y in(-.33,.33): g.box(x-.018,x+.018,y-.018,y+.018,.0,2.05 if y>0 or True else .9,g='v',**st)
    for x in(-.6,.6): g.push(tr(x,.44,.24)@rotx(math.pi/2)); g.lathe([(.16,-.03),(.24,-.03),(.24,.03),(.16,.03)],16,tint='#1a1a1b',rough=.8); g.lathe([(.001,-.012),(.17,-.012),(.17,.012),(.001,.012)],12,tint='#a9aeb2',metal=.8); g.pop()
    canopy(g,L); g.push(tr(-.8,-.63,1.52+.02)); g.sign(menu,0,0,1.6,.55); g.box(0,1.6,.004,.05,0,.55,'flat','#444','v',skip='f'); g.pop()
    g.push(tr(.8,.51,1.53)@rotz(math.pi)); g.sign(menu,0,0,1.6,.55); g.pop()
    fluor(g,-.7,.7,-.1,2.03,'#fff2dc',13); g.light('AREA',(0,-.1,1.97),44,'#ffe4bd',1.4,.08)
    for x in(-.55,.1,.65): g.cable((x,-.25,2.05),(x,-.25,1.78),0,.006,1); bulb(g,(x,-.25,1.70))
    if kind=='noodle':
        for x in(-.6,.05): # woks and a pot
            g.push(tr(x,.02,.92)); g.lathe([(.001,.02),(.10,.03),(.22,.12),(.27,.19),(.28,.19),(.24,.10),(.12,-.01),(.001,-.02)][::-1],18,tint='#2a2724',rough=.35,metal=.7); g.lathe([(.20,.105),(.10,.15),(.001,.165)],14,'jersey','#c98a3a',rough=.6); 
            for k in range(26): a=R.random()*6.3; r=.17*math.sqrt(R.random()); g.sphere((r*math.cos(a),r*math.sin(a),.135+.03*(1-r/.17)),(.022,.014,.008),5,3,tint=R.choice(['#d9a04a','#5a8a2a','#c9562a','#e8d8a8','#b7702a']),rough=.4)
            g.tube([(.27,0,.18),(.46,-.05,.25)],.014,6,tint='#5a3418'); g.pop()
        g.inst('pot',tr(.66,.02,.9)@scl(1.05)); g.inst('lpg',tr(.0,.66,0)); 
        for i in range(5): g.push(tr(-.85+i*.12,-.34,.9)); g.lathe([(.001,0),(.045,0),(.05,.07),(.042,.07)],9,tint=R.choice(['#d8d8d0','#b83a2a','#e0b23a']),rough=.3); g.lathe([(.043,.06),(.001,.062)],8,tint=R.choice(['#8a1a10','#d9c9a0','#3a5a1a'])); g.pop()
    if kind=='durian':
        for i in range(26): durian(g,(-.85+1.7*((i%9)+.5)/9+R.uniform(-.03,.03),-.24+.24*(i//9)+R.uniform(-.03,.03),1.02+.02*R.random()),1)
        for i in range(8): durian(g,(R.uniform(-.7,.7),R.uniform(-.15,.2),1.24),.95)
        for i in range(7): g.push(tr(-.8+i*.26,-.5,.62)); g.rbox(-.1,.1,-.06,.06,0,.05,.01,1,tint='#e8e8e2'); g.sphere((0,0,.06),(.08,.045,.03),8,4,tint='#e9c14a',rough=.35); g.pop()
        g.box(-L/2,L/2,-.6,-.42,.58,.62,g='v',**st)
    if kind=='pom':
        pile(g,'pom',-.85,.1,-.3,.3,.95,60,1.,.2); g.inst('crate',tr(.55,.15,.9)); pile(g,'lime',.38,.72,.02,.28,1.0,22,1.,.12)
        for i in range(14): g.push(tr(.3+(i%7)*.09,-.3+.09*(i//7),.9)); g.lathe([(.001,0),(.032,0),(.034,.13),(.016,.17),(.016,.19)],9,tint='#9c0f2a',rough=.12); g.lathe([(.019,.185),(.019,.205),(.001,.206)],8,tint='#e8e8e8'); g.pop()
    if kind=='chest':
        g.push(tr(-.4,0,.9)); g.lathe([(.001,0),(.30,0),(.40,.18),(.41,.18),(.36,.12),(.001,.10)],20,tint='#3a3632',metal=.7,rough=.4); 
        for k in range(120): a=R.random()*6.3; r=.33*math.sqrt(R.random()); g.sphere((r*math.cos(a),r*math.sin(a),.13+.09*(1-r/.34)),(.021,.019,.014),5,3,tint=R.choice(['#4a1e0c','#5e2a12','#3a1608']),rough=.25)
        g.pop(); g.inst('basket',tr(.5,-.05,.9)); pile(g,'lychee',.35,.65,-.15,.05,.95,50,1.,.1); g.inst('banana',tr(.6,.25,.98))
    if kind=='satay':
        g.box(-.75,.35,-.25,.1,.9,1.02,'paint','#4a4442','v'); g.quad((-.72,-.22,1.0),(.32,-.22,1.0),(.32,.07,1.0),(-.72,.07,1.0),'flat','#ff5a14','v',em=3.5); g.light('AREA',(-.2,-.08,1.05),3,'#ff6a1c',.9,.2,(0,0,1))
        for i in range(26): x=-.7+i*.04; g.tube([(x,-.42,1.045),(x+.005,.12,1.04)],.0035,4,tint='#c9a060'); g.tube([(x,-.2,1.045),(x+.003,.06,1.045)],.012,5,tint=R.choice(['#8a4a16','#a65a1c','#6f3410']),rough=.4)
        for i in range(3): g.inst('bowl',tr(.55+.16*i,-.1,.9)@scl(1.05))
    if uc: umbrella(g,.1,.2,2.45,1.45,uc)
    for i in range(3): g.inst('crate',tr(-1.35,.1+.02*i,.26*i)@rotz(.05*i),R.choice([(1,1,1),(.5,.8,1.2)]))
    g.inst('bag',tr(1.4,.25,0)); g.pop()
def gate(g,s):
    """the Chinatown gate: three bays, red columns, carved gold beams, three tiled roofs with lifted corners"""
    g.push(frame_at(s,0,0)); red='#b01810'; or1=dict(layer='ornament',metal=.5)
    X=[-8.6,-4.4,4.4,8.6]; HT=[6.6,8.6,8.6,6.6]
    for x,h in zip(X,HT):
        g.push(tr(x,0,0)); g.lathe([(.001,0),(.95,0),(.95,.35),(.80,.42),(.80,.9),(.72,1.0),(.001,1.0)],8,'marble',(1.1,1.1,1.1)); g.lathe([(.46,1.0),(.46,h)],20,'paint','#d2210f',rough=.4)
        for z in(1.3,h*.55,h-.5): g.lathe([(.47,z),(.53,z+.05),(.53,z+.22),(.47,z+.27)],18,'ornament',(1,1,1),metal=.7)
        # a gold dragon wound up the column
        t=np.linspace(0,1,60); g.tube([((.50)*math.cos(a*11),(.50)*math.sin(a*11),1.7+a*(h-2.6)) for a in t],[.05+.05*math.sin(math.pi*min(1,a*1.1+.02)) for a in t],7,'flat','#e0a52c',metal=.9,rough=.35); g.sphere((.5,0,1.75+(h-2.7)),(.2,.16,.13),9,6,tint='#e8b03a',metal=.9,rough=.3); g.pop()
    def beam(x0,x1,z,h,d=.34): g.box(x0,x1,-d,d,z,z+h,'ornament',(1,1,1),'w',metal=.5,rough=.6); [g.box(x0,x1,y0,y1,zz,zz+.07,'flat','#e8b03a','v',metal=.9,rough=.3) for y0,y1 in((-d-.04,-d),(d,d+.04)) for zz in(z,z+h-.07)]
    beam(-8.6,-4.4,5.4,.75); beam(4.4,8.6,5.4,.75); beam(-4.4,4.4,6.5,.8); beam(-4.4,4.4,7.95,.6); beam(-8.6,-4.4,6.5,.4); beam(4.4,8.6,6.5,.4)
    for x0,x1,z in((-8.6,-4.4,6.15),(4.4,8.6,6.15)): g.box(x0,x1,-.12,.12,z,z+.35,'panel','#fff','v')
    # the name board, lit
    g.push(tr(0,0,0)); 
    for sd in(1,-1):
        g.push(rotz(0 if sd>0 else math.pi)); g.sign('p_china',-1.8,7.28-.0,3.6,1.5*.0+.68,y=-.42); g.box(-1.9,1.9,-.415,-.3,7.22,8.02,'flat','#d9a02c','v',metal=.8); g.pop()
    g.pop()
    for x0,x1,z,yy in((-8.6,-4.4,6.17,.39),(4.4,8.6,6.17,.39),(-4.4,4.4,7.32,.39),(-4.4,4.4,8.57,.39)):
        for sd in(-1,1): g.tube([(x0,sd*yy,z),(x1,sd*yy,z)],.022,6,tint='#ff5a3a' if z<7 else '#ffc25a',em=4)
    def dougong(x0,x1,z,n): 
        for i in range(n): 
            x=x0+(x1-x0)*(i+.5)/n
            for k in range(3): w=.12+.13*k; g.box(x-w,x+w,-.3-.2*k,.3+.2*k,z+.16*k,z+.16*k+.13,'flat',['#14684e','#d9a02c','#18408a'][k],'v',rough=.45,metal=.3 if k==1 else 0)
    def roof(x0,x1,z,d,rise):
        """a tiled hip with corners swept up"""
        n=26; c='#c88a1c'; hw=(x1-x0)/2; cx=(x0+x1)/2
        def lift(u): return .75*abs(u)**5
        for sd in(-1,1):
            P=[];U=[]
            for v in np.linspace(0,1,6):
                P.append([(cx+u*(hw+.55*(1-v))*(1-.10*v),sd*d*(1-v),z+rise*(v**1.55)+lift(u)*(1-v)**1.5) for u in np.linspace(-1,1,n)]); U.append([(p[0]/1.5,v*d/1.1) for p in P[-1]])
            P=np.array(P); g.sheet(P if sd<0 else P[:,::-1],np.array(U) if sd<0 else np.array(U)[:,::-1],'roof',c,'v',rough=.55); lo=P.copy(); lo[:,:,2]-=.10; g.sheet(lo[:,::-1] if sd<0 else lo,np.array(U),'paint','#8a1a10','v')
            e=P[0]; g.tube(e+np.array([0,0,-.02]),.075,7,tint='#d9a02c',metal=.8,rough=.35); g.tube(e+np.array([0,sd*.05,.075]),.028,6,tint='#ffc25a',em=4.5)
            for i in range(0,n-1): 
                for q in(.25,.75): p=e[i]*(1-q)+e[i+1]*q; g.push(tr(p[0],p[1]+sd*.02,p[2]-.10)@rotx(math.pi/2)); g.lathe([(.001,-.02),(.065,-.02),(.065,.02),(.001,.02)],8,tint='#1b6a4a',rough=.3); g.pop()
            for u in(0,n-1): g.tube([P[k][u] for k in range(6)],.09,7,tint='#1b6a4a',rough=.3); t=P[0][u]; s_=-1 if u==0 else 1; g.tube([t,t+np.array([s_*.25,sd*.1,.18]),t+np.array([s_*.42,sd*.15,.50]),t+np.array([s_*.36,sd*.12,.72])],[.09,.075,.05,.015],7,tint='#e8b03a',metal=.8,rough=.3)
        r=[(cx+u*hw*.9,0,z+rise+.05+.22*abs(u)**4) for u in np.linspace(-1,1,17)]; g.tube(r,.15,8,tint='#1b6a4a',rough=.3); g.tube([(p[0],0,p[2]+.17) for p in r],.06,6,tint='#e8b03a',metal=.8,rough=.3); return z+rise
    dougong(-8.7,-4.3,6.9,9); roof(-9.5,-3.7,7.4,1.7,1.0); dougong(4.3,8.7,6.9,9); roof(3.7,9.5,7.4,1.7,1.0); dougong(-4.6,4.6,8.55,15); t=roof(-5.6,5.6,9.05,2.2,1.35)
    g.sphere((0,0,t+.85),.36,16,10,tint='#ffb03a',em=2.2); [g.tube([(.0+.42*math.cos(a),0,t+.85+.42*math.sin(a)),(.62*math.cos(a+.15),0,t+.85+.62*math.sin(a+.15))],[.05,.01],5,tint='#e0702a',em=.5) for a in np.linspace(0,2*np.pi,13)[:-1]]
    for sd in(-1,1): # two dragons on the ridge facing the pearl
        q=np.linspace(0,1,40); P=[(sd*(.95+3.3*a),.0,t+.42+.30*math.sin(a*13)*(1-.3*a)+.45*(1-a)**3) for a in q]; g.tube(P,[.16*(1-.75*a)+.02 for a in q],8,tint='#e0a52c',metal=.85,rough=.32); g.sphere((sd*.85,0,t+.93),(.24,.15,.16),10,7,tint='#e8b03a',metal=.85,rough=.3)
        for a in np.linspace(.04,.95,16): i=int(a*39); p=np.array(P[i]); g.tube([p+(0,0,.1),p+(sd*.08,0,.30*(1-.5*a))],[.05,.005],4,tint='#1b7a52')
        [g.tube([(sd*.95,y,t+1.02),(sd*1.15,y*1.6,t+1.35)],[.03,.008],5,tint='#e8b03a',metal=.8) for y in(-.08,.08)]
    for x in(-6.5,-2.6,0,2.6,6.5):
        for sd in(-1,1): g.light('SPOT',(x,sd*4.2,.4),7500,'#ffc685',.25,1.55,(0,-sd*.55,1)); g.box(x-.16,x+.16,sd*3.4-.1,sd*3.4+.1,.02,.22,'flat','#26282a','v')
    for x in(-6.5,6.5): lantern(g,(x,0,4.6),.42,3)
    for x in(-2.2,2.2): lantern(g,(x,0,5.6),.46,3)
    g.pop()
def skyline(g):
    R=random.Random(8); g2=g
    def tower(s,l,w,d,h,layer,em,top=0):
        g.push(frame_at(s,l,0)); k=dict(layer=layer,g='k',em=em); t=(.25,.26,.3)
        g.box(-w/2,w/2,-d/2,d/2,0,h,tint=t,skip='tu',**k); g.box(-w/2,w/2,-d/2,d/2,h,h+1,'flat','#16181d','k',skip='u',em=0)
        if top: g.box(-w/3,w/3,-d/3,d/3,h,h+top,tint=t,skip='u',**k)
        q=R.random(); c=R.choice(['#ff2fa8','#28d8ff','#8a4bff','#ffb030','#ff3a4a'])
        if q<.55:
            for z in((h-1.2,h-.5) if q<.35 else (h-1.2,)): [g.box(x0,x1,y0,y1,z,z+.45,'flat',c,'k',em=2.6) for x0,x1,y0,y1 in((-w/2-.15,w/2+.15,-d/2-.15,-d/2),(-w/2-.15,w/2+.15,d/2,d/2+.15),(-w/2-.15,-w/2,-d/2,d/2),(w/2,w/2+.15,-d/2,d/2))]
        if q<.16: [g.box(x-.2,x+.2,-d/2-.2,-d/2,h*.35,h-1.2,'flat',c,'k',em=2.2) for x in(-w/2,w/2)]
        g.box(-.3,.3,-.3,.3,h+top,h+top+6,'flat','#222','k'); g.sphere((0,0,h+top+6.3),.45,6,4,tint='#ff2010',g='k',em=8); g.pop()
    for i in range(30):
        s=R.uniform(230,430); l=R.uniform(-190,190); tower(s,l,R.uniform(16,30),R.uniform(16,28),R.uniform(34,120)*(1.25 if abs(l)<60 else 1),R.choice(['sky1','sky2','sky3','sky2']),R.uniform(.25,.6),R.choice([0,0,8,14]))
    for i in range(14):
        s=R.uniform(-330,-170); tower(s,R.uniform(-150,150),R.uniform(16,28),R.uniform(16,28),R.uniform(30,90),R.choice(['sky1','sky2','sky3']),R.uniform(.25,.5),R.choice([0,10]))
    for sd in(-1,1):
        for i in range(12): s=-60+i*24; tower(s+R.uniform(-5,5),sd*R.uniform(48,95),R.uniform(14,22),R.uniform(14,22),R.uniform(26,60),R.choice(['sky1','sky2','sky3']),R.uniform(.2,.45))
_pole,_lantern,_bulb,_cart=pole,lantern,bulb,cart
def _polek(g,sd,tf): # the lamp arm reaches over the road, so the two sides are two parts
    _o=frame_at; globals()['frame_at']=lambda *a:np.eye(4)
    try: _pole(g,0,sd,tf)
    finally: globals()['frame_at']=_o
def pole(g,s,sd,tf=False): g.push(frame_at(s,sd*(HR+.62),KH)); g.part(('pole',sd,tf),lambda t:_polek(t,sd,tf)); g.pop()
lantern=shared(_lantern,lambda g,p,r=.2,em=2.6:((r,em),((0,0,0),r,em)),lambda p,*a:tr(*p))
bulb=shared(_bulb,lambda g,p:((),((0,0,0),)),lambda p:tr(*p))
def _cartk(g,sd,kind,menu,uc):
    _o=frame_at; globals()['frame_at']=lambda *a:np.eye(4)
    try: _cart(g,0,sd,kind,menu,uc)
    finally: globals()['frame_at']=_o
def cart(g,s,sd,kind,menu,uc): g.push(frame_at(s,sd*(HR+.95),KH)); g.part(('cart',sd,kind,uc),lambda t:_cartk(t,sd,kind,menu,uc)); g.pop()
def build(g):
    R=g.R; ground(g)
    # ---- rows of shophouses: (width, kind, fascia, style) from the start end to the gate
    right=[(4.7,'shut','f_cloth','plain'),(4.5,'goods','f_pharm','tile'),(4.8,'gold','f_kimlei','classic'),(4.4,'goods','f_coffee','balcony'),(4.6,'food','f_noodle','modern'),(4.7,'herb','f_herb','breeze'),(4.6,'goods','f_massage','tile'),(4.5,'goods','f_bakery','plain'),
     (4.8,'gold','f_kimlung','classic'),(4.6,'food','f_dimsum','modern'),(4.5,'tea','f_tea','balcony'),(4.7,'shut',None,'tile'),(4.7,'gold','f_kimfeng','classic'),(4.7,'food','f_seafood','breeze'),(4.8,'gold','f_kimleaf','classic'),(4.4,'herb','f_birdnest','tile2'),(4.7,'gold','f_kimlin','modern'),
     (4.6,'goods','f_mart','balcony'),(4.6,'goods','f_amulet','tile'),(4.8,'gold','f_kimhou','plain'),(4.5,'food','f_noodle','classic'),(4.7,'goods','f_fruit','modern'),(4.6,'gold','f_kimhai','tile2'),(4.5,'shut',None,'breeze'),(4.7,'goods','f_pharm','balcony'),(4.7,'gold','f_kimma','classic'),(4.6,'goods','f_massage','plain'),(4.6,'shut','f_cloth','tile'),
     (4.8,'gold','f_kimyue','tile2'),(4.5,'goods','f_coffee','modern'),(4.7,'gold','f_kimhun','classic'),(4.6,'food','f_seafood','plain'),(4.8,'gold','f_kimlung','balcony'),(4.4,'herb','f_herb','tile'),(4.7,'goods','f_mart','breeze'),(4.6,'gold','f_kimfeng','classic'),(4.6,'food','f_dimsum','plain'),(4.8,'gold','f_kimlei','modern'),(4.5,'shut',None,'tile')]
    left=[(4.6,'food','f_seafood','tile'),(4.7,'gold','f_kimleaf','plain'),(4.5,'goods','f_mart','modern'),(4.7,'herb','f_birdnest','classic'),(4.6,'goods','f_bakery','balcony'),(4.7,'gold','f_kimma','tile2'),(4.5,'shut','f_cloth','breeze'),(4.7,'gold','f_kimhun','plain'),(4.6,'food','f_noodle','classic'),
     (4.6,'goods','f_fruit','tile'),(4.8,'gold','f_kimyue','modern'),(4.5,'goods','f_massage','balcony'),(4.8,'gold','f_kimhou','classic'),(4.5,'goods','f_pharm','plain'),(4.7,'herb','f_herb','classic'),(4.7,'gold','f_kimhai','breeze'),(4.5,'goods','f_coffee','tile'),(4.8,'gold','f_kimlin','tile2'),(4.6,'tea','f_tea','modern'),(4.6,'food','f_dimsum','balcony'),
     (4.8,'gold','f_kimlung','classic'),(4.5,'goods','f_amulet','plain'),(4.6,'goods','f_bakery','tile'),(4.8,'gold','f_kimleaf','breeze'),(4.6,'herb','f_birdnest','plain'),(4.5,'shut',None,'modern'),(4.8,'gold','f_kimfeng','classic'),(4.6,'food','f_noodle','balcony'),(4.6,'goods','f_mart','tile2'),
     (4.8,'gold','f_kimlei','plain'),(4.5,'goods','f_massage','tile2'),(4.7,'gold','f_kimma','balcony'),(4.6,'food','f_seafood','classic'),(4.6,'goods','f_fruit','modern'),(4.8,'gold','f_kimyue','tile'),(4.5,'goods','f_coffee','breeze'),(4.7,'gold','f_kimhun','plain'),(4.5,'shut',None,'classic'),(4.7,'gold','f_kimhou','modern')]
    info=[]
    for sd,row in((1,right),(-1,left)):
        s=S0+.5
        for w,k,sg,st in row:
            if s>S1+1: break
            gap=.02; c=s+w/2; fr=frame_at(c,sd*(HR+SW),0)@rotz(-math.pi/2 if sd>0 else math.pi/2)@tr(-w/2,0,0); g.push(fr); top=shophouse(g,w,k,sg,st,R.choice([2,2,3,3]) if st!='classic' else 2); g.pop(); info.append((sd,round(s,1),w,k,sg,st)); s+=w*(1+ (sd*0)/RAD)+gap
    json.dump(info,open('/home/claude/scratch/opus/tex/info.json','w'))
    # closing the two ends: a cross street behind the start, a round of houses beyond the gate
    for i in range(9):
        g.push(frame_at(S0-24,-20.5+i*4.6,0)@rotz(math.pi)@tr(-4.6,0,0)); shophouse(g,4.58,['shut','gold','shut','food','herb','shut','gold','goods','shut'][i],[None,'f_kimyue','f_cloth','f_noodle','f_herb',None,'f_kimhou','f_pharm','f_cloth'][i],STY[i%8],3); g.pop()
    for i in range(11):
        g.push(frame_at(S1+52,-25.4+i*4.6,0)); shophouse(g,4.58,['shut','goods','shut','gold','food','shut','gold','shut','herb','shut','goods'][i],[None,'f_pharm','f_cloth','f_kimlei','f_seafood',None,'f_kimhun',None,'f_herb','f_cloth','f_bakery'][i],STY[(i*3)%8],3); g.pop()
    for sd in(-1,1):
        for i in range(8): g.push(frame_at(S1+8+i*4.65,sd*23.4,0)@rotz(-math.pi/2 if sd>0 else math.pi/2)); shophouse(g,4.6,['shut','goods','shut','food','shut','gold','shut','shut'][(i+(sd>0)*3)%8],None if i%2 else 'f_cloth',STY[(i*5+sd)%8],3) if i%2==0 or True else 0; g.pop()
    # ---- signs over the street
    ps=[(1,-30,'p_kimhun',5.2),(-1,-26,'p_seafood',5.0),(1,-20,'p_foot',5.4),(-1,-17,'p_dragon',5.6),(1,-12,'p_noodle',5.0),(-1,-9,'p_lotus',5.6),(1,-3,'p_cinema',5.8),(-1,0,'p_karaoke',5.6),(-1,6,'p_congee',4.9),(1,8,'p_herb',5.2),(1,13.4,'p_kimhou',6.0),(-1,14.5,'p_dimsum',5.2),(1,20.6,'p_foot',5.4),(-1,23.5,'p_hotel',6.2),(1,27.8,'p_dragon',5.6),(-1,30.4,'p_kimleaf',5.8),(1,34.5,'p_coffee',5.0),(-1,38,'p_cinema',5.8),
        (1,41,'p_kimfeng',5.4),(-1,46,'p_herb',5.4),(1,47.4,'p_karaoke',5.8),(-1,53,'p_noodle',5.0),(1,54,'p_open24',6.4),(-1,58,'p_dragon',5.8),(1,60.5,'p_hotel',6.2),(-1,64.5,'p_foot',5.4),(1,67,'p_lotus',5.6),(-1,71,'p_tea',5.0),(1,74.5,'p_kimhou',5.8),(-1,78,'p_kimfeng',5.4),(1,82,'p_dimsum',5.2),(-1,85,'p_open24',6.6),(1,89,'p_cinema',5.8),
        (-1,94,'p_hotel',6.0),(1,97,'p_herb',5.2),(-1,101,'p_kimyue',5.8),(1,105,'p_karaoke',5.8),(-1,109,'p_birdnest',5.0),(1,113,'p_seafood',5.4),(-1,117,'p_kimleaf',5.4),(1,121,'p_dragon',5.6)]
    for sd,s,n,z in ps: projecting(g,s,sd,n,z,R.choice([.25,.4,.6,.9]) if SIGNS[n]['w']<1.6 else .3)
    for s in(34,66,100): lanternstring(g,s)
    # ---- poles and cables
    SR=[-46,-22,2,25.5,49.5,73.5,97.5,121]; SL=[-36,-12,11.5,35.5,59.5,83.5,107.5,126]
    for i,s in enumerate(SR): pole(g,s,1,i%2==1)
    for i,s in enumerate(SL): pole(g,s,-1,i%2==0)
    cables(g,SR,1); cables(g,SL,-1)
    for s in(18,77): A,B=W(s,-(HR+.62),6.4),W(s+7,HR+.62,6.6); [g.cable(A+np.array([0,0,.12*k]),B+np.array([0,0,.1*k]),R.uniform(.5,1.2),R.choice([.009,.014]),12,raw=True) for k in range(4)]
    # ---- food stalls
    cart(g,17.5,1,'noodle','m_noodle',None); cart(g,30,1,'durian','m_durian','#c8322a'); cart(g,44,1,'satay','m_satay','#2a5fa0'); cart(g,57,1,'pom','m_pom',None); cart(g,79,1,'noodle','m_noodle','#2f7a4a'); cart(g,109,1,'durian','m_durian','#c8322a')
    cart(g,8.5,-1,'pom','m_pom','#c8322a'); cart(g,27,-1,'chest','m_chest',None); cart(g,50.5,-1,'noodle','m_noodle','#2f7a4a'); cart(g,67,-1,'durian','m_durian',None); cart(g,89,-1,'satay','m_satay','#c8322a'); cart(g,-20,1,'chest','m_chest','#2a5fa0'); cart(g,-28,-1,'noodle','m_noodle',None)
    # tables and stools along the pavement
    seats=[]
    for sd,s in((1,20.6),(1,22.6),(1,47.2),(-1,53.6),(-1,55.6),(1,82),(1,84),(-1,92),(-1,-24)):
        g.push(frame_at(s,sd*(HR+1.05),KH)); table(g,0,0,0); 
        for k,a in enumerate((0,math.pi/2,math.pi,-math.pi/2)): 
            if R.random()<.95: x,y=.62*math.cos(a),.62*math.sin(a); g.push(tr(x,y,0)@rotz(R.uniform(-.3,.3))); stool(g,'#c21a1a' if sd>0 else '#1f57a8'); g.pop()
        g.pop()
    # pavement clutter by the walls
    items=['carton','crate','bag','bin','planter','chair','lpg','truck','ubox','epot','vase','wstool']
    for sd in(-1,1):
        s=S0+3
        while s<S1-2:
            it=R.choice(items); g.push(frame_at(s,sd*(HR+SW-.34),KH)@rotz((-1 if sd>0 else 1)*math.pi/2+R.uniform(-.12,.12)))
            if it=='carton': [g.inst('carton',tr(R.uniform(-.05,.05),0,.34*k)@rotz(R.uniform(-.2,.2))) for k in range(R.randint(1,4))]
            elif it=='crate': [g.inst('crate',tr(0,0,.255*k)@rotz(R.uniform(-.06,.06)),R.choice([(1,1,1),(.35,.6,1.3),(1.1,.3,.25)])) for k in range(R.randint(2,5))]
            elif it=='planter': g.inst('planter'); [potplant(g,x,0,.18,.9) for x in(-.25,.25)]
            else: g.inst(it)
            g.pop(); s+=R.uniform(3.2,6.5)
    gate(g,S1+13); skyline(g)
if __name__=='__main__':
    import sys; g=Geo(12); g.lib=pickle.load(open('/home/claude/scratch/opus/tex/props.pkl','rb')); build(g)
    o,p,f=pack(g.charts); print('charts',len(g.charts),'pages',p,f,'lights',len(g.lights)); print({k:sum(len(q['F']) for q in v) for k,v in g.G.items()}); print({k:sum(len(q['P']) for q in v) for k,v in g.G.items()})
