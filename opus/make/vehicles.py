"""The Neon Tiger, the pink taxi and the motorbike. x right, y forward, z up, origin on the road."""
from geo import *
CH=dict(layer='gloss',tint='#e6e9ee',metal=1,rough=.07); BL=dict(layer='gloss',tint='#1552e6',metal=.35,rough=.13); BL2=dict(layer='gloss',tint='#0b36a8',metal=.35,rough=.15); BK=dict(layer='gloss',tint='#121315',rough=.45); RED=dict(layer='vinyl',tint='#c2121c',rough=.42); RUB=dict(layer='gloss',tint='#141414',rough=.8); STEEL=dict(layer='brushed',tint='#b9bec4',metal=.9,rough=.5)
def both(g,P,U,layer,tint,grp,th=.012,intint=None,**k):
    """a thin shell: the face, and its inside a little further in"""
    P=np.asarray(P,float); U=np.asarray(U,float); du=np.gradient(P,axis=1); dv=np.gradient(P,axis=0); N=np.cross(du,dv); N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-9)
    g.sheet(P,U,layer,tint,grp,N=N,**k); Q=(P-N*th)[:,::-1]; g.sheet(Q,U[:,::-1],layer,intint or tint,grp,N=-N[:,::-1],**k)
def loft(f,nu,nv,m=1.): 
    P=[[f(u,v) for u in np.linspace(0,1,nu)] for v in np.linspace(0,1,nv)]; return P,[[(u*m,v*m) for u in np.linspace(0,1,nu)] for v in np.linspace(0,1,nv)]
def tyre(g,grp,r,w,rim,white=True):
    """axis along local z"""
    s=w/2; pr=[(rim,-s*.80),(rim+.012,-s*.92),(rim+(r-rim)*.45,-s*1.0),(r-.03,-s*.93),(r-.010,-s*.72),(r-.002,-s*.45),(r,0),(r-.002,s*.45),(r-.010,s*.72),(r-.03,s*.93),(rim+(r-rim)*.45,s*1.0),(rim+.012,s*.92),(rim,s*.80)]
    g.lathe(pr,36,'vinyl','#1b1b1c',grp,sharp=60,rough=.7)
    for i in range(44): # tread blocks
        a=2*math.pi*i/44; 
        for z in(-.5,0,.5): g.push(rotz(a+(.07 if z==0 else 0))); g.box(r-.004,r+.004,-.012,.012,z*s-.13*w,z*s+.13*w,'gloss','#151515',grp,rough=.8,skip='l'); g.pop()
    if white: 
        for q in(-1,1): g.lathe([(rim+(r-rim)*.30,q*s*1.004),(rim+(r-rim)*.52,q*s*1.012)] if q<0 else [(rim+(r-rim)*.52,q*s*1.012),(rim+(r-rim)*.30,q*s*1.004)],36,'gloss','#d9d6cc',grp,rough=.6)
def wheel(g,grp,r,w):
    rim=r*.60; tyre(g,grp,r,w,rim)
    for q in(-1,1):
        s=w/2*q; pr=[(rim,s*.80),(rim*.96,s*.62),(rim*.82,s*.50),(rim*.74,s*.55),(rim*.50,s*.72),(rim*.42,s*.95),(rim*.28,s*1.12),(.001,s*1.16)]; g.lathe(pr if q>0 else pr[::-1],28,g=grp,sharp=50,**CH)
        for i in range(8): a=2*math.pi*(i+.5)/8; g.sphere((rim*.66*math.cos(a),rim*.66*math.sin(a),s*.60),(.018,.018,.008),7,4,g=grp,**BK)
def headlamp(g,c,r,grp='h'):
    g.push(tr(*c)@rotx(-math.pi/2)); g.lathe([(.001,-.13),(r*.6,-.11),(r*.95,-.05),(r*1.08,.0),(r*1.12,.02),(r*1.05,.035),(r*.95,.03)],24,g=grp,sharp=50,**CH); g.lathe([(r*.97,.018),(r*.7,.045),(r*.35,.058),(.001,.062)],24,'gloss','#fff3d8',grp,rough=.1,em=2.2); g.pop()
