import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Camera, VIEW_FLOATS } from '../src/engine/camera/camera.ts';
import { FrameProfiler } from '../src/engine/perf/frame-profiler.ts';
import type { Counter } from '../src/engine/perf/slow-frame.ts';

const BUDGET = 16;

/** Twelve frames on time, with one of 60 ms. `counter` rises in the frame `shift` frames after the slow one. */
function run(counter?: Counter, amount = 0, shift = 0): FrameProfiler {
  const profiler = new FrameProfiler(BUDGET);
  profiler.scope('draw');
  let now = 1000;
  for (let i = 0; i < 14; i++) {
    profiler.frame(now);
    if (counter && i === 5 + shift) profiler.count(counter, amount, 'thing');
    now += i === 5 ? 60 : BUDGET;
  }
  return profiler;
}

test('frames on time are not slow, and an unknown cause is said to be unknown', () => {
  const { slow } = run();
  assert.equal(slow.length, 1);
  assert.match(slow[0].cause, /nothing in the game/);
});

test('each cause is named', () => {
  assert.match(run('compiles', 1, -2).slow[0].cause, /pipeline compiled during play: thing/);
  assert.match(run('createdKB', 9000, -2).slow[0].cause, /new GPU memory: 8.8 MB, thing/);
  assert.match(run('gpuMs', 50, 3).slow[0].cause, /GPU: a frame took 50.0 ms/);
  assert.match(run('freedHeapKB', 9000).slow[0].cause, /garbage collection/);
});

test('a compile after the slow frame is not its cause', () => {
  assert.match(run('compiles', 1, 2).slow[0].cause, /nothing in the game/);
});

test('lookAt puts the point on the forward ray, also far away in an endless world', () => {
  const camera = new Camera();
  camera.position[0] = 5e6;
  camera.lookAt([5e6 + 3, 4, -12]);
  const rays = new Float32Array(VIEW_FLOATS);
  camera.writeView(rays, 1.6, 0);
  for (const [i, part] of [3 / 13, 4 / 13, -12 / 13].entries()) assert.ok(Math.abs(rays[8 + i] - part) < 1e-6);
  const dot = rays[0] * rays[8] + rays[1] * rays[9] + rays[2] * rays[10] + rays[4] * rays[8] + rays[5] * rays[9] + rays[6] * rays[10];
  assert.ok(Math.abs(dot) < 1e-6);
});

test('the projection agrees with the rays of the pixels, and depth goes from 1 near to 0 far', () => {
  const camera = new Camera();
  camera.yaw = 0.7;
  camera.pitch = -0.3;
  const view = new Float32Array(VIEW_FLOATS);
  camera.writeView(view, 1.6, 0);
  const [x, y, far] = [0.4, -0.8, 30];
  const place = [0, 1, 2].map((k) => (view[8 + k] + view[k] * x + view[4 + k] * y) * far);
  const clip = [0, 1, 2, 3].map((row) => place.reduce((sum, metres, column) => sum + view[12 + column * 4 + row] * metres, view[24 + row]));
  for (const [i, wanted] of [x, y, 0.05 / far].entries()) assert.ok(Math.abs(clip[i] / clip[3] - wanted) < 1e-6, `${i}: ${clip[i] / clip[3]}`);
});
