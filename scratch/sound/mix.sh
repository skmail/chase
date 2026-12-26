#!/bin/zsh
# What groups add to the mix of a part of the chase: scratch/sound/mix.sh <from> <seconds> <folder> [groups]. Without groups it renders all of them.
typeset -A parts=(all '' music music nature forest,grassland,canyon,marsh,twilight,trees,air swish swish water river,waterfall steps paw,hoof,splash,landing,twigs,plunge breath breath,snort calls blackbird,pigeon,eagle,owl,frog,cricket,wings,stones)
mkdir -p $3
files=()
groups=(${@:4}); (( $#groups )) || groups=(${(k)parts})
for group in $groups; do
  SOLO=$parts[$group] node scratch/sound/render.mjs $1 $2 $3/$group.wav
  files+=$3/$group.wav
done
python3 scratch/sound/balance.py $files
