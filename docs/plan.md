# Plan

This is the full game, not an MVP: each step is built in its final form, for the full scale below.

State: M1, **box 3 is next**. The brief is in [docs/brief.md](brief.md). Decide open
choices from the brief, and write each decision here.

## Decisions

| Question | Answer |
|---|---|
| Platform and input | Desktop browser with WebGPU. WASD and the arrows lead the lion, space is the leap. From the end of the entrance on: left and right steer in the free lane, up and down close the gap or fall back, space leaps in the next flight of the stride. The nose never comes nearer than 0.38 m: it never catches. While somebody plays the camera goes behind the lion. After 3 s without a key the film takes over again. No HUD |
| Renderer | Our own, raw WebGPU and WGSL, no 3D library. TypeScript and Vite, exact versions in `package.json` |
| Art direction | Stylised near-real: true proportions, soft edges, matte textured surfaces. Low warm sun, deep haze and few hues carry it |
| The chase | A lion chases a gazelle, endless, to watch or to lead the lion, no HUD. The library has no gazelle, so its `deer` plays the part, tuned to the build and coat of a gazelle |
| Glow | The brief asks for a soft halo on sunbeams, splashes and twilight plants. Keep it gentle |
| Full scale | Endless world from a seed, made ahead of the player and removed behind. Single player. About 40 active actors |
| Technology from the start | World positions stay on the CPU in 64-bit numbers, and the GPU gets them relative to the camera. Generators are worker jobs. Repeated parts are instances. Pipelines compile asynchronously in the load |
| Objects | World library (MCP server `world`), target raw WebGPU: its buffers and textures go into our own pipelines |

## Quality target

The quality of the graphics leads M1. Each choice goes to the better picture and the better motion, and speed decides about nothing.
The one floor is about 30 fps, because motion cannot be judged below it. The bar is a modern animated feature film, see [docs/brief.md](brief.md).

A picture is good enough when all of these are true:

- **Light:** warm sun and cool shade are clearly apart, light goes through leaves, blades and ears, and shade takes the colour of its world.
- **Contact:** paws, trunks, stones and grass clumps sit in their own shade. Nothing floats.
- **Depth:** a close, a middle and a far layer in each view, and far things melt into the haze.
- **Surface:** fur, bark, soil, rock and water look like themselves from 1 m away. All is matte, without shine or repeated tiles.
- **Life:** the wind moves the plants, the ground answers each step, and nothing pops, flickers or slides.

After each part, compare pictures from several sides with this list, and correct the weakest point first.

Players download no objects: their browser builds each object from the code in workers and keeps it on the device (`src/game/objects/object-source.ts`, the workers in `build/workshop.ts`). Finished objects are never in git or in a build. The chase starts when all shapes of the first world are there. Only what is near or would visibly change has its sharp pictures by then (`FIRST_SHARP`); the others get theirs softly during the chase, and then come the animals beside the way. The other worlds are built after that, and the world before one that is not ready lasts longer: `setStays` and `openDoor` in `src/game/world/worlds.ts`, `needsOf` in `needs.ts`, rule in `tests/first-visit.test.ts`. Phones get their own picture formats, made on the device (`build/phone-pictures.ts`). `bun run bake` lays them in `.baked/` only for the tests, the tools and the dev server.

## Commands

The dev server has the fixed port 5180 (`bun run dev`). Then:

- `node tools/harness/run.mjs capture`: a picture that repeats exactly.
- `node scratch/look.mjs` and `scratch/strip.sh`: many views, or one view at many moments, on one sheet. They need `scratch/probe.config.ts`.
- `node tools/harness/run.mjs perf --vsync`: only to check the floor of 30 fps.
- `node tools/harness/run.mjs prove`: the profiler must name faults that are made on purpose.

## Design of M1

One line for each system, in its final form. **Build a system only when its box in M1 needs it.**

- **Way:** the chase runs along -z. `wayX(z)` winds, and all worlds, looks, heights and obstacles are pure functions of `z` and the seed, so each moment can be
  shown again. A strip buffer gives the shaders the same numbers for each metre around the camera, relative to a floating origin.
