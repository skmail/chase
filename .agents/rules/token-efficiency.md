---
trigger: always_on

---

# Token efficiency

Context depth × turn count is the bill. Cut both:

- **One-shot lookup (`node tools/q.mjs`)**: never spend 2–4 turns on `grep` → `sed` → `sed`.
  - Files >300 lines: `node tools/q.mjs outline <file>` (symbol/line map), then targeted range reads.
  - Large docs: `node tools/q.mjs doc <file.md> [heading]`.
  - Search + enclosing code in 1 turn: `node tools/q.mjs find <pat> [path]`.
  - Combine multiple lookups in 1 turn: `node tools/q.mjs multi "outline:a.ts" "find:foo@src" "b.ts:10-60"`.
- **Batch parallel calls**: emit independent reads, searches, or edits in one turn. Never call `update_steps` alone; pair it with work and only at step transitions.
- **Compact checks & shots**: run `node tools/q.mjs check [test-cmd]` (1-line PASS or capped errors) and `node tools/q.mjs diff`. Pack multiple screenshots into one ≤1024 px sheet with `node tools/q.mjs sheet <out.jpg> <imgs...>`.
- **Edit in batches, verify once per round**: never tweak→capture→view→tweak 10+ times; combine planned edits (e.g. `edit_file(Edits=[...])`) and verify once at the end of the round.
- **Native edits (Claude)**: read ranges with `Read(offset, limit)` and edit with `Edit`—never `sed` → inline `python3 .write()`.
- **Model tiering**: use `flash`/`flash_lite` (Antigravity) or `haiku`/`sonnet` (Claude) for read-only research, search, log triage, and mechanical sweeps; use `run_workflow` for deterministic fan-out.
- **Context ceiling & `/goal` scoping**: workers hand back at ~150k; main sessions save state to disk and offer `/compact` or a fresh conversation at ~220k (never ride to 300k–512k). In `/goal` or multi-step plans, delegate each independent milestone to a fresh subagent rather than running 100+ calls in one context.
