# Coat and bark from near:   zsh scratch/near.sh   -> scratch/shots/near.jpg
cd ${0:a:h}/..
node scratch/look.mjs near -21 -19 -15 "14:lion:1.8,0.9,0.2:0,0.75,0.1" "44:lioness:1.7,1,0.2:0,0.7,0.1" "14:gazelle:1.5,0.8,0:0,0.7,0" 2>&1 | grep -v "AudioC\|unusual"
