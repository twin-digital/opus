# Tasks

Run each heavy command as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` from the root of the worktree (exit 75: try again, at most 40 times; exit 124: stop and report `lslocks`). A fresh worktree needs `pnpm install --frozen-lockfile` and a build of the dependencies of `workbench-app` (`pnpm turbo run build --filter "@thrashplay/wishem-workbench-app^..."` through `heavy.mjs`) before the child cases can start `scripts/start.ts`. Report each finding outside the task, and do not correct it. Run no `test:ui` and no Playwright. Run Prettier on each changed file.

## Task 1: The option layer of the start script

Read: design.md "Context", D1, D3, "Rules of the tests", "The test guide", "Interfaces", "Package Impact"

Files: `nodejs/wishem/workbench-app/scripts/start.ts`, `nodejs/wishem/workbench-app/src/start.options.test.ts` (new), `nodejs/wishem/workbench-app/src/start.test.ts`, `nodejs/wishem/workbench-app/src/start.agent.guide.test.ts`, `.changeset/2650-start-option-functions.md` (new), `.changeset/2650-workbench-app-dependents.md` (new)

- [ ] 1.1 Write `src/start.options.test.ts` with each case of D1 for `optionsFromArgs` and `claudeAdapterOptions`. Run it and record the failing run (the two exports do not exist yet).
- [ ] 1.2 Add `optionsFromArgs` and `claudeAdapterOptions` to `scripts/start.ts` as D1 and "Interfaces" say. Make `main` call `optionsFromArgs(process.argv.slice(2))` inside its `try`, and `startWorkbench` call `createClaudeAdapter(claudeAdapterOptions(options, process.env))`. Run the new file until it passes.
- [ ] 1.3 For each case of D1 that moves, break the code that it checks, run the new case, record the failing line, and put the code back (see "Rules of the tests").
- [ ] 1.4 Remove from `start.test.ts` the moved child cases: the 4 rows of the `it.each` of the port numbers except `['--port', 'abc']` (K8), the empty `--product` case, the empty `--product-scripts` case, and the four `INIT_CWD` cases (`--model`, `--product`, `--product-scripts`, `--product-views`). Keep K12. Remove the case `WISHEM_AGENT_MODEL ...` from `start.agent.guide.test.ts`.
- [ ] 1.5 Run step 1, 2, and 3 of "The test guide" and record the output and the exit codes. Run `start.test.ts`, `start.options.test.ts`, and `start.agent.guide.test.ts` (one file in each command), and typecheck and lint of `@thrashplay/wishem-workbench-app` with a turbo filter.
- [ ] 1.6 Add the patch changeset `2650-start-option-functions.md` for `@thrashplay/wishem-workbench-app`, and the patch changeset `2650-workbench-app-dependents.md` for `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem`.

## Task 2: The start cases in the test process

Read: design.md "Context", D2, D3, "Rules of the tests", "Interfaces"

Files: `nodejs/wishem/workbench-app/src/test/start-in-process.ts` (new), `nodejs/wishem/workbench-app/src/start.in-process.test.ts` (new), `nodejs/wishem/workbench-app/src/start.test.ts`, `.changeset/2650-start-tests-in-process.md` (new)

- [ ] 2.1 Write `src/test/start-in-process.ts` with `runInProcess` as D2 and "Interfaces" say.
- [ ] 2.2 Write `src/start.in-process.test.ts` with each case of D3 that moves, mapped by the table of D2. Keep each check. Run the file until it passes. A case whose check needs a line that does not come through `log` stays in `start.test.ts`; record it in the report.
- [ ] 2.3 For each moved case, break the code that it checks, run the case, record the failing line, and put the code back.
- [ ] 2.4 Remove the moved cases from `start.test.ts`. Check that K1 to K11 of D3 stay in it (K12 stays from Task 1). Run `start.test.ts` and `start.in-process.test.ts` (one file in each command), and typecheck and lint of `@thrashplay/wishem-workbench-app`.
- [ ] 2.5 Run `start.in-process.test.ts` 5 times: 3 plain runs and 2 runs with `under-load.mjs`. Record the result line of each run, and the sum of the times of `start.test.ts` and `start.in-process.test.ts`.
- [ ] 2.6 Add the patch changeset `2650-start-tests-in-process.md` for `@thrashplay/wishem-workbench-app`.

## Task 3: The view cases in the test process

Read: design.md "Context", D2, D4, "Rules of the tests", "Interfaces"

Files: `nodejs/wishem/workbench-app/src/start.views.in-process.test.ts` (new), `nodejs/wishem/workbench-app/src/start.test.ts`, `nodejs/wishem/workbench-app/src/test/start-in-process.ts`

- [ ] 3.1 Write `src/start.views.in-process.test.ts` with each case of D4 that moves, and the helpers that they use, mapped by the table of D2. Keep each check. Run the file until it passes.
- [ ] 3.2 For each moved case, break the code that it checks, run the case, record the failing line, and put the code back.
- [ ] 3.3 Remove the moved cases and the case "writes and changes no generated file with --no-view-types" from `start.test.ts`. Check that "writes the generated file of a sidecar that arrives before the scan of the watcher ends" and the describe "in this process" stay. Run `start.test.ts` and `start.views.in-process.test.ts` (one file in each command), and typecheck and lint of `@thrashplay/wishem-workbench-app`.
- [ ] 3.4 Run `start.views.in-process.test.ts` 5 times: 3 plain runs and 2 runs with `under-load.mjs`. Record the result line of each run.

## Task 4: The tasks module of e2e-server

Read: design.md "Context", D5, "Rules of the tests", "Interfaces"

Files: `nodejs/wishem/workbench-app/scripts/e2e-server-tasks.ts` (new), `nodejs/wishem/workbench-app/src/e2e-server-tasks.test.ts` (new), `nodejs/wishem/workbench-app/scripts/e2e-server.ts`, `nodejs/wishem/workbench-app/src/e2e-server.modes.test.ts`, `.changeset/2650-e2e-server-tasks-module.md` (new)

- [ ] 4.1 Write `src/e2e-server-tasks.test.ts` with each case of D5. Run it and record the failing run (the module does not exist yet).
- [ ] 4.2 Write `scripts/e2e-server-tasks.ts` as D5 and "Interfaces" say. Make `scripts/e2e-server.ts` call `tasksRefusal` before the first `await mkdtemp(`, and `copyTasksFixture` in the copy branch of `--tasks`. Run the new file until it passes.
- [ ] 4.3 Change `e2e-server.modes.test.ts` as D5 says: remove the moved cases, shorten "keeps a changed model and the store file of a root at each start" to one start, keep one refusal row, and change the checks of the source order. Break the code of each moved and shortened case, run it, record the failing line, and put the code back.
- [ ] 4.4 Run `e2e-server.modes.test.ts` and `e2e-server-tasks.test.ts` (one file in each command), and typecheck and lint of `@thrashplay/wishem-workbench-app`. Run `e2e-server.modes.test.ts` 5 times: 3 plain runs and 2 runs with `under-load.mjs`. Record the result line of each run.
- [ ] 4.5 Add the patch changeset `2650-e2e-server-tasks-module.md` for `@thrashplay/wishem-workbench-app`.

## Task 5: Measure and report

Read: design.md "Context", D8, "The sort of the tests", "The test guide", "Owner decisions"

Files: none in the repository (the report and two comments on GitHub)

- [ ] 5.1 Measure the groups of D8 with the command of "Time before the change". Save the JSON reports under `.superpowers/` and give the paths in the report. Run step 4 and step 5 of "The test guide".
- [ ] 5.2 Post a comment on #2650 (`GH_ORG=twin-digital gh issue comment 2650 -R twin-digital/opus --body-file <file>`) with the table before and after (the tests and the sum of the file times of each group), and one line for each new file.
- [ ] 5.3 Post a comment on #2208 that names the items of #2208 that this part completes, and the files of `start.*` that it did not sort (Owner decision 3). Do not close #2208.
