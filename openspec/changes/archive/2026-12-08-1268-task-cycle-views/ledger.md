# Ledger

Sublead apply1. Branch 1268-task-cycle-views. Plan head 7f167c122; merge of origin/main f2f5f979e (86b279702, with #1474). The plan fits main.

## Merge facts (plan text that main makes false)

- The mode `--tasks` has no fixed port 4208. A spec uses the port of `e2eUrl('tasks')` (`tests/tasks-support.ts`).
- The mode `--tasks` copies the full project `tests/fixtures/<name>/` to the root, with `force: false`. The model folder is `<root>/workbench/model` and the product is `<root>/product/`. D3 applies to this layout: copy `<name>/workbench/` to `<root>/workbench/`, and copy only when `<root>/workbench/model/state.json` does not exist. A spec can write a file into the model folder before the first start.
- `startServer` of `tests/tasks-support.ts` has no option for the fixture.
- The cycle error class is `TaskCycleError`. Its text is the text of the design.

## Tasks

- T1: done. Implementer dff83b4d7. Review: 0 C, 0 I, 3 M (triage.md). Text-only fix cf23108d7, no re-review. One file more than the task list: the narrow test in `tests/style-guide.spec.ts`.
- T2: done. Implementer 34fe44278, a47dc0052, af8c26594. Review: 1 C, 4 M (apply1 stopped). Fix 1615c524d, re-review: 0 findings; each spec of the project `tasks` passed.
  - `Thumbnail` of `ui` has a fixed size of 48 pixels (D2 says 64).
- T3: done. Implementer ac292aa88, f03be6fb1. Review: 4 M. Fix 586cf38b1, re-review: 0 findings.
  - The timeouts of the specs are 480 s and 360 s (the sums of the wait limits).
  - Tests of `@thrashplay/wishem` and `three-renderers`: not run (Godot rule). Node.js 24: not run: not installed.
- Gate: merged origin/main, wrote the changesets, and corrected D3 and D5.
- Each task is done. Next (lead): break-tests as the flow requires, the gate runner (changesets, archive), and the final review.
