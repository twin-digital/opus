# Ledger

Apply of #2666 in worktree `.claude/worktrees/2666-apply`, branch `2666-apply`. Sublead run 1.

## Tasks

- Task 1: done, commit 6000118d8, review T1-review.txt (0 findings).
- Task 2: done, commit 097219f11, review T2-review.txt (0 C, 0 I, 2 M deferred).
- Task 3: done after fix, commit f7d6d5547, ruling 2666-r1-rulings.txt, re-review T3-rereview.txt (0 findings).
- Task 4: done, commit 4b3d450b8, review T4-review.txt (0 findings). PLAN GAP (not a task fault, for the lead): the set judge of all 35 slots sends 35 pictures; construct-manager model-host.ts MAX_IMAGES is 26, so a real submit/evaluate/baseline of all slots fails at judgeSet. design-record.md says no change to the set judge. Needs a decision before Task 5/6. Sublead run 1 ends after 4 tasks; no gate runner, no final review.
- Ruling 2666-r2: set judge limit is issue #2697, out of scope; Tasks 5 and 6 start (sublead run 2).
- Task 5: done, commit f7dcd3692, review T5-review.txt (0 findings). Out of scope, not fixed: compareBaseline reads evaluation.animations with no guard (an old evaluation.json would throw).
- Task 6: done, review T6-review.txt (0 C, 0 I, 2 M deferred). Tasks 1 to 6 done.
