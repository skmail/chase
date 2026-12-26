# The mouth from near, closed and open:   zsh scratch/lips.sh   -> scratch/shots/lips-near.jpg
cd ${0:a:h}/..
node scratch/look.mjs lips -21 -19 -17 "14:lion:0.5,0.95,-2.3:0,0.88,-1.2" "14:lion:1.3,0.95,-1.5:0,0.88,-1.2" "44:lioness:0.4,0.9,-2.2:0,0.75,-1.1" 2>&1 | grep -v "AudioC\|unusual"
cd scratch/shots
near=(0.34:0.3:0.62 0.34:0.3:0.62 0.34:0.3:0.62 0.5:0.25:0.25 0.5:0.25:0.25 0.5:0.25:0.25)
for i in 0 1 2 3 4 5; do p=(${(s.:.)near[i+1]}); ffmpeg -v error -y -i lips-$i.jpg -vf "crop=iw*$p[1]:ih*$p[1]:iw*$p[2]:ih*$p[3],scale=420:236" near-$i.jpg; done
ffmpeg -v error -y -i near-%d.jpg -vf tile=3x2 -frames:v 1 lips-near.jpg
