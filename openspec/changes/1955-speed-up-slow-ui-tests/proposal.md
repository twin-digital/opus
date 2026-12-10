---
issue: https://github.com/twin-digital/opus/issues/1955
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The owner does not want the UI tests to take so long. In the 48 hours before 2026-12-10 22:00 UTC, the UI runs used 618 of 1722 minutes of the heavy slots. The 12 style-guide shards of the gate used 245 of these minutes. Each shard makes its own build of the style guide, and the shards are not balanced. Some single tests wait for a fixed time or run long steps as one test.

## What Changes

- A new flow script `ui-times.mjs` reads the logs of the receipts of `check-change.mjs`. It prints the slowest specs, the slowest tests, and the time and the overhead of each part.
- The script `scripts/browser-server.ts` of `workbench-app` keeps a style-guide build that has the build key of the tree of the clean worktree. The next run with the same key uses that build and makes no new one. A worktree with changes always gets a new build.
- The gate runs the style-guide tests in fewer shards. The count comes from the measured times after the change #1954 (screenshot tests in CI only).
- The slowest Playwright specs of `workbench-app` get faster: `link-retry.spec.ts` uses the clock of Playwright in place of a real wait of 10 s, and the reads of `tasks.motion.guide.spec.ts` end when their condition is seen.
- Each slow `node --test` test (a test with no subtests, with a median of 10 s or more) of `three-renderers` and `workbench-archive` is split into subtests, one for each step of its guide.
- A comment on #1955 gives the time of a full local UI run before and after the change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The change has `skip_specs: true`: no product behavior changes. The changes are in test scripts, test files, and flow scripts. Each assertion of each test stays.

## Impact

- `nodejs/wishem/docs/flow-scripts/`: new `ui-times.mjs` and its test; `check-change.mjs` (the table `UI_SPLITS`) and its test.
- `nodejs/wishem/docs/flow/scripts.md`: the new script, and the item "Long `test:ui`".
- `nodejs/wishem/workbench-app`: `scripts/browser-server.ts` and a new test of it; `tests/link-retry.spec.ts`; `tests/tasks.motion.guide.spec.ts`; the README section of the browser server.
- `nodejs/wishem/three-renderers/tests/`: `three-renderers.guide.ui.test.ts` and `three-renderers.lifecycle.guide.ui.test.ts`.
- `nodejs/wishem/workbench-archive/tests/`: `godot.ui.test.ts`, `install.guide.test.ts`, `scripts.guide.test.ts`, and `release-assets.guide.test.ts`.
- No product code changes. No change in `.github/`.
