# Tasks

Each implementer writes the tests first and shows the failing run in the report. A task with real processes follows design.md "Tests and fixtures", with its margin rule (each time limit at least 3 times the measured time). Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Node.js 26 is the only Node.js. Write docs and comments in ASD-STE100. Each task writes its own changeset `.changeset/1570-<nn>-<name>.md` with the bumps of design.md "Package Impact". Report each finding outside the task and do not correct it.

## Task 1: The run of a play-test moves to construct-manager

Read: design.md "Context", D4, "Interfaces", "Tests and fixtures"; spec `wishem/agent/kept-play-test` "The run of a kept play-test is the run of playTest"

Files: `construct-manager`: `src/play-test-run.ts` (new), `src/play-test-run.test.ts` (new), `src/node.ts`, `src/index.ts` (the type `PlayTestStep`), `README.md`; `agent`: `src/tools/play-test.ts`, `src/tools/types.ts`, `src/tools/values.ts` (moved; `read-game.ts` imports `valuesOf` from `@thrashplay/wishem-construct-manager`), `src/index.ts`, `package.json` (`construct-manager` in `dependencies`); `docs/architecture/packages-*.svg` (render script); `.changeset/1570-01-play-test-run.md`
Interfaces: produces `runPlayTest`, `RunPlayTestOptions`, `PlayTestStep`, and the moved types `PlayTestConstruct`, `PlayTestLauncher`, `PlayTestResult`, `PlayTestValue` (Task 2, Task 4, Task 6, Task 7 consume them).

- [ ] 1.1 Write `play-test-run.test.ts` first with `inProcessLauncher` and a `mkdtemp` copy of `sample-product/scripts`: 3 ticks add 3 to `count`; a `set` and a `send`; a refused step gives `stopped` `refused`; an abort of `signal` rejects and closes the construct (the abort test uses a launcher that holds the launch until the test releases it with a deferred promise: abort (a) while the launch is held, then release it, and (b) after the first `advance` step gives its values and before the next step, with a launcher whose step waits on a deferred; each case rejects, and the `close` of the construct of the launcher was called once); a launch error gives `{ ok: false, text }`. Show the failing run.
- [ ] 1.2 Move `runSteps`, `launchAndRun` (without the tool context), `Stop`, the limits, and `valuesOf` to `play-test-run.ts`. `playTest` keeps the argument checks, the busy rule, the session close, `filesWritten`, and the construct counter, and calls `runPlayTest`. `agent` exports the moved types again. Verify that each current test of `agent/src/tools/play-test*.test.ts` passes with no change of its expectations.
- [ ] 1.3 Run the render script of the package dependency view (`node nodejs/wishem/docs/architecture/render.mjs`) and check `render.mjs --check`. Add `runPlayTest` to the README of `construct-manager`. Verify with `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager`, then the same with `--filter @thrashplay/wishem-agent`.

## Task 2: The form and the check of a kept play-test

Read: design.md D2, D5, "Interfaces", "Examples"; spec `wishem/agent/kept-play-test` "A kept play-test is one file of the product", "The form of a kept play-test", "A kept play-test names only components and fields of the product", "A kept play-test passes when each expected value is the value of the run"

Files: `construct-manager`: `src/kept-play-test.ts` (new), `src/kept-play-test.test.ts` (new), `src/index.ts` (or a subpath export `./kept-play-test`, see 2.3), `package.json` (`zod: catalog:`), `README.md`; `pnpm-lock.yaml`; `.changeset/1570-02-kept-play-test-form.md`
Interfaces: consumes `PlayTestResult` (Task 1); produces `KeptPlayTest`, `KeptPlayTestProblem`, `KeptPlayTestFailure`, `KEPT_PLAY_TEST_NAME`, `keptPlayTestPath`, `parseKeptPlayTest`, `formatKeptPlayTest`, `checkExpectations`, `describeFailure` (Task 4, Task 6, Task 7 consume them).

- [ ] 2.1 Write the unit tests first with the sample product model: a correct file; each problem of D2 (not JSON, an extra key, no `rule`, 0 steps, 201 steps, 10001 ticks, an `expect` of a `set` step, a step number above the count, a component or a field that the model does not have, a name that breaks the rule), each problem with its path; `formatKeptPlayTest` and then `parseKeptPlayTest` give the same value; `checkExpectations` with hand-made results: a pass, a wrong value, a fault, a stop, a removed component; `describeFailure` gives the labels and the IDs. Show the failing run.
- [ ] 2.2 Write `kept-play-test.ts` with no Node.js API (the root entry test `root-entry.test.ts` stays green).
- [ ] 2.3 The page of `workbench-app` imports the root entry of `construct-manager` (`Page.tsx`, `tools/RunTool.tsx`, `tools/use-stage-link.ts`, `tools/stage-input.ts`, `tools/run-state.ts`). Check that the build of the `workbench-app` page has no new chunk of `zod` (tree-shaken). If it has one, put the form in the subpath export `./kept-play-test` and import it only in `agent` and `command`. Verify with `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager`, then the same with `--filter @thrashplay/wishem-workbench-app` (no `test:ui`).

