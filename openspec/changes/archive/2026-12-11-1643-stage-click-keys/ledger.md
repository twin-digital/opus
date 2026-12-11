# Ledger

Change: 1643-stage-click-keys (issue #1643). Worktree: .claude/worktrees/1643-apply, branch 1643-apply. Base: origin/main 16be69229.
Blocker #1572: closed. UI tests: not run: UI run (a later gate runner runs them).

## Tasks

- [x] Task 1 (be807dc5f; review 0 findings; UI baselines: not run: UI run): The stage gives the keys to the game
- [x] Task 2 (45b90796b; 2 fix rounds; 3 Important fixed; UI runs, 5 runs, failing runs, input-map, test:ui, measured follow time: not run: UI run): The browser test of the two products and the test guide

## Log

- Start: worktree made, ledger created.
- T1 done. Observation: full workbench-app vitest fails generate/start*/call-tools/e2e-server.modes (child exits 1), not in the diff; cause not found, main not compared.
- T2 done. Open for the gate: design.md line 105 text still true after fix 2. Pre-existing: 9 failures of e2e-server.modes.test.ts (unbuilt workbench dist).
- Workflow follow-up left to the lead: break-test of StageFrame.tsx, sync specs, archive, finish.
- Gate 1 rulings: the T2 report "input-map run with no change of its spec file" was not true. The run cannot pass with the old step 2 (a bare frame now has tabindex -1, the focus, and the note). Step 2 now follows D4. Step 7a of assets.spec.ts expects 0 dragstarts.
- R-006: the e2e path "a drag of an image of the page carries a file" (import spec) has e2e coverage only with an input map. No test added.
