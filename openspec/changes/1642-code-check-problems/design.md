# Design

## Context

See proposal.md, "Why". The current state on `main`:

The facts of #1636, #1637, #1638, and the page are in `design-record.md`, "Context of main".

- The code check of `agent`: `createCodeChecker(options)` gives `checkCode(kind, name, code, sidecar, definitions, files, { isWanted })`. It forks one code check process at the first check, runs one check at a time, keeps at most 4 waiting checks, and ends the process after `idleMs` (60 s) with no check. Its limits: 10 s, 512 MB of heap, 256 KiB of code, 64 KiB of sidecar. A `CodeCheck` has at most 50 `problems` (`file`, `message`, `line?`, `column?`, `code?`), `more`, and `warnings` (texts that start with `<file>: `). A limit or a fault rejects with `CodeCheckError` (`reason`: `time`, `memory`, `size`, `files`, `busy`, `closed`, `failed`). The check reports semantic problems only when the files have no syntax problem.
- The agent tools (`tools/check-code.ts`, `tools/write-code.ts` `runCheck`) check a product file with: `folder` = the folder of the role, no `importRoot` and no `packages` for the product, `texts` = the files of the code part `product-code` under `<role>/`, `sidecar` = the text of the sidecar in the code part, and `definitions` of the part `product`.
- The tool server owns its own checker. The start script owns no checker.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 12 of #1642.

Non-goals: a check while the person types; a quick fix; the scripts and the views of the workbench; a change of the agent tools or of `createCodeChecker`; a change of the key `scripts` or `views`; a row for each helper file that no script or view imports.

## Decisions

### D1: One source in the workbench process, the key `check`

`startCodeCheckProblems` (`workbench-app/scripts/code-check-problems.ts`, new) owns the key `check` for all files, as the comment of #1636 on #1642 says. It reads the hub through one output port `code-check-problems`: the code part `product-code`, the part `product` (the definitions), and the part `packages` (`installed.product`). It reads no file from the disk and has no watch: the code storage of the product puts each change of the folders in `product-code`. Reason: the input of the check is the same input as the agent tools have (AC9), and a save of the editor, a write of the agent, and a save in a text editor all come through the code part.

### D2: The files that the source checks

A checked file is a script `scripts/<n>.ts` with `scripts/<n>.script.json`, or a view `views/<n>.tsx` with `views/<n>.view.json`, in the code part, where `<n>` matches `^[A-Za-z][A-Za-z0-9]*$`. The order is the scripts by name, then the views by name (code-point order). The input of one check is the input of the agent tools (see "Context"): `checkCode(kind, n, code, sidecarText, definitions, { folder, texts }, { isWanted: () => !closed })`, with `folder` = `productScripts` or `productViews`.

### D3: One file at a time, and the queue

The source runs at most one `checkCode`. The queue is an ordered set of checked files. A file that is in the queue is not added again. After each check, the source takes the next file. A file that changes during its check is added to the queue again, and the result of the running check is dropped (no `set` for it). A file that leaves the list of checked files leaves the queue, and its rows leave at once.

### D4: What a change adds to the queue

At each `applied` event of the port, the source compares the parts with the last values that it read (`product-code` by identity, then by file; the definitions by identity, then by `JSON.stringify`; `installed.product` by `JSON.stringify`):

| Change                                                                                      | Files added to the queue        |
| ------------------------------------------------------------------------------------------- | ------------------------------- |
| The text of a checked code file; its sidecar and its code file were there before and after  | that file                       |
| Each other change of a file under `scripts/` (a sidecar, a helper, a file added or removed) | each checked file of `scripts/` |
| The same under `views/`                                                                     | each checked file of `views/`   |
| The definitions of the product, or `installed.product`                                      | each checked file               |
| The part `product` comes (the model loads)                                                  | each checked file               |

While the part `product` is not there, the source checks nothing and sets no row (spec "No check while the product model is not loaded").

### D5: The rows of one result

`codeCheckRows(result, context)` gives the rows of one checked file:

