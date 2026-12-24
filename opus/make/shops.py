"""The shophouses. Local axes: x along the front, -y towards the street, z up. The front wall stands at y = 0."""
from geo import *
WALLS=['#d9cbb0','#cfd6cc','#d8b48c','#c9c4b8','#b9c7c4','#dcc6a0','#c98f72','#e2dccb','#a9b7ab','#c7a9a0','#d6d2c4','#b7a68c']
def win_panel(g,x0,x1,z0,z1,y,kind):
    c,r=kind%4,1-kind//4; u0=c/4+.004; u1=(c+1)/4-.004; v0=r/2+.004; v1=(r+1)/2-.004
    em=[.9,.8,.8,.95,0,.0,.0,0][kind]; g.quad((x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1),'window',uv=(u0,v0,u1,v1),em=em)
def frame(g,x0,x1,z0,z1,y,t=.05,d=.06,tint='#3c4240',mull=1,trans=0,**k):
    b=lambda a,b_,c,e:g.box(a,b_,y-d,y,c,e,'flat',tint,'v',skip='b',rough=.45,**k)
    b(x0,x1,z0,z0+t); b(x0,x1,z1-t,z1); b(x0,x0+t,z0+t,z1-t); b(x1-t,x1,z0+t,z1-t)
    for i in range(1,mull+1): x=x0+(x1-x0)*i/(mull+1); b(x-t*.4,x+t*.4,z0+t,z1-t)
    if trans: b(x0+t,x1-t,trans-t*.4,trans+t*.4)
def window(g,x0,x1,z0,z1,lit=None,tint='#3c4240',mull=1,trans=0,dep=.18,wall=0):
    """an opening's lining, the room behind, the frame and the glass; the caller leaves the hole"""
    R=g.R; k=lit if lit is not None else (R.choice([0,1,2,3]) if R.random()<.36 else R.choice([4,5,6,7])); n=max(1,round((x1-x0)/.9))
    for i in range(n): a=x0+(x1-x0)*i/n; b=x0+(x1-x0)*(i+1)/n; win_panel(g,a,b,z0,z1,wall+dep+.12,k)
    frame(g,x0,x1,z0,z1,wall+dep,tint=tint,mull=mull,trans=trans); g.quad((x0,wall+dep-.02,z0),(x1,wall+dep-.02,z0),(x1,wall+dep-.02,z1),(x0,wall+dep-.02,z1),'flat',(.02,.025,.03),'g')
def wall_with_holes(g,x0,x1,z0,z1,holes,layer,tint,y=0,dep=.18):
    """a wall with rectangular holes (hx0,hx1,hz0,hz1) in one row each, plus the reveals"""
    zs=sorted({z0,z1,*[h[2] for h in holes],*[h[3] for h in holes]}); o=(g.R.random(),g.R.random()); m=SIZE[layer]
    def q(a,b,c,d):
        if b-a<1e-3 or d-c<1e-3: return
        g.quad((a,y,c),(b,y,c),(b,y,d),(a,y,d),layer,tint,uv=(a/m+o[0],c/m+o[1],b/m+o[0],d/m+o[1]))
    for a,b in zip(zs[:-1],zs[1:]):
        hs=sorted([h for h in holes if h[2]<=a+1e-6 and h[3]>=b-1e-6]); x=x0
        for h in hs: q(x,h[0],a,b); x=h[1]
        q(x,x1,a,b)
    for h in holes:
        a,b,c,d=h[:4]; k=dict(layer=layer,tint=tint)
        g.quad((a,y,c),(b,y,c),(b,y+dep,c),(a,y+dep,c),**k); g.quad((a,y+dep,d),(b,y+dep,d),(b,y,d),(a,y,d),**k); g.quad((a,y,c),(a,y+dep,c),(a,y+dep,d),(a,y,d),**k); g.quad((b,y+dep,c),(b,y,c),(b,y,d),(b,y+dep,d),**k)
def grille(g,x0,x1,z0,z1,y,st=.13,tint='#5a5f5a',bow=0):
    n=max(2,round((x1-x0)/st)); r=.007
    for i in range(n+1): x=x0+(x1-x0)*i/n; g.box(x-r,x+r,y-r,y+r,z0,z1,'flat',tint,'v',skip='tub',rough=.6)
    for z in(z0,(z0+z1)/2,z1): g.box(x0,x1,y-r*1.4,y+r*1.4,z-r*1.6,z+r*1.6,'flat',tint,'v',skip='lrb',rough=.6)
def rail(g,x0,x1,y,z,h=.95,tint='#4c564f',st=.12,side=.8):
    grille(g,x0,x1,z+.06,z+h,y,st,tint); g.box(x0,x1,y-.025,y+.025,z+h-.03,z+h+.02,'flat',tint,'v',skip='lr',rough=.5)
    for x in(x0,x1): 
        for k in range(5): yy=y+side*k/4; g.box(x-.007,x+.007,yy-.007,yy+.007,z+.06,z+h,'flat',tint,'v',skip='tu')
        g.box(x-.02,x+.02,y,y+side,z+h-.03,z+h+.02,'flat',tint,'v',skip='fb')
def ac(g,x,z,y=-.02):
    g.inst('ac',tr(x,y-.24,z)); g.tube([(x+.4,y-.1,z+.3),(x+.52,y-.04,z+.4),(x+.54,y-.03,z+1.1),(x+.54,y+.04,z+1.35)],.022,6,tint='#d8d4c8')
    for s in(-.28,.28): g.box(x+s-.02,x+s+.02,y-.45,y,z-.05,z,'flat','#6a6a66','v')
def drain(g,x,z0,z1,y=-.09): g.tube([(x,y,z0),(x,y,z1)],.045,7,'flat','#8f8a7c'); [g.box(x-.06,x+.06,y-.02,.0,z,z+.03,'flat','#6d695f','v') for z in np.arange(z0+.6,z1,1.6)]
def potplant(g,x,y,z,s=.6): 
    g.push(tr(x,y,z)); g.lathe([(.001,0),(.10*s*1.6,0),(.15*s*1.6,.24*s*1.6),(.13*s*1.6,.24*s*1.6),(.12*s*1.6,.2*s*1.6)],12,'flat',g.R.choice(['#8a4a2f','#77706a','#3f5a6a'])); g.inst('plant',tr(0,0,.3*s)@rotz(g.R.random()*6)@scl(s*.62)); g.pop()
def laundry(g,x0,x1,y,z):
    g.tube([(x0,y,z),(x1,y,z)],.012,5,tint='#aaa'); x=x0+.1
    while x<x1-.35:
        w=g.R.uniform(.28,.42); h=g.R.uniform(.4,.62); c=g.R.choice(['#c9c5bb','#3a5a7a','#a2433a','#40604a','#d8b25a','#6d6f78']); P=[[(x+w*u+.0,y+.02*math.sin(u*9+z)*v,z-h*v) for u in np.linspace(0,1,6)] for v in np.linspace(1,0,4)]
        for f in(1,-1): g.sheet([[(p[0],p[1]-f*.004,p[2]) for p in r][::f] for r in P],np.zeros((4,6,2))+np.random.rand(4,6,2)*.2,'jersey',c,'v'); 
        x+=w+.06
def tank(g,x,y,z): g.push(tr(x,y,z)); g.lathe([(.001,0),(.55,0),(.56,.1),(.55,1.1),(.40,1.3),(.18,1.36),(.18,1.44),(.001,1.45)],18,'brushed','#c9ccd0',rough=.6,metal=.8); g.pop()
def fluor(g,x0,x1,y,z,c='#fff0d8',em=9): g.box(x0,x1,y-.03,y+.03,z-.05,z,'flat',c,'v',em=em)

