#!/bin/zsh
# The scene pass now and with changed text of the shaders, in turns, the lower one of three: scratch/ab.sh "20 44" "name" "old=>new" ["name" "old=>new" ...]
cd ${0:h}/..
at=$1; shift
one(){ env "SWAP=$1" node scratch/passes.mjs ${=at} 2>/dev/null | grep -oE '^ *-?[0-9]+|scene [0-9.]+' | paste -sd' ' -; }
least(){ awk '{ for (i = 1; i < NF; i += 3) { t[i] = $i; if (!(i in m) || $(i + 2) < m[i]) m[i] = $(i + 2) } n = NF } END { for (i = 1; i < n; i += 3) printf "%5s %5.1f", t[i], m[i]; print "" }'; }
typeset -A found
names=(now); swaps=("")
while (( $# )); do names+=("$1"); swaps+=("$2"); shift 2; done
for turn in 1 2 3; do for k in {1..$#names}; do found[$k]+="$(one $swaps[$k])"$'\n'; done; done
for k in {1..$#names}; do printf '%-26s' $names[$k]; print -n -- $found[$k] | grep . | least; done