- **Worlds:** forest, grassland, canyon, marsh, twilight, then forest again. About 420 m each, 110 m of blend. The look (sun, sky, haze, exposure) follows the chase.
- **Land:** chunks of 48 m from a worker job: heights, ground weights, shade under objects, plants and stones. A ring of slots, made once in the load.
- **Objects:** the packed form of the world library. A recorder in place of the graphics card catches buffers and textures in a worker of the
  player's browser, and the cache of the browser keeps them under a name that holds the order and the version of the generator.
- **Drawing many:** compute culling and level of detail for each view (camera, shadow cascades, water mirror), then indirect draws.
- **Plants bend:** one field around the chase holds bend and spring of plants and the ripples of water. Legs push it. Grass blades, ferns and reeds read it.
- **Animals:** gaits of the library, mixed joint by joint on the CPU, with layers on top: turn, lean, look back, lunge, leap, skid. Bones of now and of the last frame go to the card.
- **Light:** sun with three cascades, coloured bounce, light through leaves and ears, glow lights in the twilight, fog volume with beams, exposure that adapts.
- **Particles:** on the graphics card: clods, leaves, dust, drops, pollen, fireflies, spores.
- **Lens:** 4 samples, focus on the animals, motion blur from true velocities, soft halo.
- **Camera:** a chase car that hunts them, never a cut. It always stays behind the lion: low, high, left, right, near and far,
  each move eases in and out, and nothing jitters: it follows a calm line like a camera on a stabiliser. It never goes around to the front. It rises when one world turns into the next.

## Milestones

