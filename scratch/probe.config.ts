// A server for probes: no live reload and no bridge, so it never touches the game that the user has open. `bunx vite --config scratch/probe.config.ts`
import { defineConfig } from 'vite';

export default defineConfig({ server: { port: 5181, strictPort: true, hmr: false }, worker: { format: 'es' } });
