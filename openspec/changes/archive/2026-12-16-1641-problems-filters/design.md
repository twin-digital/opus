# Design

## Context

See proposal.md, "Why". Apply this change after #1636 and #1640 merge (design-record.md, "The apply order"). The contract of #1636 is: `ProductProblem` and `ProblemThing` of `core`, `orderProblems` and `countProblems` (`src/components/problem-order.ts`), `ProblemsPanel` with the limit of 100 rows, the dock with the count of the tab `Problems`, and `Table` of `ui` (D9 of #1636: "#1641 replaces the order and adds the filter bar above the table. `Table` gets the props for a sort header"). The contract of #1640 is: `TableProps.selection` (`role='grid'`), `problemKey`, `problemPlace` and `PlaceParts` (`src/components/problem-place.ts`), the selected key of `ProblemsPanel` and its line below the table, and the one joined list of `Page` (D2 of #1640).

The current state after #1640:

- `Page` keeps `selection`: `[]` or `["<source>:<id>"]`, where `<source>` is `product` or `workbench` (`ProductTool.onSelection`).
- `ProblemsPanel` orders the list with `orderProblems`, shows the first 100 rows, and the line `100 of <count> problems shown.` above the table when the list holds more.
- `ui` has no toggle button. `Button` and `Checkbox` exist.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 10 of #1641.

