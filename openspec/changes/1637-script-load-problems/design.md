# Design

## Context

See proposal.md, "Why". This change is applied after #1636 merges. It uses these parts of #1636 as its contract, with no change: the part `problems`, `ProductProblem`, `ProblemThing` of the kind `script`, `Construct.problems` (`ProblemList.set`), the keys of D2, the interface of D9, and the limits of D10 (500 problems for each key, a message of at most 2000 characters).

The current state:

- `checkScripts` of `workbench-app/scripts/start.ts` runs `checkProductScripts` of `construct-manager` before the construct starts. For the reason `scripts` it prints `wishem: the product scripts are not correct: <message>`, for the reason `load` it prints `wishem: the product scripts <folder> cannot be loaded: <message>`, and in each case it throws a `StartError`.
- `checkProductScripts` forks one child that loads the folder with `loadScripts` and answers `checked` or `refused`. It fails when the child does not start the load in 20 seconds or gives no answer in 5 seconds after that, and it has no stop signal.
- Each `ScriptError` of the loader (`scripts/src/read-sources.ts`, `sidecar.ts`, `check.ts`, `code-file.ts`) starts with `<file>: `, except the error of two sidecars with one component type and the error of a folder that cannot be read. An error of an import can hold absolute paths and `file://` URLs with the query `?load=<token>`.
- Only a running product loads the scripts again (`watchProductScripts` in the product construct). A failed reload sets `reloadError` of the part `update` of the stage link, and `RunTool` shows the callout `The scripts cannot be loaded again: ...`.
- `watchScripts` of `@thrashplay/wishem-scripts/node` watches one folder and calls `onChange` once for each burst of changes of code file names.
- `wishem start` and `wishem build` (`command/src/cli.ts`) run their own check and do not use `startWorkbench`. `wishem workbench` (`workbench-archive`) uses `startWorkbench`.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 11 of #1637.

