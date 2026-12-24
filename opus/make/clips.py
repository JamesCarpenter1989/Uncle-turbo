"""Movement for the people on the page: every clip is kept as how far each bone has turned from the rest pose (so all bodies can share it).
Clips written by the ara3d authors are sampled; the walk, meals, cooking, the leap for your life and the fist are this page's own.  -> people/clips.pkl"""
import sys; sys.path.insert(0,'/home/claude/scratch/opus/build')
from people import *; from people2 import DROP; from scipy.interpolate import CubicSpline
REF='/home/claude/scratch/opus/rigs/talk_m.glb'; FPS=12
arm,ms=load('ref',REF); acts={a.name:a for a in bpy.data.actions}; names=[b.name for b in arm.data.bones if not DROP(b.name)]; Mw=arm.matrix_world.copy(); REST={n:(Mw@arm.data.bones[n].matrix_local).to_3x3().normalized() for n in names}; H0=(Mw@arm.data.bones['Hips'].head_local); HIPZ=H0.z
def grab():
    q=[]
    for n in names: q.append(((Mw@arm.pose.bones[n].matrix).to_3x3().normalized()@REST[n].transposed()).to_quaternion())
    h=((Mw@arm.pose.bones['Hips'].matrix).translation-H0)/HIPZ; return [[k.w,k.x,k.z,-k.y] for k in q],[h.x,h.z,-h.y]
def foot(): return min((Mw@arm.pose.bones[s+b].matrix).translation.z-((Mw@arm.data.bones[s+b].head_local).z) for s in('Left','Right') for b in('Foot','ToeBase'))
CL={}
def store(name,fr,loop,dur,**k):
    q=np.array([f[0] for f in fr]); 
    for i in range(1,len(q)): s=(q[i]*q[i-1]).sum(-1,keepdims=True)<0; q[i]=np.where(s,-q[i],q[i])
    CL[name]=dict(q=q,h=np.array([f[1] for f in fr]),loop=loop,dur=dur,**k); print(name,q.shape,round(dur,2),k,flush=True)
sc=bpy.context.scene; fps=sc.render.fps
def sampled(out,act,loop,rate=FPS,a=0,b=None):
    arm.animation_data_create(); arm.animation_data.action=acts[act]
    try: arm.animation_data.action_slot=acts[act].slots[0]
    except Exception: pass
    f0,f1=acts[act].frame_range; f0,f1=f0+a*fps,(f0+b*fps if b else f1); n=max(2,round((f1-f0)/fps*rate)); fr=[]
    for i in range(n if loop else n+1): f=f0+(f1-f0)*i/n; sc.frame_set(int(f),subframe=f-int(f)); fr.append(grab())
    store(out,fr,loop,(f1-f0)/fps); arm.animation_data_clear()
def made(out,fn,n,dur,loop=True,ground=True,**k):
    fr=[]; z=[]
    for i in range(n if loop else n+1):
        for pb in arm.pose.bones: pb.matrix_basis=Matrix()
        bpy.context.view_layer.update(); fn(i/n); g=grab(); 
        if ground: g[1][1]-=foot()/HIPZ
        fr.append(g)
        if 'stride' in k: z.append([(Mw@arm.pose.bones[s+'Foot'].matrix).translation.y for s in('Left','Right')])
    if 'stride' in k: k['stride']=float(np.ptp(np.array(z)[:,0])*2/HIPZ)
    store(out,fr,loop,dur,**k)
per=lambda t,v:CubicSpline(np.array(t+[1.]),np.array(v+[v[0]]),bc_type='periodic')
HIP=per([0,.12,.35,.53,.66,.85],[26,23,2,-11,8,29]); KNE=per([0,.13,.40,.58,.72,.90],[4,17,5,34,61,16]); ANK=per([0,.08,.30,.46,.62,.80],[1,-6,5,9,-19,0]); sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
def walk(t,arms=1.,lean=2.):
    a=2*math.pi*t; rot(arm,'Hips',Z,5.5*math.cos(a)); rot(arm,'Hips',Y,2.6*math.sin(a+.35)); rot(arm,'Hips',X,2)
    for s,o in(('Left',0),('Right',.5)):
        u=(t+o)%1; g=1 if s=='Left' else -1; rot(arm,s+'UpLeg',Z,-5.5*math.cos(a)); rot(arm,s+'UpLeg',Y,-2.6*math.sin(a+.35)); rot(arm,s+'UpLeg',X,-HIP(u)-1); rot(arm,s+'Leg',X,KNE(u)); rot(arm,s+'Foot',X,-ANK(u)-1); rot(arm,s+'ToeBase',X,-24*math.exp(-((u-.56)/.07)**2)); b=2*math.pi*(u+.5)
        rot(arm,s+'Arm',Y,38*g); rot(arm,s+'Arm',X,(-20*math.cos(b)-1)*arms); rot(arm,s+'ForeArm',X,27-20*max(0,math.cos(b))*arms); rot(arm,s+'ForeArm',Y,-4*g); rot(arm,s+'Shoulder',Z,-2*math.cos(b)*arms)
    rot(arm,'Spine',Y,-2.2*math.sin(a+.35)); rot(arm,'Spine1',Z,-9.5*math.cos(a)); rot(arm,'Spine',X,lean); rot(arm,'Spine2',Y,-1.4*math.sin(a+.35)); rot(arm,'Neck',Z,4*math.cos(a)); rot(arm,'Head',X,1.2*math.sin(2*a+.5)-1); fingers(arm,'Left',22); fingers(arm,'Right',22)
