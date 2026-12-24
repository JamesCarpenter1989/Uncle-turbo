"""The world's texture array. Each layer: name, metres per repeat. Tintable ones are normalised to a light grey."""
import sys,os,glob,json,numpy as np,cv2
from PIL import Image
D='/home/claude/scratch/opus/dl/'; T='/home/claude/scratch/opus/tex/'
# name: (source, metres, mode, roughness scale)
L=[('asphalt','asphalt_04',3.0,'asphalt',1),('paver','concrete_pavers_02',2.4,'grey',1),('floorpave','floor_pavement',2.0,'grey',1),('kerb','concrete_floor_worn_001',2.0,'tint',1),
('plaster','painted_plaster_wall',2.2,'tint',1),('plaster_dirty','worn_mossy_plasterwall',3.0,'tint',1),('concrete','dirty_concrete',2.6,'tint',1),('concrete2','concrete_wall_008',2.4,'tint',1),
('tile_small','rounded_square_tiled_wall',1.2,'tint',.8),('tile_long','long_white_tiles',1.6,'tint',.7),('shutter','painted_metal_shutter',1.7,'tint',.9),('shutter_rust','rusty_metal_shutter',1.7,'tint',.9),
('corrug','corrugated_iron',1.6,'tint',.9),('paint','rusty_metal_04',2.0,'paint',.8),('wood','dark_wood',1.2,'keep',.8),('panel','dark_paneled_wood',1.6,'keep',.7),
('granite','granite_tile',1.5,'keep',.55),('marble','marble_01',1.8,'keep',.5),('canvas','rough_linen',.5,'tint',1),('roof','clay_roof_tiles_02',1.5,'tint',.6),
('vinyl','fabric_leather_02',.6,'tint',.9),('sky1','Facade018B',18.,'emit',1),('sky2','Facade025B',22.,'emit',1),('sky3','Facade017',20.,'emit',1),('floor','interior_tiles',1.8,'keep',.5),
('denim','denim_fabric',.4,'tint',1),('jersey','cotton_jersey',.25,'tint',1),
('p_gold',None,2.0,'panel',.4),('p_herb',None,2.0,'panel',.6),('p_goods',None,2.0,'panel',.6),('window',None,2.0,'window',.3),('ornament',None,1.0,'orn',.6),('flat',None,1.0,'flat',1),('brushed',None,1.0,'brushed',1),('gloss',None,1.0,'gloss',1),
('p_tray',None,2.0,'panel',.4),('p_pharm',None,2.0,'panel',.5),('p_mart',None,2.0,'panel',.5)]
IDX={l[0]:i for i,l in enumerate(L)}; SIZE={l[0]:l[2] for l in L}
def src(n,k):
    c=glob.glob(f'{D}ph/*/{n}/1k/*{k}_1k.jpg')+glob.glob(f'{D}acg/*/{n}/1K-JPG/*_{k}.jpg'); return Image.open(c[0]) if c else None
