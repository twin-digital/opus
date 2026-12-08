# Ledger of #1365

Sublead apply 1 (2026-12-08). Branch `1365-script-network`. Merge of `origin/main` d9778b1cb (with #1446, #952, #1272, #1364): no conflict. Node.js 26 only.

Merge facts: the plan fits `main`. `run-task.ts` gives a frozen custom event with values (#1446). `main` has more task scripts that call the global `fetch` than "Context" of the design names: `workbench-app/tests/fixtures/tasks-status/` (`Generator.ts`, `Shot.ts`), `tests/fixtures/task-secrets/workbench/scripts/Keyed.ts`, and `agent/fixtures/play-test/scripts/Beacon.ts`.

- Ruling: Task 1 also changes these four scripts to the `fetch` of the context (the same rule as the five fixtures of the plan).
- T1 implementer started, base 7c142450b.
- T1 implementer done: a8e0aa76d (DONE_WITH_CONCERNS: type assertion for DOM in task-process-child; two inline test scripts keep the global fetch). T1 review started.
- T1 review: T1-M1 to M8 (no Critical or Important). Fix round 1 started for M2, M3, M4, M5, M7.
- Task 1: complete (commits 7c142450b..ddcb74a2e, review clean after fix round 1; re-review T1-M9 only).
- T2 implementer started, base ce6a9b8d4.
- T2 implementer done: bafd17426 (DONE_WITH_CONCERNS: guide delta spec was behind main and now copies it; script-api.md gives no host behavior). T2 review started.
- T2 review: T2-M1 to M3 (no Critical or Important). Fix round 1 started for M3 (a test only).
- Task 2: complete (commits ce6a9b8d4..ca3dafe44, review clean after fix round 1; re-review Findings: 0).
- T3 implementer started, base dcca1db44.
- T3 implementer done: 9b8bf5efe (DONE; guide step 2 text corrected: no service log without a request). T3 review started.
- T3 review: T3-M1 to M4 (no Critical or Important). Fix round 1 started.
- Task 3: complete (commits dcca1db44..634079095, review clean after fix round 1; T3-M5 is a text-only fix in 634079095 with no re-review).
- Tasks 1 to 3 are done. Resume point: the gate runner (changesets for the dependents, T1-M8).
- Follow-up candidates: `start.task-tools.guide.test.ts` does not close a start that passes its limit (the pattern of T3-M3); `launchers.tasks.test.ts` and `script-host/host-tasks.test.ts` have inline task scripts that call the global `fetch` (run time only).