| Item of the result                     | Row                                                                                                                                       |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Each problem                           | `error`, the source of the kind, `file`, `line`, `column` (only with `line`), message `<code> <message>` or `<message>` with no code      |
| Each warning `<file>: <text>`          | `warning`, the source of the kind, `file` and the message `<text>` when `<file>` is a file of the folder, else no file and the whole text |
| `more > 0`                             | `message`, the code file, `<more> more problems of <code file> are not shown.`                                                            |
| `CodeCheckError` with `closed`         | no row, and no `set`                                                                                                                      |
| Each other `CodeCheckError`, any error | `message`, the code file, the thing, the message of the error                                                                             |

The thing (spec "A row names the script or the view"): for a row whose file is the code file or the sidecar of the checked file. A script: `{ kind: 'script', script: n, componentType?, label }`, the label of `scriptThing` (D9). A view: `{ kind: 'view', view: '<n>.tsx', componentType?, label: 'View <n>' + (' · ' + label) }`, as `viewProblemRows` of the page. The component type comes from `componentType` of the sidecar text (`JSON.parse`; a fault gives none). The label of the type comes from the definitions; with no label, `shortId`.

A problem file with a `..` segment, a leading `/`, or a drive letter gives no file, and the message starts with `<last name>: `. Each message goes through `relativeText(text, folder)` of `script-problems.ts` (spec "No row of the check holds an absolute path").

### D6: The list of the key

After each result and each removal, the source sets the key `check` to: the running row (D7) while the first pass runs, then the rows of each checked file in the order of D2. A row that is equal to an earlier row (the source, the file, the line, the column, and the message) is dropped, so a problem of a helper file that two checks give is one row; the first row keeps its thing, and a helper row has none. The problem list keeps 499 rows and one `message` row above 500.

### D7: The first pass

The first pass starts when the source starts and the part `product` is there, or later when the part `product` comes. It ends when the queue is empty the first time. During it, the list starts with `{ severity: 'message', source: 'script', message: 'The code check of the scripts and the views runs.' }`. A later check shows no such row.

### D8: The start and the stop

`startWorkbench` with a product makes the checker with `createCodeChecker(options.codeCheck?.checkerOptions)`, or takes `options.codeCheck?.checker`, and starts the source after the line `wishem: workbench at <address>`. A start with no product, or with no `--product-scripts` and no `--product-views`, starts no source. `close()` of the source sets the closed flag, removes the subscription, closes the port, calls `checker.close()` (which ends the running check with `closed` and kills the process), and waits for the loop. The source also closes at the abort of `options.stopSignal`, as `scriptProblems` does (`start.ts:1214`), and `close()` of `startWorkbench` calls its `close()` first, next to `viewProblems?.close()`. After `close()` starts, a rejection of a check gives no row and starts no next check. The source owns the checker that it gets.

### D9: The thing of a script, shared

`scriptThing(script, componentType, labelOf)` moves out of `scriptProblemRows` into an export of `script-problems.ts`, with no change of behavior. `scriptProblemRows` and `codeCheckRows` both use it.

### D10: One row for a syntax error, on the page

`joinProblems` removes a row of another source when the check reports the same syntax error (spec `wishem/workbench/problems-panel` "One row for a syntax error that two sources report"). The rule is on the page, so the part keeps each fact, and the counts and the go-to use the joined list. A row of `scripts` must hold `ERR_INVALID_TYPESCRIPT_SYNTAX`; a row of `views` must be an `error` with a line, and the check row must start with `TS1`. The run failure row of a failed play (`withRunFailure`) is also not shown when a check row of the source `script` reports the same syntax error, so Run with a syntax error keeps one row. Reason: a load fault that is not a syntax error (a missing package, a throw at the load) is a second fault, and the panel keeps it.

## Decisions of the planner (R1 to R5)

The plan follows each item. The owner can change each one at the plan review.

- **R1: An own checker, not the checker of the tool server.** The start script makes a second `createCodeChecker`, so `agent` does not change and a wish never waits behind a check of the panel. Cost: a second code check process while both check; each ends after 60 s with no check.
- **R2: The source reads the hub, not the disk** (D1).
- **R3: A change of `installed.product` checks each file** (D4), so a row `TS2307 Cannot find module 'png'` leaves after the install of `png`. The issue does not name it.
- **R4: The progress is one constant `message` row** (D7): no new component.
- **R5: The file of a row is relative to the folder of its source** (`Count.ts`, not `scripts/Count.ts`), as the keys `scripts` and `views`.

