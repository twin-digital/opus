# Design

## Context

All paths are in `nodejs/wishem/workbench-app/` unless the text names another folder.

`src/start.test.ts` mocks `vite`, `node:fs` `watch`, `startConstruct`, and `attachConstructManager` for the whole file. Its in-process cases give `vite.createServer` a fake server. Its other cases start `scripts/start.ts` as a child process with `spawn('node', [script, ...])`. A child start loads the module graph of `start.ts`, starts a real Vite server, and stops on `SIGKILL` in `afterEach`.

`startWorkbench` (in `scripts/start.ts`) sends each line that the script prints through `options.log`, also `wishem: model ...`, `wishem: link at ...`, and `wishem: workbench at ...`. `main` only parses the arguments (`parseArgs({ options: OPTION_SPEC })`, strict), calls `optionsFromValues`, and calls `runWorkbench`. `runWorkbench` holds the signal handlers and the exit codes. `exitAfter` prints `wishem: <message>` for an error that is not a `StartError`, and exits with 1.

`src/start.project-views.test.ts` and the guide tests already start the workbench in the test process with `startWorkbench` and a real Vite server. A start there costs 0.03 to 0.5 s after the first start of the file.

### Time before the change

Measured on 2026-12-17 in the planning worktree at `origin/main` `1481f1ac4`, with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run <files> --reporter=json --outputFile=<file>`. The time of a file is `endTime - startTime` of the JSON report. The machine ran other agents.

| Files                               | Tests | Sum of file times |
| ----------------------------------- | ----- | ----------------- |
| `src/start.test.ts`                 | 110   | 48.7 s            |
| `src/start.project-views.test.ts`   | 17    | 7.0 s             |
| `src/start.view-packages.test.ts`   | 10    | 9.7 s             |
| `src/e2e-server.modes.test.ts`      | 45    | 14.8 s            |
| 37 files `src/start*guide*.test.ts` | 101   | 134.5 s           |
| Total                               | 283   | 214.7 s           |

In `start.test.ts`, a child start that the script refuses costs about 0.3 s. A full child start costs 0.5 to 2.7 s. The in-process cases with the fake page server cost 0.1 to 0.4 s. The two files of the page server were 47.3 s and 31.0 s in the study of #2427. Earlier parts of #2427 made them faster.

## Goals / Non-Goals

**Goals:**

- Move each case of the files of this part that a lower layer can check to that layer, with the same checks.
- Keep a small set of real child starts of `scripts/start.ts` and `scripts/e2e-server.ts`.
- Sort each test of the files of this part (see "The sort of the tests").
- Measure the files before and after, and give the result in a comment on #2650.

**Non-Goals:**

- No change of the behavior of `scripts/start.ts` or `scripts/e2e-server.ts`.
- No test that waits for a real time limit (part B, #2651), no art-judge test (part C), no jsdom cost (part D).
- No change of a step of a test guide. The flow requires each step of a test guide as a test with real processes (`docs/flow/briefs-and-reviews.md`, "The steps that a person does").
- The other `start.*` files of `workbench-app` (for example `start.scripts.test.ts`, `start.packages.test.ts`) are not in this part.

## Decisions

### D1: The option layer of the start script

`scripts/start.ts` exports `optionsFromArgs(args)`. It calls `parseArgs({ args, options: OPTION_SPEC })` (strict, as now) and gives the values to `optionsFromValues`. `main` calls `optionsFromArgs(process.argv.slice(2))` in its `try`, so the output and the exit code of `main` do not change.

`scripts/start.ts` also exports `claudeAdapterOptions(options, env)`. It holds the two expressions that `startWorkbench` has now: the `command` from `options.claudeCommand`, and the `model` from `options.agentModel`, else from `env.WISHEM_AGENT_MODEL` when that value is not empty. `startWorkbench` calls `createClaudeAdapter(claudeAdapterOptions(options, process.env))`.

The new file `src/start.options.test.ts` (no mocks, `// @vitest-environment node`) tests both functions:

