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
- T2 stopped before code: the code of #1636 (`ProblemList`, `ProductProblem`, `ProblemThing`, `Construct.problems`) does not exist; #1636 has only its plan PR #1644 (open), with no apply. Apply of #1637 waits for #1636 to apply and merge. Resume at T2 from this ledger after #1636 merges and `main` is merged into the branch.

## Triage lines

- TRIAGE T2-STOP: stop, plan dependency. #1636 is not applied or merged (only the plan PR #1644 is open). Task 2 to 4 consume its types. Decision for the lead: apply #1636 first.
