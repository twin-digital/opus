# Tasks

The implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout, and the test with real processes kills each process that it started, also on a failure. The hold point is the count of calls in the script of the test, never a delay or a poll. Each restored value differs from the current value before the rewind. Before the review, the implementer runs the changed test with real processes 5 times: 3 plain runs and 2 runs with `under-load.mjs`, and the report gives the result line of each run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`.

## Task 1: A failed call never replaces a kept answer

Read: "Context", D1, "Failure Modes", test guide; spec `wishem/workbench/workbench-scripts` requirement "A rewind after a failure of the script process gives the kept answers".

Files: `nodejs/wishem/construct-manager/src/script-host/proxy.ts`, `src/script-host/proxy.test.ts`, `src/script-host/host-rewind.test.ts`, `.changeset/<name>.md`
Interfaces: no change to `createUpdateProxy` or to the protocol.

- [ ] 1.1 In `proxy.test.ts`, "the down policy with a real hub": add a test for each failure kind `ended` and answer `error` (`it.each`). History: `update/start`, renames `T2` to `T5`; the 2nd call for the input 3 fails. Rewind to 4: the title is `T4`, `renames` is `3`, the part `update` equals the part after the input 4 of the first run, and `onDown` was called one time. Rewind to 3: the title is `T3`, `renames` is `2`, the part equals the part after the input 3, and the proxy made no call. Verify that the tests fail on the current code (`renames` `1` and a fault).
- [ ] 1.2 In `host-rewind.test.ts`, add the test of the test guide (steps 3 to 6): a script `AppBar` (through `makeScripts`) whose `changed` counts its calls in a module variable, adds 1 to `renames`, and calls `process.exit(3)` at the 6th call. Wait for `onDown` of the host. Read `state.json` of the model folder until it holds `T3` and `renames` `2`, with a limit of 10 seconds. Check that the record holds no input of the source `scripts` after the input 5. Verify that the test fails on the current code.
- [ ] 1.3 Change `apply` of `createUpdateProxy` as D1 gives: in each failure path, call `goDown` first, then give `answers.get(input) ?? keep(input, faulted(part, input, message))`. Update the TSDoc of `createUpdateProxy` in one line if it needs it. Verify that the tests of 1.1 and 1.2 pass and that the other tests of `proxy.test.ts`, `host-rewind.test.ts`, and `host-down.test.ts` pass.
- [ ] 1.4 Run `host-rewind.test.ts` 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --dir nodejs/wishem/construct-manager exec vitest run src/script-host/host-rewind.test.ts`). Give the result line of each run.
- [ ] 1.5 Add a changeset: `@thrashplay/wishem-construct-manager` patch, "Keep the answer of the first run of an input when the workbench script process fails during a replay." Verify that `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-construct-manager` passes.

## Workflow follow-up

- The pull request closes #941. Its body says that item 2 is fixed on `main` by #1070, with the test file `nodejs/wishem/update/src/scripts-port.refused-load.test.ts`.
- Archive the change after the final review.