- `optionsFromArgs` resolves a relative `--model`, `--product`, `--product-scripts`, and `--product-views` against `INIT_CWD` (the four cases of `start.test.ts`). The test sets `process.env.INIT_CWD` and puts back the old value in `finally`.
- `optionsFromArgs` throws `--product must be a folder` and `--product-scripts must be a folder` for an empty value, `--port must be a number from 0 to 65535` for `65536`, `1.5`, `-1` (as `--port=-1`), and `abc`, and `--hub-port must be a number from 0 to 65535` for `65536`.
- `optionsFromArgs` throws an error whose message is `Unknown option '--product-code'` for the removed option.
- `optionsFromArgs(['--no-view-types']).viewTypes` is `false`, and `optionsFromArgs([]).viewTypes` is `true`.
- `claudeAdapterOptions`: `agentModel` wins over `WISHEM_AGENT_MODEL`; `WISHEM_AGENT_MODEL` applies when `agentModel` is not set; an empty `WISHEM_AGENT_MODEL` gives no `model`; no value gives no `model` key; `claudeCommand` gives `command`.

`main` keeps the format `wishem: <message>` and the exit code 1. The child case K8 (see D3) checks them for one port row, and the child case "rejects the removed option --product-code" stays a child case as K12 for the strict parse in `main`. The case "WISHEM_AGENT_MODEL gives the model to the Claude command" stays a real guide case: it checks that `startWorkbench` gives `process.env` to `claudeAdapterOptions`. The case "the option agentModel gives the model to the Claude command with --model" stays a real guide case: it checks that `startWorkbench` gives the result of `claudeAdapterOptions` to the adapter. `agent/src/adapters/claude.test.ts` already checks that `model` gives `--model`.

### D2: The in-process start helper

The new file `src/test/start-in-process.ts` holds `runInProcess` (see "Interfaces"). It calls `startWorkbench({ ...optionsFromArgs(args), log, ...extra })`. A moved case keeps its command-line arguments, so the options are the same as in the child start. `log` adds each line and `'\n'` to one text, so `output()` gives the same text as the stdout of the child for the lines that `startWorkbench` prints.

`runInProcess` applies the two limits itself (`START_MS` and `CLOSE_MS`, 20 s each); each test timeout is at least 30 s. A moved case changes only the way it starts and stops. The checks stay. These rules map the child forms:

| Child form                                                         | In-process form                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `start([...])`, `startReady()`, `startProduct(...)`, `startRaw`    | `runInProcess([...])` with the same arguments, then `await run.started`        |
| the address from `wishem: workbench at` or `wishem: link at`       | `workbench.pageUrl`, `workbench.linkUrl` (the lines stay in `output()`)        |
| `expect(await run.exit).toBe(1)` or `.not.toBe(0)` after a refusal | `await expect(run.started).rejects.toBeInstanceOf(StartError)`                 |
| `run.child.kill('SIGINT')` and exit code 0 in the middle of a case | `await run.close()` resolves                                                   |
| `env: { INIT_CWD: folder }` of the child                           | `process.env.INIT_CWD = folder` before `runInProcess`, put back in `afterEach` |

A case whose check reads a line that only the stdout or stderr of the child process gives (a line that does not come through `log`) stays a child case. The implementer records each such case in the report and in the table of D3 or D4.

Each new file closes each run in `afterEach` (`run.close()`, also after a refused start), removes its folders, and checks that no process is left under its folder. Each wait keeps its limit from `start.test.ts` (20 s for a wait, 30 s to 60 s for a test).

The new files do not mock `vite`. Vitest runs each file in its own worker, so the mocks of `start.test.ts` do not apply to them.

### D3: The start cases in the test process (Task 2)

The new file `src/start.in-process.test.ts` takes these child cases of `start.test.ts` (test names as on `main`). Each keeps its checks under the rules of D2.