def tuktuk(g):
    G='h'
    # ------- front cowl: a wrapped shield, taller in the middle
    hw=lambda v:.40+.10*v**.8-.03*v**4
    def cowl(u,v): 
        t=u*2-1; x=math.sin(t*1.45)/math.sin(1.45)*hw(v); y=1.47-.05*v-.46*abs(t)**2.7; z=.44+.60*v+.05*(1-t*t)*v; return x,y,z
    P,U=loft(cowl,33,12,1.); both(g,np.array(P)[:,::-1],np.array(U),grp=G,th=.014,intint='#07246e',**BL)
    rim=[cowl(u,1) for u in np.linspace(0,1,33)]; g.tube(rim,.017,8,g=G,**CH); g.tube([cowl(u,0) for u in np.linspace(0,1,33)],.013,8,g=G,**CH); g.tube([cowl(u,.36) for u in np.linspace(.02,.98,33)],.009,6,g=G,**CH)
    [g.tube([tuple(np.add(cowl(u,.36+.05*k),(0,.004,0))) for u in np.linspace(.18,.82,20)],.0035,5,'gloss','#e8b84a',G,metal=.9,rough=.2) for k in(1,1.35)]
    headlamp(g,(0,1.50,.78),.105); [headlamp(g,(s*.27,1.40,.80),.062) for s in(-1,1)]
    for s in(-1,1): g.sphere((s*.395,1.255,.62),(.035,.03,.035),12,8,tint='#ff8a1a',g=G,rough=.15,em=.7)
    # chrome grille of slats under the lamp
    for k in range(5): z=.50+.032*k; g.tube([tuple(np.add(cowl(u,(z-.44)/.62),(0,.012,0))) for u in np.linspace(.36,.64,9)],.006,6,g=G,**CH)
    # front mudguard
    mg=lambda u,v:(lambda a,x:(x*.105,1.42+.305*math.cos(a),.245+.305*math.sin(a)+.018*(1-(x)**2)))(math.radians(-8+170*v),u*2-1); P,U=loft(mg,9,20); P=np.array(P); both(g,P[:,::-1],U,grp='bar',th=.008,**BL); g.tube([mg(.5,v) for v in np.linspace(0,1,24)],.008,6,g='bar',**CH); [g.tube([mg(e,v) for v in np.linspace(0,1,24)],.006,6,g='bar',**CH) for e in(0,1)]
    # ------- floor pan, sills and chrome steps
    out=lambda y:.50+.13*min(1,max(0,(1.05-y)/.55))**.8
    ys=np.linspace(1.12,-.42,14); P=[[(-out(y)*q,y,.36) for q in(1,.5,0,-.5,-1)] for y in ys[::-1]]; g.sheet(np.array(P),[[(p[0]*2,p[1]*2) for p in r] for r in P],'gloss','#1c1d20',G,rough=.8)
    for i in range(20): y=1.0-i*.07; g.box(-out(y)*.9,out(y)*.9,y-.008,y+.008,.36,.366,'gloss','#2c2d30',G,rough=.6,skip='u')
    for s in(-1,1):
        P=[[(s*(out(y)+.012*math.sin(v*math.pi)),y,.20+.19*v) for y in ys] for v in np.linspace(0,1,6)]; P=np.array(P); P=P if s<0 else P[:,::-1]; P=P[:,::-1]; g.sheet(P,np.zeros((6,14,2))+np.stack(np.meshgrid(np.linspace(0,1.5,14),np.linspace(0,.2,6)),-1),grp_layer(BL),BL['tint'],G,metal=.35,rough=.13)
        for z,r in((.395,.014),(.20,.012),(.295,.007)): g.tube([(s*(out(y)+.012),y,z) for y in ys],r,7,g=G,**CH)
        g.box(*sorted((s*.40,s*.62)),-.38,.62,.185,.20,g=G,**CH)
    # ------- driver's saddle and engine box
    g.rbox(-.27,.27,-.02,.64,.36,.56,.03,2,g=G,**BL2); cushion(g,-.255,.255,.08,.62,.56,.10,G,nx=3,ny=4); g.rbox(-.25,.25,-.03,.05,.64,.93,.035,3,g=G,**RED); [g.tube([(s*.25,.01,.45),(s*.27,.0,.95)],.013,7,g=G,**CH) for s in(-1,1)]; g.tube([(-.27,.0,.95),(.27,.0,.95)],.013,7,g=G,**CH)
    # ------- passenger bench
    cushion(g,-.60,.60,-1.02,-.50,.50,.15,G,nx=8,ny=4); g.rbox(-.60,.60,-.98,-.50,.36,.51,.02,2,g=G,**BL2); g.push(tr(0,-1.02,.64)@rotx(math.radians(80))); cushion(g,-.60,.60,.0,.52,-.10,.12,G,nx=8,ny=4); g.pop(); g.tube([(-.62,-1.13,1.17),(.62,-1.13,1.17)],.018,8,g=G,**CH)
    # ------- rear body: fenders with a wheel arch each side, tail panel
    def side(s):
        rr=.315; cy,cz=-.92,.255; X=.70; n=22; Yb=-1.46; Yf=-.42; top=.80
        A=[(cy+rr*math.cos(a),cz+rr*math.sin(a)) for a in np.linspace(math.radians(8),math.radians(172),n)]
        def edge(a): # out to the panel's own outline, a rounded rectangle
            d=(math.cos(a),math.sin(a)); ty=((Yf-cy)/d[0]) if d[0]>1e-6 else ((Yb-cy)/d[0]) if d[0]<-1e-6 else 9; tz=(top-cz)/d[1] if d[1]>1e-6 else 9; p=6; t=1/((1/abs(ty))**p+(1/abs(tz))**p)**(1/p); return cy+t*d[0],cz+t*d[1]
        P=[]
        for k in np.linspace(0,1,7):
            row=[]
            for a,(ay,az) in zip(np.linspace(math.radians(8),math.radians(172),n),A): ey,ez=edge(a); y=ay+(ey-ay)*k; z=az+(ez-az)*k; row.append((s*(X-.012*(k**3)*0-.05*max(0,(z-.55)/.25)**2+.018*math.sin(k*math.pi)),y,z))
            P.append(row)
        P=np.array(P); U=P[:,:,1:3].copy(); q=P if s>0 else P[:,::-1]; u=U if s>0 else U[:,::-1]; g.sheet(q,u,grp_layer(BL),BL['tint'],G,metal=.35,rough=.13); g.tube([(s*(X+.008),y,z) for y,z in A],.014,8,g=G,**CH)
        # the top of the fender, in to the seat
        T=[[(s*(.58+(.65-.58)*k),y,z+ .012*math.sin(k*3.1)) for y,z in P[-1][:,1:3]] for k in(0,.35,.7,1)]; T=np.array(T); T[-1][:,0]=P[-1][:,0]; T=T if s<0 else T[:,::-1]; g.sheet(T,np.array(T)[:,:,1:3],grp_layer(BL),BL['tint'],G,metal=.35,rough=.13)
        W_=[[(s*(.50+(X-.50)*k),y,z) for y,z in A] for k in(0,1)]; W_=np.array(W_); W_=W_ if s>0 else W_[:,::-1]; g.sheet(W_,np.zeros((2,n,2)),'gloss','#0c0c0d',G,rough=.9)
        g.quad(*[(s*.50,y,z) for y,z in([(-.42,.2),(-1.46,.2),(-1.46,.8),(-.42,.8)] if s>0 else [(-1.46,.2),(-.42,.2),(-.42,.8),(-1.46,.8)])],'gloss','#0c0c0d',G,rough=.9)
        for z in(.66,.70): g.tube([(s*(X+.004-.05*max(0,(z-.55)/.25)**2),y,z) for y in np.linspace(-1.38,-.50,6)],.004 if z>.67 else .007,6,'gloss','#e8b84a',G,metal=.9,rough=.2)
        # arm rail beside the bench
        for z,r in((1.10,.016),(.98,.010)): g.tube([(s*.63,-1.13,z),(s*.64,-.85,z),(s*.64,-.56,z-.02),(s*.63,-.46,z-.12),(s*.62,-.44,.80)],r,8,g=G,**CH)
        for y in np.linspace(-1.05,-.6,6): g.tube([(s*.635,y,.78),(s*.64,y,1.09)],.007,6,g=G,**CH)
    side(1); side(-1)
    tail=lambda u,v:(lambda t:(t*(.655+.03*math.sin(v*2.6)),-1.455-.05*(1-abs(t)**5)-.03*math.sin(v*math.pi),.30+.56*v))(1-2*u); P,U=loft(tail,21,9); both(g,np.array(P)[:,::-1],np.array(U)[:,::-1],grp=G,th=.02,intint='#0a1a4a',**BL); g.tube([tail(u,1) for u in np.linspace(0,1,21)],.016,8,g=G,**CH)
    g.sheet([[tail(u,1),(tail(u,1)[0]*.9,-1.14,.88)][::1] for u in np.linspace(0,1,21)],np.zeros((21,2,2)),grp_layer(BL2),BL2['tint'],G,metal=.35,rough=.15)
    for s in(-1,1):
        for (x,z,r,c,e) in((.52,.70,.060,'#ff1408',2.4),(.52,.555,.050,'#ff7a10',.9),(.385,.70,.040,'#ffe8c8',.5)): g.push(tr(s*x,-1.515,z)@rotx(math.pi/2)); g.lathe([(r*1.22,-.02),(r*1.22,.018),(r*1.05,.03),(r,.022)],20,g=G,sharp=50,**CH); g.lathe([(r,.018),(r*.7,.034),(.001,.042)],18,'gloss',c,G,rough=.12,em=e); g.pop()
        g.quad((s*.60-.10,-1.44,.10),(s*.60+.10,-1.44,.10),(s*.60+.10,-1.44,.30),(s*.60-.10,-1.44,.30),g=G,**RUB); g.quad((s*.60+.10,-1.436,.10),(s*.60-.10,-1.436,.10),(s*.60-.10,-1.436,.30),(s*.60+.10,-1.436,.30),g=G,**RUB)
    g.tube([(-.70,-1.40,.34),(-.66,-1.555,.34),(-.45,-1.60,.34),(0,-1.62,.34),(.45,-1.60,.34),(.66,-1.555,.34),(.70,-1.40,.34)],.026,10,g=G,**CH); [g.tube([(s*.3,-1.50,.36),(s*.3,-1.60,.34)],.014,6,g=G,**CH) for s in(-1,1)]
    g.push(tr(0,-1.545,.60)); g.rbox(-.19,.19,.0,.02,-.105,.105,.008,1,g=G,**CH); g.sign('plate',-.175,-.0875,.35,.175,y=-.002,em=.35,g='hs'); g.pop(); [g.sphere((s*.12,-1.565,.725),(.03,.02,.014),8,5,tint='#fff2d8',g=G,em=1.6) for s in(-1,1)]
    P,U=loft(lambda u,v:tuple(np.add(tail(u,.02+.27*v),(0,-.006,0))),21,4); g.sheet(np.array(P)[:,::-1],np.array(U)[:,::-1],'gloss',CH['tint'],G,metal=1,rough=.12)
    # quilted chrome strip with stars, as on a proper show tuk-tuk
    for i in range(9): g.sphere((-.32+.08*i,-1.545,.44),(.016,.010,.016),8,5,g=G,**CH)
    g.tube([(.30,-1.10,.24),(.34,-1.45,.235),(.35,-1.64,.23)],[.022,.026,.028],10,g=G,**CH); g.push(tr(.35,-1.645,.23)@rotx(math.pi/2)); g.lathe([(.024,0),(.001,-.03)],10,tint='#080808',g=G); g.pop()
    # ------- canopy: tubular frame, vinyl top, white lining
    front=(-.0); H=1.87
    def top(u,v): t=u*2-1; y=1.42-2.98*v; drop=.12*max(0,(.16-v)/.16)**2; hx=.60+.10*min(1,v/.25); return t*hx,y,H-.115*abs(t)**2.8+.055-drop+.012*math.sin(v*math.pi)
    P,U=loft(top,23,24,2.); P=np.array(P); both(g,P[::-1],np.array(U)[::-1],grp=G,th=.022,layer='vinyl',tint='#0a2f96',intint='#cfd4da',rough=.42)
    edge=[top(0,v) for v in np.linspace(0,1,30)]+[top(u,1) for u in np.linspace(0,1,16)][1:]+[top(1,v) for v in np.linspace(1,0,30)][1:]+[top(u,0) for u in np.linspace(1,0,16)][1:]
    g.tube(edge,.017,8,g=G,**CH)
    # a scalloped valance with gold piping and the cyan LED line above it
    E=np.array(edge); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(E,axis=0),axis=1))]); c=np.array([0,-.07,0])
    n=224; Q=np.stack([np.interp(np.linspace(0,L[-1],n+1),L,E[:,k]) for k in range(3)],1)
    out_=lambda p:norm((p[0],0 if abs(p[0])>.55 else (p[1]+.07),0))
    dn=[.050+.022*abs(math.sin(i/8*math.pi)) for i in range(n+1)]; P=np.array([[q+np.array([0,0,-d*v])+out_(q)*.01*v for q,d in zip(Q,dn)] for v in(1,.5,0)]); a=P[:,::-1]; U=np.stack(np.meshgrid(np.linspace(0,9,n+1),np.linspace(0,.2,3)),-1); g.sheet(P,U,'vinyl','#0d38ac',G,rough=.42); g.sheet(P[:,::-1],U,'vinyl','#0a2a80',G,rough=.42); g.tube(P[0],.004,5,'gloss','#e8b84a',G,metal=.9,rough=.2)
    led=np.array([q+out_(q)*.020+np.array([0,0,-.016]) for q in Q]); g.tube(led,.0065,6,'gloss','#30e6ff',G,em=5)
    for s in(-1,1): 
        g.tube([(s*.445,1.22,1.05),(s*.47,1.15,1.40),(s*.55,1.06,1.810)],.018,8,g=G,**CH); g.tube([(s*.62,-.40,.78),(s*.63,-.38,1.35),(s*.63,-.36,1.810)],.017,8,g=G,**CH); g.tube([(s*.62,-1.24,.86),(s*.62,-1.34,1.45),(s*.62,-1.40,1.810)],.017,8,g=G,**CH)
        g.tube([(s*.63,1.06,1.805),(s*.65,.2,1.830),(s*.65,-1.4,1.810)],.014,7,g=G,**CH); g.tube([(s*.60,.96,.40),(s*.60,.30,.42)],.012,6,g=G,**CH)
    for y in(1.0,.3,-.4,-1.38): g.tube([(-.62,y,1.805),(-.3,y,1.870),(0,y,1.892),(.3,y,1.870),(.62,y,1.805)],.011,6,g=G,**CH)
    # wind-screen
    ws=lambda u,v:((u*2-1)*(.425+.085*v),1.245-.17*v+.03*(1-(u*2-1)**2),1.08+.67*v); g.tube([ws(u,0) for u in np.linspace(0,1,9)],.013,7,g=G,**CH); g.tube([ws(u,1) for u in np.linspace(0,1,9)],.013,7,g=G,**CH)
    for (u0,u1) in((0,.5),(.5,1)):
        P=np.array([[ws(u,v) for u in np.linspace(u1,u0,5)] for v in np.linspace(0,1,3)]); g.sheet(P,np.zeros((3,5,2)),'gloss',(.02,.03,.04),'hg')
    g.tube([ws(.5,0),ws(.5,1)],.009,6,g=G,**CH); g.tube([tuple(np.add(ws(.55,0),(0,.02,0))),tuple(np.add(ws(.30,.55),(0,.02,0)))],.005,5,g=G,**BK)
    g.push(tr(0,1.165,1.845)@rotz(math.pi)); g.rbox(-.30,.30,.0,.07,.02,.15,.012,1,g=G,**BK); g.sign('tiger',-.285,.03,.57,.115,y=-.003,g='hs'); g.pop()
    g.push(tr(0,.55,1.93)); g.rbox(-.2,.2,-.05,.05,0,.14,.015,1,g=G,tint='#ffe28a',layer='gloss',em=.6); 
    for b in(0,1): g.push(rotz(math.pi*b)); g.sign('taxi',-.18,.012,.36,.116,y=-.053,g='hs'); g.pop()
    g.pop()
    # passengers' lamp and a garland on the mirror stalk
    g.tube([(-.42,-.62,1.835),(.42,-.62,1.835)],.014,6,'gloss','#ffd9b0',G,em=9); g.tube([(-.24,.18,1.845),(.24,.18,1.845)],.012,6,'gloss','#ffe0c0',G,em=8); inn=np.array([q*np.array([.93,.965,1])+np.array([0,0,-.030]) for q in Q[20:-20]]); g.tube(inn,.005,5,'gloss','#30e6ff',G,em=5)
    for s in(-1,1): # the name on both flanks
        g.push(tr(s*.716,-.92,.655)@rotz(math.pi/2*s)); g.sign('tiger',-.27,-.055,.54,.11,y=-.010,g='hs',em=1.5); g.rbox(-.28,.28,-.008,.03,-.062,.062,.006,1,g=G,**BK); g.pop()
    for s in(-1,1): # underglow tubes
        g.tube([(s*.45,.9,.17),(s*.52,.2,.165),(s*.52,-.40,.165)],.010,6,'gloss','#ff2fb4',G,em=6)
    g.tube([(-.42,-1.36,.17),(.42,-1.36,.17)],.010,6,'gloss','#ff2fb4',G,em=6)
    g.rbox(-.42,.42,-1.3,1.0,.20,.34,.03,1,g=G,**BK); g.rbox(-.2,.2,-.5,-.05,.16,.34,.03,1,g=G,**STEEL); g.cyl((-.62,-.92,.255),(.62,-.92,.255),.035,8,g=G,**BK)
    # ------- everything that turns with the bars; pivot (0, 1.30, z)
    B='bar'; [g.tube([(s*.085,1.42,.245),(s*.082,1.36,.55),(s*.07,1.20,1.02)],.021,9,g=B,**CH) for s in(-1,1)]; g.cyl((-.13,1.42,.245),(.13,1.42,.245),.016,8,g=B,**CH)
    bar=[(-.40,.80,1.055),(-.27,.86,1.075),(-.15,1.0,1.085),(0,1.05,1.08),(.15,1.0,1.085),(.27,.86,1.075),(.40,.80,1.055)]; bp=cr(bar,8); g.tube(bp,.0135,8,g=B,**CH)
    for s in(-1,1):
        d=norm((s*.13,-.06,-.02)); a=np.array([s*.27,.86,1.075]); g.cyl(a,a+d*.155,.020,10,g=B,**RUB); g.sphere(a+d*.158,.022,8,5,g=B,**CH); g.tube([a+d*-.02+(0,.05,0),a+d*.05+(0,.075,-.01),a+d*.14+(0,.065,-.012)],.006,6,g=B,**CH)
        g.tube([a+d*-.03,a+(s*.03,.05,.12),a+(s*.10,.07,.22)],.007,6,g=B,**CH); g.push(tr(*(a+np.array([s*.12,.06,.25])))@rotz(s*.15)@rotx(-math.pi/2-.05)); g.lathe([(.001,.022),(.045,.018),(.062,.006),(.066,-.004),(.060,-.008)],28,g=B,sharp=80,**CH); g.lathe([(.060,-.007),(.001,-.0072)][::1],20,'gloss','#dfe6ee',B,metal=1,rough=.02); g.pop()
    g.push(tr(0,1.10,1.06)); g.rbox(-.11,.11,-.07,.09,0,.09,.03,3,g=B,**BL); g.push(tr(0,-.012,.088)@rotx(math.radians(-22+0))); g.lathe([(.060,.0),(.058,.010),(.052,.012)],22,g=B,sharp=60,**CH); g.lathe([(.052,.009),(.001,.0095)],22,'gloss','#efe9d4',B,em=.35,rough=.3); [g.box(-.0012+.040*math.cos(a),.0012+.040*math.cos(a),.040*math.sin(a)-.005,.040*math.sin(a)+.005,.0098,.0104,'gloss','#222',B) for a in np.linspace(-.6,3.74,9)]; g.tube([(0,0,.011),(-.026,.022,.011)],.0014,4,'gloss','#c01010',B); g.pop(); g.pop()
    # wheels, each about its own axis (local x), placed by the page
    g.push(roty(math.pi/2)); wheel(g,'wf',.235,.115); wheel(g,'wr',.255,.135); g.pop()
