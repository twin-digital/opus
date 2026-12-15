# Design

## Context

See proposal.md, "Why". Apply this change after #1636 merges. The contract of #1636 is: `ProductProblem` and `ProblemThing` of `core`, the part `problems`, `Construct.problems`, `useProblems` and `joinProblems`, `orderProblems`, `ProblemsPanel`, the dock, and `Table` of `ui` (D9 of #1636: "`Table` gets the props for a selected row (#1640)"). The rows of #1637, #1638, and #1639 are inputs of D3; this change does not need them. design-record.md names the files that the open changes also edit.

The current state of `workbench-app`:

- `Page` keeps `open` (the component type panel: `target`, `type`, `component`) and `selection` (reported by `ProductTool`). The component type panel shows in place of the product panel, which stays mounted and hidden.
- `ProductTool` keeps `selected` (an entity ID) and `source` (`product` or `workbench`). `EntityInspector` has `data-type-button=<component ID>` on the label of each component; a field row has no data attribute.
- `AssetList` shows the last `LIST_LIMIT` assets until the person asks for all.
- `ComponentTypeTool` focuses the heading of the panel at its mount. The tab `Code` of `ComponentTypePanel` shows only `scripts/<s>.ts` in a `<pre>`, from the part `product-code`. That part maps `scripts/<file>` and `views/<file>` to the text of each code file, also a file with a syntax error.
- A file of a row is relative to the folder of its source: `model` to the model folder; `script`, `run`, and `task` to the scripts folder; `view` to the views folder.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 11 of #1640, with the changes of D4, D5, and D6.

