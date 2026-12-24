"""Somchai at the bars of the Neon Tiger: three poses (left lock, straight, right lock), tattoos, amulet."""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from people import *; import subprocess, json
from PIL import ImageDraw, ImageFont
PR=dict(name='Somchai',seed=7,gender=1,ageYears=51,muscle=.72,weight=.90,height=.42,proportions=.45,african=0,asian=1,caucasian=0,skin='middleage_asian_male',skinTint='#f3e2d4',eyes='darkbrown',eyebrows='eyebrow006',hair='none',facialHair='none',beardColor='#2a2522',tattoos=[],outfit='none',top='singlet',bottom='trousers',shoes='flipflops',
 accessories=['gold_chains','cuban_chain','watch_gold','gold_ring','aviators'],garmentStyles={'singlet':dict(pattern='rib',color='#f1efe8'),'trousers':dict(pattern='solid',color='#20232c')},detail='high',rig='game',restPose='A',animations=False,expression='neutral',faceShapes=False,
 modifiers={'stomach/stomach-pregnant':.38,'neck/neck-scale-horiz':.5,'neck/neck-double':.5,'head/head-fat':.5,'head/head-square':.35,'chin/chin-width':.4,'torso/torso-scale-horiz':.35,'cheek/cheek-volume':.3})
def export():
    json.dump(dict(kind='ara-character',version=1,params=PR),open(O+'somchai.json','w')); r=subprocess.run(['npx','ara3d','export','--params',O+'somchai.json','--out',O+'out','--formats','glb'],cwd='/home/claude/scratch/opus/npm',capture_output=True,text=True,env={**os.environ,'ARA3D_TELEMETRY':'0'}); print((r.stdout+r.stderr)[-200:])
def align(arm,b,d,mul=1.):
    pb=arm.pose.bones[b]; c=(pb.tail-pb.head).normalized() if not isinstance(b,tuple) else None; q=c.rotation_difference(Vector(d).normalized()); h=pb.matrix.translation.copy(); pb.matrix=Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@pb.matrix; bpy.context.view_layer.update()
def ik(arm,up,lo,end,T,pole):
    S=arm.pose.bones[up].head.copy(); E=arm.pose.bones[lo].head.copy(); W=arm.pose.bones[end].head.copy(); T=Vector(T); a=(E-S).length; b=(W-E).length; d=min((T-S).length,(a+b)*.998); n=(T-S).normalized(); x=(a*a-b*b+d*d)/(2*d); h=math.sqrt(max(0,a*a-x*x)); p=Vector(pole); p=(p-n*p.dot(n)).normalized(); K=S+n*x+p*h
    def go(bn,frm,to,cur):
        pb=arm.pose.bones[bn]; q=(cur-frm).normalized().rotation_difference((to-frm).normalized()); pb.matrix=Matrix.Translation(frm)@q.to_matrix().to_4x4()@Matrix.Translation(-frm)@pb.matrix; bpy.context.view_layer.update()
    go(up,S,K,arm.pose.bones[lo].head.copy()); E=arm.pose.bones[lo].head.copy(); go(lo,E,T,arm.pose.bones[end].head.copy())
def twist(arm,b,axis,cur,want):
    axis=axis.normalized(); c=(cur-axis*cur.dot(axis)).normalized(); w=(want-axis*want.dot(axis)).normalized(); an=c.angle(w); 
    if c.cross(w).dot(axis)<0: an=-an
    pb=arm.pose.bones[b]; h=pb.matrix.translation.copy(); pb.matrix=Matrix.Translation(h)@Matrix.Rotation(an,4,axis)@Matrix.Translation(-h)@pb.matrix; bpy.context.view_layer.update()
# the tuk-tuk's frame has y forward; he faces -y, so he is turned round: (x,y) -> (-x,-y)
turn=lambda p:Vector((-p[0],-p[1],p[2]))
AX=Vector((0,-.24,1)).normalized(); PV=Vector((0,1.30,.70))
def grip(side,steer): # side +1 = his left hand; his left is the tuk-tuk's -x
    p=Vector((-side*.345,.832,1.066)); return PV+Matrix.Rotation(steer,3,AX)@(p-PV)
