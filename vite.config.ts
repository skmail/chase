import { defineConfig } from 'vite';
import { agentBridge } from './tools/agent-bridge/vite-plugin.mjs';
import { bakedObjects } from './tools/objects/baked-plugin.mjs';
import { missingInLibrary } from './tools/objects/library-plugin.mjs';

export default defineConfig({
  // A fixed port of its own: the tools and the bridge find the game there.
  server: { port: 5180, strictPort: true },
  plugins: [agentBridge(), bakedObjects(), missingInLibrary()],
  build: { target: 'es2023' },
  worker: { format: 'es', plugins: () => [missingInLibrary()] },
});
