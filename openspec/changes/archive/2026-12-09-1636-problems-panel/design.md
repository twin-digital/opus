# Design

## Context

See proposal.md, "Why". The marker issue #1634 holds the design of the whole panel. This change makes the base: the list, its interface for the sources, the first source (the model files of the product), and the panel. The changes #1637 (script load), #1638 (views), #1639 (run), #1640 (selection), #1641 (filters and sort), and #1642 (code check) add to it with no rewrite (D9).

The current state:

- `attachModelFolderStorage` (`host-nodejs/src/model-folder-storage.ts`) reads the folder in `read()`. It prints each problem with `formatProblem` and `wishem: the last correct model stays`, and keeps the last correct model. For the product, `absoluteSources: true` makes each source an absolute path. Nothing outside the terminal gets the problems.
- `Problem` of `core` has `severity` (`error` or `warning`), `message`, `path` (in the model data), and `source` (the file).
- `readModelFolder` (`host-nodejs/src/read-model-folder.ts`) gives `problems`, `data` (the raw data), `definitionFiles`, and `texts`. The V8 message of `JSON.parse` has a position only for some faults (`Unexpected token 'x', ..."` has none).
- The page reads parts with `usePart`. The bottom of the page is `WishDock` (`aside` `Wishes`), only when the port reads the part `agent`.
- `ui` has `Tabs`, which renders only the panel of the selected tab, and no table.

## Goals / Non-Goals

Goals: the design points of the marker issue that #1636 lists, with acceptance criteria 1 to 14 of #1636.

Non-goals: the other sources; a click on a row; filters and sort; the asset files and the byte files of the model folder (D11); the model files of the workbench itself; a start with a product model that is not correct.

## Decisions

### D1: The list is a part of the workbench hub

The list is the part `problems` of the model subsystem `problems` of `core`. Reason: the page reads each other state of the workbench through the link, a reload gets the part in the `welcome` message, and the agent can read the part later with no new channel. A value outside the record needs a second channel to the page (an HTTP route and a push), which the link already is. Rejected: a Vite route with a poll, and the custom events of the Vite WebSocket.

The cost is the rewind: the hub applies the old `problems/set` inputs again. D3 corrects it.

### D2: One key for each source

