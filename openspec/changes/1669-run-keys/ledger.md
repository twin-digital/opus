# Ledger

Apply of #1669 (change 1669-run-keys). Worktree: `.claude/worktrees/1669-apply`, branch `1669-apply`.

## Tasks

- T1: done (review 0 findings)
- T2: done (review 1 Minor, deferred); step 2.3 screenshot and axe tests: pass in the full test:ui of the gate (22 of 24 parts passed, no baseline change)
- T3: done (review 3 Minor, deferred); browser spec: first gate run failed at the check of `tabindex` of the stage before Run (test code, corrected, not run again: UI run); measurements, failing run, 5 runs, input-map run: not run: UI run (slot busy); the guide steps 1 to 6 passed on a real browser

## Notes

- The plan review left T3-I4: the spec says each run key is prevented, but F10 in a text box keeps its default action. Task 1 makes spec and code agree.
- Each browser test that the sublead could not run is marked "not run: UI run".
