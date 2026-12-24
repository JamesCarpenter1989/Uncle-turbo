import sys,json,subprocess,os
sys.path.insert(0,'/home/claude/scratch/opus/build'); from people_defs import *
O='/home/claude/scratch/opus/people'
for p in PEOPLE:
    if len(sys.argv)>1 and p['name'] not in sys.argv[1:]: continue
    f=f'{O}/{p["name"]}.json'; q=dict(p['params']); cl=p['clip']; anim= cl if cl not in('cook','sit','sit_eat','clerk','walk') else None
    q['animations']=bool(anim); json.dump(dict(kind='ara-character',version=1,params=q),open(f,'w'))
    for _ in range(9):
      r=subprocess.run(['npx','ara3d','export','--params',f,'--out',O+'/out','--formats','glb']+(['--animations',anim] if anim else ['--no-animations']),cwd='/home/claude/scratch/opus/npm',capture_output=True,text=True,env={**os.environ,'ARA3D_TELEMETRY':'0'})
      import re
      m=re.search(r'garmentStyles\.(\w+)\.pattern: use one of ([^.]*)\.',r.stdout+r.stderr)
      if not m: break
      op=m[2].split(', '); q['garmentStyles'][m[1]]['pattern']='solid' if 'solid' in op else op[0]
      json.dump(dict(kind='ara-character',version=1,params=q),open(f,'w'))
    print(p['name'],[l for l in (r.stdout+r.stderr).split('\n') if 'triang' in l or 'rror' in l or 'nvalid' in l or 'must' in l])
