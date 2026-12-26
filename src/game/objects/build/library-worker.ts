/**
 * Where each worker of the workshop starts: its name says what it does. All of them are one program, because a builder tells a painter by the source of a function what
 * to paint. In two programs of a finished build the same function has other short names, and then the painter does not know it: leaves would never become sharp.
 */
import { openWorker } from '../../../world-objects/kit/early.ts';

const ROLES = {
  builder: () => import('../../../world-objects/kit/worker.ts'),
  painter: () => import('../../../world-objects/kit/painter.ts'),
  packer: () => import('../../../world-objects/pack/packer.ts'),
};
export type Role = keyof typeof ROLES;

openWorker<never>(ROLES[self.name as Role]);
