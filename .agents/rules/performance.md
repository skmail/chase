# Performance rules (every engine, every art style)

Read this before you add a system, a pass, an asset pipeline or a load step, and before any performance work.

## The look first, then the speed

- **Step 1, the look:** build the best picture and motion that you can. No frame limit decides about an idea here. Never choose the cheaper
  look on your own, and never leave out an idea because it "may cost too much". Propose the strong version.
- The only floor in step 1 is about 30 fps in the scene that the user watches, because motion cannot be judged below it. Under the floor,
  improve how it is made. Do not make it plainer.
- **What stays in step 1 is structure, because it cannot be added later and does not change the look:** worker jobs, stored results, instances,
  culling, pipelines made in the load, no allocation in a frame. Measure and write down the cost of each feature, but do not judge it.
- **The user approves the look.** Keep a picture and a camera run of it: this is the reference.
- **Step 2, the speed:** bring that same look to the frame target, with better algorithms. Compare with the reference: the user must see no
  difference. Do this at the end of each milestone, not once at the end of the game.
- If the target cannot be reached without a visible change, the agent does not choose. Show the user what each choice costs and how it looks.

**Creativity comes first, then performance**. This file says how to make a chosen thing fast. It never decides what is built,
and no budget here stops a feature.

## Never

- **Never buy frame time with quality.** Do not lower resolution, sampling, shadow quality, draw distance or detail, and do not switch a
  feature off, in the configuration that the user plays. Improve the algorithm. If only a quality cut is left, say so and ask.
- Never claim a number without `before → after` from the same command line. Name the scene, quality tier, resolution, pixel ratio and what
  the player did. A still camera is not a test.
- Never optimise without a measured cause. Never widen a fix past the unit that the measurement names.
- Never hide a cost: no silent skipped pass, no longer frame queue that only covers a slow GPU.
- Never trust an old result in a document or a commit. Measure again: hardware, driver and scene change the answer.

## The loop

1. State the attempt budget: three rounds of measure, fix, measure. Then report what the numbers say and stop.
2. Check the machine: screen unlocked, on mains power, no other program busy on the GPU.
3. Record the baseline and its exact command line, in the scene that the user complained about.
4. Read the cause of each slow frame. Write one line with a prediction: "X costs N ms because Y; without it, Z".
5. Fix that one unit. Run the same command again. If the look must not change, prove it with an image comparison.

| Cause of the slow frame | Usual fix |
|---|---|
| Game code ran long | Less work per tick, spread it over frames, move it off the main thread |
| Shader or pipeline compiled during play | Create it during the load, and draw it once before play |
| Garbage collection or allocation | Remove the allocation that happens each frame. Reuse memory |
| GPU too slow | Remove one pass at a time to find the cost, then a better algorithm for that pass |
| Upload, new GPU memory or read-back | Do it at load, spread it over frames, reuse a pool. Never wait for a read-back |
| Nothing in the game | A system trace: driver, compositor, another program |

## Every frame

- No memory allocation, no new GPU object, no wait for the GPU in the frame loop.
- **Do not do again what did not change.** Bake what is static. Draw static shadows again only when something in them changes, and check
  that a walking camera does not count as a change.
- **Do not do twice what one frame can share.** Reuse depth, normals and last frame's result where they are still valid.
- Work that may lag (exposure, slow light, far actors) can run every second frame. Check it for flicker in motion.
- Send fewer, larger batches to the GPU: instances for repeated parts, one upload for each buffer.
- Repeated small units (bricks, tiles, stones) are a surface, not a mesh for each unit.
- More passes joined into one is not always faster, and the best render path depends on the GPU family. Measure both forms on the target.

## Memory

- Keep one copy. Compress a texture when it is made, and free the original at once.
- A target or buffer exists only while its feature is on. Targets with lives that do not meet share memory.
- Use the smallest format that keeps the picture. Compare pictures, do not guess.
- Load large textures when the view needs them, by the texture density of the object, and free them when it is far.
- Have one command that lists GPU memory by label. Label every GPU object.

## Loads

- **The loading screen and the worker pool exist from the first commit.** Each thing that the game loads is a named stage of one load list,
  and the screen shows its progress. No feature starts its own load outside the list.
- **A generator is a worker job from its first version:** a pure function, seed and plain data in, finished data out. Never write it on the
  main thread first to move it later. Work that must stay on the main thread runs in small steps and gives turns between them.
- **The loading screen has two states.** A developer sees what each worker does now, for how long, and the stages with their times. The player
  sees a designed screen: the game's own art and type, one bar, and a line from the world of the game ("Waking the neighbor", not
  "Compiling shaders"). Development builds show the first, with a link to the second. The release holds only the second.
- The loading screen appears before the game code runs, goes only after the first real frame is drawn, and shows an error when a load fails.
- **Make a result once and keep it.** Store generated and baked results as files. The name is a hash of the request and of the code that
  really makes it, so a changed generator never finds an old file and a small edit elsewhere throws nothing away.
- **The store repairs itself and is shared.** During development, each new result goes at once to one folder on the disk that all browsers and
  agents read. Do not keep it only in one browser, and do not wait for the end of the load to save it.
- **A miss costs only itself.** One missing result must not take workers from the reads of all the others.
- **A build fails when a stored result is missing or old.** The player never generates what the project could ship. The load report counts
  results read and results made, and names each one that was made.
- **Read little, in few requests.** Compress the files, join small ones that one load reads together, and read the small texture levels first.
  The large levels come when the view needs them.
- Poses of one object share its shapes and textures. Do not store a full copy for each step of a door.
- Start independent work together. Content must not wait for the GPU to start, and the scene builds while shaders compile.
- Wait only for what the first frames need. The rest comes in the background, with a correct stand-in.
- Size the worker pool to the processor. A job returns only the form the game uses.
- No long task on the main thread, in the load or after it. Test on a slow processor too.
- Content that arrives during play has a frame budget, and appears without a jump.
- Measure a first visit (new browser, full store), a second visit, and a visit after one generator changed. They are different numbers.

## The instruments

- **A tool must prove itself first.** An empty change must read as zero. If it does not, the tool is wrong or the machine is busy.
- Screen synchronisation hides the cost: switch it off to measure cost, on to see what the player sees.
- GPU timers rank passes on many GPUs but do not give true costs. The true cost is the difference with the pass removed.
- Compare two versions in turns in one run. Matches with chance in them differ from run to run.
- Leave out the warm-up. Report the slowest frames (p95, p99, worst), not only the average.

## Before a feature is done

- [ ] Its cost is measured and stands in the commit message. In step 2 it also reaches the frame target (`docs/plan.md`).
- [ ] Everything it needs is created during the load. The play phase creates nothing.
- [ ] It has a profiler scope and labels, and one switch removes it for a comparison.
- [ ] No new slow frame names it in the worst scene, with the player moving. No flicker or shimmer in motion.
- [ ] Its memory is freed when it goes.
