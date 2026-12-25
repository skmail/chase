# Plan

This is the full game, not an MVP: each step is built in its final form, for the full scale below.

State: M1 (the lion chases the gazelle through five worlds). The brief is in [docs/brief.md](brief.md). Build the open boxes in order.

## Decisions

| Question | Answer |
|---|---|
| Platform and input | Desktop browser with WebGPU. The controls are open |
| Renderer | Our own, raw WebGPU and WGSL, no 3D library. TypeScript and Vite, exact versions in `package.json` |
| Art direction | Stylised near-real: true proportions, soft edges, matte textured surfaces. Low warm sun, deep haze and few hues carry it |
| The chase | A lion chases a gazelle, endless, only to watch: no controls, no HUD. The library has no gazelle, so its `deer` plays the part, tuned to the build and coat of a gazelle |
| Glow | The brief asks for a soft halo on sunbeams, splashes and twilight plants. Keep it gentle |
| Full scale | Endless world from a seed, made ahead of the player and removed behind. Single player. About 40 active actors |
| Technology from the start | World positions stay on the CPU in 64-bit numbers, and the GPU gets them relative to the camera. Generators are worker jobs. Repeated parts are instances. Pipelines compile asynchronously in the load |
| Objects | World library (MCP server `world`), target raw WebGPU: its buffers and textures go into our own pipelines |

## Frame budget

Target: **60 fps without dropped frames at 2560 x 1440, pixel ratio 1, on the M1 Pro**, in all five worlds: 16.6 ms for each
frame. Load time and memory have no limit yet.

Baked objects stay outside git. `bun run bake` makes them from the library sources, and `bun run build` fails when one is missing or old.

## Commands

The dev server has the fixed port 5180 (`bun run dev`). Then:

- `node tools/harness/run.mjs capture`: a picture that repeats exactly.
- `node tools/harness/run.mjs perf --vsync`: frame times, GPU memory and the cause of each slow frame. Without `--vsync` for the true cost.
- `node tools/harness/run.mjs prove`: the profiler must name faults that are made on purpose.

## Design of M1

One line for each system. Final form, for the full scale.

- **Way:** the chase runs along -z. `wayX(z)` winds, and all worlds, looks, heights and obstacles are pure functions of `z` and the seed, so each moment can be
  shown again. A strip buffer gives the shaders the same numbers for each metre around the camera, relative to a floating origin.
- **Worlds:** forest, grassland, canyon, marsh, twilight, then forest again. About 420 m each, 110 m of blend. The look (sun, sky, haze, exposure) follows the chase.
- **Land:** chunks of 48 m from a worker job: heights, ground weights, shade under objects, plants and stones. A ring of slots, made once in the load.
- **Objects:** the packed form of the world library. A recorder in place of the graphics card catches buffers and textures, `bun run bake` writes them to
  `public/world/<hash>.bin`, and the game only reads files. A build fails when a file is missing or old.
- **Drawing many:** compute culling and level of detail for each view (camera, shadow cascades, water mirror), then indirect draws.
- **Plants bend:** one field around the chase holds bend and spring of plants and the ripples of water. Legs push it. Grass blades, ferns and reeds read it.
- **Animals:** gaits of the library, mixed joint by joint on the CPU, with layers on top: turn, lean, look back, lunge, leap, skid. Bones of now and of the last frame go to the card.
- **Light:** sun with three cascades, coloured bounce, light through leaves and ears, glow lights in the twilight, fog volume with beams, exposure that adapts.
- **Particles:** on the graphics card: clods, leaves, dust, drops, pollen, fireflies, spores.
- **Lens:** 4 samples, focus on the animals, motion blur from true velocities, soft halo.
- **Camera:** one crane that glides between positions around the chase, never a cut. It rises when one world turns into the next.

## Milestones

- [x] M0 Foundation: loading screen and worker pool, first scene (sky, haze, sun), profiler, repeatable capture, bridge.
- [ ] M1 The chase. Each box is shown in the running game before the next.
  - [x] Bake: catalogue of objects, recorder, files, build check
  - [ ] Way, worlds, land chunks, ground, sky, shadows
  - [ ] Objects: culling, levels, trees, stones, plants
  - [ ] Lion and gazelle run: gaits, layers, chase beats, camera crane
  - [ ] Grass blades, bend field, ripples, water
  - [ ] Fog volume, beams, glow lights, particles
  - [ ] Lens: exposure, focus, motion blur, halo
  - [ ] Frame cost measured in all five worlds, with the slow frames named
  - [ ] Feedback to the world library for each fault or missing setting found
- [ ] The loading screen of the player has the look of the game. Gate: it is seen and approved.

Rules: a feature enters only when it fits its budget. The commit message carries its cost. Do not invent content, targets or controls: ask.
