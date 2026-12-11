# Tasks

Run each heavy command as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` from the root of the worktree (exit 75: try again, at most 40 times; exit 124: stop and report `lslocks`). Report each finding outside the task, and do not correct it. Change no product code: a mutation of a failing run is temporary, and the task restores it.

## Task 1: The quiet window, and the checks M3 and M4 of the browser test

Read: design.md "Context", "Goals / Non-Goals", D1, D2, D3, "Rules of the tests"

Files: `nodejs/wishem/workbench-app/tests/run-keys.guide.spec.ts`

- [ ] 1.1 Add `HOLD_MS` and the helper `steady` as D1 says, with the reason of `HOLD_MS` in the doc comment of the file.
- [ ] 1.2 Replace the single tick read after F10 and Ctrl+Shift+P in the wish box with the `steady` call of D2.
- [ ] 1.3 Add the reads of x and the tick and the two `steady` calls of D3 to AC 4.
- [ ] 1.4 Update the comment of the wait count and `test.setTimeout` (D1). Run lint and typecheck of `@thrashplay/wishem-workbench-app` with a turbo filter until they pass.
- [ ] 1.5 With the one UI test run of the lead agent, make each failing run of "Rules of the tests" for M3 and M4, record the failing line, and restore the code. Then run the spec file 5 times (3 plain, 2 under `under-load.mjs`) and record the result line and the time of each run. Run Prettier on the changed file.

## Task 2: Ctrl+P while a control is busy

Read: design.md "Context", "Goals / Non-Goals", D4, "Rules of the tests", "Package Impact"

Files: `nodejs/wishem/workbench-app/src/tools/RunTool.test.tsx`, `.changeset/1986-run-keys-test-gaps.md` (new), `.changeset/1986-run-keys-test-gaps-dependents.md` (new)

- [ ] 2.1 Add the test of D4 to `describe('the run keys')`. Run vitest of `src/tools/RunTool.test.tsx` until it passes.
- [ ] 2.2 Make the failing run of "Rules of the tests" for M5, record the failing line of the new test, and restore the code. Run vitest of the file again until it passes.
- [ ] 2.3 Add the patch changeset `.changeset/1986-run-keys-test-gaps.md` for `@thrashplay/wishem-workbench-app` and the patch changeset `.changeset/1986-run-keys-test-gaps-dependents.md` for each dependent of "Package Impact". Run lint and typecheck of `@thrashplay/wishem-workbench-app` with a turbo filter until they pass. Run Prettier on the changed files.