- [x] M0 Foundation: loading screen and worker pool, first scene (sky, haze, sun), profiler, repeatable capture, bridge.
- [ ] M1 The chase. Each box ends with something new to see in the running game.
  - [x] 1. The baked lion chases the baked gazelle, with real gaits, on simple ground under the sky that is there, and the camera follows. Nothing else.
  - [x] 2. Our own gallop at 12 m/s, with turn, lean, skid, look back, leap and lunge, and a camera that goes along (now a chase car).
    - New: both animals are solved from fixed steps on the ground, and each round tells one story: near, glance, lunge, cut, leap, away.
    - Weak: no breath, no blink and no ripple of single muscles: the library has no bones for them. The hind feet of the lion pass a log closely.
    - Cost: 0.03 ms of script in the middle frame (measured in Node, `scratch/gait/time.ts`), nothing on the graphics card.
  - [x] 3. One world complete around them: ground, shadows, trees, grass.
    - New: an endless wood from workers, with soils that mix by height, moss, ferns, trunks, stones, a river with a ford and a waterfall, and three shadow pictures.
    - Weak: the rock behind the waterfall is flat in the mist. The locks on the crown of the mane are blocky.
    - Cost: 42 to 56 ms a frame at 2560 x 1440 (`scratch/cost.mjs`, headless, while other programs used the machine). Not yet at 30 fps.
  - [x] 4. Plants and water react to the animals. Light beams, dust, lens.
    - New: plants open and swing back, water rings, crowns of drops and spray, dust and clods from each step, beams in the mist, depth of field, blur of motion, halo, mirror of water.
    - Weak: the mirror in the twilight lake is faint. Spray right behind the lens can cover a leg for a moment.
    - Cost: water 1 to 4 ms. The dust of steps and herds is inside the noise of the measurement.
  - [x] 5. The other four worlds, one at a time, with the blend between them.
    - New: grassland with herds and a lake, canyon with a river, marsh with lagoons, twilight wood with glowing plants and deer. Light, soil, plants, animals and sound blend together.
    - Weak: the valley below the cliff edge is hazy.
    - Cost: grassland 75 ms, canyon 31 ms, marsh 42 ms, twilight 36 ms, measured as in box 3. The grassland is far below 30 fps: layers of grass cards one behind the other.
  - The measure for each box: a high quality film with the best techniques of computer graphics. A real lens (depth of
    field, motion blur, soft halo), light beams in the mist, reflections in water, contact shadows, light through leaves, hair and ears, a film grade.
  - [x] 5g. A face that lives: eyes that jump and hold, a head that follows, lids, ears, brow, nose, open mouth, short fur into the mane. It lies in our shaders until the library lion has its own jaw and face bones (feedback `lion-5b446ff3`): then theirs takes its place.
  - [x] 5e. A second lion: the first one gets slower and breaks off, another one comes from the side and takes over.
    Decision: `src/game/chase/relay.ts`, a pure function of the place of the hunter. Every third obstacle the male and a lioness change. The tired one pants with an
    open mouth, goes aside and falls back past the lens. The fresh one has followed out of the picture: it comes from behind, past the camera, with a strong breath, never from between the animals.
    A cub runs after the lioness in her turn, a bit behind and to the side: `cubAt` in `relay.ts`. The camera follows the line of the hunt, not a body.
  - [x] 5f. Land forms: rivers with fords, lakes, hills and valleys, a cliff edge, a waterfall.
  - [x] 5a. More than a path. No bare lane in each world: they run through grass and
    between trunks, through water, up a bank and down, around rocks. More kinds of moves than lunge, cut and leap. First of them:
    from time to time the lion jumps onto a rock, pushes off from it and dives at the gazelle as an attack. Each round is made new by the generator.
  - [x] 5b. Life in each world: groups of animals that live there and react to the chase. The library has deer, hare, fox, crow, eagle,
    zebra, horse, duck, frog and snake. What fits no world is requested from the library, never modelled here.
    Done 2026-12-26: `src/game/life/stampede.ts`, herds that break out ahead of the chase and run beside it for 12 s (zebras in the grass and the canyon, deer in the
    twilight). Each round of the worlds finds its own free lane, and nothing large is planted in it.
  - [x] 5c. A full 3D sound system: takes from ElevenLabs in `sounds/takes`, checked with
    `scratch/sound/measure.py`. Each step sounds when its paw lands, birds sit in trees, beds blend with the shares of the worlds.
    The waterfall and the rivers are sources with a place, herds thunder past, and a fresh lion roars when it breaks out.
  - [x] 5d. The entrance, after 5b, one take without a cut: the lion creeps between the trees, the camera glides past its shoulder and shows a
    mixed group of deer that graze with the gazelle, a head comes up, the lion bursts out, all flee in all directions, it picks the gazelle, and the
    camera falls in behind them: the chase starts.
  - [x] 5i. Hunts that differ in kind: a strike, a zigzag with two lunges, a long race side by side, and a breath with the gazelle far ahead; every third round the dive from a rock. See `src/game/chase/hunts.ts`.
  - [x] 5j. The overture of a first visit: when all shapes of the wood are there, one sees the glade with its herd and no longer a bar, and the film begins when the lion is painted. Little text on the loading screen. See `src/game/overture.ts` and `FILM_NEEDS`.
  - [x] 5k. Lion 1.2.2 and the other animals of the library, whose hair is painted on the graphics card. Jaw, ears, eyes and lids are bones now (`poseFace` in `src/game/render/face.ts`), and our painted mouth and nose are gone. The lion shows no teeth, because the film is for the family. The library holds the mane on the neck itself since 1.2.5.
  - [x] 5l. Plants, ground and stones of the library whose pictures are painted on the graphics card (object format 7).
  - [x] 5m. The valley of the grassland ends in one closed cliff: its rock follows the edge by its own length and stands in rows down to the floor (`walkEdge` in `src/game/world/forms.ts`). More moonlight in the shade of the night.
  - [x] 5n. A shorter first visit: the glade opens with only what one sees there (`GLADE_OBJECTS`), and the lioness, the cub and the rest of the wood come in the dark before the film (`ChaseScene.complete`). While one builder makes the remaining shapes the other one paints. The pictures of phones come from a table instead of a search for each block (`learn` in `phone-pictures.ts`). Not taken: fewer pictures a second in the glade gave no gain. Next: the library paints and packs its patterns on the processor (reported as lion-ebddf5cb). Tools: `scratch/profile-workshop.mjs`, `worker-memory.mjs`, `phone-speed.ts`.
  - [x] 5o. The elephants of the lake (`src/game/life/family.ts`): in each round a bull drinks at the far bend, lifts his trunk when the chase comes by, a calf stands in the water below him, and its mother follows. They never flee. They are built during the chase. Giraffes are ordered in the library and come between the acacias.
  - [x] 5p. Each world has its own film print (`shade`, `shine`, `contrast`, `richness` in `src/game/look.ts`), and it goes over smoothly from world to world. The grassland has beige sand, dry straw and a nearly white sun: no yellow light on yellow things, so the tawny lioness stands out. Sunny ground throws light at the shaded side of the coats (`coatLight`), so no back is black. The depth comes from a strong curve, cool dark shade, middle tones that are not near white, and a step in the lens that sets each form off from its surroundings (`stands`): softer shade must never be made with less contrast.
  - [x] 5q. One sun goes in one slow arc over the round (`sunAt` in `src/game/look.ts`), at most 2 degrees a second, and the light of a world goes over in 220 m. The forest keeps its sun until its end.
  - [x] 5r. Desert, horizon and fog: the fog marches as far as `dust.reach` of its world, wind-blown sand lies in the canyon, and far things are a little soft. The rock walls of the forest have no land in front of them and less gloss.
  - [x] 5s. Sound: nature is the loudest layer and the music stays below it (5x). Steps have the weight of a lion and the knock of a hoof, the brush through grass is rare, wings have three recordings, and rock, grass, sand, mud and stones beside water each have their own clean steps. Fleeing groups warn rarely (`src/game/sound/voices.ts`), other animals call from 4 to 160 m away (`src/game/sound/callers.ts`), far ones duller and softer. `scratch/sound/calls.ts` lists all calls of a round. No elephant trumpet: it sounds like a horn.
  - [x] 5t. No light jumps: patterns in the shaders repeat within `WRAP` (mist banks, gusts, steep rock, sand ripples), a dust cloud takes its light from its whole size, and tall trees never cast the shadow of their coarsest form. `scratch/jumps.mjs <from..to>` lists each picture that jumps.
  - [x] 5u. Animals and feet are heard over the wind. The lion roars at each strike, the lioness snarls and the cub does it like its mother; a strike that another one follows is softer. Every lion that stands on the rock is heard there, and its landing has its own recording. Steps are tuned for the real distance of the camera (`STEP`). Calls, wings and herds go by the clock of the chase, which stands nearly still in each dive: `watchedAt` in `src/game/chase/dive.ts`. `LOG=1` with `scratch/sound/render.mjs` lists each sound with its distance and level.
  - [x] 5v. Ready for a release. The heartbeat has no black: the lens goes in with both beats, the gazelle stays warm and sharp, and the rest is soft. The wood lives while the lion creeps (`morning.ts`) and falls silent at the twig. The mane streams back, a wave of each stride goes through it, and in a leap it floats. The elephants talk in rumbles and never trumpet, and what sounds like a horn stays out of the takes. Each visit begins in the living glade with one Start button, because a browser lets a page sound only after a touch; the keys work after it. Ground between the stones of the valley edge is as dark as they are.
  - [x] 5w. Sound that passes the watcher. One flock in each open world comes from behind, close over the head, dives beside the runners and climbs away (`flyby.ts`); its wings and calls go with the birds (`flights.ts`). While the lion hangs in the air over its rock, the world holds its breath. The herds that run beside the chase beat through the grass down to hard earth and lead the mix while they pass. Not taken: a rush of air for each tree and rock, because nearly nothing but the rocks of the dives passes near the camera, at an even beat (`scratch/sound/passing.ts`). No choice between headphones and loudspeakers: the browser does not know which one is used, and the start screen has one button.
  - [x] 5x. A score that carries the feeling. Each world has its own piece (`score.ts`), all on one beat and on D, so that one melts into the next with the land: plucked strings in the wood, drums and wide strings in the grass, deep drums in the canyon, a harp in the marsh, celesta and cello in the twilight. It grows as the lion comes near, soars while the lion hangs in the air, and steps back for a roar. The creeping music goes on under the heartbeat, and the chase grows out of it without a gap. It stays about 5 to 15 dB below everything else together. No brass.
  - [x] 5y. The sounds are a repository of their own in the folder `sounds` (a submodule), and the public code runs silently without them: [docs/sounds.md](sounds.md).
  - [x] 5z. The studio, a second page (`studio/index.html`, `src/studio/`): a viewer and a configurator for all objects of the catalogue, with the renderer of the game. Each object stands alone in the light of its own world on a plain floor of two triangles. The list of settings comes from the generator itself, so a new object needs no code here but its group in `exhibits.ts`. A changed object is built like one of the game but is never kept on the device. The start screen links to it.
  - [x] 5aa. The loading and start screen, all in `index.html`, so that it lives before any script runs. The bar is the chase: the lion comes nearer to the gazelle with the load, and the morning comes with it. The outlines are traced from the models of the game (`scratch/silhouettes.mjs`), and only transforms move, so a busy page does not stop them. On a first visit the drawn forest gives way to the live one. Then: Start, and the links Studio and GitHub. `?loading=workers` shows the workers on the dev server.
  - [ ] 5h. Giraffes in the grassland, the elephants are done in 5o. They stay calm and look after the chase. The library builds the giraffe.
  - [ ] 6. Quality pass over all five worlds: each one beside the brief and the quality target, and the weakest picture of each is made better.
