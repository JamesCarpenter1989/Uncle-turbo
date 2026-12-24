"""What stands in the street besides the street: parked vehicles, people."""
from street import *; from crowd import *; import vehicles as V; from orient import orient
SEATS=[(1,20.6),(1,22.6),(1,47.2),(-1,53.6),(-1,55.6),(1,82),(1,84),(-1,92),(-1,-24)]
def into(g,fn,M,grp,**k):
    """a parked vehicle: one shared part"""
    def mk(t):
        u=Geo(3); u.lib=g.lib; fn(u,**k); orient(['h','bar'],u.G); L=u.G.get('h',[])+u.G.get('bar',[])
        for (x,y,r,w) in((0,1.42,.235,'wf'),(-.63,-.92,.255,'wr'),(.63,-.92,.255,'wr')):
            for q in u.G.get(w,[]): q=dict(q); q['P']=q['P']+(x,y,r); L.append(q)
        t.G['v']=L; t.G['s']=u.G.get('hs',[]); 
        if 'hg' in u.G: t.G['g']=u.G['hg']
    g.push(M); g.part((fn.__name__,)+tuple(sorted(k.items())),mk); g.pop()
def add_raw(g,grp,q): q=dict(q); q['P']=g.tp(q['P']); q['N']=g.tn(q['N']); g.G.setdefault(grp,[]).append(q)
def green_tuk(g):
    o=dict(V.BL),dict(V.BL2); V.BL.update(tint='#0c7a4a'); V.BL2.update(tint='#07452a')
    sg=g.sign; g.sign=lambda n,*a,**k: None if n=='tiger' else sg({'plate':'plate2'}.get(n,n),*a,**k)
    try: V.tuktuk(g)
    finally: g.sign=sg; V.BL.update(o[0]); V.BL2.update(o[1])
    for q in g.G['hs']: q['E']=q['E']*.0+ (.25 if True else 0)
    for k in('h','bar','wf','wr'):
        for q in g.G[k]:
            hot=q['E']>.7; q['E']=np.where(hot,.12,q['E']); 
            if hot.any(): q['T']=np.where(hot[:,None],np.array([.5,.45,.4]),q['T'])
PARK=[] # for the page's collisions: s, lat, half length, half width
def vehicles(g):
    def at(s,lat,h=0): return frame_at(s,lat,0)@rotz(h)
    into(g,V.taxi,at(38.5,-HR+1.12,.01),'v'); PARK.append((38.5,-HR+1.12,2.3,.95))
    into(g,V.taxi,at(70.5,HR-1.12,-.02),'v',col='#1c8a3c',col2='#f0c418',lamps=False); PARK.append((70.5,HR-1.12,2.3,.95))
    into(g,V.taxi,at(-14,HR-1.12,0),'v',col='#2a62c8',lamps=False,sign=True); PARK.append((-14,HR-1.12,2.3,.95))
    into(g,green_tuk,at(61.5,-HR+1.0,.05),'v'); PARK.append((61.5,-HR+1.0,1.8,.75)); into(g,green_tuk,at(97,HR-1.0,-.03),'v'); PARK.append((97,HR-1.0,1.8,.75))
    for i,(s,c) in enumerate([(12.0,'#a3141c'),(12.8,'#1d4f9a'),(13.7,'#22242a'),(14.6,'#c9ccd2')]): into(g,V.bike,at(s,-HR+.95,math.pi/2*.92+(i%2)*.06),'v',col=c,lamp=False)
    PARK.append((13.3,-HR+.95,1.9,.95))
    for i,(s,c) in enumerate([(52.4,'#1d6a4a'),(53.3,'#a3141c'),(54.1,'#e8e6e0'),(55.0,'#22242a')]): into(g,V.bike,at(s,HR-.95,-math.pi/2*.93+(i%2)*.05),'v',col=c,lamp=False)
    PARK.append((53.7,HR-.95,1.9,.95))
    g.push(at(108,-HR+1.05,.02)); g.inst('ccar'); g.pop(); PARK.append((108,-HR+1.05,2.3,.95))