def seated(): L(arm,'UpLeg',X,-84); L(arm,'Leg',X,84); L(arm,'UpLeg',Z,-3)
def sit(t):
    a=2*math.pi*t; seated(); rot(arm,'Spine',X,8+1.6*math.sin(a)); rot(arm,'Spine1',X,5); rot(arm,'Spine1',Z,5*math.sin(a)); rot(arm,'Spine2',Z,3*math.sin(a+.6)); rot(arm,'Neck',Z,8*math.sin(a-.4)); rot(arm,'Head',Z,14*math.sin(a-.3)); rot(arm,'Head',X,5+3*math.sin(2*a)+2.5*math.sin(5*a)*max(0,math.sin(a))); L(arm,'Arm',Y,36); L(arm,'Arm',X,-4); L(arm,'ForeArm',X,-44); L(arm,'ForeArm',Z,-16); k=max(0,math.sin(a))**.7
    rot(arm,'RightArm',X,-14*k); rot(arm,'RightForeArm',X,-26*k-9*k*math.sin(6*a)); rot(arm,'RightForeArm',Z,-14*k*math.sin(4*a)); fingers(arm,'Left',30); fingers(arm,'Right',30-14*k)
def eat(t): # two mouthfuls: the hand goes down to the bowl, up to the mouth, waits while he chews
    u=(t*2)%1; k=sm(.18,.42,u)*(1-sm(.60,.86,u)); a=2*math.pi*t; seated(); rot(arm,'Spine',X,10+5*(1-k)*.6); rot(arm,'Spine1',X,8); rot(arm,'Spine2',Z,2*math.sin(a)); rot(arm,'Head',X,14-9*k+(1.5*math.sin(16*math.pi*u) if u>.6 else 0)); rot(arm,'Head',Z,6*math.sin(a)); L(arm,'Arm',Y,36); rot(arm,'LeftArm',X,-12); rot(arm,'LeftForeArm',X,-58); rot(arm,'LeftForeArm',Z,-26)
    rot(arm,'RightArm',X,-20-14*k); rot(arm,'RightArm',Y,-10*k); rot(arm,'RightForeArm',X,-58-62*k); rot(arm,'RightForeArm',Z,24+4*k); rot(arm,'RightHand',Z,12*k); fingers(arm,'Left',30); fingers(arm,'Right',46)
def cook(t):
    a=2*math.pi*t; st=2*math.pi*(t*4); rot(arm,'Hips',Y,1.8*math.sin(a)); L(arm,'UpLeg',Y,-1.8*math.sin(a),False); rot(arm,'RightUpLeg',Y,-1.8*math.sin(a)); L(arm,'Arm',Y,34); L(arm,'Arm',X,-8); L(arm,'ForeArm',X,-50); L(arm,'ForeArm',Z,-14); rot(arm,'Spine',X,9+1.5*math.sin(a)); rot(arm,'Spine1',Z,4*math.sin(a)); rot(arm,'Head',X,16+3*math.sin(a*2)); rot(arm,'Head',Z,10*max(0,math.sin(a-1))**2); rot(arm,'RightArm',X,-7*math.sin(st)); rot(arm,'RightForeArm',X,-10+7*math.cos(st)); rot(arm,'RightForeArm',Z,9*math.sin(st)); rot(arm,'LeftForeArm',X,-5*math.sin(a*2)); fingers(arm,'Left',45); fingers(arm,'Right',52)