The alternatives are in `design-record.md`.

## Interfaces

### `workbench-app` (`scripts/code-check-problems.ts`, new)

```ts
import type { CodeCheck, CodeChecker, CodeKind } from '@thrashplay/wishem-agent'
import type { Hub } from '@thrashplay/wishem-hub'
import type { Id, ProblemList, ProductProblem } from '@thrashplay/wishem-core'

export const CHECK_PROBLEMS_KEY = 'check'
export const CHECK_RUNS_TEXT = 'The code check of the scripts and the views runs.'

export interface CodeCheckRowsContext {
  kind: CodeKind
  /** The name of the checked file, for example `Count`. */
  name: string
  /** The absolute folder of the source. */
  folder: string
  /** The names of the files of the folder in the code part. */
  names: readonly string[]
  componentType: Id | undefined
  labelOf: (componentType: Id) => string | undefined
}

/** The rows of one checked file. `result` is the check, or the error of a check that did not end. */
export const codeCheckRows: (result: CodeCheck | unknown, context: CodeCheckRowsContext) => ProductProblem[]

export interface CodeCheckProblemsOptions {
  hub: Hub
  list: ProblemList
  checker: CodeChecker
  /** The absolute folders of the product. A missing folder gives no file of its kind. */
  folders: { scripts?: string; views?: string }
  /** Gets the line of a fault of the source, with no prefix. */
  log?: (line: string) => void
  /** Gets `wishem: test: the code check of <name> starts` before each `checkCode`. `startWorkbench` passes it only with `WISHEM_TEST_CODE_CHECK_LOG=1`. */
  testLog?: (line: string) => void
}

export interface CodeCheckProblems {
  /** Starts the first pass. A second call does nothing. */
  start(): void
  /** Resolves when the queue is empty and no check runs. For tests and the bench. */
  idle(): Promise<void>
  /** Ends the check that runs, closes the checker, and sets no row after it. Same promise on each call. */
  close(): Promise<void>
}

export const startCodeCheckProblems: (options: CodeCheckProblemsOptions) => CodeCheckProblems
```

### `workbench-app` (`scripts/script-problems.ts`, changed)

```ts
export const scriptThing: (
  script: string,
  componentType: Id | undefined,
  labelOf: (componentType: Id) => string | undefined,
) => Extract<ProblemThing, { kind: 'script' }>
```

### `workbench-app` (`scripts/start.ts`, `WorkbenchOptions`)

```ts
export interface WorkbenchOptions {
  // ...each option that exists
  /** The code check of the product files. Default: a new checker with the default limits. */
  codeCheck?: { checker?: CodeChecker; checkerOptions?: CodeCheckerOptions }
}
```

`codeCheck.checker` is the checker of the problems source only. `checker` stays the checker of the tool server. The caller of `codeCheck` is a test, the bench, and `scripts/e2e-server.ts` (the hold of D8 in "The test guide", step 4). The hub, the list, and the folders come from `startWorkbench`: `construct.hub`, `construct.problems`, `productScripts`, `productViews`.

### `workbench-app` (`src/tools/problem-sources.ts`, changed)

`joinProblems(part, pageLists)` keeps its signature. It removes the rows of D10.

## Data model

No new type of the record. A row is a `ProductProblem` of #1636.