The part maps a key to a list. `set(key, problems)` replaces one key. A source owns its keys: `model` in this change; for example `scripts` (#1637), `views` (#1638), `check` (#1642). Reason: each source knows only its own problems, and a repair of one source must not clear the rows of another source.

### D3: The problem list writes its lists again after a rewind

`attachProblemList` keeps the current list of each key in the process. After each applied `hub/rewind`, it sends `problems/set` for each key whose value in the part differs, synchronously in the listener, so the inputs come before each other input of the list. At `started` it does the same, for a `set` that the hub refused with `not-running`. This is the rule of the agent subsystem and of the package storage ("reports its last state again"). The store writes the rewound model to the files; the next read of the storage gives the new rows.

When the hub refuses a `set` with `invalid`, the problem list calls `onRefused` and sends `set(key, [{ source, severity: 'message', message: 'The problems of <key> cannot be shown.' }])` one time. When the hub refuses that `set` also, the list keeps the value and sends no more input.

### D4: Only the problem list writes the part

The input port of the list has the ID `problems-reporter`. The subsystem refuses `problems/set` from each other source (the rule of `tasks/restore`), and `startConstruct` adds `problems/set` to `refusedInputs` of the link. The agent counts only the inputs of its wish, and `problems/` is not a type of a later change (`agent/README.md`), so the inputs change no undo.

### D5: The storage gives rows, not lines

`ModelFolderStorageOptions.onProblems` gets the full list of `ProductProblem` rows of the folder after each read that ends. The rows come from the same problems as the lines, so the lines do not change. The rows:

| Read                                  | Rows                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------- |
| A file is not JSON, or is missing     | one error for each file, and the message row                            |
| The check of the model fails          | one row for each problem, and the message row                           |
| The store refuses the `replace-model` | one error for each problem of the refusal, and the message row          |
| The model is correct                  | one warning for each warning of the check, also when no line is printed |
| A read that a write job overlapped    | no call                                                                 |

The message row is `The last correct model stays.`, and `The last correct model stays. Saves wait until <file> is fixed.` while `editStopped` is true. The storage calls `onProblems` only when the rows differ from the last call (compare with `isEqual` of `core`). The file of a row is relative to the model folder with `/` (`withSource` with relative names, not `toAbsoluteSources`). A message that the read makes with a path (`the file cannot be read (...)`, `the model folder ... does not exist`) has a second text for the row with the error code only: `the file cannot be read (EACCES)` and `the model folder does not exist`. Each other message of a model file holds no path. A problem whose source is the model folder gives a row with no file.

The writer of the storage keeps `rewoundFrom` for each `applied` event. It requests a write job only when `hub.read()[storeId]` or `hub.read()[byteIndex]` is not the same object as at its last `applied` event, as `code-storage.ts` does. Thus an input of an other subsystem, for example `problems/set`, starts no write job.

### D6: The line and the column come from `jsonc-parser`

`readJson` runs `parse` of `jsonc-parser` (`disallowComments: true`, `allowTrailingComma: false`) on a text that `JSON.parse` refuses, and takes the offset of the first error. A problem of the check gets the offset of `findNodeAtLocation(parseTree(text), path)`, with the last name of the path removed until a node is found. `entities` and `assets` paths are in `state.json`; `['definitions', k, ...rest]` is `rest` in `definitionFiles[k]`. The offset becomes a line and a column from 1. Reason: the V8 message has no position for most faults, and a hand parser is more code to test. `jsonc-parser` 3.3.1 is MIT, has no dependencies, and its named exports load in Node.js 26 (checked on 2026-12-08). When `JSON.parse` refuses a text that `jsonc-parser` accepts, the row has no line.

### D7: The thing comes from the raw data

`modelProblemThing(data, path)` of `core` reads the IDs from the raw data of the read at the indexes of the path. The model is not correct, so the part `product` cannot give them. Labels: `Entity <first 10 characters of the ID>`, then ` · <label of the component type>`, then ` · <label of the field>`; `Asset <short ID>` in the same form; a component type is its label, then ` · <label of the field>`. A missing label gives the short ID. A path that names no ID gives no thing.

### D8: The panel is a tab of the dock

The dock below the main area gets the tab list `Dock`: `Wishes` and `Problems`. The tab `Problems` shows the two count badges after its label, so the count is always visible. Both panels stay mounted (the prompt box keeps its text). The selected tab is state of the page, and the first tab is selected at the load. Rejected: a count in the app bar (a second place to look), and a collapsible panel (one more control with no need now).

### D9: The interface for the next changes

- A source in the workbench process calls `construct.problems.set(key, rows)` (#1637, #1642).
- A source on the page adds its rows in `joinProblems(part, pageLists)` of `src/tools/problem-sources.ts` (#1638, #1639). The same function is the place to remove a row that two sources give (#1637, #1642).
- A row has the IDs of its thing, for the selection (#1640) and the filter `Selected entity only` (#1641).
- `ProblemsPanel` gets the joined list and orders it with `orderProblems`. #1641 replaces the order and adds the filter bar above the table. `Table` gets the props for a sort header (#1641) and for a selected row (#1640) in those changes.

### D10: The limits

The panel shows 100 rows. The part holds at most 100 keys and 500 problems for each key; `set` keeps 499 and adds one `message` row. A message has at most 2000 characters; `set` cuts a longer one and adds `…`.

### D11: The asset files stay out

The warning `no asset has this file` and the problems of the byte files and of the asset saves are lines of one event, not a present state. They stay in the terminal. See "Follow-up".

## Interfaces

### `core` (`src/problems.ts`, new; `src/model.ts`)

```ts
// model.ts: Problem gets two optional members. formatProblem does not use them.
export interface Problem {
  severity: 'error' | 'warning'
  message: string
  path: (string | number)[]
  source?: string
  /** From 1. */
  line?: number
  /** From 1. Only with `line`. */
  column?: number
}

export const PROBLEMS_ID = 'problems'
export const PROBLEMS_REPORTER_ID = 'problems-reporter'
export type ProblemSeverity = 'error' | 'warning' | 'message'
export type ProblemSource = 'model' | 'script' | 'view' | 'run' | 'task'
export type ProblemThing =
  | { kind: 'entity'; entity: Id; label: string }
  | { kind: 'component'; entity: Id; component: Id; componentType?: Id; label: string }
  | { kind: 'field'; entity: Id; component: Id; componentType?: Id; field: Id; label: string }
  | { kind: 'component-type'; componentType: Id; field?: Id; label: string }
  | { kind: 'asset'; asset: Id; component?: Id; componentType?: Id; field?: Id; label: string }
  | { kind: 'script'; script: string; componentType?: Id; label: string }
  | { kind: 'view'; view: string; componentType?: Id; label: string }

export interface ProductProblem {
  severity: ProblemSeverity
  message: string
  source: ProblemSource
  /** Relative to the folder of the source, with `/`. */
  file?: string
  line?: number
  column?: number
  thing?: ProblemThing
}

export type ProblemsPart = Readonly<Record<string, readonly ProductProblem[]>>
export interface SetProblemsPayload {
  key: string
  problems: readonly ProductProblem[]
}
export const PROBLEM_LIMITS: { keys: 100; problems: 500; message: 2000; key: 200; file: 500; label: 300; id: 200 }
export const problemsInputs: { set(payload: SetProblemsPayload): Input }
/** `sources` default `[PROBLEMS_REPORTER_ID]`. */
export const createProblems: (options?: { sources?: readonly string[] }) => ModelSubsystem<ProblemsPart>

export interface ProblemList {
  /** Replaces the problems of `key`. An empty list removes the key. Resolves after the hub applied or refused it. */
  set(key: string, problems: readonly ProductProblem[]): Promise<void>
  current(): ProblemsPart
  close(): void
}
export const attachProblemList: (
  hub: Hub,
  options?: { onRefused?: (key: string, problems: readonly InputProblem[]) => void },
) => ProblemList

export const modelProblemThing: (data: unknown, path: readonly (string | number)[]) => ProblemThing | undefined
```

### `host-nodejs`

```ts
// model-folder-storage.ts
export interface ModelFolderStorageOptions {
  // ...each option that exists
  /** Each change of the problems of the model files, as rows of the source `model`. */
  onProblems?: (problems: readonly ProductProblem[]) => void
}
// read-model-folder.ts: parse failures get line and column; a new export
export const locateProblems: (
  problems: Problem[],
  result: Pick<ModelFolderResult, 'texts' | 'definitionFiles'>,
) => Problem[]
// model-problems.ts (new)
export const modelProblemRows: (input: {
  problems: readonly Problem[]
  data: unknown
  stays: boolean
  waitFile?: string
}) => ProductProblem[]
// start-construct.ts
export interface ConstructOptions {
  /** Mounts the subsystem `problems`, attaches the problem list, and reports the problems of the product. */
  problems?: boolean
}
export interface Construct {
  /** Present with the option `problems`. */
  readonly problems?: ProblemList
}
```

### `ui`

```ts
export interface TableColumn {
  id: string
  header: string
  /** A CSS length, for example `7rem`. No value: the column takes the rest. */
  width?: string
}
export interface TableRow {
  key: string
  cells: Readonly<Record<string, ReactNode>>
}
export interface TableProps {
  label: string
  columns: readonly TableColumn[]
  rows: readonly TableRow[]
  /** Shows in place of the table when `rows` is empty. */
  empty: ReactNode
}
export const Table: (props: TableProps) => ReactElement

export interface TabItem {
  id: string
  label: string
  disabled?: boolean
  /** Shows after the label, inside the tab. Its text is a part of the name of the tab. */
  after?: ReactNode
}
export interface TabsProps {
  label: string
  items: readonly TabItem[]
  selected: string
  onSelect: (id: string) => void
  /** The panel of the selected tab. Not used with `panels`. */
  children?: ReactNode
  /** One panel for each item. Each stays mounted; each panel of a tab that is not selected is hidden. */
  panels?: Readonly<Record<string, ReactNode>>
}
```

### `workbench-app`

```ts
// src/tools/problem-sources.ts
export const joinProblems: (
  part: ProblemsPart | undefined,
  pageLists: readonly (readonly ProductProblem[])[],
) => ProductProblem[]
export const useProblems: (port: PagePort) => readonly ProductProblem[]
// src/components/problem-order.ts
export const orderProblems: (problems: readonly ProductProblem[]) => ProductProblem[]
export const countProblems: (problems: readonly ProductProblem[]) => { errors: number; warnings: number }
// src/components/ProblemsPanel.tsx
export interface ProblemsPanelProps {
  problems: readonly ProductProblem[]
  /** Default 100. */
  limit?: number
}
// src/components/ProblemCounts.tsx
export interface ProblemCountsProps {
  errors: number
  warnings: number
}
// src/components/Dock.tsx
export interface DockTab {
  id: string
  label: string
  after?: ReactNode
  panel: ReactNode
}
export interface DockProps {
  tabs: readonly DockTab[]
  selected: string
  onSelect: (id: string) => void
}
```

`joinProblems` takes the keys of the part in code-point order, then the page lists. This change has no page list.

## Data model

New types: `ProductProblem`, `ProblemThing`, `ProblemsPart`. Changed: `Problem` (`line`, `column`).

```mermaid
classDiagram
  class ProblemsPart {
    key → ProductProblem[]
  }
  class ProductProblem {
    severity
    message
    source
    file?
    line?
    column?
  }
  class ProblemThing {
    kind
    IDs of the kind
    label
  }
  class Problem {
    severity
    message
    path
    source?
    line?
    column?
  }
  ProblemsPart "1" --> "*" ProductProblem
  ProductProblem "1" --> "0..1" ProblemThing
  Problem ..> ProductProblem : modelProblemRows
```

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant S as Storage of the product
  participant L as Problem list
  participant H as Workbench hub
  participant P as Page
  D->>S: saves state.json that is not JSON
  S->>S: read, terminal lines as before
  S->>L: onProblems(rows)
  L->>H: problems/set {key: model, problems}
  H-->>P: applied (link)
  P->>P: tab count and table
  Note over H,L: an undo sends hub/rewind
  H-->>L: applied hub/rewind
  L->>H: problems/set for each key that differs (same turn)
  P->>H: problems/set (refused, not-permitted)
```

## Failure modes

| Failure                                    | Behavior                                                                                                                                  | Recovery                                            |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `set` before `hub.start()` (`not-running`) | The list keeps the value                                                                                                                  | The reconcile at `started` sends it                 |
| The hub refuses a `set` (`invalid`)        | `onRefused` gets the problems; the start script prints one line; the list replaces the rows of the key with the message row               | The next `set` of the key                           |
| Two `set` of one key in flight             | The hub applies them in the order of the calls                                                                                            | The last call wins                                  |
| A rewind                                   | The part has old values for one turn                                                                                                      | D3 sends the current values in the same turn        |
| A `problems/set` is applied                | The writer of the storage gets an `applied` event; its store part and its byte index part are the same objects, so it starts no write job | Idempotent: `set` with the same value sends nothing |

## Examples

The terminal does not change. A session after the change, with the product folder `/tmp/game/model`:

```
wishem: problem in /tmp/game/model/state.json: the text is not valid JSON
wishem: product: the last correct model stays
```

The part after that save (the payload of the `problems/set` input, source `problems-reporter`):

```json
{
  "model": [
    {
      "severity": "error",
      "message": "the text is not valid JSON",
      "source": "model",
      "file": "state.json",
      "line": 14,
      "column": 5
    },
    { "severity": "message", "message": "The last correct model stays.", "source": "model" }
  ]
}
```

An error case: a client of the link sends `{ "type": "problems/set", "payload": { "key": "model", "problems": [] } }` and gets `{ "ok": false, "reason": "not-permitted" }`.

## UI

The option: D8. The tokens and the components of the catalog; no new token.

```
┌─ Dock ────────────────────────────────────────────────────────────────────────┐
│  Wishes   Problems [1 ERROR] [0 WARNINGS]                                      │
│           ════════                                                              │
│  100 of 130 problems shown.                       (only above the limit)        │
│  SEVERITY  MESSAGE                                  FILE                  LINE   THING                     │
│  [ERROR]   the text is not valid JSON               state.json            14:5                             │
│  [ERROR]   The value of the field is not a number   state.json            22:18  Entity e_1a2b3c4d · Health · Max │
│  [MESSAGE] The last correct model stays.                                                                   │
└───────────────────────────────────────────────────────────────────────────────┘
```

- `Dock` (new, `workbench-app`): `border-t border-line bg-surface`, maximum height `--dock-max-height`, the tab list at the top with `px-4`, the panel below it with `pt-2 pb-3`, `min-h-0 flex-1`. `WishDock` loses its own top border, its surface, and its label `Wishes` (the tab names it); it keeps `aria-label='Wishes'`, the button `Undo last wish`, and each other part.
- `ProblemCounts` (new): two `Badge`s: `<n> error(s)` (`danger`, or `neutral` at 0) and `<n> warning(s)` (`warning`, or `neutral` at 0).
- `ProblemsPanel` (new): the limit line (`text-small text-fg-muted`), then `Table` with the name `Problems`. Columns: `Severity` (7rem, a `Badge`: `danger`, `warning`, `info`), `Message` (the rest, `break-words`), `File` (12rem, `font-mono`, `break-all`), `Line` (7rem, `font-mono`), `Thing` (14rem). The table has the minimum width 56rem. No row: `No problems.` (`text-ui text-fg-muted`).
- `Table` (new, `ui`): a `div role='region'` with the name, `tabIndex={0}`, `overflow-x-auto`, focus ring of a text control; `table-fixed w-full min-w-[40rem]`; `<colgroup>` with the widths; header cells `text-left font-mono text-label font-medium uppercase text-fg-muted`, `border-b border-line`, `py-1.5 pr-3`; cells `align-top text-ui text-fg`, `border-b border-line`, `py-1.5 pr-3`.
- `Tabs`: `after` in the tab button, `inline-flex flex-wrap items-center gap-1.5`; with `panels`, one `tabpanel` for each item with `hidden` when not selected, and `aria-controls` on each tab.
- States in the style guide: the table (default, empty, long text, narrow at 320 px); the tabs (content after a label); the panel (none, each severity, a long message, no line and no thing, more than the limit); the dock (the tab `Problems` selected with rows, and narrow at 320 px).
- Narrow: the table region scrolls across below 56rem; the tab wraps its badges below its label; the dock keeps its maximum height.
- Keyboard: Tab reaches the selected tab; Left and Right select the other tab; Tab then reaches the table region, where the arrow keys scroll. The rows take no focus in this change (#1640). No live region: the counts are in the name of the tab.
- Light and dark: each specimen in both themes.

## Package Impact

| Package                              | Published | Bump  | Why                                                                                   |
| ------------------------------------ | --------- | ----- | ------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`            | private   | minor | `ProductProblem`, the subsystem `problems`, the problem list, `Problem.line`/`column` |
| `@thrashplay/wishem-host-nodejs`     | private   | minor | `onProblems`, the line and the column, the option `problems`, `jsonc-parser`          |
| `@thrashplay/wishem-ui`              | private   | minor | `Table`; `Tabs` with `after` and `panels`                                             |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the dock, the panel, `problems: true` in `startWorkbench`, the style guide            |
| `@thrashplay/wishem`                 | private   | patch | `wishem workbench` serves the problems panel                                          |
| `@thrashplay/wishem-three-renderers` | private   | patch | depends on workbench-app                                                              |
| `@thrashplay/wishem-docs-check`      | private   | patch | depends on workbench-app                                                              |
| Each dependent that the gate finds   | private   | patch | a dependency bump                                                                     |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- A test of a rewind uses a history in which each restored list differs from the current list (D3).
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- No absolute path in a row: each test of a row checks that no text of the row holds the temporary folder.

## The test guide

Each step is an automated test. The results are the results after the change. The terminal lines in step 2 are the lines of `main` (the specification `wishem/host-nodejs/model-folder`, "Each line about the product model names the product").

1. The list and the rewind.
2. The model source in a real construct.
3. The panel in the browser.
4. A workbench with no product.
5. The style guide.

### Step 1: the list and the rewind

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-core exec vitest run src/problems.hub.test.ts`. A real hub with a store and `problems`. `set('model', [A])`, `set('model', [])`, then `hub/rewind` to the seq of the applied `set('model', [A])`: after the rewind and the inputs of the same turn, the part is `{}`, and the record ends with `hub/rewind`, `problems/set`. A `problems/set` with the source `page-1` is refused with the message of the specification. 620 problems give 500 with the last text `121 more problems are not listed.`

### Step 2: the model source in a real construct

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/start-construct.problems.test.ts` (new). `startConstruct` with a temporary product folder (two component types, two entities) and `problems: true`, port 0. Each save waits for the part with a limit of 5 s (expected 0.5 s); timeout 60 s.

- Save `state.json` with no comma between the two entities: the part `model` has the error `state.json` with the line of the second entity, and the message `The last correct model stays.` The terminal lines are `wishem: problem in <folder>/state.json: the text is not valid JSON` (any text after it) and `wishem: product: the last correct model stays`.
- Save `"ten"` in the `number` field `Max` of `Health`: an error with the thing of the kind `field` and its label.
- Save `definitions/coin.json` with the field type `money`: an error with that file, the line, and the thing of the kind `component-type`.
- Save a correct folder with a second definition file with the label `Health`: one `warning`.
- Save the correct fixture again: the part is `{}`.
- A link client sends `problems/set`: `not-permitted`.
- Save a `state.json` of the workbench model folder that is not JSON: the part does not change.
- No text of the part holds the temporary folder.

### Step 3: the panel in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=problems` (new file `tests/problems.guide.spec.ts`, mode `--problems` of `scripts/e2e-server.ts`, the fixture `tests/fixtures/problems/model`). Each save waits 5 s for the panel (expected 1 s); timeout 60 s.

The badges show their text in capital letters. The tests match the DOM text, for example `0 errors`.

1. The tab `Problems` shows `0 errors` and `0 warnings`. Tab to the tab list, Right: the panel shows `No problems.`
2. Type `draft` in the wish box, select `Problems`, select `Wishes`: the prompt box holds `draft`.
3. Save `state.json` that is not JSON: a row `Error`, `state.json`, the line, and a row `Message` `The last correct model stays.`; the tab shows `1 error`.
4. Reload: the same rows.
5. Save `"ten"` in `Max`: a row with the thing `Entity e_… · Health · Max`.
6. Save `definitions/coin.json` with the type `money`: a row with that file and the component type `Coin`.
7. Save the correct files with a second label `Health`: one row `Warning`, `0 errors`, `1 warning`.
8. Save the correct fixture: `No problems.`, `0 errors`, `0 warnings`.
9. No text of the panel holds the folder of the fixture.

### Step 4: a workbench with no product

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=workbench --grep "No problems"`: the tab `Problems` shows `0 errors`, and its panel shows `No problems.`

### Step 5: the style guide

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=style-guide --grep "tables|problems|tabs|wish-box"`: the screenshots of the groups `tables`, `problems`, `tabs`, and `wish-box` match, in light and dark, and axe finds no violation.

## Risks / Trade-offs

- [The record holds one input for each change of the problems] → An input only when the rows change (D5 and `set`); a save gives at most one.
- [A rewind shows old rows for one turn] → D3 sends the current values in the same turn; the page draws once for each message.
- [`WishDock` loses its border and label] → The screenshots of the group `wish-box` change in Task 4; the tests that find `Wishes` by its region still pass.
- [The file of a row of a later source is relative to a different folder] → The source names the folder: `model` is the product model folder. #1640 maps the pair to a place.

## Migration Plan

No migration. The workbench keeps no record across a start, so each start begins with the part `{}`.

## Follow-up

- The asset files and the byte files of the model folder as a source of the panel (D11): the warning `no asset has this file`, a hash with no bytes, and a refused save of an asset file. Milestone `[WSH] Manual game creation R1`, type `Feature`.