- [ ] Speed, only after the look of M1 is approved: the same look at 60 fps, 2560 x 1440, on the M1 Pro, without a visible change.
- [ ] Give our better animation back to the world library, at the end of the work. Not before:
  - `send_feedback` for `lion` and `deer`: what was wrong (no fast gallop, hind feet that slide, a sole over the ground), with pictures and numbers.
  - `send_patch` with our gallop (steps, leg solver, numbers of each build) after it is approved as better, so that the library can take it over.
  - The same for each other library object whose movement or form we change here. Add it to this list when it happens.
- [ ] After all priorities: a trailer that shows a full run without cuts. An option for it is shorter lands, a round of 115 s: `git apply scratch/shorter-lands.patch`.
- [ ] The loading screen of the player has the look of the game. Gate: it is seen and approved.

Rules: final code quality, but only what the current box needs. Do not import or bake more objects before a box needs them. The look comes first: show the strongest version of each thing. Note its cost in one line, and cut nothing for it. Do not invent content, targets or controls: ask.

## Decisions of the agent in boxes 2 to 5

- Box 2: the story hangs on the obstacles, one about each 138 m (11 s). The lion strikes 27 m before each one, and the gazelle cuts and leaps over it.
- Box 2: the camera went around the chase. It stays only behind, like somebody who hunts them with a car, smooth and with easing: see `chase-car.ts`. It aims at the middle between lion and gazelle, so that both are always seen: `scratch/framing.ts` measures it.
- Box 3: the light that straw and red rock throw back is strong (`bounce` in `look.ts`): shade is warm and shows its forms, and no clump is a dark dot.
- Box 4: alpha 1 in the scene picture means land or sky, and less means water. Hair and leaves use `COVERED`, which never writes it. Else the lens mirrors in them.
- Box 5: herds run beside the chase and are not only scared away. The camera sees them for about 12 s.
- Box 5: lion 1.2.1 of the library was compared on 2026-12-26 and not taken. It has bones for jaw, ears, eyes and lids, but its mane has a hard dark patch with light stripes, and its mouth shows the teeth. Our 1.0.1 with `face.wgsl.ts`, `mouth.wgsl.ts` and `fur.wgsl.ts` stays. The new one has 42 bones, and an actor here has room for 36.
- Box 2: the movements of the library have no caller any more. The skeleton of the library stays.

