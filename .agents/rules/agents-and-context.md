# Agent and context rules

Context depth times turn count is the bill. Keep both small.

- Main session: save state to `docs/plan.md` and start a fresh session at the task boundary, or at about 200k.
- Worker: one plan step, one brief, hand back at about 150k with a `CAP:` note in `.harness/notes/<step>.md`.
  Start a fresh worker for the same step. Never resume a capped worker.
- Never run a headless agent (`claude -p`, `agy -p`, `gemini -p`) unless the user starts it.
- At most 2 subagents at once. A subagent keeps bulk out of the main context: give it a lean prompt and a stated end.
- Read narrowly: `node tools/q.mjs outline <file>`, then a range. Never read a whole file over 300 lines.
- Never re-read an unchanged file. Never read an image over 1280 px.
- One tool call per independent lookup, batched in one turn. Never `grep` then `sed` then `sed`.
- Edit in batches and verify once per round. Never tweak, capture, view, tweak ten times.
- Read-only research, search and log triage go to the cheap model (`haiku`, `sonnet`, `flash`).
- Never use `git add -A`, `git stash`, `git reset --hard` or `git checkout -- <file>` beside a peer agent.
  Commit path-scoped: `git commit -m "..." -- <paths>`. Never push unless the user asks.
- Probes run on their own server or build without live reload, never on the user's running game. Kill every process you start.
- Tests never start the user's own Chrome app: macOS then takes the hidden test for the open Chrome, and the user cannot open a window. Use
  the browser of Playwright (`channel: 'chromium'`), and close it at the end, also after an error.
- Check `df -h` before any worktree or large capture. A full worktree of a big repo fills the disk.
- Nothing is lost: a hook takes a snapshot before each edit of Claude and Antigravity. `node tools/harness/snap.mjs list`, then
  `restore <id> <path>`. Codex has no hook here: run `node tools/harness/snap.mjs` before a large change.

## Game messages

- A line that starts with `[from game]` comes from the user inside the running game. Open the named screenshot and debug file, and only
  the newest pair. Start from the object and source file in the debug report, not from a search.
- `NO visual tests` in the line means: take no screenshots. The user looks.
- Use the MCP server `game` to look at the running game, and to show alternatives live (`game_show_variant`) when the user must choose.
  When the user presses Keep, put the choice into the real code and delete the variant files.
