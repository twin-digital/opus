# Design

## Context

- `Page.tsx` (`workbench-app`) is one column: the pictures of the views, `ScriptFault`, `Content` (the main area), and `BottomDock`. `Content` puts the left column (`Below`, `PackagesTool`, `SettingsTool`) and the run area (`aside` `Run`, fixed `min-[1200px]:w-[672px]`) in a row from 1200 pixels (`useWideLayout`). Below 1200 pixels the run area is above the left column, and `main` scrolls.
- `Dock.tsx` is the frame of the tab list `Dock` (`Wishes`, `Problems`) with `max-h-(--dock-max-height)`; `--dock-max-height` is `min(26rem, 50vh)` (`tokens.ts`). Each panel stays mounted (`Tabs` with `panels`). `Tabs` calls `onSelect` on each click of a tab, also of the selected tab.
- `StageFrame` measures the free room and calls `stageScale` (`max(0.5, min(1, …))`). The free width is the layout width of the picture, so a wider run area gives a larger factor up to 1 with no change of `stageScale`.
- `Panel` (`ui`) has a header, a body, and a footer, and no fold. `PackagesPanel` and `SettingsPanel` draw a `Panel`.
- The page screenshots are `workbench-*`, `product-*`, and `run-*` at 1280 by 720 pixels. The review #1613 used 1024 by 700, 1440 by 900, and 1920 by 1080 pixels.

## Goals / Non-Goals

Goals: the layout controls of the proposal; a layout that survives a reload; screenshot and axe tests of the page at the three sizes of the review.

