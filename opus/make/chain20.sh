# everything for 2.0's looks; can be started again after an interruption: finished steps are skipped
cd /home/claude/scratch/opus/build; M=../tex/c20; mkdir -p $M; q(){ grep -v "^Info\|INFO\|^Slice\|^Mode\|^Total\|basis_comp\|Saved\|^Fra" ; }
st(){ n=$1; shift; [ -f $M/$n ] && { echo skip $n; return; }; echo "== $n $(date +%H:%M)"; "$@" 2>&1 | q | tail -12; [ ${PIPESTATUS[0]} = 0 ] && touch $M/$n || { echo FAILED $n; exit 1; }; }
st som python3 somchai.py
[ -f $M/scene ] || rm -f ../tex/scene.pkl
st scene python3 bake.py 12 40 geo
st hero python3 hero.py 32
st bake python3 bake.py 12 40
st lm python3 lmtex.py
st export python3 export.py
st pack node pack.mjs
st tex1 node tex.mjs world signs somchai
st esb bash esb.sh
st tex2 node tex.mjs signs_hd somchai_hd
st tex3 node tex.mjs world_hd
st esb2 bash esb.sh
echo CHAINDONE
