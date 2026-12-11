# Ledger

Apply of #1669 (change 1669-run-keys). Worktree: `.claude/worktrees/1669-apply`, branch `1669-apply`.

## Tasks

- T1: done (review 0 findings)
- T2: done (review 1 Minor, deferred); step 2.3 screenshot and axe tests: pass in the full test:ui of the gate (24 of 24 parts passed, no baseline change)
- T3: done (review 3 Minor, deferred); browser spec: pass after the correction of the check of `tabindex` of the stage before Run; failing run: with `useRunKeys` removed from `RunTool`, the test fails at the status `Running` (restored); 5 runs of the project `run-keys`: 5 pass (3 plain: 6.3 s, 6.0 s, 5.7 s; 2 under `under-load.mjs`: 5.8 s, 6.3 s); project `input-map`, 1 run: 3 passed (8.3 s); measurements (3 runs, on the branch): Run to `Running` 225 to 240 ms, key down to the growth of `x` 114 to 120 ms; the guide steps 1 to 6 passed on a real browser

## Notes

- The plan review left T3-I4: the spec says each run key is prevented, but F10 in a text box keeps its default action. Task 1 makes spec and code agree.
- Each browser test that the sublead could not run is marked "not run: UI run".
- Gate run 3 on db51f482c: GATE pass; receipt db51f482-55304f93a1a0; guide 6/6 pass.