def cr(P,n):
    P=[np.array(p,float) for p in P]; P=[2*P[0]-P[1]]+P+[2*P[-1]-P[-2]]; o=[]
    for i in range(1,len(P)-2):
        for t in np.linspace(0,1,n,endpoint=False): a,b,c,d=P[i-1:i+3]; o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return o+[P[-2]]
def grp_layer(d): return d['layer']
def cushion(g,x0,x1,y0,y1,z,h,grp,nx=6,ny=3):
    """buttoned red vinyl, puffed between the buttons, with white piping"""
    N,M=nx*5+1,ny*5+1; P=[];U=[]
    for j in range(M):
        r=[];q=[]
        for i in range(N):
            u,v=i/(N-1),j/(M-1); e=min(1,min(u,1-u)*(x1-x0)/.05)*1.; f=min(1,min(v,1-v)*(y1-y0)/.05); ed=math.sin(e*math.pi/2)*math.sin(f*math.pi/2); a,b=u*nx,v*ny; s1=abs(math.sin(math.pi*(a+b)/1*.5)); s2=abs(math.sin(math.pi*(a-b)/1*.5)); puff=(s1*s2)**.45
            r.append((x0+(x1-x0)*u,y0+(y1-y0)*v,z+h*(.55+.45*ed)*(1 if ed>.01 else .5)-.022*(1-puff)*ed)); q.append((u*(x1-x0)/.6,v*(y1-y0)/.6))
        P.append(r);U.append(q)
    g.sheet(np.array(P),np.array(U),'vinyl','#c2121c',grp,rough=.42)
    for (a,b) in(((x0,y0),(x1,y0)),((x1,y0),(x1,y1)),((x1,y1),(x0,y1)),((x0,y1),(x0,y0))): g.quad((*a,z),(*b,z),(*b,z+h*.5),(*a,z+h*.5),'vinyl','#a50f18',grp,rough=.42)
    g.tube([(x0,y0,z+h*.5),(x1,y0,z+h*.5),(x1,y1,z+h*.5),(x0,y1,z+h*.5),(x0,y0,z+h*.5)],.006,6,'gloss','#efe9dc',grp,rough=.5)