```mermaid
classDiagram
  class CodeCheckProblems {
    start()
    idle()
    close()
  }
  class CodeChecker {
    checkCode()
    close()
  }
  class CodeCheck {
    problems
    more
    warnings
  }
  class ProductProblem {
    severity
    source script or view
    file
    line
    column
    thing
  }
  CodeCheckProblems --> CodeChecker : one check at a time
  CodeChecker ..> CodeCheck
  CodeCheck ..> ProductProblem : codeCheckRows
  CodeCheckProblems ..> ProductProblem : set check
```

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant S as Code storage (product-code)
  participant C as Code check source
  participant K as Code check process
  participant L as Problem list
  participant P as Page
  Note over C: after "workbench at"
  C->>L: set check [runs]
  loop each script and view
    C->>K: checkCode(file)
    K-->>C: CodeCheck
    C->>L: set check [runs, rows]
  end
  C->>L: set check [rows]
  L-->>P: part problems (link)
  D->>S: saves Color.ts
  S-->>C: applied (product-code changed)
  C->>K: checkCode(Color)
  K-->>C: no problem
  C->>L: set check [rows without Color.ts]
  Note over C,K: a check over 10 s: CodeCheckError time, one message row, next file
  Note over C,K: stop: close() ends the check and the process
```

## Failure modes

| Failure                                       | Behavior                                                                 | Recovery                                  |
| --------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------- |
| A check reaches the time or the memory limit  | One `message` row for the file; the checker kills the process; next file | The next change of the file               |
| The code check process cannot start or ends   | One `message` row for each file, with the message of the checker         | The next change; the checker starts again |
| A code file or a sidecar is above its size    | One `message` row (`size`)                                               | A smaller file                            |
| A save during a check of the same file        | The result is dropped; the file is checked again                         | The last check gives the present state    |
| Many saves                                    | One check for each file in the queue, one at a time                      | None needed                               |
| The product model is not loaded               | No check, no row                                                         | The load starts a full pass               |
| `set` is refused                              | The problem list holds its message row (#1636)                           | The next `set`                            |
| The stop during a check                       | `checker.close()` kills the process; no `set` after `close()`            | None needed                               |
| A package is installed while the rows are old | `installed.product` changes; each file is checked (R3)                   | None needed                               |

Each check is idempotent: it writes no file and sends only `problems/set`, and `set` of equal rows sends no input.

## Examples

The part `problems` after `Color.ts` returns a number (line 7) and `Count.ts` has a syntax error (fixture of "The test guide"):

```json
{
  "check": [
    {
      "severity": "error",
      "message": "TS2322 Type 'number' is not assignable to type 'string'.",
      "source": "script",
      "file": "Color.ts",
      "line": 7,
      "column": 34,
      "thing": {
        "kind": "script",
        "script": "Color",
        "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
        "label": "Script Color · Color"
      }
    }
  ],
  "scripts": [
    {
      "severity": "error",
      "message": "the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: ...",
      "source": "script",
      "file": "Count.ts",
      "thing": { "kind": "script", "script": "Count", "label": "Script Count · Counter" }
    }
  ]
}
```

The column values are examples; the tests read them from the check. An error case: the check of `Slow.ts` reaches the limit:

```json
{
  "severity": "message",
  "message": "The check did not end in 10 seconds, so it was stopped. Nothing changed. Make the types of the code simpler, and check again.",
  "source": "script",
  "file": "Slow.ts",
  "thing": { "kind": "script", "script": "Slow", "label": "Script Slow" }
}
```

The terminal gets no line for a row of the check. A fault of the source (an error that is not a result of a check) prints `wishem: the code check of the product failed: <message>`.

## UI

No new component, no new token, and no change of the style guide. The panel of #1636 and #1641 shows the rows. With the first row of the example above (D10 hides the row of `scripts`):

```
│  SEVERITY  MESSAGE                                                   FILE      LINE   THING                   │
│  [ERROR]   TS2322 Type 'number' is not assignable to type 'string'.  Color.ts  7:34   Script Color · Color    │
```

The states, the narrow view, the keyboard, the filters, the go-to, and the themes are those of #1636, #1640, and #1641.

## Package Impact

| Package                            | Published | Bump  | Why                                                                    |
| ---------------------------------- | --------- | ----- | ---------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | private   | minor | the code check source, its start, and the one row of a syntax error    |
| `@thrashplay/wishem`               | private   | patch | `wishem workbench` shows the rows of the code check (`startWorkbench`) |
| Each dependent that the gate finds | private   | patch | a dependency bump                                                      |

The changesets: `1642-01-workbench-app-code-check-source.md` (minor, Task 1), `1642-02-workbench-app-start-code-check.md` (minor, Task 2), `1642-03-wishem-code-check.md` (patch of `@thrashplay/wishem`, Task 2), `1642-04-workbench-app-one-syntax-row.md` (patch, Task 3), `1642-05-workbench-app-code-check-bench.md` (patch, Task 4).

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure, and checks that no code check process stays.
- A test of a change during a check holds the check with a fake `CodeChecker` whose `checkCode` returns a promise that the test resolves. No delay is a hold point.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- Each test of a row checks that no text of the part holds the temporary folder.
- Each test restores each file that it changes, also on a failure.

## The test guide

Each step is an automated test. The results are the results after the change. The fixture is `workbench-app/tests/fixtures/code-check/` (new): `model/` is a copy of `sample-product/model`, `scripts/` holds `Color` and `Count` of `sample-product/scripts` (code, sidecar, and `.script.gen.ts`), and `views/` holds `Count` and `ClearColor` of `sample-product/views/react` (code and sidecar). Each test copies it into a temporary folder.

1. The check in a real start.
2. The limits of the check.
3. A script of the agent.
4. The panel in the browser.
5. The measurement.

### Step 1: the check in a real start

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.code-check.guide.test.ts` (new). The start runs as a child process with `--product`, `--product-scripts`, `--product-views`, `--port 0 --hub-port 0`. A link client reads the part `problems`. Each sub-step is one `it`, as in `src/start.script-problems.guide.test.ts` of #1637, with one shared start. The timeout of each `it` is 60 s. The expected time of the whole file is about 45 s, which is less than one third of the 140 s of `heavy.mjs`. Each wait for the part has a limit of 30 s for the first pass (expected 8 s) and 10 s after a change (expected 3 s).

