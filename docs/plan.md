# Plan

This is the full game, not an MVP: each step is built in its final form, for the full scale below.

State: M1, **box 2 is next**. The brief is in [docs/brief.md](brief.md). Do one box, show it in the running game, and wait for
their answer before the next box.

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

## Frame target

Creativity first: this target decides about no idea while the look is built. A look is approved, then that same look is
brought to the target without a visible change. If that is not possible, show the choices.

Target of that second step: **60 fps without dropped frames at 2560 x 1440, pixel ratio 1, on the M1 Pro**, in all five worlds: 16.6 ms for each
frame. Load time and memory have no limit yet.

Baked objects stay outside git. `bun run bake` makes them from the library sources, and `bun run build` fails when one is missing or old.

## Commands

The dev server has the fixed port 5180 (`bun run dev`). Then:

- `node tools/harness/run.mjs capture`: a picture that repeats exactly.
- `node tools/harness/run.mjs perf --vsync`: frame times, GPU memory and the cause of each slow frame. Without `--vsync` for the true cost.
- `node tools/harness/run.mjs prove`: the profiler must name faults that are made on purpose.

## Design of M1

One line for each system, in its final form. **Build a system only when its box in M1 needs it.**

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
- [ ] M1 The chase. Each box ends with something new to see in the running game.
  - [x] 1. The baked lion chases the baked gazelle, with real gaits, on simple ground under the sky that is there, and the camera follows. Nothing else.
  - [ ] 2. Turn, lean, look back, leap and lunge, so that the chase is good to watch.
    First our own gallop for both animals at hunting speed, about 12 m/s (creativity first): long flight phases, a lion's back
    that coils and stretches, light high bounds of the gazelle, feet that do not slide. Then the turns, leaps and lunges on top of it.
  - [ ] 3. One world complete around them: ground, shadows, trees, grass.
  - [ ] 4. Plants and water react to the animals. Light beams, dust, lens.
  - [ ] 5. The other four worlds, one at a time, with the blend between them.
  - [ ] 6. Speed: the approved look of all worlds reaches the frame target, without a visible change against the approved pictures and camera runs.
- [ ] The loading screen of the player has the look of the game. Gate: it is seen and approved.

Rules: final code quality, but only what the current box needs. Do not import or bake more objects before a box needs them. The look comes first: show the strongest version of each thing. The commit message carries its cost, but the cost cuts nothing. Do not invent content, targets or controls: ask.

## Handoff for box 2

- `src/game/chase/chase.ts`: where both animals are, a pure function of time. The step comes from the way (`stride`), so feet cannot slide.
- `src/engine/animation/skeleton.ts`: `Pose.play` fills the joints, `Pose.write` makes the bones. Layers (turn, lean, look back) belong between the two.
- `src/game/objects/read-animal.ts`: load job of an animal. It corrects two faults of the library: sliding hind feet (`true-feet.ts`) and a sole over the ground.
- `src/game/render`: `packed-object.ts` brings finished objects to the card, `animals.ts` draws actors, `ground.ts` is the flat ground until box 3.
- `src/game/chase/follow-camera.ts`: one take from behind. `src/dev/scene/look-at-chase.ts`: other sides, for the tools.
- The library has no fast gallop. `Run` and `Leap` carry the chase at 4.4 m/s. Real hunting speed needs a gallop of our own.
- `src/game/world` (land, planting, five worlds) is finished and tested, but nothing calls it. It belongs to boxes 3 and 5.
- Many views at once: `scratch/look.mjs`, on the server of `scratch/probe.config.ts`.
- Call `check_updates` with `into` = the `src` folder of this project at the start of the session.
- Open: `run.mjs prove` does not name a shader compile that is made on purpose. Cause not known: the change of box 1, or a busy machine.
