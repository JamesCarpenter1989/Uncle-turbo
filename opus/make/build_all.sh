#!/bin/bash
# From sources to data/, in order, after setup.sh. Finished steps are skipped when it is started again (marks in tex/marks).
# On two cores: shop panels 10 min, people 40 min, the light bake 75 min, texture packing 15 min.
R=/home/claude/scratch/opus; cd $R/build; M=$R/tex/marks; mkdir -p $M; export ARA3D_DATA=$R/dl/ara/package/assets ARA3D_TELEMETRY=0
st(){ n=$1; shift; [ -f $M/$n ] && return; echo "== $n $(date +%H:%M)"; "$@" > $R/shots/$n.log 2>&1 && touch $M/$n || { echo "FAILED $n: see $R/shots/$n.log"; tail -5 $R/shots/$n.log; exit 1; }; }
st panels python3 panels.py herb goods
st panels2 python3 panels2.py gold tray pharm mart
st goldfix python3 goldfix.py            # once only: it changes the pictures in place
st layers python3 layers.py
st signs python3 signs.py
st props python3 props.py
st bodies python3 people_export.py
st ref bash -c 'cd ../npm && npx ara3d export --params ../rigs/ref.json --out ../rigs --formats glb --animations "idle,talk,talk_gestures,phone_call,texting,take_picture,look_around,laugh_hard,dodge_left,dodge_right,stumble_recover,lean_wall,ride_motorcycle"'
for n in $(grep -o "^ P('[a-z0-9_]*'" people_defs.py | cut -d"'" -f2); do st p_$n python3 people2.py $n; done
st clips python3 clips.py
st somchai python3 somchai.py
[ -f $M/scene ] || rm -f $R/tex/scene.pkl
st scene python3 bake.py 12 40 geo       # samples for lightmaps and for vertices; "3 8" gives a rough light in ten minutes
st hero python3 hero.py 32
st bake python3 bake.py 12 40            # picks up where it was if stopped
st lm python3 lmtex.py
st export python3 export.py
st pack node pack.mjs
for s in world props people somchai signs somchai_hd signs_hd world_hd people_hd; do st t_$s node tex.mjs $s; done
bash esb.sh; echo BUILDDONE
