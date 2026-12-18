# Ledger

Apply of #2650 in worktree `.claude/worktrees/2650-apply`, branch `2650-apply`. Sublead run 1 (Tasks 1 to 3).

## Tasks

- Task 1: done, commit 25d779740, review T1-review.txt (0 C, 0 I, 2 M deferred). Finding outside the task: design.md:179 says at least 109 tests in the 4 start files; start.test.ts alone has 100 after Task 1.
- Task 2: done, commit 8353e2016, review T2-review.txt (0 C, 0 I, 1 M deferred). Gap: removing the throw 'the scripts folder does not exist' leaves all cases green (another StartError path covers it).
- Task 3: done, commit a1e25c82e, review T3-review.txt (0 C, 0 I, 2 M deferred). Tasks 4 and 5 remain. Sublead run 1 ends: no gate runner, no final review.
- Task 4: done, commit 0ce71e47e, review T4-review.txt (0 C, 0 I, 1 M deferred). Gaps: two breaks stay uncaught (force false; module state-file guard alone); the saving of e2e-server.modes.test.ts is small (14.8 s before, about 14.4 s after).
- Task 5: done, commit in HEAD~, review T5-review.txt (0 C, 0 I, 1 M deferred). Comments: #2650 issuecomment-7829494778, #2208 issuecomment-7829495071. All 5 tasks done: gate runner and final review next (lead).
- Final review fixes (rulings R1 to R4 of `2650-r2-rulings.txt`): I-1 fixed in `start-in-process.ts` (close waits on the start, not on the timed start) with the new test `start-in-process.test.ts` (failed before the fix: close called 0 times); M-1 Prettier on design.md; M-2 four dependents in design.md, proposal.md, tasks.md; M-3 test clause removed from two changeset bodies.
