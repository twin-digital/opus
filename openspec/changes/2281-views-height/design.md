# Design

## Context

See proposal.md "Why". The page (`nodejs/wishem/workbench-app/src/Page.tsx`) is one column: the area `Workbench views`, the main area, the handle `Dock height`, and the dock. The area has the classes `max-h-[30vh] min-h-0 shrink overflow-auto [translate:0] empty:hidden`. The main area has `min-h-48 flex-1`. The dock frame has `shrink-0`. Thus, when the page has no room, the area of the views gives its height first, and the main area keeps 12rem.

`[translate:0]` makes the area the containing block of `fixed` and `absolute` elements of a view (#2282, PR #2298). A floating preview of a view stays in the area. Thus a preview must fit in the area, and the 30 percent cap (about 220 pixels at 1280 by 733) is too small for it.

The page already has two handles of the same kind: `Dock height` and `Panel width`. Both use `Splitter` of `@thrashplay/wishem-ui`. Both keep their value in the record `wishem.workbench.layout` (`src/layout-store.ts`, `PageLayout`, `version` 1) and clamp it with a pure function (`clampDockHeight`, `clampPanelWidth`).

The existing requirement "The area of the workbench views is bounded" has a description of more than 500 characters. The delta keeps it whole (the MODIFIED rule), so `openspec validate --strict` gives a warning for it. `openspec validate` passes.

## Goals / Non-Goals

**Goals:**

- A person can make the area of the views high enough for a panel with a preview, with no wish.
- The stage and the run controls stay in the viewport and receive a click at each views height.

**Non-Goals:**

- No change of the default: with no set height, the area keeps the maximum of 30 percent. The many tall views of #2232 keep the room of the stage.
- No fold of the area and no button for a larger area.
- No change of the dock, of `Panel width`, or of `Splitter`.

## Decisions

### D1: A handle `Views height` below the area (owner decision, recommended)

The issue leaves the way open. Options:

| Option                                                                | For                                                                                                                                              | Against                                                                                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| A. A handle `Views height`, the same as `Dock height` (recommended)   | The person chooses the room of the views and of the stage. The page already has this pattern, component, and record. The default of #2232 stays. | A person must drag once.                                                                                                      |
| B. A higher fixed cap (for example 50 percent)                        | No action.                                                                                                                                       | 360 pixels at 720 is still too small for a preview of 512 pixels. Less room for the stage with many views (#2232).            |
| C. The area fits its content up to the room that the main area leaves | No action.                                                                                                                                       | The stage gets only 12rem with any tall view, the fault of #2232 at its limit. The height changes with each change of a view. |

Recommendation: option A. This is the recommendation of the fixer of #2281. The owner can choose B or C in the review of the plan: B changes only the constant and the tests; C removes the handle tasks.

### D2: The value of the handle is the maximum height of the area

The value is the set height, else `Math.floor(0.3 * windowHeight)`, then clamped to the range of D3. The area gets `style={{ maxHeight: value }}` and loses the class `max-h-[30vh]`. The area keeps `min-h-0 shrink overflow-auto [translate:0] empty:hidden`.

- A maximum, not a fixed height: a short view keeps a short area, and a set height of 600 pixels does not leave empty room under a view of 120 pixels.
- The value is not the measured height. Thus the value does not change when the dock takes room or when a view grows. The handle `Dock height` uses the measured height only because the dock with no set height has a CSS maximum (`--dock-max-height`) that the code cannot read as a number.

Alternative: the measured height as the value, the same as the dock. Rejected: with a short view, a drag down changes the value and the area does not change, and the value jumps when the dock changes.

### D3: The range is 96 pixels to 70 percent of the window height

`clampViewsHeight(height, windowHeight) = Math.max(96, Math.min(height, Math.floor(0.7 * windowHeight)))` in `src/layout-store.ts`, next to `clampDockHeight`.

- 96 pixels keeps one line of a panel and its header visible.
- 70 percent is the same share as the dock. The flex layout keeps the main area at 12rem when the area and the dock are both high: the area has `shrink` and `min-h-0`, the dock has `shrink-0`, and the main area has `min-h-48`. The area then is lower than its value, and it scrolls.

Alternative: a maximum of the window height less the dock and 12rem. Rejected: the value then depends on the dock, and the flex layout already gives the same result.

### D4: The handle shows only while the area shows a view

`empty:hidden` hides an area with no element. The page measures the area with `useMeasuredHeight` (it exists in `Page.tsx`) and draws the handle only when the height is more than 0. The handle is a sibling after the area, with `orientation='horizontal'` and `direction={1}`: ArrowDown and a drag down make the value higher (the default of `Splitter`). Home gives 96 pixels, End gives the maximum, Enter and a double click call the reset.

### D5: The record keeps `version` 1

`PageLayout` gets `viewsHeight?: number`, with the same rule as `dockHeight`: `readLayout` keeps it when `isSize` is true, else it leaves the field out. A record of an older page has no field and gives the default. An older page ignores the field. Thus no version change.

## Interfaces

Owner: `@thrashplay/wishem-workbench-app` (private). No export of the package changes.

```ts
// src/layout-store.ts
export interface PageLayout {
  version: 1
  dockHeight?: number
  dockFolded: boolean
  panelWidth?: number
  largerStage: boolean
  packagesFolded: boolean
  settingsFolded: boolean
  /**
   * Pixels. No value: 30 percent of the window height.
   */
  viewsHeight?: number
}

/**
 * The views height in the range 96 pixels to 70 percent of the window height. The least value wins.
 */
export const clampViewsHeight: (height: number, windowHeight: number) => number
```

## UI

Option chosen: A of D1 (recommended, open for the owner). It reuses `Splitter` and the pattern of `Dock height`. No new component and no new token.

Wireframe at 1440 by 900, dock folded, after End on `Views height`:

```
+----------------------------------------------------------------------------+
| Workbench views (max 630 px; here 512 px, the height of the panel)         |
|  +-----------------------------+                                           |
|  | Area      [Area image  v]   |                                           |
|  | X [ 4] Y [ 0] W [10] H [10] |                                           |
|  | [Clear area]                |                                           |
|  |  +-----------------------+  |                                           |
|  |  |   preview             |  |                                           |
|  |  +-----------------------+  |                                           |
|  +-----------------------------+                                           |
|============================ Views height ==================================|
| main: product panel | Panel width | run area: controls, stage   (>= 12rem) |
|----------------------------------------------------------------------------|
| Dock: [Wishes] [Problems 0 0]                                  [Open dock] |
+----------------------------------------------------------------------------+
```

- States: the handle has the states of `Splitter` (rest, hover, focus, drag) in light and dark mode. The style guide section of `Splitter` already shows them. The area with no view has no handle.
- Narrow viewport: below 1200 pixels the handle works the same. It is across the full width.
- Keyboard and focus: Tab goes from the area to `Views height`, then into the main area. A screen reader reads `Views height, <n> pixels`.
- Screenshots: the page screenshots of `tests/layout.guide.spec.ts` and `tests/style-guide.spec.ts` show the built-in view `AppBar`, so they show the new handle. CI gives the new baselines.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                                   |
| ---------------------------------- | --------- | ----- | ----------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | private   | patch | The handle `Views height`, the field `viewsHeight` of the layout record, and the maximum of the area. |

## The test guide

The expected results are the results after the change. Each step uses the root of the worktree as the working folder and Node.js 26, and runs in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/layout-store.test.ts`. Result: the tests pass. `clampViewsHeight(2000, 900)` is 630, `clampViewsHeight(0, 900)` is 96, and a record with `"viewsHeight":"tall"` gives a layout with no `viewsHeight`.
2. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/Page.test.tsx -t "views height"`. Result: the tests pass. The area has no class `max-h-[30vh]`, its `maxHeight` is the value of the handle `Views height`, and ArrowDown makes the value 16 pixels higher.
3. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui tests/dock-views.guide.spec.ts`. Result: the tests pass. At 1440 by 900 with the dock folded, after End on `Views height`, the panel of 448 by 512 pixels shows with no scroll in the area, and a click reaches `Run`. At 1280 by 720 and 1024 by 700, the tall view leaves the main area at least 150 pixels high at the highest views height.
4. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui tests/layout.guide.spec.ts`. Result: the tests pass, except the screenshot comparisons, which CI checks. Tab reaches `Views height` before `Panel width`, and `Views height` keeps the value 400 after a reload.

Steps 1 and 2 start no server. Steps 3 and 4 start the page server and a browser; they need no hold point, because no signal comes during the start. Each wait has its own limit of at least 3 times its expected time and less than the test timeout. Run each new or changed test 5 times: 3 plain, 2 under load with `node nodejs/wishem/docs/flow-scripts/under-load.mjs`.

## Risks / Trade-offs

- [A person sets a high area and then forgets it, and the stage is small] → The main area keeps 12rem at each height, and the reset (double click or Enter) gives the default.
- [The handle takes 8 pixels of height on each page with a view] → The same cost as `Dock height`. The built-in `AppBar` view always shows, so the handle always shows on a page with a port.
- [The page screenshot baselines change] → The change is expected. The task takes the baselines from the CI run of its pull request.

## Migration Plan

None. A stored record with no `viewsHeight` gives the default. Rollback: revert the change; an older page ignores the field.
