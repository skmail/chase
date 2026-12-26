#!/bin/zsh
# Two sets of pictures of look.mjs beside each other, with the same piece cut out of both: scratch/beside.sh <a> <b> <out> <crop w:h:x:y> <number>...
cd ${0:h}/shots; a=$1 b=$2 out=$3 crop=$4; shift 4; rows=(); n=0
for i in $@; do ffmpeg -v error -y -i $a-$i.jpg -i $b-$i.jpg -filter_complex "[0]crop=$crop[x];[1]crop=$crop[y];[x][y]hstack,scale=1240:-1" -update 1 -q:v 3 $TMPDIR/beside-$n.jpg; rows+=(-i $TMPDIR/beside-$n.jpg); n=$((n+1)); done
ffmpeg -v error -y ${rows} -filter_complex "vstack=inputs=$n" -update 1 -q:v 3 $out.jpg
