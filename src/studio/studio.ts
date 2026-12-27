import { Camera } from '../engine/camera/camera.ts';
import { openGpu, type Gpu } from '../engine/gpu/open-gpu.ts';
import { JobPool } from '../engine/jobs/job-pool.ts';
import { LoadingScreen } from '../engine/load/loading-screen.ts';
import { runLoad, type LoadStage } from '../engine/load/run-load.ts';
import { FrameLoop } from '../engine/loop/frame-loop.ts';
import { FrameProfiler } from '../engine/perf/frame-profiler.ts';
import { Renderer } from '../engine/render/renderer.ts';
import type { BakedObject } from '../game/objects/baked-file.ts';
import { ObjectSource } from '../game/objects/object-source.ts';
import type { Jobs } from '../jobs/registry.ts';
import { EXHIBITS, type Exhibit } from './exhibits.ts';
import { Orbit } from './orbit.ts';
import { About, ObjectList, SettingsPanel, type Version } from './panels.ts';
import { makeStudioPipelines, StudioScene, type StudioPipelines } from './studio-scene.ts';

/** Milliseconds in which the picture goes dark before another object comes: as in studio/index.html. */
const FADE = 180;

const canvas = document.querySelector<HTMLCanvasElement>('#studio')!;
const screen = new LoadingScreen();
const camera = new Camera();
const orbit = new Orbit(canvas);
const pool = new JobPool<Jobs>({
  // Vite finds the worker only when this expression stands here in full.
  spawn: () => new Worker(new URL('../jobs/job-worker.ts', import.meta.url), { type: 'module', name: 'game jobs' }),
  fallback: async () => (await import('../jobs/registry.ts')).jobs,
});
let gpu: Gpu;
let renderer: Renderer;
let pipelines: StudioPipelines;
let scene: StudioScene;
let objects: ObjectSource;
const loop = new FrameLoop((seconds) => {
  camera.aspect = renderer.aspect;
  scene.at(seconds, camera);
  renderer.draw(camera, seconds);
}, new FrameProfiler(1000 / 60), 0);

const about = new About();
/** The object that is wanted. Each new wish has a number, and what comes for an older one is thrown away. */
let current = EXHIBITS[0];
let wish = 0;

/** Shows an object as soon as it has its shape, and gives it its sharp pictures when they are painted. */
async function present(exhibit: Exhibit, number: number, { first, sharp }: { first: BakedObject; sharp?: Promise<BakedObject> }): Promise<void> {
  scene.show(exhibit, first);
  about.tell(exhibit, first.head, scene.walk);
  if (!sharp) { about.working(''); return; }
  about.working('Painting');
  const whole = await sharp;
  if (number !== wish) return;
  scene.sharpen(whole);
  about.working('');
}

/** The object as it is in the game. */
async function open(exhibit: Exhibit): Promise<void> {
  const number = ++wish;
  const isOther = exhibit !== current;
  current = exhibit;
  list.mark(exhibit.id);
  history.replaceState(null, '', `#${exhibit.id}`);
  about.working(`Making ${exhibit.name.toLowerCase()}`);
  if (isOther) panel.clear();
  const [{ objects: made, later }, settings] = await Promise.all([objects.begin([exhibit.id], 'urgent', () => undefined), pool.run('read settings', { object: exhibit.order.object })]);
  if (number !== wish) return;
  if (isOther) {
    canvas.dataset.away = 'true';
    await new Promise((resolve) => { setTimeout(resolve, FADE); });
  }
  await scene.prepare(exhibit);
  if (number !== wish) return;
  const shown = present(exhibit, number, { first: made.get(exhibit.id)!, sharp: later.get(exhibit.id) });
  delete canvas.dataset.away;
  if (isOther || !hasPanel) panel.show(exhibit, settings);
  hasPanel = true;
  await shown;
}
let hasPanel = false;

/** The version that waits while another one is built: only the last one counts. */
let next: Version | null = null;
/** The object of which a version is built. Another one does not wait for it. */
let building: Exhibit | null = null;
async function build(version: Version): Promise<void> {
  next = version;
  const exhibit = current;
  if (building === exhibit) return;
  building = exhibit;
  try {
    while (next && current === exhibit) {
      const { preset, seed, values }: Version = next;
      next = null;
      const number = ++wish;
      about.working('Making your version');
      const { order } = exhibit;
      const { first, sharp } = objects.attempt({ ...order, preset, seed, settings: { ...values }, levels: [order.levels[0]] });
      sharp.catch(() => undefined);
      const made = await first;
      if (number === wish) present(exhibit, number, { first: made, sharp }).catch(report);
    }
  } finally { if (building === exhibit) building = null; }
}

function report(error: unknown): void {
  console.error(error);
  about.working('This one could not be made');
}
const list = new ObjectList((exhibit) => { if (exhibit !== current) { next = null; open(exhibit).catch(report); } });
const panel = new SettingsPanel((version) => {
  next = null;
  (version ? build(version) : open(current)).catch(report);
});
const asked = (): Exhibit | undefined => EXHIBITS.find(({ id }) => id === location.hash.slice(1));
addEventListener('hashchange', () => { const exhibit = asked(); if (exhibit && exhibit !== current) open(exhibit).catch(report); });

async function startRenderer(): Promise<void> {
  gpu = await openGpu(canvas);
  void gpu.device.lost.then(({ message }) => {
    loop.stop();
    screen.fail(`The graphics card stopped the studio. Load the page again. ${message}`);
  });
  renderer = await Renderer.create(canvas, gpu);
  pipelines = await makeStudioPipelines(gpu.device, renderer.frameLayout);
}

const stages: LoadStage[] = [
  { name: 'workers', text: 'Good morning', weight: 1, run: () => pool.ready },
  { name: 'renderer', text: 'The light', weight: 3, run: startRenderer },
  { name: 'first object', text: `The first visit builds it: ${(asked() ?? current).name.toLowerCase()}`, weight: 6, after: ['workers', 'renderer'], run: async () => {
    objects = await ObjectSource.open(pool, gpu.pictures, EXHIBITS.map(({ id }) => id));
    scene = new StudioScene({ device: gpu.device, renderer, pipelines, orbit, makeLand: (chunk) => pool.run('make stage', { chunk }) });
    current = asked() ?? current;
    // Its sharp pictures come while it is seen already.
    await new Promise<void>((resolve, reject) => {
      const seen = (): void => { if (scene.isShown) resolve(); else setTimeout(seen, 30); };
      open(current).catch(reject);
      seen();
    });
  } },
  { name: 'first frame', text: 'The studio', weight: 1, after: ['first object'], run: async () => { loop.show(); await gpu.device.queue.onSubmittedWorkDone(); } },
];

try {
  await runLoad(stages, { progress: (fraction, text) => { screen.progress(fraction, text); } });
  screen.hide();
  loop.start();
  // For scratch/studio-film.mjs and scratch/silhouettes.mjs.
  if (import.meta.env.DEV) Object.assign(globalThis, { film: { loop, orbit, scene: scene!, renderer: renderer! } });
} catch (error) {
  console.error(error);
  screen.fail(`The studio could not load. ${error instanceof Error ? error.message : String(error)}`);
}