Non-Goals: panels that the person drags to a different place; more than one window; the move of the panels onto the catalog components (#822); a project identity for the page.

## Decisions

### D1: One layout record for each workbench address

The page keeps one record `PageLayout` under the key `wishem.workbench.layout` in `localStorage`. The storage of the browser is already for each origin. No project identity reaches the page, so two projects at the same address share the layout. The record has `version: 1`. The read gives a default for each field that is not correct (D2). The page clamps the stored sizes at use, not at read, because the window size changes.

### D2: The read never fails

`readLayout` catches each error of `getItem` and of `JSON.parse`. A record that is not an object, or has a `version` other than 1, gives `DEFAULT_LAYOUT`. A field of the wrong type (a size that is not a finite number above 0, a flag that is not a boolean) gives the default of that field. `writeLayout` catches each error of `setItem` (quota, security) and keeps the layout in memory.

### D3: A size is either set or not set

`dockHeight` and `panelWidth` are optional. With no `dockHeight`, the dock keeps `max-h-(--dock-max-height)` and its content height, as on `main`. With a `dockHeight`, the dock gets `height` and no maximum. With no `panelWidth`, the run area is 672 pixels wide, as on `main`. The reset of a handle removes the field.

### D4: The ranges

- Dock height: 256 pixels to `floor(0.7 × window height)`.
- Panel width (the left column): 320 pixels to the width of `main` less 360 pixels. The value of the handle is the width of the left column, so that ArrowLeft and a drag to the left move the handle to the left.
- With no set size, the value of a handle is the measured size: the height of the dock (a `ResizeObserver` on the dock), or the width of `main` less 672 less 8 (the handle).
- `clampDockHeight` and `clampPanelWidth` are pure functions. The page reads the window height and the width of `main` on each resize (a `ResizeObserver` on `main`, and the `resize` event of the window).

### D5: `Splitter` is a general component in `ui`

A handle is a `separator` with the ARIA splitter values. Its keys and its drag are the same for each handle, so it is in the catalog. The caller owns the value, the range, and the reset. `direction` maps the pointer and the keys to the value: `1` means that the value grows to the right or down, `-1` that it grows to the left or up (the dock handle). A drag uses pointer capture and the start value, so a fast pointer does not lose the handle.

### D6: The fold of the dock

`Dock` gets `folded` and `onFold`. The button `Fold dock` / `Open dock` is at the end of the tab line (see "UI"; `Tabs` does not change). A folded dock sets `hidden` on the panel slot: the panels stay mounted (the prompt box keeps its text). Each `onSelect` of a tab opens a folded dock. The handle `Dock height` is not drawn while the dock is folded.

### D7: `Larger stage`

`Content` gets `largerStage`. From 1200 pixels, the run area starts with a quiet toggle button `Larger stage` (`aria-pressed`). While it is pressed, the left column gets `hidden` (it stays mounted, so the selection and an open component type panel stay), the handle `Panel width` is not drawn, and the run area is `flex-1`. Below 1200 pixels the button and the handle are not drawn, and the page ignores `largerStage` and `panelWidth`.

### D8: The fold of a panel is in `Panel`

`Panel` gets `folded` and `onFold`. With `onFold`, the header starts with a quiet button with a chevron glyph (`aria-hidden`), `aria-expanded`, `aria-controls` of the body, and the name `Fold <title>` or `Open <title>`. A folded panel sets `hidden` on the body and the footer. `PackagesPanel` and `SettingsPanel` pass the two props through; `PackagesTool` and `SettingsTool` get them from `Page`.

### D9: `Page` owns the layout

`usePageLayout()` reads the record one time at the first draw and writes it after each change. `Page` passes the values and the setters to `Content`, `BottomDock`, `PackagesTool`, and `SettingsTool`. A drag updates the state on each move. The hook writes the record only when its JSON text changes.

### D10: The browser tests use the server `stage-fit`

The page tests (steps 2 to 4 of the test guide) are in `tests/layout.guide.spec.ts`, in the Playwright project `stage-fit` (its `testMatch` becomes a list). The server `--stage-fit` has a product, a run area, the dock with `Wishes` and `Problems`, and views that a test can write and restore. The project runs with one worker, so the two files do not share a page at the same time. No new server mode and no new port.

## Interfaces

```ts
// ui: src/components/Splitter.tsx (new), exported from src/index.ts
export interface SplitterProps {
  /** The accessible name, for example `Dock height`. */
  label: string
  /** `vertical`: a line between two columns. `horizontal`: a line between two rows. */
  orientation: 'vertical' | 'horizontal'
  value: number
  min: number
  max: number
  /** Gets each new value, in the range. */
  onChange: (value: number) => void
  /** A double click or Enter. */
  onReset: () => void
  /** 1: the value grows to the right or down. -1: to the left or up. Default 1. */
  direction?: 1 | -1
}
export const Splitter: (props: SplitterProps) => ReactElement

// ui: src/components/Panel.tsx
export interface PanelProps {
  title?: string
  headerEnd?: ReactNode
  footer?: ReactNode
  children: ReactNode
  /** Only with `onFold`. Default false. */
  folded?: boolean
  /** Draws the fold button in the header. */
  onFold?: (folded: boolean) => void
}
```

```ts
// workbench-app: src/layout-store.ts (new)
export const LAYOUT_KEY = 'wishem.workbench.layout'
export interface PageLayout {
  version: 1
  /** Pixels. No value: the maximum height `--dock-max-height`. */
  dockHeight?: number
  dockFolded: boolean
  /** The width of the left column in pixels. No value: the run area is 672 pixels wide. */
  panelWidth?: number
  largerStage: boolean
  packagesFolded: boolean
  settingsFolded: boolean
}
export const DEFAULT_LAYOUT: PageLayout
export const RUN_AREA_DEFAULT = 672
export const readLayout: (storage: Pick<Storage, 'getItem'> | undefined) => PageLayout
export const writeLayout: (storage: Pick<Storage, 'setItem'> | undefined, layout: PageLayout) => void
export const clampDockHeight: (height: number, windowHeight: number) => number
export const clampPanelWidth: (width: number, mainWidth: number) => number

// workbench-app: src/use-page-layout.ts (new)
export const usePageLayout: () => readonly [PageLayout, (change: Partial<Omit<PageLayout, 'version'>>) => void]

// workbench-app: src/components/Dock.tsx
export interface DockProps {
  tabs: readonly DockTab[]
  selected: string
  onSelect: (id: string) => void
  folded: boolean
  onFold: (folded: boolean) => void
  /** Pixels. No value: the maximum height `--dock-max-height`. */
  height?: number
}

// workbench-app: src/components/LargerStageButton.tsx (new)
export interface LargerStageButtonProps {
  pressed: boolean
  onPress: (pressed: boolean) => void
}

// workbench-app: PackagesPanelProps, SettingsPanelProps, and the props of PackagesTool and SettingsTool
// get `folded: boolean` and `onFold: (folded: boolean) => void`.
```

## Data model

`PageLayout` is new. It is one JSON record in `localStorage`, with no relation to a hub part.

```mermaid
classDiagram
  class PageLayout {
    version: 1
    dockHeight?: number
    dockFolded: boolean
    panelWidth?: number
    largerStage: boolean
    packagesFolded: boolean
    settingsFolded: boolean
  }
  class Page
  Page --> PageLayout : reads at the load, writes after each change
```

## Failure modes

| Failure                                         | Behavior                                              | Recovery                              |
| ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------- |
| `getItem` throws (no storage, security)         | `DEFAULT_LAYOUT`                                      | none needed                           |
| The record is not JSON, or `version` is not 1   | `DEFAULT_LAYOUT`; the next write corrects it          | automatic                             |
| A field has the wrong type                      | the default of that field                             | automatic                             |
| `setItem` throws (quota)                        | the layout stays in memory; no error shows            | the next write tries again            |
| A stored size is out of the range of the window | the page clamps it at use; the record keeps it        | a larger window gives the value again |
| Two pages of one workbench                      | each page writes the full record; the last write wins | none needed                           |

Each write is idempotent: it writes the full record.

## Examples

The record after a person folds the dock, sets the dock to 240 pixels, and moves the handle `Panel width` to 520 pixels:

```json
{
  "version": 1,
  "dockHeight": 240,
  "dockFolded": true,
  "panelWidth": 520,
  "largerStage": false,
  "packagesFolded": false,
  "settingsFolded": true
}
```

A record that is not correct: `{"version":1,"dockFolded":"yes","panelWidth":-5}` gives `dockFolded: false` and no `panelWidth`. `{"version":2}` and `not json` give `DEFAULT_LAYOUT`.

## UI

The option: the issue's proposal with the components of the catalog; no new token. `Splitter` is new in the catalog (D5), because no component draws a separator that takes the focus.

```
1440 x 900, dock open                                         1440 x 900, dock folded, Larger stage
+----------------------------+-+-------------------------+  +----------------------------------------------+
| Product panel              |#| [Larger stage]  Run bar |  | [Larger stage *]  Run bar                    |
|  entity list / inspector   |#| +- Stage -------------+ |  | +- Stage ----------------------------------+ |
| ▾ Packages                 |#| |                     | |  | |                                          | |
| ▸ Settings                 |#| +---------------------+ |  | +------------------------------------------+ |
+----------------------------+-+-------------------------+  |                                              |
|====================== Dock height ======================|  +----------------------------------------------+
| Wishes  Problems [1 ERROR] [0 WARNINGS]    [Fold dock] |  | Wishes  Problems [1 ERROR] [0 WARNINGS] [Open dock] |
| (panel of the selected tab)                            |  +----------------------------------------------+
+--------------------------------------------------------+
# = the handle `Panel width`; = = the handle `Dock height`; * = pressed
```

- `Splitter` (new, `ui`): vertical: `w-2 cursor-col-resize self-stretch`; horizontal: `h-2 cursor-row-resize w-full`; a centered line of 1 pixel `bg-line`; under the pointer and during a drag `bg-accent-text`; `touch-none`; the focus ring of a button. States: default, hover, focus, drag (the same look as hover), light and dark. No disabled state.
- `Panel` fold button: the quiet `Button` look, small, a chevron `▾` (open) or `▸` (folded) with `aria-hidden`, before the title. States: open, folded, focus, light and dark.
- `Dock`: the fold button is a quiet small `Button` at `absolute right-4 top-1`. Folded: only the tab line, no panel slot. With `height`: `style.height` and no `max-h`. The tab list keeps `pr-24` so that a tab never goes below the button.
- `LargerStageButton` (new, `workbench-app`): a quiet small `Button` with `aria-pressed`, the text `Larger stage`; pressed: the look of the selected state of the quiet button.
- Style guide specimens (group `layout`, new): "Splitter, vertical", "Splitter, horizontal", "Splitter, hover", "Splitter, focus", "Dock, folded", "Dock, folded with problems", "Dock, set height", "Dock handle", "Run area handle", "Larger stage, pressed"; in the group `panels`: "Panel, folded".
- Narrow (below 1200 pixels): one column; no `Panel width` and no `Larger stage`; the dock handle, the dock fold, and the panel folds work. At 320 pixels the dock tab line wraps its badges, and the fold button stays at the top right.
- Keyboard and focus: Tab order is the order of the page: the left column, `Panel width`, the run area (`Larger stage` first), `Dock height`, the tab list, `Fold dock`. A hidden handle or button is not drawn, so it takes no focus. After `Fold dock` the focus stays on the button (now `Open dock`). After `Larger stage` the focus stays on the button.

## Package Impact

| Package                              | Published | Bump  | Why                                           |
| ------------------------------------ | --------- | ----- | --------------------------------------------- |
| `@thrashplay/wishem-ui`              | private   | minor | the component `Splitter`; the fold of `Panel` |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the layout of the page; the style guide       |
| `@thrashplay/wishem`                 | private   | patch | it serves the page of `workbench-app`         |
| `@thrashplay/wishem-three-renderers` | private   | patch | it depends on `workbench-app`                 |
| `@thrashplay/wishem-docs-check`      | private   | patch | it depends on `workbench-app`                 |

`@thrashplay/wishem-agent` uses `ui` only in its tests, so it gets no entry. No breaking change: each new prop is optional or has a default for each caller outside `Page`.

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test.
- Each new or changed Playwright test runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line. A baseline update of a test that does not change runs one time.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- A page test clears `localStorage` (the key `wishem.workbench.layout`) before it starts, and after it ends, also on a failure.
- A screenshot of the page masks each live text that changes between runs (the same masks as `workbench-*.png`).

## The test guide

Each step is an automated test. The results are the results after the change.

1. The layout record (unit tests of `layout-store.ts`).
2. The dock in the browser.
3. The panel width and the larger stage in the browser.
4. The page at the sizes of the review.
5. The style guide.

### Step 1: the layout record

`readLayout` of each record of "Examples" gives the layout of "Examples". A storage whose `getItem` throws gives `DEFAULT_LAYOUT`. A storage whose `setItem` throws gives no error. `clampDockHeight(2000, 900)` is 630, `clampDockHeight(50, 900)` is 256. `clampPanelWidth(100, 1440)` is 320, `clampPanelWidth(2000, 1440)` is 1080.

### Step 2: the dock in the browser

1. Open the page at 1440 by 900 pixels. Type `abc` in the prompt box. Press `Fold dock`. Result: the dock is one line with `Wishes`, `Problems`, and the counts; the button is `Open dock`; `main` is higher by the height that the dock gave.
2. Click the tab `Wishes`. Result: the dock is open, `Wishes` is selected, and the prompt box holds `abc`.
3. Drag `Dock height` up by 100 pixels. Result: the dock is 100 pixels higher. Drag it up by 2000 pixels: the dock is 630 pixels high. Double click it: the dock has no set height.
4. Focus `Dock height` with Tab and press ArrowUp. Result: `aria-valuenow` grows by 16, and `aria-valuetext` is `<n> pixels`. Tab from the tab list reaches `Fold dock`.
5. At 1440 by 900 pixels, set `Dock height` to 300 (drag), move `Panel width` to 500 (keys), fold `Settings` (the test server has no `Packages` panel; the unit tests of `PackagesTool` cover its fold), press `Larger stage`, then fold the dock. Reload. Result: the dock is folded; after `Open dock` it is 300 pixels high; `Larger stage` is pressed; after a second press the left column is 500 pixels wide, and `Settings` is folded.

### Step 3: the panel width and the larger stage in the browser

1. Open the page at 1920 by 1080 pixels with a product view of 1280 by 720 pixels. Drag `Panel width` to the left by 400 pixels. Result: the run area is 400 pixels wider, and the stage factor grows.
2. Press End on `Panel width`, then Home. Result: the left column is `main` width less 360 pixels, then 320 pixels.
3. From the last control of the left column, press Tab. Result: the focus is on `Panel width` (role `separator`, name `Panel width`, `aria-valuetext` `<n> pixels`); ArrowRight grows `aria-valuenow` by 16; the next Tab reaches `Larger stage`.
4. Select an entity. Press `Larger stage`. Result: the product panel is hidden, `aria-pressed` is true, and the run area is as wide as `main`. Fold the dock. Result: the stage shows the view at the factor 1 and does not scroll.
5. Press `Larger stage` again. Result: the product panel shows with the same entity selected.
6. Set the window to 1024 by 700 pixels. Result: one column, no `Panel width`, no `Larger stage`, and the product panel shows.

### Step 4: the page at the sizes of the review

At 1024 by 700, 1440 by 900, and 1920 by 1080 pixels, with the dock open and folded, in light and dark mode: a screenshot (`layout-<width>x<height>-<open|folded>-<light|dark>.png`) and an axe check. At 1024 by 700 pixels with the dock folded and an entity selected, scroll `main` to the entity list: the entity list and the inspector take at least 400 pixels of the viewport together.

### Step 5: the style guide

The groups `layout` and `panels` show each specimen of "UI" in light and dark mode; the screenshots match and axe finds no violation.

## Risks / Trade-offs

- Two projects at the same address share the layout (D1). A size that suits one project is a size that a person can move again; it holds no project data.
- The baselines of the page change only where the handles draw (D3): the line of `Panel width` and of `Dock height`, and the fold button.
- `Larger stage` hides the product panel; the selection stays, so a wish still carries it.
- The stage delta modifies "The stage keeps the full game reachable" and keeps its name and its scenarios, because 1659-entity-position and 1660-scope-view-styles refer to it.
- #1660 (open Bug): not fixed here. Its change also edits `wishem/workbench/stage`. A style of a product view can still change the new controls (`Splitter`, `Fold dock`, `Larger stage`) until #1660.
- The change 1906-ui-menu (in flight) adds `Menu` to `ui`. The second of the two changes to merge adds the name of the other to the scenario "The entry of the package".

## Migration Plan

None. A browser with no record gets the default layout, which is the layout of `main` with the handles and the buttons.

## Follow-up

- #822 moves the panels onto the catalog components; it keeps the props `folded` and `onFold`.