## Task 3: The code role tests

Read: design.md "Context", D3, "Interfaces"; spec `wishem/core/code` "The code part has the role tests"; spec `wishem/host-nodejs/code-storage` "The code storage keeps the folder of the kept play-tests"

Files: `core`: `src/code.ts`, `src/code.test.ts`, `README.md`; `host-nodejs`: `src/code-folders.ts`, `src/code-storage.ts`, `src/repair-code-folders.ts`, `src/start-construct.ts`, their tests (a new `src/code-storage.tests.test.ts`), `README.md`; `workbench-app`: `scripts/start.ts`, `scripts/call-tools.ts`, their option tests; `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs` (the container "Product tests folder": the code storage of the product reads, watches, and writes it; the paragraph of the code folders); each reader of the code part that 3.3 finds; `.changeset/1570-03-code-role-tests.md`
Interfaces: produces `CodeRole` `'tests'`, `CodeFolders.tests`, and the option `--product-tests` (Task 5, Task 6, Task 8 consume them).

- [ ] 3.1 Write the tests first: the names of the scenario of `wishem/core/code`; a `set-files` input with `tests/count-adds-one.playtest.json`; the first read, a write, a hand edit, and a replaced file of a tests folder in `host-nodejs`; a file `notes.txt` in the folder is not state. Show the failing run.
- [ ] 3.2 Add the role to `core` and `host-nodejs` (D3). Add `--product-tests` to `start.ts` and `call-tools.ts` and give it to the code storage of the product. Verify with `heavy.mjs pnpm exec turbo run build typecheck lint test` with `--filter` for `@thrashplay/wishem-core`, `@thrashplay/wishem-host-nodejs`, and `@thrashplay/wishem-workbench-app` (one command for each package; `workbench-app` with no `test:ui`).
- [ ] 3.3 Find each reader of the code part that lists or checks entries (`grep -rnE "CodePart|codeParts|product-code|CodeRole|'(scripts|views)/'|\"(scripts|views)/\"|isCodePath|isCodeFileName" nodejs/wishem/*/src nodejs/wishem/*/scripts`; it must also find `agent/src/runner/undo.ts`, `agent/src/check/read-files.ts`, `core/src/packages.ts`, `workbench-app/src/tools/PackagesTool.tsx`, and `RunTool.tsx`). For each one that a `tests/` entry could change, add a test with a `tests/` entry and make it read only its own role. List each reader and the result in the report.

## Task 4: The command wishem test

Read: design.md D5, D7, "Sequence", "Failure Modes", "Examples", "Tests and fixtures"; spec `wishem/host-nodejs/cli` "The command has the subcommand build", "wishem test runs each kept play-test", "wishem test with no kept play-test", "wishem test changes nothing", "wishem test refuses a usage that is not correct"; spec `wishem/agent/kept-play-test` "A kept play-test passes when each expected value is the value of the run", "The run of a kept play-test is the run of playTest"

Files: `command`: `src/cli.ts`, `src/test-command.ts` (new), `docs/architecture/README.md`, `docs/architecture/render.mjs`, `src/cli.test-command.test.ts` (new), `src/cli.test-command.process.test.ts` (new), `src/cli.test.ts` (usage), `README.md`; `.changeset/1570-04-wishem-test.md`
Interfaces: consumes `runPlayTest` (Task 1), `parseKeptPlayTest`, `checkExpectations`, `describeFailure` (Task 2); produces the subcommand `test` (Task 5, Task 8 consume it).

