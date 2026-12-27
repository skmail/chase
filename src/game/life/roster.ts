import { CATALOGUE, type ObjectId } from '../objects/catalogue.ts';
import type { Chunk } from '../world/chunk-job.ts';
import { THING_FLOATS } from '../world/chunk-job.ts';
import { CHUNK } from '../world/land.ts';
import { familyIn } from './family.ts';
import { flybyIn } from './flyby.ts';
import { flockAtStart, GROUP_STEP, groupOf, groupsAtStart, membersOf, SKY_STEP, skyGroupOf, type Block, type Member } from './herds.ts';
import { runnersOf, stampedesIn } from './stampede.ts';

/** Metres around a thing of size 1 that no animal comes into. A thing that is not here can be walked through. */
const REACH: Partial<Record<ObjectId, number>> = {
  'forest-oak': 0.9, 'forest-tall': 0.6, 'forest-young': 0.35, 'ancient-oak': 1.7, acacia: 0.6, mangrove: 1, 'swamp-willow': 0.8, 'dead-tree': 0.4,
  'moss-rock': 0.9, 'field-rock': 1, 'red-rock': 1.3, 'red-stack': 4, 'moss-log': 2.4, stump: 1.1,
};
/** Pieces of land that a group must know before it finds its places: a flight goes over the edge of a piece. */
const AROUND = 1;
/** Pieces that are kept. */
const KEPT = 24;

/** Knows the trees and rocks of the pieces of land that are there, and plans each group once from them. */
export class Roster {
  private readonly blocks = new Map<number, Block[]>();
  private readonly planned = new Map<number, Member[]>();
  /** The first piece of land in which a species lives. */
  private readonly since = new Map<number, number>();
  /** After the last piece of land that is there. */
  end = -Infinity;

  comes(species: number, chunk: number): void { this.since.set(species, chunk); }

  /** Reads what stands in a new piece of land. */
  learn({ chunk, things, count }: Chunk): void {
    const found: Block[] = [];
    for (let i = 0; i < count; i++) {
      const o = i * THING_FLOATS;
      const reach = REACH[CATALOGUE[Math.floor(things[o + 7])].id];
      if (reach) found.push({ x: things[o], s: chunk * CHUNK - things[o + 2], reach: reach * things[o + 3] });
    }
    this.blocks.set(chunk, found);
    this.end = Math.max(this.end, chunk + 1);
    for (const old of this.blocks.keys()) if (Math.abs(old - chunk) > KEPT) { this.blocks.delete(old); this.planned.delete(old); }
  }

  /** All animals whose group stands in a piece of land, or null while the land around it is not there. */
  of(chunk: number): readonly Member[] | null {
    const ready = this.planned.get(chunk);
    if (ready) return ready;
    const near: Block[] = [];
    for (let k = -AROUND; k <= AROUND; k++) {
      const some = this.blocks.get(chunk + k);
      if (!some) return null;
      near.push(...some);
    }
    const members: Member[] = groupsAtStart(chunk, CHUNK).flatMap((group) => membersOf(group, near));
    members.push(...flockAtStart(chunk, CHUNK), ...familyIn(chunk * CHUNK, CHUNK, near), ...flybyIn(chunk * CHUNK, CHUNK));
    for (const [step, of] of [[GROUP_STEP, groupOf], [SKY_STEP, skyGroupOf]] as const) {
      for (let cell = Math.floor((chunk * CHUNK) / step) - 1; cell * step < (chunk + 1) * CHUNK; cell++) {
        const group = of(cell);
        if (group && Math.floor(group.s / CHUNK) === chunk) members.push(...membersOf(group, near));
      }
    }
    for (const one of stampedesIn(chunk * CHUNK, (chunk + 1) * CHUNK)) if (Math.floor(one.s / CHUNK) === chunk) members.push(...runnersOf(one));
    const here = members.filter(({ species }) => chunk >= (this.since.get(species) ?? -Infinity));
    this.planned.set(chunk, here);
    return here;
  }
}
