import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
export const folder = path.join(root, '.baked');
const manifestFile = path.join(folder, 'manifest.json');

/** The file that each object must have. */
export async function wantedFiles() {
  const { CATALOGUE } = await import('../../src/game/objects/catalogue.ts');
  const { fileNameOf } = await import('../../src/game/objects/file-name.ts');
  return Object.fromEntries(await Promise.all(CATALOGUE.map(async (order) => [order.id, await fileNameOf(order)])));
}

export const missingFiles = (wanted) => Object.entries(wanted).filter(([, file]) => !fs.existsSync(path.join(folder, file))).map(([id]) => id);

/** Names the files that are there, and removes those that nothing asks for any more. */
export function writeManifest(wanted) {
  const there = Object.fromEntries(Object.entries(wanted).filter(([, file]) => fs.existsSync(path.join(folder, file))));
  const keep = new Set(Object.values(wanted));
  for (const file of fs.readdirSync(folder)) if (file.endsWith('.bin') && !keep.has(file)) fs.rmSync(path.join(folder, file));
  fs.writeFileSync(manifestFile, `${JSON.stringify(there, null, 2)}\n`);
}
