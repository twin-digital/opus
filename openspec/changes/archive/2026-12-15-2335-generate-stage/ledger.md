# SDD ledger — plan: openspec/changes/2335-generate-stage/tasks.md

- Worktree .claude/worktrees/2335-apply, branch flow/2335-apply. No push, no PR, no gate, no final review.
- Pre-flight: the plan fits the code of main (#2334 merged, #2318 closed). Issue comment (step 6.2a) is in tasks.md.
- Ruling: the Asset files that Task 3 lists are written in step 4.6 (Task 4) — 4.6 names the work — cost if wrong: one file move.

Task 1: started (base 3ee86993c)
Task 1: implemented 878491f40, review T1-I1 T1-I2 (.superpowers/T1-review.txt); fix round 1 56583031e, re-review T1-I3 T1-I4 (.superpowers/T1-rereview.txt).
Task 1: NOT complete. STOP at T1-I4 (the correction changes a delta spec; the lead decides). T1-I3 is open for fix round 2 (.superpowers/T1-rereview.txt gives a possible correction). Boxes 1.1 to 1.4 are ticked.

- Ruling: construct-manager joins Task 1 (T1-I1): the spec gives a partial task 10 s in each host — cost if wrong: revert one commit part.
- Next: rule on T1-I4, one fixer for T1-I3 and T1-I4, re-review, then Tasks 2 to 7. Briefs of Tasks 1 to 4 are in .superpowers/sdd/tasks/.
- Ruling: T1-I4 accepted (delta spec text) and T1-I3 fixed in fix round 2 (reports/2335/2335-1-rulings.txt) — see the rulings file — cost if wrong: revert one commit.

Task 1: fix round 2 applied for T1-I3 and T1-I4. A re-review of T1-I3 is necessary.
Task 2: started (base bd3ff9c12), implemented 0e7efffe9.

- Ruling: the fake service gives the fixed usd 0.08 in each answer (the value of the cost scenarios) — with 0, test guide step 5 cannot pass — cost if wrong: one constant.
- Ruling: the bin --hold needs no release control — guide steps 4 to 10 are the browser test, which uses release() and hold() — cost if wrong: one bin option.
  Task 1: complete (commits 3ee86993c..bd3ff9c12, T1-I3 re-reviewed; reports/2335/rereview-t1-2.txt).
  Task 2: fix b399af7b6 (T2-I1, T2-I2), re-reviewed (.superpowers/T2-rereview.txt).
  Task 2: NOT complete. STOP at T2-I3: the correction changes a delta spec; the lead decides. Boxes 2.1 and 2.2 are ticked.
- Next: rule on T2-I3 (a `## MODIFIED Requirements` section in the delta spec of the fake service, text only, no re-review), then Tasks 3 to 7.

## Sublead 2335c

- Text rulings R1, R2-G1 to R2-G4 applied in cd01c5aa3 (T2-I3 fixed, no re-review). R2-G5 goes into the brief of Task 6.
  Task 2: complete (commits bd3ff9c12..cd01c5aa3).
  Task 3: started (base d020be909)
  Task 3: complete (commits d020be909..bd74ac379, re-reviewed). T3-M4: the spec (refine runs to count) holds over the sketch; for Task 5 the lead can rule.
  Task 4: started (base aa99aa45b)
  Task 4: implemented 2b5efc5ea..7b4859cce, review .superpowers/T4-review.txt. Boxes 4.1 to 4.7 are ticked.
  Task 4: NOT complete. STOP at T4-I1 (ReferenceArg of the design Interfaces cannot express an item that D5 keeps; the lead rules before Task 5).
- Next: rule on T4-I1, one fixer, re-review, then Tasks 5 to 7. For Task 5: if stages/generate-price.ts re-exports views/generate-price.ts, loadGeneratePrice must load the views file (an installed workbench fails otherwise). R2-G5 goes into the Task 6 brief. Task 6: record where `usage` is in a completed job (the code reads it at the top, not in `last_response`).

## Sublead 2335d

- Ruling: T4-I1 — `{ name, keep }` is a third kind of ReferenceArg (reports/2335/2335-3-rulings.txt) — cost if wrong: revert e89af3da9.
  Task 4: complete (commits aa99aa45b..e89af3da9, T4-I1 re-reviewed).
  Task 5: started (base HEAD after this commit)
  Task 5: implemented a9af31f47, review .superpowers/T5-review.txt. Boxes 5.1 and 5.2 are ticked. The implementer's workbench-app test run ended with 124; the reviewer ran it in 6 shards, all passed.
  Task 5: NOT complete. STOP at T5-C1. image-pipeline test: 2 failed (T5-C1, T5-I1), 505 passed.
- Next: rule on T5-C1 and T5-I2 to T5-I4, one fixer for T5-C1, T5-I1 and the rulings, re-review, then tick 5.3 and 5.4, then Tasks 6 and 7.

## Sublead 2335e

- Ruling: T5-C1, T5-I1 to I4 (reports/2335/2335-t5-rulings.txt), applied in d162ea79c.
  Task 5: complete (commits a9af31f47..d162ea79c, re-reviewed, .superpowers/T5-rereview.txt). 5.3 is not ticked: axe not run, no UI test run in the brief.
  Task 6: started (base HEAD after this commit)
  Task 6: implemented (boxes 6.1 to 6.5 ticked); report .superpowers/sdd/tasks/task-6-report.txt. Open for the lead: refine with references (edit-images-v2 takes no reference_images), 64 pictures for one request of generate-image-v2, price table and usage form (generations).
  Task 6: implemented 8668c82bc, review .superpowers/T6-review.txt. Boxes 6.1 to 6.5 are ticked by the implementer. Real calls done on 2026-12-15, one to each endpoint; the answers differ from D2 (the fix is in code, fake service, design and spec).
  Task 6: NOT complete. STOP at T6-I1 and T6-I2 (design choices; the lead rules). Task 7 not started.
- Next: rule on T6-I1 (drop the references in a refine, or use edit_with_reference) and T6-I2 (cut to count, or price per request); one fixer, re-review, then Task 7.

## Sublead 2335f

- Ruling T6-I1 and T6-I2 applied in b879e0f35, re-reviewed (.superpowers/T6-rereview.txt: 0 C, 0 I, M4, M5).
  Task 6: complete (commits 8668c82bc..b879e0f35).
  Task 7: started (base HEAD after this commit)
  Task 7: implemented, reviewed (.superpowers/T7-review.txt), T7-I1 fixed by five runs (no code change). Boxes 7.1 to 7.4 and 5.3 are ticked.
  Task 7: complete. All tasks done; no push, no PR, no gate, no final review.
