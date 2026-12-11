# Ledger

Plan fix: design D1 "The parts" and tasks 1.1 and 1.4 say "top-level test or suite" in place of "leaf". The comment of `StyleGuideBuildIo.git` says that `git status` has no pathspec and covers the whole worktree.

UI runs: each `test:ui` run is "not run: UI run" (a later gate runner runs them).

| Task | State | Notes                                                                                                                                                                                                                                                            |
| ---- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | done  | review + re-review clean; UI part: not run: UI run                                                                                                                                                                                                               |
| 2    | done  | review T2-M1 deferred; 2.4 run: the second run prints `reused`                                                                                                                                                                                                   |
| 3    | done  | 3.4 run: 15/15 passed; style-guide shards 118.1, 74.8, 53.2 s (3 shards); count now 4 (gate 2 R2), next gate reruns 3.4                                                                                                                                          |
| 4    | done  | 4.1 run; 4.2 and 4.3 done; failing runs with the new breaks (gate 2 R1) fail: link-retry poll timeout 10000 ms (route with no socket), tasks.motion `run.ticks > 0` received 0 (`moving` always true); tasks.motion 12.9 s before, 12.6-13.4 s after (no saving) |
| 5    | done  | 5.3 UI part: not run: UI run                                                                                                                                                                                                                                     |
| 6    | todo  | all steps need the UI run: not run: UI run (6.1 clean tree only)                                                                                                                                                                                                 |
