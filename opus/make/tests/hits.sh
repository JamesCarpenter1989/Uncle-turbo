{ echo "const WHO='$1';"; cat /home/claude/scratch/opus/rig/t_hits.js; } | T=600 bash /home/claude/scratch/opus/rig/lab.sh | tr ',' '\n' | tr -d '"[]'
