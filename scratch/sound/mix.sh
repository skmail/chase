#!/bin/zsh
# What groups add to the mix of a part of the chase: scratch/sound/mix.sh <from> <seconds> <folder> [groups]. Without groups it renders all of them.
typeset -A parts=(all '' music music nature forest,grassland,canyon,marsh,twilight,trees,air swish swish water river,waterfall steps paw,hoof,splash,landing,twigs,plunge,boulder breath breath,snort,roar,growl,cub calls blackbird,songbird,pigeon,eagle,owl,nightbird,frog,cricket,curlew,moorhen,wings,stones,bark,bleat,bray,caw,quack,nicker)
mkdir -p $3
files=()
groups=(${@:4}); (( $#groups )) || groups=(${(k)parts})
for group in $groups; do
  SOLO=$parts[$group] node scratch/sound/render.mjs $1 $2 $3/$group.wav
  files+=$3/$group.wav
done
python3 scratch/sound/balance.py $files
