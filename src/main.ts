import { showLoadView, addLoadReport } from './dev/load-view/load-view.ts';
import { GpuWatch } from './dev/perf/watch-gpu.ts';
import { describeChase, watchFrom } from './dev/scene/look-at-chase.ts';
import { Camera } from './engine/camera/camera.ts';
import { openGpu } from './engine/gpu/open-gpu.ts';
import { JobPool } from './engine/jobs/job-pool.ts';
import { LoadTimeline } from './engine/load/load-timeline.ts';
import { LoadingScreen } from './engine/load/loading-screen.ts';
import { runLoad, type LoadStage } from './engine/load/run-load.ts';
import { FrameLoop } from './engine/loop/frame-loop.ts';
import { FrameProfiler } from './engine/perf/frame-profiler.ts';
import { Renderer } from './engine/render/renderer.ts';
import { ChaseScene, makeScenePipelines, type SceneFiles, type ScenePipelines } from './game/chase-scene.ts';
import { LATE_AFTERNOON } from './game/look.ts';
import type { Manifest } from './game/objects/baked-file.ts';
import type { ObjectId } from './game/objects/catalogue.ts';
import { OBSTACLE_KINDS } from './game/world/obstacles.ts';
import type { Jobs } from './jobs/registry.ts';

/** The refresh of a 60 Hz screen: the profiler calls a frame slow against it. */
const FRAME_MS = 1000 / 60;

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
let renderer: Renderer;
let files: SceneFiles;
let pipelines: ScenePipelines;
let scene: ChaseScene;
const loop = new FrameLoop((seconds) => {
  scene.at(seconds, camera);
  renderer.draw(camera);
}, profiler);

async function readObjects(): Promise<void> {
  const manifest = await (await fetch('/world/manifest.json')).json() as Manifest;
  const at = (id: ObjectId) => `/world/${manifest[id]}`;
  const [lion, gazelle, land, ...obstacles] = await Promise.all([pool.run('read object', at('lion')), pool.run('read object', at('gazelle')), pool.run('read object', at('land-earth')), ...OBSTACLE_KINDS.map((id) => pool.run('read object', at(id)))]);
  files = { lion, gazelle, land, obstacles };
}

async function startRenderer(): Promise<void> {
  const gpu = await openGpu(canvas);
  device = gpu.device;
  if (import.meta.env.DEV) startDevTools(new GpuWatch(device, profiler));
  void device.lost.then(({ message }) => {
    loop.stop();
    screen.fail(`The graphics card stopped the game. Load the page again. ${message}`);
  });
  renderer = await Renderer.create(canvas, gpu);
  renderer.setLook(LATE_AFTERNOON);
  pipelines = await makeScenePipelines(device, renderer.frameLayout);
}

function* buildScene(): Generator<void, void> {
  scene = new ChaseScene(device, files, pipelines);
  yield* scene.load(renderer, device, files, pipelines);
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
  Object.assign(globalThis, { chase: { profiler, device, get renderer() { return renderer; }, loop, debugInfo, watchFrom: (view: Parameters<typeof watchFrom>[0]) => { scene.watch = watchFrom(view); } } });
  void import('./dev/agent-bridge/install.ts').then(({ installAgentBridge }) => installAgentBridge({
    // Drawn in the same task as the read: a GPU canvas is empty after it.
    screenshot: () => { loop.show(); return canvas.toDataURL('image/jpeg', 0.85); },
    debugInfo,
    focus: (to) => { scene.watch = watchFrom(to); },
    pause: (paused) => { if (paused) loop.stop(); else loop.start(); },
    variantContext: () => ({ renderer, scene, look: LATE_AFTERNOON }),
  }, { openKey: 'Enter' }));
}

/** Everything that the game loads is a stage here. Nothing heavy runs outside this list, and nothing heavy runs after it. */
const stages: LoadStage[] = [
  { name: 'workers', text: 'Loading', weight: 1, run: () => pool.ready },
  { name: 'objects', text: 'Loading', weight: 3, run: readObjects },
  { name: 'renderer', text: 'Loading', weight: 2, run: startRenderer },
  { name: 'scene', text: 'Loading', weight: 1, after: ['objects', 'renderer'], run: buildScene },
  // The loading screen goes only after the GPU finished a real frame.
  { name: 'first frame', text: 'Loading', weight: 1, after: ['scene'], run: async () => { loop.show(); await device.queue.onSubmittedWorkDone(); } },
];

try {
  await runLoad(stages, { progress: (fraction, text) => screen.progress(fraction, text), begin: (name) => timeline.begin(name), record: timeline.recorder('stage') });
  screen.hide();
  profiler.reset();
  loop.start();
} catch (error) {
  console.error(error);
  screen.fail(`The game could not load. ${error instanceof Error ? error.message : String(error)}`);
} finally {
  timeline.close();
}