def clerk(t):
    a=2*math.pi*t; rot(arm,'Hips',Y,1.5*math.sin(a)); rot(arm,'LeftUpLeg',Y,-1.5*math.sin(a)); rot(arm,'RightUpLeg',Y,-1.5*math.sin(a)); L(arm,'Arm',Y,36); L(arm,'Arm',X,-12); L(arm,'ForeArm',X,-62); L(arm,'ForeArm',Z,-38); k=max(0,math.sin(a))**.6; rot(arm,'RightForeArm',X,12*k*math.sin(a*3)); rot(arm,'RightForeArm',Z,-20*k); rot(arm,'Spine1',Z,-4*k); rot(arm,'Head',X,6-9*max(0,math.sin(a+2.6))); rot(arm,'Head',Z,12*math.sin(a+.7)); fingers(arm,'Left',22); fingers(arm,'Right',26)
def leap(t): # crouch, fling, tuck, land, wobble
    cr=sm(0,.10,t)*(1-sm(.13,.22,t))+.95*sm(.60,.68,t)*(1-sm(.74,.95,t)); air=sm(.13,.24,t)*(1-sm(.56,.66,t)); wob=sm(.64,.72,t)*(1-sm(.86,1.,t)); a=t*2*math.pi*5
    rot(arm,'Hips',X,14*cr-6*air)
    for s,g in(('Left',1),('Right',-1)):
        rot(arm,s+'UpLeg',X,-58*cr-(78 if g>0 else 52)*air-14*cr); rot(arm,s+'UpLeg',Y,(-9*cr-16*air)*g); rot(arm,s+'Leg',X,88*cr+(95 if g>0 else 70)*air); rot(arm,s+'Foot',X,-26*cr+22*air); rot(arm,s+'Arm',Y,(34-128*air-60*wob)*g); rot(arm,s+'Arm',X,38*cr*(1-sm(.5,.6,t))-20*air-26*wob*math.sin(a+g)); rot(arm,s+'ForeArm',X,24-14*air); rot(arm,s+'ForeArm',Z,-20*air*g*math.sin(a*1.3))
    rot(arm,'Spine',X,26*cr-12*air); rot(arm,'Spine1',X,8*cr-8*air); rot(arm,'Spine2',Y,8*wob*math.sin(a)); rot(arm,'Head',X,-22*cr-10*air); fingers(arm,'Left',14-10*air); fingers(arm,'Right',14-10*air)
def fist(t):
    a=2*math.pi*t; rot(arm,'Spine',X,7); rot(arm,'Spine1',Z,-12+3*math.sin(2*a)); rot(arm,'LeftArm',Y,22); rot(arm,'LeftArm',X,22); rot(arm,'LeftForeArm',X,-34); rot(arm,'LeftForeArm',Z,-62); rot(arm,'RightArm',Y,18); rot(arm,'RightArm',X,-74+6*math.sin(4*a)); rot(arm,'RightForeArm',X,-62+17*math.sin(4*a)); rot(arm,'Head',X,-5+5*math.sin(4*a)); rot(arm,'Head',Z,7*math.sin(a)); fingers(arm,'Right',78); fingers(arm,'Left',30); rot(arm,'LeftUpLeg',Y,-5); rot(arm,'RightUpLeg',Y,5)
def stand(t): a=2*math.pi*t; rot(arm,'Hips',Y,1.6*math.sin(a)); rot(arm,'LeftUpLeg',Y,-1.6*math.sin(a)-3); rot(arm,'RightUpLeg',Y,-1.6*math.sin(a)+3); L(arm,'Arm',Y,36); L(arm,'ForeArm',X,27); rot(arm,'Spine',Y,-1.6*math.sin(a)); rot(arm,'Head',Z,9*math.sin(a+.8)); fingers(arm,'Left',20); fingers(arm,'Right',20)
if __name__=='__main__':
    for o,a,l,r in(('talk','Talk',True,8),('gest','Talk with gestures',True,10),('phone','Phone call',True,8),('text','Texting',True,8),('photo','Take a picture',True,8),('look','Look around',True,8),('laugh','Laugh hard',True,10),('lean','Lean on wall',True,8),('stumble','Stumble and recover',False,14),('dodgeL','Side dodge left',False,14),('dodgeR','Side dodge right',False,14),('ride','Ride motorcycle',True,6)): sampled(o,a,l,r)
    made('walk',walk,28,1.06,stride=1); made('stroll',lambda t:walk(t,.7,3.5),28,1.25,stride=1); made('sit',sit,56,7.,ground=False); made('eat',eat,64,6.4,ground=False); made('cook',cook,64,6.); made('clerk',clerk,48,6.); made('leap',leap,18,1.2,False); made('fist',fist,24,1.8); made('stand',stand,24,5.)
    pickle.dump(dict(names=names,hipz=HIPZ,clips=CL),open(O+'clips.pkl','wb'))
