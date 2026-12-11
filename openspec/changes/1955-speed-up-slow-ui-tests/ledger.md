# Ledger

Plan fix: design D1 "The parts" and tasks 1.1 and 1.4 say "top-level test or suite" in place of "leaf". The comment of `StyleGuideBuildIo.git` says that `git status` has no pathspec and covers the whole worktree.

UI runs: gate 3 ran them (receipts below).

| Task | State | Notes                                                                                                                                                                                                                                                            |
| ---- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | done  | review + re-review clean; UI part run in gate 3                                                                                                                                                                                                                  |
| 2    | done  | review T2-M1 deferred; 2.4 run: the second run prints `reused`                                                                                                                                                                                                   |
| 3    | done  | 3.4 run (gate 3, head receipt `112b619b-9da567690f05`): 4 style-guide shards 81, 58, 49, 37 s (all under 90 s)                                                                                                                                                   |
| 4    | done  | 4.1 run; 4.2 and 4.3 done; failing runs with the new breaks (gate 2 R1) fail: link-retry poll timeout 10000 ms (route with no socket), tasks.motion `run.ticks > 0` received 0 (`moving` always true); tasks.motion 12.9 s before, 12.6-13.4 s after (no saving) |
| 5    | done  | 5.3 run: part 90.1 s before, 49.8 s after; writer runs 6 before, 2 after                                                                                                                                                                                         |
| 6    | done  | base receipt `2910ae05-1847a7ccdbc5` slot 1409 s, head receipt `112b619b-9da567690f05` slot 920 s; comment: https://github.com/twin-digital/opus/issues/1955#issuecomment-7611297894                                                                             |
