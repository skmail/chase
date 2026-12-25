# Game bridge

Connects the running game with Claude Code, Antigravity and Codex. Development only: a release build must not contain it.

```mermaid
flowchart LR
  A[Agent] -- MCP tool --> M[mcp.mjs] -- POST /push --> S[server.mjs]
  S -- GET /events, one JSON per line --> G[Game] -- POST /reply --> S
  G -- POST /send --> S -- types one line --> T[Agent's terminal session]
```

| File | Role |
|---|---|
| `server.mjs` | The bridge. Run it alone (`node tools/agent-bridge/server.mjs`), or mount its handler in a dev server |
| `mcp.mjs` | MCP server `game`. All three agents start it from the project config |
| `terminal.mjs` | Finds agent sessions and types into one. iTerm2 on macOS. Replace this file for another terminal |
| `agents.mjs` | The agents, their commands and their skill folders |

## Join from any engine or language

The address is in `.harness/agent-bridge/server.json` (`url`). All paths start with `/__agent`. Every request carries the header
`X-Agent-Bridge: 1`. The bridge answers only to this computer.

1. Keep `GET /events` open. Each line is one JSON message `{ id, type, ... }`. Skip empty lines. Connect again when it closes.
2. Do the work on the game's main loop.
3. Answer with `POST /reply`: `{ id, ok: true, result: "text", image?: "data:image/jpeg;base64,..." }` or `{ id, ok: false, error: "text" }`.

| `type` | Fields | The game does |
|---|---|---|
| `screenshot` | | renders one frame and returns it in `image`, at most 1024 px wide |
| `debug_info` | | returns a text report |
| `focus` | `object`, or `lookAt` with an optional `position` | moves the camera |
| `notify` | `title`, `message` | shows a short message |
| `variant` | `set`, `module`, `label`, `message`, `showNow` | loads an alternative that can be undone |
| `clear` | `set` or nothing | undoes the variants |

Start with `screenshot` and `debug_info`. Answer `ok: false` with a clear text for a type that the game does not support.

To send a message from the game to an agent: `GET /sessions` lists the open sessions, `GET /skills?session=ID` their skills, and
`POST /send` takes `{ sessionId, message, skill?, screenshot?, debug?, visualTests? }`. Without `sessionId` the answer holds the line
for the clipboard. `POST /new` with `{ agent: "claude" | "antigravity" | "codex" }` opens an interactive session.

## What makes the debug report useful

The agent must find the code from the report without a search. Put in: scene and seed, camera, the object at the centre of the view with
its name and the source file that made it, the frame profiler's last hitches with their causes, and recent errors.

## Safety

`/send` types into a terminal. The bridge checks the peer address, the host name, the origin and the header. Never bind it to the network,
and never weaken these checks to reach it from a phone.
