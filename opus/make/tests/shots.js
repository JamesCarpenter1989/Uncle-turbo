O.setTier('high'); const T=O.things,o=[]; const S=(n)=>{ L.shot(n); o.push(n+' '+O.stats.calls+' '+O.stats.tris); };
const pick=WHICH.split(','); const on=(n)=>pick.includes(n);
if(on('chase')){ L.set(4,1.7,9); L.cam(null); L.run(60,{gas:true}); S('chase'); }
if(on('chase2')){ L.set(62,-.6,9); L.cam(null); L.run(60,{gas:true}); S('chase2'); }
if(on('spray')){ L.set(4,1.7,12.6); L.run(52,{gas:true}); const s=D.s; L.cam([s-5.2,-1.2,1.15],[s+.4,1.7,.75],50); L.run(1,{gas:true}); S('spray'); L.cam(null); }
if(on('drift')){ L.set(16,-3,11.5); L.run(6,{gas:true}); L.run(40,{gas:true,steer:.9,drift:true}); const s=D.s; L.cam([s-5.2,D.l+3.0,1.3],[s+.2,D.l,.8],52); L.run(1,{gas:true,steer:.9,drift:true}); S('drift'); L.cam(null); }
if(on('bike')){ const b=T.items.find(i=>/'bike'/.test(i.nm)); L.set(b.s0-7,b.l0+.5,11); L.run(52,{gas:true}); L.cam([b.s0-.2,b.l0+4.6,1.5],[b.s0+3.4,b.l0+.2,.6],52); L.run(1,{gas:true}); S('bike'); L.cam(null); }
if(on('tuk')){ L.set(24,1.2); L.cam([20.5,4.1,1.55],[24.1,1.2,.95],44); L.run(4); S('tuk'); }
if(on('tukf')){ L.set(24,1.2); L.cam([27.6,-1.2,1.45],[24.2,1.2,1.05],42); L.run(4); S('tukf'); }
if(on('gold')){ const f=O.J_gold||[15.4]; L.set(60,0); L.cam([GS,GL*.42,1.7],[GS,GL,1.75],56); L.run(4); S('gold'); }
if(on('people')){ L.set(60,0); L.cam([36.0,6.3,1.6],[39.6,8.2,1.15],44); L.run(30); S('people'); }
if(on('people2')){ L.set(60,0); L.cam([14.2,5.4,1.7],[21.5,8.2,1.15],46); L.run(30); S('people2'); }
if(on('face')){ L.set(24,1.2); L.cam([26.1,.2,1.62],[24.35,1.2,1.38],30); L.run(4); S('face'); }
if(on('taxi')){ L.set(60,0); O.traffic.taxi.it.s=30; L.cam([26.6,1.6,1.4],[30.4,-1.65,.8],46); L.run(3); S('taxi'); }
if(on('side')){ L.set(60,0); L.cam([40,-2,1.8],[43,9.7,3.4],62); L.run(3); S('side'); }
L.cam(null); return o;
