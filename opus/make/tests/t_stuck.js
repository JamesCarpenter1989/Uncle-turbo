const T=O.things, out=[]; let n=0, worst=0; const t0=performance.now();
for(const b of [...T.solids.filter(b=>b.s>-35&&b.s<120), ...T.cars.map(c=>({kind:'car',s:c.s0,l:c.l0}))]) for(const [ds,dl,deg] of [[-6,0,0],[-6,-1.5,12],[-6,1.5,-12],[6,.5,180],[0,-4,90],[0,4,-90],[-4,3,-40],[-4,-3,40]]){
 for(const it of [...T.awake]) if(!it.mover) T.sleep(it); T.awake=T.awake.filter(i=>i.mover); O.traffic.taxi.it.s=-55; O.traffic.bike.s=-55; if(performance.now()-t0>95000) return ['TIME',n,worst,...out];
 const l0=Math.max(-8.4,Math.min(8.4,b.l+dl)); L.set(b.s+ds,l0,9,-deg*Math.PI/180); let best=0; let S=[D.s,D.l], still=0, max=0; L.run(420,{gas:true},(i)=>{ if(Math.hypot(D.s-S[0],D.l-S[1])>1){ S=[D.s,D.l]; still=0; } else still++; max=Math.max(max,still/60); }); n++; worst=Math.max(worst,max); if(max>2.6||Math.abs(D.l)>9.7) out.push([b.kind,b.s.toFixed(0),b.l.toFixed(1),ds,dl,deg,'still',max.toFixed(1),'end',...L.stat()].join(' ')); }
return [n,worst.toFixed(1),...out];