# ------------------------------------------------------------------ ground floors
def interior(g,x0,x1,dep,h,wall='#f3e6d0',back='flat',floor='floor',backtint=(1,1,1),bem=0,tub=2,em=14,lc='#ffe2b8',power=38):
    y0=.3; k=dict(tint=wall,rough=.6); g.quad((x0,y0,.16),(x1,y0,.16),(x1,dep,.16),(x0,dep,.16),floor,rough=.3); g.quad((x0,dep,h),(x1,dep,h),(x1,y0,h),(x0,y0,h),'plaster','#efe9dc')
    g.quad((x0,y0,.16),(x0,dep,.16),(x0,dep,h),(x0,y0,h),'plaster',wall); g.quad((x1,dep,.16),(x1,y0,.16),(x1,y0,h),(x1,dep,h),'plaster',wall); g.quad((x0,dep,.16),(x1,dep,.16),(x1,dep,h),(x0,dep,h),'plaster',wall)
    for i in range(tub):
        y=y0+.5+(dep-y0-.8)*i/max(1,tub-1)
        for s in(.28,.72): x=x0+(x1-x0)*s; fluor(g,x-.6,x+.6,y,h-.005,lc,em)
        g.light('AREA',((x0+x1)/2,y,h-.08),power,lc,(x1-x0)*.7,.25)
def glassfront(g,x0,x1,z0,z1,y,n=3,tint='#b98a3a',metal=.8):
    fr=.045
    for i in range(n+1): x=x0+(x1-x0)*i/n; g.box(x-fr/2,x+fr/2,y-.04,y+.04,z0,z1,'brushed',tint,'v',rough=.4,metal=metal,skip='tu')
    for z in(z0+.03,z1-.03,z0+.95 if z1-z0>2 else z1-.03): g.box(x0,x1,y-.035,y+.035,z-.03,z+.03,'brushed',tint,'v',rough=.4,metal=metal,skip='lr')
    g.quad((x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1),'flat',(.02,.02,.02),'g')
def import_lantern(g,p):
    import sys; m=sys.modules.get('street') or sys.modules['__main__']; m.lantern(g,p,.17)
def goldshop(g,w,h,sg):
    R=g.R; x0,x1=.2,w-.2; top=3.02; dep=4.6; red='#b30d12'
    interior(g,x0,x1,dep,top,'#c21418',tub=2,em=13,lc='#ffe0ac',power=34)
    # display walls: back and both sides, over a red plinth, gold trim between the bays
    for (a,b,d) in(('b',0,0),('l',0,0),('r',0,0)):
        if a=='b': P=((x0,dep-.06,.95),(x1,dep-.06,.95),(x1,dep-.06,2.82),(x0,dep-.06,2.82)); W=x1-x0
        elif a=='l': P=((x0+.05,.55,.95),(x0+.05,dep,.95),(x0+.05,dep,2.82),(x0+.05,.55,2.82)); W=dep-.55
        else: P=((x1-.05,dep,.95),(x1-.05,.55,.95),(x1-.05,.55,2.82),(x1-.05,dep,2.82)); W=dep-.55
        g.quad(*P,'p_gold',uv=(0,.18,W/1.5,1.0-.005),em=.22,rough=.35)
    for i in range(4): x=x0+(x1-x0)*i/3; g.box(x-.05,x+.05,dep-.16,dep-.05,.16,2.95,'ornament','#ffd9a0','w',skip='tub',metal=.6)
    g.box(x0,x1,dep-.2,dep-.05,2.78,2.98,'ornament',(1,1,1),'w',skip='lrb',metal=.6)
    # an L of glass counters with trays of gold, stools before them
    for (a,b,c,d) in((x0+.05,x0+.62,.9,3.5),(x0+.62,x1-.75,3.0,3.5)):
        g.box(a,b,c,d,.16,.74,'ornament',red,'w',skip='u',metal=.2); g.box(a+.02,b-.02,c+.02,d-.02,.74,.755,'flat','#7a0a0e','v'); g.quad((a+.05,c+.05,.80),(b-.05,c+.05,.80),(b-.05,d-.05,.80),(a+.05,d-.05,.80),'p_gold',uv=(0,.36,(b-a)/1.,.36+(d-c)/2.0),em=.22,rough=.3)
        for (p,q) in(((a,c),(b,c)),((b,c),(b,d)),((b,d),(a,d)),((a,d),(a,c))): g.quad((*p,.75),(*q,.75),(*q,1.04),(*p,1.04),'flat',(.02,.02,.02),'g'); g.box(min(p[0],q[0])-.012,max(p[0],q[0])+.012,min(p[1],q[1])-.012,max(p[1],q[1])+.012,1.03,1.055,'brushed','#e8bb66','v',rough=.3,metal=1)
        g.quad((a,c,1.045),(b,c,1.045),(b,d,1.045),(a,d,1.045),'flat',(.02,.02,.02),'g')
    g.inst('till',tr(x0+.35,2.7,1.06)@rotz(-1.4)@scl(.6))
    for x in(1.7,2.5): g.push(tr(x,2.5,.16)); stool(g,'#c21a1a'); g.pop()
    # front: window display each side of an open door, red granite plinths
    dw=(w/2-.75,w/2+.75)
    for a,b in((x0,dw[0]),(dw[1],x1)):
        g.box(a,b,.02,.5,.16,.62,'granite','#d8a8a0' if False else (1.6,.35,.32),'w',skip='u',rough=.3); g.quad((a+.04,.50,.64),(b-.04,.50,.64),(b-.04,.50,2.7),(a+.04,.50,2.7),'p_gold',uv=(R.random(),.10,R.random()+(b-a)/1.4,.99),em=.22,rough=.3); glassfront(g,a,b,.62,2.75,.08,2,'#e2b25a',1)
        for s in(-1,1): g.quad((a+.04 if s<0 else b-.04,.08,.62),(a+.04 if s<0 else b-.04,.5,.62),(a+.04 if s<0 else b-.04,.5,2.75),(a+.04 if s<0 else b-.04,.08,2.75),'flat','#8a0c10') if s<0 else g.quad((b-.04,.5,.62),(b-.04,.08,.62),(b-.04,.08,2.75),(b-.04,.5,2.75),'flat','#8a0c10')
        fluor(g,a+.1,b-.1,.2,2.74,'#ffe6b0',10); g.light('AREA',((a+b)/2,.24,2.66),16,'#ffe0a8',(b-a)*.8,.1)
    g.box(x0,x1,-.02,.5,2.75,3.02,'ornament',(1,1,1),'w',skip='b',metal=.6)
    for x in(dw[0]+.02,dw[1]-.02): g.push(tr(x,-.12,.16)); lionpost(g); g.pop()
    fascia(g,w,3.02,sg,1.35)
    for x in(.55,w-.55): import_lantern(g,(x,-.62,2.52)); g.tube([(x,-.62,2.68),(x,-.62,2.97)],.006,4,tint='#2a1512')
    s=SIGNS['m_buy']; g.push(tr(x1-.62,-.05,1.05)); g.sign('m_buy',-.27,0,.54,.9,y=-.03); g.box(-.28,.28,-.029,.0,-.01,.91,'flat','#caa050','v',skip='f'); g.pop()
def lionpost(g):
    """a red pedestal with a brass incense urn: two handles, three feet, a domed lid"""
    g.lathe([(.001,0),(.17,0),(.17,.05),(.13,.09),(.13,.42),(.17,.47),(.17,.52),(.001,.52)],16,'ornament',(1.2,1,1),metal=.3); B=dict(tint='#d8982c',metal=1,rough=.26); g.push(tr(0,0,.52))
    for a in(0,2.09,4.19): g.tube([(.07*math.cos(a),.07*math.sin(a),.09),(.10*math.cos(a),.10*math.sin(a),.04),(.085*math.cos(a),.085*math.sin(a),0)],[.022,.018,.012],7,**B)
    g.lathe([(.001,.07),(.07,.075),(.125,.12),(.14,.17),(.13,.21),(.105,.235),(.115,.255),(.135,.265),(.135,.275),(.10,.28)],22,sharp=50,**B); g.lathe([(.12,.275),(.11,.30),(.075,.335),(.03,.35),(.022,.37),(.036,.392),(.022,.415),(.001,.42)],20,sharp=50,**B)
    for s in(-1,1): g.tube([(s*.12,0,.20),(s*.185,0,.215),(s*.195,0,.28),(s*.165,0,.33)],.013,7,**B)
    for i in range(16): a=i*math.pi/8; g.sphere((.140*math.cos(a),.140*math.sin(a),.17),.010,6,4,**B)
    g.pop()
