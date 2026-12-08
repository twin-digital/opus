# Ledger of #1365

Sublead apply 1 (2026-12-08). Branch `1365-script-network`. Merge of `origin/main` d9778b1cb (with #1446, #952, #1272, #1364): no conflict. Node.js 26 only.

Merge facts: the plan fits `main`. `run-task.ts` gives a frozen custom event with values (#1446). `main` has more task scripts that call the global `fetch` than "Context" of the design names: `workbench-app/tests/fixtures/tasks-status/` (`Generator.ts`, `Shot.ts`), `tests/fixtures/task-secrets/workbench/scripts/Keyed.ts`, and `agent/fixtures/play-test/scripts/Beacon.ts`.

- Ruling: Task 1 also changes these four scripts to the `fetch` of the context (the same rule as the five fixtures of the plan).
