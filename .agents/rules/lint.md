# Lint rules (every agent)

Code in `src/`, `tests/` and `tools/` must meet these rules. `scratch/` is exempt, and so is `src/world-objects/` (sources of the world
library, never edited here).
The engine is oxlint (`.oxlintrc.json`), plus structure checks in `tools/lint/structure.mjs`.

| Rule | Limit |
|---|---|
| File length | 500 code lines (a `*.wgsl.ts` shader: 1000). Comments and blank lines are free. |
| Function length | 80 code lines |
| Parameters | 5. On a hot path, pass a reused scratch struct. |
| Nesting depth | 4 |
| Cyclomatic complexity | 15 |

- **Layers:** the core layer (`tools/lint/layers.json`) must not import from the layers above it.
- **Names:** code files and folders are kebab-case. A `src/` folder holds at most 20 source files.
- **Modules:** no default exports (config files exempt), no import cycles, no `any`, no unused variables (`_` prefix keeps one).
- **No debt:** `tools/lint/baseline.json` stays empty. Every finding fails, in old files too.
- **Never** add to `baseline.json`, loosen `.oxlintrc.json` or `layers.json`, or run `--init` to pass. Ask the user.
- When you replace something, move all callers and delete the old code in the same change.
- One file per render pass and one file per shader stage. A file that grows past the limit is split by
  responsibility in the same change, with no behaviour change.

Commands: `bun run lint` (changed files), `bun run lint:all -- --summary` (worklist).
Hooks: Claude gets the findings after each edit and again at Stop. Antigravity gets them before its next step. **Codex has no hook here:
run the lint command yourself before you finish.**
