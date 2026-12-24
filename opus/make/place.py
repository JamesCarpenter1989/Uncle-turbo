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
    into(g,V.taxi,at(70.5,HR-1.12,-.02),'v',col='#e8c020',lamps=False); PARK.append((70.5,HR-1.12,2.3,.95))
    into(g,V.taxi,at(-14,HR-1.12,0),'v',col='#c9ccd0',lamps=False,sign=False); PARK.append((-14,HR-1.12,2.3,.95))
    into(g,green_tuk,at(61.5,-HR+1.0,.05),'v'); PARK.append((61.5,-HR+1.0,1.8,.75)); into(g,green_tuk,at(97,HR-1.0,-.03),'v'); PARK.append((97,HR-1.0,1.8,.75))
    for i,(s,c) in enumerate([(12.0,'#a3141c'),(12.8,'#1d4f9a'),(13.7,'#22242a'),(14.6,'#c9ccd2')]): into(g,V.bike,at(s,-HR+.95,math.pi/2*.92+(i%2)*.06),'v',col=c,lamp=False)
    PARK.append((13.3,-HR+.95,1.9,.95))
    for i,(s,c) in enumerate([(52.4,'#1d6a4a'),(53.3,'#a3141c'),(54.1,'#e8e6e0'),(55.0,'#22242a')]): into(g,V.bike,at(s,HR-.95,-math.pi/2*.93+(i%2)*.05),'v',col=c,lamp=False)
    PARK.append((53.7,HR-.95,1.9,.95))
    g.push(at(108,-HR+1.05,.02)); g.inst('ccar'); g.pop(); PARK.append((108,-HR+1.05,2.3,.95))
def people(g):
    R=random.Random(4)
    def at(n,s,lat,face,z=KH): # face: degrees, 0 = looking down the street towards the gate; the models look along -y
        put(g,n,frame_at(s,lat,z)@rotz(math.radians(180-face))@tr(0,0,0))
    # seated round the pavement tables (stool tops at .44)
    from people_defs import PEOPLE
    for k,(sd,s) in enumerate(SEATS):
        who=['diner1','diner2','diner3','diner4']; R.shuffle(who); m=[4,3,4,3,4,3,2,3,2][k]
        for j,a in enumerate((0,math.pi/2,math.pi,-math.pi/2)[:m]):
            x,y=.64*math.cos(a),.64*math.sin(a); q=person(who[j]); feet=q['P'][:,2].min(); seat=feet; M=frame_at(s,sd*(HR+1.05),KH)@tr(x,y,-feet)@rotz(a-math.pi/2); 
            put(g,who[j],M)
    at('cook_f',17.4,HR+.32,90); at('cook_m',50.4,-HR-.30,-90); at('cook_f',30.1,HR+.30,90); at('cook_m',44.1,HR+.30,90); at('cook_f',8.6,-HR-.30,-90); at('cook_m',26.8,-HR-.3,-90); at('cook_f',57.1,HR+.3,90); at('cook_m',79.2,HR+.3,90); at('cook_f',66.8,-HR-.3,-90); at('cook_m',89,-HR-.3,-90)
    at('tourist_f',24.9,HR+1.5,-70); at('texting_m',15.2,HR+2.1,-120); at('uncle',35.4,HR+1.9,-95); at('talk_f',10.9,-HR-1.55,20); at('talk_m',11.75,-HR-1.45,195); at('phone_m',21.2,-HR-1.2,70); at('texting_m',42.3,-HR-1.5,60); at('uncle',30.6,-HR-2.2,85)
    at('talk_m',38.2,HR+1.3,10); at('talk_f',39.1,HR+1.4,190); at('tourist_f',45.6,-HR-1.4,100); at('phone_m',60.2,HR+1.6,-60); at('texting_m',29.0,HR+2.2,-160); at('phone_m',19.0,HR+2.35,200); at('uncle',58.8,-HR-1.6,80); at('talk_f',63.2,-HR-1.4,150); at('talk_m',63.4,-HR-2.2,20)
    at('tourist_f',74.6,-HR-1.3,70); at('uncle',76.4,HR+2.0,-85); at('texting_m',86.5,HR+1.4,-40); at('talk_m',98.5,-HR-1.3,5); at('talk_f',99.4,-HR-1.35,185); at('phone_m',103.6,HR+1.5,-100); at('tourist_f',112.4,HR+1.2,-50); at('uncle',-6,HR+1.8,-90); at('phone_m',-3.4,-HR-1.6,80); at('texting_m',1.8,HR+1.7,-60)
    # in the gold shops: behind the counter
    info=json.load(open(T+'info.json')); k=0
    for sd,s,w,kind,sg,st in info:
        if kind=='gold' and 0<s<100:
            c=s+w/2; F=frame_at(c,sd*(HR+SW),0)@rotz(-math.pi/2 if sd>0 else math.pi/2)@tr(-w/2,0,.16); n=['clerk_f','clerk_m'][k%2]; k+=1
            put(g,n,F@tr(w/2+(.5 if k%2 else -.35),3.95,0)); 
            if k%3==0: put(g,['clerk_m','clerk_f'][k%2],F@tr(1.05,2.0,0)@rotz(-math.pi/2+.4) if False else F@tr(w/2-1.1,3.95,0))
        if kind=='food' and -10<s<100:
            c=s+w/2; F=frame_at(c,sd*(HR+SW),0)@rotz(-math.pi/2 if sd>0 else math.pi/2)@tr(-w/2,0,.16)
            for x,y,a in((1.1,1.4-.64,math.pi),(1.1,1.4+.64,0),(w-1.1,2.9-.64,math.pi),(w-1.1,1.4+.64,0)): n=R.choice(['diner1','diner2','diner3','diner4']); q=person(n); M=F@tr(x,y,0); g.push(M); stool(g,'#c21a1a'); g.pop(); put(g,n,M@tr(0,0,-q['P'][:,2].min())@rotz(a))
def everything(seed=12):
    g=Geo(seed); g.lib=pickle.load(open(T+'props.pkl','rb')); build(g); vehicles(g); people(g); return g
