import { showLoadView, addLoadReport } from './dev/load-view/load-view.ts';
import { GpuWatch } from './dev/perf/watch-gpu.ts';
import { describeChase, watchFrom } from './dev/scene/look-at-chase.ts';
import { AudioOut, wakeWithPlayer } from './engine/audio/audio-out.ts';
import { Camera } from './engine/camera/camera.ts';
import { openGpu, type Pictures } from './engine/gpu/open-gpu.ts';
import { JobPool } from './engine/jobs/job-pool.ts';
import { LoadTimeline } from './engine/load/load-timeline.ts';
import { LoadingScreen } from './engine/load/loading-screen.ts';
import { runLoad, type LoadStage } from './engine/load/run-load.ts';
import { FrameLoop } from './engine/loop/frame-loop.ts';
import { FrameProfiler } from './engine/perf/frame-profiler.ts';
import { Renderer } from './engine/render/renderer.ts';
import { ChaseScene, makeScenePipelines, SCENE_OBJECTS, type SceneFiles, type ScenePipelines } from './game/chase-scene.ts';
import type { BakedObject } from './game/objects/baked-file.ts';
import { START } from './game/chase/entrance-times.ts';
import { OVERTURE } from './game/overture.ts';
import type { ObjectId } from './game/objects/catalogue.ts';
import { NAMES } from './game/objects/names.ts';
import { ObjectSource, type Begun } from './game/objects/object-source.ts';
import { listenToKeys } from './game/keys.ts';
import { ChaseSound, ECHOES, readSounds, type SoundFiles } from './game/sound/chase-sound.ts';
import { FILM_NEEDS, FIRST_OBJECTS, GLADE_OBJECTS, needsOf } from './game/world/needs.ts';
import { ROUND, staysNow } from './game/world/worlds.ts';
import type { Jobs } from './jobs/registry.ts';

/** The refresh of a 60 Hz screen: the profiler calls a frame slow against it. */
const FRAME_MS = 1000 / 60;
/** The whole mix is quiet, with room for the hooves of a herd. */
const LOUDNESS = 0.62;

// Development only, and before the first worker starts: it shows what each worker does. `?loading=player` shows the player's screen.
if (import.meta.env.DEV) showLoadView();

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const screen = new LoadingScreen();
const timeline = new LoadTimeline();
const profiler = new FrameProfiler(FRAME_MS);
const camera = new Camera();
const pool = new JobPool<Jobs>({
  // Vite finds the worker only when this expression stands here in full.
  spawn: () => new Worker(new URL('./jobs/job-worker.ts', import.meta.url), { type: 'module', name: 'game jobs' }),
  fallback: async () => (await import('./jobs/registry.ts')).jobs,
  record: timeline.recorder('job'),
});
if (import.meta.env.DEV) addLoadReport(() => timeline.text(false));

let device: GPUDevice;
let pictures: Pictures;
let renderer: Renderer;
let files: SceneFiles;
let objects: ObjectSource | undefined;
/** The part of a first load after which all shapes are there. The rest is the painting. */
const SHAPES = 0.45;
/** The objects that came with small pictures. */
let later: Map<ObjectId, Promise<BakedObject>> = new Map();
/** What the first world needs and the glade does not. */
let rest: Promise<Begun> | undefined;
/** Counts for the bar: each shape of the rest, and each thing of the film that is sharp. */
const REST_OBJECTS = FIRST_OBJECTS.filter((id) => !GLADE_OBJECTS.includes(id));
const waits = { made: 0, all: REST_OBJECTS.length, isOpen: false };
function heard(id: ObjectId): void {
  waits.made++;
  if (waits.isOpen) screen.progress(SHAPES + (1 - SHAPES) * (waits.made / waits.all), NAMES[id]);
}
/** Each of them on its way to its sharp pictures. */
let sharpening: Map<ObjectId, Promise<void>>;
let pipelines: ScenePipelines;
let scene: ChaseScene;
let sound: ChaseSound;
let speakers: AudioContext;
let soundFiles: SoundFiles;
let echoes: Float32Array<ArrayBuffer>[];
const loop = new FrameLoop((seconds) => {
  camera.aspect = renderer.aspect;
  scene.at(seconds, camera, renderer.look);
  renderer.draw(camera, scene.chase.seconds);
  // Before the first click or key there is no sound, and nothing waits to be heard later.
  if (speakers.state === 'running') sound.at(seconds, scene.chase, camera);
}, profiler, START);