def sweep(g,path,rx,ry,seg=14,layer='gloss',tint=(1,1,1),grp='h',up=(1,0,0),caps=True,sq=2.,**k):
    """superellipse sections along a path in the yz plane; rx across (x), ry in the plane"""
    P=np.array(path,float); n=len(P); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); X=np.tile(np.array(up,float),(n,1)); Y=np.cross(T,X); a=np.linspace(0,2*np.pi,seg+1); c=np.sign(np.cos(a))*np.abs(np.cos(a))**(2/sq); s=np.sign(np.sin(a))*np.abs(np.sin(a))**(2/sq)
    rx=np.broadcast_to(np.asarray(rx,float),(n,)); ry=np.broadcast_to(np.asarray(ry,float),(n,)); V=P[:,None]+X[:,None]*(rx[:,None]*c)[...,None]+Y[:,None]*(ry[:,None]*s)[...,None]; U=np.stack(np.meshgrid(np.linspace(0,1,seg+1),np.linspace(0,1,n)),-1); g.sheet(V,U,layer,tint,grp,**k)
    if caps:
        for i,q in((0,-1),(n-1,1)): r=V[i,:-1]; f=[[0,j,j+1] if q>0 else [0,j+1,j] for j in range(1,seg-1)]; g.add(grp,r,T[i]*q,np.zeros((seg,2)),f,layer,tint,**k)
