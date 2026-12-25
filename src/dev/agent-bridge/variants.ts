import type { Variant } from './types.ts';

interface Entry { module: string; label: string; variant: Variant }
interface VariantSet { id: string; entries: Entry[]; active: Entry | null; undo: (() => void) | null }

async function load(module: string): Promise<Variant> {
  const { variant } = (await import(/* @vite-ignore */ `/${module}?t=${Date.now()}`)) as { variant?: Variant };
  if (typeof variant?.apply !== 'function') throw new Error(`${module} must export const variant = { label, apply(context) }`);
  return variant;
}

/** Live alternatives. At most one of a set is on at a time, and the original always comes back. */
export class Variants {
  private readonly sets = new Map<string, VariantSet>();

  constructor(private readonly context: () => unknown, private readonly changed: () => void) {}

  list(): readonly Readonly<VariantSet>[] {
    return [...this.sets.values()];
  }

  /** Loads the file, or loads it again, without showing it. */
  async add(setId: string, module: string, label?: string): Promise<Entry> {
    const variant = await load(module);
    const set = this.sets.get(setId) ?? { id: setId, entries: [], active: null, undo: null };
    this.sets.set(setId, set);
    let entry = set.entries.find((e) => e.module === module);
    if (!entry) set.entries.push((entry = { module, label: '', variant }));
    entry.variant = variant;
    entry.label = label ?? variant.label ?? module;
    this.changed();
    return entry;
  }

  /** Shows one entry of a set. `null` is the original. */
  async show(setId: string, entry: Entry | null): Promise<void> {
    const set = this.sets.get(setId);
    if (!set) return;
    this.restore(set);
    try {
      if (!entry) return;
      const undo = await entry.variant.apply(this.context());
      if (typeof undo !== 'function') throw new Error(`${entry.module}: apply must return the undo function`);
      set.undo = undo;
      set.active = entry;
    } finally {
      this.changed();
    }
  }

  isActive(setId: string, entry: Entry): boolean {
    return this.sets.get(setId)?.active === entry;
  }

  clear(setId?: string): number {
    const chosen = this.list().filter((s) => setId === undefined || s.id === setId);
    for (const set of chosen) {
      this.restore(set as VariantSet);
      this.sets.delete(set.id);
    }
    this.changed();
    return chosen.length;
  }

  private restore(set: VariantSet): void {
    const { undo } = set;
    set.undo = null;
    set.active = null;
    undo?.();
  }
}
