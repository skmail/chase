import fs from 'node:fs';
import path from 'node:path';
import { folder } from '../bake/files.mjs';

/** Gives the objects of `bun run bake` to the game while it is developed, so that a test does not build them each time. A production build never has them. */
export const bakedObjects = () => ({
  name: 'baked-objects',
  apply: 'serve',
  configureServer({ middlewares }) {
    middlewares.use('/baked', (request, response) => {
      const file = path.join(folder, path.basename(request.url ?? ''));
      if (!file.endsWith('.bin') || !fs.existsSync(file)) { response.statusCode = 404; response.end(); return; }
      response.setHeader('content-type', 'application/octet-stream');
      fs.createReadStream(file).pipe(response);
    });
  },
});