Non-goals: a filter by source, a group by file, a saved filter (out of scope of #1641); a filter box for the entity list and the asset list (change 10 of #1613); a filter of the marks of #1640 (the marks count each row of the list).

## Decisions

### D1: The toggle button

`ToggleButton` of `ui` is a `button` with `type='button'` and `aria-pressed`. A click, Enter, or Space calls `onPressedChange(!pressed)`. Look: the classes of `Button` `neutral`; not pressed: `text-fg-muted`; pressed: `border-accent bg-ground text-fg`. Mark: pressed: a `✓` in a `span` with `aria-hidden` before the label; not pressed: the same span is empty, with the same width (no layout shift). The prop `count` shows after the label in `font-mono` (`ml-1.5`), and its text is a part of the name: a real space between the label and the count span; the name is `Errors 2`. The focus ring is the ring of `Button`. `disabled` is the native attribute.

### D2: The sort header of the table

`TableColumn.sortable` and `TableProps.sort` (`{ column, direction, onSort }`) are optional. With `sort`, each sortable header cell holds a `button` with the header text; a click, Enter, or Space calls `onSort(column.id)`. The header cell of `sort.column` has `aria-sort` (`ascending` or `descending`), and its button shows the arrow `▲` or `▼` in a `span` with `aria-hidden`; each other header cell has no `aria-sort`. The table does not change the order of `rows`. With `selection` of #1640, the header buttons come before the focused row in the Tab order. Button classes: the header text classes, `inline-flex items-center gap-1`, the focus ring of `Button`.

### D3: The view of the rows

`viewProblems(problems, view, scope)` of `src/components/problem-view.ts` gives the shown rows: `orderProblems` of #1636, then the filters of D4, then a stable sort of D5. `ProblemsPanel` shows the first `limit` (100) of them. A row passes the filters when each of these is true:

- The button of its severity is pressed.
- The text is empty after a trim, or the trimmed text in lower case is in the message, the file, or the label of the thing in lower case (`toLowerCase`).
- `entityOnly` is off, or the row is in the scope of the selected entity (D4).

`START_VIEW` has each severity on, the text `''`, `entityOnly` off, and the sort `severity`, ascending. `isFiltered(view)` is true when a severity is off, the trimmed text is not empty, or `entityOnly` is on. The sort is not a filter.

### D4: The scope of the selected entity

`entityScope(selection, parts)` gives a function of a row. The function reads the ID of the one `product:<id>` selection (the selected entity); a selection with the source `workbench`, or no selection, gives no scope. `types` is the set of the `type` of each component of the entity in `parts.product`. A row is in the scope when:

1. Its thing has `entity`: the entity is the selected entity.
2. Its thing is of the kind `component-type` with a `componentType` in `types`.
3. Its thing is of the kind `script` or `view`, or it has no thing: the `componentType` of the thing, else the `componentType` of the code place that `problemPlace` of #1640 gives, is in `types`.

Each other row is not in the scope (an asset, a row with no place).

### D5: The sort

`nextSort(sort, column)` gives `{ column, direction: 'ascending' }` for a new column, and the other direction for the same column. The keys, ascending: `severity` (error, warning, message); `message` (code points); `file` (code points); `line` (line, then column, a row with no column first); `thing` (the label, code points). A row with no value of the column is last in both directions. Ties keep the order of `orderProblems`, so the sort `severity`, ascending, is the fixed order of #1636.

### D6: The filter bar and the lines

Above the table, in a `div` with `role='group'` and the name `Filters`, in one row that wraps (`flex flex-wrap items-center gap-2`): `Errors`, `Warnings`, `Messages` (`ToggleButton` with `count`), the `TextInput` with `type='search'`, the name `Filter problems`, and the placeholder `Filter problems` (no visible label), and `Selected entity only` (`ToggleButton`). Below the bar:

- The shown line, when the table shows fewer rows than the list holds: `<shown> of <total> shown.` (`text-small text-fg-muted`), and the button `Clear filters` (`quiet`) when `isFiltered`. It replaces the limit line of #1636.
- With no row in the list: `No problems.` (#1636), and no filter changes it.
- With rows in the list and no shown row: `No problem matches the filters.`, or `No entity of the product is selected.` when `entityOnly` is on with no scope, and the button `Clear filters`. No table.

`Clear filters` sets each filter of `START_VIEW` and keeps the sort, then moves the focus to the text box.

### D7: The state on the page

`Page` keeps the `ProblemView` in `useState(START_VIEW)` and the scope from `selection` and the part `product` (`useMemo`). `ProblemsPanel` gets `view`, `onView`, and `scope`. A reload gives `START_VIEW`. The selected key of #1640 follows the shown rows. When the selected row is not in the shown rows (a filter or the limit), the selection and its line leave. When the focused row is not in the shown rows, the first shown row gets tabIndex 0.

### D8: The counts

The count of the tab `Problems` (#1636) and the counts of the severity buttons use `countProblems` on the full list. `countProblems` also gives `messages`.

## Interfaces

### `ui`

```ts
// src/components/ToggleButton.tsx (new)
export interface ToggleButtonProps extends Omit<Native<'button'>, 'type' | 'onClick' | 'aria-pressed'> {
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  /** Shows after the label; a part of the name. */
  count?: number
  children: ReactNode
}
export const ToggleButton: (props: ToggleButtonProps) => ReactElement

// src/components/Table.tsx
export type SortDirection = 'ascending' | 'descending'
export interface TableSort {
  column: string
  direction: SortDirection
  onSort: (column: string) => void
}
export interface TableColumn {
  // ...each member of #1636
  /** With `TableProps.sort`, the header is a sort button. */
  sortable?: boolean
}
export interface TableProps {
  // ...each prop of #1636 and #1640
  sort?: TableSort
}
```

### `workbench-app`

```ts
// src/components/problem-view.ts (new)
export type ProblemColumn = 'severity' | 'message' | 'file' | 'line' | 'thing'
export interface ProblemSort {
  column: ProblemColumn
  direction: SortDirection
}
export interface ProblemView {
  severities: Readonly<Record<ProblemSeverity, boolean>>
  text: string
  entityOnly: boolean
  sort: ProblemSort
}
/** No value: no product entity is selected. */
export type ProblemScope = ((problem: ProductProblem) => boolean) | undefined
export const START_VIEW: ProblemView
export const isFiltered: (view: ProblemView) => boolean
export const clearFilters: (view: ProblemView) => ProblemView
export const nextSort: (sort: ProblemSort, column: ProblemColumn) => ProblemSort
export const viewProblems: (
  problems: readonly ProductProblem[],
  view: ProblemView,
  scope: ProblemScope,
) => ProductProblem[]
export const entityScope: (selection: readonly string[], parts: PlaceParts) => ProblemScope

// src/components/problem-order.ts
export const countProblems: (problems: readonly ProductProblem[]) => {
  errors: number
  warnings: number
  messages: number
}

// src/components/ProblemsPanel.tsx
export interface ProblemsPanelProps {
  // ...each prop of #1636 and #1640
  /** Default `START_VIEW`, with no change. */
  view?: ProblemView
  onView?: (view: ProblemView) => void
  scope?: ProblemScope
}
```

## Data model

New types of the page only: `ProblemView`, `ProblemSort`, `ProblemScope`. No new part or input. `countProblems` gets `messages`.

```mermaid
classDiagram
  class ProblemView {
    severities
    text
    entityOnly
    sort
  }
  class ProblemSort {
    column
    direction
  }
  class ProductProblem
  ProblemView --> ProblemSort
  ProblemView ..> ProductProblem : viewProblems
```

## Examples

The list of the test guide (step 3) has 6 rows: 2 errors, 3 warnings, 1 message. With `Warnings` and `Messages` off:

```
┌─ Problems ─────────────────────────────────────────────────────────────────────┐
│ [✓ Errors 2] [Warnings 3] [Messages 1]  [Filter problems   ]  [Selected entity only] │
│ 2 of 6 shown.  Clear filters                                                   │
│ SEVERITY ▲  MESSAGE                           FILE        LINE  THING          │
│ [ERROR]     Count failed in tick: no coin left Count.ts   3     Entity e_99969ed3 · Counter │
│ [ERROR]     the text is not valid JSON        state.json  3:12                 │
└────────────────────────────────────────────────────────────────────────────────┘
```

The tab still shows `2 errors` and `3 warnings`. An error case: the text `zzz` gives `No problem matches the filters.` and `Clear filters`, and no table.

## UI

The option: D1, D2, D6; reasons in design-record.md. No new token.

- `ToggleButton` (new, `ui`): D1. States: not pressed, pressed, with a count, focus, disabled; light and dark. Specimens "Toggle button" in the group `forms`.
- `Table` (`ui`): D2. Specimen "Table, sortable" in the group `tables` (two tables: the column `File` ascending, and the column `File` descending; the focus ring on one header).
- The filter bar (`workbench-app`): D6. Specimens in the group `problems`: "Problems, filters at the start" (each filter off), "Problems, a filter on" (`Warnings` off, the text `coin`, the shown line), "Problems, no matching row", "Problems, no selected entity", and "Problems, sorted by file".
- Narrow (320 pixels): the bar wraps; the text box takes the full width of its row (`min-w-[12rem] flex-1`); the shown line wraps.
- Keyboard: Tab reaches `Errors`, `Warnings`, `Messages`, the text box, `Selected entity only`, `Clear filters` (when it shows), each header button, then the rows (#1640). Enter or Space presses a button. A screen reader reads `pressed` or `not pressed`, and the sort of the column header.
- No live region: the shown line and the counts change only after an action of the person.

## Package Impact

| Package                              | Published | Bump  | Why                                            |
| ------------------------------------ | --------- | ----- | ---------------------------------------------- |
| `@thrashplay/wishem-ui`              | private   | minor | `ToggleButton`; the sort header of `Table`     |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the filters and the sort of the problems panel |
| `@thrashplay/wishem`                 | private   | patch | `wishem workbench` gets the filters            |
| `@thrashplay/wishem-three-renderers` | private   | patch | depends on workbench-app                       |
| `@thrashplay/wishem-docs-check`      | private   | patch | depends on workbench-app                       |
| Each dependent that the gate finds   | private   | patch | a dependency bump                              |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- A test of `Clear filters` and of a reload starts from a view in which each filter differs from `START_VIEW`, and a sort that differs from the start sort.
- A test of a change of the selected entity uses two entities with different rows in the scope.

## The test guide

Each step is an automated test. The results are the results after the change.

1. The filters and the sort of the rows.
2. The sort header and the toggle button.
3. The filters in the browser.
4. The style guide.

### Step 1: the filters and the sort of the rows

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/problem-view.test.ts`: each filter of D3 alone and together; the text `COIN` matches a message, a file, and a thing label; each rule of D4 (a row of another entity of the same type is not in the scope); each key of D5 in both directions, with a row with no value last; `severity` ascending equals `orderProblems`; `nextSort`; `clearFilters` keeps the sort.

### Step 2: the sort header and the toggle button

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-ui exec vitest run src/components/Table.test.tsx src/components/ToggleButton.test.tsx`: the header `File` is a button; Enter calls `onSort('file')`; `aria-sort` is on the sorted header only; the rows stay in the order of the caller; with no `sort`, each test of #1636 and #1640 passes. The toggle button has `aria-pressed`, Space calls `onPressedChange(true)`, and its name holds the count.

### Step 3: the filters in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/problem-filters.guide.spec.ts --project=problem-filters` (new file `tests/problem-filters.guide.spec.ts`, mode `--problem-filters` of `scripts/e2e-server.ts`). The mode is the setup of `--problem-selection` of #1640 (a copy of the sample product), with its own folders `.e2e-problem-filters-{model,product,scripts,views}-<id>/`, its own `tests/fixtures/problem-filters/additions.json` (the entity `e_5f0c2b9a-0d1e-4c3b-9a8f-7e6d5c4b3a21` with no component), and the rows of `tests/fixtures/problem-filters/problems.json` in the key `fixture`. The IDs come from `sample-product/src/ids.ts`.

| #   | Severity | Message                                    | File                     | Line | Thing                                                                           |
| --- | -------- | ------------------------------------------ | ------------------------ | ---- | ------------------------------------------------------------------------------- |
| 1   | error    | `the text is not valid JSON`               | `state.json`             | 3:12 | none                                                                            |
| 2   | error    | `Count failed in tick: no coin left`       | `Count.ts` (`run`)       | 3    | component `COUNTER_COMPONENT` of `SAMPLE_ENTITY`, `Entity e_99969ed3 · Counter` |
| 3   | warning  | `Two component types have the label Color` | `definitions/coin.json`  | 2:5  | component type `COLOR_TYPE`, `Color`                                            |
| 4   | warning  | `the value is not used`                    | `CoinDrop.ts` (`script`) | 1    | script `CoinDrop`, `COUNTER_TYPE`, `Script CoinDrop · Counter`                  |
| 5   | warning  | `The entity has no component.`             | `state.json`             | 9    | entity `e_5f0c2b9a-…` of the additions, `Entity e_5f0c2b9a`                     |
| 6   | message  | `The last correct model stays.`            | none                     |      | none                                                                            |

Each wait 5 s (expected 1 s); timeout 60 s. Select the tab `Problems` first.

Check 1. The buttons are `Errors 2`, `Warnings 3`, and `Messages 1`, each pressed. The table has 6 rows, and no shown line. The tab shows `2 errors` and `3 warnings`.
Check 2. Press `Warnings` and `Messages`: the table has rows 2 and 1, each `Error`, and the line `2 of 6 shown.` The tab still shows `2 errors` and `3 warnings`.
Check 3. From the state of check 2, click the header `File` (`aria-sort="ascending"`), type `coin` in `Filter problems` (row 2 only), select the entity `e_5f0c2b9a`, and press `Selected entity only` (`No problem matches the filters.`). Press `Clear filters`: 6 rows, each severity button pressed, the text box empty, `Selected entity only` not pressed, the header `File` still `aria-sort="ascending"`, no shown line, and the focus in the text box. Click the header `Severity`: `aria-sort="ascending"`.
Check 4. Type `COIN`: rows 2, 3, and 4 only.
Check 5. Clear the text. Select the entity `Counter, Color` in the entity list, then press `Selected entity only`: rows 2, 3, and 4. Select the entity `e_5f0c2b9a`: row 5 only.
Check 6. Type `zzz`: `No problem matches the filters.` and `Clear filters`; no text `No problems.`; no table. Press `Clear filters`: 6 rows.
Check 7. Click the header `File`: it has `aria-sort="ascending"`, and the first file is `CoinDrop.ts`. Click again: `aria-sort="descending"`, the first file is `state.json`, and the last row is row 6.
Check 8. Keyboard only: Tab to `Errors`, Space: it is not pressed and the errors leave. Tab to the text box and type `json`: rows 3 and 5 only. Tab to the header `Message`, Enter: `aria-sort="ascending"` on `Message`, and the first message is `The entity has no component.`
Check 9. Press `Messages` (rows 3 and 5 stay), and press `Selected entity only` with the entity `e_5f0c2b9a` selected (row 5 only). Select the tab `Wishes`, then `Problems`: `Errors` and `Messages` not pressed, `Selected entity only` pressed, the text `json`, the sort by `Message`, and row 5 only stay. Reload: each button is pressed, `Selected entity only` is not pressed, the text box is empty, the header `Severity` has `aria-sort="ascending"`, and the table has 6 rows.

### Step 4: the style guide

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/style-guide.spec.ts --project=style-guide --grep "forms|tables|problems"`: the screenshots match in light and dark, and axe finds no violation.

## Risks / Trade-offs

- [Two sort keys in the Tab order of a long bar] → 5 header buttons and 5 filter controls; Tab then reaches the rows. The panel is a separate tab of the dock.
- [The entity filter uses `problemPlace` of #1640] → Only for a `script` or `view` thing with no `componentType` and for a row with no thing; each other rule reads the thing.
- [An open change edits the same files] → design-record.md, "Open work in the same files".

## Migration Plan

No migration. The filters keep no state across a reload.
