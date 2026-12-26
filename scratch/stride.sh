#!/bin/zsh
# One stride of each animal from the side, frame by frame: zsh scratch/stride.sh [second]
at=${1:-84}
for a in "lion 4.4,0.9,-0.3:0,0.6,-0.3" "gazelle 3.6,0.8,0:0,0.6,0"; do
  views=(); for i in {0..11}; do views+=("$((at + i * 0.034)):$a[(w)1]:${a#* }"); done
  node scratch/look.mjs stride-$a[(w)1] $views
done