- the top level: "serves a link through the address of the page, and an input changes state.json"; "sends an applied event after a change to state.json"; "names the port and fails when the page port is in use"; "does not pass a path that only starts with /link to the construct"; "names the port and fails when the hub port is in use"; "prints the reason only one time when the model is not correct".
- "a mounted product": "prints the product folder after the model folder and gives the link the parts store, product, and constructs"; "gives the link no part product when no product is mounted"; "names the absolute path and serves the page when the product is not valid JSON".
- "the construct manager with a mounted product": "prints that --product-scripts needs --product with the script, and stops with exit code 1"; "prints the reason for scripts that are not correct with the script, and starts the workbench".
- "the option --scripts": "runs no script with --model and no --scripts"; "runs the scripts of a copy"; "runs no script with --no-scripts"; "refuses --scripts and --no-scripts together"; "names a scripts folder that does not exist, and serves no page"; "prints the line that a script writes after wishem: scripts:".

These child cases stay in `start.test.ts` (the real starts):

| ID  | Case                                                                                         | Reason                                         |
| --- | -------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| K1  | prints the model folder, the address of the link, and the address of the page                | the printed lines of the process, in order     |
| K2  | serves the HTML page                                                                         | the page of a real start                       |
| K3  | stops with exit code 0 on an interrupt and closes both addresses                             | signal handler of `runWorkbench`               |
| K4  | stops with exit code 0 when a second signal comes during the stop                            | signal handler                                 |
| K5  | stops with exit code 0 on a terminate signal                                                 | signal handler                                 |
| K6  | stops with exit code 0 on a terminate signal that arrives with the page address              | signal handler                                 |
| K7  | names state.json and serves no page when the model is not valid JSON                         | exit code 1 of `main` after a `StartError`     |
| K8  | prints that --port must be a port number and stops with exit code 1, row `['--port', 'abc']` | exit code 1 and the format of `exitAfter`      |
| K9  | checks the product scripts in a process that is not the script, and that process ended       | the process IDs of the script and of the check |
| K10 | stops with exit code 0 on an interrupt and closes the address of a product construct         | signal handler and a product construct process |
| K11 | runs the scripts of the base workbench with no option                                        | the defaults of `main` with no `--model`       |
| K12 | rejects the removed option --product-code                                                    | the strict parse of `main`, exit code 1        |

The other 4 rows of the `it.each` of K8, the empty `--product` and `--product-scripts` cases, and the four `INIT_CWD` cases move to `start.options.test.ts` (D1). The in-process cases of `start.test.ts` stay where they are. The case "writes the generated file of a sidecar that arrives before the scan of the watcher ends" stays in `start.test.ts`: `docs/milestones/w3-component-references.md` names that file for it.

### D4: The view cases in the test process (Task 3)

The new file `src/start.views.in-process.test.ts` takes the child cases of three describe blocks of `start.test.ts`. Each keeps its checks under the rules of D2, and the file keeps the describe names.

- "the generated files of the views": "writes the generated file when the script starts"; "writes the new comment, and prints one line with no prop name, after a label change"; "changes no generated file and prints no line after a change to state.json"; "writes the prop map and the generated file of a new sidecar, with one line for the sidecar"; the child part of "prints the error and continues to serve the page when two labels give one name".
- "the product links and the product views": each case that starts the script (`startProduct`) except the `INIT_CWD` case (D1), also the two cases of the quick restore.
- "the prop maps of the product views": each case except the describe "in this process", which stays.

The case "writes and changes no generated file with --no-view-types" is the same as the in-process case "writes and changes no generated file with viewTypes false", except the option. It is removed, and the check of the option is the `--no-view-types` case of D1. The cases "stops with a message when the folder does not exist" and "stops with a message when --product-views has no --product" become refused starts (`rejects.toBeInstanceOf(StartError)`) with the same line checks.

The helpers of these describe blocks (`expectNoWrites`, `upgradeStatus`, `checkQuickRestore`, `snapshot`) move with their cases. A helper that two files use goes to `src/test/start-in-process.ts`.

### D5: The tasks module of e2e-server

The new file `scripts/e2e-server-tasks.ts` exports `tasksRefusal(values)` and `copyTasksFixture(options)` (see "Interfaces"). `scripts/e2e-server.ts` calls `tasksRefusal` where it now has the three `refuse(...)` lines of the tasks modes, before the first `mkdtemp`, and calls `copyTasksFixture` in the branch `else if (!existsSync(resolve(tasksFolders.model, 'state.json')))`. The lines, the exit code 2, and the copies do not change.

