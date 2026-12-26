#!/bin/zsh
# The moment when the next lion takes over, free and led: scratch/relay.sh <name> <from second>
cd ${0:h}/..
at=(0.5 1 1.5 2 2.5 3 3.5 4 4.5 5 5.5 6)
node scratch/play.mjs $1-free $2 "KeyX:0" $at > /dev/null
node scratch/play.mjs $1-led $2 "KeyW:0-0.3,KeyD:1-1.8,KeyA:3-3.6,KeyW:5-5.6" $at > /dev/null
cd scratch/shots
for k in free led; do ffmpeg -v error -y -i $1-$k-%d.jpg -vf "scale=320:-1,tile=4x3" -frames:v 1 -update 1 $1-$k.png; done
ffmpeg -v error -y -i $1-free.png -i $1-led.png -filter_complex vstack -update 1 $1.png
