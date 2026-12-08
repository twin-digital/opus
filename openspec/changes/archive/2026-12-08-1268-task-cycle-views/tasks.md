# Tasks

The apply starts after #951 and #1272 merge; Task 1 changes `TaskStatus` and the group `tasks` of #951 Task 5. Tasks 1 and 2 are independent. Task 3 needs both. Each implementer follows the margin rule: each wait has its own limit of at least 3 times its expected time, and the sum of the limits is less than the test timeout. Each test with real processes or a browser kills each process that it started, also on a failure. A test of a stop holds the fake service with `hold()` (the hold point), never with a delay or a poll. A test of a rewind uses restored values that differ from the current values. Each new or changed test with real processes or a browser runs 5 times before the review: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`; the report gives the result line of each run. A test written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. Node.js 24 is not installed: a run on Node.js 24 is reported as "not run: not installed". A server that a test starts uses port 0, except the mode `--tasks`, which uses the port of `e2eUrl('tasks')`; no test uses the ports 4199 to 4207, 4300 to 4399, or 4771 to 4773.

## Task 1: TaskStatus shows a cycle

Read: design.md "Context", D1, "UI", "Package Impact"; spec wishem/design-system/component-catalog (all).

Files: `nodejs/wishem/ui/src/components/TaskStatus.tsx`, `ui/src/components/TaskStatus.test.tsx`, `nodejs/wishem/ui/README.md`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/TaskSpecimens.tsx`, `nodejs/wishem/workbench-app/tests/__screenshots__/components-tasks-{light,dark}.png`, `nodejs/wishem/docs/designer-guide.md` (the section "The status of a task" of #951)
Interfaces: consumes `TaskView.cycle` and `describeComponentCycle` of `@thrashplay/wishem-core`, and `TaskStatus` of #951; produces the cycle states of `TaskStatus` (no new prop).

- [x] 1.1 Write failing tests of `TaskStatus` with `useRender` of `ui/src/test/render.ts`: each scenario of the requirement "The task status shows a cycle" (the target with `error` `null`, the failed task with the cycle error and no second line, `cycle` `null` and empty, the order of the badges with `Out of date`), and the badge and the line are inside the element with `role="status"`. Verify they fail.
- [x] 1.2 Implement D1 with `Badge` (`warning`) and the tokens of the UI section. Verify the tests pass, and `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-ui` passes.
- [x] 1.3 Add the specimens "Task status, cycle", "Task status, cycle and failed", and "Task status, cycle, narrow" (a frame 320 pixels wide, three full component IDs) to the group `tasks`. Take the baselines with `test:ui:update --grep components-tasks`, look at both new screenshots, and verify that the screenshot and axe tests of the style guide pass (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app` with the style guide spec).
- [x] 1.4 Document the cycle in the README of `ui` and in the section "The status of a task" of the designer guide (the badge `Cycle`, the line, and how to end the cycle: change the reference and send the event again).

## Task 2: The fixture, the e2e option, the rewind client, and the test of steps 1 to 9

Read: design.md "Context", D2, D3, D4, D5, "Interfaces", "Sequence", "Examples", "Failure Modes", test guide; spec wishem/workbench/tasks-end-to-end-test (the first 6 requirements).