(1) The output has `wishem: workbench at`. The first `problems/set` of the key `check` in the record of the hub holds the row `The code check of the scripts and the views runs.`; after the first pass the part has no key `check`.
(2) Save `Color.ts` with line 7 `'time/advance': () => ({ color: 7 }),`: in 10 s the key `check` holds one `error` row of `Color.ts`, the line 7, a column, a message that starts with `TS2322 `, and the thing `Script Color · Color`. `constructs/start` of `play` gives a running construct.
(3) Restore `Color.ts`: in 10 s the key `check` has no row of `Color.ts`.
(4) Save `Count.ts` as `export default {`: in 10 s the key `check` holds one row of `Count.ts` with the line 1, a column, and a message that starts with `TS1005 `; the key `scripts` holds the row of the loader (the page hides it, step 4). Restore.
(5) Add `label: string` to the props of `Count.tsx` and read it in the view: in 10 s the key `check` holds an `error` row of the source `view`, the file `Count.tsx`, and a line. Restore.
(6) Remove the field `color` from `model/definitions/ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512.json`: in 10 s the key `check` holds a row of `Color.ts` or `Color.script.json` and a row of `ClearColor.tsx` or `ClearColor.view.json`, and no code file changed. Restore.
(7) Save `Count.ts` with 60 lines `export const aN: number = 'x'` (N from 0 to 59) after its code: in 10 s the key `check` holds 50 `error` rows of `Count.ts` and the row `10 more problems of Count.ts are not shown.`. Restore.
(8) In each step, no text of the part holds the temporary folder.
(9) The start runs with `WISHEM_TEST_CODE_CHECK_LOG=1` (a test hook of `start.ts`, as `WISHEM_TEST_HOLD_START`; only the tests set it). The source then prints `wishem: test: the code check of <name> starts` before each `checkCode`. Save `Count.ts` with the slow types of `UNION` (a copy in `src/test/slow-types.ts`). The test waits for this line for `Count` (the check of `Color` came first, so the code check process already runs), and sends the signal after that line. The slow types keep the check running for up to 10 s. Send SIGINT to the process group of the workbench (`process.kill(-pid, 'SIGINT')`, as Ctrl+C; the test spawns with `detached: true`). Then check that the record of the hub has no `problems/set` of the key `check` after the signal, that the code check process (a child of the workbench process whose command line holds `check/process`, read from `/proc`) is gone (`untilGone` of `src/test/process-gone.ts`, 20 s, expected 2 s), and that the exit code is 0.