Non-goals: the line and the column of a syntax error (#1642); one row for each file that fails (the loader stops at the first file); the problems of the product views (#1638); the faults of a running script (#1639); the scripts of the workbench itself; a change of `wishem start` and `wishem build`.

## Decisions

### D1: One source in the workbench process for the key `scripts`

`startScriptProblems` (`workbench-app/scripts/script-problems.ts`, new) owns the key `scripts`. It starts the watch of the folder and the first check at its call, before the construct starts. The start script reads `first` for its terminal lines. After the construct starts, `attach(construct.problems, labelOf)` sets the rows of the last result, and each later result sets the rows again. A change before `attach` starts a check as usual; `attach` uses the last result that ended. Reason: the first check is the check of the start (one `wishem: check:` line before `wishem: workbench at`), and the watch starts before it, so no save between the check and the start is lost.

### D2: One check at a time

The source runs at most one check. A burst of changes during a check sets a flag; when the check ends, one more check starts. Each check runs `checkProductScripts` with the links of the start (`linksOf(productScripts)`), so the rules of the start apply (a child process, `--permission`, the limits of 20 seconds and 5 seconds). The child lines go to the terminal with `wishem: check: `, as at the start. A later check prints no other line (design-record.md). The option `check` replaces `checkProductScripts` in tests; a test holds a check at a known point with it.

### D3: The rows of a result

`scriptProblemRows(check, context)`:

| Result                                          | Rows                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `ok: true`                                      | none                                                                                       |
| `ok: false`, the message starts with `<name>: ` | one `error`: file `<name>`, message the rest, the thing of D4 when `<name>` is of a script |
| `ok: false`, each other message                 | one `error`: the whole message, no file, no thing                                          |
| The check was stopped (`close`)                 | no call of `set`                                                                           |

`<name>` is the text before the first `: ` when it has no `/`, no `\`, no space, and no `:`, and `<name>` is in `context.names`. Each message goes through `relativeText` (D5). The source is `script`. The problem list cuts a message of more than 2000 characters (D10 of #1636).

### D4: The thing of a row

A file `<s>.script.json` or `<s>.ts`, where `<s>.script.json` is a name in the folder, gives `{ kind: 'script', script: '<s>' }`. The source reads `componentType` from `<s>.script.json` at each check (`JSON.parse`; a fault gives no component type). The label is `Script <s>`, and `Script <s> · <label>` when the product model has a definition of the component type with a label (`labelOf` reads `hub.read()[PRODUCT_ID].definitions`). With no label, `shortId` of `src/components/entity-name.ts` (the first 10 characters of the ID of the component type) follows `·`, as in D7 of #1636. A helper file gives no thing.

### D5: The message holds no absolute path

`relativeText(text, folder)` changes a message in this order: each `file://` URL becomes its path; each query `?load=<token>` is removed; each absolute path in `folder` (the given path and its real path) becomes relative to `folder`; each absolute path in the parent folder becomes `../<relative path>`; each other absolute path becomes its last name. An absolute path is a text that starts with `/` or with a drive letter and `:\` or `:/` after the start of the text, a space, a quote, or `(`, and ends before a space, a quote, `)`, `,`, or `;`. The terminal lines keep the absolute paths, as before.

### D6: One row for one fault while the product runs

The source of D1 runs also while the product runs, so a fault of a reload is the row of `scripts`. The page adds no row for `reloadError`, and the callout of `RunTool` stays. Reason: the workbench process sees each file that the running product sees; a second page row gives two rows for one fault. #1639 must keep this rule (design-record.md).

### D7: The start continues

`checkScripts` of `start.ts` prints the line of the problem as before, then `wishem: the workbench starts with this problem; the problems panel shows it`, and returns. It throws no `StartError` for the reasons `scripts` and `load`. The checks before it (`--product-scripts` with no `--product`, a folder that does not exist) still stop the start. The workbench scripts (`--scripts`) still stop the start. Run with such scripts gives the run state `Failed` with the message, as before: the product construct cannot load the scripts.

### D8: The stop signal of the check

`CheckProductScriptsOptions.signal` (`construct-manager`): an abort ends the child with `SIGKILL` and resolves `{ ok: false, reason: 'load', message: 'The check was stopped.' }`. An aborted signal at the call starts no child. `close()` of the source closes the watch, aborts the check that runs, and waits for its end. The stop of the workbench calls `close()` before `closeConstruct`, also when the start fails after the first check.

## Interfaces

### `construct-manager` (`src/launchers.ts`)

```ts
export interface CheckProductScriptsOptions {
  // ...each option that exists
  /** Ends the child at once. The result is then `{ ok: false, reason: 'load', message: 'The check was stopped.' }`. */
  signal?: AbortSignal
}
```

### `workbench-app` (`scripts/script-problems.ts`, new)

```ts
import type {
  CheckProductScriptsOptions,
  PackageLink,
  ProductScriptsCheck,
} from '@thrashplay/wishem-construct-manager/node'
import type { Id, ProblemList, ProductProblem } from '@thrashplay/wishem-core'

export const SCRIPTS_PROBLEMS_KEY = 'scripts'
export const relativeText: (text: string, folder: string) => string
export const scriptProblemRows: (
  check: ProductScriptsCheck,
  context: {
    folder: string
    /** The names of the files of the folder at the check. */
    names: readonly string[]
    componentTypeOf: (script: string) => Id | undefined
    labelOf: (componentType: Id) => string | undefined
  },
) => ProductProblem[]

export interface ScriptProblemsOptions {
  folder: string
  links?: readonly PackageLink[]
  /** Gets each line of a check child, with no prefix. */
  onLine?: (line: string) => void
  /** Default `checkProductScripts`. */
  check?: (folder: string, options: CheckProductScriptsOptions) => Promise<ProductScriptsCheck>
  /** The quiet time of the watch. Default 50. */
  quietMs?: number
}
export interface ScriptProblems {
  /** The result of the first check, which starts at the call. */
  readonly first: Promise<ProductScriptsCheck>
  /** Sets the rows of the last result that ended, and of each later result, under `scripts`. */
  attach(list: ProblemList, labelOf: (componentType: Id) => string | undefined): void
  /** Ends the watch and the check that runs. No `set` after it. */
  close(): Promise<void>
}
export const startScriptProblems: (options: ScriptProblemsOptions) => ScriptProblems
```

The import path of the types follows the existing imports of `start.ts`.

## Data model

No new type of the record. A row is a `ProductProblem` of #1636 with the source `script` and a thing of the kind `script`.

```mermaid
classDiagram
  class ScriptProblems {
    first
    attach(list, labelOf)
    close()
  }
  class ProductScriptsCheck {
    ok
    reason
    message
  }
  class ProductProblem {
    severity error
    source script
    file?
    thing? kind script
  }
  ScriptProblems ..> ProductScriptsCheck : each check
  ProductScriptsCheck ..> ProductProblem : scriptProblemRows
```

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant F as Scripts folder
  participant S as Script problems (workbench process)
  participant C as Check child
  participant L as Problem list
  participant P as Page
  S->>C: first check (start)
  C-->>S: refused Count.ts: the code file cannot be loaded
  Note over S: terminal lines; the start continues
  S->>L: set('scripts', [row]) at attach
  L-->>P: part problems (link)
  D->>F: saves Count.ts
  F-->>S: watch burst
  S->>C: check
  D->>F: saves Count.ts again (during the check)
  C-->>S: checked
  S->>C: one more check
  C-->>S: checked
  S->>L: set('scripts', [])
  Note over S,C: stop: close() aborts the check, the child ends
```

## Failure modes

| Failure                              | Behavior                                                                                          | Recovery                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| The check does not end in 5 s        | The child ends; one row `The check did not end in 5 seconds.`                                     | The next save starts a new check                                   |
| The child fails (a crash, no answer) | One row with the exit text of the child                                                           | The next save                                                      |
| Saves during a check                 | One more check after it, not one for each save                                                    | The last check gives the present state                             |
| The watch fails (the folder is gone) | A terminal line `wishem: the watch of the product scripts stopped: <message>`; the last rows stay | A restart of the workbench                                         |
| The stop during a check              | The signal ends the child; no `set` after `close()`                                               | None needed                                                        |
| A sidecar that cannot be read for D4 | The thing has no component type                                                                   | The next check                                                     |
| A package is installed or removed    | The row of a package fault stays                                                                  | The next save in the scripts folder, or a restart of the workbench |

`set` is idempotent: the same rows send no input (#1636). A check changes no file.

## Examples

A start with a syntax error in `Count.ts` (the product folder `/home/sam/game`):

```
wishem: product scripts /home/sam/game/product/scripts
wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected
wishem: the workbench starts with this problem; the problems panel shows it
...
wishem: workbench at http://127.0.0.1:5173/?link=...
```

The part after the start:

```json
{
  "scripts": [
    {
      "severity": "error",
      "message": "the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: Expression expected",
      "source": "script",
      "file": "Count.ts",
      "thing": {
        "kind": "script",
        "script": "Count",
        "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
        "label": "Script Count · Counter"
      }
    }
  ]
}
```

An error case: the workbench scripts are not correct. The start stops as before: `wishem: the workbench scripts are not correct: AppBar.script.json: the sidecar has no prop map. Run the generator to write it.`, and the exit code is 1.

## UI

No new component and no new token. The panel of #1636 shows the row:

```
│  SEVERITY  MESSAGE                                                   FILE       LINE  THING                   │
│  [ERROR]   the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_…  Count.ts         Script Count · Counter  │
```

The states, the narrow view, the keyboard, and the themes are those of #1636. The style guide does not change.

## Package Impact

| Package                                | Published | Bump  | Why                                                           |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private   | minor | `signal` of `checkProductScripts`                             |
| `@thrashplay/wishem-workbench-app`     | private   | minor | the start continues; the source of the key `scripts`          |
| `@thrashplay/wishem`                   | private   | patch | `wishem workbench` starts with a script that cannot be loaded |
| Each dependent that the gate finds     | private   | patch | a dependency bump                                             |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure, and checks that no check child stays.
- A test of a save during a check holds the check with the option `check` (a promise that the test resolves), saves, and then releases it. No delay is a hold point.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- Each test of a row checks that no text of the row holds the temporary folder.

## The test guide

Each step is an automated test. The results are the results after the change. The terminal lines of the problem are the lines of `main`; the line `wishem: the workbench starts with this problem; the problems panel shows it` is new.

1. A start with a syntax error, in a real process.
2. A start with a check that does not end.
3. The panel in the browser.
4. `wishem workbench`, `wishem start`, and `wishem build`.

### Step 1: a start with a syntax error

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.script-problems.guide.test.ts` (new). A copy of `sample-product` (model and scripts) in a temporary folder; `Count.ts` has the text `export default {` (a syntax error). The start runs as a child process with `--port 0 --hub-port 0`. Each wait for the part has a limit of 5 s (expected 1 s); timeout 90 s.

(1) The output has `wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: `, then `wishem: the workbench starts with this problem; the problems panel shows it`, then `wishem: workbench at`. A link client reads `scripts` with one row: `error`, `Count.ts`, the thing `Script Count · Counter`.
(2) Save the correct `Count.ts`: in 5 s, the part has no key `scripts`.
(3) With no Run, save the syntax error again: in 5 s, the row is back.
(4) Save `Count.script.json` with the text `{`: the row has the file `Count.script.json` and the message `the text is not valid JSON`. Restore it.
(5) Add `Extra.script.json` with no `Extra.ts`: the row has the file `Extra.script.json` and the message `the script has no code file Extra.ts`. Remove it.
(6) Save a `Count.ts` that imports `./missing.js`: the row has the file `Count.ts`.
(7) Run (`constructs/start` of the product through the link): the entry of the construct has the status `failed`. Restore `Count.ts`.
(8) No text of the part holds the temporary folder in each step.
(9) Stop the workbench (SIGINT) during a check that the test holds with a script that loops at load: no check child stays. The looping script is `console.log('pid ' + process.pid); for (;;) {}`. The test sends SIGINT after the line `wishem: check: pid <pid>`, then asserts that `<pid>` is gone (`untilGone` of `src/test/process-gone.ts`) and that the exit code is 0.

### Step 2: a start with a check that does not end

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.child.guide.test.ts -t "step 12"` (changed: the first part of "does the step 12: the checks at the start"). A script that does not end at the load. At most 7 s later the output has `wishem: the product scripts <folder> cannot be loaded: The check did not end in 5 seconds.` and the line that the workbench starts; then `wishem: workbench at`, and the part `scripts` holds the row `The check did not end in 5 seconds.` with no file. The check child ended. The command then runs until the test stops it.

### Step 3: the panel in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=script-problems` (new file `tests/script-problems.guide.spec.ts`, the server `run`, the folder `.e2e-run-scripts`). Each save waits 5 s for the panel (expected 2 s); timeout 60 s. Each test restores `Count.ts` at its end, also on a failure. `reset` of `tests/reload-support.ts` waits until the part `problems` holds no row of the key `scripts`.

(1) The product does not run. Save a syntax error into `Count.ts`. Select `Problems`: a row `Error`, `Count.ts`, `Script Count · Counter`, and the tab shows `1 error`, before a click on Run.
(2) Press Run: the run tool shows `Failed` and the message. Select `Wishes`, then `Problems`: each tab works; the app bar and the product panel take a click.
(3) Save the correct `Count.ts`: in 5 s the row of `Count.ts` leaves, with no reload, and the panel shows one row: the run state `Failed`, with no file (spec `run-problems`). Press Run: the run tool shows `Running`, the panel shows `No problems.`, the tab shows `0 errors`, and the count advances.
(4) The product runs. Save a syntax error into `Count.ts`: the panel shows one row for `Count.ts`, and the run tool shows `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded:`.
(5) No text of the panel holds the folder `.e2e-run-scripts` as an absolute path.

### Step 4: `wishem workbench`, `wishem start`, and `wishem build`

- Step 4 of `tests/packages.guide.test.ts` of `@thrashplay/wishem` (changed). It is a part of `test:ui` of that package, and the gate runs it with `check-change.mjs run --ui`: `wishem workbench` with `Cross.ts` that imports `png` starts. The output has `wishem: the product scripts are not correct: Cross.ts: the code file cannot be loaded: ` with `Cannot find package 'png'`, then the line that the workbench starts. The part `scripts` holds the row of `Cross.ts`.
- `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-command exec vitest run src/cli.test.ts src/cli.build.test.ts src/cli.product-scripts.guide.test.ts`: the tests that exist pass with no change. `wishem start` and `wishem build` refuse the scripts with the same lines.

## Risks / Trade-offs

- [One child process for each burst of saves] → One check at a time (D2); the quiet time of the watch joins a burst.
- [The file comes from the text of the message] → Each `ScriptError` of the loader starts with `<file>: `; a test of each message of the table of D3 keeps it true. A message in another form gives a row with no file, not a wrong file.
- [A script prints lines at each check] → The lines go to the terminal with `wishem: check:`, as at the start and as each load of a running product does.
- [The label of a thing is read at the check] → A new label of a component type shows at the next check.

## Migration Plan

No migration. A product that started before still starts. A product with a script that cannot be loaded now starts with a row.