- [ ] 4.1 Write the tests first, with the built command in a child process and `mkdtemp` copies (sample product, and the fight of `agent/fixtures/play-test`), each kept play-test a new file written by the test: one pass (exit 0); `Count` adds 2 (exit 1, the line names the step, the component, the field, `3`, and `6`); the fight with `set`, `send` with `values`, and `advance` passes with `defeated` `true`; a `random()` script passes in two runs; one pass and one failure (two lines, exit 1); a fault (the message) and a refused step (the problem); a file that is not JSON and a file with an unknown component (the file and the problem; the other play-test runs); no folder and an empty folder (the line, exit 0); the usage errors (exit 2) and a model that is not correct (exit 1). Show the failing run.
- [ ] 4.2 Write `test-command.ts` (D7) and the usage line. Add the test of "wishem test changes nothing": the sha256 of each file of the copy before and after; no task (the fixture `Beacon` with the fake image service logs no request); a hub with the construct list and `play` (`attachConstructManager`, `inProcessLauncher`, paused) keeps its record and its values during a run. Add a process test of Ctrl+C: `wishem test` with a kept play-test whose script waits in a handler until a marker file exists. The test waits for the line of the start of the construct process (own limit), sends SIGINT, and checks that the command ends, that no process of the run is left (the PID of the construct process from the launch line is gone), and that no file of the copy changed (sha256). Run each test file with real processes 5 times (3 plain, 2 with `under-load.mjs`).
- [ ] 4.3 Add a section "wishem test" to the README of `command`. Verify with `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-command` (divide by test file when a run is longer than 150 seconds).
- [ ] 4.4 Update `docs/architecture/README.md` and `render.mjs`: the row of the Wishem command process gets `test` (it reads the product model, the bytes, and the product tests folder, and starts a product construct process with no clock and no task process for each kept play-test, through `childProcessLauncher`). The container "Product tests folder" has an arrow from the Wishem command process (reads). The launcher of `workbench-archive` runs `start`, `build`, and `test`. Run `node nodejs/wishem/docs/architecture/render.mjs` and `render.mjs --check`.

## Task 5: The installed command and the project

Read: design.md D8, D9; spec `wishem/distribution/project` "One command makes a new project", "wishem workbench gives the kept play-tests to the workbench", "wishem test runs the kept play-tests of a project"; spec `wishem/distribution/workbench-archive` "The installed wishem command has five subcommands"; spec `wishem/distribution/product-build` "The product build holds no kept play-test"

Files: `workbench-archive`: `src/launcher/cli.ts`, `src/launcher/usage.ts`, `src/launcher/usage.test.ts`, `src/launcher/project-paths.ts`, `src/launcher/project-paths.test.ts`, `src/launcher/new-project.ts`, `src/launcher/new-project.test.ts`, `src/launcher/workbench.ts`, `src/launcher/workbench.test.ts`, a launcher test of `wishem test`, `README.md`; `command`: a build test in `src/cli.build.test.ts` (D9); `.changeset/1570-05-installed-wishem-test.md`
Interfaces: consumes the subcommand `test` (Task 4) and `--product-tests` (Task 3).