/** On the first visit the glade is seen when its shapes are there, and the chase begins when all shapes of the first world are there and the lion is painted. Its pictures become sharp during the chase, and then come the animals beside the way and the other worlds. */
async function makeObjects(report: (part: number, text: string) => void): Promise<void> {
  const all = [...new Set(SCENE_OBJECTS)];
  objects = await ObjectSource.open(pool, pictures, all);
  const wanted = objects.isFirstVisit ? GLADE_OBJECTS : all;
  report(0, 'The forest');
  const glade = objects.begin(wanted, 'normal', (id, made) => { report(made / wanted.length, NAMES[id]); });
  // The workers go on with these without a pause.
  if (objects.isFirstVisit) rest = objects.begin(REST_OBJECTS, 'calm', heard);
  rest?.catch(() => undefined);
  ({ objects: files, later } = await glade);
  if (!rest || filmWaits()) return;
  // The lion was painted on another visit, so the film begins at once.
  const more = await rest;
  rest = undefined;
  for (const [id, object] of more.objects) files.set(id, object);
  for (const [id, whole] of more.later) later.set(id, whole);
}

/** An object that fails keeps its small pictures for this visit. */
async function sharpen(id: string, whole: Promise<BakedObject>): Promise<void> {
  try { scene.sharpen(await whole); } catch (error) { console.error(`[objects] ${id} stays without its sharp pictures.`, error); }
}

/** The tools of the development drive the game without a player. */
const isDriven = import.meta.env.DEV && navigator.webdriver;
/** The glade lives behind the button. The touch lets the page sound, so the film begins with its first bird. */
async function waitForPlayer(): Promise<void> {
  if (!isDriven) await screen.start();
  await screen.close();
}

/** Every visit begins in the glade where the film will begin. A first visit stays there until the lion is painted. */
const filmWaits = (): boolean => FILM_NEEDS.some((id) => later.has(id));
async function playOverture(): Promise<void> {
  screen.open();
  loop.start();
  const needed = FILM_NEEDS.filter((id) => later.has(id));
  waits.all += needed.length;
  waits.isOpen = true;
  const [more] = await Promise.all([rest!, ...needed.map(async (id) => {
    await sharpening.get(id);
    heard(id);
  })]);
  await waitForPlayer();
  scene.complete(more.objects);
  sound.meet(scene.chase);
  for (const [id, whole] of more.later) sharpening.set(id, sharpen(id, whole));
  scene.finishSharpening();
  loop.show(START);
}

/** The keys come not earlier: the space bar presses the button too. */
function begin(): void {
  listenToKeys(scene.chase.hand.wish);
  screen.hide();
}

/** A world that cannot be built never opens, and the chase stays in the one before it. */
async function makeOtherWorlds(): Promise<void> {
  await Promise.all(sharpening.values());
  for (const [number, world] of ROUND.entries()) {
    const ids = needsOf(world).filter((id) => !files.has(id));
    if (ids.length > 0) scene.open(number, await objects!.whole(ids));
  }
  await pool.run('forget old objects', pictures);
}

/** The page stands still while the browser opens the sound device, so this comes first: the workers and the card load at the same time. */
async function readSound(): Promise<void> {
  speakers = new AudioContext({ latencyHint: 'interactive' });
  [soundFiles, ...echoes] = await Promise.all([readSounds(speakers), ...ECHOES.map((echo) => pool.run('make echo', { ...echo, rate: speakers.sampleRate }))]);
}

function* buildSound(): Generator<void, void> {
  sound = new ChaseSound(new AudioOut(speakers, LOUDNESS), soundFiles, { echoes, chase: scene.chase });
  yield;
  wakeWithPlayer(speakers);
}

async function startRenderer(): Promise<void> {
  const gpu = await openGpu(canvas);
  device = gpu.device;
  pictures = gpu.pictures;
  if (import.meta.env.DEV) startDevTools(new GpuWatch(device, profiler));
  void device.lost.then(({ message }) => {
    loop.stop();
    screen.fail(`The graphics card stopped the game. Load the page again. ${message}`);
  });
  renderer = await Renderer.create(canvas, gpu);
  pipelines = await makeScenePipelines(device, renderer.frameLayout);
}

