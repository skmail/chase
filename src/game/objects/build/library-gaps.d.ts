/** What the heron 1.0.0 asks of the maths of the library and does not find there. `tools/objects/library-plugin.mjs` adds it. */
import type { Object3D } from '../../../world-objects/maths/objects.ts';
import type { Quaternion } from '../../../world-objects/maths/turns.ts';

declare module '../../../world-objects/maths/objects.ts' {
  interface Object3D { getObjectsByProperty: (name: string, value: unknown) => Object3D[] }
}
declare module '../../../world-objects/maths/turns.ts' {
  interface Quaternion { conjugate: () => Quaternion }
}
