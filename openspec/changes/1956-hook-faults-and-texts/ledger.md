# Ledger

Apply of #1956 (worktree `.claude/worktrees/1956-apply`, branch `1956-apply`). Sublead sonnet.

## Decisions of the sublead

- Plan Minor 1: the example row of design.md "Examples" now uses the fault `--agent is an option that the line must not have`; the reason cell is 160 characters and ends with no space.
- Plan Minor 2: Task 3 checks `DELEGATION_ROLES` against each role whose brief Check line uses `--delegation` (flow docs and hook) and adds a test over the list.
- UI tests: not run: UI run (a later gate runner runs them). This change has no UI test.

## Tasks

- [x] Task 1 (implementer, task-review: 0 C, 0 I, 2 M deferred; 12 tests pass; UI run: not run: UI run)
- [x] Task 2 (implementer, task-review: 0 findings; 96 tests pass; UI run: not run: UI run)
- [x] Task 3 (implementer, task-review: 2 M, fixer, re-review clean; 220 tests pass; DELEGATION_ROLES = 13 roles from real briefs and flow docs; UI run: not run: UI run)
- [x] Task 4 (implementer, task-review: 2 M deferred; 10 tests pass; UI run: not run: UI run)
- [x] Task 5 (sublead wrote it; task-review: 1 M deferred; 4 tests pass, 5 runs; UI run: not run: UI run)
- Tasks done. Report outside scope: T3: no issue in the brief gives "--issue-number is missing" that the valid line cannot fix.
