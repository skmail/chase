#!/bin/bash
# Commits the work on the land only. Usage: scratch/commit-land.sh <file with the message>
set -e
git diff --cached --quiet || { echo "somebody has staged files"; exit 1; }
python3 scratch/commit-hunks.py 'isFirm|isLagoon|red-river-stone|gold-wall|{ id, s, d, ahead|makeFall|falls|WATER|mirrorAt|waterAt|spot\.water|height < water|isView|isKeptFree|isBare|isTall|0\.62\) \* 2|1\.2 \* GLOW|lookAside|facesBetween|river-|moss-wall|cliffs?-|bun-land' src/game/chase-scene.ts src/game/chase/chase-car.ts src/game/life/herds.ts src/game/life/life.ts src/game/render/flecks.wgsl.ts src/game/sound/chase-sound.ts src/game/world/chunk-job.ts src/game/objects/catalogue.ts tests/life.test.ts
git add src/game/land src/game/world/{canyon,land,planting,climb,forms,open-land,way}.ts src/engine/render/lens.wgsl.ts scratch/relief.ts scratch/car-check.ts scratch/commit-hunks.py scratch/commit-land.sh
[ -f tests/land-forms.test.ts ] && git add tests/land-forms.test.ts
git commit -q -F "$1"; git show --stat --oneline HEAD | tail -30
