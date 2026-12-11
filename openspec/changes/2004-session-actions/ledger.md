# Ledger

Apply of #2004 in the worktree `2004-apply`. Sublead on sonnet. No gate runner, no final review, no merge.

## Rules of this run

- Heavy commands only through `heavy.mjs`. Vitest workers 4. One heavy command at a time.
- No UI test run. Each UI run is marked "not run: UI run".
- Task 3 first checks whether the workbench sees a hand swap of an asset file while it runs.

## Tasks

- [x] T1 format, writer, summary
- [x] T2 classifier
- [ ] T3 session log in start
- [ ] T4 shown errors and route
- [ ] T5 command and guide
- [ ] T6 architecture

## Log

- T1 done: implementer clean, review 0C 0I 2M (deferred, logged). Pushed.
- T2 done: review 0C 0I 4M (deferred, logged). Note: vitest.config.d/20-scripts-tests.ts of workbench-app now includes scripts/session tests. T2 report gives source IDs from code (page-<hex>-input, product-files, agent-runner, wish-<uuid>); T3 probe 3.1 must confirm.