def alloy(g,grp,r,w):
    rim=r*.66; tyre(g,grp,r,w,rim,False)
    for q in(-1,1):
        s=w/2*q; pr=[(rim,s*.8),(rim*.95,s*.84),(rim*.91,s*.70),(rim*.90,-s*.2)]; g.lathe(pr if q>0 else pr[::-1],28,g=grp,sharp=50,tint='#c4c8cc',metal=1,rough=.25)
        for i in range(5):
            for d in(-.16,.16): a=2*math.pi*i/5+d; b=2*math.pi*i/5+d*.4; g.tube([(rim*.14*math.cos(b),rim*.14*math.sin(b),s*.62),(rim*.92*math.cos(a),rim*.92*math.sin(a),s*.74)],[.020,.015],5,g=grp,tint='#c4c8cc',metal=1,rough=.25)
        pr=[(.05,s*.55),(.045,s*.78),(.001,s*.80)]; g.lathe(pr if q>0 else pr[::-1],12,g=grp,tint='#aeb3b8',metal=1,rough=.2); pr=[(rim*.62,s*.1),(.001,s*.1)]; g.lathe(pr if q>0 else pr[::-1],16,g=grp,tint='#3a3c3e',metal=.8,rough=.5)
def taxi(g,grp='h',col='#e0308a',lamps=True,sign=True,col2=None):
    col2=col2 or col; TOP=hexc(col2); SIDE=hexc(col)
    PT=dict(layer='gloss',tint=col,metal=.12,rough=.13); BLK=dict(layer='gloss',tint='#0c0d0f',rough=.3); L=2.22; wy=(1.36,-1.30); wr=.315; AR=.375
    sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
    hw=lambda y:.868*(1-.115*(max(0,y-.9)/1.32)**2.4-.075*(max(0,-y-1.2)/1.02)**2.4)
    belt=lambda y:.90+.035*sm(1.6,-1.6,y)-.17*sm(1.05,2.25,y)-.03*sm(-1.9,-2.25,y)          # shoulder line
    deck=lambda y:belt(y)+.055+.045*sm(2.2,1.0,y)-.0*y                                      # bonnet, boot
    def bot(y):
        z=.20+.05*sm(1.9,2.2,y)+.06*sm(-1.8,-2.2,y)
        for w in wy: 
            d=abs(y-w)
            if d<AR: z=max(z,wr+math.sqrt(AR*AR-d*d))
        return z
    def side(y,z): # half width at height z
        t=(z-.2)/(belt(y)-.2); return hw(y)*(1-.055*(1-min(1,t/.35))**2-.050*max(0,(t-.55)/.45)**2.2+.008*math.sin(max(0,min(1,(t-.5)/.12))*math.pi))
    ys=np.unique(np.concatenate([np.linspace(-L+.02,L-.02,46)]+[w+AR*np.cos(np.linspace(0,np.pi,19)) for w in wy]+[[w+AR*.999,w-AR*.999] for w in wy]))
    R=[]; 
    for y in ys:
        b=bot(y); zb=belt(y); r=[(side(y,b+(zb-b)*t),y,b+(zb-b)*t) for t in np.linspace(0,1,12)]; x1=side(y,zb); zd=deck(y)
        for a in np.linspace(.12,1,11): aa=a*math.pi/2; r.append((x1*(1-a)**.85 if a<1 else 0,y,zb+(zd-zb)*math.sin(aa)**.62))
        R.append(r)
    R=np.array(R); nb=belt
    # the end faces: bumpers bowed out, curving into the sides
    def ends(q):
        i=-1 if q>0 else 0; r=R[i]; M=[]; 
        for k in np.linspace(0,1,7): M.append([(x*(1-.0*k)*(1-k) if False else x,y,z) for x,y,z in r])
        n=17; P=[]
        zs=np.linspace(r[0][2],deck(ys[i])-.004,14)
        for z in zs:
            zb=belt(ys[i]); x=side(ys[i],min(z,zb))*(1-max(0,(z-zb)/(deck(ys[i])-zb))**2.2*.75) if z>zb else side(ys[i],z); bow=.085*(1-((z-.45)/.62)**2) if z>.2 else 0; row=[]
            for u in np.linspace(-1,1,n): row.append((x*u,ys[i]+q*(max(0,bow)+.02)*(1-abs(u)**5)*(1 if True else 0),z))
            P.append(row)
        P=np.array(P); return P
    nbody=len(g.G.get(grp,[]))
    for s in(1,-1):
        S=R.copy(); S[:,:,0]*=s; U=np.stack([S[:,:,1],S[:,:,2]],-1); g.sheet(S[:,::-1] if s>0 else S,U,grp=None or None,g=grp,**{k:v for k,v in PT.items()}) if False else None; SS=S if s<0 else S[:,::-1]; g.sheet(SS,U,PT['layer'],np.where((SS[:,:,2]>np.array([[belt(y)-.004 for y in r] for r in SS[:,:,1]]))[...,None],TOP,SIDE),grp,metal=PT['metal'],rough=PT['rough'])
        for w in wy: # black wheel wells
            a=np.linspace(0,math.pi,18); W_=np.array([[(s*x,w+AR*math.cos(t),wr+AR*math.sin(t)) for t in a] for x in(.50,hw(w)*.985)]); g.sheet(W_ if s>0 else W_[:,::-1],np.zeros((2,18,2)),'gloss','#060606',grp,rough=.9); g.quad(*[(s*.5,w+dy*s,z) for dy,z in((AR,.1),(-AR,.1),(-AR,.75),(AR,.75))],'gloss','#050505',grp,rough=.9)
        # seams, sills, handles, rubbing strip
        so=lambda y,z,o=.0015:(s*(side(y,z)+o),y,z)
        for yy in(.92,-.05,-.98): g.tube([so(yy-(.0 if yy>-.9 else .10*(1-(z-.3)/.6)),z) for z in np.linspace(.28 if yy>-.9 else .62,belt(yy)-.005,9)],.0035,4,g=grp,**BLK)
        g.tube([so(y,.27) for y in np.linspace(.90,-.90,14)],.0035,4,g=grp,**BLK); g.tube([so(y,.52,.004) for y in np.linspace(.88,-.88,20)],.012,6,g=grp,tint=col,rough=.3)
        for yy in(.08,-.86): g.rbox(*sorted((s*(side(yy,.78)+.004),s*(side(yy,.78)+.030))),yy,yy+.17,.77,.795,.01,2,g=grp,tint='#c8ccd0',metal=1,rough=.1)
        g.rbox(*sorted((s*.88,s*1.05)),.72,.80,.93,1.06,.03,3,g=grp,**{k:v for k,v in PT.items()}); g.quad(*[(s*x,.715,z) for x,z in(((.90,.945),(1.035,.945),(1.035,1.045),(.90,1.045)) if s>0 else ((1.035,.945),(.90,.945),(.90,1.045),(1.035,1.045)))],'gloss','#c8d0d8',grp,metal=1,rough=.03)
    nbody2=len(g.G[grp]); F,B=ends(1),ends(-1); 
    for P,q in((F,1),(B,-1)): P=P[:,::-1] if q>0 else P; U=P[:,:,[0,2]].copy(); g.sheet(P,U,'gloss',col,grp,metal=.12,rough=.13)
    # front: lamps, grille, lower intake;  back: lamps, plate, bumper line
    fy=lambda x,z,q:(ys[-1] if q>0 else ys[0])+q*(max(0,.085*(1-((z-.45)/.62)**2))+.02)*(1-abs(x/side(ys[-1] if q>0 else ys[0],min(z,.72)))**5)
    def patch(x0,x1,z0,z1,q,o,n=8,m=4,shape=lambda u,v:(u,v),**k):
        P=np.array([[(lambda x,z:(x,fy(x,z,q)+q*o,z))(x0+(x1-x0)*shape(u,v)[0],z0+(z1-z0)*shape(u,v)[1]) for u in np.linspace(0,1,n)] for v in np.linspace(0,1,m)]); P=P[:,::-1] if q>0 else P; g.sheet(P,P[:,:,[0,2]].copy(),k.pop('layer','gloss'),k.pop('tint'),grp,**k)
    patch(-.40,.40,.585,.70,1,.006,12,4,tint='#0b0c0d',rough=.3); [patch(-.40,.40,z,z+.010,1,.014,12,2,tint='#d4d8dc',metal=1,rough=.1) for z in(.60,.635,.67)]; patch(-.55,.55,.27,.40,1,.005,12,3,tint='#0b0c0d',rough=.5); patch(-.17,.17,.45,.545,1,.012,2,2,tint='#e8e8e8')
    for s in(-1,1):
        a,b=sorted((s*.44,s*.775)); patch(a,b,.60,.715,1,.007,8,4,tint='#15171a',metal=.6,rough=.1); 
        for x in(.53,.67): g.push(tr(s*x,fy(s*x,.655,1)-.02,.655)@rotx(-math.pi/2)); g.lathe([(.048,-.01),(.052,.03),(.044,.034),(.02,.040),(.001,.042)],16,'gloss','#fff4e0',grp,em=2.4 if lamps else .3,rough=.08); g.pop()
        a,b=sorted((s*.47,s*.765)); patch(a,b,.60,.80,-1,.006,8,4,tint='#b00c0c',em=.8 if lamps else .25,rough=.1); patch(*sorted((s*.47,s*.60)),.655,.70,-1,.010,4,2,tint='#ffe9d8',em=.3,rough=.1)
        patch(*sorted((s*.55,s*.70)),.31,.37,1,.012,4,2,tint='#f4efe2',em=.4,rough=.1)
    patch(-.46,.46,.79,.80,-1,.008,12,2,tint='#d4d8dc',metal=1,rough=.1); patch(-.78,.78,.485,.492,-1,.004,14,2,tint='#1a1a1c'); patch(-.20,.20,.60,.755,-1,.004,2,2,tint='#1a1a1c')
    g.push(tr(0,fy(0,.67,-1)-.012,.605)); g.sign('plate2',-.17,0,.34,.15,y=0,em=.3,g=grp+'s'); g.pop(); g.push(tr(0,fy(0,.5,1)+.016,.455)@rotz(math.pi)); g.sign('plate2',-.17,0,.34,.15,y=0,em=.2,g=grp+'s'); g.pop()
    # greenhouse: a ring lofted from the shoulder to the roof
    Yb=(-1.60,1.12); Yt=(-.78,.30); zt=1.455
    def ring(t,v):
        """t 0..1 round the car, v 0 shoulder .. 1 roof edge"""
        a=2*math.pi*t; c,s_=math.cos(a),math.sin(a); e=.36; cx=np.sign(s_)*abs(s_)**e; cy=np.sign(c)*abs(c)**e; y0,y1=[Yb[k]+(Yt[k]-Yb[k])*(v**.92) for k in(0,1)]; h=.80-.185*v**1.15; ym=(y0+y1)/2; y=ym+cy*(y1-y0)/2; zb=belt(y)+.022; return cx*h,y,zb+(zt-.02*0-zb)*v-.012*abs(cx)*v
    n=97; tt=np.linspace(0,1,n); P=np.array([[ring(t,v) for t in tt] for v in np.linspace(0,1,9)]); d=.105; v0,v1=.075,.905
    def tat(y,v,s_):
        lo,hi=(.12,.38) if s_>0 else (.62,.88); ts=np.linspace(lo,hi,400); return ts[np.argmin([abs(ring(t,v)[1]-y) for t in ts])]
    E_=lambda v,s_:[tat(p+(q-p)*v,v,s_) for p,q in((.79,.29),(-.01,-.01),(-.11,-.11),(-1.09,-.65))] # where the side windows begin and end
    vs=np.linspace(v0,v1,9); eR=[E_(v,1) for v in vs]; eL=[E_(v,-1) for v in vs]; strips=[[(d,e[0]) for e in eR],[(e[1],e[2]) for e in eR],[(e[3],.5-d) for e in eR],[(.5+d,e[3]) for e in eL],[(e[2],e[1]) for e in eL],[(e[0],1-d) for e in eL]]
    G_=[np.array([[ring(t,v) for t in tt] for v in q]) for q in(np.linspace(0,v0,2),np.linspace(v1,1,3))]+[np.array([[ring(a_+(b_-a_)*u,v) for u in np.linspace(0,1,9)] for v,(a_,b_) in zip(vs,q)]) for q in strips]
    for X in G_: # painted outside, pale lining inside
        o=X[:,::-1]; g.sheet(o,np.stack([o[:,:,1],o[:,:,2]],-1),'gloss',col2,grp,metal=.12,rough=.13); i_=X*np.array([.972,.985,1]); g.sheet(i_,np.stack([i_[:,:,1],i_[:,:,2]],-1),'gloss','#b8b3a6',grp,rough=.8)
    Mi=np.linalg.inv(g.M)
    for q in g.G[grp][nbody:nbody2]: c=q['P']@Mi[:3,:3].T+Mi[:3,3]; c=c[q['F']].mean(1); q['F']=q['F'][~((np.abs(c[:,0])<.74)&(c[:,1]<1.10)&(c[:,1]>-1.58)&(c[:,2]>np.array([belt(y)-.002 for y in c[:,1]])))]
    # roof: rings shrinking to the middle with a slight crown
    c=np.array([0,(Yt[0]+Yt[1])/2,0]); edge=P[-1]; Q=np.array([[tuple(c+(p-c)*np.array([k,k,0])+np.array([0,0,p[2]*0+zt+.045*(1-k**2.2)-.012*k*abs(p[0])/.62*1.0])) for p in edge] for k in(1,.93,.8,.55,.25,.001)]); Q[0]=edge; g.sheet(Q[:,::-1],Q[:,::-1,:2].copy(),'gloss',col2,grp,metal=.12,rough=.13); g.sheet(Q-np.array([0,0,.03]),Q[:,:,:2].copy(),'gloss','#c9c4b8',grp,rough=.8)
    # glass laid just outside: windscreen, back light, four side windows
    def pane(t0,t1,v0,v1,o=.004,nn=14,sl=0): 
        T=np.array([[np.array(ring(t0+(t1-t0)*u,v0+(v1-v0)*w)) for u in np.linspace(0,1,nn)] for w in np.linspace(0,1,7)]); C=np.array([0,-.2,.6]); 
        N=np.cross(np.gradient(T,axis=1),np.gradient(T,axis=0)); N/=np.linalg.norm(N,axis=2,keepdims=True); T=T-N*o if True else T; g.sheet(T[:,::-1],np.zeros((7,nn,2)),'gloss',(.02,.03,.03),grp+'g',rough=.72)
    d=.105; pane(-d,d,.06,.93); pane(.5-d,.5+d,.10,.93)
    # find ring parameters whose y is where a side window should start and stop
    def tat(y,v,s_): 
        lo,hi=(.12,.38) if s_>0 else (.62,.88); ts=np.linspace(lo,hi,200); return ts[np.argmin([abs(ring(t,v)[1]-y) for t in ts])]
    for s_ in(1,-1):
        for (a0,a1,b0,b1) in(((.80,-.02,.30,-.02)),(-.10,-1.10,-.10,-.66)):
            T=[]
            for v in np.linspace(.07,.90,7): ya,yb=a0+(b0-a0)*v,a1+(b1-a1)*v; t0,t1=tat(ya,v,s_),tat(yb,v,s_); T.append([ring(t,v) for t in np.linspace(t0,t1,12)])
            T=np.array(T); N=np.cross(np.gradient(T,axis=1),np.gradient(T,axis=0)); N/=np.linalg.norm(N,axis=2,keepdims=True); N*=np.sign(N[:,:,:1])*s_; T=T+N*.004; g.sheet(T if s_<0 else T[:,::-1],np.zeros((7,12,2)),'gloss',(.02,.03,.03),grp+'g',rough=.72)
            o=np.concatenate([T[0],T[1:,-1],T[-1][::-1][1:],T[::-1][1:,0]]); g.tube(o,.007,5,g=grp,**BLK)
    # the cabin: a dark tub, two front seats and a bench, a dashboard with a meter, a wheel on the right, a garland on the mirror
    I=dict(layer='vinyl',tint='#4a4e56',rough=.8); D_=dict(layer='gloss',tint='#1c1d21',rough=.7); y0,y1=-1.45,1.05
    for s in(-1,1): X=s*.74; g.quad(*([(X,y1,.35),(X,y0,.35),(X,y0,.93),(X,y1,.93)] if s>0 else [(X,y0,.35),(X,y1,.35),(X,y1,.93),(X,y0,.93)])[::-1],g=grp,**D_)
    g.quad((-.74,y0,.35),(.74,y0,.35),(.74,y1,.35),(-.74,y1,.35),g=grp,**D_); g.quad((.74,y0,.35),(-.74,y0,.35),(-.74,y0,.93),(.74,y0,.93),g=grp,**D_); g.quad((-.74,y1,.35),(.74,y1,.35),(.74,y1,.93),(-.74,y1,.93),g=grp,**D_); g.box(-.74,.74,-1.62,-1.30,.90,.935,g=grp,**D_)
    for s in(-1,1): g.rbox(s*.36-.24,s*.36+.24,-.12,.38,.36,.56,.05,2,g=grp,**I); g.push(tr(s*.36,-.10,.54)@rotx(.22)); g.rbox(-.23,.23,-.07,.07,0,.56,.05,2,g=grp,**I); g.rbox(-.12,.12,-.05,.05,.58,.76,.04,2,g=grp,**I); g.pop()
    g.rbox(-.68,.68,-1.12,-.62,.36,.56,.05,2,g=grp,**I); g.push(tr(0,-1.12,.54)@rotx(.28)); g.rbox(-.68,.68,-.07,.07,0,.52,.05,2,g=grp,**I); g.pop()
    g.rbox(-.72,.72,.72,1.05,.66,.90,.05,2,g=grp,**D_); g.push(tr(.36,.62,.86)@rotx(-1.15)); g.tube([(.17*math.cos(a),.17*math.sin(a),0) for a in np.linspace(0,6.283,25)],.013,6,g=grp,**D_); g.box(-.16,.16,-.02,.02,-.01,.01,g=grp,**D_); g.pop(); g.box(-.10,.10,.70,.716,.76,.83,'gloss','#ff3018',grp,em=.9 if lamps else .3)
    g.box(-.12,.12,.60,.62,1.33,1.38,g=grp,**D_); g.tube([(0,.60,1.33),(.03,.585,1.22),(0,.58,1.16),(-.03,.585,1.22),(0,.60,1.33)],.010,5,'gloss','#f2b020',grp,rough=.6)
    for s in(-1,1): # door badges, wipers
        g.push(tr(s*(side(.42,.66)+.008),.42,.58)@rotz(math.pi/2*s)); g.sign('taxilogo',-.25,0,.5,.16,y=0,g=grp+'s'); g.pop(); g.tube([(s*.10,1.16,.955),(s*.42-.1,1.02,1.03)],.006,5,g=grp,**BLK)
    g.tube([(-.62,-1.75,.96),(-.62,-1.95,1.45)],.004,4,g=grp,**BLK)
    if sign: g.push(tr(0,-.22,1.49)); g.rbox(-.30,.30,-.07,.07,0,.17,.03,2,g=grp,tint='#ffe48a',em=.5); [(g.push(rotz(math.pi*b)),g.sign('taxi',-.27,.0,.54,.17,y=-.073,g=grp+'s'),g.pop()) for b in(0,1)]; g.pop()
    g.rbox(-.62,.62,-2.0,2.0,.18,.34,.02,1,g=grp,**BLK)
    for x in(-.78,.78):
        for y in wy: g.push(tr(x,y,wr)@roty(math.pi/2)); alloy(g,grp,wr,.20); g.pop()
