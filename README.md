# chase

A lion chases a gazelle through five worlds, in your browser, without a cut. It never catches it.

![The lion, the lioness and her cub follow the gazelle along a river in a red canyon](docs/images/canyon.jpg)

There are no model files and no game engine. Every animal, tree, stone and blade of grass is made by code, on your machine, when you open the page. The
picture comes from a WebGPU renderer written for this project.

| | |
|---|---|
| ![The lion runs through a sunlit forest](docs/images/forest.jpg) | ![A lake with an elephant beside golden grass](docs/images/grassland.jpg) |
| ![Water splashes behind the lion in a marsh](docs/images/marsh.jpg) | ![The moon over a lake beside glowing flowers](docs/images/twilight.jpg) |

## Play

Watch it like a film, or lead the lion yourself. When you let go of the keys, the film takes over again after a moment.

| Key | |
|---|---|
| `W` `S` or `↑` `↓` | close the gap, fall back |
| `A` `D` or `←` `→` | steer |
| `Space` | leap |

It needs a browser with WebGPU and a good graphics card. The first visit takes a while, because your browser builds the animals and the plants. It keeps
them, so the next visit starts much faster.

## Studio

The page `/studio/` shows each animal, tree, plant and stone of the game alone: turn it, come near, let it move, and change its settings. Your browser
builds each change while you watch. `/studio/#elephant` opens one object.

![The studio: an elephant between the list of objects and its settings](docs/images/studio.jpg)

| | |
|---|---|
| ![A zebra](docs/images/studio-zebra.jpg) | ![An old oak](docs/images/studio-forest-oak.jpg) |
| ![Blue glowing mushrooms](docs/images/studio-glow-blue.jpg) | ![An eagle in the air](docs/images/studio-eagle.jpg) |

## Run it

You need [Bun](https://bun.sh) and Node 24.

```sh
git clone https://github.com/skmail/chase.git
cd chase
bun install
bun run dev
```

Then open <http://localhost:5180>, or <http://localhost:5180/studio/>. `bun run build` writes the finished page to `dist`. Any static web server can serve it, over HTTPS, because browsers allow
WebGPU only there and on `localhost`.

**This copy is silent.** The sounds are made with ElevenLabs, and its terms do not allow them as single files in public. [docs/sounds.md](docs/sounds.md)
tells how to add your own.

## How it works

- **The chase is a function of time.** Each second always gives the same picture, so the game can also be filmed frame by frame.
- **The land has no end.** Workers make it from a seed ahead of the lion, and it goes away behind it. Forest, grassland, canyon, marsh and twilight wood melt
  into each other.
- **The gallop is computed.** Legs are solved for each step, so that paws stand still on the ground, on slopes, on rocks and in water.
- **The worlds are alive.** Herds graze, look up and flee, flocks fly over your head, elephants drink at the lake.
- **Sound has a place.** With the sounds, each step is heard where the paw lands, and the music follows how near the lion is.

![The lion watches a herd from behind the ferns](docs/images/stalk.jpg)

| Folder | What is in it |
|---|---|
| `src/engine` | renderer, camera, animation, sound output, workers |
| `src/game` | the chase, the worlds, the animals, the light |
| `src/world-objects` | the generators of the animals, plants and stones |
| `docs/plan.md` | every decision, in order |
| `scratch` | tools to measure, film and listen |

## Made with

TypeScript, WebGPU and WGSL, [Vite](https://vite.dev), Claude Opus 5.6 with [Claude Code](https://claude.com/claude-code), and
[ElevenLabs](https://elevenlabs.io) for the sounds.

## License

[MIT](LICENSE). It does not cover the sounds, which are not in this repository. `src/world-objects/libraries` holds
[earcut](https://github.com/mapbox/earcut) (ISC) and the simplifier of [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT) with their own licenses.
