# Design

## Context

See proposal.md "Why". The current state:

- `agent/src/tools/play-test.ts` holds the tool `playTest` and the run of its steps (`runSteps`, `launchAndRun`, `Stop`, the limits). The run takes a `PlayTestLauncher` (`agent/src/tools/types.ts`). The workbench gives `childProcessLauncher` of `construct-manager` to the tool server (`workbench-app/scripts/start.ts`, option `playTest.launch`).
- `childProcessLauncher` already has a play-test launch: `start.playTest = { input }` gives no clock, no watch of the scripts folder, no task process, and an input port with the ID `input`.
- `agent/src/tools/values.ts` (`valuesOf`) gives the values of listed components.
- The code part (`core/src/code.ts`) has two roles, `scripts` and `views` (`CodeRole`, `EXTENSIONS`, `PATH`). `host-nodejs` keeps the folder of each role (`code-folders.ts`, `code-storage.ts`, `repair-code-folders.ts`, `ROLES`). One undo of a wish restores the code that its tools wrote (spec `wishem/workbench/code-state`).
- `command/src/cli.ts` has `start` and `build`. `workbench-archive/src/launcher/cli.ts` gives `start` and `build` to it, and has `new` and `workbench`. `projectPaths` gives the folders of a project.
- The fixture of #1439 (a hero with a sword and one creature, and the script `Beacon` with a task) is in `agent/fixtures/play-test/`.

## Goals / Non-Goals

**Goals:**

- One run of steps for `playTest`, `keepPlayTest`, `runPlayTests`, and `wishem test`.
- A kept play-test is state of the product, so one undo of a wish removes it.
- `wishem test` needs no workbench, no browser, no agent, and no port.

**Non-Goals:**