The new file `src/e2e-server-tasks.test.ts` tests the module with temporary folders and the real fixtures in `tests/fixtures/`:

- `tasksRefusal` gives each of the three lines, and `undefined` for `--tasks`, for `--tasks --tasks-fixture tasks-milestone`, and for `--task-wish --service <URL>`.
- `copyTasksFixture` copies the fixture of `tasks-milestone` and the product of `tasks-status` (the copy checks of "copies the fixture of the milestone ...", except the definitions that the start adds).
- `copyTasksFixture` copies into a root that holds only `workbench/model/.wishem/tasks.json`, and keeps that file (the case "copies the fixture into a root that holds only a facts file, and keeps that file").
- `copyTasksFixture` copies nothing when `workbench/model/state.json` exists, so a changed model stays (the model part of "keeps a changed model and the store file of a root at each start").

In `e2e-server.modes.test.ts`:

- "copies the fixture of the milestone and the product of tasks-status" stays a real start.
- "copies the fixture into a root that holds only a facts file, and keeps that file" moves to the unit test.
- "keeps a changed model and the store file of a root at each start" keeps one real start: it writes the store file and a changed model first, starts and stops once, and checks both. The second start goes.
- The `it.each` "exits with 2 and makes no folder for ..." keeps the row `['--tasks-fixture', 'tasks-milestone']` as a real start. The row `--tasks-fixture other` and "exits with 2 and makes no folder with no --service" move to the unit test. The checks of the source order (`source.indexOf(line) < source.indexOf('await mkdtemp(')`) become a check that the call of `tasksRefusal` comes before the first `await mkdtemp(` in the source of `e2e-server.ts`, and that each line is in the source of `e2e-server-tasks.ts`.

### D6: The guide start tests stay at their layer

Each test of the 37 files `src/start*guide*.test.ts` is sorted in "The sort of the tests". A test that does a step of a test guide stays a real start. The flow requires it. A case that is not a step moves only when a lower layer checks the same thing. In this part, no guide case moves.

### D7: The page-server files stay at their layer

Each test of `start.project-views.test.ts` and `start.view-packages.test.ts` checks the page server: the lists of the views, the reloads of Vite, the CSS of Tailwind, and the module map of the toolkit. The cases already start the workbench in the test process. The CSS cases start a child process for a Tailwind state of their own (comment at the top of `start.view-packages.test.ts`). The two pure cases of the module map have no start. No test of these files moves.

### D8: Measure and report

The last task measures the same files with the same command as "Time before the change", in one run for each group: `start.test.ts` with the two new files and `start.options.test.ts`; the two page-server files with `e2e-server.modes.test.ts` and `e2e-server-tasks.test.ts`; the guide files in the same two halves. It posts a comment on #2650 with the table before and after, and the count of tests. It posts a comment on #2208 that names the items of #2208 that this part completes. #2208 stays open (see "Owner decisions").

## The sort of the tests

- `start.test.ts`: the 12 cases K1 to K12 of D3 need a real start. The cases of D1 move to the option layer. The cases of D3 and D4 move to the test process. Each in-process case stays (already a lower layer).
- `e2e-server.modes.test.ts`: the cases with no start (the modes, the source checks, the cleanup steps with fake servers) stay. The real starts of `--tasks-fixture` (one), `--task-wish` (the service and the port in use), `--project-build` (both), the stale views folder, the refusal row `['--tasks-fixture', 'tasks-milestone']`, and the cleanup of a real server stay. The cases of D5 move.
- `start.project-views.test.ts`, `start.view-packages.test.ts`: each case needs the page server (D7).
- Guide files: each case whose name gives a step (a step number, `step`, or `steps`) needs a real start. The cases with no step:
  - `start.agent.guide.test.ts`: "WISHEM_AGENT_MODEL ..." needs a real start (the environment of `startWorkbench`, D1). "the option agentModel ..." needs a real start (D1). "the stop of the workbench ends the agent before it closes the tool server" needs real processes (the order of the stop). "the scripts of the guide hold the same calls ..." has no start.
  - `start.stored-wish-status.guide.test.ts` (8 cases), `start.type-panel.guide.test.ts` (2), `start.wish-box.guide.test.ts` (1): each case runs a wish of the fake Claude command, the write of a real file, and the code storage. No lower layer joins these parts. Real start.
  - `start.tasks-status.guide.test.ts`: "keeps the facts in the file, restores them, ..." checks a restart; "passes the code check of the view of Generator ..." checks the code check process. Real start.
  - `start.bad-model.guide.test.ts`, `start.bytes.guide.test.ts`, `start.import.guide.test.ts`, `start.change-undo.guide.test.ts`: the cases with no step check the output of a start or a route of the page server. They share a start or cost less than 1 s. Real start.

