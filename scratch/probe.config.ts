// A server for probes: no live reload and no bridge, so it never touches the game that the user has open. `bunx vite --config scratch/probe.config.ts`
import { defineConfig } from 'vite';
import { bakedObjects } from '../tools/objects/baked-plugin.mjs';

export default defineConfig({ publicDir: 'sounds/public', cacheDir: 'node_modules/.vite-probe', server: { port: 5181, strictPort: true, hmr: false }, plugins: [bakedObjects()], worker: { format: 'es' } });