- A panel of the workbench for kept play-tests, and an automatic run after each wish.
- A kept play-test of the target `workbench`.
- The guide rules that tell the agent when to keep a play-test.
- An expectation in natural language (#483).

## Decisions

### D1: One change

The lead agent kept #1570 as one change of 9 tasks (rule 3 of "The size of a plan"). The outline has 9 tasks, which is in the limit. The command part (Task 4, Task 5) and the agent part (Task 6 to Task 8) are small. Each extra change repeats a final review, a pull request, an archive, and CI. The two parts use the same base (Task 1 to Task 3) and do not depend on each other.

### D2: The file of a kept play-test

- Path: `product/tests/<name>.playtest.json`. Code part path: `tests/<name>.playtest.json`.
- `<name>`: `/^[a-z0-9]+(-[a-z0-9]+)*$/`, 1 to 64 characters. It is the name of the play-test in each output.
- Form (strict JSON object, no other key):

  ```json
  {
    "rule": "3 ticks add 3 to count",
    "steps": [{ "advance": { "ticks": 3 } }],
    "expect": [{ "step": 1, "component": "c_…", "field": "fld_…", "value": 3 }]
  }
  ```

- `steps` has the form and the limits of the steps of `playTest`: 1 to 200 steps, at most 10000 ticks, `advance.ticks` 1 to 1000. `expect` has 1 to 50 items. `expect[i].step` is the number (from 1) of an `advance` step.
- An expected value names its component and its field by ID. IDs do not change when the designer renames a field. An output for a person gives the label of the component type and of the field, and the ID.
- The file is written with `JSON.stringify(value, null, 2)` and a line end.
- A kept play-test refers to components, as a script does, but it is a code file outside the model folder. So the entity diagram of the model folder does not change. A run checks the references (spec "A kept play-test names only components and fields of the product").

### D3: A kept play-test is a code file of the role `tests`

- `core`: `CodeRole` is `'scripts' | 'views' | 'tests'`. `isCodeFileName('tests', name)` is true only for `<name>.playtest.json` of D2. `PATH` accepts `tests/`. The limits of the code part apply.
- `host-nodejs`: `CodeFolders.tests?: string`. `ROLES` of `code-folders.ts` and `code-storage.ts` has `tests`. `repairCodeFolders` repairs it. The code storage does to `tests` what it does to `scripts`: the first read, the watch, the write, the replaced files, the hand edit.
- `workbench-app`: the `start` script and `call-tools.ts` take `--product-tests <folder>` and give it as `folders.product.tests` of the code storage of the product and of the tool server. With no option, the product has no tests folder, and `keepPlayTest` gives `This workbench has no folder of kept play-tests.`
- Each reader of the code part that lists or checks code (the code checker, `readScript`/`readView`, the query warnings, the code panel of the component type, `holdsCode` of the play-test, the script process, the product build) reads only its own role. Task 3 finds each one with `grep` and adds a test where a `tests/` entry could change a result.
- Rejected: the agent writes the file directly. It is simpler, but an undo of the wish does not remove the file, and the spec `wishem/agent/agent-subsystem` says that one undo removes each change of a wish.

### D4: The run moves to `construct-manager`

- `construct-manager/src/play-test-run.ts` (entry `node`) gets `runPlayTest` from `runSteps` and `launchAndRun` of the agent, with `Stop`, the limits, and `valuesOf`. Its input is a launcher, a start (model, bytes, input ID, construct ID), the steps, the component IDs to read, the limits, an `AbortSignal`, and `onLine`. Its result is `PlayTestResult`.
- The types `PlayTestConstruct`, `PlayTestLauncher`, `PlayTestValue`, and `PlayTestResult` move to `construct-manager`. `agent` exports them again from `construct-manager` with the same names.
- `agent` keeps the parts that need a tool context: the checks of the arguments, the busy rule, the session close, the wait for the script files (`filesWritten`), and the counter of the construct IDs.
- `agent` gets `@thrashplay/wishem-construct-manager` as a dependency (it was a development dependency). Task 1 runs the render script of the package dependency view.
- The current tests of `playTest` stay in `agent` and stay green. They are the test of the move.

### D5: The form and the check in the subpath export `./kept-play-test` of `construct-manager`

- `parseKeptPlayTest(name, text, model)` checks D2 with `zod` (catalog) and the references of the model. It gives a `KeptPlayTest` or a list of problems. Each problem has a path (for example `expect[0].component`) and a text.
- `checkExpectations(test, result, model)` gives the failures of a `PlayTestResult`: one for each fault, one for a stop, and one for each item of `expect` whose value is not equal (`isEqual` of `core`) to the value after its step. A component that is not in the values of the step (a removed component) is a failure with the value `undefined`.
- `describeFailure(failure)` gives one line for a person, for example `step 1: Counter (c_3b9f…) field Count (fld_8e2a…): expected 3, got 6`.
- The run reads the components of `expect`, so `read` of the run is the list of the different `expect[i].component`.
- The subpath export `./kept-play-test` uses no Node.js API. The root entry does not export it, so `zod` does not enter the bundle of the workbench page.

### D6: The tools of the agent

- `keepPlayTest { name, rule, steps, expect }`: checks the name and builds the file text, checks it with `parseKeptPlayTest`, runs it with the runner of `playTest` (the busy rule and the session close apply), and checks it with `checkExpectations`. On a pass, it sends one `set-files` input of the wish to the code part of the product (as `writeScript` does), with `tests/<name>.playtest.json`. It gives `{ name, path, replaced }`. On a failure, it gives `ok: false` with one line for each failure, and sends nothing.
- `removePlayTest { name }`: one `set-files` input with the value `null`. It gives `{ name, removed: true }`.
- `listPlayTests {}`: `{ tests: [{ name, rule }] }` in the order of the names. A file that is not correct gives `{ name, problem }`.
- `readPlayTest { name }`: `{ name, rule, steps, expect }`, or the problems of the file.
- `runPlayTests { names? }`: runs each kept play-test of the code part, one after the other, in the order of the names. It gives `{ results: [{ name, pass, failures: string[] }] }`. A name that is not kept gives an item with `pass` `false` and the failure `No kept play-test has this name.`
- The order in `tools/list`: after `playTest`, then `readGame` and `reply`. `listPlayTests`, `readPlayTest`, and `runPlayTests` have `readOnlyHint` `true`. The tools have no argument `target`: a kept play-test is always of the product. The system prompt names them as exceptions of the rule of `target`.
- The tools read the code part of the state, not the disk. `runPlayTests` and `keepPlayTest` wait for the script files (`filesWritten`), as `playTest` does.

### D7: `wishem test` in `command`

- Usage: `wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]`. The default of `--tests` is `<product>/../tests`.
- Steps: read the product model with `readModelFolder` (problems: exit 1); read the byte index and the bytes reader of the product as `wishem start` does, with no write; list the files `*.playtest.json` of the tests folder (no file or no folder: the line of no play-test, exit 0); for each file in the order of the names: `parseKeptPlayTest`; on success, `runPlayTest` with `childProcessLauncher({ productScripts, links, readBytes })` and the start `{ id: 'test-<n>', model, running: false, bytes, playTest: { input: 'wishem-test' } }`; `checkExpectations`; print one line.
- A launch error (for example a script that cannot load) is a failure of that play-test with the message.
- No `writeBytes`, no secret reader, no hub port, no page. The launcher of a play-test runs no task.
- Exit code: `0` when each play-test passes, `1` when one fails or a file is not correct, `2` for a usage error, `130` after an interrupt signal (Ctrl+C).

### D8: The installed command and the project

- `workbench-archive` launcher: `wishem test [<folder>]`. It finds the project with `projectPaths` (a folder that is not a project: the `ProjectError` line, exit 1), sets `process.argv` to `test --product <productModel> [--product-scripts <productScripts>] --tests <productTests>`, and imports `@thrashplay/wishem-command/cli`.
- `ProjectPaths` gets `productTests` (always `<root>/product/tests`).
- `wishem new` makes `product/tests/`. `README.txt` of a new project gives `wishem test`.
- `wishem workbench` makes `product/tests/` when it does not exist, and gives `--product-tests` to the `start` script.
- The usage texts of `command` and of the launcher get their `test` line.

### D9: The product build holds no kept play-test

The builder reads the scripts folder and the views folders, not the code part. So no code changes. Task 5 adds the test of the spec.

## Interfaces

`construct-manager` (entry `node`):

```ts
export interface RunPlayTestOptions {
  launch: PlayTestLauncher
  start: { id: string; model: Model; bytes?: ByteIndexPart; input: string }
  steps: readonly PlayTestStep[]
  read: readonly string[]
  signal?: AbortSignal
  onLine?: (line: string) => void
  limitMs?: number // default 60000
  stepWaitMs?: number // default 5000
}
// Rejects only on an abort of `signal`. A launch error gives `{ ok: false, text }`.
export const runPlayTest: (
  options: RunPlayTestOptions,
) => Promise<{ ok: true; result: PlayTestResult } | { ok: false; text: string }>
export type { PlayTestConstruct, PlayTestLauncher, PlayTestResult, PlayTestValue }
```

`construct-manager` (subpath `./kept-play-test`):

```ts
export type PlayTestStep =
  | { set: { component: string; field: string; value: FieldValue } }
  | { send: { component: string; name: string; values?: unknown } }
  | { advance: { ticks: number } }
export interface KeptPlayTest {
  name: string
  rule: string
  steps: PlayTestStep[]
  expect: { step: number; component: string; field: string; value: FieldValue }[]
}
export interface KeptPlayTestProblem {
  path: string
  text: string
}
export type KeptPlayTestFailure =
  | {
      kind: 'value'
      step: number
      component: string
      typeLabel: string
      field: string
      fieldLabel: string
      expected: FieldValue
      actual: FieldValue | undefined
    }
  | { kind: 'fault'; step: number; script: string; event: string; message: string }
  | { kind: 'stopped'; step: number; reason: 'refused' | 'faults' | 'limit' | 'ended'; text: string }
export const KEPT_PLAY_TEST_NAME: RegExp
export const keptPlayTestPath: (name: string) => string // 'tests/<name>.playtest.json'
export const parseKeptPlayTest: (
  name: string,
  text: string,
  model: Model,
) => { ok: true; test: KeptPlayTest } | { ok: false; problems: KeptPlayTestProblem[] }
export const formatKeptPlayTest: (test: KeptPlayTest) => string
export const checkExpectations: (test: KeptPlayTest, result: PlayTestResult, model: Model) => KeptPlayTestFailure[]
export const describeFailure: (failure: KeptPlayTestFailure) => string
```

`core`: `export type CodeRole = 'scripts' | 'views' | 'tests'`. `host-nodejs`: `CodeFolders.tests?: string`. `agent`: `TargetFolders.tests?: string` (product only) and the schemas `keepPlayTestSchema`, `removePlayTestSchema`, `listPlayTestsSchema`, `readPlayTestSchema`, `runPlayTestsSchema`. `workbench-archive`: `ProjectPaths.productTests: string`.

## Sequence

```mermaid
sequenceDiagram
  participant D as Designer
  participant W as wishem test (command process)
  participant F as product folders
  participant P as product construct process
  D->>W: wishem test
  W->>F: read model, bytes, tests/*.playtest.json
  loop each file, in the order of the names
    W->>W: parseKeptPlayTest
    alt not correct
      W-->>D: FAIL <file>: <problem>
    else correct
      W->>P: launch (no clock, input wishem-test, no task)
      W->>P: steps (set, send, advance), resume after a fault
      P-->>W: values, faults, stop
      W->>P: close
      W->>W: checkExpectations
      W-->>D: pass <name> / FAIL <name>: <failure>
    end
  end
  W-->>D: wishem: <n> passed, <m> failed (exit 0 or 1)
```

The agent side: `keepPlayTest` runs the same `runPlayTest` with the launcher of the workbench, then sends `code/set-files` from the input port of the wish. The code storage writes `product/tests/<name>.playtest.json`.

## Failure Modes

| Failure                                                                                       | Behavior                                                                 | Recovery                                               |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------ |
| A file is not JSON, has a different form, or names a component that the product does not have | `FAIL <file>: <path>: <text>`; no launch; the other files run            | The designer or the agent corrects or removes the file |
| A script cannot load                                                                          | The launch fails; each play-test fails with the message                  | Correct the script                                     |
| A run is longer than the limit (60 s)                                                         | Failure `stopped` with the reason `limit`; the construct closes          | —                                                      |
| The construct process ends                                                                    | Failure `stopped` with the reason `ended` and its message                | —                                                      |
| A Ctrl+C during `wishem test`                                                                 | Each construct process ends (reaper of the launcher); no file is written | Run again                                              |
| `keepPlayTest` during a different play-test run                                               | The busy error of `playTest`                                             | Call again                                             |
| `keepPlayTest` with a name that is kept                                                       | The file is replaced; `replaced` `true`; undo restores the old file      | —                                                      |
| A hand edit of a kept play-test file                                                          | The code storage makes it an input, as for a script                      | —                                                      |
| The workbench runs during `wishem test`                                                       | No effect on `play`: each run has its own construct process and no port  | —                                                      |

Each run is idempotent: it writes no file. A keep with the same arguments gives the same file.

## Examples

```console
$ cd my-game && wishem test
wishem: 2 kept play-tests in /home/ana/my-game/product/tests
pass count-adds-three
FAIL hero-defeats-slime: step 3: Body (c_5d1e…) field Defeated (fld_77a0…): expected true, got false
wishem: 1 passed, 1 failed
$ echo $?
1
$ wishem test
wishem: no kept play-test in /home/ana/my-game/product/tests
$ echo $?
0
$ node nodejs/wishem/command/dist/cli.js test --tests t
wishem: a test needs --product
usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]
       wishem build --product <folder> --out <folder> ...
       wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]
```

Other lines: `FAIL broken: step 1: the script Count failed at time/advance: boom`, `FAIL flies: step 1: the step was refused: The script Count has no handler "fly".`, `FAIL bad.playtest.json: expect[0].component: the product has no component c_0000…`.

A call of `keepPlayTest` and its result:

```json
{ "name": "count-adds-three", "rule": "3 ticks add 3 to count",
  "steps": [{ "advance": { "ticks": 3 } }],
  "expect": [{ "step": 1, "component": "c_3b9f1d2e-…", "field": "fld_…", "value": 3 }] }
{ "name": "count-adds-three", "path": "tests/count-adds-three.playtest.json", "replaced": false }
```

## Package Impact

| Package                                    | Published | Bump  | Why                                                        |
| ------------------------------------------ | --------- | ----- | ---------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager`     | private   | minor | `runPlayTest`, the kept play-test form, `zod`              |
| `@thrashplay/wishem-core`                  | published | minor | the code role `tests`                                      |
| `@thrashplay/wishem-host-nodejs`           | published | minor | the folder `tests` of the code storage                     |
| `@thrashplay/wishem-agent`                 | private   | minor | the five tools; the run moves                              |
| `@thrashplay/wishem-command`               | private   | minor | `wishem test`                                              |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `wishem test [<folder>]`, `wishem new`, `wishem workbench` |
| `@thrashplay/wishem-workbench-app`         | private   | minor | `--product-tests`; the end-to-end test                     |

`CodeRole` gets a member. This is a minor change: no current value changes. Each task writes its own changeset (`.changeset/1570-<nn>-<name>.md`).

## Tests and fixtures

- Each fixture of a kept play-test is a new file, written by hand. Do not copy a file of a game of the owner.
- The sample product: the component `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` (`Count`) and its field `count`. Read the field ID from `sample-product/model/definitions`.
- The fight: `agent/fixtures/play-test/`. A `wishem test` test that needs it copies it with a path from the test file (`../../agent/fixtures/play-test`), in a `mkdtemp` folder.
- The tests with real processes follow the rules of `docs/flow/` for real processes: an own limit for each wait below the test timeout, no process left on a pass or a failure, 5 runs of each new or changed test file with real processes (3 plain, 2 with `under-load.mjs`), with the result line of each run in the report.
- Each time limit of a test with real processes is at least 3 times the time of the step in a plain run (write the measured time and the limit in the report). Each wait has its own limit below the test timeout. A test that runs N play-tests in one `wishem test` has a test timeout of at least 3 times the measured time of the N runs. Give `limitMs` and `stepWaitMs` in a test only with this rule.
- A test of the files of a project compares the sha256 of each file (also `.wishem/`) before and after.
- Each implementer shows a failing run before the code (TDD).

## Open bugs

- #1761: not fixed here. Task 5 runs `build` of `@thrashplay/wishem` before its `lint` (two commands).
- #1775: not fixed here. `wishem test` adds no package during a run, so the text "Play starts again" does not show. The fix stays in #1775.
- #1697, #1698: not fixed here. `wishem test` runs the product scripts in the same product construct process, with the same permission model, as `play` and `playTest`. The fix stays in those issues.

## The test guide

Task 9 adds a section "Kept play-tests" to `docs/milestones/play-test.md`: make a project folder with `wishem new` from a build of the archive or a copy of the sample product with a `tests` folder, write one kept play-test by hand, run `wishem test` (pass, exit 0), change `Count.ts` to add 2 (FAIL line, exit 1), add a file that is not JSON (FAIL line with the file), and remove the folder (no play-test, exit 0). Each step has its exact command and its result.
