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
import { ChaseScene, FIRST_OBJECTS, makeScenePipelines, SCENE_OBJECTS, type SceneFiles, type ScenePipelines } from './game/chase-scene.ts';
import { START } from './game/chase/entrance-times.ts';
import type { ObjectId } from './game/objects/catalogue.ts';
import { NAMES } from './game/objects/names.ts';
import { listenToKeys } from './game/keys.ts';
import { ChaseSound, ECHOES, readSounds, type SoundFiles } from './game/sound/chase-sound.ts';
import { needsOf } from './game/world/needs.ts';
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

/** Each object that is built has five workers of its own and needs much memory, and a phone closes a page that takes too much. */
const mostBuilders = (): number => (pictures === 'phone' ? 1 : Math.min(Math.max(Math.floor((navigator.hardwareConcurrency || 2) / 3), 1), 4));

async function build(wanted: readonly ObjectId[], builders: number, report?: (part: number, text: string) => void): Promise<SceneFiles> {
  const made: SceneFiles = new Map();
  const ids = [...wanted];
  const next = async (): Promise<void> => {
    for (let id = ids.shift(); id; id = ids.shift()) {
      report?.(made.size / wanted.length, `Making ${NAMES[id]} · ${made.size + 1} of ${wanted.length}`);
      made.set(id, await pool.run('make object', { id, pictures }));
    }
  };
  await Promise.all(Array.from({ length: builders }, next));
  return made;
}

/** The first visit builds the first world here, which takes a while, and the others during the chase. The next visits find all of them on the device. */
async function makeObjects(report: (part: number, text: string) => void): Promise<void> {
  const all = [...new Set(SCENE_OBJECTS)];
  const missing = await pool.run('find missing objects', { ids: all, pictures });
  files = await build(missing.length > 0 ? FIRST_OBJECTS : all, mostBuilders(), report);
}

/** During the chase, with half of the builders: the pictures go first. A world that cannot be built never opens, and the chase stays in the one before it. */
async function makeOtherWorlds(): Promise<void> {
  for (const [number, world] of ROUND.entries()) {
    const ids = needsOf(world).filter((id) => !files.has(id));
    if (ids.length > 0) scene.open(number, await build(ids, Math.max(Math.floor(mostBuilders() / 2), 1)));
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
  listenToKeys(scene.chase.hand.wish);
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
  { name: 'workers', text: 'Waking up the workshop', weight: 1, run: () => pool.ready },
  // First the card: a device that cannot show the game says so before it builds for minutes.
  { name: 'renderer', text: 'Preparing the light', weight: 2, run: startRenderer },
  { name: 'objects', text: 'Making the animals', weight: 30, after: ['renderer'], run: makeObjects },
  { name: 'sound files', text: 'Listening to the wind', weight: 1, run: readSound },
  { name: 'scene', text: 'Setting the stage', weight: 1, after: ['objects', 'renderer'], run: buildScene },
  { name: 'sound', text: 'Tuning the drums', weight: 1, after: ['scene', 'sound files'], run: buildSound },
  // The loading screen goes only after the GPU finished a real frame.
  { name: 'land', text: 'Laying out the land', weight: 3, after: ['scene'], run: () => scene.landAt(START) },
  { name: 'first frame', text: 'The lion is ready', weight: 1, after: ['land', 'sound'], run: async () => { loop.show(); await device.queue.onSubmittedWorkDone(); } },
];

try {
  await runLoad(stages, { progress: (fraction, text) => screen.progress(fraction, text), begin: (name) => timeline.begin(name), record: timeline.recorder('stage') });
  screen.hide();
  profiler.reset();
  loop.start();
  makeOtherWorlds().catch((error: unknown) => { console.error('[objects] the next world cannot be built, so the chase stays where it is.', error); });
} catch (error) {
  console.error(error);
  screen.fail(`The game could not load. ${error instanceof Error ? error.message : String(error)}`);
} finally {
  timeline.close();
}
