# Tasks

Rules for each task:

- The apply starts after draft PR #1581 (#1567) merges. Before Task 1, run `git merge origin/main`, and read "Changes of the same files" in `design.md`. When a requirement that a delta spec of this change modifies changed on `main`, report it before the next task.
- The order is 1 to 6. Task 3 needs no code of Tasks 1 and 2. Task 4 needs Tasks 1 and 3. Task 5 needs Tasks 2 and 4. Task 6 needs each earlier task.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Exit code 75: each slot is busy; run the same command again, at most 40 times. Exit code 124, or no lock after 40 tries: stop and report it with the output of `lslocks`. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit that is less than the test timeout, and the test leaves no process behind, on a pass or on a failure (it kills each process or process group that it starts).
- Five runs, two of them under load: before the review, run each new or changed test with real processes 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`. The report gives the result line of each run. A test that fails one time is not done: find the cause.
- A test of an event during a start or during a task holds the process at a known point (an option or an environment variable that only the test sets). A delay or a poll is not a hold point.
- A test of a step that restores a state (a rewind, an undo) uses a history in which each restored value differs from the current value.
- Node.js 26 is the only Node.js. Use no other path of Node.js. Ports: this change adds no port; a test server uses port 0.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree. The report file has the extension `.txt`. A test makes its own temporary folder with `mkdtemp`, and removes it.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The slot read paths and the message of a refused package in the scripts package

Read: D1, D2, D3, D4, "Context", "Interfaces"; spec wishem/distribution/project-packages (all).

Files: `nodejs/wishem/scripts/src/packages.ts`, `src/packages.test.ts`, `src/read-sources.ts`, `src/error-text.ts` or a new `src/denied-package.ts` with its test, `src/node.ts`, `src/index.ts`, `nodejs/wishem/scripts/README.md` (the section of the read paths: replace the text of `packageReadPaths`, `ensurePackageFolders`, and the limit of `.pnpm`)
Interfaces: produces `SideReadPaths`, `READ_PATHS_LIMIT`, `packageReadPaths(packages, links?, { limit? })`, `missingPackages`, `deniedPackage`.

- [ ] 1.1 Write failing unit tests of `packageReadPaths` with a layout in a temporary folder: the slot folders of the closure (a package with one dependency gives two slots), a scoped package gives the folder two levels up, the paths of a side do not hold the slot of a package of the other side, a link out of the project gives no path (keep the tests of today), and a `limit` of 200 gives `all: true`, the path of `.pnpm`, and the `warning` text of the spec. Write failing tests of `missingPackages` (a slot that the install adds after the first call is named; `all: true` gives `[]`). Implement D1 and D2. Verify the tests pass.
- [ ] 1.2 Write failing tests of `deniedPackage`: an error with `code` `ERR_ACCESS_DENIED` and a `resource` in a slot gives the name, also for a scope and through `cause`; other errors give `undefined`. Write a failing test of `readScriptSources` in a child process with `--permission` and the slot grants of a layout (a package whose slot is not granted): the `ScriptError` text is the text of the spec for `product`, and for `workbench`. Implement D3. Verify the tests pass.
- [ ] 1.3 Write a failing test in a child process with the slot grants: `failedPackage` (through the `packageFolder` of the `ScriptError`) gives the folder of a granted package that throws at load. Implement D4 in `isStorePackageFolder`. Verify the test passes, and the tests of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-product-build` pass. Update `scripts/README.md`. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-scripts` passes.

## Task 2: The read paths of each script process, and the message in play

Read: D1, D2, D3, D8, "Context", "Interfaces", "Examples"; spec wishem/distribution/project-packages (all); spec wishem/workbench/package-state "A change of the packages is written and installed".

Files: `nodejs/wishem/construct-manager/src/script-process.ts`, `src/script-process.test.ts`, `src/script-packages.child.test.ts`, `src/script-packages-support.ts`, `src/launchers.ts` (print the warning of D2 at the start of a product construct), `src/script-host/host.ts` (print the warning; keep `readPaths`), `nodejs/wishem/construct-manager/README.md` (the read paths), `nodejs/wishem/docs/designer-guide.md` ("A link out of the project": a script reads only the packages of its side; a package added during `play` needs Stop and Run)
Interfaces: consumes `packageReadPaths` and `SideReadPaths` of Task 1; produces `ScriptProcessOptions.readPaths`.

- [ ] 2.1 Write failing tests in `script-process.test.ts`: the options of a product scripts folder hold `<side>/node_modules` and the slot folders, and no path of `.pnpm` itself; `readPaths` is the result of Task 1; a scripts folder of the checkout has no `node_modules` path of `workbench` (keep). Implement. Verify the tests pass.
- [ ] 2.2 Change `script-packages.child.test.ts` (real processes): a product script reads a file of a workbench package by its path and gets `ERR_ACCESS_DENIED`; a workbench script reads `node_modules/.pnpm/lock.yaml` and gets `ERR_ACCESS_DENIED`; the test "imports a package that a layout adds after the start of the process" becomes: the reload of `play` holds `reloadError` with the text of the spec, the earlier code runs, and a new start of the construct imports the package. Keep each model-denial test of today. Verify the tests pass, with the five runs.
- [ ] 2.3 Print the warning of D2 at the start of a product construct process and of the script host, with a test that uses a small `limit` through a test option. Update the construct-manager README and the designer guide. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager` passes (split the test run by file when it is longer than 150 seconds).