**After box 5: moon, mane, free lane.**
New: a full moon with stars and its path of light over the lake in the twilight; a mane that ends in fine wisps; branches, brushwood and drifts of leaves in the wood; `carLane` keeps crowns, reeds and stones out of the way of the camera, and `tests/camera-way.test.ts` checks it for two rounds.
Weak: the crown of the mane is thin from the front.
Cost: about 30 to 37 ms at the lake (2560 x 1440, busy machine).

**After box 5: more real, and friendly.**
Decisions: all things stay generated by code (no scans, no bought assets, no motion capture); it stays a live game in the browser; it is a family film without violence, so the chase is a game of tag.
New: a rebuilt gallop (`scratch/gait/search.ts` found its numbers); natural colours and a tone curve that does not wash out; contact shadows; shadows that get softer with distance, and no black shade; banks of mist that drift; a lion without fangs, with real lips and a fixed, hungry look as in a film (neither scary, nor sly, nor cute), and breath in place of growls; an entrance in one shot from behind: the lion speaks with its whole body (`prowl.ts`), the herd is about 9 m away, the pounce misses, both stand and look, and then the gazelle runs. Animals start with all their force (0 to 9.7 m/s in 0.2 s), and the camera starts softly (`scratch/gait/camera.ts`). `scratch/gait/trunks.ts` shows where the lion touches wood. Wood and stone have no flex in `things.ts`; an undercoat below the mane.
Weak: the stretch of the gallop and very near views do not look like a photo yet; the banks of mist are faint.
Cost: 47 to 62 ms, and 84 ms in the yellow grass (2560 x 1440, busy machine). 30 fps is not met. The look comes first, then the same look is made fast.

