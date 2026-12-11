# Ledger

Apply of #2004 in the worktree `2004-apply`. Sublead on sonnet. No gate runner, no final review, no merge.

## Rules of this run

- Heavy commands only through `heavy.mjs`. Vitest workers 4. One heavy command at a time.
- No UI test run. Each UI run is marked "not run: UI run".
- Task 3 first checks whether the workbench sees a hand swap of an asset file while it runs.

## Tasks

- [x] T1 format, writer, summary
- [x] T2 classifier
- [x] T3 session log in start
- [x] T4 shown errors and route
- [x] T5 command and guide
- [x] T6 architecture

## Log

- T1 done: implementer clean, review 0C 0I 2M (deferred, logged). Pushed.
- T2 done: review 0C 0I 4M (deferred, logged). Note: vitest.config.d/20-scripts-tests.ts of workbench-app now includes scripts/session tests. T2 report gives source IDs from code (page-<hex>-input, product-files, agent-runner, wish-<uuid>); T3 probe 3.1 must confirm.
- T3 done: review 0C 0I 3M (deferred, logged). Hand swap answer: YES, the workbench sees a hand swap of a product asset file while it runs (two inputs from source `product-files`: `product-bytes/add`, `product/set-field`; one asset-change line). Evidence: .superpowers/T3-probe-swap.txt (not committed). Source IDs confirmed on a running workbench. T3 also fixed `select` rule in classify.ts (T2 code looked at asset components only; `picked` is on an entity component), with a new test.
- start.session.test.ts 5 runs: 3 plain + 2 under load, all 3 tests pass.
- T4 done: review 0C 0I 3M (deferred, logged). UI: not run: UI run (failing run with the Field mark removed, and 5 runs of tests/session-errors.guide.spec.ts; the spec and the e2e server `--session-errors` are written and typecheck/lint). start.session.test.ts 5 runs pass (3 plain, 2 under load). Files outside the list: scripts/secret-routes.ts exports readBody; vitest config includes route test; ui/README.md.
- Sublead ended after 4 tasks. Next: T5, T6.
- T5 done: review 0C 0I 3M (deferred, logged). Full test of @thrashplay/wishem: 202 pass. UI: none.
- T6 done: review 0C 0I 2M (deferred, logged). docs-check 69 pass. Also changed docs-check/src/architecture.test.ts (counts). Sublead ended: tasks done.