def stool(g,tint='#c21a1a',h=.44):
    """the plastic stool of every street stall: a flared square shell with a round hole"""
    a=.115;b=.165;t=.012
    for i in range(4):
        g.push(rotz(i*math.pi/2)); 
        for (x0,x1,x2,x3) in((-a,-a*.45,-b,-b*.62),(a*.45,a,b*.62,b)): g.quad((x2,-b,0),(x3,-b,0),(x1,-a,h-.02),(x0,-a,h-.02),'flat',tint,'v',rough=.35); g.quad((x3,-b+t,0),(x2,-b+t,0),(x0,-a+t,h-.02),(x1,-a+t,h-.02),'flat',tint,'v',rough=.35)
        g.quad((-a*1.02,-a*1.04,h-.1),(a*1.02,-a*1.04,h-.1),(a,-a,h-.02),(-a,-a,h-.02),'flat',tint,'v',rough=.35); g.pop()
    g.rbox(-a-.012,a+.012,-a-.012,a+.012,h-.03,h,.012,2,'flat',tint,rough=.35)
def fascia(g,w,z,sg,hh,out=.38,frame_tint='#8a6a2a'):
    sg=sg or 'f_kimhun'; s=SIGNS[sg]; h=s['h']; W=w-.14; g.push(tr(.07,-out,z)); g.sign(sg,0,.02,W,h); g.box(0,W,.004,out-.02,0,h+.04,'paint','#5a2a22','w',skip='fb'); 
    g.box(-.03,W+.03,-.05,.03,h+.02,h+.09,'flat',frame_tint,'v',rough=.4); g.box(-.03,W+.03,-.05,.03,-.05,.02,'flat',frame_tint,'v',rough=.4)
    for x in(W*.2,W*.5,W*.8): g.push(tr(x,-.10,-.052)); g.lathe([(.055,0),(.001,-.004)],10,tint='#ffe6bd',em=14); g.lathe([(.075,-.002),(.055,.0),(.055,.02)],10,tint='#8a8a86'); g.pop()
    g.light('AREA',(W/2,-.10,-.08),46 if 'kim' in sg else 30,'#ffd6a0',W*.8,.10,(0,-.28,-1))
    g.light('AREA',(W/2,-.62,h+.22),float(g.R.uniform(26,44)),g.R.choice(['#ffd2a0','#ffc48a','#ffe2c4','#ffb0a0','#ffd2a0','#cfe4ff']),W*.8,.22,(0,.62,1))
    if s['em']<1: # board lit by little arm lamps
        n=4
        for i in range(n): x=W*(i+.5)/n; g.tube([(x,.02,h+.1),(x,-.2,h+.26),(x,-.42,h+.24)],.012,5,tint='#222'); g.push(tr(x,-.44,h+.16)@rotx(-.6)); g.lathe([(.02,.10),(.07,.03),(.085,0)],8,tint='#26282a'); g.lathe([(.07,.012),(.001,.02)],8,tint='#ffe2b0',em=16); g.pop(); g.light('SPOT',(x,-.46,h+.15),30,'#ffd9a0',.05,1.9,(0,.55,-1))
    g.pop()
def shutters(g,w,h,sg=None,tint='#9aa3a0',graf=False):
    y=.22; n=2 if w<4.4 else 3; x0,x1=.2,w-.2; ly='shutter' if g.R.random()<.6 else 'shutter_rust'; hh=3.0
    for i in range(n):
        a=x0+(x1-x0)*i/n; b=x0+(x1-x0)*(i+1)/n; g.quad((a+.04,y,.16),(b-.04,y,.16),(b-.04,y,hh),(a+.04,y,hh),ly,tint); g.box(b-.05,b+.05,y-.07,y+.03,.16,hh,'flat','#6d716e','v',skip='tub',rough=.5); g.box(a+.04,b-.04,y-.05,y,.16,.26,'brushed','#777','v',skip='bu',rough=.5,metal=.6)
        g.box((a+b)/2-.05,(a+b)/2+.05,y-.07,y-.04,.62,.68,'brushed','#aaa','v',metal=1)
    g.box(x0-.05,x0+.04,y-.07,y+.03,.16,hh,'flat','#6d716e','v',skip='tub'); g.quad((x0,0,3.0),(x1,0,3.0),(x1,.3,3.0),(x0,.3,3.0)[:],'concrete','#8f8a80'); g.quad((x0,.3,hh-.001),(x1,.3,hh-.001),(x1,0,hh-.001),(x0,0,hh-.001),'concrete','#8f8a80')
    g.box(x0,x1,-.02,.16,hh,hh+.32,'corrug','#8f9896','w',skip='b')
    if not sg: g.light('AREA',(w/2,-.8,4.9),24,'#ffcf9a',w*.7,.2,(0,.6,1))
    if sg: fascia(g,w,3.05,sg,1.2)
    else: g.quad((x0,0,hh+.32),(x1,0,hh+.32),(x1,0,h),(x0,0,h),'plaster_dirty','#b8b0a0')
def openshop(g,w,h,sg,kind):
    x0,x1=.2,w-.2; R=g.R; top=3.0; P={'herb':('p_herb','#cdbb98','#ffe0b0'),'tea':('p_herb','#5a3a22','#ffd79a'),'goods':('p_goods','#e4ebe6','#f1f6ff'),'pharm':('p_goods','#eef6f2','#eef8ff'),'food':('tile_long','#e8efe9','#f4fbff')}[kind]
    dep=4.4; interior(g,x0,x1,dep,top,P[1],tub=2,em=11,lc=P[2],power=42)
    if kind=='food':
        for A,B in(((x0+.01,.35),(x0+.01,dep)),((x0,dep-.01),(x1,dep-.01)),((x1-.01,dep),(x1-.01,.35))): g.quad((*A,.16),(*B,.16),(*B,1.7),(*A,1.7),'tile_long','#e6eee9',rough=.3)
        for y in(1.4,2.9):
            for x in(1.1,w-1.1): table(g,x,y,.16,food=True)
        # a drinks fridge, a fan, a noodle counter at the back
        g.box(x1-.95,x1-.2,dep-.75,dep-.1,.16,2.1,'gloss','#d8dde0','v',skip='bu'); g.quad((x1-.90,dep-.755,.40),(x1-.25,dep-.755,.40),(x1-.25,dep-.755,1.75),(x1-.90,dep-.755,1.75),'p_goods',uv=(.02,.0,.34,.70),em=.5); g.box(x1-.92,x1-.23,dep-.765,dep-.755,1.80,2.05,'gloss','#c8201c','v',em=.8)
        g.box(x0+.2,x0+2.0,dep-.9,dep-.4,.16,1.0,'brushed','#d4d8da','v',metal=.9,rough=.8); [g.inst(q,tr(x0+.5+.45*i,dep-.65,1.0)) for i,q in enumerate(('pot','epot','pot'))]
        for i in range(3): g.push(tr(1.0+i*1.1,dep-.05,2.0)); g.box(-.42,.42,-.02,0,0,.55,'flat',R.choice(['#e8d04a','#d8452e','#f1ede0']),'v',em=.35); [g.box(-.34,.34,-.024,-.02,.08+.09*j,.12+.09*j,'flat','#5a1a10','v') for j in range(4)]; g.pop()
    else:
        ph=min(2.0,top-.5)
        g.quad((x0,dep-.03,.5),(x1,dep-.03,.5),(x1,dep-.03,.5+2.3),(x0,dep-.03,.5+2.3),P[0],uv=(0,0,(x1-x0)/2.,1.15),em=.28); g.quad((x0+.03,.5,.5),(x0+.03,dep,.5),(x0+.03,dep,2.8),(x0+.03,.5,2.8),P[0],uv=(.1,0,2.1,1.15),em=.28); g.quad((x1-.03,dep,.5),(x1-.03,.5,.5),(x1-.03,.5,2.8),(x1-.03,dep,2.8),P[0],uv=(.3,0,2.3,1.15),em=.28)
        wd='wood' if kind in('herb','tea') else 'flat'; g.box(x0+.7,x1-.3,2.7,3.2,.16,1.02,wd,'#e8e8e4' if wd=='flat' else (1,1,1),'w',skip='u',rough=.4); g.box(x0+.66,x1-.26,2.66,3.24,1.02,1.06,'marble',(1,1,1),'v',rough=.2)
        for i in range(3): g.inst(R.choice(['vase','teapot','bvase']) if kind in('herb','tea') else 'carton',tr(x0+1+i*1.1,2.92,1.06)@rotz(R.random()*6)@scl(.7 if kind in('herb','tea') else .5))
        for i in range(3): crate_goods(g,x0+.55+i*1.35,.85,.16,kind)
    # folded steel shutter in its box
    g.box(x0,x1,-.02,.3,2.78,3.02,'corrug','#8b9491','w',skip='b'); 
    for x in(x0-.02,x1-.04): g.box(x,x+.06,.02,.12,.16,2.8,'flat','#747a78','v',skip='tu')
    fascia(g,w,3.05,sg or 'f_cloth',1.2)