## Rules of the tests

- Each moved case shows its failing line before the move is done. The implementer breaks the code that the case checks, runs the new case, records the failing line in the report, and puts the code back. Examples: for an `INIT_CWD` case, `resolve(base, value)` with `process.cwd()` in place of `base`; for a refused start, the `throw new StartError(...)` removed; for a prop map case, the write of the prop map removed.
- The same failing run is done for each child case that D5 shortens.
- No check of a moved case is removed. A check that cannot be kept at the new layer keeps the case a child case (D2).
- The margin rule: each wait has its own limit, at least 3 times its expected time, and less than the test timeout. Each new file leaves no process behind, on a pass or a failure.
- The five runs: each new or changed test file with real processes runs 5 times before the review of its task, 3 plain runs and 2 runs with `under-load.mjs`. The report gives the result line of each run.
- No new fixed wait. The one quiet window of `expectNoWrites` (300 ms, with its lint comment) moves as it is.

## The test guide

The users of this change are the agents that run and change the tests of `workbench-app`. Each step that a program can do is a test of this change.

1. Run `node nodejs/wishem/workbench-app/scripts/start.ts --port abc` from the root of a worktree. Expected (on `main` on 2026-12-17, and the same after the change): the one line `wishem: --port must be a number from 0 to 65535`, and exit code 1. Test: K8.
2. Run `node nodejs/wishem/workbench-app/scripts/start.ts --product-code x`. Expected (on `main`, and the same after the change): `wishem: Unknown option '--product-code'`, and exit code 1. Test: K12.
3. Run `node nodejs/wishem/workbench-app/scripts/start.ts --product ''`. Expected (on `main`, and the same after the change): `wishem: --product must be a folder`, and exit code 1. Test: the empty `--product` case of `start.options.test.ts`.
4. Run the 4 files of `start` (step D8, group 1) through `heavy.mjs`. Expected (after the change): each test passes, the count of tests is at least 109 (110 minus the one removed duplicate), and the sum of the file times is less than 48.7 s. Test: the run itself.
5. Run `e2e-server.modes.test.ts` and `e2e-server-tasks.test.ts`. Expected (after the change): each test passes, and the sum of the file times is less than 14.8 s.

## Interfaces

Package `@thrashplay/wishem-workbench-app` (private). The exports are for the tests of the package.

```ts
// scripts/start.ts
export const optionsFromArgs: (args: readonly string[]) => WorkbenchOptions
export const claudeAdapterOptions: (
  options: Pick<WorkbenchOptions, 'claudeCommand' | 'agentModel'>,
  env: NodeJS.ProcessEnv,
) => ClaudeAdapterOptions // from @thrashplay/wishem-agent

// src/test/start-in-process.ts
export interface InProcessRun {
  /** Each line of `log`, each one with '\n', as one text. */
  output: () => string
  /** The workbench, or the error of `startWorkbench`; rejects with an error that names the start after START_MS (20 s). */
  started: Promise<Workbench>
  /** Closes the workbench when it started. Resolves also after a refused start. Can be called more than once; rejects with an error that names the stop after CLOSE_MS (20 s). */
  close: () => Promise<void>
}
export const runInProcess: (args: readonly string[], extra?: Partial<WorkbenchOptions>) => InProcessRun

// scripts/e2e-server-tasks.ts
export const TASKS_FIXTURES: readonly ['tasks-status', 'tasks-milestone', 'motion', 'run-asset']
export const tasksRefusal: (values: {
  tasks?: boolean
  'tasks-fixture'?: string
  'task-wish'?: boolean
  service?: string
}) => string | undefined
export const copyTasksFixture: (options: {
  root: string // the folder of workbench-app
  fixture: string // one of TASKS_FIXTURES
  tasksRoot: string
}) => Promise<void>
```

