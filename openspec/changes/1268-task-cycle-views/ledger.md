# Ledger

Sublead apply1. Branch 1268-task-cycle-views. Plan head 7f167c122; merge of origin/main f2f5f979e (86b279702, with #1474). The plan fits main.

## Merge facts (plan text that main makes false)

- The mode `--tasks` has no fixed port 4208. A spec uses the port of `e2eUrl('tasks')` (`tests/tasks-support.ts`).
- The mode `--tasks` copies the full project `tests/fixtures/<name>/` to the root, with `force: false`. The model folder is `<root>/workbench/model` and the product is `<root>/product/`. D3 applies to this layout: copy `<name>/workbench/` to `<root>/workbench/`, and copy only when `<root>/workbench/model` does not exist.
- `startServer` of `tests/tasks-support.ts` has no option for the fixture.
- The cycle error class is `TaskCycleError`. Its text is the text of the design.

## Tasks
