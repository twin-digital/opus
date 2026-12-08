# Tasks

Rules for each task:

- The apply starts after the change `1199-side-read-paths` (#1199) merges and is archived. Before Task 1, run `git merge origin/main`, and read "Changes of the same files" in `design.md`. Check that each name of "Context" exists on `main`. When a requirement that a delta spec of this change modifies or renames differs on `main` from the text of the delta, report it before the next task.
- The order is 1 to 7. Task 2 needs Task 1. Task 3 needs no code of Task 1 or Task 2. Task 4 needs Tasks 1, 2, and 3. Task 5 needs Task 4. Task 6 needs Task 5. Task 7 needs each earlier task.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Exit code 75: each slot is busy; run the same command again, at most 40 times. Exit code 124, or no lock after 40 tries: stop and report it with the output of `lslocks`. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes or a browser keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit that is less than the test timeout, and the test leaves no process behind, on a pass or on a failure (it kills each process or process group that it starts).
- Five runs, two of them under load: before the review, run each new or changed test with real processes or a browser 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`. The report gives the result line of each run. A test that fails one time is not done: find the cause.
- A test of an event during a start, a restart, or a task holds the process at a known point (an option or an environment variable that only the test sets). A delay or a poll is not a hold point.
- A test of a step that restores or moves a state (a restart, a step back) uses values that differ from the authored values and from the values of the start: for example a count of 57 where the model has 0, and a tick of 40.
- Node.js 26 is the only Node.js. Use no other path of Node.js. Ports: this change adds no port; a test server uses port 0, and a test of the same port reads the port of the first link.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree. The report file has the extension `.txt`. A test makes its own temporary folder with `mkdtemp`, and removes it.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The message of a new package in play

Read: D2, "Context"; spec wishem/distribution/project-packages "A package that an install adds after the start of a script process does not load in it".

Files: `nodejs/wishem/scripts/src/read-sources.ts`, its test of the denied package (the test file of #1199 for `readScriptSources` in a child process), `nodejs/wishem/scripts/README.md`
Interfaces: consumes `deniedPackage` and `sidePackageFolders`; produces the product text of D2.

- [ ] 1.1 Write a failing test in a child process with `--permission` and the slot grants of a layout: a product script that imports a product package whose slot is not granted gives `<file>: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.`; a product script that reads a file of a workbench package when it loads gives `ERR_ACCESS_DENIED: ...` (`errorText`); the workbench text of #1199 stays. Implement D2. Verify the test passes.
- [ ] 1.2 Update the section of the read paths in `scripts/README.md`. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-scripts` passes.

## Task 2: The slot read paths of play and of its task process

Read: D1, "Context", "Interfaces"; spec wishem/distribution/project-packages (all).

Files: `nodejs/wishem/construct-manager/src/launchers.ts` (`slots: true`, keep `readPaths`, the warning to `onLine`), `src/launcher-tasks.ts` (`slots: true` for the task process; `TaskRelay.running`), `src/script-process.test.ts`, `src/script-packages.child.test.ts`, `src/launchers.test.ts` or a new `src/launchers.read-paths.test.ts`, `src/launchers.tasks.test.ts`, `nodejs/wishem/construct-manager/README.md` ("The trust model of a process that loads product scripts")
Interfaces: consumes `ScriptProcessContext.slots`, `ScriptProcessOptions.readPaths`, `TaskProcessOptions.slots` (#1199); produces `TaskRelay.running`.
Expected failures until a later task: the import of a new package in `play` in `workbench-app/src/start.packages.test.ts` (fixed by Task 5.2), and step 3 of `package-inputs.guide.test.ts` (fixed by Task 7.1). Each other failure is a regression.

- [ ] 2.1 Write failing tests with real processes: `process.execArgv` of `play` holds `product/node_modules` and the slot folders of the product closure, and no `node_modules/.pnpm`; the same for the task process of `play` and for a play-test launch; a product script in `play` that reads `node_modules/.pnpm/png@1.0.0/node_modules/png/package.json` or `node_modules/.pnpm/lock.yaml` in a handler gets a fault with `ERR_ACCESS_DENIED`; with a small `limit` through a test option, `onLine` gets the warning of the spec at each start and the paths hold `node_modules/.pnpm`. Change the test "imports a package that a layout adds after the start of the process" of `script-packages.child.test.ts`: in `play`, that import now fails with the text of D2 (Task 4 tests the restart). Implement D1. Verify the tests pass, with the five runs.
- [ ] 2.2 Write failing tests of `TaskRelay.running`: 0, 1 while a task holds at a hold point of the test, 0 after. Implement. Update the README. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager` passes (split the test run by file).

## Task 3: The product construct process starts from a state

Read: D4, D5, "Interfaces"; spec wishem/workbench/construct-manager "A restart of a product construct keeps its state".

Files: `nodejs/wishem/construct-manager/src/product-construct.ts` (`ProductHubOptions.from`, the scripts with no `update/start`), `src/product-construct-process.ts` (the messages `start` with `restart`, `loaded`, `freeze`, `frozen`, `thaw`, `resume`, `serve` with `port`, `scanned`, `busy`; the test hold point `holdFreeze`), `nodejs/wishem/hub/src/link/serve-link.ts` (`ServeLinkOptions.end`) and its test, `nodejs/wishem/host-nodejs/src/link-server.ts` and `src/serve-hub.ts` (`HubServer.close({ keepHub: true })`) and the test of `serve-hub.ts`, a new `src/product-construct.from.test.ts`, a new `src/product-construct-process.restart.test.ts`, `nodejs/wishem/construct-manager/README.md` ("The product construct process": the new messages)
Interfaces: consumes `createRestartLibrary`, `ScriptDigests`, `firstVersion` of `watchProductScripts` (#1199); produces `ProductHubOptions.from`, the IPC messages of D4, `ServeLinkOptions.end`, and `HubServer.close({ keepHub })`. The close of O uses the option `end` of `serveLink`, with no stop of the hub. `watchProductScripts` makes a first scan at its start and needs no change for that scan.

- [ ] 3.1 Write failing tests of `createProductHub` with `from`: the hub starts with the parts and `seq` of the checkpoint (a count of 57, a tick of 40, a byte entry, the version 3 of `update`); the next input has the sequence number `seq + 1`; a state with a missing key throws. Implement D5. Verify the tests pass.
- [ ] 3.2 Write failing tests of `ServeLinkOptions.end` and of `HubServer.close({ keepHub: true })`: each client gets `stopping` and closes, the port is free, and the hub has the status `running`. Implement them. Write the failing test `product-construct-process.restart.test.ts` (real processes, driven through the IPC messages): `scanned` comes after a scan that loads; `start` with `restart` answers `loaded` and starts no hub; `freeze` stops the ticks, closes the WebSocket clients with `stopping`, frees the port, and answers `frozen` with the state, the sequence number, and the versions; `thaw` serves the same port again and the ticks go on; `resume` and `serve { port }` on a second process give the state of the first one, no `update/start` in the record, the same port, and ticks from 40; (a) when `Count.ts` changes after the freeze and before the start of the second process, the version is 4 with no `reloadError`, and the line is `the scripts are loaded again (version 4): Count`; (b) with equal scripts, the version 3, and a count of 57, no reload is submitted, the version stays 3, the count is 57, no `reloadError` is held, and the line is `the scripts are loaded again (version 3)`; a file that changes after `loaded` and before `serve` (hold point: the test does not send `resume` until the change is on the disk) gives, after `serving`, the new version with the new code in the part `update`; the first scan after `thaw` sends no `scanned`; with `holdFreeze`, `freeze` answers `freeze-held`, and after `freeze-release` with a `working` task it answers `busy` and the ticks go on. Implement the messages. Verify the test passes, with the five runs. Update the README. Verify `heavy.mjs pnpm exec turbo run build typecheck lint --filter @thrashplay/wishem-construct-manager` passes. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-hub` passes, and the same command for `@thrashplay/wishem-host-nodejs`.

## Task 4: The restart in the launcher

Read: D3, D4, "Interfaces", "Sequence", "Failure Modes"; spec wishem/workbench/construct-manager "A product construct starts again after an install", "A restart of a product construct waits for its tasks and its fault", and "A failed restart of a product construct keeps the earlier process".

Files: `nodejs/wishem/construct-manager/src/launchers.ts` (`onRestartWanted`, `restart()`, the pending names, the conditions, a test option for a hold point between `frozen` and `serve`; the test option `holdFreeze`), a new `src/launchers.restart.test.ts`, `nodejs/wishem/construct-manager/README.md` (a new section "The restart of a product construct")
Interfaces: consumes `missingPackages`, `outsideLinks`, `scriptPackages` (#1199 and today), `TaskRelay.running` (Task 2), the messages of Task 3, the text of Task 1; produces `LaunchHooks.onRestartWanted`, `LaunchedConstruct.restart`, `RestartResult`.

- [ ] 4.1 Write the failing test `launchers.restart.test.ts` (real processes, a project layout with a product scripts folder): an install that adds `noise` and a change of `Count.ts` that imports it call `onRestartWanted(['noise'])` one time; a changed version (`noise` 1.0.0 to 2.0.0) and a save call it; a save with no new package does not; with a task that holds at a hold point of the test, no call until the task ends, then one call with no save; with a held fault, no call until `update/resume`; `restart()` gives `{ ok: true }` with a new `pid`, the same `linkUrl`, the state of the earlier process (count 57, tick 40), and the import of `noise` works; the old process ends; a script that does not load gives `{ ok: false, message }` and keeps the old process; a test that holds the port at the hold point between `frozen` and `serve` gives a message with `EADDRINUSE`, and the old process serves the same port again; a task that starts during step 1 gives `{ ok: false, waiting: true }`; with the test option `holdFreeze` (the hold point `holdFreeze` of the product construct process, which holds O after the check of step 2 and before the handling of `freeze`), a task that starts there gives `{ ok: false, waiting: true }`, the same pid of O, the task done in O, and no process left; after a failed restart (a syntax error in N), a `task-done` and an applied input that changes `update` give no second call of `onRestartWanted`, and the next save gives one call; a task writes a byte entry, the time is paused, then a restart, and after it the entry is in the part `bytes`, `GET /bytes/<hash>` on the same port answers with the same bytes, and the part `time` has `running: false` and the same tick. Implement D3 and D4. Verify the test passes, with the five runs, and that no process stays after a pass or a failure.
- [ ] 4.2 Update the README. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager` passes (split by file).

## Task 5: The restart in the construct manager and in the workbench

Read: D6, D7, "Examples", "Failure Modes"; spec wishem/workbench/construct-manager "A product construct starts again after an install", "A restart of a product construct keeps its state", and "The step back of a product construct reaches back to its last restart"; spec wishem/workbench/packages-panel "The callout New versions after a restart of play"; spec wishem/workbench/package-state "A product script imports the new package".

Files: `nodejs/wishem/construct-manager/src/construct-manager.ts` (`onRestartWanted` in the chain, the swap, `onRestart`), a new `src/construct-manager.restart.child.test.ts`, `nodejs/wishem/workbench-app/scripts/start.ts` (`onRestart` to `packageStorage.loaded('product')`), `nodejs/wishem/workbench-app/src/start.packages.test.ts`, `nodejs/wishem/construct-manager/README.md` (the log lines and "Step back"), `nodejs/wishem/workbench-app/README.md` (the lines of the terminal)
Interfaces: consumes `LaunchedConstruct.restart` and `onRestartWanted` (Task 4), `PackageStorage.loaded` (#1199); produces `ConstructManagerOptions.onRestart`.

- [ ] 5.1 Write the failing test `construct-manager.restart.child.test.ts` (real processes, a workbench hub with `childProcessLauncher`): after a restart, the log has the line of the spec with the new pid, `running` maps `play` to the new construct, the entry keeps `link` and `startSeq`, a change of the product model reaches the new process, `constructs/send` reaches it, one call of `onRestart('play')`; a failed restart logs the line of D6 and calls no `onRestart`; a step back of 10 ticks after 3 ticks of the new process gives the tick of the restart, and a step back at a paused restart gives `The construct has no tick to step back.`; the end of the old process reports no `failed`. Implement D6. Verify the test passes, with the five runs.
- [ ] 5.2 Write a failing test in `start.packages.test.ts`: with `restart` `[product noise, workbench png]`, a restart of `play` leaves `restart` `[workbench png]`; with only a product entry, no `restart`. Change the test of the import of a new package in `play`: the process id changes, the count goes on from its value, and the count goes up by 2 at each tick. Connect `onRestart` in `start.ts`. Verify the tests pass, with the five runs. Update the READMEs. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager` and the tests of `@thrashplay/wishem-workbench-app` that this task changes pass.

## Task 6: The stage after a restart, and the architecture text

Read: D8, "UI"; spec wishem/workbench/stage "The stage connects again after a restart of play".

Files: `nodejs/wishem/workbench-app/tests/` (a new Playwright test of the stage after a restart, or a step in the guide spec of the packages panel), `nodejs/wishem/docs/architecture/README.md` (the rows of the product construct process and of its task process: the slot read paths and the restart; no diagram changes), `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes the behavior of Task 5.

- [ ] 6.1 Write a failing Playwright test with real processes: the stage draws `play` with a count, an install adds `noise`, a save of `Count.ts` imports it, and the stage shows a count that is not less than before, with no reload of the page and one WebSocket of the stage at a time (count the `websocket` events of the page). The test measures the restart time and logs it. The wait for the new connection is 20 seconds, and the test timeout is 45 seconds. Show the failing run on the commit before Task 5: the test waits for the line of the restart, which does not come. Verify the test passes, with the five runs, and `test:ui` of `@thrashplay/wishem-workbench-app` passes (split by file).
- [ ] 6.2 Update the architecture README and the workbench-app README. Verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes.

## Task 7: The test guide, the milestone guide, and the changesets

Read: test guide, "Examples", "Risks / Trade-offs", "Package Impact"; spec wishem/distribution/project-packages "No script reads a package of the other side by its path"; spec wishem/workbench/package-state "A product script imports the new package".

Files: `nodejs/wishem/workbench-archive/tests/package-inputs.guide.test.ts`, `nodejs/wishem/docs/milestones/script-packages.md` (section 1: the restart line; "What the milestone did not build": remove the line of #1199), `nodejs/wishem/docs/designer-guide.md` (the restart of `play` after an install, its line, the wait for a task and a fault, the step back), `.changeset/1616-*.md`
Interfaces: consumes the behavior of Tasks 1 to 6.

- [ ] 7.1 Change step 3 of `package-inputs.guide.test.ts` (`play` imports `noise`): `play` has a new process id, the terminal has the line of the restart, and the count goes on from its value before the save. Add a step: a product script that reads `node_modules/.pnpm/lock.yaml` with `readFileSync` when it loads gives the terminal line of step 6 of the test guide, and no restart. Show the failing run on the commit before Task 2. Verify the file passes with the five runs.
- [ ] 7.2 Do steps 1 to 6 of "The test guide" with real processes, and write the real result of each step in the report. Update the milestone guide and the designer guide with these results. The designer guide states that a step back goes back at most to the restart.
- [ ] 7.3 Add one changeset for each distinct change, with the packages and bumps of "Package Impact", and one "dependents" changeset at `patch` with the dependents that "Package Impact" names. Verify `pnpm exec changeset status` lists them.

## Workflow follow-up

- Read the main specs of the modified requirements on `main` again before the archive.
- Archive the change, and finish with `superpowers:finishing-a-development-branch`.
