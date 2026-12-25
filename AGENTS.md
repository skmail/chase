# AGENTS.md

(`CLAUDE.md` is a symbolic link to this file. Edit this file only. Claude Code, Antigravity and Codex all read it.)

Project: chase. A cinematic chase through an endless procedural world, in the browser, on our own WebGPU renderer. The user names each feature: do not add one unasked.

## This is the full game, not an MVP

Scale cannot be added later, so it is designed in from the first commit.

- Build each system in its final form, for the full scale in `docs/plan.md` (world size, objects, actors), and test it at that scale.
- Use what the platform can do from the start: worker threads, GPU compute, instances, streaming, stored results. Choose what the full scale
  needs. Do not choose the simple form with a plan to replace it.
- Never write "for now", "simple version", "good enough for a prototype", a stub or a TODO in place of the real thing. Never propose a
  smaller game or defer a known cost. If a real limit stops you, name it in one sentence and ask.
- Each step ends with something new to see in the running game. The heart of the game comes first.
- **The look first, then the speed.** Never choose a plainer look to save frame time, and never leave out an idea because it may cost too much.
  Build the strong version, show it, also when it is slow at first, and tell the user its cost. After the user approves the look, make that same
  look fast. Only the structure for scale is there from the start.
- Milestones order the work. They never lower its quality: a milestone has fewer features, and each one is finished.
- Final form does not mean spare parts: no API, option or system without a caller.
- Only comparisons of looks that the user chooses from may be throwaway. The chosen one is built again as real code.

## Rules

- **Creativity first, then performance**. The picture and the motion decide what gets built. Choose the most beautiful and
  alive form, build it, and only then make it fast. Never refuse, shrink or delay an idea because of its frame cost: name the cost in one sentence.
- Start with [docs/plan.md](docs/plan.md): decisions, frame budget, open milestones in order.
- Performance: [.agents/rules/performance.md](.agents/rules/performance.md). Read it before you add a system, a pass or a load step.
- Code limits: [.agents/rules/lint.md](.agents/rules/lint.md). Every finding fails.
- Agents, context and game messages: [.agents/rules/agents-and-context.md](.agents/rules/agents-and-context.md).
- Lookup: [.agents/rules/lookup-budget.md](.agents/rules/lookup-budget.md) and
  [.agents/rules/token-efficiency.md](.agents/rules/token-efficiency.md). Use `node tools/q.mjs` (`outline`, `find`, `doc`, `multi`, `check`, `diff`, `sheet`).
- 3D objects: look in the MCP server `world` first, see [.agents/rules/world-objects.md](.agents/rules/world-objects.md).
- Running game: MCP server `game`, see [tools/agent-bridge/README.md](tools/agent-bridge/README.md).
- Load rules: each thing that loads is a stage of the one load list, and heavy generation is a worker job from its first version.
- Frame rules: no allocation per frame, no wait for the GPU in the frame loop, one owner and one release for each GPU resource.
- Game data is checked when the game is built, never first at run time.
- Never invent a key binding: the user names the key.
- Work directly on `main`, always: no feature branches. Commit at green, path-scoped. Never push unless the user asks.
