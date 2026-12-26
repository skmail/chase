import type { Camera, Vec3 } from '../../engine/camera/camera.ts';
import type { Chase } from '../../game/chase/chase.ts';
import { chaseCar } from '../../game/chase/chase-car.ts';
import type { Runner } from '../../game/chase/runner.ts';

/** Metres. An animal is a ball of this size around its middle, for the question what the camera looks at. */
const BODY = { radius: 0.8, height: 0.75 };

const SOURCES = { lioness: 'the lioness, id lioness in src/game/objects/catalogue.ts', lion: 'the lion, id lion in src/game/objects/catalogue.ts', gazelle: 'the gazelle, id gazelle in src/game/objects/catalogue.ts' } as const;
type Name = keyof typeof SOURCES;
const names = Object.keys(SOURCES) as Name[];

/** Metres from the camera to an animal in the middle of the view, or Infinity. */
function inMiddle({ position: [x, y, z], yaw, pitch }: Camera, { s, x: own, y: ground }: Runner): number {
  const [dx, dy, dz] = [own - x, ground + BODY.height - y, -s - z];
  const along = -dx * Math.sin(yaw) * Math.cos(pitch) + dy * Math.sin(pitch) - dz * Math.cos(yaw) * Math.cos(pitch);
  return along > 0 && dx * dx + dy * dy + dz * dz - along * along < BODY.radius ** 2 ? along : Infinity;
}

/** For the debug report of the bridge. */
export function describeChase(chase: Chase, camera: Camera): string {
  const [seen] = names.map((name) => ({ name, far: inMiddle(camera, chase[name]) })).filter(({ far }) => far < Infinity).sort((a, b) => a.far - b.far);
  const rest = camera.pitch < 0 ? 'the ground, src/game/land/ground.wgsl.ts' : 'the sky, src/engine/render/sky.wgsl.ts with the look in src/game/look.ts';
  return [
    `centre of the view: ${seen ? `${SOURCES[seen.name]}, ${seen.far.toFixed(1)} m away` : rest}`,
    `chase: ${chase.gap.toFixed(2)} m from nose to rump, ${names.map((name) => `${name} at ${chase[name].s.toFixed(1)} m, step ${chase[name].phase.toFixed(2)}`).join(', ')}`,
  ].join('\n');
}

/**
 * A camera of the tools that goes along with the chase. An object is seen from its right side, and `position` and `lookAt` are metres from the
 * middle of the chase: x to the right, y up, z back. Without anything the camera of the game comes back.
 */
export function watchFrom({ object, position, lookAt }: { object?: string; position?: number[]; lookAt?: number[] }): (camera: Camera, chase: Chase) => void {
  if (object && !names.includes(object as Name)) throw new Error(`There is no object '${object}'. There are: ${names.join(', ')}.`);
  if (!object && !position && !lookAt) return chaseCar;
  const from = position ?? [3.2, 0.9, 0];
  const to = lookAt ?? [0, 0.7, 0];
  const target: Vec3 = [0, 0, 0];
  return (camera, chase) => {
    const { s, x, y } = object ? chase[object as Name] : { s: chase.s, x: (chase.lion.x + chase.gazelle.x) / 2, y: chase.lion.y };
    const middle = [x, y, -s];
    for (let k = 0; k < 3; k++) {
      camera.position[k] = middle[k] + from[k];
      target[k] = middle[k] + to[k];
    }
    camera.lookAt(target);
  };
}
