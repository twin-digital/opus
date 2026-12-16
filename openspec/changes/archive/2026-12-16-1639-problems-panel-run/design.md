# Design

## Context

See proposal.md, "Why". The base is `main` with #1636 (the problems panel) and #1638 (the rows of the views). The contract on `main` is: `ProductProblem`, `ProblemThing`, and `PROBLEM_LIMITS` of `core`; `joinProblems(part, pageLists)` and `useProblems(port, pageLists)` of `src/tools/problem-sources.ts`, where `useProblems` adds the rows of the failed tasks of the workbench (`workbenchTaskRows`) before the page lists; `countProblems` and `orderProblems` of `src/components/problem-order.ts`; `ProblemsPanel`; and `BottomDock` of `Page.tsx`, which calls `useProblems(port, [viewRows])` and gives the list to `ProblemsPanel` and to `ProblemCounts`. "Open work in the same files" of `design-record.md` names #1637, #1640, #1641, #1657, and #1671.

The current state:

- The part `update` of the stage link has `fault` (`ScriptFault`: `script`, `event`, `entity`, `component`, `message`, optional `reference`, `seq`), `waiting` (`WaitingScript[]`: `script`, `componentType`, `missing`), `reloadError`, and `taskResult` (the outcome of the last input only).
- The part `tasks` of the stage link maps the ID of a component to a `TaskEntry` with `status` (`working`, `idle`, `failed`, `interrupted`), `error`, `entity`, and `script`. Only a product view reads it (`TaskStatus`).
- `src/tools/script-fault.ts` has `faultText(fault)` and `waitText(wait, label)`, the texts of the callouts. `RunTool`, `ProductTool`, and `ComponentTypeTool` show the callouts and the badge `Script error`.
- `Content` of `Page.tsx` opens the stage link with `useStageLink('play', constructs?.constructs.play)` and gives it to `ProductTool`, `ComponentTypeTool`, and `RunTool` as the prop `stage`. With the status `stopped` or `failed`, the state is `off` and no part is read. `BottomDock` is a sibling of `Content` and has no stage link. `Page` renders `Content` and `BottomDock` only with a port.
- `update` exports `TASK_STOPPED`, the `error` of a task entry that `tasks/stop` stopped. `workbenchTaskRows` uses it.
- The entry `play` of the part `constructs` has the status `failed` and a `message` when the product cannot run. `runState` gives the run state `Failed` with that message.
- The update subsystem makes the fault in the `catch` of a handler (`update.ts`, `inScript`). The loader imports a code file with the URL `file://<folder>/<name>.ts?load=<token>`, and Node.js strips the types with no change of the lines.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 10 of #1639.