def crate_goods(g,x,y,z,kind):
    R=g.R; g.box(x-.5,x+.5,y-.3,y+.3,z,z+.5,'wood',(1,1,1),'w',skip='u'); c=[('#7a4a22',),('#c49a5a',),('#5a2a12',),('#a8762f',)]
    for i in range(3):
        cx=x-.33+i*.33; g.push(tr(cx,y,z+.5)); g.lathe([(.001,0),(.13,0),(.155,.2),(.165,.2),(.165,.22),(.15,.22)],12,'canvas','#d8cba8'); t=R.choice(c)[0]
        g.lathe([(.148,.19),(.09,.235),(.001,.255)],10,'jersey',t,rough=.9)
        for k in range(12): a=R.random()*6.28; r=.13*math.sqrt(R.random()); g.sphere((r*math.cos(a),r*math.sin(a),.2+.05*(1-r/.14)),(.03,.022,.02),4,2,tint=t,rough=.8)
        g.box(-.05,.05,-.02,-.015,.24,.36,'flat','#f3f0e0','v'); g.pop()
def table(g,x,y,z,food=True,r=None):
    g.push(tr(x,y,z)); 
    g.rbox(-.42,.42,-.42,.42,.70,.725,.012,1,'brushed','#d9dcdf',rough=.45,metal=.9)
    for a,b in((-.34,-.34),(.34,.34),(-.34,.34),(.34,-.34)): g.tube([(a,b,0),(a*.9,b*.9,.7)],.014,6,tint='#9aa0a4',metal=.9,rough=.4)
    if food:
        R=g.R
        for a in(0,1.57,3.14,4.71)[:R.choice([2,3,4])]:
            px,py=.24*math.cos(a+.4),.24*math.sin(a+.4); g.push(tr(px,py,.725)); g.lathe([(.001,.005),(.045,0),(.085,.055),(.09,.06),(.08,.052),(.03,.02),(.001,.02)],14,tint=R.choice(['#e9e6de','#3a6ea5','#e9e6de']),rough=.25); g.lathe([(.078,.05),(.001,.056)],12,tint=R.choice(['#a4551f','#c98a3a','#6a7a2a','#b03a1a']),rough=.3); g.tube([(.02,.03,.06),(.13,.10,.085)],.004,4,tint='#3a1a10'); g.pop()
        for i in range(3): g.push(tr(-.05+.06*i,.02,.725)); g.lathe([(.001,0),(.024,0),(.024,.09),(.014,.12),(.014,.135),(.001,.135)],8,tint=['#a01a12','#e8e2cf','#3a2412'][i],rough=.3); g.pop()
        g.push(tr(.1,-.14,.725)); g.lathe([(.001,0),(.028,0),(.033,.12),(.03,.12),(.027,.02)],10,tint='#d9e6ea',rough=.1); g.pop()
    g.pop()
# ------------------------------------------------------------------ upper floors
def uppers(g,w,h0,nf,fh,style,tint,ly):
    R=g.R; top=h0+nf*fh; W=w; dark='#8f897c'
    if style=='tile': ly='tile_small'
    if style=='tile2': ly='tile_long'
    for f in range(nf):
        z=h0+f*fh; litp=R.random()
        if style in('modern',):
            wall_with_holes(g,0,W,z,z+fh,[(.25,W-.25,z+.85,z+2.75)],ly,tint); window(g,.25,W-.25,z+.85,z+2.75,mull=4,trans=z+2.25,tint='#5c4a3a' if f%2 else '#4a5250')
            for i in range(9): x=.25+(W-.5)*i/8; g.box(x-.035,x+.035,-.42,0,z+.55,z+3.0,'concrete2',tint,'v',skip='b')
            g.box(.1,W-.1,-.5,0,z+3.0,z+3.12,'concrete',tint,'w',skip='b'); g.box(.1,W-.1,-.5,0,z+.45,z+.57,'concrete',tint,'w',skip='b')
        elif style=='classic':
            n=3; ho=[]; ww=.86; gap=(W-n*ww)/(n+1)
            for i in range(n): x=gap+i*(ww+gap); ho.append((x,x+ww,z+.5,z+2.55))
            wall_with_holes(g,0,W,z,z+fh,ho,ly,tint)
            for i,o in enumerate(ho):
                x0,x1,z0,z1=o; cream='#efe6cf'; shut=R.choice(['#2f5a4a','#6a3226','#36506a']) if f==0 else '#2f5a4a'
                window(g,x0,x1,z0,z1,mull=1,trans=z0+1.5,tint='#e2d8c0')
                g.box(x0-.13,x0,-.07,0,z0-.05,z1,'plaster',cream,'v',skip='bu'); g.box(x1,x1+.13,-.07,0,z0-.05,z1,'plaster',cream,'v',skip='bu'); g.box(x0-.18,x1+.18,-.14,0,z0-.15,z0-.05,'plaster',cream,'v',skip='b')
                c=(x0+x1)/2; r=ww/2+.14; arc=[(c+r*math.cos(a),z1+.02+r*.62*math.sin(a)) for a in np.linspace(0,math.pi,11)]; arc2=[(c+(r-.14)*math.cos(a),z1+.02+(r-.14)*.62*math.sin(a)) for a in np.linspace(math.pi,0,11)]
                for k in range(10): g.prism([arc[k],arc[k+1],arc2[9-k],arc2[10-k]],-.07,0,'plaster',cream)
                g.prism([(c-.09,z1+.24),(c+.09,z1+.24),(c+.12,z1+.5),(c-.12,z1+.5)],-.12,0,'plaster',cream)
                fan=[(c,z1+.02)]+arc2[::-1]; g.prism(fan,-.02,0,'flat','#6b8a86',caps=True)
                if R.random()<.7: # louvred shutters folded back
                    for s,xs in((-1,x0-.02),(1,x1+.02)):
                        a=xs; b=xs+s*.40; lo,hi=min(a,b),max(a,b); g.box(lo,hi,-.115,-.075,z0,z1,'flat',shut,'v',rough=.55); 
                        for q in range(14): zz=z0+.1+q*(z1-z0-.2)/14; g.quad((lo+.05,-.118,zz),(hi-.05,-.118,zz),(hi-.05,-.135,zz+.09),(lo+.05,-.135,zz+.09),'flat',shut,'v',rough=.6)
            for x in(.02,W-.02): g.box(x-.16,x+.16,-.16,0,z,z+fh,'plaster','#efe6cf','w',skip='b'); g.box(x-.21,x+.21,-.21,0,z+fh-.32,z+fh-.2,'plaster','#efe6cf','v',skip='b'); g.box(x-.21,x+.21,-.21,0,z+.02,z+.16,'plaster','#efe6cf','v',skip='b')
            g.box(-.05,W+.05,-.26,0,z+fh-.12,z+fh,'plaster','#efe6cf','w',skip='b'); g.box(-.02,W+.02,-.19,0,z+fh-.2,z+fh-.12,'plaster','#efe6cf','v',skip='b')
        elif style=='balcony':
            wall_with_holes(g,0,W,z,z+fh,[(.35,1.35,z+.12,z+2.4),(1.75,W-.4,z+.95,z+2.4)],ly,tint); window(g,.35,1.35,z+.12,z+2.4,mull=1,trans=z+2.0,tint='#6d5a42'); window(g,1.75,W-.4,z+.95,z+2.4,mull=2,tint='#6d5a42')
            g.box(.05,W-.05,-.95,0,z-.02,z+.12,'concrete',tint,'w',skip='b'); 
            if R.random()<.5: rail(g,.1,W-.1,-.9,z+.1,.95,R.choice(['#3f5f56','#8a8a80','#5a4030']),.13,.88)
            else:
                g.box(.05,W-.05,-.95,-.85,z+.12,z+.95,ly,tint,'w',skip='b'); grille(g,.1,W-.1,z+.95,z+2.7,-.9,.16,'#6a706c')
            if R.random()<.6: laundry(g,.5,W-.6,-.55,z+2.1)
            for i in range(R.randint(1,3)): potplant(g,R.uniform(.4,W-.4),-.62,z+.12,R.uniform(.5,.8))
            if R.random()<.6: ac(g,W-.7,z+.16,-.05)
        elif style=='breeze':
            n=11; c=(W-.5)/n; m=int(2.3/c)
            g.quad((.25,.34,z+.5),(W-.25,.34,z+.5),(W-.25,.34,z+.5+m*c),(.25,.34,z+.5+m*c),'window',uv=(.02,.52,.23,.98) if litp<.45 else (.02,.02,.23,.48),em=.55 if litp<.45 else 0)
            wall_with_holes(g,0,W,z,z+fh,[(.25,W-.25,z+.5,z+.5+m*c)],ly,tint,dep=.3)
            for i in range(1,n): x=.25+c*i; g.box(x-.02,x+.02,-.04,.12,z+.5,z+.5+m*c,'concrete2',tint,'v',skip='tub')
            for j in range(1,m): zz=z+.5+c*j; g.box(.25,W-.25,-.04,.12,zz-.02,zz+.02,'concrete2',tint,'v',skip='lrb')
            for i in range(n):
                for j in range(m): 
                    if (i+j)%2==0: cx,cz=.25+c*(i+.5),z+.5+c*(j+.5); g.prism([(cx+.36*c*math.cos(a),cz+.36*c*math.sin(a)) for a in np.linspace(0,2*np.pi,7)[:-1]],-.02,.08,'concrete2',tint)
            g.box(0,W,-.18,0,z+fh-.14,z+fh,'concrete',tint,'w',skip='b')
        else: # tile, tile2, plain: two sliding windows, ledges, air conditioners, cages
            a=(W-.9)/2; ho=[(.3,.3+a,z+.9,z+2.35),(W-.3-a,W-.3,z+.9,z+2.35)]; wall_with_holes(g,0,W,z,z+fh,ho,ly,tint)
            for o in ho:
                window(g,*o,mull=1,trans=o[3]-.38 if style=='plain' else 0,tint=R.choice(['#7a7f7c','#4a3a2c','#30383a'])); g.box(o[0]-.08,o[1]+.08,-.10,0,o[2]-.08,o[2],'concrete',tint,'v',skip='b'); g.box(o[0]-.12,o[1]+.12,-.42,0,o[3]+.06,o[3]+.13,'concrete',tint,'v',skip='b')
                q=R.random()
                if q<.4: grille(g,o[0]-.02,o[1]+.02,o[2]-.02,o[3]+.02,-.06,.12,R.choice(['#6a706c','#a8a89c','#4a5a50']))
                elif q<.55: awn(g,o[0]-.1,o[1]+.1,o[3]+.12,.7,R.choice(['#2f6a50','#a03326','#33506a']))
            if R.random()<.75: ac(g,R.uniform(.7,W-.8),z+.02+(.0 if style!='plain' else .02),-.02)
            g.box(0,W,-.14,0,z+fh-.12,z+fh,'concrete',tint,'w',skip='b')
    return top