def drive(arm,steer):
    for pb in arm.pose.bones: pb.matrix_basis=Matrix()
    bpy.context.view_layer.update(); hips=arm.pose.bones['Hips']; tgt=Vector((0,-.30,.755)); hips.matrix=Matrix.Translation(tgt-hips.head)@hips.matrix; bpy.context.view_layer.update()
    rot(arm,'Hips',X,-6); rot(arm,'Spine',X,7); rot(arm,'Spine1',X,9); rot(arm,'Spine2',X,6); rot(arm,'Neck',X,-6); rot(arm,'Head',X,-7); k=steer/.42
    rot(arm,'Spine1',Y,3*k); rot(arm,'Spine2',Z,-5*k); rot(arm,'Neck',Z,14*k); rot(arm,'Head',Z,9*k); rot(arm,'Head',Y,-3*k)
    L(arm,'Shoulder',Y,-4)
    for s,n in((1,'Left'),(-1,'Right')):
        g=turn(grip(s,steer)); R=Matrix.Rotation(steer,3,AX); bar=turn(R@Vector((-s*.9,-.40,-.05))).normalized() # along the grip, outwards
        wr=g+Vector((0,.085,.035)); ik(arm,n+'Arm',n+'ForeArm',n+'Hand',wr,Vector((s*.42,.22,-1.)))
        # the hand lies over the grip: fingers forward and a little down, knuckle line along the bar, palm down
        fwd=bar.cross(Vector((0,0,1)))*(1 if s>0 else -1); fwd=(fwd if fwd.y<0 else -fwd).normalized(); align_hand(arm,n,(fwd+Vector((0,0,-.30))).normalized(),-bar if False else bar)
        for f in('Index','Middle','Ring','Pinky'):
            for j,c in((1,58),(2,72),(3,40)):
                b=f'{n}Hand{f}{j}'; pb=arm.pose.bones[b]; d=(pb.tail-pb.head).normalized(); ax=d.cross(Vector((0,0,-1))) if j==1 else last; ax=ax.normalized(); last=ax; rot(arm,b,ax,c)
        for j,c in((2,25),(3,30)): b=f'{n}HandThumb{j}'; pb=arm.pose.bones[b]; d=(pb.tail-pb.head).normalized(); ax=d.cross((g-pb.head).normalized()); rot(arm,b,ax.normalized(),c) if ax.length>1e-3 else 0
        f=turn((-s*.20,.80,.445)); ik(arm,n+'UpLeg',n+'Leg',n+'Foot',f,Vector((s*.35,-.6,.9))); pb=arm.pose.bones[n+'Foot']; align(arm,n+'Foot',Vector((s*.18,-1,-.42)))
def align_hand(arm,n,d,bar):
    m=arm.pose.bones[n+'HandMiddle1'].head; h=arm.pose.bones[n+'Hand'].head.copy(); c=(m-h).normalized(); q=c.rotation_difference(d); pb=arm.pose.bones[n+'Hand']; pb.matrix=Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@pb.matrix; bpy.context.view_layer.update()
    k=arm.pose.bones[n+'HandPinky1'].head-arm.pose.bones[n+'HandIndex1'].head; twist(arm,n+'Hand',d,k,bar)
