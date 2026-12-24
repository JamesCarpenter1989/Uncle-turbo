"""Draws every sign face: an emissive page set (2048 x 2048 each) and a json of rectangles."""
import json, random, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
G='/home/claude/scratch/opus/dl/gf/ofl/'
F=dict(boku=G+'yujiboku/YujiBoku-Regular.ttf',dela=G+'delagothicone/DelaGothicOne-Regular.ttf',kai=G+'lxgwwenkaitc/LXGWWenKaiTC-Bold.ttf',
 kanit=G+'kanit/Kanit-Bold.ttf',kanitb=G+'kanit/Kanit-Black.ttf',kanitm=G+'kanit/Kanit-Medium.ttf',chon=G+'chonburi/Chonburi-Regular.ttf',mitr=G+'mitr/Mitr-SemiBold.ttf',sri=G+'sriracha/Sriracha-Regular.ttf',pat=G+'pattaya/Pattaya-Regular.ttf',serif='/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc')
def font(n,s): return ImageFont.truetype(F[n],int(s),index=3 if n=='serif' else 0,layout_engine=ImageFont.Layout.RAQM)
SS=2
def fit(txt,fn,w,h):
    s=h*1.4
    for _ in range(40):
        f=font(fn,s); b=f.getbbox(txt)
        if b[2]-b[0]<=w and b[3]-b[1]<=h: break
        s*=.94
    return f,b
def text_mask(size,items):
    """items: (txt,font,cx,cy,w,h) fractions of the face; vertical text is passed one glyph at a time"""
    m=Image.new('L',size,0); d=ImageDraw.Draw(m); W,H=size
    for t,fn,cx,cy,w,h in items:
        f,b=fit(t,fn,w*W,h*H); d.text((cx*W-(b[0]+b[2])/2,cy*H-(b[1]+b[3])/2),t,font=f,fill=255)
    return m
def vert(txt,fn,cx,y0,y1,w): 
    n=len(txt); st=(y1-y0)/n
    return [(c,fn,cx,y0+st*(i+.5),w,st*.92) for i,c in enumerate(txt)]
A=lambda im:np.asarray(im).astype(np.float32)/255
def blur(a,s): 
    k=max(1,int(s/4)); 
    if k>1:
        sm=cv2.resize(a,None,fx=1/k,fy=1/k,interpolation=cv2.INTER_AREA); sm=cv2.GaussianBlur(sm,(0,0),s/k); return cv2.resize(sm,(a.shape[1],a.shape[0]),interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(a,(0,0),max(s,.3))
def col(h): return np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)/255
def border(size,inset,rad,wd):
    m=Image.new('L',size,0); d=ImageDraw.Draw(m); W,H=size; d.rounded_rectangle((inset,inset,W-inset,H-inset),rad,outline=255,width=max(1,int(wd))); return m