def awn(g,x0,x1,z,d,tint,drop=.28,strip=True,ly='canvas'):
    n=9; P=[[(x0+(x1-x0)*i/n,-d*t,z-drop*t**1.3-.02*math.sin(i/n*math.pi*3)*t) for i in range(n+1)] for t in(1,.5,0)]; U=[[(p[0]*2,-p[1]*2) for p in r] for r in P]
    g.sheet(P,U,ly,tint,'v'); g.sheet([r[::-1] for r in [[(p[0],p[1],p[2]-.008) for p in r] for r in P]],[r[::-1] for r in U],ly,tint,'v')
    for i in range(12): a=x0+(x1-x0)*i/12; b=x0+(x1-x0)*(i+1)/12; zz=z-drop; g.add('v',[(a,-d,zz-.14),((a+b)/2,-d,zz-.19),(b,-d,zz-.14),(b,-d,zz),(a,-d,zz)],(0,-1,0),[[0,0]]*5,[[0,1,4],[1,3,4],[1,2,3]],ly,tint if i%2 or not strip else '#e6e0d0')
    for x in(x0,x1): g.tube([(x,0,z-.4),(x,-d,z-drop)],.012,5,tint='#777')
def rooftop(g,w,top,style,tint,ly):
    R=g.R; h=R.uniform(.7,1.1)
    if style=='classic':
        g.box(-.05,w+.05,-.3,.2,top,top+.14,'plaster','#efe6cf','w',skip='u'); n=11
        for i in range(n): x=.3+(w-.6)*i/(n-1); g.push(tr(x,-.12,top+.14)); g.lathe([(.05,0),(.05,.05),(.03,.08),(.06,.2),(.03,.4),(.05,.45),(.05,.5)],8,'plaster','#efe6cf'); g.pop()
        g.box(0,w,-.2,-.02,top+.64,top+.76,'plaster','#efe6cf','w'); c=w/2; pts=[(c-1.2,top+.14),(c+1.2,top+.14),(c+1.2,top+.95)]+[(c+1.2*math.cos(a),top+.95+.75*math.sin(a)) for a in np.linspace(0,math.pi,14)[1:-1]]+[(c-1.2,top+.95)]; g.prism(pts,-.26,.0,'plaster',tint)
        ring=[(c+1.05*math.cos(a),top+.95+.6*math.sin(a)) for a in np.linspace(0,math.pi,14)]
        for a,b in zip(ring[:-1],ring[1:]): g.tube([(a[0],-.27,a[1]),(b[0],-.27,b[1])],.035,6,'plaster','#efe6cf')
        g.push(tr(c,-.27,top+1.0)@rotx(math.pi/2)); g.lathe([(.001,.03),(.22,.03),(.27,.0)],16,'plaster','#e8c878'); g.pop()
    else:
        g.box(0,w,-.10,.12,top,top+h,ly,tint,'w',skip='u'); g.box(-.03,w+.03,-.15,.17,top+h,top+h+.09,'concrete',tint,'w')
        if R.random()<.5: tank(g,R.uniform(.8,w-.8),1.6,top)
        if R.random()<.5: # a corrugated roof-top room
            g.box(.4,w-.4,1.4,1.5,top,top+2.3,'corrug','#7f8f8f','w',skip='bu'); g.quad((.1,.9,top+2.25),(w-.1,.9,top+2.25),(w-.1,4,top+2.7),(.1,4,top+2.7),'corrug','#8a7a68')
        if R.random()<.6: x=R.uniform(.5,w-.5); g.tube([(x,.4,top+h),(x,.4,top+h+2.3)],.02,5,tint='#888'); [g.tube([(x-.35+.06*k,.4,top+h+2.2-.17*k),(x+.35-.06*k,.4,top+h+2.2-.17*k)],.008,4,tint='#999') for k in range(5)]
    g.quad((0,.1,top+.02),(w,.1,top+.02),(w,9,top+.02),(0,9,top+.02),'concrete','#777468'); g.quad((0,9,0),(0,0,0),(0,0,top),(0,9,top),'plaster_dirty','#b8b2a4',dens=4); g.quad((w,0,0),(w,9,0),(w,9,top),(w,0,top),'plaster_dirty','#b8b2a4',dens=4)
