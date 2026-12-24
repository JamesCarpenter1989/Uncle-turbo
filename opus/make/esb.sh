cd /home/claude/uncle-turbo/opus && /home/claude/scratch/opus/npm/node_modules/.bin/esbuild src/main.js --bundle --format=esm --minify --target=es2022 --outfile=app.js --alias:three=/home/claude/scratch/opus/npm/node_modules/three 2>&1 | tail -4
python3 - <<'P'
import os,json,re,hashlib
D='/home/claude/uncle-turbo/opus/'; fs=['world.tex','props.tex','people.tex','somchai.tex','signs.tex','lm0.webp','lm1.webp','ld0.webp','ld1.webp','street.bin']; h=hashlib.sha1()
s={}
for f in fs:
    if os.path.exists(D+'data/'+f): s[f]=os.path.getsize(D+'data/'+f); h.update(open(D+'data/'+f,'rb').read())
hd={f:os.path.getsize(D+'data/'+f) for f in('somchai_hd.tex','signs_hd.tex','world_hd.tex','people_hd.tex') if os.path.exists(D+'data/'+f)}; [h.update(open(D+'data/'+f,'rb').read()) for f in hd]
h.update(open(D+'app.js','rb').read()); v=h.hexdigest()[:8]
i=open(D+'index.html').read(); i=re.sub(r'<script>/\*sizes\*/.*?</script>',lambda m:f"<script>/*sizes*/window.OPUS_SIZES={json.dumps(s,separators=(',',':'))};window.OPUS_HD={json.dumps(list(hd))};window.OPUS_V='{v}'</script>",i); i=re.sub(r'app\.js(\?v=\w+)?"',f'app.js?v={v}"',i); open(D+'index.html','w').write(i); print('later',hd); print(sum(s.values())/1e6,'MB',{k:round(x/1e6,2) for k,x in s.items()})
P