def grime(size,seed,amt=.25):
    r=np.random.default_rng(seed); W,H=size
    n=cv2.resize(r.random((max(2,H//90),max(2,W//40))).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
    st=cv2.resize(r.random((max(2,H//400),max(2,W//6))).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
    return np.clip(1-amt*(.6*n+.6*st**2),0,1)[...,None]
def lightbox(size,items,bg0,bg1,ink,edge=None,seed=0,ink2=None,items2=(),horiz=False):
    """a back-lit acrylic box: soft hot bands where the tubes sit, printed letters, a dark rubber edge"""
    W,H=size; y=np.linspace(0,1,H)[:,None]; x=np.linspace(0,1,W)[None]
    nt=max(2,round(W/(110*SS))) if not horiz else max(2,round(H/(110*SS)))
    t=(x if not horiz else y); band=.80+.20*np.cos((t*nt-.5)*2*np.pi)**1
    band=np.broadcast_to(band,(H,W)).copy(); e=np.minimum(np.minimum(x,1-x)*W,np.minimum(y,1-y)*H)/(40*SS); band*=np.clip(.55+.45*e,0,1)
    a=(col(bg0)*(1-y[...,None])+col(bg1)*y[...,None])*band[...,None]
    m=A(text_mask(size,items)); o=np.clip(blur(m,3*SS)*1.6,0,1)
    if edge: a=a*(1-o[...,None])+col(edge)*o[...,None]*band[...,None]
    a=a*(1-m[...,None])+col(ink)*m[...,None]*(.75+.25*band[...,None])
    if items2:
        m2=A(text_mask(size,items2)); a=a*(1-m2[...,None])+col(ink2 or ink)*m2[...,None]*(.75+.25*band[...,None])
    a*=grime(size,seed,.10)
    b=A(border(size,0,0,7*SS))[...,None]; a=a*(1-b)+np.array([.05,.045,.05])*b
    return a
def neon(size,items,face,letter,tube,rim,rim2=None,seed=0,items2=(),tube2=None,letter2=None):
    """a painted steel box; letters painted, each outlined with a glass tube; double tube round the edge"""
    W,H=size; a=np.ones((H,W,3),np.float32)*col(face)*.55; a*=grime(size,seed,.5)
    em=np.zeros((H,W,3),np.float32)
    def tubes(mask,c,w):
        nonlocal em
        core=blur(mask,w*.35); c=col(c)
        em+=core[...,None]*(c*.75+.38)*1.0; em+=blur(mask,w*2.2)[...,None]*c*.85; em+=blur(mask,w*9)[...,None]*c*1.5
    def letters(its,lc,tc):
        nonlocal a
        m=text_mask(size,its); mm=A(m)[...,None]; a=a*(1-mm)+col(lc)*mm
        w=2.6*SS; k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(w*2)|1,)*2); mu=np.asarray(m)
        ring=cv2.subtract(cv2.dilate(mu,k),mu); tubes(ring.astype(np.float32)/255,tc,w)
    if items: letters(items,letter,tube)
    if items2:
        m=A(text_mask(size,items2)); c=col(tube2 or tube); em+=m[...,None]*(c*.7+.42)+blur(m,6*SS)[...,None]*c*.9
    r=int(26*SS)
    tubes(A(border(size,int(13*SS),r,4*SS)),rim,3*SS)
    if rim2: tubes(A(border(size,int(24*SS),r-10,4*SS)),rim2,3*SS)
    out=a*.35+em
    b=A(border(size,0,0,6*SS))[...,None]
    return out*(1-b)+np.array([.10,.09,.09])*b
def gold3d(size,items,face0,face1,seed=0,items2=(),tint2='#ffe9a8'):
    """a red lacquered board with raised gold letters, lit from above; the letters have a bevel and a drop shadow"""
    W,H=size; y=np.linspace(0,1,H)[:,None,None]; a=(col(face0)*(1-y)+col(face1)*y)*np.ones((H,W,1),np.float32); a*=1.05-.35*y
    a*=grime(size,seed,.3)
    for its,g in((items,'#f6c14a'),(items2,tint2)):
        if not its: continue
        bv=4*SS if its is items else 1.2*SS; m=A(text_mask(size,its)); sh=np.roll(blur(m,5*SS),(6*SS,3*SS),(0,1)); a*=(1-.7*sh[...,None])
        dep=np.zeros_like(m); 
        for k in range(1,6 if its is items else 2): dep=np.maximum(dep,np.roll(m,(k,k//2),(0,1)))
        a=a*(1-dep[...,None])+col('#6b3a08')*dep[...,None]
        h=blur(m,bv); gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=5); gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=5); s=np.clip((.72 if its is items else .95)+ (gy*1.0+gx*.5)*2.2/SS,.25,1.7)
        a=a*(1-m[...,None])+col(g)*s[...,None]*m[...,None]
    b=A(border(size,0,0,13*SS))[...,None]; yy=.7+.5*np.sin(y*40); a=a*(1-b)+col('#d9a13a')*b*.9
    b=A(border(size,0,0,4*SS))[...,None]; a=a*(1-b)+col('#5a3208')*b
    return a
S={}
def add(n,wm,hm,ppm,fn,em,**k): S[n]=dict(w=wm,h=hm,ppm=ppm,fn=fn,em=em,k=k)
V=vert
# --- projecting signs over the road (w, h metres) ---
add('p_kimhou',1.7,5.6,190,neon,3.0,items=V('金虎金行','boku',.5,.06,.78,.72),items2=[('ห้างทอง','kanit',.5,.845,.78,.055),('เสือทอง','kanit',.5,.915,.78,.055)],face='#8c0f12',letter='#ffc648',tube='#ff9a2e',rim='#ff2a1c',rim2='#ffb83a',seed=1)
add('p_kimhun',1.5,4.6,190,lightbox,1.5,items=V('金雲大金行','kai',.5,.05,.80,.74),items2=[('ห้างทองเมฆทอง','kanit',.5,.90,.86,.06)],bg0='#e01512',bg1='#c60d10',ink='#ffe25a',edge='#8a0608',seed=2)
add('p_seafood',1.6,4.2,190,neon,3.0,items=V('海鮮酒家','dela',.5,.06,.76,.74),items2=[('ซีฟู้ด','kanitb',.5,.875,.66,.11)],face='#0b3d2c',letter='#e9fff4',tube='#29ffa0',rim='#ff3a5a',rim2='#29ffa0',tube2='#ff4a6a',letter2='#ffd0d8',seed=3)
add('p_birdnest',1.35,4.4,190,lightbox,1.4,items=V('燕窩','boku',.5,.05,.46,.82),items2=[('รังนกแท้','kanitb',.5,.56,.84,.09),('ร้านเก่าแก่','kanit',.5,.68,.78,.06),('ตุ๋นสด ร้อน-เย็น','kanitm',.5,.80,.84,.05),('100%','kanitb',.5,.90,.5,.06)],bg0='#fff3d2',bg1='#ffe6b0',ink='#c4161c',ink2='#1d5b36',seed=4)
add('p_hotel',1.2,5.0,190,neon,3.0,items=V('旅社','dela',.5,.05,.38,.8),items2=V('HOTEL','kanitb',.5,.44,.94,.62),face='#12204a',letter='#eaf6ff',tube='#39b8ff',rim='#ff3fb0',rim2=None,tube2='#ff4fb8',letter2='#ffe6f4',seed=5)
add('p_tea',1.2,3.4,190,lightbox,1.3,items=V('茶莊','kai',.5,.05,.62,.8),items2=[('ชาจีน','kanitb',.5,.74,.8,.11),('อู่หลง · มะลิ','kanitm',.5,.88,.84,.07)],bg0='#1b7a45',bg1='#0f5a32',ink='#fff6d0',edge='#07331c',seed=6)
add('p_noodle',1.4,3.2,190,lightbox,1.5,items=V('麵','dela',.5,.05,.42,.8),items2=[('บะหมี่','kanitb',.5,.54,.84,.15),('เกี๊ยวกุ้ง','kanitb',.5,.72,.84,.13),('หมูแดง หมูกรอบ','kanit',.5,.89,.86,.07)],bg0='#ffd21f',bg1='#ffb300',ink='#c3130f',ink2='#a50f0d',seed=7)
add('p_herb',1.3,4.0,190,neon,3.0,items=V('參茸藥行','kai',.5,.06,.78,.76),items2=[('ยาจีน','kanitb',.5,.885,.62,.09)],face='#0d5a35',letter='#fff0b8',tube='#ffd64a',rim='#40ff8a',rim2='#ffd64a',seed=8)
add('p_kimyue',1.8,5.0,190,neon,3.0,items=V('金月','boku',.5,.05,.55,.88),items2=[('大金行','boku',.5,.67,.84,.15),('ห้างทองจันทร์ทอง','kanit',.5,.88,.74,.09)],face='#a01214',letter='#ffd25a',tube='#ffae3a',rim='#ff3020',rim2='#ffe08a',seed=9)
add('p_congee',1.2,2.8,190,lightbox,1.4,items=V('粥','kai',.5,.05,.46,.84),items2=[('โจ๊ก','kanitb',.5,.62,.8,.17),('ข้าวต้ม','kanitb',.5,.83,.8,.14)],bg0='#ff7a1a',bg1='#e4550a',ink='#ffffff',edge='#8a2a02',seed=10)
add('p_kimleaf',1.6,5.2,190,neon,3.0,items=V('金象大金樓','boku',.5,.05,.80,.72),items2=[('ห้างทองช้างแก้ว','kanit',.5,.88,.74,.1)],face='#7a0c10',letter='#ffcf52',tube='#ffa030',rim='#ffd070',rim2='#ff2a1c',seed=12)
add('p_china',3.6,1.5,170,neon,3.0,items=[('唐人街','boku',.5,.36,.8,.48)],items2=[('เยาวราช','kanitb',.5,.78,.6,.24)],face='#8c0f12',letter='#ffd25a',tube='#ffb83a',rim='#ff3020',rim2='#ffd070',tube2='#ff5a8a',letter2='#ffe0ea',seed=13)
# --- fascia signs over the shopfronts ---
def fas(n,cjk,thai,style=0,seed=0):
    if style==0: add(n,4.3,1.35,155,gold3d,.55,items=[(cjk,'boku',.5,.36,.86,.52)],items2=[(thai,'kanit',.5,.82,.8,.2)],face0='#d0151a',face1='#93090f',seed=seed)
    if style==1: add(n,4.3,1.35,155,lightbox,1.2,items=[(cjk,'kai',.5,.36,.86,.5)],items2=[(thai,'kanitb',.5,.80,.86,.22)],bg0='#d9141a',bg1='#c00d12',ink='#ffe25a',edge='#7a0508',seed=seed,horiz=True)
fas('f_kimhou','金虎大金行','ห้างทองเสือทอง',0,21); fas('f_kimhun','金雲大金行','ห้างทองเมฆทอง',1,22); fas('f_kimyue','金月大金行','ห้างทองจันทร์ทอง',0,23)
fas('f_kimleaf','金象大金樓','ห้างทองช้างแก้ว',0,24); fas('f_kimlei','金鯉金行','ห้างทองปลาคาร์ปทอง',1,25)
add('f_seafood',4.3,1.2,150,lightbox,1.3,items=[('海鮮大排檔','dela',.36,.5,.62,.6)],items2=[('ซีฟู้ด','kanitb',.83,.33,.28,.34),('กุ้งเผา ปูผัดผงกะหรี่','kanit',.83,.74,.3,.2)],bg0='#0c8a5a',bg1='#0a6a45',ink='#ffffff',ink2='#ffe25a',horiz=True,seed=26)
add('f_herb',4.3,1.2,150,gold3d,.5,items=[('同泰參茸藥行','kai',.5,.38,.86,.54)],items2=[('สมุนไพร ยาจีน โสม','kanit',.5,.83,.7,.2)],face0='#0f5a36',face1='#07351f',seed=27)
add('f_tea',4.3,1.2,150,gold3d,.5,items=[('清香茶莊','kai',.5,.40,.7,.56)],items2=[('ใบชาคัดพิเศษ','kanit',.5,.84,.6,.18)],face0='#5a2f14',face1='#331806',seed=28)
add('f_noodle',4.3,1.2,150,lightbox,1.3,items=[('บะหมี่เกี๊ยวกุ้ง','kanitb',.60,.36,.72,.46)],items2=[('麵','dela',.12,.5,.2,.8),('หมูแดง · หมูกรอบ · เป็ดย่าง','kanit',.60,.80,.7,.24)],bg0='#ffd21f',bg1='#ffb300',ink='#b9100e',horiz=True,seed=29)
add('f_birdnest',4.3,1.2,150,lightbox,1.2,items=[('燕窩','boku',.17,.5,.28,.74)],items2=[('รังนกแท้ ตุ๋นสด','kanitb',.65,.36,.62,.42),('ร้อน · เย็น · แปะก๊วย','kanit',.65,.78,.6,.22)],bg0='#fff3d2',bg1='#ffe6b0',ink='#c4161c',ink2='#8a1016',horiz=True,seed=30)
add('f_bakery',4.3,1.0,150,lightbox,1.2,items=[('ขนมปังไส้ทะลัก','kanitb',.62,.36,.7,.46)],items2=[('麵包','dela',.14,.5,.22,.7),('นมสด สังขยา ช็อกโกแลต','kanit',.62,.80,.7,.22)],bg0='#ff5fa0',bg1='#e83c84',ink='#ffffff',horiz=True,seed=31)
add('f_pharm',4.3,1.0,150,lightbox,1.2,items=[('ร้านขายยา','kanitb',.60,.38,.6,.5)],items2=[('西藥房','dela',.16,.5,.26,.56),('เภสัชกรประจำร้าน','kanit',.60,.82,.5,.2)],bg0='#f4fff8',bg1='#dff7ea',ink='#0b7a3e',horiz=True,seed=32)
add('f_cloth',4.3,1.0,150,gold3d,.35,items=[('永順布莊','serif',.32,.5,.5,.62)],items2=[('ผ้าไหม ผ้าตัดชุด','kanit',.78,.5,.38,.34)],face0='#26364f',face1='#152033',seed=33)
# --- 2.0: more shops, more tubes ---
add('p_dragon',1.7,5.2,190,neon,3.2,items=V('金龍大金行','boku',.5,.05,.78,.74),items2=[('ห้างทองมังกรทอง','kanit',.5,.88,.80,.08)],face='#3a0c3c',letter='#ffd25a',tube='#ffb03a',rim='#ff2fa8',rim2='#ffd070',seed=51)
add('p_foot',1.3,4.2,190,neon,3.2,items=V('足浴','kai',.5,.05,.42,.84),items2=[('นวดเท้า','kanitb',.5,.56,.84,.13),('นวดไทย','kanitb',.5,.72,.80,.11),('เปิดถึงตี 2','kanit',.5,.87,.78,.07)],face='#1a1050',letter='#f2e8ff',tube='#a86bff',rim='#38e0ff',rim2='#a86bff',tube2='#ff66d0',seed=52)
add('p_karaoke',1.3,4.8,190,neon,3.2,items=V('歌廳','dela',.5,.05,.38,.8),items2=V('K-BAR','kanitb',.5,.44,.92,.6),face='#2a0a48',letter='#ffe6fb',tube='#ff3fc8',rim='#7a4bff',rim2='#ff3fc8',tube2='#4be8ff',seed=53)
add('p_dimsum',1.3,3.6,190,neon,3.0,items=V('點心','boku',.5,.06,.58,.84),items2=[('ติ่มซำ','kanitb',.5,.72,.84,.15),('เข่งละ 25','kanit',.5,.88,.76,.09)],face='#5a0f1c',letter='#fff0d0',tube='#ff7a3a',rim='#ffd23a',rim2=None,tube2='#ffd27a',seed=54)
add('p_cinema',1.6,5.4,190,neon,3.2,items=V('大戲院','dela',.5,.05,.56,.82),items2=[('โรงหนัง','kanitb',.5,.68,.84,.11),('จันทรา','kanitb',.5,.81,.84,.10),('CINEMA','kanitb',.5,.92,.8,.05)],face='#0a1c4a',letter='#e8fbff',tube='#2fd8ff',rim='#ff3f8f',rim2='#2fd8ff',tube2='#ffd23a',seed=55)
add('p_coffee',1.2,3.4,190,lightbox,1.5,items=V('咖啡','serif',.5,.05,.50,.8),items2=[('กาแฟโบราณ','kanitb',.5,.62,.88,.10),('ชาเย็น โอเลี้ยง','kanit',.5,.76,.86,.07),('เปิด 24 ชม.','kanit',.5,.88,.80,.07)],bg0='#7a3b12',bg1='#4a200a',ink='#ffe9c0',edge='#2a1004',seed=56)
add('p_lotus',1.5,4.6,190,neon,3.2,items=V('金蓮金行','boku',.5,.05,.76,.76),items2=[('ห้างทองบัวทอง','kanit',.5,.88,.80,.08)],face='#0c2a4a',letter='#ffd76a',tube='#ffbe4a',rim='#2fe0d0',rim2='#ffd070',seed=57)
add('p_kimfeng',1.5,4.8,190,neon,3.2,items=V('金鳳大金行','kai',.5,.05,.78,.76),items2=[('ห้างทองหงส์ทอง','kanit',.5,.885,.80,.08)],face='#7a0a22',letter='#ffe08a',tube='#ffae3a',rim='#ff3f6a',rim2='#ffe08a',seed=58)
add('p_open24',1.6,1.6,220,neon,3.2,items=[('24','kanitb',.5,.40,.70,.56)],items2=[('ชั่วโมง','kanitb',.5,.80,.60,.20)],face='#08241c',letter='#e8fff4',tube='#3affa8',rim='#ff3a5a',rim2='#3affa8',tube2='#ff8aa0',seed=59)
fas('f_kimlung','金龍大金行','ห้างทองมังกรทอง',0,61); fas('f_kimfeng','金鳳大金行','ห้างทองหงส์ทอง',0,62); fas('f_kimlin','金蓮大金行','ห้างทองบัวทอง',1,63); fas('f_kimma','金馬金行','ห้างทองม้าทอง',0,64); fas('f_kimhai','金海大金行','ห้างทองทะเลทอง',1,65)
add('f_mart',4.3,1.0,150,lightbox,1.3,items=[('สะดวกซื้อ 24 ชม.','kanitb',.62,.40,.68,.5)],items2=[('便利店','dela',.15,.5,.24,.56),('เครื่องดื่ม · ขนม · ของใช้','kanit',.62,.82,.6,.2)],bg0='#0a86d8',bg1='#0768b4',ink='#ffffff',ink2='#fff2a0',horiz=True,seed=66)
add('f_coffee',4.3,1.1,150,gold3d,.55,items=[('永和咖啡室','serif',.34,.5,.54,.62)],items2=[('กาแฟโบราณ ขนมปังปิ้ง','kanit',.79,.5,.36,.3)],face0='#4a2410',face1='#2a1206',seed=67)
add('f_massage',4.3,1.1,150,neon,2.6,items=[('นวดแผนไทย','kanitb',.60,.38,.66,.5)],items2=[('足浴','kai',.14,.5,.2,.7),('นวดเท้า · นวดน้ำมัน','kanit',.60,.80,.6,.2)],face='#1c0e46',letter='#ffeafd',tube='#ff5fd8',rim='#7a5bff',tube2='#5fe6ff',seed=68)
add('f_dimsum',4.3,1.2,150,lightbox,1.3,items=[('點心茶樓','boku',.27,.5,.46,.72)],items2=[('ติ่มซำ ซาลาเปา','kanitb',.75,.36,.42,.36),('นึ่งสด ทุกเข่ง','kanit',.75,.76,.36,.22)],bg0='#c8202a',bg1='#a01018',ink='#fff3cf',ink2='#ffd96a',horiz=True,seed=69)
add('f_amulet',4.3,1.0,150,gold3d,.5,items=[('พระเครื่อง เหรียญเก่า','kanitb',.5,.40,.8,.52)],items2=[('古玩 錢幣','kai',.5,.84,.5,.2)],face0='#3a1030',face1='#22081c',seed=70)
add('f_fruit',4.3,1.1,150,lightbox,1.35,items=[('ผลไม้สด น้ำผลไม้ปั่น','kanitb',.62,.38,.70,.44)],items2=[('水果','dela',.13,.5,.2,.7),('มะม่วง ทุเรียน สับปะรด','kanit',.62,.80,.6,.22)],bg0='#58b820',bg1='#3a9010',ink='#ffffff',ink2='#fffbc0',horiz=True,seed=71)
add('m_gold',1.1,1.1,300,neon,2.0,items=[('金','boku',.5,.5,.62,.62)],face='#a00d12',letter='#ffd25a',tube='#ffe6a0',rim='#ffd070',rim2='#ffb83a',seed=72)
add('taxilogo',.5,.16,420,lightbox,.25,items=[('แท็กซี่มิเตอร์','kanitb',.5,.36,.9,.5)],items2=[('TAXI-METER','kanitb',.5,.80,.8,.26)],bg0='#f8f8f4',bg1='#f0f0ea',ink='#1a1a3a',horiz=True,seed=73)
# --- stall / menu boards ---
add('m_noodle',1.6,.55,260,lightbox,1.1,items=[('ก๋วยเตี๋ยวคั่วไก่','kanitb',.5,.34,.9,.46)],items2=[('ธรรมดา 60 · พิเศษ 80','kanit',.5,.78,.8,.24)],bg0='#fff7e0',bg1='#ffefc4',ink='#c3130f',ink2='#1f3f7a',horiz=True,seed=41)
add('m_durian',1.6,.55,260,lightbox,1.1,items=[('ทุเรียนหมอนทอง','kanitb',.5,.36,.9,.46)],items2=[('หวาน มัน กรอบ · กก. 180','kanit',.5,.79,.8,.22)],bg0='#f7ee3a',bg1='#e9d820',ink='#1d6a2a',ink2='#a01010',horiz=True,seed=42)
add('m_pom',1.6,.55,260,lightbox,1.1,items=[('น้ำทับทิมคั้นสด','kanitb',.5,.36,.9,.46)],items2=[('石榴汁 ขวดละ 50','kanit',.5,.79,.5,.22)],bg0='#ffffff',bg1='#ffe9ee',ink='#c0103a',ink2='#7a0a26',horiz=True,seed=43)
S['m_pom']['k']['items2']=[('ขวดละ 50','kanit',.72,.79,.4,.22),('石榴汁','kai',.3,.79,.3,.26)]
add('m_satay',1.6,.55,260,lightbox,1.1,items=[('หมูสะเต๊ะ','kanitb',.38,.42,.6,.6)],items2=[('沙嗲','kai',.83,.42,.26,.5),('ไม้ละ 10 บาท','kanit',.38,.86,.5,.18)],bg0='#ff9a1f',bg1='#f07c0a',ink='#ffffff',ink2='#ffffff',horiz=True,seed=44)
add('m_chest',1.6,.55,260,lightbox,1.1,items=[('เกาลัดคั่ว','kanitb',.38,.42,.6,.56)],items2=[('炒栗子','dela',.83,.42,.28,.4),('ร้อนๆ','kanit',.38,.86,.4,.18)],bg0='#a8261a',bg1='#7f140e',ink='#ffe08a',horiz=True,seed=45)
add('m_buy',.9,1.5,230,lightbox,1.0,items=[('ราคาทองวันนี้','kanitb',.5,.10,.9,.12)],items2=[('รับซื้อ','kanit',.27,.29,.4,.10),('ขายออก','kanit',.73,.29,.4,.10),('32,150','kanitb',.27,.44,.42,.12),('32,250','kanitb',.73,.44,.42,.12),('31,560','kanitb',.27,.62,.42,.12),('32,750','kanitb',.73,.62,.42,.12),('ทองคำ 96.5%','kanit',.5,.84,.8,.10)],bg0='#7a0a0c',bg1='#5a0608',ink='#ffe25a',ink2='#ffd9a0',seed=46)
add('taxi',.62,.2,420,lightbox,1.2,items=[('TAXI','kanitb',.5,.5,.8,.7)],bg0='#fff0a0',bg1='#ffe060',ink='#2a1a00',horiz=True,seed=47)
add('tiger',.6,.12,700,neon,2.2,items=[],items2=[('NEON TIGER','kanitb',.5,.5,.80,.56)],face='#1a0a2a',letter='#ffe9f6',tube='#ff5fc8',rim='#38dcff',seed=48)
add('plate',.34,.17,560,None,0)
add('plate2',.34,.17,560,None,0)
def plate(size,a,b,bg,ink):
    W,H=size; im=np.ones((H,W,3),np.float32)*col(bg); m=A(text_mask(size,[(a,'kanit',.5,.40,.86,.52),(b,'kanitm',.5,.82,.7,.17)]))[...,None]; im=im*(1-m)+col(ink)*m
    r=A(border(size,4*SS,16*SS,3*SS))[...,None]; return im*(1-r)+col(ink)*r
def build(out):
    P=2048; pages=[np.zeros((P,P,3),np.float32)]; x=y=sh=0; pg=0; J={}
    for n in sorted(S,key=lambda n:-S[n]['h']*S[n]['ppm']):
        s=S[n]; w,h=round(s['w']*s['ppm']/4)*4,round(s['h']*s['ppm']/4)*4; size=(w*SS,h*SS)
        if s['fn'] is None: im=plate(size,'กข 888','กรุงเทพมหานคร','#f4d322' if n=='plate' else '#f2f2ee','#101010') if n=='plate' else plate(size,'ทฉ 4127','กรุงเทพมหานคร','#f4d322','#101010')
        else: im=s['fn'](size,**s['k'])
        hdr=cv2.resize(np.asarray(im,np.float32),(w,h),interpolation=cv2.INTER_AREA)
        # neon goes above 1: keep the hue by rolling off to white slowly
        mx=hdr.max(2,keepdims=True); hdr=np.where(mx>1,hdr/mx*.86+.14*np.clip(hdr,0,1),hdr)
        g=6
        if x+w+2*g>P: x=0; y+=sh; sh=0
        if y+h+2*g>P: pages.append(np.zeros((P,P,3),np.float32)); pg+=1; x=y=sh=0
        pages[pg][y:y+h+2*g,x:x+w+2*g]=cv2.copyMakeBorder(np.clip(hdr,0,1),g,g,g,g,cv2.BORDER_REPLICATE)
        J[n]=dict(page=pg,u0=(x+g+1)/P,v0=(y+g+1)/P,u1=(x+g+w-1)/P,v1=(y+g+h-1)/P,w=s['w'],h=s['h'],em=s['em']); x+=w+2*g; sh=max(sh,h+2*g)
    for i,p in enumerate(pages): Image.fromarray((np.clip(p,0,1)*255+.5).astype(np.uint8)).save(f'{out}/sign{i}.png')
    json.dump(J,open(out+'/signs.json','w')); print(len(pages),'pages',len(J))
if __name__=='__main__': build('/home/claude/scratch/opus/tex')