STY=['modern','classic','balcony','tile','breeze','plain','tile2','plain']
def shophouse(g,w,kind,sg,style,nf=None):
    R=g.R; h0=4.55; nf=nf or R.choice([2,2,3,3]); fh=3.25; tint=R.choice(WALLS); 
    if style=='tile': tint=R.choice(['#8fb0a4','#c9b48a','#a8b8c4','#b87f6a'])
    if style=='tile2': tint=R.choice(['#d8dcd4','#9fc0b4','#c8b090'])
    ly=R.choice(['plaster','plaster_dirty','plaster','concrete'])
    for x in(0,w-.2): g.box(x,x+.2,-.06,.35,0,h0,'plaster_dirty' if kind!='gold' else 'granite',tint if kind!='gold' else (1.5,.4,.36),'w',skip='bu',rough=.5)
    if kind=='gold': goldshop(g,w,h0,sg)
    elif kind=='shut': shutters(g,w,h0,sg,R.choice(['#9aa3a0','#6f8f86','#8a6f5a','#5f7f96','#a5a093']))
    else: openshop(g,w,h0,sg,kind)
    g.box(0,w,-.22,.1,h0-.12,h0+.06,'concrete',tint,'w',skip='b') if style!='classic' else g.box(-.04,w+.04,-.26,.1,h0-.12,h0+.06,'plaster','#efe6cf','w',skip='b')
    top=uppers(g,w,h0+.06,nf,fh,style,tint,ly); (tubes(g,w,h0,top,R.choice(TUBE)) if R.random()<.42 else None); rooftop(g,w,top,style,tint,ly)
    drain(g,.1,4.7,top); 
    if R.random()<.6: g.inst('pbox',tr(w-.1,-.16,2.1)@scl(.6)) ; g.tube([(w-.1,-.05,2.4),(w-.1,-.05,4.4)],.018,5,tint='#777')
    return top

# ------------------------------------------------------------------ 2.0: shops you can look into
WHITE='#fff4e6'
def room(g,x0,x1,dep,h,wall,lc,power,em=15,rows=3,floor='floor',ftint=(1,1,1)):
    """a lit room: tiled floor, painted walls, rows of tubes; the light is close to white, so what is on show keeps its own colour"""
    y0=.3; g.quad((x0,y0,.16),(x1,y0,.16),(x1,dep,.16),(x0,dep,.16),floor,ftint,rough=.25); g.quad((x0,dep,h),(x1,dep,h),(x1,y0,h),(x0,y0,h),'plaster','#f3f0ea')
    g.quad((x0,y0,.16),(x0,dep,.16),(x0,dep,h),(x0,y0,h),'plaster',wall); g.quad((x1,dep,.16),(x1,y0,.16),(x1,y0,h),(x1,dep,h),'plaster',wall); g.quad((x0,dep,.16),(x1,dep,.16),(x1,dep,h),(x0,dep,h),'plaster',wall)
    for i in range(rows):
        y=y0+.35+(dep-y0-.7)*i/max(1,rows-1)
        for s in(.27,.73): x=x0+(x1-x0)*s; fluor(g,x-.6,x+.6,y,h-.005,lc,em)
        g.light('AREA',((x0+x1)/2,y,h-.08),power,lc,(x1-x0)*.75,.22)
def mirror(g,a,b,z0,z1,nudge):
    """a mirror in a gilt frame on a side wall; a, b = its lower corners seen from inside the room"""
    a=np.array(a,float); b=np.array(b,float); g.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),'gloss','#eef4f6','v',metal=1,rough=.03,rnd=False)
    for p,q in(((*a,z0),(*b,z0)),((*b,z0),(*b,z1)),((*b,z1),(*a,z1)),((*a,z1),(*a,z0))): g.tube([p,q],.028,6,tint='#e8b24a',metal=1,rough=.22)
def counter(g,x0,x1,y0,y1,base,layer='ornament',lc='#fffaf0'):
    """a glass counter: a lacquered base, a lit glass case with sloping trays of gold in it, brass edges"""
    zb,zt=.80,1.14; g.box(x0,x1,y0,y1,.16,zb-.02,layer,base,'w',skip='u',metal=.2,rough=.35)
    for z in(.20,zb-.06): g.box(x0-.006,x1+.006,y0-.008,y1+.008,z,z+.03,'brushed','#e8b24a','v',skip='u',metal=1,rough=.3)
    g.box(x0+.01,x1-.01,y0+.01,y1-.01,zb-.02,zb,'flat','#f2efe6','v',skip='u')
    n=max(1,round((x1-x0)/1.0)); d=(y1-y0)/.5
    g.quad((x0+.03,y0+.05,zb+.015),(x1-.03,y0+.05,zb+.015),(x1-.03,y1-.05,zb+.13),(x0+.03,y1-.05,zb+.13),'p_tray','#ffffff','v',uv=(0,0,(x1-x0)/1.3,(y1-y0)/1.3),em=.34,rough=.35,metal=.45)
    g.quad((x0+.03,y0+.03,zb+.17),(x1-.03,y0+.03,zb+.17),(x1-.03,y0+.17,zb+.17),(x0+.03,y0+.17,zb+.17),'p_tray','#ffffff','v',uv=(.25,.25,.25+(x1-x0)/1.3,.25+.14/1.3),em=.34,rough=.35,metal=.45)
    for (p,q) in(((x0,y0),(x1,y0)),((x1,y0),(x1,y1)),((x0,y1),(x0,y0))): g.quad((*p,zb),(*q,zb),(*q,zt),(*p,zt),'flat',(.02,.02,.02),'g')
    g.quad((x0,y0,zt),(x1,y0,zt),(x1,y1,zt),(x0,y1,zt),'flat',(.02,.02,.02),'g')
    for (p,q) in(((x0,y0),(x1,y0)),((x1,y0),(x1,y1)),((x1,y1),(x0,y1)),((x0,y1),(x0,y0))): g.tube([(*p,zt),(*q,zt)],.011,6,tint='#f0c060',metal=1,rough=.2)
    for x in(x0,x1):
        for y in(y0,y1): g.tube([(x,y,zb),(x,y,zt)],.009,5,tint='#f0c060',metal=1,rough=.2)
    fluor(g,x0+.06,x1-.06,y0+.035,zt-.012,lc,11); g.light('AREA',((x0+x1)/2,y0+.12,zt-.05),9*(x1-x0),lc,(x1-x0)*.9,.06,(0,.35,-1))