def rgb(im,s=1024): return np.asarray(im.convert('RGB').resize((s,s),Image.LANCZOS),np.float32)/255
def gauss(a,s): return cv2.GaussianBlur(np.tile(a,(3,3,1)[:a.ndim]),(0,0),s)[a.shape[0]:2*a.shape[0],a.shape[1]:2*a.shape[1]]
def nfrom(h,k): # height -> packed normal
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; gy=(np.roll(h,1,0)-np.roll(h,-1,0))*k; l=np.sqrt(gx*gx+gy*gy+1); return np.stack([-gx/l*.5+.5,-gy/l*.5+.5],-1)
def window():
    """8 windows (4 x 2), each 0.5 x 1.0 of the 2 m tile: warm curtains, blinds, a bare room, dark glass"""
    a=np.zeros((1024,1024,3),np.float32); r=np.random.default_rng(3)
    for i in range(8):
        x0=(i%4)*256; y0=(i//4)*512; y=np.linspace(0,1,512)[:,None,None]; x=np.linspace(0,1,256)[None,:,None]
        fold=lambda f,p:(.62+.38*np.cos((x+.012*np.sin(y*7+p))*f*2*np.pi+p+np.sin(x*9+p))) 
        warm=np.array([1,.72,.40]); cool=np.array([.75,.92,1.]); 
        glow=np.exp(-((x-.5)**2*3+(y-.22)**2*3.2))
        if i==0: c=warm*fold(9,1)*(.28+.8*glow)
        if i==1: gap=1/(1+np.exp((abs(x-.5)-.13)*60)); c=np.array([.95,.35,.22])*fold(8,2)*(.2+.6*glow)*(1-gap)+warm*(.35+.65*(y<.5))*gap*glow*1.1
        if i==2: b=(np.sin(y*2*np.pi*26)*.5+.5); c=cool*(.30+.45*b)*(.35+.7*glow)
        if i==3: # a room: ceiling light, wardrobe, calendar
            c=np.array([.9,.86,.70])*(.25+.6*glow)*np.ones((512,256,1)); c=np.where((x>.62)&(y>.3),np.array([.28,.16,.09])*(.5+glow),c); c=np.where((abs(x-.3)<.09)&(abs(y-.42)<.09),np.array([.8,.25,.2]),c); c=np.where((abs(x-.5)<.28)&(abs(y-.07)<.012),1.25,c)
        if i==4: c=np.array([.035,.04,.055])*(1+fold(8,.5))+0*y
        if i==5: c=np.array([.05,.045,.05])*(.6+1.2*(1-y))+np.array([.05,.04,.03])*fold(10,3)*(x<.42)
        if i==6: c=np.array([.10,.07,.05])*fold(7,2)+0*y
        if i==7: c=np.array([.03,.035,.045])*(1.6-y)+0*x
        c=np.broadcast_to(c,(512,256,3)).copy(); e=np.minimum(np.minimum(x,1-x),np.minimum(y,1-y)*2); c*=np.clip(.35+e*9,0,1); a[y0:y0+512,x0:x0+256]=c
    return np.clip(a,0,1)
def ornament():
    from PIL import ImageDraw,ImageFont
    im=Image.new('L',(1024,1024),0); d=ImageDraw.Draw(im)
    def spiral(cx,cy,r,s,tn=2.2):
        p=[(cx+s*r*(1-t)*np.cos(t*tn*2*np.pi),cy+r*(1-t)*np.sin(t*tn*2*np.pi)) for t in np.linspace(0,.93,70)]; d.line(p,fill=255,width=15,joint='curve')
    for row in range(4):
        y=128+row*256; d.line([(0,y-118),(1024,y-118)],fill=200,width=9); d.line([(0,y+118),(1024,y+118)],fill=200,width=9)
        for k in range(4):
            x=128+k*256
            if (k+row)%2==0:
                f=ImageFont.truetype(D+'gf/ofl/yujiboku/YujiBoku-Regular.ttf',150); ch='福壽寶金'[(k//2+row)%4]; b=f.getbbox(ch); d.ellipse((x-100,y-100,x+100,y+100),outline=220,width=10); d.text((x-(b[0]+b[2])/2,y-(b[1]+b[3])/2),ch,font=f,fill=255)
            else:
                spiral(x-52,y-30,48,1); spiral(x+52,y-30,48,-1); spiral(x-60,y+58,34,1); spiral(x+60,y+58,34,-1); d.line([(x-128,y+95),(x-40,y+80),(x+40,y+98),(x+128,y+95)],fill=230,width=13)
    h=np.asarray(im,np.float32)/255; h=gauss(h,3)*.6+gauss(h,9)*.7
    g=np.clip(h,0,1)[...,None]; alb=np.array([.40,.035,.03])*(1-g)+np.array([1.,.70,.24])*g; cav=np.clip(1-(gauss(h,16)-h),.4,1.15)[...,None]
    return np.clip(alb*cav,0,1),np.dstack([nfrom(h,9),.75-.45*g[...,0]])
def build(only=None):
    os.makedirs(T+'w',exist_ok=True); R=np.random.default_rng(1)
    for i,(n,s,m,mode,rs) in enumerate(L):
        if only and n not in only: continue
        if mode in('asphalt','grey','tint','keep','emit','paint'):
            dif=src(s,'diff') or src(s,'Color'); a=rgb(dif)
            nr=rgb(src(s,'nor_gl') or src(s,'NormalGL')); arm=src(s,'arm'); 
            if arm: q=rgb(arm); ao,ro=q[...,0],q[...,1]
            else:
                rr=src(s,'Roughness') or src(s,'rough'); ro=rgb(rr)[...,0] if rr else np.full((1024,1024),.5); ao=np.ones_like(ro)
            if mode in('tint','grey','asphalt'):
                lin=a**2.2; g=lin.mean(2,keepdims=True); k={'tint':.15,'grey':.35,'asphalt':.12}[mode]; lin=g*(1-k)+lin*k; lin=lin/np.median(lin); 
                lin=lin**{'tint':.8,'grey':1,'asphalt':1.0}[mode]*{'tint':.70,'grey':.42,'asphalt':.30}[mode]; a=np.clip(lin,0,1)**(1/2.2)
            if mode=='paint': # smooth paint with chips: chips where the source is dark
                g=(a**2.2).mean(2); g=gauss(g,2); t=np.clip((g-np.quantile(g,.10))/(np.quantile(g,.22)-np.quantile(g,.10)),0,1)[...,None]; fine=.92+.08*gauss(R.random((1024,1024)).astype(np.float32),2)[...,None]*2
                a=(np.array([.13,.075,.045])*(1-t)+np.array([.70,.70,.70])*t*fine)**(1/2.2); ro=(.85*(1-t)+.42*t)[...,0]; nr=nr*.0+np.dstack([nfrom(gauss(t[...,0],1),1.2),ro])
            if mode=='emit': 
                em=src(s,'Emission'); a=np.clip(a*.35+(rgb(em) if em else 0),0,1)
            a=a*(.55+.45*ao[...,None]); ro=np.clip(ro*rs,.04,1); out=np.dstack([nr[...,:2],ro])
        elif mode=='panel':
            a=rgb(Image.open(T+n+'.png')); g=cv2.cvtColor(a.astype(np.float32),cv2.COLOR_RGB2GRAY); out=np.dstack([nfrom(gauss(g,1.2),1.3),np.full((1024,1024),.35)])
        elif mode=='window': a=window(); out=np.dstack([np.full((1024,1024,2),.5),np.full((1024,1024),.25)])
        elif mode=='orn': a,out=ornament(); a=a**(1/1.6)
        elif mode=='flat': n1=gauss(R.random((1024,1024)).astype(np.float32),1.5); n2=gauss(R.random((1024,1024)).astype(np.float32),40); n1=(n1-.5)/n1.std()*.02; n2=(n2-.5)/n2.std()*.03; a=np.clip(.84+n1+n2,0,1)[...,None]*np.ones(3); out=np.dstack([nfrom(n1,3),np.clip(.5+n2*3,0,1)])
        elif mode=='gloss': n1=gauss(R.random((1024,1024)).astype(np.float32),60); n1=(n1-.5)/n1.std(); a=np.clip(.90+n1*.008,0,1)[...,None]*np.ones(3); out=np.dstack([np.full((1024,1024,2),.5),np.clip(.5+n1*.02,0,1)])
        elif mode=='brushed':
            n1=cv2.resize(R.random((1024,16)).astype(np.float32),(1024,1024),interpolation=cv2.INTER_LINEAR); n1=(n1-.5); n2=gauss(R.random((1024,1024)).astype(np.float32),30); n2=(n2-.5)/n2.std(); a=np.clip(.82+n1*.08+n2*.012,0,1)[...,None]*np.array([1,.995,.98]); out=np.dstack([nfrom(n1,.25),np.clip(.34+n1*.12+n2*.03,.1,1)])
        Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'{T}w/{i:02d}_a.png'); Image.fromarray((np.clip(out,0,1)*255+.5).astype(np.uint8)).save(f'{T}w/{i:02d}_n.png')
    json.dump(dict(names=[l[0] for l in L],metres=[l[2] for l in L]),open(T+'world_layers.json','w'))
if __name__=='__main__':
    build(sys.argv[1:] or None)
    fs=sorted(glob.glob(T+'w/*_a.png')); S=Image.new('RGB',(9*200,(len(fs)*2+8)//9*200+200))
    for k,f in enumerate(fs): S.paste(Image.open(f).resize((196,196)),((k%9)*200,(k//9)*400)); S.paste(Image.open(f.replace('_a','_n')).resize((196,196)),((k%9)*200,(k//9)*400+198))
    S.save('/home/claude/scratch/opus/shots/layers.png')
