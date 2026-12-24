"""Second set of shop displays: gold under white light, trays of rings and bangles seen from above, a pharmacy and a corner shop with real-looking packets (all names made up).
python3 panels2.py gold tray pharm mart"""
import sys, os; _a=sys.argv[1:]; sys.argv=['x']; sys.path.insert(0,'/home/claude/scratch/opus/build')
from panels import *; import panels, math; from PIL import Image, ImageDraw, ImageFont
def finish2(p,expo=-1.0,s=72): c=setup(s,(1024,1024)); c.view_settings.view_transform='Standard'; c.view_settings.exposure=expo; c.view_settings.look='None'; shot(T+p)
def torus(R0,r,n=40,m=10):
    me=bpy.data.meshes.new('t'); v=[((R0+r*math.cos(b))*math.cos(a),r*math.sin(b),(R0+r*math.cos(b))*math.sin(a)) for a in np.linspace(0,2*np.pi,n,False) for b in np.linspace(0,2*np.pi,m,False)]; f=[(i*m+j,((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m,i*m+(j+1)%m) for i in range(n) for j in range(m)]; me.from_pydata(v,[],f); return smooth(me)
def golds(): return [mat('g0',(1,.66,.16),.20,1),mat('g1',(1,.74,.28),.14,1),mat('g2',(1,.60,.10),.26,1)]
def white(k=1.):
    world((.95,.96,1.),.55)
    for x in(-.9,-.3,.3,.9): area((x,-1.3,1.35),(x*.95,0,.1),.10,20*k,(1,.98,.95)); area((x,-1.5,-.8),(x,0,-.4),.2,9*k,(1,.98,.95))
def gold():
    """a wall of chains: thick ropes hung in close rows on dark red velvet, each board in a gilt frame"""
    reset(); R=random.Random(14); G=golds(); red=mat('red',(.20,.004,.008),.95); red2=mat('red2',(.33,.006,.012),.85); wh=mat('w',(.92,.9,.84),.5); trim=mat('trim',(1,.72,.3),.18,1); cube=prim(bmesh.ops.create_cube,size=1); sph=smooth(prim(bmesh.ops.create_icosphere,subdivisions=2,radius=1)); cy=smooth(prim(bmesh.ops.create_cone,cap_ends=True,segments=12,radius1=1,radius2=1,depth=1)); ring=torus(1,.24); ban=torus(1,.15)
    obj(cube,(0,.06,0),(2.2,.1,2.2),0,red)
    def loop(cx,z,w,h,r,m,pend,y=-.014):
        n=max(8,int((w+2*h)/(r*1.75)))
        for i in range(n+1):
            t=i/n*2-1; x=w/2*np.sign(t)*abs(t)**.55; q=-h*(1-abs(t)**2.4); obj(sph,(cx+x,y,z+q),(r*1.3,r*.9,r) if i%2 else (r*.85,r*1.15,r*1.2),0,m)
        if pend: obj(sph,(cx,y-.004,z-h-r*2),(r*2.3,r*1.1,r*2.7),0,G[1])
    rows=[(.965,.245,.074,.0088),(.655,.215,.066,.0078),(.375,.150,.054,.0062),(-.33,.235,.072,.0086),(-.63,.190,.060,.0072)]
    for z,h,w,r in rows:
        n=int(round(2/(w*.62))); obj(cube,(0,-.004,z+.014),(2,.03,.016),0,trim); obj(cube,(0,.008,z-h*.55),(2,.012,h+.05),0,red2)
        for i in range(n):
            cx=-1+(i+.5)*2/n; loop(cx,z-.004,w*.9,h*R.uniform(.90,1),r*R.uniform(.92,1.25),G[R.randrange(3)],R.random()<.35,-.012-.008*(i%2)); 
            if i%3==0: obj(cube,(cx,-.026,z+.014),(.020,.004,.014),0,wh)
    z=.155 # bangles standing in pairs, then rings
    for row in range(2):
        obj(cube,(0,-.004,z+.056),(2,.03,.010),0,trim); n=30
        for i in range(n): cx=-1+(i+.5)*2/n; [obj(ban,(cx+.006*k,-.022-.012*k,z),(.030,.030,.030),0,G[(i+k)%3]) for k in range(2)]
        z-=.112
    for row in range(3):
        obj(cube,(0,-.004,z+.040),(2,.03,.007),0,trim); n=52
        for i in range(n): cx=-1+(i+.5)*2/n; obj(ring,(cx,-.022,z),(.0135,.0135,.0135),0,G[R.randrange(3)]); obj(sph,(cx,-.032,z+.0145),(.0075,.0075,.0075),0,G[1])
        z-=.062
    obj(cube,(0,.0,-.93),(2,.05,.13),0,red2); obj(cube,(0,-.02,-.865),(2,.05,.016),0,trim)
    white(); ortho(2,2,0,0,(1024,1024)); finish2('p_gold.png',-1.25)
def tray():
    """counter trays from above: rings in slots, coiled chains, bangles, small bars; a tile of 4 x 4 trays"""
    reset(); R=random.Random(3); G=golds(); vel=mat('v',(.24,.005,.010),.95); vel2=mat('v2',(.90,.88,.84),.9); trim=mat('trim',(1,.72,.3),.18,1); cube=prim(bmesh.ops.create_cube,size=1); sph=smooth(prim(bmesh.ops.create_icosphere,subdivisions=2,radius=1)); ring=torus(1,.26); ban=torus(1,.17); obj(cube,(0,.06,0),(2.2,.1,2.2),0,mat('b',(.75,.74,.72),.4))
    for i in range(4):
        for j in range(4):
            cx,cz=-.75+.5*i,-.75+.5*j; k=(i*2+j*3)%5; obj(cube,(cx,.0,cz),(.475,.03,.475),0,trim); obj(cube,(cx,-.010,cz),(.455,.03,.455),0,vel if k!=3 else vel2)
            if k in(0,3):
                for a in range(8):
                    for b in range(6): p=(cx-.196+.056*a,-.040,cz-.185+.074*b); obj(ring,p,(.0185,.026,.0185),0,G[R.randrange(3)]); obj(sph,(p[0],-.058,p[2]+.016),(.010,.010,.009),0,G[1])
            elif k==1:
                for a in range(6):
                    for b in range(6): obj(ban,(cx-.185+.074*a,-.034-.01*(b%2),cz-.185+.074*b),(.034,.034,.034),0,G[(a+b)%3])
            elif k==2: # coiled chains
                for a in range(3):
                    for b in range(3):
                        c=(cx-.15+.15*a,cz-.15+.15*b); m=G[(a+b)%3]
                        for t in np.linspace(0,1,120): r=.018+.045*t; q=t*4.2*2*math.pi; obj(sph,(c[0]+r*math.cos(q),-.032,c[1]+r*math.sin(q)),(.0072,.007,.0072),0,m)
            else:
                for a in range(5):
                    for b in range(8): obj(cube,(cx-.18+.09*a,-.035,cz-.195+.056*b),(.066,.024,.038),0,G[(a*b)%3])
    white(1.1); ortho(2,2,0,0,(1024,1024)); finish2('p_tray.png',-1.15)
K='/home/claude/scratch/opus/dl/gf/ofl/kanit/Kanit-'; CJ='/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
def art(kind,n):
    """fronts of made-up packets"""
    R=random.Random(kind=='pharm' and 5 or 6); os.makedirs(T+'art',exist_ok=True); out=[]; th=['ยาหอม','แก้ไอ','วิตามินซี','ยาดม','ยาหม่อง','สมุนไพร','ฟ้าใส','บัวทอง','ใบชา','ขิงผง','น้ำผึ้ง','มะขามป้อม','แก้ปวด','เย็นสบาย'] if kind=='pharm' else ['ขนมกรอบ','ถั่วลิสง','สาหร่าย','กาแฟ','ชาเย็น','บะหมี่','ปลาเส้น','คุกกี้','ลูกอม','น้ำส้ม','โซดา','กล้วยอบ','ข้าวเกรียบ','นมถั่วเหลือง']; en=['NUVIA','HERBANA','MINTRA','SODEXA','RELIVA','KALMO','SUNARA','LILAWAN','PURIN','GINSO'] if kind=='pharm' else ['KROBBO','NUTTI','MOKARI','JOJOY','SUNSI','YAMYU','KOKORI','PIKODA','ZABBI','SABAI']
    pal=['#0b63b0','#0d8a57','#c4161c','#e88a12','#5a3a96','#12a5a8','#d94f8a','#274060']; gay=['#e0251b','#f2a900','#0f9d58','#1f6fd0','#7b2d8b','#ef6c1a','#d81b60','#3a2a1c']
    for i in range(n):
        tall=R.random()<.4; w,h=(200,300) if tall else (300,200); c=R.choice(pal if kind=='pharm' else gay); light=kind=='pharm' and R.random()<.75; im=Image.new('RGB',(w,h),'#f6f7f4' if light else c); d=ImageDraw.Draw(im); ink=c if light else '#ffffff'
        q=R.randrange(4)
        if light: d.rectangle((0,0,w,int(h*[.22,.12,.30,.16][q])),fill=c); d.rectangle((0,h-int(h*.10),w,h),fill=R.choice(pal))
        else: d.polygon([(0,h),(w,h*.45),(w,h)],fill=R.choice(gay)); d.ellipse((w*.55,h*.45,w*.98,h*.95),fill=R.choice(['#ffe27a','#fff4d8','#ffffff']))
        if light and q==1: d.polygon([(w*.6,h*.9),(w,h*.35),(w,h*.9)],fill=R.choice(pal))
        f=ImageFont.truetype(K+'Black.ttf',int(h*.20)); t=R.choice(en); d.text((w*.06,h*(.30 if light else .10)),t,font=f,fill=ink); f2=ImageFont.truetype(K+'Bold.ttf',int(h*.14)); d.text((w*.06,h*(.52 if light else .32)),R.choice(th),font=f2,fill=ink if light else '#ffe9a8',layout_engine=ImageFont.Layout.RAQM) if False else d.text((w*.06,h*(.52 if light else .32)),R.choice(th),font=ImageFont.truetype(K+'Bold.ttf',int(h*.14),layout_engine=ImageFont.Layout.RAQM),fill=ink if light else '#ffe9a8')
        for k in range(3): d.rectangle((w*.06,h*(.72+.055*k),w*(.45-.08*k),h*(.735+.055*k)),fill='#8a9098' if light else '#ffffff')
        p=f'{T}art/{kind}{i}.png'; im.save(p); out.append((p,w/h))
    return out
def packs(kind,out):
    reset(); R=random.Random(9 if kind=='pharm' else 21); A_=art(kind,26); cube=prim(bmesh.ops.create_cube,size=1); cyl=smooth(prim(bmesh.ops.create_cone,cap_ends=True,segments=28,radius1=1,radius2=1,depth=1)); shelf=mat('s',(.86,.88,.88) if kind=='pharm' else (.78,.76,.72),.35); back=mat('bk',(.70,.75,.76) if kind=='pharm' else (.5,.48,.46),.6); price=mat('pr',(.95,.92,.55),.5); wh=mat('wh',(.93,.93,.9),.4); amber=mat('am',(.30,.10,.015),.12); caps=[mat(f'c{i}',c,.35) for i,c in enumerate([(.9,.9,.9),(.05,.25,.55),(.6,.04,.04),(.04,.35,.18)])]; liq=[mat(f'l{i}',c,.12) for i,c in enumerate([(.62,.10,.02),(.75,.42,.03),(.10,.35,.10),(.45,.02,.04),(.80,.80,.75)])]
    face=bpy.data.meshes.new('f'); face.from_pydata([(-.5,0,-.5),(.5,0,-.5),(.5,0,.5),(-.5,0,.5)],[],[(0,1,2,3)]); u=face.uv_layers.new(); [setattr(u.data[i],'uv',q) for i,q in enumerate(((0,0),(1,0),(1,1),(0,1)))]
    mats=[]
    for p,ar in A_: m=mat('a',(1,1,1),.32); t=m.node_tree; im=t.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(p); t.links.new(im.outputs[0],t.nodes['Principled BSDF'].inputs['Base Color']); mats.append((m,ar,mat('sd',tuple(np.asarray(Image.open(p).convert('RGB').resize((1,1)),float)[0,0]/255**1),.4)))
    obj(cube,(0,.16,0),(2.2,.02,2.2),0,back); n=8 if kind=='pharm' else 7; st=2/n
    for r in range(n+1): z=-1+r*st; obj(cube,(0,-.02,z),(2.2,.34,.014),0,shelf); obj(cube,(0,-.193,z+.004),(2.2,.004,.026),0,wh); [obj(cube,(-1+(i+.5)/7+R.uniform(-.03,.03),-.197,z+.004),(.045,.003,.018),0,price) for i in range(14)]
    for x in(-1,0,1): obj(cube,(x,-.02,0),(.022,.34,2.2),0,shelf)
    for r in range(n):
        z=-1+r*st+.008
        for x0,x1 in((-.985,-.015),(.015,.985)):
            x=x0
            while x<x1-.05:
                if R.random()<(.30 if kind=='pharm' else .38): # a run of bottles
                    rr=R.uniform(.020,.032); h=st*R.uniform(.50,.80); m=amber if kind=='pharm' and R.random()<.6 else R.choice(liq); c=R.choice(caps); lb=R.choice(mats)[0]
                    for _ in range(R.randint(3,6)):
                        if x+2*rr>x1: break
                        cx=x+rr; obj(cyl,(cx,-.12,z+h*.40),(rr,rr,h*.80),0,m); obj(cyl,(cx,-.12,z+h*.86),(rr*.45,rr*.45,h*.14),0,m); obj(cyl,(cx,-.12,z+h*.95),(rr*.55,rr*.55,h*.10),0,c); obj(face,(cx,-.121-rr,z+h*.40),(rr*1.5,1,h*.40),0,lb); x+=2*rr+.004
                else:
                    m,ar,sd=R.choice(mats); h=st*R.uniform(.42,.80); w=h*ar; w=min(w,.17); 
                    for _ in range(R.randint(2,4) if w<.12 else R.randint(1,3)):
                        if x+w>x1: break
                        obj(cube,(x+w/2,-.08,z+h/2),(w*.97,.14,h),0,sd); obj(face,(x+w/2,-.1512-.0*R.random(),z+h/2),(w*.97,1,h),0,m); x+=w+.003
                x+=R.uniform(.002,.022)
                if x1-x<.075: break
    world((.95,1,1),.6); [area((x,-1.5,1.1),(x,0,.1),.4,24,(1,1,1)) for x in(-.7,0,.7)]; [area((x,-1.5,-1.1),(x,0,-.4),.4,16,(1,1,1)) for x in(-.7,0,.7)]; ortho(2,2,0,0,(1024,1024)); finish2(out,-1.05,56)
for k in _a: dict(gold=gold,tray=tray,pharm=lambda:packs('pharm','p_pharm.png'),mart=lambda:packs('mart','p_mart.png'))[k](); print(k,'done',flush=True)
