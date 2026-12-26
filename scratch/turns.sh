#!/bin/zsh
# Two servers in turns, the lower time of four for each pass: scratch/turns.sh 5183 5181 "-19 -12" "scene|shadow 1"
cd ${0:h}/..
for turn in 1 2 3 4; do for port in $1 $2; do
  PORT=$port node scratch/passes.mjs ${=3} 2>/dev/null | grep -oE "^ *-?[0-9]+|($4) [0-9.]+" | awk -v port=$port '/^ *-?[0-9]+$/ { at = $1; next } { print port, at, $0 }'
done; done | awk '{ v = $NF; $NF = ""; if (!($0 in m) || v < m[$0]) m[$0] = v } END { for (k in m) print k, m[k] }' | sort -k2,2n -k3,4 -k1,1n