Non-goals: an edit of the code (change 4 of #1613); a list of all component types (change 2 of #1613); a link to a text editor of the computer; the rows of the workbench project (#1671); the filters (#1641).

## Decisions

### D1: The table has selectable rows

`Table` of `ui` gets the optional prop `selection`. With it, the `table` has `role='grid'` and `aria-readonly='true'`, and each row has `aria-selected` (`true` for the selected key, else `false`). The rows use a roving focus: one row has `tabIndex` 0 (the focused row, else the selected row, else the first row), each other row has `tabIndex` -1, and the region has no `tabIndex`. Up and Down move the focus one row, Home and End to the first and the last row; the move does not select. Enter, Space, and a click call `onActivate(key)`. A click on a text selection of a cell (a drag) does not activate. Left and Right scroll the region by 40 pixels. Styles: the selected row `bg-ground` with `border-s-2 border-accent` on its first cell (other rows `border-transparent`); the focused row `outline-2 -outline-offset-2 outline-accent` on `focus-visible`. With no `selection`, the table is the table of #1636 with no change. Rejected options: design-record.md.

### D2: One list for the page

`Page` computes the joined list one time (`useProblems`, with the page lists and `withRunFailure` of #1638 and #1639 when they merged) and gives it to the dock (the panel and the count), to `ProductTool`, and to `ComponentTypeTool`. Reason: the marks (D9) and the panel show the same rows.

### D3: The place of a row

`problemPlace(problem, { product, code })` (`src/components/problem-place.ts`) gives one `PlaceResult`. `product` is the part `product`; `code` is the part `product-code`. The rules, in this order:

1. The code path: source `script`, `run`, or `task` gives `scripts/<file>`; source `view` gives `views/<file>`; else none. When the problem has a line and the code path is in `code`, the place is the code (rule 6) with the line. Reason: a fault of a run has the thing of its component, but its line is in the script. When that code place is `none` or `gone`, go on with rule 2.
2. A thing with `entity` (`entity`, `component`, `field`): the entity place with `component` and `field`. The entity must be in `product.entities`, else `gone`.
3. `asset`: the asset place; the asset must be in `product.assets`, else `gone`.
4. `component-type`: the type place with no file; the definition must be in `product.definitions`, else `gone`.
5. `script` and `view`: the code place of `scripts/<script>.ts` or of `views/<view>`.
6. No thing, with a code path: the code place of that path. The code place needs the component type: `componentType` of the thing, else the sidecar. The sidecar of `scripts/<s>.<ext>` is `scripts/<s>.script.json`; of `views/<v>.<ext>` is `views/<v>.view.json`; a sidecar is its own sidecar. Its `componentType` comes from `JSON.parse` of its text in `code`. No component type gives `none`. A component type that is not in `product.definitions` gives `gone`. A code path that is not in `code` gives `gone`.
7. Each other row: `none`.

`gone` holds the text `<label> is not on the page now.`, with the label of the thing, else the file. `problemKey(problem)` is `JSON.stringify` of the severity, the source, the file, the line, the column, the message, and the thing, in that order.

### D4: The selection of the panel

`ProblemsPanel` keeps the selected key (state of the page). `onActivate(key)` selects the row and calls `onGoTo(problem)` of the page. The focus stays on the row. Below the table, the selection line shows for a selected row: a text in a `role='status'` element, and the button `Copy location` when the row has a file. The text:

| Result of `onGoTo`         | Text                                     |
| -------------------------- | ---------------------------------------- |
| An entity place            | `Shown in the product panel: <label>`    |
| An asset place             | `Shown in the assets: <label>`           |
| A type place or code place | `Shown in the component type: <label>`   |
| `gone`                     | its text                                 |
| `none`                     | `This problem has no place on the page.` |

`<label>` is the label of the thing, else the file with the line (`state.json:3`). When the selected row leaves the list, the selection and the line leave. A new list keeps the selection when the key is in it. The page does not fail for each value of the thing: `problemPlace` reads only the parts.

### D5: Copy location

`Copy location` writes `<file>:<line>`, or `<file>` with no line, with `navigator.clipboard.writeText`. Success: the status text `Copied <text>.`; failure: `The location cannot be copied.`. The text holds no absolute path (the file of a row is relative, D5 of #1636).

### D6: The mark of a go-to

A go-to marks its target until the next go-to, a change of the selected entity, a close of the component type panel, or a change of the select Model. Reason: design-record.md. The mark of a component or a field: `data-problem-mark` and `outline-2 outline-offset-2` in the role of the severity (`outline-danger-text`, `outline-warning-text`, `outline-info-text`). The mark of a line: D8. The target scrolls into view with `scrollIntoView({ block: 'nearest' })` after the layout.

### D7: The go-to in the product panel

`Page.goTo(problem)` runs `problemPlace`. For an entity place or an asset place, it closes the component type panel with no focus move, and sets `reveal` (`{ n, place, severity }`, `n` grows by one at each go-to). `ProductTool` reads `reveal` at each new `n`: it sets the select Model to `Product`, selects the entity, and gives the target to `ProductPanel`. `EntityInspector` gets `data-component=<ID>` on each component section and `data-field=<component ID>:<field ID>` on each field row. `AssetList` gets `revealed?: { asset; n }`: when the asset is not shown, the list shows all, then scrolls to the item (`data-asset=<ID>`) and marks it.

### D8: The go-to in the component type panel

#1649 gives `OpenType` the field `origin` (`'component' | 'new'`) and an optional `component`. This change adds the origin `problem`. For a type place or a code place, `Page` sets `open` to `{ target: 'product', type, origin: 'problem' }` and `reveal`. A close of a panel with the origin `problem` moves the focus to the entity list. With `reveal`, `ComponentTypeTool` does not focus its heading. For a code place it selects the tab `Code`, the file, and the line.

The tab `Code` shows the files of the type, from `codeFiles(code, componentType)`: `scripts/<s>.ts`, `scripts/<s>.script.json`, then for each view sidecar of the type in code-point order the view file `views/<v>.tsx` and `views/<v>.view.json`. A file that is not in `code` is left out. With two or more files, a `Select` `File` above the code selects the file; the first file is selected at the open. The code shows one line for each line of the text, with the line number in a column that is `aria-hidden` and `select-none`. The marked line is a `<mark>` element with `bg-surface` and `border-s-2` in the role of the severity, and the text below the code `Line <n>: <message>` (`text-small`). A line after the end of the text gives no mark and the text `Line <n> is not in the file now.` The code region scrolls the marked line into view with `block: 'center'`. A new text of the file keeps the mark at the same line number.

### D9: The marks of a thing with a problem

`problemMarks(problems, { product, code })` gives the highest severity (`error`, then `warning`; a `message` gives no mark) for each entity and for each component type. An entity counts each row whose thing has its `entity`. A component type counts each row whose place (D3) is a code place of the type. `EntityListItem.problem?: 'error' | 'warning'` shows the badge `Error` (`danger`) or `Warning` (`warning`) after the name, before `Script error`. The tab `Code` gets the same badge in `after` (#1636 `TabItem.after`). The mark leaves when the rows leave.

### D10: The test product

`Workbench` (`scripts/start.ts`) gets `problems?: ProblemList`, the list of the construct. The mode `--problem-selection` of `scripts/e2e-server.ts` copies the sample product (model, scripts, React views), as `--type-panel` does, to `.e2e-problem-selection-{model,product,scripts,views}-<id>/`, adds the definition and the asset of `tests/fixtures/problem-selection/additions.json`, and calls `workbench.problems.set('fixture', <rows of tests/fixtures/problem-selection/problems.json>)`. The rows use the IDs of `sample-product/src/ids.ts`. `additions.json` also adds the entity `e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`, and the row of a removed entity holds it, with the label `Entity e_1a2b3c4d`. The server removes the folders when it stops.

## Interfaces

### `ui`

```ts
export interface TableSelection {
  /** The key of the selected row. */
  selected?: string
  /** A click, Enter, or Space on a row. */
  onActivate: (key: string) => void
}
export interface TableProps {
  // ...each prop of #1636
  /** With a value, the rows are selectable (D1). */
  selection?: TableSelection
}
```

### `workbench-app`

```ts
// src/components/problem-place.ts (new)
export type ProblemPlace =
  | { kind: 'entity'; entity: Id; component?: Id; field?: Id }
  | { kind: 'asset'; asset: Id }
  | { kind: 'type'; componentType: Id }
  | { kind: 'code'; componentType: Id; file: string; line?: number }
export type PlaceResult = { found: true; place: ProblemPlace; label: string } | { found: false; text: string }
export interface PlaceParts {
  product: Model | undefined
  code: CodePart | undefined
}
export const problemPlace: (problem: ProductProblem, parts: PlaceParts) => PlaceResult
export const problemKey: (problem: ProductProblem) => string
export const codeFiles: (code: CodePart, componentType: Id) => string[]
export type MarkSeverity = 'error' | 'warning'
export const problemMarks: (
  problems: readonly ProductProblem[],
  parts: PlaceParts,
) => { entities: ReadonlyMap<Id, MarkSeverity>; types: ReadonlyMap<Id, MarkSeverity> }

// src/components/reveal.ts (new)
export interface Reveal {
  n: number
  place: ProblemPlace
  severity: ProblemSeverity
  message: string
}

// src/components/ProblemsPanel.tsx
export interface ProblemsPanelProps {
  // ...each prop of #1636
  /** With a value, the rows are selectable (D4). */
  onGoTo?: (problem: ProductProblem) => PlaceResult
  /** For the style guide and the tests. */
  initialSelected?: string
}

// src/components/EntityList.tsx
export interface EntityListItem {
  // ...each member that exists
  problem?: MarkSeverity
}

// src/components/AssetList.tsx
export interface AssetListProps {
  // ...each prop that exists
  revealed?: { asset: Id; n: number; severity: ProblemSeverity }
}

// src/components/ComponentTypePanel.tsx
export interface ComponentTypePanelProps {
  // ...each prop that exists
  /** The code files of the type, path to text (D8). */
  files: readonly { path: string; text: string }[]
  file: string | undefined
  onFile: (path: string) => void
  markedLine?: { line: number; severity: ProblemSeverity; message: string }
  codeMark?: MarkSeverity
}

// src/tools/ProductTool.tsx, src/tools/ComponentTypeTool.tsx: each gets `problems` and `reveal?: Reveal`
// src/Page.tsx: OpenType.origin of #1649 gets the value 'problem' (D8)

// scripts/start.ts
export interface Workbench {
  // ...each member that exists
  readonly problems?: ProblemList
}
```

`ComponentTypePanelProps.info.code` stays for the status; the tab `Code` reads `files`.

## Data model

New types of the page only: `ProblemPlace`, `PlaceResult`, `Reveal`. No new part or input.

```mermaid
classDiagram
  class ProductProblem
  class PlaceResult {
    found
    place?
    label or text
  }
  class ProblemPlace {
    kind entity, asset, type, code
    IDs
    file?
    line?
  }
  class Reveal {
    n
    place
    severity
  }
  ProductProblem ..> PlaceResult : problemPlace
  PlaceResult --> ProblemPlace
  Reveal --> ProblemPlace
```

## The flow

```mermaid
sequenceDiagram
  participant P as Person
  participant T as ProblemsPanel
  participant G as Page
  participant C as ComponentTypeTool
  P->>T: Enter on the row of Count.ts:3
  T->>G: onGoTo(problem)
  G->>G: problemPlace (code, Counter, scripts/Count.ts, 3)
  G->>C: open Counter, reveal n=4
  C->>C: tab Code, file scripts/Count.ts, mark line 3
  G-->>T: found, label Script Count · Counter
  T->>T: status "Shown in the component type: Script Count · Counter"
  Note over P,T: the focus stays on the row
  P->>T: Enter on a row of a removed entity
  T->>G: onGoTo
  G-->>T: not found, "Entity e_1a2b3c4d is not on the page now."
```

## Failure modes

| Failure                                | Behavior                                     | Recovery                   |
| -------------------------------------- | -------------------------------------------- | -------------------------- |
| The thing is not in the parts now      | The text of `gone`; no other change          | Select the row again later |
| A sidecar that is not JSON (D3 rule 6) | `none` or the sidecar itself with its line   | The next text of the part  |
| The line is after the end of the file  | No mark; the text of D8                      | The next row or a new text |
| The clipboard refuses                  | `The location cannot be copied.`             | Copy the cells by hand     |
| The selected row leaves the list       | The selection and its line leave             | None needed                |
| The list changes during a go-to        | The go-to uses the row that the person chose | None needed                |

A go-to changes no part and sends no input, so it is idempotent.

## Examples

A row of the run (#1639) and its result:

```json
{
  "severity": "error",
  "message": "Count failed in tick: boom",
  "source": "run",
  "file": "Count.ts",
  "line": 3,
  "thing": {
    "kind": "component",
    "entity": "e_1a2b3c4d-…",
    "component": "c_8e2a…",
    "componentType": "ct_6af3…",
    "label": "Entity e_1a2b3c4d · Counter"
  }
}
```

`problemPlace` gives `{ found: true, place: { kind: 'code', componentType: 'ct_6af3…', file: 'scripts/Count.ts', line: 3 }, label: 'Entity e_1a2b3c4d · Counter' }`. The panel line: `Shown in the component type: Entity e_1a2b3c4d · Counter`.

An error case: the row `state.json`, line 3, no thing. The line: `This problem has no place on the page.` and `Copy location`; the clipboard gets `state.json:3`.

## UI

The option: D1, D6, D8, D9; reasons in design-record.md. No new token.

```
┌─ Dock ─────────────────────────────────────────────────────────────────────────┐
│  Wishes   Problems [2 ERRORS] [1 WARNING]                                      │
│  SEVERITY  MESSAGE                        FILE        LINE  THING              │
│▌ [ERROR]   Count failed in tick: boom     Count.ts    3     Entity e_1a… · Cou │  ← selected
│  [ERROR]   the text is not valid JSON     state.json  3:12                     │
│  Shown in the component type: Entity e_1a2b3c4d · Counter                      │
└────────────────────────────────────────────────────────────────────────────────┘
┌─ Component type Counter ── Wish | Code [ERROR] ────────────────────────────────┐
│  File [scripts/Count.ts ▾]                                                     │
│   1  export default {                                                          │
│   2    tick() {                                                                │
│▌  3      throw new Error('boom')                                  (mark)       │
│  Line 3: Count failed in tick: boom                                            │
└────────────────────────────────────────────────────────────────────────────────┘
```

- States in the style guide: group `tables`: "Table, selectable" (a selected row, and a row with the focus ring). Group `problems`: "Problems, selected row with a place", "Problems, selected row with no place" (with `Copy location`), "Problems, thing not on the page". Group `type-panel`: "Code, marked line" (each severity), "Code, line not in the file", "Code, files of a type" (the select). Group `product`: "Entity list, problem marks" (`Error`, `Warning`, and `Error` with `Script error`) and "Inspector, marked field". Light and dark.
- Narrow (320 pixels): the selection line wraps; the button goes below the text. The code region scrolls across; the line numbers scroll with the code.
- Keyboard: Tab reaches the focused row; Up, Down, Home, End move; Enter or Space goes; Tab moves to `Copy location`, then out of the panel. In the tab `Code`: the tab, then `File`, then the code region.

## Package Impact

| Package                              | Published | Bump  | Why                                                                  |
| ------------------------------------ | --------- | ----- | -------------------------------------------------------------------- |
| `@thrashplay/wishem-ui`              | private   | minor | `Table` with selectable rows                                         |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the go-to, the marks, the tab `Code`, `Workbench.problems`           |
| `@thrashplay/wishem`                 | private   | patch | `wishem workbench` gets the go-to                                    |
| `@thrashplay/wishem-three-renderers` | private   | patch | depends on workbench-app                                             |
| `@thrashplay/wishem-docs-check`      | private   | patch | depends on workbench-app                                             |
| `@thrashplay/wishem-agent`           | private   | patch | devDependency on `@thrashplay/wishem-ui`; patch if the gate names it |
| Each dependent that the gate finds   | private   | patch | a dependency bump                                                    |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- A test of a mark after a second go-to uses a second target that differs from the first, and checks that the first mark left.
- No absolute path: each test of the selection line and of the clipboard checks that the text holds no folder of the test.

## The test guide

Each step is an automated test. The results are the results after the change.

1. The place of each kind of row.
2. The rows with a keyboard.
3. The go-to in the browser.
4. The style guide.

### Step 1: the place of each kind of row

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/problem-place.test.ts`: each rule of D3 in order (a run fault with a line gives the code; a field; an asset; a type; a script thing with no component type and a sidecar; a view row of #1638 with a file and no thing; a removed entity gives `Entity e_1a2b3c4d is not on the page now.`; `state.json` gives `none`), and `problemMarks` (an error beats a warning; a message gives no mark).

### Step 2: the rows with a keyboard

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-ui exec vitest run src/components/Table.test.tsx`: Tab reaches the first row; Down, Down, Up; Enter calls `onActivate` with the key of the second row; Tab leaves the table; with no `selection`, the region takes the focus as in #1636.

### Step 3: the go-to in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=problem-selection` (new file `tests/problem-selection.guide.spec.ts`, mode `--problem-selection`). Each wait 5 s (expected 1 s); timeout 60 s. Select the tab `Problems` first.

- Action 1: The item of the entity `Counter, Color` shows `Error`; the tab `Code` of `Counter` shows `Error` after its label.
- Action 2: Click the row of the entity: the entity list has `Counter, Color` current, and the inspector shows it. The line: `Shown in the product panel: Entity …`.
- Action 3: Click the row of the field `Count` of `Counter`: the field row is in the viewport and has `data-problem-mark`. The mark of action 2 left.
- Action 4: Click the row of `Count.ts` line 3: the component type panel `Counter` shows the tab `Code`, `scripts/Count.ts`, and a `mark` with the text of line 3 in the viewport.
- Action 5: Click the row of the view file with line 2: the select `File` shows the view file, and line 2 is marked.
- Action 6: Click the row of the type `Unused`: its panel opens and shows `No entity`.
- Action 7: Click the row of `state.json` line 3: the line `This problem has no place on the page.`; press `Copy location`: the clipboard holds `state.json:3`.
- Action 8: Remove the entity `e_1a2b3c4d` through the link (`product/remove-entity`), then click its row: the line is `Entity e_1a2b3c4d is not on the page now.`, and the page shows no error box.
- Action 9: With the keyboard only: Tab to the table, Down to the row of the field, Enter: step 3 again; Tab moves the focus to `Copy location`, Tab again leaves the panel.
- Action 10: The fixture rows are set to `[]`: the marks of action 1 leave, and the selection line leaves.

### Step 4: the style guide

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=style-guide --grep "tables|problems|type-panel|product"`: the screenshots match in light and dark, and axe finds no violation.

## Risks / Trade-offs

- [The `role='grid'` pattern without cell focus] → Row focus is a known form of the grid; axe checks each specimen.
- [`problemPlace` reads the sidecar text at each render] → `problemMarks` runs once for each change of the list or the parts (`useMemo`).
- [The labels of #1637, #1638, and #1639 differ] → The text of the line uses the label of the row, not a new label.
- [An open change edits the same files] → design-record.md, "Open work in the same files".

## Migration Plan

No migration. The go-to keeps no state across a reload.
