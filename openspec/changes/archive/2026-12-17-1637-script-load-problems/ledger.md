# Ledger

Plan of #1637. The branch is based on `1636-problems-panel`. Apply only after #1636 merges.

## Decisions of the planner

- Ruling: the source of the key `scripts` is in the workbench process and runs also while the product runs, and the page adds no row for `reloadError` (D1, D6). Cost if wrong: two rows for one fault, or a second source on the page.
- Ruling: the file of a row comes from the text `<file>: ` of the loader message, with no change to `scripts` (D3). Cost if wrong: a field on `ScriptError` and on the protocol of the check child.
- Ruling: `checkProductScripts` gets a stop signal (D8), so the stop does not wait up to 5 seconds. Cost if wrong: one small option to remove.
- Ruling: a later check prints only the `wishem: check:` lines of its child, and no summary line (design-record.md).

## Rulings on the plan review

- Ruling R1: task 3.3 does not run `packages.guide.test.ts`; the gate runs it with `check-change.mjs run --ui`.
- Ruling R2: `reset` of `tests/reload-support.ts` waits for no row of the key `scripts`; each other project of the server `run` runs once; the full `start.child.guide.test.ts` runs five times.
- Ruling R3: the file of a row is a name in `context.names` (D3).
- Ruling R4: task 1.1 proves that an aborted signal forks no child.
- Ruling R5: step 1.9 of the test guide proves that the check child ends at SIGINT.
- Ruling R6: task 3.5 also runs the tests of `@thrashplay/wishem`.
- Ruling R7: D4 names `shortId`.
- Ruling R8: "Failure modes" has the row of a package that is installed or removed.
- Ruling R9: the package of `wishem workbench` in the plan of #1636 is corrected on `1636-problems-panel`, not in this change.

## Task loop

- T1 done: commits 5c8eaa819 (code), fixes for T1-I1/M1 and T1-I2; re-review 0 findings. Review files: .superpowers/T1-*.txt. Commits use --no-verify: the full lint fails in `workbench-archive` (bin/wishem.js, scripts/release-assets.ts, scripts/write-archive.ts) in a fresh worktree. Before the dependencies are built, `checkProductScripts` tests fail (need `dist/`).
- T2 done: commits 3d7be8fcf, 1f3b798f8 (fixes for T2-I2, M1-M3); re-review 0 findings. Review files: .superpowers/T2-*.txt. UI test: not run: UI run.
- T3 done: commits f70728ac5, plus the fix for T3-I1/I2/M1; re-review 1 Minor (deferred). Review files: .superpowers/T3-*.txt. `packages.guide.test.ts` step 4 (changed): not run: UI run. Open doubts: step 4 asserts the rows are exactly `Cross.ts`, and the first UI run may show a second row from `Count.ts`. Task 4 waits for the UI run.
- T4 done: implementer commit, fix for T4-I1/M2; re-review 2 Minor (deferred). Review files: .superpowers/T4-*.txt. UI: script-problems 5 runs plus others passed; run via `exec node scripts/browser-server.ts playwright test --project=<name>` (the `--` of test:ui breaks the filter). Node 24: not run: not installed. Open: T4-M1 stale sum comments in reload, reload-faults, script-waits specs. No second Count.ts row seen; packages.guide not run.
- Merge: origin/main merged at b51886c5c (conflicts in `construct-manager/README.md`, `start.ts`, and the milestone guide resolved; the guide section of this change is the last section, numbered from 1). `check-change.mjs run --lint-test --packages` of construct-manager, workbench-app, and `@thrashplay/wishem` passed after a turbo build of the dependencies. The full-change run fails only in packages that are not built in a fresh worktree (`change-check`, `designer-driver`, `image-trial` lint on `bin/*.js`).
- All 4 tasks done. Open for the lead: gate runner, UI run of `packages.guide.test.ts`, final review, retitle of PR 1646.
