import numpy as np; from PIL import Image
T='/home/claude/scratch/opus/tex/'
for n in('p_gold','p_tray'): # a warmer, yellower metal: the grey of the studio had crept into it
    a=np.asarray(Image.open(T+n+'.png').convert('RGB')).astype(np.float32)/255; r,g,b=a[...,0],a[...,1],a[...,2]; k=np.clip((g-b*1.02-.03)/.10,0,1)*np.clip((g/(r+1e-3)-.50)/.15,0,1); l=np.maximum(r,g); o=np.stack([np.clip(l*1.16+.04,0,1),np.clip(l*.84+.0,0,1),np.clip(l*.30+np.clip(l-.8,0,1)*2.0,0,1)],-1); k=k[...,None]*.80; a=a*(1-k)+o*k; Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(T+n+'.png')