Non-goals: a row for `reloadError` (D7); the faults of the workbench scripts (#1671); a log of the faults of a run; the live values in the inspector (#1657); a click on a row (#1640); filters (#1641); a change of the callouts, of the badge `Script error`, or of Resume.

## Decisions

### D1: The fault has the line of the throw

`ScriptFault` gets `line?: number`. The line is the line of the first frame of the stack in `<script>.ts`: the line where the error object was made. For `throw new Error(...)`, it is the line of the throw. In the `catch` of a handler, inside `inScript`, the update subsystem calls `errorLine(error, `${script.name}.ts`)` (`update/src/error-line.ts`, new). It reads `stack` of the error when the error is an object, and takes the first frame whose URL ends with `/<name>.ts?load=<digits>:<line>:<column>`. The line is an integer from 1. In each other case (no `stack`, a `stack` that is not text, a getter that throws, no such frame) there is no line. The frame of a helper file does not match, so a throw in a helper file gives the line of the call in the script. The stack text goes nowhere: only the number goes into the part. The column is left out (design-record.md).

The fault of a write through a reference, of a refused write, and of the proxy of the script host has no line. The line is derived state, not a part of the record: a replay with the same code gives the same line, and a build with a different stack form gives no line.

### D2: The rows of the run come from the stage link

The page makes the rows. The workbench process does not keep them. `runProblemRows({ update, tasks, product })` (`src/tools/run-problems.ts`, new) gives the rows in this order: the fault, the waits in the order of `waiting`, the failed tasks in the code-point order of the component IDs. The panel orders them again (`orderProblems` of #1636).

| Source                                         | Severity  | Source of the row | Message                                           | File                   | Line         | Thing                                         |
| ---------------------------------------------- | --------- | ----------------- | ------------------------------------------------- | ---------------------- | ------------ | --------------------------------------------- |
| `update.fault`                                 | `error`   | `run`             | `faultText(fault)`                                | `<script>.ts`          | `fault.line` | `component`: entity, component, its type (D3) |
| each item of `update.waiting`                  | `warning` | `run`             | `waitText(wait, <label of the type>)`             | `<script>.script.json` | none         | `component-type` (D3)                         |
| each entry of `tasks` with the status `failed` | `error`   | `task`            | `The task of the script <script> failed: <error>` | `<script>.ts`          | none         | `component`: entity, component, its type (D3) |

A failed entry with no `error` gives `The task of the script <script> failed.` The status `interrupted` gives no row. A failed entry whose `error` is `TASK_STOPPED` of `update` gives no row: a view stopped the task with `tasks/stop`. No part `update` and no part `tasks` give no row. The fault of the proxy of the script host (`entity` `''`) gives the row with no thing and no file.

### D3: The thing and the label

The thing uses the part `product` of the workbench (`Model`). The component type of a component is `type` of the component in `entities[].components[]`. The labels follow D7 of #1636: `Entity <first 10 characters of the entity ID> · <label of the component type>` for a component, and `<label of the component type>` for a component type. A component type with no definition gives its first 10 characters in place of the label. A component that the model does not have gives the thing with no `componentType` and the label `Entity <short ID>`. `waitText` gets the label as the callout of `ProductTool` gets it: the label of the definition, or the full component type ID when there is no definition. Thus the row and the callout say the same text. Only the label of the thing uses the first 10 characters.

### D4: When a row leaves

The rows are a function of the parts, so a row leaves when its cause leaves the part:

- The fault: Resume clears `fault`. Stop gives the stage state `off`, and no part is read.
- A wait: the item leaves `waiting` when the field comes back or the script changes.
- A failed task: the next result of the component gives a different status. Stop gives the stage state `off`.

With the stage state `down` (the link is lost while the construct runs), the last part stays, and its rows stay, as the callouts do. `taskResult` is not a source: it holds the last input only (design-record.md).

### D5: One stage link for the page

`Page` calls `useStageLink('play', constructs?.constructs.play)` one time. It reads the part `constructs` with `usePart(port ?? NO_PORT, 'constructs')`, because a hook runs also with no port. `Page` gives the state as the prop `stage` to `Content` and to `BottomDock`. `Content` opens no link and gives the prop to its tools as on `main`. `BottomDock` makes the rows of the run and adds them to the problems panel (see Interfaces).

### D6: The row of the run state Failed

`failedRunMessage(entry)` gives `withoutPaths(entry.message)` when the entry `play` has the status `failed` and a message, else nothing. `withRunFailure(problems, message)` adds one row (`error`, source `run`, the message, no file, no thing) after the join, except when a row of `problems` holds the same fault: after each path in the two texts becomes its last name, its `message` is in the text of the failure, and its `file`, when it has one, is also in the text. A path here is a token with `/` or `\` that is absolute or relative (for example `../node_modules/p/x.js`), with the ends of D8. Reason: #1637 gives a row of the key `scripts` for the script load fault that is also the message of `Failed`. The row leaves when the entry leaves the status `failed` (Run, or Stop).

### D7: No row for reloadError

The part `update` has `reloadError` while the product runs. This change adds no row for it: the source of #1637 gives the row of the same fault (D6 of #1637). The callout `The scripts cannot be loaded again: ...` of the run tool stays.

### D8: No absolute path

`withoutPaths(text)` (`src/tools/run-problems.ts`) changes each `file://` URL to its path, removes each query `?load=<digits>`, and changes each absolute path to its last name. An absolute path starts with `/` or with a drive letter and `:\` or `:/`, after the start of the text, a space, a quote, or `(`, and ends before a space, a quote, `)`, `,`, or `;` (the form of D5 of #1637). Each message of D2 and D6 goes through it. Then the message is cut to `PROBLEM_LIMITS.message` characters with `…`. No row holds a stack.

## Interfaces

### `update` (`src/part.ts`, `src/error-line.ts`)

```ts
export interface ScriptFault {
  // ...each member that exists
  /** The line of the first frame of the stack in `<script>.ts`, from 1 (for `throw new Error(...)`, the line of the throw). No value when the stack names no frame of the code file. */
  readonly line?: number
}
/** The line of the first frame of `stack` in the code file `file` of a load of a scripts folder. */
export const errorLine: (error: unknown, file: string) => number | undefined
```

`errorLine` is internal: `src/index.ts` does not export it.

### `workbench-app` (`src/tools/run-problems.ts`, new)

```ts
import type { ConstructEntry } from '@thrashplay/wishem-construct-manager'
import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'

import type { StageState } from './use-stage-link.js'

export const withoutPaths: (text: string) => string
export const runProblemRows: (parts: {
  update: UpdatePart | undefined
  tasks: TasksPart | undefined
  product: Model | undefined
}) => ProductProblem[]
export const failedRunMessage: (entry: ConstructEntry | undefined) => string | undefined
export const withRunFailure: (
  problems: readonly ProductProblem[],
  failure: string | undefined,
) => readonly ProductProblem[]
/** The rows of the stage link; the same array object while the parts do not change. Reads the part `product` with `port ?? NO_PORT`. */
export const useRunProblems: (port: PortReader | undefined, stage: StageState) => readonly ProductProblem[]
```

`BottomDock` (`src/Page.tsx`) gets the prop `stage: StageState`. It computes `runRows = useRunProblems(port, stage)` and `failure = failedRunMessage(constructs?.constructs.play)` from `usePart(port, 'constructs')`. It calls `useProblems(port, [viewRows, runRows])` (one `useMemo` for the array), then `withRunFailure(<that list>, failure)`, and gives this one list to `ProblemsPanel` and to `countProblems` of the tab `Problems`. Thus the panel and the tab count use the same rows. `withRunFailure` gives the same array object when it adds no row.

## Data model

No new type of the record. The part `update` gets `fault.line`. A row is a `ProductProblem` of #1636.

```mermaid
classDiagram
  class UpdatePart {
    fault
    waiting
  }
  class ScriptFault {
    script
    event
    message
    line?
  }
  class TaskEntry {
    status
    error
    script
  }
  class ProductProblem {
    severity
    source run or task
    file
    line?
    thing
  }
  UpdatePart --> ScriptFault
  ScriptFault ..> ProductProblem : runProblemRows
  TaskEntry ..> ProductProblem : runProblemRows
```

## The flow

```mermaid
sequenceDiagram
  participant V as Product view
  participant H as Product hub (script host)
  participant P as Page
  V->>H: send boom
  H->>H: handler throws; fault with line 4
  H-->>P: part update (stage link)
  P->>P: runProblemRows, useProblems, tab count
  P->>H: update/resume (Resume)
  H-->>P: fault null
  P->>P: the row leaves
```

## Failure modes

| Failure                               | Behavior                                    | Recovery            |
| ------------------------------------- | ------------------------------------------- | ------------------- |
| The error has no stack, or not text   | The row has no line                         | None needed         |
| A getter of `stack` throws            | No line; the fault is recorded as on `main` | None needed         |
| The stage link is down                | The rows of the last part stay              | The link comes back |
| The part `product` has no such entity | The thing has the label `Entity <short ID>` | The next model      |
| A message holds an absolute path      | D8 gives the last name                      | None needed         |

## Examples

The script `Bomb` throws `new Error('boom')` at line 4 of `Bomb.ts` at the custom event `boom`. The part `update` of the stage link:

```json
{
  "fault": {
    "script": "Bomb",
    "event": "boom",
    "entity": "e_1a2b3c4d-0000-4000-8000-000000000001",
    "component": "c_1a2b3c4d-0000-4000-8000-000000000002",
    "message": "boom",
    "seq": 41,
    "line": 4
  }
}
```

The row:

```json
{
  "severity": "error",
  "message": "The script Bomb failed at the event boom: boom",
  "source": "run",
  "file": "Bomb.ts",
  "line": 4,
  "thing": {
    "kind": "component",
    "entity": "e_1a2b3c4d-0000-4000-8000-000000000001",
    "component": "c_1a2b3c4d-0000-4000-8000-000000000002",
    "componentType": "ct_b0b0b0b0-0000-4000-8000-000000000003",
    "label": "Entity e_1a2b3c4d · Bomb"
  }
}
```

An error case: the handler throws the text `'boom'` (not an `Error`). The fault has no `line`, and the row has an empty cell `Line`.

## UI

No new component and no new token. The panel of #1636 shows the rows:

```
│  SEVERITY  MESSAGE                                              FILE             LINE  THING                │
│  [ERROR]   The script Bomb failed at the event boom: boom       Bomb.ts          4     Entity e_1a2b3c4d · Bomb │
│  [ERROR]   The task of the script Job failed: The task fail…    Job.ts                 Entity e_2b3c4d5e · Job  │
│  [WARNING] The script Wait waits for the field fld_… of the…    Wait.script.json       Wait                 │
```

The style guide gets the specimen "Problems, rows of the run" in the group `problems`: the three rows above and a row of the run state `Failed`. The states, the narrow view, the keyboard, and the themes are those of #1636.

## Package Impact

| Package                                        | Published | Bump  | Why                                          |
| ---------------------------------------------- | --------- | ----- | -------------------------------------------- |
| `@thrashplay/wishem-update`                    | private   | minor | `ScriptFault.line`                           |
| `@thrashplay/wishem-workbench-app`             | private   | minor | the rows of the run in the problems panel    |
| `@thrashplay/wishem`                           | private   | patch | `wishem workbench` shows the rows of the run |
| `@thrashplay/wishem-three-renderers`           | private   | patch | depends on workbench-app                     |
| `@thrashplay/wishem-docs-check`                | private   | patch | depends on workbench-app                     |
| Each dependent of `update` that the gate finds | private   | patch | a dependency bump                            |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- A test of a row that leaves uses a part in which the cause was there before, so the row is seen first and then not seen.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- No absolute path and no stack in a row: each test of a row checks that no text of the row holds the temporary folder, `file://`, or the text `   at`.

## The test guide

Each step is an automated test. The results are the results after the change.

1. The line of a fault.
2. The rows of the run in the browser.
3. The callouts stay.
4. The style guide.

### Step 1: the line of a fault

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-update exec vitest run src/fault-line.test.ts` (new). A temporary scripts folder with `Bomb.ts`, whose handler `boom` throws `new Error('boom')` at line 4, and whose handler `help` calls `fail()` of `helper.ts` at line 7; loaded with `loadScriptSet` of `@thrashplay/wishem-scripts/node`, in a real hub with a store and the update subsystem.

- Send `boom`: `fault.line` is 4, and `fault.message` is `boom`.
- Resume, send `help`: `fault.line` is 7.
- A handler that throws the text `'boom'`: `fault` has no `line`.
- A handler that throws an object whose `stack` getter throws: `fault` has the message of `main` and no `line`.

### Step 2: the rows of the run in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/run-problems.guide.spec.ts --project=run-problems` (new file `tests/run-problems.guide.spec.ts`, mode `--run-problems` of `scripts/e2e-server.ts`, the fixture `tests/fixtures/run-problems/`). Each wait has a limit of 5 s (expected 1 s); timeout 90 s. Each test restores the fixture files at its end, also on a failure.

The fixture is a new product with three component types and one entity of each: `Bomb` (a view with the button `Throw`, which sends `boom`; `Bomb.ts` throws `new Error('boom')` at line 4), `Job` (a view with the button `Fail task`, which sends `fail`; the task of `Job.ts` throws `new Error('The task failed on purpose.')`), and `Wait` (its sidecar names the field `fld_33333333-3333-4333-8333-333333333333`, which the definition of `Wait` does not have).

- Action 1: Press Run. Select `Problems`: a row `Warning`, `The script Wait waits for the field fld_33333333-3333-4333-8333-333333333333 of the prop "missing". ...`, `Wait.script.json`, the thing `Wait`. The tab shows `0 errors` and `1 warning`.
- Action 2: Press `Throw`: a row `Error`, `The script Bomb failed at the event boom: boom`, `Bomb.ts`, the line `4`, the thing `Entity <short ID> · Bomb`. The tab shows `1 error`.
- Action 3: Save a `Bomb.ts` with no throw. Press Resume: the row of `Bomb.ts` leaves, and the tab shows `0 errors`.
- Action 4: Restore `Bomb.ts`. Press `Throw` again: the row is back. Press Stop: the row leaves, and the row of `Wait` leaves.
- Action 5: Press Run. Add the field `fld_33333333-3333-4333-8333-333333333333` to `definitions/wait.json`: the row of `Wait` leaves.
- Action 6: Press `Fail task`: a row `Error`, `The task of the script Job failed: The task failed on purpose.`, `Job.ts`, the thing `Entity <short ID> · Job`. Press Stop: the row leaves.
- Action 7: In each step, no text of the panel holds the folder of the fixture, `file://`, or `   at`.

### Step 3: the callouts stay

Three commands, each `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/<file> --project=<name>`, with the pairs `run.guide.spec.ts` and `run`, `reload-faults.guide.spec.ts` and `reload-faults`, `script-waits.guide.spec.ts` and `script-waits`: the tests that exist pass with no change. The callout of the fault, the badge `Script error`, and Resume are as on `main`.

### Step 4: the style guide

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide --grep problems`: the screenshots of the group `problems` match, in light and dark, and axe finds no violation.

## Risks / Trade-offs

- [The stack form of a different runtime] → No frame matches, and the row has no line. A build that runs the scripts in a browser gives no line.
- [A message of a different fault has the same last names] → `withRunFailure` leaves out the row of `Failed`; the row of #1637 stays, so the fault shows.
- [The stage link opens in `Page`] → The link and its state do not change; only the place of the call changes (D5). The Playwright projects `run`, `reload-faults`, and `script-waits` run in step 3.

## Migration Plan

No migration. A part `update` of an older process has no `line`, and its row has an empty cell `Line`.
