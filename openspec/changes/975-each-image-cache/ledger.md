# Ledger

Sublead apply1. Branch 975-each-image-cache. Merge of origin/main at 1c87ac41 (96ce5582).

## Facts

- The plan review commit 394aaf712 was on `origin/975-each-image-cache` and was merged during T1 (14a3c823e). The T1 review used the current plan.
- #1258 is merged (PR #1601). `image-filters` comes after `generators` in each topic list.
- `.changeset/975-plan.md` is empty. The change needs its changesets before the merge.

## Tasks

- T1: done (da3b833f2). Review: 0 C, 0 I, 2 M (triage.md). Report .superpowers/T1-implementer.txt, review .superpowers/T1-review.txt.
- T1-M1: the text fix of design.md D1 goes with the T2 implementer, as its own commit.
- T2: done (d3f1202c8). Review: 0 C, 1 I, 1 M. T2-I1 fixed by a text-only fix (a7d0d03a2): no re-review, the lead reads its diff. Report .superpowers/T2-implementer.txt, review .superpowers/T2-review.txt.
- T1-M1 fixed (8fa73357b).
- T3: done (ae1f270b, fix 35fb76ab). Review: 0 C, 2 I, 2 M; re-review: closed, 1 new M. Reports .superpowers/T3-implementer.txt, T3-review.txt, T3-rereview.txt.
- Mismatch for the lead: D4 said that a panel shows a failed task. No panel of the workbench page shows a task status. D4 and the topic now name only a view with `TaskStatus`. No feature is added.
- T4: done (59f231d2). Review: 0 C, 0 I, 1 M. Report .superpowers/T4-implementer.txt, review .superpowers/T4-review.txt.
- All tasks are done. Merged origin/main (7df17425, with #1581): build, typecheck, lint, and test pass for the 16 packages of `...@thrashplay/wishem-scripts`. `test:ui` and Node.js 24 not run.
- Next: the lead starts the gate runner (changesets, test guide, `check-change.mjs run --ui`).
- Follow-ups for the lead: T1-M2, T2-M1, T3-M3.
- Ruling (rulings3 R1): accept D4 and the topic `image-filters` as they are at e36dbb6ae; a failed task shows only in a view with `TaskStatus`; no fix in #975.
- Ruling (rulings3 R2, R3, R4): fixed in 8ec82783e. The final review of 8048fc9c8 covers this wave.
- Gate at 8048fc9c8: pass (9 steps, 1 changed: step 3 of the test guide uses --product).
- Final review of 8048fc9c8: 0 C, 2 I, 5 M. Ruling (rulings-final R1 to R7): see reports/975/rulings-final.txt.