def bike(g,grp='h',col='#a3141c',lamp=True):
    """a small step-through, the kind every soi is full of"""
    PT=dict(tint=col,metal=.25,rough=.14); DK=dict(tint='#17181a',rough=.4); wy=(.62,-.60); r=.295
    for y in wy:
        g.push(tr(0,y,r)@roty(math.pi/2)); tyre(g,grp,r,.075,r*.80,False); g.lathe([(r*.80,-.030),(r*.74,-.026),(r*.74,.026),(r*.80,.030)],28,g=grp,tint='#c8ccd0',metal=1,rough=.15); g.lathe([(r*.74,.026),(r*.74,-.026)],28,g=grp,tint='#c8ccd0',metal=1,rough=.2); g.lathe([(.001,-.05),(.045,-.045),(.05,0),(.045,.045),(.001,.05)],12,g=grp,tint='#8a8f94',metal=.9,rough=.3)
        for i in range(18): a=2*math.pi*i/18; q=1 if i%2 else -1; g.tube([(.04*math.cos(a+.6*q),.04*math.sin(a+.6*q),.030*q),(r*.75*math.cos(a),r*.75*math.sin(a),.006*q)],.0022,4,g=grp,**CH)
        g.pop()
    sweep(g,[(0,.60,.60),(0,.66,.63),(0,.80,.60),(0,.90,.50)],[.045,.055,.055,.03],[.012]*4,12,grp=grp,**PT); sweep(g,[(0,-.62,.62),(0,-.80,.60),(0,-.93,.46)],[.05,.055,.045],[.010]*3,10,grp=grp,**DK)
    for s in(-1,1): g.tube([(s*.062,.62,r),(s*.060,.55,.55),(s*.05,.44,.86)],.017,8,g=grp,**CH); g.tube([(s*.085,-.60,r),(s*.09,-.50,.62)],.020,8,g=grp,**CH); g.tube([(s*.075,-.05,.30),(s*.075,-.60,r)],.018,6,g=grp,**DK)
    # leg shield, spine, tail
    leg=lambda u,v:((u*2-1)*(.10+.13*math.sin(v*2.6)+.02),.47-.10*v**2-.16*abs(u*2-1)**2,.90-.58*v); P,U=loft(leg,13,12); both(g,P,U,grp=grp,th=.01,layer='gloss',**PT)
    sweep(g,[(0,.42,.88),(0,.34,.62),(0,.18,.42),(0,-.02,.40),(0,-.16,.52),(0,-.36,.64),(0,-.62,.70),(0,-.86,.76)],[.05,.07,.085,.10,.125,.135,.105,.045],[.06,.09,.09,.07,.09,.10,.08,.035],16,grp=grp,sq=2.4,**PT)
    sweep(g,[(0,.02,.735),(0,-.12,.755),(0,-.32,.765),(0,-.50,.80),(0,-.74,.82),(0,-.80,.81)],[.07,.115,.13,.125,.10,.06],[.02,.045,.05,.05,.045,.02],16,'vinyl','#1a1a1c',grp,sq=2.8,rough=.5)
    g.tube([(-.10,-.62,.80),(-.11,-.80,.86),(0,-.92,.885),(.11,-.80,.86),(.10,-.62,.80)],.011,7,g=grp,**CH)
    g.rbox(-.085,.085,-.16,.16,.22,.40,.03,2,g=grp,tint='#7d8286',metal=.8,rough=.4); g.push(tr(0,.20,.31)@rotx(-math.pi/2)); g.lathe([(.055,-.06),(.07,-.04),(.07,.07),(.05,.09),(.001,.095)],14,g=grp,tint='#6d7276',metal=.8,rough=.45); g.pop(); g.tube([(.10,.12,.24),(.12,-.10,.20),(.125,-.35,.24)],.016,7,g=grp,**CH); g.tube([(.13,-.33,.25),(.135,-.55,.30),(.14,-.88,.36)],[.03,.042,.036],10,g=grp,caps=True,tint='#2a2b2d',metal=.6,rough=.35)
    for s in(-1,1): g.cyl((s*.09,.06,.25),(s*.21,.06,.25),.012,7,g=grp,**RUB)
    # handlebar cowl, lamp, mirrors
    sweep(g,[(0,.50,.98),(0,.44,1.02),(0,.36,1.02),(0,.30,.98)],[.05,.10,.115,.06],[.035,.06,.06,.03],14,grp=grp,sq=2.5,**PT); g.push(tr(0,.500,.985)@rotx(-math.pi/2+.15)); g.lathe([(.062,-.02),(.066,.0),(.058,.012),(.03,.022),(.001,.024)],18,g=grp,tint='#fff2d8',em=3 if lamp else .15,rough=.08); g.pop()
    g.tube([(-.32,.30,1.03),(-.12,.37,1.02),(.12,.37,1.02),(.32,.30,1.03)],.011,7,g=grp,**CH)
    for s in(-1,1): g.cyl((s*.22,.325,1.027),(s*.335,.295,1.032),.017,8,g=grp,**RUB); g.tube([(s*.17,.35,1.03),(s*.20,.36,1.14),(s*.25,.34,1.19)],.005,5,g=grp,**CH); g.push(tr(s*.27,.33,1.21)@rotx(math.pi/2-.1)); g.lathe([(.001,-.012),(.045,-.008),(.05,.004),(.001,.005)],12,g=grp,**DK); g.pop(); g.sphere((s*.15,-.80,.70),(.018,.03,.018),8,5,g=grp,tint='#ff8a1a',em=.3)
    g.push(tr(0,-.895,.735)@rotx(math.pi/2)); g.lathe([(.055,-.02),(.05,.012),(.001,.02)],14,g=grp,tint='#d01008',em=2 if lamp else .3,rough=.1); g.pop(); g.push(tr(0,-.955,.50)); g.sign('plate2',-.09,-.06,.18,.12,y=0,em=.2,g=grp+'s'); g.rbox(-.095,.095,.002,.008,-.065,.065,.002,1,g=grp,**DK); g.pop()
    g.box(-.10,.10,-.945,-.90,.44,.47,g=grp,**DK)