function* buildScene(): Generator<void, void> {
  scene = new ChaseScene({ device, renderer, files, pipelines, makeLand: (chunk) => pool.run('make land', { chunk, stays: staysNow() }) });
  yield* scene.load();
}

/** Development only: a production build drops this function and the bridge with it. The load does not wait for it. */
function startDevTools(watch: GpuWatch): void {
  const errors: string[] = [];
  device.addEventListener('uncapturederror', ({ error }) => { errors.push(error.message); });
  const debugInfo = () => [
    `url: ${location.href}`,
    `canvas: ${canvas.width}x${canvas.height} at DPR ${devicePixelRatio}`,
    `camera: position ${camera.position.map((n) => n.toFixed(2)).join(' ')}, yaw ${camera.yaw.toFixed(3)}, pitch ${camera.pitch.toFixed(3)}`,
    describeChase(scene.chase, camera),
    profiler.text(), watch.text(), timeline.text(), `GPU errors: ${errors.join('\n') || 'none'}`,
  ].join('\n');
  // For tools/harness/run.mjs.
  Object.assign(globalThis, { chase: { profiler, device, get renderer() { return renderer; }, loop, debugInfo, get hand() { return scene.chase.hand; }, landAt: (seconds: number) => scene.landAt(seconds), watchFrom: (view: Parameters<typeof watchFrom>[0]) => { scene.watch = watchFrom(view); } } });
  void import('./dev/agent-bridge/install.ts').then(({ installAgentBridge }) => installAgentBridge({
    // Drawn in the same task as the read: a GPU canvas is empty after it.
    screenshot: () => { loop.show(); return canvas.toDataURL('image/jpeg', 0.85); },
    debugInfo,
    focus: (to) => { scene.watch = watchFrom(to); },
    pause: (paused) => { if (paused) loop.stop(); else loop.start(); },
    variantContext: () => ({ renderer, scene, look: renderer.look }),
  }, { openKey: 'Enter' }));
}

/** Everything that the game loads is a stage here. Nothing heavy runs outside this list. After it only the other worlds of a first visit are built, in workers. */
const stages: LoadStage[] = [
  { name: 'workers', text: 'Good morning', weight: 1, run: () => pool.ready },
  // First the card: a device that cannot show the game says so before it builds for minutes.
  { name: 'renderer', text: 'The light', weight: 2, run: startRenderer },
  { name: 'objects', text: 'The animals', weight: 30, after: ['renderer'], run: makeObjects },
  { name: 'sound files', text: 'The wind', weight: 1, run: readSound },
  { name: 'scene', text: 'The glade', weight: 1, after: ['objects', 'renderer'], run: buildScene },
  { name: 'sound', text: 'The birds', weight: 1, after: ['scene', 'sound files'], run: buildSound },
  // The loading screen goes only after the GPU finished a real frame.
  { name: 'land', text: 'The land', weight: 3, after: ['scene'], run: () => scene.landAt(START) },
  { name: 'first frame', text: 'The lion', weight: 1, after: ['land', 'sound'], run: async () => { loop.show(filmWaits() || !isDriven ? OVERTURE : START); await device.queue.onSubmittedWorkDone(); } },
];

try {
  await runLoad(stages, { progress: (fraction, text) => screen.progress(objects?.lacks(FILM_NEEDS) ? fraction * SHAPES : fraction, text), begin: (name) => timeline.begin(name), record: timeline.recorder('stage') });
  sharpening = new Map([...later].map(([id, whole]) => [id, sharpen(id, whole)]));
  if (filmWaits()) await playOverture();
  else if (!isDriven) {
    screen.open();
    loop.start();
    await waitForPlayer();
    loop.show(START);
  }
  begin();
  profiler.reset();
  loop.start();
  makeOtherWorlds().catch((error: unknown) => { console.error('[objects] the next world cannot be built, so the chase stays where it is.', error); }).finally(() => { objects!.close(); });
} catch (error) {
  console.error(error);
  screen.fail(`The game could not load. ${error instanceof Error ? error.message : String(error)}`);
} finally {
  timeline.close();
}
