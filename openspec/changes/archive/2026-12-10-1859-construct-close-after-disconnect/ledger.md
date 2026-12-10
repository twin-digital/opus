# Ledger

Worktree: `.claude/worktrees/1859-apply`, branch `1859-apply`.

Note: `design.md` named #1858 as open. #1942 fixed it. The line "Other work and open bugs" is corrected in this change.

UI tests: not run: UI run (a later gate runner runs them). This change has none.

| Task | Status | Notes                                                                     |
| ---- | ------ | ------------------------------------------------------------------------- |
| T1   | done   | review 0 findings; commit of the implementer                              |
| T2   | done   | review 0 findings; commit 93e8f452d (implementer), see T2-implementer.txt |

Red proof of Task 2: with `launchers.ts` of the parent of 0122d780e (close only), the test "gives ended when the old process ends after a disconnect before its close" fails on its limit (20 s). The other 32 tests of `launchers.restart.test.ts` pass. The file is restored.
