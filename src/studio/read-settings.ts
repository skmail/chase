import type { Param, ParamValue } from '../world-objects/kit/contract.ts';

/** What can be set on an object, as plain data. */
export interface Settings { params: Record<string, Param>; /** Each one with the values of all settings. */ presets: Record<string, Record<string, ParamValue>>; groups: [name: string, keys: readonly string[]][] }

/** The generator itself says which settings it has, so no list of them stands here. */
export async function readSettings({ object }: { object: string }): Promise<Settings> {
  const [{ findEntry }, { presetValues }] = await Promise.all([import('../world-objects/kit/library.ts'), import('../world-objects/kit/contract.ts')]);
  const generator = await findEntry(object).load();
  const { params, presets, groups = {} } = generator;
  const named = Object.entries(groups) as [string, readonly string[]][];
  const rest = Object.keys(params).filter((key) => !named.some(([, keys]) => keys.includes(key)));
  return {
    params, presets: Object.fromEntries(Object.keys(presets).map((name) => [name, presetValues(generator, name)])),
    groups: rest.length > 0 ? [...named, ['More', rest]] : named,
  };
}
