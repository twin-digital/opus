# Design

## Context

See proposal.md "Why". Facts of `main` (and of #1569) that the design uses:

- `agent/src/tools/play-test.ts` holds the run: `runSteps` (submit, `until`, `settle` with the resume after a fault, task marks, `Stop`), `launchAndRun` (the wait for the script files, the launch, the limit of 60 s, the close), and `argumentProblem`. After #1569, `valuesOf` is in `agent/src/tools/values.ts`. The step schema (`stepOptions`, `STEP_FORMS`) is in `agent/src/tools/schemas.ts`. `PlayTestConstruct`, `PlayTestLauncher`, `PlayTestValue`, and `PlayTestResult` are in `agent/src/tools/types.ts`.
- `childProcessLauncher` of `construct-manager` with `start.playTest` starts a product construct process with no clock, no watch, and no task runner. `writeBytes` and `readSecrets` are optional. So the launcher of a run with no workbench exists, and `construct-manager` does not change.
- The `command` package has `cli.ts` (`start`, `build`). The installed launcher (`workbench-archive/src/launcher/cli.ts`) sends `start` and `build` to it, and runs `new` and `workbench` itself with `projectPaths`.
- `host-nodejs` has `readModelFolder`, `validateModel` (core), and `readModelBytes(folder, model)` (`model-bytes.ts`, writes no file), which `startConstruct` uses.
- `random()` of a handler depends on the `seq` of the input, so a run of the same steps gives the same values.
- The archive holds the closure of the workspace dependencies of `start`, and each of them must be a dependency of `workbench-archive/package.json`.

## Goals / Non-Goals

**Goals:** one run of the steps for the tool and for the command; a file format that a person can read and edit; a command that changes no file.

**Non-Goals:** a panel of the kept play-tests; an automatic run after a wish; a kept play-test of the target `workbench`; the guide topic (#1571); a change of `playTest` behavior.

## Dependencies

#1569 must merge before the apply starts. This change edits the files that #1569 changes (`values.ts`, `mcp.ts`, `prompt/system.md`, `call-tools.ts`, `docs/milestones/play-test.md`), and the test guide uses the item `input` of `call-tools.ts`. Before the archive, copy the main text of "The tool server is an MCP endpoint on the loopback address" again.

## Decisions

### D1: A new package play-test holds the run, the format, and the check

`@thrashplay/wishem-play-test` (`nodejs/wishem/play-test`, layer "Model and subsystems", dependencies `core`, `hub`, `zod`). `.` exports the run (`runPlayTest`), `valuesOf`, the step schema, the types of the play-test, the file schema, `checkKept`, `compareKept`, and `failureText`. `./node` exports the folder functions. `agent` and `command` depend on it. `agent` re-exports the moved types from `src/index.ts` with the same names. `playTest` keeps its result, its texts, and its tests; it keeps the wait for the script files, the session, and the busy rule.

Rejected: the run in `construct-manager`. `agent` has no runtime dependency on it, and it holds processes, not the steps. Rejected: `command` depends on `agent`. It would load the MCP server and TypeScript for a run with no agent.

### D2: The file

`product/tests/<name>.playtest.json`. `<name>` matches `^[a-z0-9]+(-[a-z0-9]+)*$`, 1 to 60 characters. The object has only `rule`, `steps`, `expect` (strict objects; the step schema of `playTest`, at most 200 steps and 10000 ticks). The tool writes `JSON.stringify(test, null, 2)` and a newline, with the keys in that order, to a temporary file `.<name>.tmp` in the folder, and renames it. A file of a different name pattern is not a kept play-test.

### D3: Expected values name IDs

`step` is the number of a step (from 1) of the kind `advance`. `component` and `field` are IDs, as in the steps. The output for a person uses the type label of the component and the label of the field (from the model of the run). Reason: a label can change, and the steps already use IDs. Equal: `isDeepStrictEqual` of the JSON values; a field with no value is `null`.

### D4: A kept play-test is not part of the undo of a wish

The tools write and remove the file directly. They send no input, so the wish has no change from them, and an undo does not remove the file. The result text of `keepPlayTest` says: `An undo of the wish does not remove it. Use removePlayTest.` Reason: the file is a check of the product, which the designer also edits by hand, and the hub state holds no test. A later change can add a part for the files with the same format.

### D5: The pass rule and the failures

`compareKept(test, result)` gives a list of `KeptFailure` in this order: each fault (step, script, event, component, message; a fault equal to an earlier one in these five values is left out), the stop (step, reason, text, problems), then each expected value that differs, in the order of `expect`. A value of a step after the stop is not compared. Task marks give no failure; the command prints a `note` line for each. `failureText`:

- value: `step 1: Counter c_3b9f… count: expected 3, got 6` (the full ID)
- fault: `step 2: the script Count failed at time/advance: count is 6`
- refused: `step 1: the hub refused the step: The script Count has no handler "fly".` (the messages of the problems, joined with `; `)
- other stop: `step 4: <text>`

`checkKept(test, model)` first checks each item of `expect` in order (the three texts below), and then runs `stepsProblem` with `read` = the distinct components of `expect`. The three texts are `expect <i>: step <n> is not an advance.`, `expect <i>: the product has no component <id>.`, and `expect <i>: the component <id> has no field <id>.` A problem of the schema gives `<path>: <message>`. Text that is not JSON gives `The text is not valid JSON.`

### D6: The five tools

Each uses `context.folders.product?.tests`; with none: `This workbench has no folder for kept play-tests.` `keepPlayTest` and `runPlayTests` also need `context.playTest` (`This workbench cannot run a play-test.`), share its busy rule and its counter (`play-test-<n>`), and wait for the script files as `playTest` does. One `runner.running` covers the whole call of keepPlayTest (run and write) and of runPlayTests (all files). Its `stop` aborts the current run, and no next file starts. After a close, the result is SESSION_CLOSED, and keepPlayTest writes no file.

- `keepPlayTest {name, rule, steps, expect, replace?}`: name, schema, `checkKept`, exists (unless `replace`), run, compare. Pass: write, `{ name, file: 'tests/<name>.playtest.json', passed: true }`. Fail: an error result whose text is `The play-test did not pass, so it is not kept.` and each `failureText` on its own line, with `value: { failures }`.
- `listPlayTests {}`: `{ tests: [{ name, rule }], problems: [{ file, problem }] }`, in name order.
- `readPlayTest {name}`: `{ name, rule, steps, expect }`.
- `removePlayTest {name}`: `{ name, removed: true }`.
- `runPlayTests {}`: `{ results: [{ name, passed, failures: string[], problem? }], passed, failed }`. A file that is not valid has `problem` and counts as failed.

Registered after `readGame`, in the order above, before `reply`. `listPlayTests`, `readPlayTest`, and `runPlayTests` have `readOnly: true`. Each checks `context.isOpen()` before a write.

### D7: The workbench gets the folder

`TargetFolders.tests?: string` (product only). `runWorkbench` option `productTests`; `start.ts` and `call-tools.ts` take `--product-tests` (needs `--product`, resolved to an absolute path). `workbenchOptions` of the launcher gives `join(root, 'product', 'tests')`. The folder need not exist; `writeKept` makes it.

### D8: wishem test

The launcher sends `test` to `runTestCommand(args)` of `workbench-archive/src/launcher/test.ts`: no option and at most one folder (else usage, exit 2), `projectPaths` (a `ProjectError` gives its line, exit 1), then `runKeptTests` of `@thrashplay/wishem-command/kept-tests`, which:

1. Prints `wishem: product <root>/product`. Lists the files (`listKept`). No file: `wishem: the project has no kept play-test`, exit 0.
2. Reads the model (`readModelFolder`, `validateModel` with the product target), and the byte index (`readModelBytes(...).entries`). A problem: each problem line (`formatProblem`), `wishem: the product model is not correct`, exit 1.
3. With `product/scripts`: `checkProductScripts` with `projectLinks`, as `wishem start` does; a failure gives its line and exit 1.
4. `childProcessLauncher({ productScripts, links, readBytes })`, with no `writeBytes` and no `readSecrets`, and with `readBytes: (hash) => createByteStore({ folder: productModel }).read(hash)` (`@thrashplay/wishem-host-nodejs/byte-store`, read only; it writes no file). For each file in name order: `runPlayTest` with the ID `play-test-<n>` and the input ID `wishem-test`; the construct lines go to the terminal with `wishem: construct play-test-<n>: `.
5. Prints `wishem: pass <name>: <rule>`, or one `wishem: fail <name>: <failureText>` for each failure (`wishem: fail tests/<file>: <problem>` for a file that is not valid), and `wishem: note <name>: step <n>: the task <event> of the script <script> did not run`. Then `wishem: <p> passed, <f> failed`. Exit 1 when `f > 0`, else 0.

SIGINT and SIGTERM abort the run: the construct closes, the line `wishem: stopped` prints, and the exit code is 1. The command opens no port of its own except the link of each construct, which the launcher opens on the loopback address, and writes no file.

## Interfaces

`@thrashplay/wishem-play-test` (`src/index.ts`):

```ts
export type PlayTestStep =
  | { set: { component: string; field: string; value: FieldValue } }
  | { send: { component: string; name: string; values?: unknown } }
  | { advance: { ticks: number } }
export const stepSchema: z.ZodType<PlayTestStep> // moved from agent, same texts
export const MAX_TICKS = 10_000
export interface PlayTestValue /* moved */ {
  id: string
  entity: string
  type: string
  typeLabel: string
  enabled: boolean
  fields: { id: string; label: string; value: FieldValue }[]
}
export interface PlayTestResult /* moved, unchanged */ {}
export interface PlayTestConstruct /* moved */ {}
export type PlayTestLauncher /* moved */ = (
  start: { id: string; model: Model; running: false; bytes?: ByteIndexPart; playTest: { input: string } },
  hooks?: { onLine?: (line: string) => void },
) => Promise<PlayTestConstruct>
export const valuesOf: (model: Model, read: readonly string[]) => PlayTestValue[]
export const stepsProblem: (model: Model, steps: readonly PlayTestStep[], read: readonly string[]) => string | undefined
export interface RunOptions {
  input: string
  bytes?: ByteIndexPart
  signal: AbortSignal
  limitMs?: number
  stepWaitMs?: number
  onLine?: (line: string) => void
}
/** Launches, runs the steps, and closes the construct. Rejects with the reason of the signal, or with an Error of the launch. */
export const runPlayTest: (
  launch: PlayTestLauncher,
  id: string,
  model: Model,
  args: { steps: readonly PlayTestStep[]; read: readonly string[] },
  options: RunOptions,
) => Promise<PlayTestResult>
export interface Expectation {
  step: number
  component: string
  field: string
  value: FieldValue | null
}
export interface KeptPlayTest {
  rule: string
  steps: PlayTestStep[]
  expect: Expectation[]
}
export const keptPlayTestSchema: z.ZodType<KeptPlayTest>
export const KEPT_SUFFIX = '.playtest.json'
export const isKeptName: (name: string) => boolean
export const parseKept: (
  text: string,
  model: Model,
) => { ok: true; test: KeptPlayTest } | { ok: false; problem: string }
export const checkKept: (test: KeptPlayTest, model: Model) => string | undefined
export type KeptFailure =
  | {
      kind: 'value'
      step: number
      component: string
      typeLabel: string
      field: string
      label: string
      expected: FieldValue | null
      actual: FieldValue | null
    }
  | { kind: 'fault'; step: number; script: string; event: string; component: string; message: string }
  | { kind: 'stopped'; step: number; reason: string; text: string; problems?: InputProblem[] }
export const compareKept: (test: KeptPlayTest, result: PlayTestResult, model: Model) => KeptFailure[]
export const failureText: (failure: KeptFailure) => string
```

`./node` (`src/node.ts`):

```ts
export interface KeptEntry {
  name: string
  file: string
  test?: KeptPlayTest
  problem?: string
}
export const listKept: (folder: string, model: Model) => Promise<KeptEntry[]> // no folder: []
export const readKept: (folder: string, name: string, model: Model) => Promise<KeptEntry | undefined>
export class KeptExistsError extends Error {}
export const writeKept: (
  folder: string,
  name: string,
  test: KeptPlayTest,
  options: { replace: boolean },
) => Promise<void>
export const removeKept: (folder: string, name: string) => Promise<boolean>
```

`agent`: `TargetFolders.tests?: string`; schemas `keepPlayTestSchema`, `namePlayTestSchema` (`{ name }`), `emptySchema`; tools in `src/tools/kept-play-tests.ts`. `playTestSchema` uses `stepSchema` of the package.

`command` (`src/kept-tests.ts`): `runKeptTests(options: { root: string; productModel: string; productScripts?: string; tests: string; log: (line: string) => void; signal: AbortSignal }): Promise<0 | 1>`.

`workbench-archive` (`src/launcher/test.ts`): `runTestCommand(args: readonly string[]): Promise<void>`.

## Data Model

New: the kept play-tests folder. `Component` and `Field` exist in the model folder.

```mermaid
erDiagram
  KeptPlayTest ||--|{ Step : has
  KeptPlayTest ||--|{ Expectation : has
  Expectation }o--|| Step : "names an advance"
  Expectation }o--|| Component : names
  Expectation }o--|| Field : names
  KeptPlayTest { string name PK "file name" string rule }
  Expectation { int step string component string field json value }
```

## Sequence

```mermaid
sequenceDiagram
  participant D as Designer
  participant W as wishem test
  participant F as product/tests
  participant L as childProcessLauncher
  participant P as play-test-n process
  D->>W: wishem test
  W->>F: listKept
  loop each file in name order
    alt not valid
      W-->>D: fail tests/<file>: <problem>
    else valid
      W->>L: launch (no clock, input wishem-test)
      L->>P: start
      W->>P: set / update/send / time/advance (and update/resume after a fault)
      P-->>W: applied, part update, store
      W->>P: close
      W-->>D: pass <name> | fail <name>: <failure>
    end
  end
  W-->>D: <p> passed, <f> failed (exit 0 or 1)
```

The tool `keepPlayTest` runs the same `runPlayTest` with the launcher of the workbench, and then `writeKept`.

## Failure Modes

| Failure                                                 | Behavior                                                                          | Recovery                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| A construct does not start, or its process ends         | The play-test fails with the text of the launch or of the end; the next file runs | Correct the scripts             |
| A run takes more than 60 s                              | Stop `limit`, a fail line                                                         | Fewer ticks                     |
| A signal during a run                                   | The construct closes, `wishem: stopped`, exit 1                                   | Run again                       |
| Two tool calls keep the same name                       | The busy rule lets one run at a time                                              | —                               |
| A write stops between the temporary file and the rename | The temporary file stays; it is not a kept play-test                              | It is replaced at the next keep |
| A hand edit gives text that is not JSON                 | That file fails; the others run                                                   | Correct the file                |

A run is idempotent: it writes no file. `keepPlayTest` with `replace` is idempotent.

## Examples

```text
$ wishem test
wishem: product /home/d/my-game/product
wishem: pass three-ticks: 3 ticks add 3 to count
wishem: 1 passed, 0 failed
$ echo $?
0
$ wishem test
wishem: product /home/d/my-game/product
wishem: fail tests/broken.playtest.json: The text is not valid JSON.
wishem: fail three-ticks: step 1: Counter c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73 count: expected 3, got 6
wishem: 0 passed, 2 failed
$ wishem test --all
wishem: --all is not an option of wishem test
usage: wishem new <folder>
...
```

`keepPlayTest` request: `{"name":"three-ticks","rule":"3 ticks add 3 to count","steps":[{"advance":{"ticks":3}}],"expect":[{"step":1,"component":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73","field":"fld_ef085a2e-22ef-4409-bac4-9cd5648d0705","value":3}]}`. Result: `{"name":"three-ticks","file":"tests/three-ticks.playtest.json","passed":true}`. Error: `The kept play-test "three-ticks" exists. Use replace to change it.`

## Package Impact

| Package                                   | Published | Bump  | Why                                                                        |
| ----------------------------------------- | --------- | ----- | -------------------------------------------------------------------------- |
| `@thrashplay/wishem-play-test`            | private   | minor | New package.                                                               |
| `@thrashplay/wishem-agent`                | private   | minor | Five tools, `TargetFolders.tests`, the run from the new package.           |
| `@thrashplay/wishem-command`              | private   | minor | `runKeptTests`.                                                            |
| `@thrashplay/wishem`                      | private   | minor | `wishem test`, usage, README of a project, the new package in the archive. |
| `@thrashplay/wishem-workbench-app`        | private   | minor | `--product-tests`.                                                         |
| Each other dependent of a changed package | private   | patch | A dependency changed; the gate runner lists them.                          |

Changesets: `1570-01-play-test-package.md`, `1570-02-kept-play-test-tools.md`, `1570-03-product-tests-folder.md`, `1570-04-wishem-test.md`, and one patch changeset for the other dependents.

## Tests and fixtures

- Each fixture is a new file. Kept play-test files are written by the tests. The fight fixture is a copy of `agent/fixtures/play-test` in a `mkdtemp` project.
- Unit tests of `play-test` use `inProcessLauncher` (a dev dependency on `construct-manager`) with a `mkdtemp` copy of `sample-product/scripts`.
- A test of a step that differs uses values that differ from the start (`count` `0`, expected `3`, real `6`).
- The signal test of `wishem test` holds the run at a hold point: the environment variable `WISHEM_TEST_HOLD_FILE=<path>`, which only tests set; the command writes `held` to that path after the launch of the first construct and waits until the path is removed. A delay or a poll of the output is not a hold point.
- Tests of real processes: each limit is at least 3 times the measured time, each wait has its own limit below the test timeout, and each test kills each process that it started (or its process group), on a pass and on a failure.
- Each new or changed test with real processes runs 5 times before the review of its task: 3 plain runs and 2 runs with `under-load.mjs`. The report gives the result line of each run.
- A test of real processes written after its code is broken on purpose once, and the report shows the failing run.
- Open `Bug` issue #1058 (a `toJSON` value ends the process): a kept play-test fails with the end text of the construct. This change does not correct it.

## The test guide

The expected results are the results after the change. Run each step from the repository root, in one shell, with Node.js 26, after #1569. Press Ctrl+C after each `wishem: the calls are done`.

1. Prepare:

   ```bash
   pnpm exec turbo run build --filter './nodejs/wishem/*'
   P=$(mktemp -d); T=$(mktemp -d); mkdir -p "$P/workbench/model" "$P/product"
   cp -r nodejs/wishem/sample-product/{model,views,scripts} "$P/product"/
   C=c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73; FLD=fld_ef085a2e-22ef-4409-bac4-9cd5648d0705
   NONE=c_00000000-0000-4000-8000-000000000000
   KEEP='{"tool":"keepPlayTest","arguments":{"name":"three-ticks","rule":"3 ticks add 3 to count","steps":[{"advance":{"ticks":3}}],"expect":[{"step":1,"component":"'$C'","field":"'$FLD'","value":3}]}}'
   wt() { node nodejs/wishem/workbench-archive/bin/wishem.js test "$P"; echo "exit $?"; }
   play() { node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$P/product/model" --product-views "$P/product/views/react" --product-scripts "$P/product/scripts" --product-tests "$P/product/tests" --port 0 --hub-port 0 --no-view-types --calls "$1"; }
   list() { (cd "$P" && find . -type f \( -not -path '*/.wishem/*' -o -path '*/.wishem/blobs/*' \) | sort | xargs sha256sum); }
   ```

2. No kept play-test: `wt`. Result: `wishem: product <P>/product` (the value of `$P`), then `wishem: the project has no kept play-test`, then `exit 0`.

3. Keep, list, read, and keep again:

   ```bash
   echo "[$KEEP,"'{"tool":"listPlayTests","arguments":{}},{"tool":"readPlayTest","arguments":{"name":"three-ticks"}},'"$KEEP]" > "$T/keep.json"
   play "$T/keep.json"
   ```

   Result: call 1 is `ok` with `"file":"tests/three-ticks.playtest.json"` and `"passed":true`. Call 2 gives `three-ticks` with its rule. Call 3 gives the steps and `expect`. Call 4 is `error: The kept play-test "three-ticks" exists. Use replace to change it.`

4. Run with no change of files: `list > "$T/before"; wt; list | diff "$T/before" -`. Result: `wishem: pass three-ticks: 3 ticks add 3 to count`, `wishem: 1 passed, 0 failed`, `exit 0`, and no difference.

5. A hand edit of the script: `sed -i 's/count + 1/count + 2/' "$P/product/scripts/Count.ts"; wt`. Result: `wishem: fail three-ticks: step 1: Counter c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73 count: expected 3, got 6`, `wishem: 0 passed, 1 failed`, `exit 1`.

6. Files that are not valid, and a refused step:

   ```bash
   cp nodejs/wishem/sample-product/scripts/Count.ts "$P/product/scripts/Count.ts"
   echo '{' > "$P/product/tests/broken.playtest.json"
   echo '{"rule":"fly","steps":[{"send":{"component":"'$C'","name":"fly"}},{"advance":{"ticks":1}}],"expect":[{"step":2,"component":"'$C'","field":"'$FLD'","value":1}]}' > "$P/product/tests/fly.playtest.json"
   echo '{"rule":"gone","steps":[{"advance":{"ticks":1}}],"expect":[{"step":1,"component":"'$NONE'","field":"'$FLD'","value":1}]}' > "$P/product/tests/gone.playtest.json"
   wt
   ```

   Result, in this order: `wishem: fail tests/broken.playtest.json: The text is not valid JSON.`, `wishem: fail fly: step 1: the hub refused the step: The script Count has no handler "fly".`, `wishem: fail tests/gone.playtest.json: expect 1: the product has no component c_00000000-0000-4000-8000-000000000000.`, `wishem: pass three-ticks: 3 ticks add 3 to count`, `wishem: 1 passed, 3 failed`, `exit 1`.

7. A fault:

   ```bash
   cat > "$P/product/scripts/Count.ts" <<'EOF'
   import type { Handlers } from './Count.script.gen.js'

   export default {
     'time/advance': ({ count }) => {
       if (count === 2) throw new Error('count is 2')
       return typeof count === 'number' ? { count: count + 1 } : undefined
     },
   } satisfies Handlers
   EOF
   wt
   ```

   Result: `wishem: fail three-ticks: step 1: the script Count failed at time/advance: count is 2`, then `wishem: fail three-ticks: step 1: Counter c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73 count: expected 3, got 2`, the lines of the other three files as in step 6, `wishem: 0 passed, 4 failed`, and `exit 1`.

8. Run and remove through the tools:

   ```bash
   cp nodejs/wishem/sample-product/scripts/Count.ts "$P/product/scripts/Count.ts"
   R='{"tool":"removePlayTest","arguments":{"name":"'
   echo '[{"tool":"runPlayTests","arguments":{}},'"${R}broken\"}},${R}fly\"}},${R}gone\"}}"',{"tool":"listPlayTests","arguments":{}}]' > "$T/run.json"
   play "$T/run.json"
   wt
   ```

   Result: call 1 gives four results, `"passed":1` and `"failed":3`. Calls 2 to 4 are `ok`. Call 5 gives only `three-ticks` and no problem. `wt` gives `wishem: 1 passed, 0 failed` and `exit 0`.

9. A workbench that runs. In a second shell with the same variables, run `echo '[{"input":{"type":"constructs/start","payload":{"construct":"play","running":false}}}]' > "$T/hold.json"; play "$T/hold.json"`. When it prints `wishem: the calls are done`, run `wt` in the first shell. Result: `wishem: 1 passed, 0 failed`, `exit 0`, and the second shell prints no new line. Press Ctrl+C in the second shell.

10. The fight, the random values, a signal, a wish, and a workbench that runs, with real processes:

    ```bash
    pnpm --filter @thrashplay/wishem exec node --test tests/test-command.guide.test.ts
    pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/kept-play-tests.guide.test.ts
    ```

    Result: each test passes.

11. No option: `node nodejs/wishem/workbench-archive/bin/wishem.js test --all; echo "exit $?"`. Result: `wishem: --all is not an option of wishem test`, the five usage lines, `exit 2`.

Steps 2 to 8 and 11 are also the automated test `workbench-archive/tests/test-command.guide.test.ts`, with the fight fixture, a `random()` play-test kept with keepPlayTest through `call-tools.ts` (as in step 3), then two runs of `wishem test`, each passes, the signal at the hold point, and the workbench check of step 9 (the record of `play` through the link has no new input during `wishem test`). Steps 3 and 8, and a scripted wish, are the automated test `workbench-app/src/kept-play-tests.guide.test.ts`.