`copyTasksFixture` returns with no copy when `<tasksRoot>/workbench/model/state.json` exists. `e2e-server.ts` calls it in place of the `else if` branch.

`@thrashplay/wishem-agent` exports the type `ClaudeAdapterOptions`. The callers: `main` calls `optionsFromArgs`; `startWorkbench` calls `claudeAdapterOptions`; the new test files call `runInProcess`; `e2e-server.ts` calls `tasksRefusal` and `copyTasksFixture`.

## Package Impact

| Package                                    | Published or private | Bump  | Why                                                                                     |
| ------------------------------------------ | -------------------- | ----- | --------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`         | private              | patch | `start.ts` exports two option functions; `e2e-server.ts` uses a new module; tests move. |
| `@thrashplay/wishem-docs-check`            | private              | patch | dependent of `workbench-app`; no behavior change.                                       |
| `@thrashplay/wishem-designer-driver`         | private              | patch | dependent of `workbench-app`; no behavior change.                                       |
| `@thrashplay/wishem-three-renderers`       | private              | patch | dependent of `workbench-app`; no behavior change.                                       |
| `@thrashplay/wishem` (`workbench-archive`) | private              | patch | dependent of `workbench-app`; no behavior change.                                       |

Changesets (one for each distinct change, `~/.claude/rules/changesets.md`): `2650-start-option-functions.md` (Task 1), `2650-start-tests-in-process.md` (Tasks 2 and 3, the same change in two files), `2650-e2e-server-tasks-module.md` (Task 4), and `2650-workbench-app-dependents.md` (the three dependents).

## Bugs that touch the same files

No open issue of the type `Bug` names `start.test.ts`, `e2e-server.modes.test.ts`, `e2e-server.ts`, or a guide start test, except #2614 (search of 2026-12-17). #2621 is a UI test of `tabs.guide.spec.ts`; this change does not touch it. #2614 (`start.bad-model.guide.test.ts` fails on main, the repair does not load in time): this change sorts the file and does not change it. The fix stays in #2614. A failure of this file in the run of Task 5.1 is reported, not fixed. #1647 (the workbench prints the restart message at Ctrl+C): K3 and K10 stay child cases and do not change; the fix stays in #1647.

## Architecture

No package, process, relationship, or import of a package changes. `docs/architecture/README.md` names `scripts/start.ts` for the start script; the new exports do not change that row. The README of `workbench-app` names no moved test. No container row and no alt text changes.

## Owner decisions

Each item is a recommendation. The lead agent or the owner can change it at the review of the plan.

1. **One change, not more.** Each task changes its own files, so each one could merge alone. Recommendation: one change, because #2650 is already part A of the split of #2427, and each extra change repeats a final review.
2. **The guide start tests stay.** Recommendation: keep each step of a test guide as a real start (flow rule). The 8 cases of `start.stored-wish-status.guide.test.ts` (12.0 s) cost the most of the cases with no step. A faster form needs a lower layer that joins the agent, the code storage, and the files. Part E (#2654) can read that cost.
3. **#2208 stays open.** #2208 asks for a sort of each test of each `start.*` file of `workbench-app` (70 files `start*.test.ts` in `src/`). This part sorts the files that #2650 names. Recommendation: the comment on #2208 names what is done, and #2208 stays open until part F (#2655) closes it, or the owner closes it.
4. **The expected saving is smaller than the estimate of #2208.** The estimate was 100 to 200 s. The page-server files are already 16.7 s (were 78.3 s). This part saves an estimated 20 to 30 s of `start.test.ts` and about 4 s of `e2e-server.modes.test.ts`. Recommendation: accept, and report the real numbers in the comment.

## Risks / Trade-offs

- An in-process start shares the process with the test runner. A process-wide listener of Vite or a change of `process.env` can leak to the next case. Mitigation: each case closes its run, and the `INIT_CWD` cases put back the value.
- `src/start.test.ts` gets smaller, but the new files add their own first start of Vite (about 1 s each).