- [x] 5.1 Write the tests first: the five usage lines; `projectPaths` gives `productTests`; `wishem new` makes `product/tests/` and `README.txt` names `wishem test`; `wishem workbench` makes the folder in a project of an earlier version and gives `--product-tests`; `wishem test` in a new project (no play-test, exit 0), in a project with one kept play-test (pass, exit 0), and in a folder that is not a project (exit 1); a build of a project with a kept play-test holds no file and no text of it. Show the failing run.
- [x] 5.2 Write D8. Run `build` of `@thrashplay/wishem` before its `lint` (design.md "Open bugs", #1761): verify with `heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem`, then `heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem`, and the build test with `--filter @thrashplay/wishem-command`.

## Task 6: The agent keeps, lists, reads, and removes kept play-tests

Read: design.md D2, D3, D6, "Interfaces", "Examples"; spec `wishem/agent/kept-play-test` "A kept play-test is one file of the product", "keepPlayTest keeps a play-test only when it passes", "One undo of the wish removes the kept play-tests of the wish", "The agent lists, reads, and removes kept play-tests"; spec `wishem/agent/tool-server` "The tool server is an MCP endpoint on the loopback address"

Files: `agent`: `src/tools/kept-play-tests.ts` (new), `src/tools/kept-play-tests.test.ts` (new), `src/tools/schemas.ts`, `src/tools/types.ts` (`TargetFolders.tests`), `src/mcp.ts`, `src/tool-server.ts`, `src/tool-server.test.ts` (the list), `README.md`; `.changeset/1570-06-keep-play-test-tools.md`
Interfaces: consumes `runPlayTest` (Task 1), the form and the check (Task 2), the role `tests` (Task 3); produces the tools `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest` (Task 8 consumes them).

- [x] 6.1 Write the tests first with `startFixture`, a session, an MCP client, and `inProcessLauncher`: a keep that passes (the code part holds the file, the input has the source of the wish, `replaced` `false`; a second keep gives `replaced` `true`); a keep that fails (each failure line; no input); a name that breaks the rule; a component that the product has not; the busy error; no tests folder; list in the order of the names, with a file that is not correct; read; remove; a name that is not kept; an undo test: wish 1 keeps `count-adds-three` with the rule `R1` and `count` 3 after 3 ticks; wish 2 keeps `count-adds-three` with the rule `R2` and 2 steps of `advance` (1 and 2 ticks), `count` 3 after step 2; wish 2 also removes `b-rule` that wish 1 kept. Undo of wish 2: the code part holds the text of wish 1 (rule `R1`, one step), which differs from the text of wish 2, and holds `b-rule` again. Undo of wish 1: no `tests/` entry. Show the failing run.
- [x] 6.2 Write the tools (D6), the schemas, the registration in `mcp.ts`, and the list and its count in `tool-server.test.ts`. Verify with `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent`.

## Task 7: The tool runPlayTests and the system prompt

Read: design.md D5, D6, "Failure Modes"; spec `wishem/agent/kept-play-test` "runPlayTests runs each kept play-test", "The run of a kept play-test is the run of playTest"

Files: `agent`: `src/tools/kept-play-tests.ts`, `src/tools/run-play-tests.test.ts` (new), `src/tools/run-play-tests.process.test.ts` (new), `src/tools/schemas.ts`, `src/mcp.ts`, `src/tool-server.test.ts`, `prompt/system.md`, `src/system-prompt.test.ts`, `README.md`; `.changeset/1570-07-run-play-tests.md`
Interfaces: consumes Task 6; produces the tool `runPlayTests` (Task 8 consumes it).

- [x] 7.1 Write the tests first: two kept play-tests, one that passes and one that fails (two items); `names` with one name and with a name that is not kept; a file that is not correct and a play-test that passes; with `childProcessLauncher`, the fight of `agent/fixtures/play-test` with a `set`, a `send` with `values`, and an `advance` passes with `defeated` `true`, and a `random()` play-test passes in two runs. Show the failing run. Run the process test file 5 times (3 plain, 2 with `under-load.mjs`).
- [x] 7.2 Write the tool. Add the five tools to "Your tools" of `prompt/system.md` (one line each) and to the exceptions of the rule of `target`. Verify that `system-prompt.test.ts` and `guide-topics.test.ts` pass, and verify with `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent`.

## Task 8: The workbench keeps a play-test from a wish

Read: design.md D3, D6, D8, "Sequence", "Tests and fixtures"; spec `wishem/agent/kept-play-test` "keepPlayTest keeps a play-test only when it passes", "One undo of the wish removes the kept play-tests of the wish", "The agent lists, reads, and removes kept play-tests"; spec `wishem/host-nodejs/cli` "wishem test runs each kept play-test"

Files: `workbench-app`: `scripts/start.ts` (the folder to the tool server), `scripts/kept-play-test.e2e.test.ts` (new, with the scripted adapter), `package.json` (`@thrashplay/wishem-command` in `devDependencies`), `README.md`; `docs/architecture/packages-*.svg` (render script); `.changeset/1570-08-workbench-kept-play-test.md`
Interfaces: consumes the tools (Task 6, Task 7), `--product-tests` (Task 3), and `wishem test` (Task 4).

- [x] 8.1 Write the test first: the `start` script with a `mkdtemp` copy of the sample product (with `--product-tests`) and the scripted adapter. A wish "keep a test for this rule" calls `keepPlayTest` (3 ticks add 3 to `count`) and `reply` with the name; the file is in `product/tests/`; the reply names it; then `wishem test --product … --product-scripts … --tests …` of the built command passes with exit 0 (acceptance 1); a second wish lists and removes it; an undo of the first wish removes the file (the file exists before the undo and is gone after it). Show the failing run. Run the file 5 times (3 plain, 2 with `under-load.mjs`).
- [x] 8.2 Connect the folder to the tool server. Run the render script of the package dependency view and check `render.mjs --check`. Verify with `heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` (no `test:ui`).

## Task 9: The designer guide, the glossary, and the test guide

Read: design.md D2, D7, D8, "Examples", "The test guide"; spec `wishem/host-nodejs/cli` "wishem test runs each kept play-test", "wishem test with no kept play-test"; spec `wishem/distribution/project` "wishem test runs the kept play-tests of a project"

Files: `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/glossary.md` ("Kept play-test"), `nodejs/wishem/docs/milestones/play-test.md`, each blueprint text that names a kept play-test (`grep -rn "kept play-test\|keeps a play-test" nodejs/wishem/docs`); `.changeset/1570-09-docs.md` (empty)

- [x] 9.1 Add a section on the kept play-test and `wishem test` to the designer guide: what a kept play-test is, a wish that keeps one, the command, its output, and its exit codes. Add the term to the glossary. Mark each settled **Proposed** item of the blueprint as settled text.
- [x] 9.2 Add the section "Kept play-tests" to `docs/milestones/play-test.md` (design.md "The test guide"). Run each command of the section in a `mkdtemp` folder and verify that each result is as written. Remove the line of the kept play-test from "What the milestone did not build" of `docs/milestones/play-test.md`. Verify with `heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-docs-check`.

## Workflow follow-up

- Break-test `construct-manager` (`play-test-run.ts`, `kept-play-test.ts`), the `test` subcommand of `command`, and the new tools of `agent` before the final review.
- Archive the change after the final review, and finish the branch.
