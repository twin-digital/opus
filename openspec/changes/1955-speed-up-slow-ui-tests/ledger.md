# Ledger

Plan fix: design D1 "The parts" and tasks 1.1 and 1.4 say "top-level test or suite" in place of "leaf". The comment of `StyleGuideBuildIo.git` says that `git status` has no pathspec and covers the whole worktree.

UI runs: each `test:ui` run is "not run: UI run" (a later gate runner runs them).

| Task | State | Notes                                                            |
| ---- | ----- | ---------------------------------------------------------------- |
| 1    | done  | review + re-review clean; UI part: not run: UI run               |
| 2    | done  | review T2-M1 deferred; 2.4 UI part: not run: UI run              |
| 3    | done  | 3.4 UI part: not run: UI run; count stays 3                      |
| 4    | done  | 4.1-4.3 runs: not run: UI run; boxes 4.1-4.3 open                |
| 5    | done  | 5.3 UI part: not run: UI run                                     |
| 6    | todo  | all steps need the UI run: not run: UI run (6.1 clean tree only) |
