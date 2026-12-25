# Plan

This is the full game, not an MVP: each step is built in its final form, for the full scale below.

State: M0 (foundation). Do not start a next step unasked.

## Decisions

| Question | Answer |
|---|---|
| Platform and input | Desktop browser with WebGPU. The controls are open |
| Renderer | Our own, raw WebGPU and WGSL, no 3D library. TypeScript and Vite, exact versions in `package.json` |
| Art direction | Stylised near-real: true proportions, soft edges, matte textured surfaces. Low warm sun, deep haze and few hues carry it |
| The chase | Cinematic. Who chases whom is open |
| Full scale | Endless world from a seed, made ahead of the player and removed behind. Single player. About 40 active actors |
| Technology from the start | World positions stay on the CPU in 64-bit numbers, and the GPU gets them relative to the camera. Generators are worker jobs. Repeated parts are instances. Pipelines compile asynchronously in the load |
| Objects | World library (MCP server `world`), target raw WebGPU: its buffers and textures go into our own pipelines |

## Frame budget

Open: a frame rate, a load time and a memory limit. Ask before you fill them in. Until then the profiler counts a
frame as slow against the 60 Hz of the screen (2560 x 1440, pixel ratio 1, M1 Pro).

## Commands

The dev server has the fixed port 5180 (`bun run dev`). Then:

- `node tools/harness/run.mjs capture`: a picture that repeats exactly.
- `node tools/harness/run.mjs perf --vsync`: frame times, GPU memory and the cause of each slow frame. Without `--vsync` for the true cost.
- `node tools/harness/run.mjs prove`: the profiler must name faults that are made on purpose.

## Milestones

- [ ] M0 Foundation: loading screen and worker pool, first scene (sky, haze, sun), profiler, repeatable capture, bridge.
- [ ] M1 is open.
- [ ] The loading screen of the player has the look of the game. Gate: it is seen and approved.

Rules: a feature enters only when it fits its budget. The commit message carries its cost. Do not invent content, targets or controls: ask.
