import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
export const folder = path.join(root, 'public/world');
const manifestFile = path.join(folder, 'manifest.json');
/** Count it up when the form of the file changes. */
const FORMAT = 2;

/** The file that each object must have. Its name holds the order, the version of the generator and the form of the file, so an old file is never found. */
export async function wantedFiles() {
  const { CATALOGUE } = await import('../../src/game/objects/catalogue.ts');
  const versions = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'src/world-objects/objects.json'), 'utf8')).map(({ name, version }) => [name, version]));
  return Object.fromEntries(CATALOGUE.map((order) => {
    const hash = createHash('sha256').update(JSON.stringify([FORMAT, versions[order.object], order])).digest('hex').slice(0, 12);
    return [order.id, `${order.id}.${hash}.bin`];
  }));
}

export const missingFiles = (wanted) => Object.entries(wanted).filter(([, file]) => !fs.existsSync(path.join(folder, file))).map(([id]) => id);

/** Names the files that are there, and removes those that nothing asks for any more. */
export function writeManifest(wanted) {
  const there = Object.fromEntries(Object.entries(wanted).filter(([, file]) => fs.existsSync(path.join(folder, file))));
  const keep = new Set(Object.values(wanted));
  for (const file of fs.readdirSync(folder)) if (file.endsWith('.bin') && !keep.has(file)) fs.rmSync(path.join(folder, file));
  fs.writeFileSync(manifestFile, `${JSON.stringify(there, null, 2)}\n`);
}