def goldshop(g,w,h,sg):
    R=g.R; x0,x1=.2,w-.2; top=3.02; dep=4.3; v=R.randrange(3); base=['#b30d12','#8c0a10','#c01a14'][v]; wall=['#b8141a','#efe4cf','#a81016'][v]; room(g,x0,x1,dep,top,wall,WHITE,33,rows=3)
    # the wall of chains at the back, under its own strip of light, with the character for gold in the middle
    zb,zt=1.0,2.74; g.box(x0,x1,dep-.34,dep-.02,.16,.98,'ornament',base,'w',skip='bu',metal=.2,rough=.4); g.box(x0,x1,dep-.37,dep-.02,.98,1.01,'marble',(1,1,1),'v',rough=.2)
    g.quad((x0,dep-.05,zb),(x1,dep-.05,zb),(x1,dep-.05,zt),(x0,dep-.05,zt),'p_gold','#ffffff',uv=(0,.07,(x1-x0)/1.72,.995),em=.24,rough=.4,metal=.35)
    for i in range(4): x=x0+(x1-x0)*i/3; g.box(x-.045,x+.045,dep-.13,dep-.04,.98,2.95,'ornament','#ffd9a0','w',skip='tub',metal=.6)
    g.box(x0,x1,dep-.22,dep-.04,2.74,2.98,'ornament',(1,1,1),'w',skip='lrb',metal=.6); fluor(g,x0+.1,x1-.1,dep-.24,2.76,'#fffaf0',12); g.light('AREA',((x0+x1)/2,dep-.42,2.70),20,'#fff8ec',(x1-x0)*.9,.08,(0,.75,-1))
    q=.92; g.push(tr(w/2-q/2,dep-.15,1.62)); g.sign('m_gold',0,0,q,q); g.box(-.03,q+.03,.004,.06,-.03,q+.03,'brushed','#e8b24a','v',skip='f',metal=1,rough=.3); g.pop()
    # side walls: chains at the back, a mirror nearer the street
    for s in(0,1):
        X=(x0+.03) if s==0 else (x1-.03); A,B=(X,2.35),(X,dep-.36); P=((*A,zb),(*B,zb),(*B,zt),(*A,zt)) if s==0 else ((*B,zb),(*A,zb),(*A,zt),(*B,zt)); g.quad(*P,'p_gold','#ffffff',uv=(.3,.07,.3+(B[1]-A[1])/1.72,.995),em=.24,rough=.4,metal=.35)
        a,b=((X,.75),(X,2.15)) if s==0 else ((X,2.15),(X,.75)); mirror(g,a,b,1.05,2.62,0); g.box(*( (x0,x0+.10) if s==0 else (x1-.10,x1)),.5,dep-.36,.16,1.0,'ornament',base,'w',skip='bu',metal=.2,rough=.4)
    # the counters: one long one, or two with a way through
    yc=1.55; 
    if v==1: counter(g,x0+.22,w/2-.36,yc,yc+.56,base); counter(g,w/2+.36,x1-.22,yc,yc+.56,base)
    else: counter(g,x0+.62 if v==0 else x0+.22,x1-.22 if v==0 else x1-.62,yc,yc+.56,base)
    for i in range(3 if v!=1 else 2): x=w*[.28,.52,.74][i] if v!=1 else w*[.25,.75][i]; g.push(tr(x,yc-.42,.16)); stool(g,'#c21a1a'); g.pop()
    if v!=1: g.inst('till',tr(w*.66,yc+.30,1.15)@rotz(3.3)@scl(.55))
    # the front: open, with a narrow lit case each side
    cw=.62 if v!=2 else .46
    for a,b in((x0,x0+cw),(x1-cw,x1)):
        g.box(a,b,.02,.42,.16,.66,'granite',(1.6,.35,.32),'w',skip='u',rough=.25); g.quad((a+.03,.40,.68),(b-.03,.40,.68),(b-.03,.40,2.66),(a+.03,.40,2.66),'p_gold','#ffffff',uv=(R.random(),.07,R.random()*0+R.random()+cw/1.72,.995),em=.26,rough=.4,metal=.35); glassfront(g,a,b,.66,2.72,.06,1,'#e8bc62',1)
        g.quad((a+.02,.40,.66),(a+.02,.06,.66),(a+.02,.06,2.72),(a+.02,.40,2.72),'flat','#8a0c10','v'); g.quad((b-.02,.06,.66),(b-.02,.40,.66),(b-.02,.40,2.72),(b-.02,.06,2.72),'flat','#8a0c10','v'); fluor(g,a+.06,b-.06,.13,2.70,'#fffaf0',11); g.light('AREA',((a+b)/2,.17,2.64),13,'#fff6e6',cw*.8,.08)
    g.box(x0,x1,-.02,.5,2.75,3.02,'ornament',(1,1,1),'w',skip='b',metal=.6); fluor(g,x0+.3,x1-.3,.52,2.80,WHITE,10)
    for x in(x0+cw+.16,x1-cw-.16): g.push(tr(x,-.12,.16)); lionpost(g); g.pop()
    fascia(g,w,3.02,sg,1.35)
    for x in((.55,w-.55) if v!=1 else (w/2,)): import_lantern(g,(x,-.62,2.52)); g.tube([(x,-.62,2.68),(x,-.62,2.97)],.006,4,tint='#2a1512')
    g.push(tr(x1-cw+.04,-.05,1.05)); g.sign('m_buy',0,0,.50,.84,y=-.03); g.box(-.01,.51,-.029,.0,-.01,.85,'flat','#caa050','v',skip='f'); g.pop()