Files: `nodejs/wishem/workbench-app/tests/fixtures/tasks-milestone/workbench/` (`model/`, `scripts/` with `Generator.ts`, `Generator.script.json`, `Generator.script.gen.ts`, `Trim.ts`, `Trim.script.json`, `Trim.script.gen.ts`, and `views/` with `Generator.tsx`, `Trim.tsx` and their `.view.json`), `nodejs/wishem/workbench-app/scripts/e2e-server.ts` (option, store, header comment, usage line), `src/e2e-server.modes.test.ts`, `scripts/link-rewind.ts`, `src/link-rewind.test.ts`, `src/start.tasks-milestone.guide.test.ts`, `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes `taskOf`, `wishem.task`, `stopTask`, and `TaskStatus` of #951, the mode `--tasks` of #951, `context.secrets` and the guard of #1272, `hubInputs.rewind`, `openLink`, `webSocketChannel`, `taskView`; produces the fixture `tasks-milestone`, `--tasks-fixture`, the store `<tasks root>/store/secrets.json`, and `scripts/link-rewind.ts`.

- [x] 2.1 Write the fixture of D2. Generate `*.script.gen.ts` with the generator of the scripts (`scripts/script-types.ts`), and check both views with `scripts/call-tools.ts` (a `checkView` call of the target `workbench`, as #951 Task 5.3). Verify that the workbench starts on a copy and prints no check line.
- [x] 2.2 Write failing tests in `e2e-server.modes.test.ts`: `--tasks-fixture tasks-milestone` copies the fixture and the product of `tasks-status`; a wrong name and the option with no `--tasks` exit with 2 and the exact line, and make no folder; the store is `<root>/store/secrets.json`, and a second start with the same root keeps a changed `state.json` and a store file that was written before the first start. Verify they fail; implement D3; verify they pass.
- [x] 2.3 Write failing tests of `link-rewind.ts` in `src/link-rewind.test.ts` with an in-process workbench construct (`startConstruct` on port 0) and a scripted history: a rewind and a replay with restored values that differ (exact lines and exit 0), no entry (exit 1, no input in the record), a refused rewind (exit 1), no link (exit 1), bad options (exit 2). Run the client as a child process with a limit of 30 s for each run (expected 5 s). Verify they fail; implement D4; verify they pass.
- [x] 2.4 Write the test `start.tasks-milestone.guide.test.ts` of D5 with the limits of D5 (timeout 300 s). Verify it passes. Break the code once (in the fixture, `Trim` checks `image` in place of `round`, or the client replays to `r` in place of `r - 1`) and give the failing run. Give the 5 runs of the test.
- [x] 2.5 Document the option `--tasks-fixture`, the store of the mode, and `link-rewind.ts` (usage, output, exit codes) in the README of `workbench-app`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 3: The Playwright specs of steps 1 to 9 and the hand run

Read: design.md D2, D3, D4, D6, "UI", test guide, "Other work and open bugs"; spec wishem/workbench/tasks-end-to-end-test "The views of both components show a cycle" (the last requirement).

Files: `nodejs/wishem/workbench-app/tests/tasks.milestone.guide.spec.ts`, `tests/tasks.cycle.guide.spec.ts`, `tests/tasks-support.ts` (only when a helper is missing: the line of the link URL, the store file), `nodejs/wishem/workbench-app/README.md`, `openspec/changes/1268-task-cycle-views/design.md` (only the text of "The test guide", when a step is wrong)
Interfaces: consumes each output of Tasks 1 and 2 and `tests/tasks-support.ts` of #951.

- [x] 3.1 Write `tests/tasks.milestone.guide.spec.ts` (steps 1 to 5, with the restart) and `tests/tasks.cycle.guide.spec.ts` (steps 6 to 9, with the client and the warning line) with the limits and the timeouts of D6. Each spec uses its own new tasks root and removes it. Verify both pass with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app` (or the spec file through the script of the package), and give the 5 runs of each spec. Break the code once (`TaskStatus` shows no badge `Cycle`) and give the failing run of `tasks.cycle`.
- [x] 3.2 Do the steps of "The test guide" by hand on Node.js 26 with real processes, and write the real result of each step in the report. Correct a command, a path, or an expected line of the guide when the text is wrong; report a wrong product.
- [x] 3.3 Add the two specs to the README of `workbench-app` (the list of the browser tests). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-ui --filter ...@thrashplay/wishem-workbench-app` passes.

## Workflow follow-up

- The gate runner writes the changesets of the Package Impact table: `@thrashplay/wishem-ui` (minor), `@thrashplay/wishem-workbench-app` (minor), `@thrashplay/wishem` (patch), one for each distinct change.
- Archive #951 and #1272 before this change. The delta of `wishem/design-system/component-catalog` ADDs requirements next to those of #951; at the archive, check that the requirements of #951 are on `main`.
- Finish with `superpowers:finishing-a-development-branch`.
