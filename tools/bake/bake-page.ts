/** Runs in the browser of `bun run bake`: builds one object as the game does, and hands the file to the runner. */
import { packBaked } from '../../src/game/objects/baked-file.ts';
import { buildObject } from '../../src/game/objects/build/build-object.ts';
import { CATALOGUE } from '../../src/game/objects/catalogue.ts';

declare global { function saveBaked(id: string, base64: string): Promise<void> }

Object.assign(globalThis, {
  async bakeOne(id: string): Promise<string> {
    const made = await buildObject(CATALOGUE.find((order) => order.id === id)!);
    const bytes = await packBaked(made);
    const text = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve((reader.result as string).split(',')[1]); reader.readAsDataURL(new Blob([bytes])); });
    await saveBaked(id, text);
    const { min, max, levels } = made.head;
    return `${[0, 1, 2].map((k) => (max[k] - min[k]).toFixed(2)).join(' x ')} m, triangles ${levels.map(({ triangles }) => triangles).join(' / ')}`;
  },
});
