import { defineConfig } from 'vite';
import { agentBridge } from './tools/agent-bridge/vite-plugin.mjs';
import { bakedObjects } from './tools/objects/baked-plugin.mjs';

export default defineConfig({
  // A fixed port of its own: the tools and the bridge find the game there.
  server: { port: 5180, strictPort: true },
  plugins: [agentBridge(), bakedObjects()],
  // The sounds are a repository of their own. Without them the game is silent, see docs/sounds.md.
  publicDir: 'sounds/public',
  build: { target: 'es2023', rolldownOptions: { input: ['index.html', 'studio/index.html'] } },
  worker: { format: 'es' },
});
