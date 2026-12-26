#!/bin/zsh
# What each group of drawings costs: the scene pass without it. scratch/share.sh "20 44" [WIDE=640]
cd ${0:h}/..
at=(${=1}); shift
r(){ printf '%-14s' $1; env "${@:3}" SKIP=$2 node scratch/passes.mjs $at | grep -oE '^ *-?[0-9]+|script|shadow . [0-9.]+|scene [0-9.]+' | tr '\n' ' ' | sed 's/script/ /g' | paste -sd'|' -; }
r all none "$@"
r leaves 'leaf things,far leaf things' "$@"
r solids 'solid things,patterned things' "$@"
r animals 'corner,skin,patterned,eye,hair,animal,inside' "$@"
r life 'life' "$@"
r ground 'ground,water' "$@"
r water 'water' "$@"
r flecks 'flecks,falls,drop,dust,petal' "$@"
r sky 'sky' "$@"
r nothing 'leaf,far leaf,solid,patterned,skin,eye,hair,animal,inside,life,ground,water,flecks,falls,sky' "$@"
