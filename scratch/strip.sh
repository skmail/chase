#!/bin/bash
# One view at many moments, on one sheet: bash scratch/strip.sh <name> <from> <step> <count> <rest of the view, as in look.mjs>
views=(); for ((i = 0; i < $4; i++)); do views+=("$(echo "$2 + $i * $3" | bc):$5"); done
node scratch/look.mjs "$1" "${views[@]}"
