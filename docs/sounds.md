# Sounds

The sounds and the music are made with ElevenLabs. Its terms allow them in the game and in films, but not as single files that everybody can take. So they
are in a private repository, which this one has as its submodule `sounds`. Without access the folder stays empty and the game runs silently.

## Without access

Clone without `--recurse-submodules`. For your own sounds put recordings into `sounds/takes` as `.mp3`. `tools/sound/cut.py` names each one and where its
sounds begin, and it writes `sounds/public/sound` and `src/game/sound/takes.ts`. The game needs all files, or none.

## With access

- New copy: `git clone --recurse-submodules <address>`. In a copy that is there: `git submodule update --init`.
- After each `git pull`: `git submodule update`. Do this before `bun run build`, also on a server.
- After a change of sounds: commit and push in `sounds` first, then commit the folder `sounds` here, so that the code knows its version.