**The run is felt.**
New: animals leave a track in the grass that rises slowly, and herds bend it too (`pressed` in `things.wgsl.ts`); full dust in the colour of the ground; flocks of herons in the shallows of the marsh; wings are heard at the flock that flies up (`planFlocks`); at a relay the tired lion goes aside only when the next one is out, so a lion stays in the picture; levels of detail melt into each other, and come earlier at full run (`HASTE`).
Cost: track and dust 1 to 3 ms in the scene pass (2560 x 1440, busy machine). Levels that come earlier saved 4 ms at 44 s.

**One light for all surfaces** (the standard of large games, with subtle bloom).
New: temporal anti-aliasing (`STEADY_WGSL`: the projection moves inside a point, the last picture follows depth and animals, near colours limit it) and sharpening after it; one physically based surface (`surfaced`, `glossy`, `highlight` in `air.wgsl.ts`) for ground, things, animals and herds, with the sky of each world as its surroundings; contact shadows towards the sun (`touchedAt`); deeper creases and film curve; wet banks; a warm low sun in the marsh; clouds that drift and are lit from the sun (`clouded` in `sky.wgsl.ts`); fur that shines at its rim against the light; stronger beams; cool shade against hot rock in the canyon.
Decision: no HDRI photo, because all things are made by code: the sky function is the environment. The objects of the library have no roughness pictures, so roughness comes from the kind and tone of the surface. Motion blur uses depth and one motion for each animal, not one for each leg.
Look at real size with `scratch/real.mjs`: `look.mjs` makes its pictures smaller and hides rough edges.
Cost: temporal pass 1.5 to 1.9 ms, gloss of leaves 0.4 ms in the grass (2560 x 1440, busy machine).

## Handoff after box 5

- Control: `hand.ts` writes the way of the player down along `s`, 3.2 m ahead of the lion, so that no planted foot moves; `Rhythm.leapSoon` puts a leap into the stride; `keys.ts` has the keys. Without a wish all is the pure film. `scratch/play.mjs` plays with real keys, `tests/hand.test.ts` holds the rules.
- Render size: always full size, no automatic smaller picture.

- Next is box 6. Begin with `node scratch/look.mjs <name> <seconds>...` in each world, and with the weak points above. Pictures: `scratch/shots/box-3` to `box-5`.
- Story: `relay.ts` (hunters in turns), `story.ts`, `drive.ts` and `chase-car.ts` (camera), `entrance.ts`. Life: `herds.ts`, `kinds.ts`, `stampede.ts`.
- Speed: what costs time in the grass is the number of card layers, not their light (5 ms) and not their corners. Measured on 2026-12-26 with parts of the shader taken out.
- `scratch/errors.mjs` shows two rounds of the worlds and prints each error. `scratch/film.mjs` makes a film with sound in one take (`JOBS=2 SIZE=3840x2160 FPS=120`); `scratch/shorter-lands.patch` in a separate worktree makes all worlds fit into two minutes.
- `scratch/gait/slides.ts` and `ends.ts` use an old form of `Chase` and do not run.

## Handoff for box 3

- `src/game/chase/story.ts`: gap, cuts, glances and leaps as functions of the way. `rhythm.ts`: the steps on the ground that fit them. `runner.ts`: the pose.
  `build.ts`: all numbers of both animals. `chase-car.ts`: the camera. `src/engine/animation/leg.ts`: the solver of a leg.
- `Land` in `runner.ts` is where the ground of box 3 comes in: `wayX` and `height`. Feet, body and camera use it already.
- `src/game/render/things.ts` draws only the obstacles. Box 3 replaces its source of places with the chunks of `src/game/world/chunk-job.ts`.
- `scratch/strip.sh` shows one view at many moments, `scratch/look.mjs` many views, `scratch/gait/worst.ts` the worst number of each rule of the feet.
- Many views use the server of `scratch/probe.config.ts` (port 5181).
- Open: `run.mjs prove` does not name a shader compile that is made on purpose. Cause not known.
