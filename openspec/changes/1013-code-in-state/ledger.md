# Ledger of #1013

Sublead 1. Branch 1013-code-in-state. Base of the run: c88f7640. Rules file of children: `.superpowers/rules-1013.md`.

The IDs of findings of Tasks 3a and 3b use the prefix `T3-` and share one number sequence (the triage check needs digits only). Task 3a used I1, M1 to M11. Task 3b used I2, M12 to M22.

| Task | Status                                  | Head     | Notes                                                                                                                                                                                                                                                          |
| ---- | --------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | done, re-review clean                   | 4bbc3909 | I1, M2 fixed; M1 deferred. Reports in `.superpowers/t1-*.txt`.                                                                                                                                                                                                 |
| 2    | done, re-review clean                   | 6cfe28e0 | I1, I2, M1, M2 fixed; M3 deferred (spec gap). Reports in `.superpowers/t2-*.txt`. Node.js 26 only (no real processes).                                                                                                                                         |
| 3a   | done, re-review clean                   | 81458549 | I1, M1 to M7 fixed; M8 to M11 deferred (spec silent). Node.js 24 and 26. Reports in `.superpowers/t3a-*.txt`.                                                                                                                                                  |
| 3b   | done, re-review clean                   | ab9d77ee | I2, M16 to M20 fixed; M12 to M15, M21, M22 deferred. Node.js 24 and 26. Reports in `.superpowers/t3b-*.txt`.                                                                                                                                                   |
| 4a   | done, re-review clean                   | 9372fb21 | I1-I4, M7, M8, I9, I10 fixed; M6 deferred; I5 escalated (plan fault: break "readOnly ignored in step 5" cannot fail). Reader is a worker thread (onCommitStep is sync). Node.js 24 and 26. Reports `.superpowers/t4a-*.txt`. Next: 4b; IDs T4- continue at 12. |
| 4b   | done, re-review clean, T4-I13 escalated | c7ebaa99 | I12, I14, I22, M15-M17, M20 fixed; M18, M19, M21 deferred; I13 escalated (spec says one line for a FIFO, code prints two; lines list has both). Node.js 24 and 26. Reports `.superpowers/t4b-*.txt`. Next: 4c; IDs T4- continue at 23.                         |

Lead decision (2026-12-03), T4-I5: D5 step 2 already says that step 5 gets no path of a folder that is only read. The break "`readOnly` is ignored in step 5" is a plan fault and is removed from 4.1 and 4.5. Step 5 has no guard of its own; Task 4b removes the guard of 4a if one exists. T4-M6: 4.1 now says "no `null`", as the spec does.

Lead decision (2026-12-03), T4-I13: the spec wins ("one line that names the file"). A path that a job holds and that already got a line in that job (for example "not kept" for a FIFO) gets no "is not written" line in the same job. The next sublead fixes this first (a fixer with a failing test that pins one line, and a re-review), then runs 4c.

Sublead 2 (2026-12-03): T4-I13 fixed (15cfb3cf), T4-I23 fixed (098ba138), re-review clean (`.superpowers/t4-i13-rereview.txt`, `t4-i23-rereview.txt`). IDs T4- continue at 24 for 4c.

| 4c | done, re-review clean | 70792763 | I24-I26, M27 fixed; M28-M30 deferred. Node.js 24 and 26. Kill tests run src (no dist). Reports `.superpowers/t4c-*.txt`. Next: 5; IDs `T5-`. |

| 5 | done, stop: T5-I1 and T5-I7 escalated | 1d68ead2 | I2, I6, M2 fixed; M1, M3 deferred; I1 (plan fault: no test of a refused type after stop can fail) and I7 (design choice: retry of a watch of a folder made after the start) escalated. Node.js 24 and 26. Reports `.superpowers/t5-*.txt`. Next: 6. |

- Lead decision T5-I1: the scenario "a refused type after `hub.stop()`" leaves 5.1. `hub.stop()` closes the link first, so no test of it can fail. The kept test has an honest name.
- Lead decision T5-I7: no retry of the watch of a views folder that is made after the start. The spec is silent, and the behavior is the same as before the change. It is on #1175 for the final review. The next sublead starts at Task 6.

Sublead 3 (2026-12-03):

| 6 | done, re-review clean | see ship | I1-I4 fixed; M1, M2 deferred. Lead check: rule 3 sends only `loaded`, right. Node.js 24 and 26. Reports `.superpowers/t6-*.txt`. IDs `T7-` next. |

| 7 | done, review clean (4 Minor) | see ship | M1-M4 deferred. Node.js 24 and 26. Child tests run dist: build update and construct-manager first. Reports `.superpowers/t7-*.txt`. IDs `T8-` next. |

| 8 | done, re-review clean | see ship | I1-I4, M1-M3, M6, M9 fixed; M4, M5, M7, M8 deferred. T8-I4: lead edited the spec text of "A rewind that starts a product construct" (Run = stop then start). project.guide needs Node.js 26 (fails at install on 24). IDs `T9-` next. |

| 9 | done, re-review clean, T9-I3 escalated | see ship | I1, M1 fixed; M2 deferred; I3 (one unreproduced flake of start.scripts.child.test.ts, SIGTERM during the hold) escalated. Node.js 24 and 26; project.guide only on 26. Merged origin/main (#1181, #1182) clean after Task 8. Tasks 6 to 9 done. |

- Lead decision T8-I4: accepted. A failed construct needs `constructs/stop` then `constructs/start` (Run button, `construct-manager/README.md`); the delta spec text says so.
- Lead decision T9-I3: not reproduced in 16 runs; filed as Bug #1188. The final review checks `scripts/start.ts` on SIGTERM.
