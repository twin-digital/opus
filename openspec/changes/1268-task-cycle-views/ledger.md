# Ledger

Sublead apply1. Branch 1268-task-cycle-views. Plan head 7f167c122; merge of origin/main f2f5f979e (86b279702, with #1474). The plan fits main.

## Merge facts (plan text that main makes false)

- The mode `--tasks` has no fixed port 4208. A spec uses the port of `e2eUrl('tasks')` (`tests/tasks-support.ts`).
- The mode `--tasks` copies the full project `tests/fixtures/<name>/` to the root, with `force: false`. The model folder is `<root>/workbench/model` and the product is `<root>/product/`. D3 applies to this layout: copy `<name>/workbench/` to `<root>/workbench/`, and copy only when `<root>/workbench/model/state.json` does not exist. A spec can write a file into the model folder before the first start.
- `startServer` of `tests/tasks-support.ts` has no option for the fixture.
- The cycle error class is `TaskCycleError`. Its text is the text of the design.

## Tasks

- T1: done. Implementer dff83b4d7. Review: 0 C, 0 I, 3 M (triage.md). Text-only fix cf23108d7, no re-review. One file more than the task list: the narrow test in `tests/style-guide.spec.ts`.
- T2: implementer done (34fe44278, a47dc0052, af8c26594); review next.
  - `Thumbnail` of `ui` has a fixed size of 48 pixels (D2 says 64).
  - Task 3: with `hold()`, set `service` to `<url>?held` before step 3, or `Out of date` does not show. `startServer` of `tasks-support.ts` has no fixture option.
- STOP (apply1): the T2 review is not approved: 1 C, 4 M (triage.md). T2 is not done. Next: a fixer for T2-C1 and T2-M1 to T2-M4, then a re-review, then T3.
  - T2-C1: `e2e-server.ts` copies the project only when `<root>/workbench/model` does not exist, and `tests/tasks.invalid.guide.spec.ts` writes into that folder before the first start. Proposed fix: test for `workbench/model/state.json`, keep `force: false`, and add a case to `e2e-server.modes.test.ts`.
