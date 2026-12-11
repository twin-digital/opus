# Tasks

Task 1 and Task 2 are independent.

Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The changesets follow `~/.claude/rules/changesets.md`.

## Task 1: The task process finds the end of its child with childEnded

Read: "Context", D1, "Examples", "The test guide", "Package Impact"; spec wishem/workbench/construct-manager "The parent of a task process finds its end after a disconnect".

Files: `nodejs/wishem/construct-manager/src/task-process.ts`, `nodejs/wishem/construct-manager/src/task-process.disconnect.test.ts`
Interfaces: consumes `childEnded` and `ChildEnd` of `src/child-ended.ts`.

- [ ] 1.1 Build the package: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-construct-manager`. Write `src/task-process.disconnect.test.ts` as step 1 of "The test guide" says. Verify that the first two tests fail on their 2000 ms limit with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/task-process.disconnect.test.ts`.
- [ ] 1.2 Implement D1 in `src/task-process.ts`. Verify that the three tests pass with the command of 1.1. Change `end` for a moment to come at `exit` only, run the test file 5 times and give the result of the test of the last line in each run; it must fail in each run. When a run passes, write 3000000 bytes in place of 300000 and run the 5 runs again. Restore D1.
- [ ] 1.3 Run the new test file 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/task-process.disconnect.test.ts`. Give the result line of each run. Give the measured time of the wait for `up` of each plain run, and confirm that each is at most 667 ms.
- [ ] 1.4 Verify that `src/task-process.test.ts` and `src/launcher-tasks.test.ts` pass, one file for each command, with the command form of 1.1.
- [ ] 1.5 Add the changeset `1969-task-process-end-after-disconnect` (`@thrashplay/wishem-construct-manager`, patch): "A task process finds the end of its child process also after a disconnect of its IPC channel."

## Task 2: The bridge worker finds the end of the script process with childEnded

Read: "Context", D2, "The test guide", "Package Impact"; spec wishem/workbench/construct-manager "The bridge worker of the script host finds the end of the script process with no close event".

Files: `nodejs/wishem/construct-manager/src/script-host/worker.ts`, `nodejs/wishem/construct-manager/src/script-host/worker.test.ts`
Interfaces: consumes `childEnded` and `ChildEnd` of `src/child-ended.ts`.

- [ ] 2.1 Give `FakeChild` of `src/script-host/worker.test.ts` the members `stdout = null` and `stderr = null`. Add the test of step 2 of "The test guide". Verify that it fails on the wait of `ended` with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/script-host/worker.test.ts`.
- [ ] 2.2 Implement D2 in `src/script-host/worker.ts`. Verify that each test of `src/script-host/worker.test.ts` passes with the command of 2.1.
- [ ] 2.3 Verify that `src/script-host/call-sync.test.ts` and `src/script-host/host.test.ts` pass, one file for each command, with the command form of 2.1.
- [ ] 2.4 Add the changeset `1969-bridge-end-after-disconnect` (`@thrashplay/wishem-construct-manager`, patch): "The script host finds the end of the workbench script process also when Node.js gives no close event for it." Add the changeset `1969-dependents` with a patch for each dependent of "Package Impact": "Update the dependency on the construct manager, which now finds the end of a task process and of a workbench script process also after a disconnect of its IPC channel." Verify that `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager typecheck` and `lint` pass.