def openshop(g,w,h,sg,kind):
    x0,x1=.2,w-.2; R=g.R; top=3.0; sg=sg or 'f_cloth'; k={'f_pharm':'pharm','f_mart':'mart','f_bakery':'bread','f_fruit':'fruit','f_coffee':'coffee','f_amulet':'amulet','f_dimsum':'food','f_massage':'massage'}.get(sg,kind if kind!='goods' else 'mart')
    pn,wl,lc,pw=dict(herb=('p_herb','#cdbb98','#ffe6c0',50),tea=('p_herb','#5a3a22','#ffdca8',44),mart=('p_mart','#e9eef0','#f4f8ff',62),pharm=('p_pharm','#f1f7f5','#f4faff',66),food=(None,'#e8efe9','#f6fbff',50),bread=(None,'#f6dfc8','#fff0d8',54),fruit=(None,'#dfead2','#fff6e6',54),coffee=(None,'#7a4a2c','#ffd9a0',40),amulet=(None,'#4a2438','#ffe9c8',44),massage=(None,'#3a2358','#ffc4ee',34))[k]
    dep=4.2; room(g,x0,x1,dep,top,wl,lc,pw,rows=2,floor='floor' if k not in('coffee','amulet','massage') else 'wood')
    def shelfwall(p,e,z0=.5,z1=2.8,tile=2.):
        H=(z1-z0)/tile; g.quad((x0,dep-.03,z0),(x1,dep-.03,z0),(x1,dep-.03,z1),(x0,dep-.03,z1),p,uv=(0,0,(x1-x0)/tile,H),em=e); g.quad((x0+.03,.5,z0),(x0+.03,dep,z0),(x0+.03,dep,z1),(x0+.03,.5,z1),p,uv=(.1,.25,.1+(dep-.5)/tile,.25+H),em=e); g.quad((x1-.03,dep,z0),(x1-.03,.5,z0),(x1-.03,.5,z1),(x1-.03,dep,z1),p,uv=(.3,.5,.3+(dep-.5)/tile,.5+H),em=e)
    def desk(a,b,y0,y1,layer,tint,top_='marble',z=1.02): g.box(a,b,y0,y1,.16,z,layer,tint,'w',skip='u',rough=.4); g.box(a-.04,b+.04,y0-.04,y1+.04,z,z+.04,top_,(1,1,1),'v',rough=.2)
    if k=='food':
        for A,B in(((x0+.01,.35),(x0+.01,dep)),((x0,dep-.01),(x1,dep-.01)),((x1-.01,dep),(x1-.01,.35))): g.quad((*A,.16),(*B,.16),(*B,1.7),(*A,1.7),'tile_long',R.choice(['#e6eee9','#cfe4dc','#f0dfc8']),rough=.3)
        for y in(1.4,2.9):
            for x in(1.1,w-1.1): table(g,x,y,.16,food=True)
        g.box(x1-.95,x1-.2,dep-.75,dep-.1,.16,2.1,'gloss','#d8dde0','v',skip='bu'); g.quad((x1-.90,dep-.755,.40),(x1-.25,dep-.755,.40),(x1-.25,dep-.755,1.75),(x1-.90,dep-.755,1.75),'p_mart',uv=(.02,.0,.34,.70),em=.6); g.box(x1-.92,x1-.23,dep-.765,dep-.755,1.80,2.05,'gloss',R.choice(['#c8201c','#1f6fd0']),'v',em=.8)
        g.box(x0+.2,x0+2.0,dep-.9,dep-.4,.16,1.0,'brushed','#d4d8da','v',metal=.9,rough=.8); [g.inst(q,tr(x0+.5+.45*i,dep-.65,1.0)) for i,q in enumerate(('pot','epot','pot'))]
        for i in range(3): g.push(tr(1.0+i*1.1,dep-.05,2.0)); g.box(-.42,.42,-.02,0,0,.55,'flat',R.choice(['#e8d04a','#d8452e','#f1ede0']),'v',em=.35); [g.box(-.34,.34,-.024,-.02,.08+.09*j,.12+.09*j,'flat','#5a1a10','v') for j in range(4)]; g.pop()
    elif k in('herb','tea'):
        shelfwall(pn,.28); desk(x0+.7,x1-.3,2.7,3.2,'wood',(1,1,1)); [g.inst(R.choice(['vase','teapot','bvase']),tr(x0+1+i*1.1,2.92,1.06)@rotz(R.random()*6)@scl(.7)) for i in range(3)]; [crate_goods(g,x0+.55+i*1.35,.85,.16,kind) for i in range(3)]
    elif k=='pharm':
        shelfwall(pn,.34); desk(x0+.5,x1-.9,2.2,2.7,'flat','#eef2f0'); g.quad((x0+.55,2.19,.30),(x1-.95,2.19,.30),(x1-.95,2.19,.95),(x0+.55,2.19,.95),pn,uv=(.1,.1,1.5,.42),em=.4); g.quad((x0+.52,2.17,.28),(x1-.92,2.17,.28),(x1-.92,2.17,.98),(x0+.52,2.17,.98),'flat',(.02,.02,.02),'g')
        g.push(tr(w/2,dep-.10,2.25)); [g.box(-a,a,-.05,0,-b,b,'flat','#18a858','v',em=2.2) for a,b in((.09,.27),(.27,.09))]; g.pop(); g.inst('till',tr(x0+.9,2.45,1.06)@rotz(.2)@scl(.55)); g.inst('chair',tr(x1-.55,1.1,.16)@rotz(1.4))
    elif k=='mart':
        shelfwall(pn,.32)
        for x in(1.45,w-1.45): # two gondolas down the middle, a counter by the door
            g.box(x-.24,x+.24,1.4,3.5,.16,1.45,'flat','#c9cdd0','v',skip='u'); 
            for s in(-1,1): X=x+s*.245; P=((X,3.5,.2),(X,1.4,.2),(X,1.4,1.42),(X,3.5,1.42)) if s<0 else ((X,1.4,.2),(X,3.5,.2),(X,3.5,1.42),(X,1.4,1.42)); g.quad(*P,pn,uv=(0,.0,1.05,.61),em=.32)
            g.quad((x-.24,1.395,.2),(x+.24,1.395,.2),(x+.24,1.395,1.42),(x-.24,1.395,1.42),pn,uv=(.2,.2,.44,.81),em=.32)
    elif k=='bread':
        desk(x0+.3,x1-.3,1.5,2.1,'wood','#e8c8a0'); 
        for lv in range(3): # sloping shelves of loaves and buns
            y=3.2+.25*lv; z=1.0+.45*lv; g.box(x0+.15,x1-.15,y,y+.42,z-.03,z,'wood',(1,1,1),'v'); 
            for i in range(17): g.sphere((x0+.32+i*(x1-x0-.6)/16,y+.12+.15*(i%2),z+.045),(.095,.075,.055),8,5,tint=R.choice(['#c98436','#dda050','#a85f22','#e8bd78']),rough=.45)
        for i in range(12): g.sphere((x0+.5+i*(x1-x0-1.)/11,1.68,1.10),(.10,.10,.06),8,5,tint=R.choice(['#d99440','#f0d090','#b8682a','#f3b8c8']),rough=.4)
    elif k=='fruit':
        c=['#e8a21c','#d8301c','#58a828','#f0d030','#e8741c','#7a2048']
        for lv in range(4):
            y=.75+.42*lv; z=.62+.24*lv; g.box(x0+.15,x1-.15,y,y+.42,.16,z,'wood',(1,1,1),'v',skip='ub')
            for i in range(7):
                t=R.choice(c); a=x0+.22+i*(x1-x0-.5)/6.6
                for j in range(9): g.sphere((a+.09*(j%3)+.02*R.random(),y+.08+.11*(j//3),z+.045+.035*(j==4)),.052,7,5,tint=t,rough=.35)
        desk(x0+1.0,x1-1.0,2.9,3.4,'flat','#e8efe0'); g.quad((x0,dep-.03,1.4),(x1,dep-.03,1.4),(x1,dep-.03,2.8),(x0,dep-.03,2.8),'p_mart',uv=(0,0,2.1,.7),em=.3)
    elif k=='coffee':
        shelfwall('p_herb',.22,1.5,2.7); desk(x0+.4,x1-.4,2.5,3.1,'panel',(1,1,1)); [g.inst(q,tr(x0+.9+.6*i,2.8,1.06)@scl(1.1)) for i,q in enumerate(('bvase','pot','bvase','epot','teapot'))]
        for x in(1.1,w-1.1): table(g,x,1.35,.16,food=False); [(g.push(tr(x+.6*math.cos(a),1.35+.6*math.sin(a),.16)),stool(g,'#8a5a2a'),g.pop()) for a in(0,1.57,3.14)]
        for x in(1.0,w/2,w-1.0): g.push(tr(x,1.7,2.35)); g.lathe([(.20,0),(.12,.12),(.02,.16)],14,tint='#1a1a1a',rough=.4); g.lathe([(.18,.01),(.001,.03)],12,tint='#ffd9a0',em=9); g.pop(); g.tube([(x,1.7,2.5),(x,1.7,3.0)],.006,4,tint='#111')
    elif k=='amulet':
        counter(g,x0+.3,x1-.3,1.5,2.05,'#5a2a3a','panel'); 
        for i in range(5): # framed cases of little tablets on the wall
            a=x0+.25+i*(x1-x0-.4)/5; g.box(a,a+.68,dep-.09,dep-.03,1.2,2.6,'brushed','#d8a040','v',skip='b',metal=.9,rough=.35); g.quad((a+.04,dep-.095,1.24),(a+.64,dep-.095,1.24),(a+.64,dep-.095,2.56),(a+.04,dep-.095,2.56),'p_tray',uv=(.5*(i%2),.0,.5*(i%2)+.5,1.0),em=.28,rough=.4)
    elif k=='massage':
        for i in range(3): # reclining chairs, a glow along the wall
            x=x0+.75+i*1.25; g.rbox(x-.34,x+.34,1.5,2.5,.45,.62,.05,2,'vinyl','#7a2a6a'); g.push(tr(x,2.45,.60)@rotx(-.45)); g.rbox(-.34,.34,0,.16,0,.85,.05,2,'vinyl','#7a2a6a'); g.pop(); g.rbox(x-.28,x+.28,.85,1.35,.35,.48,.04,2,'vinyl','#8a3a78')
        g.tube([(x0+.1,dep-.06,2.5),(x1-.1,dep-.06,2.5)],.02,6,tint='#ff5fd8',em=8); g.tube([(x0+.1,dep-.06,.9),(x1-.1,dep-.06,.9)],.02,6,tint='#6a8bff',em=8); g.light('AREA',(w/2,dep-.2,2.4),22,'#ff7ae0',w*.8,.1,(0,.3,-1)); g.quad((x0+.6,dep-.03,1.05),(x1-.6,dep-.03,1.05),(x1-.6,dep-.03,2.35),(x0+.6,dep-.03,2.35),'canvas','#c88ad8')
    g.box(x0,x1,-.02,.3,2.78,3.02,'corrug','#8b9491','w',skip='b')
    for x in(x0-.02,x1-.04): g.box(x,x+.06,.02,.12,.16,2.8,'flat','#747a78','v',skip='tu')
    fascia(g,w,3.05,sg,1.2)
TUBE=['#ff2fa8','#28d8ff','#8a4bff','#ff3a4a','#2affb0','#ffb030']
def tubes(g,w,h0,top,c):
    """neon run along the ledge and up both edges of a front, and the light it throws on the wall"""
    c2=TUBE[(TUBE.index(c)+2)%len(TUBE)]; y=-.30; g.tube([(.08,y,h0+.10),(w-.08,y,h0+.10)],.018,6,tint=c,em=7); g.tube([(.08,y,h0+.17),(w-.08,y,h0+.17)],.012,6,tint=c2,em=6)
    for x in(.05,w-.05): g.tube([(x,-.28,h0+.2),(x,-.28,top-.1)],.016,6,tint=c,em=7)
    g.light('AREA',(w/2,-.50,h0+.30),95,c,w*.85,.10,(0,.75,1)); g.light('AREA',(w/2,-.55,top-.2),50,c2,w*.85,.10,(0,.8,-1))

# ---- shared parts
_stool,_table,_lion,_pot,_tank,_crate=stool,table,lionpost,potplant,tank,crate_goods
stool=shared(_stool,lambda g,tint='#c21a1a',h=.44:((tint,h),(tint,h)))
table=shared(_table,lambda g,x,y,z,food=True,r=None:((food,(v:=g.R.randrange(4))),(0,0,0,food)),lambda x,y,z,*a:tr(x,y,z))
lionpost=shared(_lion,lambda g:((),()))
tank=shared(_tank,lambda g,x,y,z:((),(0,0,0)),lambda x,y,z:tr(x,y,z))
def _pk(g,x,y,z,s=.6): s=.5 if s<.57 else .65 if s<.74 else .85; return (s,g.R.randrange(3)),(0,0,0,s)
potplant=shared(_pot,_pk,lambda x,y,z,*a:tr(x,y,z))
crate_goods=shared(_crate,lambda g,x,y,z,kind:((g.R.randrange(3),),(0,0,0,kind)),lambda x,y,z,k:tr(x,y,z))