def yantra(kind,W,H):
    """line-work in the manner of sak yant: stepped spires, spirals, rings, rows of invented script"""
    im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im); w=max(3,W//170); r=np.random.default_rng(5)
    def spiral(x,y,s,q=1,t0=0): d.line([(x+q*s*(1-t)*math.cos(t*9+t0),y+s*(1-t)*math.sin(t*9+t0)) for t in np.linspace(0,.9,44)],fill=255,width=w)
    def script(x0,x1,y,h): 
        x=x0
        while x<x1-h*.5:
            k=r.integers(0,5); s=h*.34
            if k==0: spiral(x+s,y,s)
            elif k==1: d.arc((x,y-s,x+2*s,y+s),200,520,fill=255,width=w); d.line([(x+s,y-s),(x+s,y-1.9*s),(x+1.7*s,y-1.6*s)],fill=255,width=w)
            elif k==2: d.line([(x,y+s),(x,y-s),(x+s,y),(x+2*s,y-s),(x+2*s,y+s)],fill=255,width=w,joint='curve')
            elif k==3: d.ellipse((x,y-s*.6,x+s*1.2,y+s*.6),outline=255,width=w); d.line([(x+s*1.2,y),(x+1.9*s,y+1.2*s)],fill=255,width=w)
            else: d.line([(x,y),(x+s*.7,y-s),(x+s*1.2,y+s*.8),(x+2*s,y-s*.4)],fill=255,width=w,joint='curve')
            x+=h*.86
    if kind=='back':
        cx=W/2
        for i in range(9): # nine spires, the middle one tallest
            k=abs(i-4); x=cx+(i-4)*W*.088; top=H*(.05+.05*k); y=top; s=W*.007
            spiral(x,top-6,W*.012); 
            for j in range(7): s=W*(.010+.0052*j); y0=top+H*(.012+.021*j); d.ellipse((x-s,y0-s*.42,x+s,y0+s*.62),outline=255,width=w)
            d.line([(x-W*.04,H*.36),(x-W*.030,top+H*.16),(x,top+H*.02),(x+W*.030,top+H*.16),(x+W*.04,H*.36)],fill=255,width=w)
        d.rectangle((cx-W*.41,H*.36,cx+W*.41,H*.60),outline=255,width=w+2); n=9
        for i in range(1,n): x=cx-W*.41+W*.82*i/n; d.line([(x,H*.36),(x,H*.60)],fill=255,width=w)
        for j in range(1,4): y=H*(.36+.06*j); d.line([(cx-W*.41,y),(cx+W*.41,y)],fill=255,width=w)
        for i in range(n):
            for j in range(4): x=cx-W*.41+W*.82*(i+.5)/n; y=H*(.39+.06*j); (spiral(x,y,W*.022,1 if (i+j)%2 else -1) if r.random()<.6 else script(x-W*.03,x+W*.035,y,W*.05))
        for j in range(4): script(cx-W*(.38-.05*j),cx+W*(.40-.05*j),H*(.645+.062*j),H*.05)
        for s in(-1,1): 
            for q in range(4): spiral(cx+s*W*(.45-.01*q),H*(.40+.05*q),W*.03,s)
            c=(cx+s*W*.33,H*.93); [d.ellipse((c[0]-t,c[1]-t,c[0]+t,c[1]+t),outline=255,width=w) for t in(W*.05,W*.036,W*.014)]
        c=(cx,H*.94); [d.regular_polygon((c[0],c[1],t),8,rotation=a,outline=255) for t in(W*.07,W*.066,W*.05,W*.046) for a in(0,22.5)]
    else: # a sleeve band, wraps in x
        y=0; row=0
        while y<H:
            h=H*[.075,.11,.075,.14,.075,.10][row%6]; k=row%6
            d.line([(0,y),(W,y)],fill=255,width=w); d.line([(0,y+w*2.4),(W,y+w*2.4)],fill=255,width=max(2,w//2))
            if k in(0,2,4): script(W*.01,W,y+h*.55,h*.8)
            elif k==1: n=12; [d.polygon([(W*i/n,y+h*.95),(W*(i+.5)/n,y+h*.12),(W*(i+1)/n,y+h*.95)],outline=255) for i in range(n)]; [spiral(W*(i+.5)/n,y+h*.66,h*.18) for i in range(n)]
            elif k==3: n=7; [([d.ellipse((W*(i+.5)/n-t,y+h*.55-t,W*(i+.5)/n+t,y+h*.55+t),outline=255,width=w) for t in(h*.42,h*.33,h*.12)],[d.line([(W*(i+.5)/n+h*.13*math.cos(a),y+h*.55+h*.13*math.sin(a)),(W*(i+.5)/n+h*.33*math.cos(a),y+h*.55+h*.33*math.sin(a))],fill=255,width=w) for a in np.linspace(0,6.28,9)[:-1]]) for i in range(n)]
            else: n=16; [spiral(W*(i+.5)/n,y+h*.55,h*.36,1 if i%2 else -1) for i in range(n)]
            y+=h; row+=1
    return np.asarray(im.filter(ImageFilter_blur(1.1)),np.float32)/255
def ImageFilter_blur(r):
    from PIL import ImageFilter; return ImageFilter.GaussianBlur(r)
def main():
    export(); arm,ms=load('Somchai'); arm.animation_data_clear(); bpy.context.view_layer.update(); rest=snapshot(ms); J={b.name:np.array((arm.matrix_world@b.matrix).translation) for b in arm.pose.bones}; print({k:np.round(v,2).tolist() for k,v in J.items() if k in('Head','Neck','LeftArm','LeftForeArm','LeftHand','Spine2','Hips')})
    drive(arm,.42); PL=snapshot(ms); drive(arm,-.42); PR_=snapshot(ms); drive(arm,0); 
    b=realise(ms,hook=lambda b:[attach(b,n,p) for n,p in(('rest',rest),('pl',PL),('pr',PR_))]); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o is not b]; rk=matprops(b); print([m.name for m in b.data.materials]); hz=1e9
    co=np.array([v.co for v in b.data.vertices]); headz=co[:,2].max()-.30
    # spare the face and hands when thinning; the chains lose most
    thin(b,64000,headz)
    imp=lambda m:(1.5 if 'Skin' in m else .8 if 'inglet' in m else .4 if 'rouser' in m else 1)
    atlas(b,'somchai',2048,headz,imp); q=arrays(b,rk)
    import people2 as P2; mt=P2.bakepass(b,'mat','mat',2048); ao=np.clip(P2.bakepass(b,'ao','ao',2048)[...,0],0,1)
    A0=np.asarray(Image.open(T+'h/somchai_a.png')).copy(); mid=np.round(mt[...,0]*64).astype(int); isk=(mt[...,1]>.5)&np.isin(mid,[i for i,m in enumerate(q['mats']) if m.startswith('Skin') and 'detail' not in m]); rg=A0[...,:3].astype(np.float32)/255; L_=P2.lab(rg); me_=np.median(L_[isk],0); Lt=np.array([64,9.5,17.5],np.float32)+(L_-me_)*np.array([1.1,.85,.62]); Lt[...,0]=np.maximum(Lt[...,0],47+.12*Lt[...,0]); L_=np.where(isk[...,None],Lt,L_); bl=cv2.GaussianBlur(L_[...,0],(0,0),2.); L_[...,0]=np.where(isk,L_[...,0]+(L_[...,0]-bl)*.8,L_[...,0]); rg=P2.unlab(L_); gold_=np.isin(mid,[i for i,m in enumerate(q['mats']) if any(t in m.lower() for t in('chain','gold','ring','watch','lens','frame','link'))]); aq=cv2.GaussianBlur(ao,(0,0),1.); k_=np.where(mt[...,1]>.5,np.where(isk,np.clip(.72+.30*aq,0,1),np.where(gold_,1.,.5+.5*aq)),1.)[...,None]; A0[...,:3]=(np.clip(rg*np.where(isk[...,None],np.concatenate([k_**.8,k_,k_**1.05],-1),k_),0,1)*255+.5).astype(np.uint8); Image.fromarray(A0).save(T+'h/somchai_a.png') 
    for n,k in(('rest','rest'),('pl','PL'),('pr','PR')): q[k]=fetchattr(b,n)[q['vi']]
    # ---- ink: where is every texel on the resting body?
    S=2048; A=np.asarray(Image.open(T+'h/somchai_a.png')).copy(); pos=np.zeros((S,S,3),np.float32); hit=np.zeros((S,S),bool); skin=[i for i,m in enumerate(q['mats']) if m.startswith('Skin') and 'detail' not in m]
    fs=q['F'][np.isin(q['mat'][q['F'][:,0]],skin)]; uv=q['UV']*S
    for f in fs:
        a,b_,c=uv[f]; x0,y0=np.floor(np.minimum(np.minimum(a,b_),c)-1).astype(int); x1,y1=np.ceil(np.maximum(np.maximum(a,b_),c)+1).astype(int); x0=max(x0,0);y0=max(y0,0);x1=min(x1,S);y1=min(y1,S)
        if x1<=x0 or y1<=y0: continue
        X_,Y_=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); den=(b_[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b_[1]-a[1])
        if abs(den)<1e-9: continue
        w1=((X_-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y_-a[1]))/den; w2=((b_[0]-a[0])*(Y_-a[1])-(X_-a[0])*(b_[1]-a[1]))/den; m=(w1>-.15)&(w2>-.15)&(w1+w2<1.15); p=q['rest'][f]; r=p[0]*(1-w1-w2)[...,None]+p[1]*w1[...,None]+p[2]*w2[...,None]; pos[y0:y1,x0:x1][m]=r[m]; hit[y0:y1,x0:x1]|=m
    ink=np.zeros((S,S),np.float32); smp=lambda im,u,v:cv2.remap(im,(u*(im.shape[1]-1)).astype(np.float32),(v*(im.shape[0]-1)).astype(np.float32),cv2.INTER_LINEAR,borderValue=0)
    bk=yantra('back',1100,1300); nz=J['Neck'][2]; w=.40; h=.47; u=(-pos[...,0]+w/2)/w; v=(nz+.045-pos[...,2])/h; yb=pos[...,1]>J['Spine2'][1]+.02; m=hit&yb&(u>0)&(u<1)&(v>0)&(v<1); ink=np.maximum(ink,np.where(m,smp(bk,np.clip(u,0,1),np.clip(v,0,1)),0))
    sl=yantra('sleeve',1300,1500)
    for s,sg in(('Left',1),('Right',-1)):
        A0,A1,A2=J[s+'Arm'],J[s+'ForeArm'],J[s+'Hand']; L0=np.linalg.norm(A1-A0)+np.linalg.norm(A2-A1); d=(A2-A0)/np.linalg.norm(A2-A0); t=((pos-A0)@d)/np.linalg.norm(A2-A0); ax=A0+(A2-A0)*np.clip(t,0,1)[...,None]; r=pos-ax; e1=np.array([0,1.,0]); e2=np.cross(d,e1); ang=np.arctan2(r@e2,r@e1)/(2*np.pi)+.5
        m=hit&(pos[...,0]*sg>.17)&(t>-.02)&(t<.93); lim=.93 if s=='Left' else .52; val=np.where(m&(t<lim),smp(sl,np.clip(ang,0,1),np.clip((t+.02)/.97,0,1)),0); fade=np.clip((t+.02)/.03,0,1)*np.clip((lim-t)/.012,0,1); ink=np.maximum(ink,val*fade)
    ink=np.clip(ink*1.15,0,1)*.80; rgb=A[...,:3].astype(np.float32)/255; col=np.array([.075,.105,.115]); rgb=rgb*(1-ink[...,None])+(col*.75+rgb*.18)*ink[...,None]
    # a shaved scalp: a cool shadow of stubble over the skull, and a warmer, tanned skin with some variation
    J_=J['Head']; zz=pos[...,2]; top=np.clip((zz-(J_[2]+.105))/.05,0,1)*np.clip((pos[...,1]-(J_[1]-.095))/.05,0,1); bkh=np.clip((pos[...,1]-(J_[1]+.01))/.03,0,1)*np.clip((zz-(J_[2]+.035))/.04,0,1); sc=np.maximum(top,bkh)*hit; rr=np.random.default_rng(2).random((S,S)).astype(np.float32); st=cv2.GaussianBlur(rr,(0,0),.8); st=np.clip((st-.5)*5+.55,0,1); k=(sc*(.22+.30*st))[...,None]; rgb=rgb*(1-k)+np.array([.17,.15,.15])*k
    jaw=hit*np.clip((J_[2]+.030-zz)/.022,0,1)*np.clip((zz-(J_[2]-.085))/.03,0,1)*np.clip((J_[1]+.005-pos[...,1])/.03,0,1); k=(jaw*(.09+.10*st))[...,None]; rgb=rgb*(1-k)+np.array([.16,.14,.14])*k
    sk=np.where(hit,1,0).astype(np.float32); mott=cv2.GaussianBlur(np.random.default_rng(3).random((S//8,S//8)).astype(np.float32),(0,0),3); mott=cv2.resize((mott-.5)/mott.std(),(S,S)); sk=sk[...,None]; rgb=rgb*(1-sk)+np.clip(rgb*np.array([.97,.955,.94])*(1+.035*mott[...,None]),0,1)*sk
    # the vest: fine ribs that follow the body, and soft folds that gather at the waist and under the arms
    vs=[i for i,m in enumerate(q['mats']) if m.startswith('Singlet rib')]; vh=np.zeros((S,S),bool); vp=np.zeros((S,S,3),np.float32)
    for f in q['F'][np.isin(q['mat'][q['F'][:,0]],vs)]:
        a,b_,c=uv[f]; x0,y0=np.maximum(np.floor(np.minimum(np.minimum(a,b_),c)-2).astype(int),0); x1,y1=np.minimum(np.ceil(np.maximum(np.maximum(a,b_),c)+2).astype(int),S); X_,Y_=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); den=(b_[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b_[1]-a[1])
        if x1<=x0 or y1<=y0 or abs(den)<1e-9: continue
        w1=((X_-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y_-a[1]))/den; w2=((b_[0]-a[0])*(Y_-a[1])-(X_-a[0])*(b_[1]-a[1]))/den; m=(w1>-.3)&(w2>-.3)&(w1+w2<1.3); p=q['rest'][f]; r=p[0]*(1-w1-w2)[...,None]+p[1]*w1[...,None]+p[2]*w2[...,None]; vp[y0:y1,x0:x1][m]=r[m]; vh[y0:y1,x0:x1]|=m
    ang=np.arctan2(vp[...,0],vp[...,1]-.01); z=vp[...,2]; rib=.5+.5*np.cos(ang*150); zw=J['Hips'][2]; low=np.clip((zw+.30-z)/.28,0,1); g1=np.sin(z*95+ang*5+2.2*np.sin(ang*4+z*9)+1.4*np.sin(ang*9)); g2=np.sin(z*41-ang*7+1.7*np.sin(ang*3.1-z*17)); fold=np.clip(g1,0,1)**2*(.15+.85*low)*(.5+.5*np.sin(ang*3+z*11))+.6*np.clip(g2,0,1)**3*(.35+.65*low)
    side=np.abs(np.sin(ang)); fold=fold*(.45+.55*side); H=(rib*.00035+fold*.0042)*vh; Hs=cv2.GaussianBlur(H.astype(np.float32),(0,0),.8); px=.00062; gx=cv2.Sobel(Hs,cv2.CV_32F,1,0,ksize=3)/8/px; gy=cv2.Sobel(Hs,cv2.CV_32F,0,1,ksize=3)/8/px; edge=cv2.erode(vh.astype(np.uint8),np.ones((5,5),np.uint8))>0
    N_=np.asarray(Image.open(T+'h/somchai_n.png')).copy(); nn=np.stack([-gx,gy],-1); nn/=np.sqrt(1+(nn**2).sum(-1,keepdims=True)); N_[edge,:2]=np.clip(nn[edge]*.5*255+127.5,0,255).astype(np.uint8); Image.fromarray(N_).save(T+'h/somchai_n.png')
    sh=np.clip(.93+.07*rib-.16*np.clip(cv2.GaussianBlur(fold.astype(np.float32),(0,0),9)-fold,-.5,1),.6,1.05)[...,None]; vk=vh[...,None]; rgb=np.where(vk,np.clip(np.array([.90,.905,.90])*sh,0,1),rgb)
    A[...,:3]=(np.clip(rgb,0,1)*255+.5).astype(np.uint8); Image.fromarray(A).save(T+'h/somchai_a.png')
    q['name']='somchai'; 
    for k in('P','PL','PR'): q[k]=q[k]*np.array([-1,-1,1.])   # turn him round to face +y
    q['N']=q['N']*np.array([-1,-1,1.]); pickle.dump(q,open(O+'somchai.pkl','wb')); print('somchai',len(q['P']),len(q['F']))
if __name__=='__main__': main()