CAST=[] # everyone is drawn with bones by the page: who, what they do, where (nobody is baked in)
CLIP=dict(tourist_f='photo',texting_m='text',uncle='look',cook_f='cook',cook_m='cook',diner1='eat',diner4='eat',diner2='sit',diner3='sit',talk_f='gest',talk_m='talk',phone_m='phone',clerk_f='clerk',clerk_m='clerk')
def stand_(n,M,clip=None): CAST.append((n,clip or CLIP[n],np.array(M)))
def people(g):
    R=random.Random(4); CAST.clear()
    def at(n,s,lat,face,clip=None): stand_(n,frame_at(s,lat,KH)@rotz(math.radians(180-face)),clip)
    for k,(sd,s) in enumerate(SEATS): # round the pavement tables (stool tops at .44)
        who=['diner1','diner2','diner3','diner4']; R.shuffle(who); m=[4,3,4,3,4,3,2,3,2][k]
        for j,a in enumerate((0,math.pi/2,math.pi,-math.pi/2)[:m]): x,y=.64*math.cos(a),.64*math.sin(a); q=person(who[j]); stand_(who[j],frame_at(s,sd*(HR+1.05),KH)@tr(x,y,-q['P'][:,2].min())@rotz(a-math.pi/2))
    at('cook_f',17.4,HR+.32,90); at('cook_m',50.4,-HR-.30,-90); at('cook_f',30.1,HR+.30,90); at('cook_m',44.1,HR+.30,90); at('cook_f',8.6,-HR-.30,-90); at('cook_m',26.8,-HR-.3,-90); at('cook_f',57.1,HR+.3,90); at('cook_m',79.2,HR+.3,90); at('cook_f',66.8,-HR-.3,-90); at('cook_m',89,-HR-.3,-90)
    at('tourist_f',24.9,HR+1.5,-70); at('texting_m',15.2,HR+2.1,-120); at('uncle',35.4,HR+1.9,-95); at('talk_f',10.9,-HR-1.55,20); at('talk_m',11.75,-HR-1.45,195); at('phone_m',21.2,-HR-1.2,70); at('texting_m',42.3,-HR-1.5,60); at('uncle',30.6,-HR-2.2,85)
    at('talk_m',38.2,HR+1.3,10); at('talk_f',39.1,HR+1.4,190); at('tourist_f',45.6,-HR-1.4,100); at('phone_m',60.2,HR+1.6,-60); at('texting_m',29.0,HR+2.2,-160); at('phone_m',19.0,HR+2.35,200); at('uncle',58.8,-HR-1.6,80); at('talk_f',63.2,-HR-1.4,150); at('talk_m',63.4,-HR-2.2,20)
    at('tourist_f',74.6,-HR-1.3,70); at('uncle',76.4,HR+2.0,-85); at('texting_m',86.5,HR+1.4,-40); at('talk_m',98.5,-HR-1.3,5); at('talk_f',99.4,-HR-1.35,185); at('phone_m',103.6,HR+1.5,-100); at('tourist_f',112.4,HR+1.2,-50); at('uncle',-6,HR+1.8,-90); at('phone_m',-3.4,-HR-1.6,80); at('texting_m',1.8,HR+1.7,-60)
    # in the shops: staff behind their counters, customers in front of them
    info=json.load(open(T+'info.json')); k=0
    for sd,s,w,kind,sg,st in info:
        if not -12<s<112: continue
        c=s+w/2; F=frame_at(c,sd*(HR+SW),0)@rotz(-math.pi/2 if sd>0 else math.pi/2)@tr(-w/2,0,.16); k+=1; near=0<s<100
        def seat(n,x,y,a): q=person(n); stand_(n,F@tr(x,y,-q['P'][:,2].min())@rotz(a))
        if kind=='gold':
            stand_(['clerk_f','clerk_m'][k%2],F@tr(w*.36,2.62,0)); 
            if near: stand_(['clerk_m','clerk_f'][k%2],F@tr(w*.70,2.66,0)@rotz(.3))
            if k%2 and near: stand_(['walk4','tourist_f','walk3'][k//2%3],F@tr(w*.62,.92,0)@rotz(math.pi-.25),['look','stand'][k%3>0])
            elif near: seat(['diner2','diner3'][k//2%2],w*.28,1.10,math.pi)
            if k%4==1 and near: stand_('talk_f',F@tr(w*.36,.95,0)@rotz(math.pi+.3),'talk')
        elif kind=='food' and near:
            for x,y,a in((1.1,1.4-.64,math.pi),(1.1,1.4+.64,0),(w-1.1,2.9-.64,math.pi),(w-1.1,1.4+.64,0)): n=R.choice(['diner1','diner2','diner3','diner4']); M=F@tr(x,y,0); g.push(M); stool(g,'#c21a1a'); g.pop(); seat(n,x,y,a)
        elif kind in('goods','herb','tea') and near:
            y={'f_pharm':3.05,'f_mart':None,'f_bakery':2.6,'f_fruit':3.65,'f_coffee':3.4,'f_amulet':2.45,'f_massage':None}.get(sg,3.5)
            if y: stand_(['clerk_f','walk3','talk_f','walk1'][k%4],F@tr(w*.45,y,0),['clerk','stand','look'][k%3])
            if sg in('f_pharm','f_amulet','f_mart','f_bakery') and k%2: stand_(['walk2','uncle','walk1'][k%3],F@tr(w*.60,.95,0)@rotz(math.pi+.2),'look')
def everything(seed=12):
    g=Geo(seed); g.lib=pickle.load(open(T+'props.pkl','rb')); build(g); vehicles(g); people(g); return g