## Task 3: A reload from a version of digests in the update package

Read: D6, D7, "Interfaces"; spec wishem/update/update-subsystem "A reload from a version that the process knows only by its digests" and "A reload with an unknown version or digest is refused".

Files: `nodejs/wishem/update/src/library.ts`, `src/library.test.ts`, `src/update.ts`, a new `src/update.restart.test.ts`, `src/index.ts`, `nodejs/wishem/update/README.md`
Interfaces: produces `ScriptDigests`, `ScriptLibrary.digestsOf`, `createRestartLibrary`.

- [ ] 3.1 Write failing tests of `createRestartLibrary`: earlier versions 1 to 3 by digests and a set with a new digest give the set at version 4 and `latest` 4; a set with the digest of version 2 gives it at version 2 (`get(2)` is the set); `digestsOf` gives the digests of each earlier version; `add` continues after `latest`. Implement. Verify the tests pass.
- [ ] 3.2 Write failing tests of each scenario of the delta with a hub of `[time, store, update]`: the reload from version 3 (digests) to 4 sends `reload` only to the components of the changed scripts (two scripts, one changed; the digests of the earlier version are different from the current values), `time/advance` at version 3 is `invalid` with the exact text, a reload with a held fault at version 3 is `invalid`, and a different digest gives the text of `otherCode`. Implement D7. Verify the tests and each existing test of `update` pass. Document the library in `update/README.md`. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-update` passes.

## Task 4: The restart of the script host

Read: D5, D6, "Interfaces", "Sequence", "Failure Modes"; spec wishem/workbench/workbench-scripts (all).

Files: `nodejs/wishem/construct-manager/src/script-host/host.ts`, `src/script-host/process.ts`, `src/script-host/protocol.ts`, `src/script-host/proxy.ts`, `src/script-host/proxy.test.ts`, a new `src/script-host/host.restart.test.ts`, `src/watch-product-scripts.ts` (option `firstVersion`) and its test, `src/task-process.ts` (`running`, `closeWhenIdle`) and its test, `src/node.ts`, `nodejs/wishem/construct-manager/README.md` (the script host)
Interfaces: consumes `packageReadPaths`, `missingPackages` (Task 1), `createRestartLibrary`, `ScriptDigests` (Task 3), `ScriptProcessOptions.readPaths` (Task 2); produces `ScriptHost.missingPackages`, `ScriptHost.restart`, `TaskProcess.running`, `TaskProcess.closeWhenIdle`, the messages `versions` and the new fields of `start` and `ready`, `UpdateProxy.switchAt`.

- [ ] 4.1 Write failing tests of the proxy: after `switchAt(call)`, inputs before the next `update/reload` go to the old call; that reload goes to the new call; a part from it commits the switch, and a refusal keeps the old call; after the commit, a replayed input with a lower sequence number gets its kept answer, and one with no kept answer is refused with the text of D6. Implement. Verify the tests pass.
- [ ] 4.2 Write failing tests of `TaskProcess.running` (0, 1 while a task holds at a hold point of the test, 0 after) and of `closeWhenIdle`. Write failing tests of `watchProductScripts` with `firstVersion` (the first new version is `firstVersion + 1`). Implement. Verify the tests pass.
- [ ] 4.3 Write the failing test `host.restart.test.ts` (real processes, a layout with a workbench scripts folder): `missingPackages()` names a package that the layout adds after the start; `restart()` gives the version after the last version of the old process and the changed names; after `commit()` the `pid` changes, the old process ends, an apply call runs the new code, and the next change of the folder gives the next version; a script with a syntax error makes `restart()` reject and keeps the old process; a refused reload and `abort()` keep the old process. Implement the protocol, the start with `earlier` and `from` in `process.ts`, and `restart()` in `host.ts`. Verify the test passes, with the five runs, and that no process stays after a pass or a failure. Update the README. Verify `heavy.mjs pnpm exec turbo run build typecheck lint --filter @thrashplay/wishem-construct-manager` passes.

## Task 5: The restart in the workbench

Read: D5, D6, "Examples", "Failure Modes", test guide; spec wishem/workbench/workbench-scripts (all); spec wishem/workbench/package-state "A change of the packages is written and installed".

Files: `nodejs/wishem/construct-manager/src/script-host/attach.ts`, `src/script-host/attach.test.ts`, a new `src/script-host/attach.restart.test.ts`, `nodejs/wishem/workbench-app/scripts/start.ts` (only when the restart needs the root of the project or the log), `nodejs/wishem/workbench-app/src/start.packages.test.ts`, `nodejs/wishem/workbench-app/README.md` (the lines of the terminal and the restart), `nodejs/wishem/construct-manager/README.md`, `nodejs/wishem/docs/architecture/README.md` (the rows of the workbench script process and of the task process: the start again after an install; no diagram changes)
Interfaces: consumes `ScriptHost.restart`, `ScriptHost.missingPackages`, `TaskProcess.running` (Task 4).

- [ ] 5.1 Write the failing test `attach.restart.test.ts` (real processes, a hub with the script host and a layout): the scan after an added package starts the new process, the record gets one `update/reload` with the next version, the part `update` has the version of the hub (the item (4) of the ruling: the version of the part after the restart equals the version in the record and in the new process; the next change gives the next version in both), and the line of the spec; a task that holds at a hold point of the test keeps the old process and gives the `reloadError` text of the spec; after the release and a new save, the restart; a held fault keeps the old process; a failed start prints the line of D6 step 5 and submits the scan of the old process. Implement D5 and D6 step 4 and 5 in `attachScriptHost` (one restart at a time). Verify the test passes, with the five runs.
- [ ] 5.2 Write a failing test of the rewind across the restart: a history in which each restored value differs (the renames `1`, then `12` after the restart); the rewind gives the kept answers, the part `update` has the earlier version, an input before the reload of the restored code is `invalid` with the text of the spec, and after the reload the input works. Implement what the test needs. Verify the test passes, with the five runs.
- [ ] 5.3 Change `start.packages.test.ts` when it tests the import of a new package. Update the READMEs. Verify `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager` and the tests of `@thrashplay/wishem-workbench-app` pass (split by file).

## Task 6: The test guide, the milestone guide, and the changesets

Read: test guide, "Risks / Trade-offs"; spec wishem/workbench/package-state "A change of the packages is written and installed"; spec wishem/distribution/project-packages "A script process reads only the package folders of its side".

Files: `nodejs/wishem/workbench-archive/tests/package-inputs.guide.test.ts`, `tests/packages.guide.test.ts` (step 3, when it imports a package added after the start), `nodejs/wishem/docs/milestones/script-packages.md` (section 1 step 3: the color changes after Stop and Run; section 3: the restart line; "What the writer did not do"), `nodejs/wishem/docs/designer-guide.md` (the workbench restart), `.changeset/1199-*.md`
Interfaces: consumes the behavior of Tasks 1 to 5.

- [ ] 6.1 Change step 3 of `package-inputs.guide.test.ts`: after the import of `noise`, `play` holds `reloadError` with the text of the spec, the count grows by 1, the process id does not change; then Stop and Run gives a new process id and a count that grows by 2. Change step 4: the workbench script process has a new process id, the terminal has the restart line, and the next rename adds `bonus`. Add a step: a product script that reads `node_modules/.pnpm/lock.yaml` gets `ERR_ACCESS_DENIED`. Verify each failing run before the change of the behavior is in the report (run the test on the commit before Task 1 when the step depends on Tasks 1 to 5), and that the file passes with the five runs.
- [ ] 6.2 Do steps 1 to 6 of "The test guide" with real processes, and write the real result of each step in the report. Update the milestone guide and the designer guide with these results.
- [ ] 6.3 Add one changeset for each distinct change, with the packages and bumps of "Package Impact". Verify `pnpm exec changeset status` lists them.

## Workflow follow-up

- Break-test `@thrashplay/wishem-scripts`, `@thrashplay/wishem-update`, and `@thrashplay/wishem-construct-manager` (the `break-test` skill) before the final review.
- Read the main specs of the modified requirements on `main` again before the archive.
- Archive the change, and finish with `superpowers:finishing-a-development-branch`.