### Step 2: the limits of the check

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/code-check-problems.process.test.ts` (new). The source with a real hub, the code part of a fixture copy, and a real checker with `timeoutMs: 2000`. `Count.ts` holds the slow types: in 15 s (expected 5 s) the key `check` holds one `message` row of `Count.ts` with the message of the time limit, and the row of a type error of `Color.ts` (saved before) is there too. Timeout 60 s.

### Step 3: a script of the agent

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.code-check-agent.test.ts` (new). `startWorkbench` in the process, with the fixture and a scripted adapter (`createScriptedAdapter`, as `src/start.agent.guide.test.ts`) Before the wish, save `Color.ts` with the type error of step 1 (2) and wait until the key `check` holds its row. The wish calls `writeScript` for `Color` with correct code that passes the check of the agent. After `idle()` of the source (limit 30 s, expected 6 s), the key `check` has no row of `Color.ts`, and the checker (a wrapper of the real checker through `codeCheck.checker`) got one check of `Color` after the write. The failing run: the source does not react to a change of `product-code`. Timeout 90 s.

### Step 4: the panel in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=code-check -- tests/code-check.guide.spec.ts` (new file `tests/code-check.guide.spec.ts`, the server `code-check` of `scripts/e2e-server.ts` with `--hold-code-check`, which holds the first `checkCode` until `GET /__code-check-release`). Each wait 10 s (expected 3 s); timeout 90 s.

(1) Open the page: the stage draws the product, Run gives `Running`, and the tab `Problems` shows the row `The code check of the scripts and the views runs.`. Call `/__code-check-release`: in 30 s the panel shows `No problems.`.
(2) Save `Count.ts` as `export default {`: the panel shows one row of `Count.ts`, `Error`, `1:<column>`, a message that starts with `TS1005`, and the tab shows `1 error`.
(3) Restore `Count.ts`: in 10 s the row leaves, with no reload.
(4) No text of the panel holds the folder of the server as an absolute path.

### Step 5: the measurement

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/code-check-bench.ts` (new). It makes a product with 20 scripts and 20 views in a temporary folder (copies of the fixture under new names and new component types), runs the first pass with a real checker, and prints one JSON line: `files`, `firstPassMs`, `perFileMs` (median and maximum), `checkProcessPeakMb` (`VmHWM` of `/proc/<pid>/status` of the code check process, the pid from `onStarted`, read after `idle()` and before `close()`), and `benchRssMb` (the RSS of the bench process before and after). The measured first pass is in "Measurements". With more than 120 s, the run uses `WISHEM_HEAVY_TIMEOUT_MS` with the reason. It removes the folder.

## Measurements

Step 5 on the branch, 3 runs, the median of each value. The first file takes about 0.55 s; each next file takes about 25 ms, because the checker keeps its process.

| Measure                      | Value                    |
| ---------------------------- | ------------------------ |
| Files                        | 40                       |
| First pass                   | 1.76 s                   |
| One file, median and maximum | 24 ms, 557 ms            |
| Code check process, peak     | 308 MB                   |
| Bench process, RSS change    | 120 MB to 126 MB (+6 MB) |

## Risks / Trade-offs

- [A first pass of a large product takes long] → It does not delay the page (D8); the running row says so; the measurement gives the time for 40 files.
- [Two code check processes at one time] → R1; the idle limit ends each one.
- [D10 hides a row of a second fault] → Only a syntax error of the loader and a transform error with a line of the page server are hidden; each other load fault stays.
- [A semantic `TS1xxx` problem and a transform error with a line of one view at the same time] → The transform row is hidden. A transform error with a line is a syntax error in practice; the check row names the file and the line.
- [More CPU at the start of each test of a product] → Bug #2614 is a timing fault of a start test. The check starts only after the page and only with a loaded model. The task runs the existing start tests of the product once.

## Migration Plan

No migration. The key `check` is new; a page with no such key shows no row of it.
