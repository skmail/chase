// Where the parts of a face are on a finished animal, in its own metres:   bun scratch/gait/face.ts lion
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { BakedHead } from '../../src/game/objects/baked-file.ts';

const manifest = JSON.parse(fs.readFileSync('public/world/manifest.json', 'utf8')) as Record<string, string>;
for (const id of process.argv.slice(2)) {
  const whole = zlib.gunzipSync(fs.readFileSync(`public/world/${manifest[id]}`));
  const length = whole.readUInt32LE(0);
  const head = JSON.parse(whole.subarray(4, 4 + length).toString()) as BakedHead;
  const lists = whole.subarray(Math.ceil((length + 4) / 16) * 16);
  const places = (name: string) => {
    const part = head.levels[0].parts.find((one) => one.name === name)!;
    const list = (span: readonly [number, number]) => Uint8Array.from(lists.subarray(span[0], span[0] + span[1])).buffer;
    const corners = new Uint32Array(list(part.corners));
    const box = new Float32Array(list(part.part));
    return Array.from({ length: corners.length / 4 }, (_, c) => [box[20] + ((corners[c * 4] & 0xffff) / 65535) * box[25], box[21] + ((corners[c * 4] >>> 16) / 65535) * box[26], box[22] + ((corners[c * 4 + 1] & 0xffff) / 65535) * box[27]]);
  };
  const show = (name: string, some: number[][]) => {
    const low = [0, 1, 2].map((k) => Math.min(...some.map((p) => p[k])));
    const high = [0, 1, 2].map((k) => Math.max(...some.map((p) => p[k])));
    console.log(id, name.padEnd(22), some.length, 'from', low.map((n) => n.toFixed(3)).join(' '), 'to', high.map((n) => n.toFixed(3)).join(' '), 'middle', low.map((n, k) => ((n + high[k]) / 2).toFixed(3)).join(' '));
  };
  const joint = head.rig!.skeleton.find(({ name }) => name === 'head')!.at;
  console.log(id, 'head joint', joint);
  const eyes = places('eye');
  const middle = eyes.reduce((sum, p) => sum + p[2], 0) / eyes.length;
  show('eye right', eyes.filter((p) => p[2] > middle));
  show('eye left', eyes.filter((p) => p[2] < middle));
  const coat = places('coat').filter((p) => p[0] > joint[0] - 0.02);
  show('head', coat);
  const top = coat.filter((p) => p[1] > joint[1] + 0.1 && Math.abs(p[2] - middle) > 0.05);
  show('ear right', top.filter((p) => p[2] > middle));
  show('ear left', top.filter((p) => p[2] < middle));
  // How wide the muzzle is around the mouth, from the front to the back.
  for (let x = joint[0] + 0.3; x > joint[0] + 0.1; x -= 0.02) {
    const wide = [0.93, 0.9, 0.87].map((y) => Math.max(0, ...coat.filter((p) => Math.abs(p[0] - x) < 0.011 && Math.abs(p[1] - y) < 0.013).map((p) => Math.abs(p[2] - middle))).toFixed(3));
    const low = coat.filter((p) => Math.abs(p[0] - x) < 0.011 && Math.abs(p[2] - middle) < 0.02).map((p) => p[1]);
    console.log('  x', x.toFixed(3), 'wide at 0.93 0.90 0.87:', wide.join(' '), 'lowest in the middle', low.length ? Math.min(...low).toFixed(3) : '-');
  }
  // The outline of the middle of the face, from above to below.
  for (let y = joint[1] + 0.2; y > joint[1] - 0.24; y -= 0.02) {
    const row = coat.filter((p) => Math.abs(p[1] - y) < 0.01);
    if (row.length === 0) continue;
    const near = row.filter((p) => Math.abs(p[2] - middle) < 0.012);
    console.log('  y', y.toFixed(2), 'front x', near.length ? Math.max(...near.map((p) => p[0])).toFixed(3) : '-', 'wide', Math.max(...row.map((p) => Math.abs(p[2] - middle))).toFixed(3), 'points', row.length);
  }
}
