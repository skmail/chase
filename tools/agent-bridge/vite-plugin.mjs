// Puts the game bridge into the Vite dev server. `apply: 'serve'` keeps it out of a production build.
import { announce, createBridge, PREFIX } from './server.mjs';

/** Agents write variants here. A save must not reload the page and drop what the user looks at. */
const VARIANTS = '/src/dev/variants/';

export function agentBridge() {
  return {
    name: 'agent-bridge',
    apply: 'serve',
    handleHotUpdate(ctx) {
      return ctx.file.includes(VARIANTS) ? [] : undefined;
    },
    configureServer(server) {
      const { root } = server.config;
      server.middlewares.use(PREFIX, createBridge(root));
      server.httpServer?.once('listening', () => {
        const address = server.httpServer.address();
        if (address && typeof address !== 'string') announce(root, address.port);
      });
    },
  };
}
