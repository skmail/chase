#!/usr/bin/env node
// MCP server `world`, the library of 3D objects. It lives outside this project: WORLD_MCP in `.env` is the path of its server.ts, see `.env.example`.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const env = join(import.meta.dirname, '../.env');
if (existsSync(env)) process.loadEnvFile(env);
const server = process.env.WORLD_MCP;
if (!server || !existsSync(server)) {
  console.error('The world library is not set up: put WORLD_MCP=<path of its mcp/server.ts> into .env. The game itself does not need it.');
  process.exit(1);
}
await import(pathToFileURL(server).href);
