# Design

## Context

See proposal.md "Why". The page is `nodejs/wishem/workbench-app/src/Page.tsx`. Today it is one column: the area `Workbench views` (one `Renderer` of all workbench views, `max-h-[30vh] overflow-auto [translate:0] empty:hidden`), `ScriptFault`, `ChangeUndoTool`, the main area (`Content`), and the dock (`BottomDock`). From 1200 pixels (`useWideLayout`) `Content` is a row: the left column (`Below` with the product panel and the component type panel, then `PackagesTool` and `SettingsTool` with folds), the handle `Panel width`, and the run area (`aside` `Run`). Below 1200 pixels the run area is above the left column, and the main area scrolls as a whole.

- `views` of the page is `mergeViews(builtIn, project.views)` (`src/main.tsx`). `builtIn` is the table of `src/views/` (today only `AppBar`, type `ct_3f2a9c1e-…`). A project view replaces the built-in view of its type. The project views load after the first draw.
- `guardViews` puts each view in its own error boundary, which draws `ViewError` in place of the view.
- A write of a view file or of a sidecar reloads the page (`view-api` guide, "view state"). View state is lost at a reload, and React state of the page is lost too.
- `Tabs` of `@thrashplay/wishem-ui` already keeps each panel mounted with `panels` and hides the others. It has no overflow behavior and no fill of the height.
- `Renderer` draws each top-level entity that is not held (`findHolds`) and has an enabled component with a view, in the order of the entities. A top-level entity with `Position` draws in an `absolute` box.
- The layout record is `src/layout-store.ts` (`PageLayout`, `version` 1, key `wishem.workbench.layout`).

## Goals / Non-Goals

**Goals:** each tool gets a tab with the full height of the left column; the stage stays visible; a change of tab loses no state.

**Non-Goals:** panels that a person drags or docks; a custom editor that opens from a component; a tool that starts with the selection of `Game`; a change of the dock, the run area, the handle `Panel width`, or the stage.

## Decisions

### D1: One tab for each top-level tool entity

A tool is one top-level workbench entity that `Renderer` draws (not held, enabled, with an enabled component that has a view) and that has no drawn component of a built-in type (D3). The tab ID is the entity ID. The tab label is `nameOf(entity, definitions)` of `@thrashplay/wishem-core`, else the `label` of the component type of its first drawn component. The tab panel draws `<Renderer entities={[id]} …/>`, so a held entity draws in its holder, as now.

A tool with more than one view on one entity is one tab. A tool of more than one entity holds the other entities through reference fields of its view. The agent guide says this (Task 4).

Alternatives: one tab for each component type (rejected: two entities of one type would share a tab, and the tab cannot draw one entity alone); a new field `tool` in the sidecar (rejected: a change of the sidecar contract, and models from before the change would need a migration, against acceptance criterion 9).

### D2: The page keeps the selected tab after a reload

`PageLayout` gets `tab?: string`. A tab change writes it. At the load, the page selects the stored tab when the tab exists; until then it shows `Game` and keeps the stored value (the project views load after the first draw). A person who selects a tab replaces the stored value. When the selected tab was in the tab list during this page load and leaves it (an undo, a removed entity), the page selects `Game` and writes `game`. A stored tab that never showed in this page load does not count as gone.

`packagesFolded` and `settingsFolded` leave `PageLayout`. `readLayout` ignores them in a stored record. The record keeps `version` 1: an older page reads a record with no folds as "not folded".

Alternative: no stored tab (rejected: a view write reloads the page, and the person loses the tab of the tool after each wish that changes it).

### D3: The app bar line

A top-level entity with a drawn component whose type is a key of the built-in table goes in one line above `ScriptFault`, across the full width: `<Renderer entities={bar}/>` in a `div` with `empty:hidden`. The page gets the keys of the built-in table as the new prop `builtInTypes`. A project view of the `AppBar` type keeps the entity in the line.

Alternative: the app bar in a tab (rejected: the title and the build control of #1664 belong to the whole page, and the issue lists `Game`, the tools, `Packages`, and `Settings` as the only tabs).

### D4: A new tool selects its tab

The session storage key `wishem.workbench.tools` holds the IDs of the entities that the page showed as a tool tab in this browser tab session (JSON array). The session storage survives a reload and is new in a new browser tab.

`nextSeenTools(tools, seen, entityIds)` is a pure function:

- `seen` is `undefined` (first load of the session): the result `seen` is each ID of `entityIds` (each entity of the model, not only the tabs, because the project views load late), and no tab is selected.
- Else: each tool tab whose ID is not in `seen` is new. The result selects the last new tab in the order of the tabs, and `seen` gets each new ID. Each ID that is not in `entityIds` leaves `seen`.

The page calls it in an effect after each change of the tool tabs, with the first model read. An entity that the agent adds before its view is not a tab yet, so it does not enter `seen`, and its tab is new when the view arrives after the reload.

Alternative: select the tab when a wish ends (rejected: the view write reloads the page in the middle of the wish, and the part `agent` does not name the entities of a wish).

### D5: The left column is `Tabs` with fill and `More`

The left column is `<Tabs label='Workbench' more='More' fill={wide} items panels selected onSelect>`. Items: `game` (`Game`, `keep`), each tool, `packages` (`Packages`, `keep`), `settings` (`Settings`, `keep`). Panels: `game` holds `Below`; each tool holds `<div className='relative min-h-full [translate:0]'><Renderer entities={[id]} …/></div>`; `packages` holds `PackagesTool`; `settings` holds `SettingsTool`. `PackagesTool` and `SettingsTool` lose `folded` and `onFold`. The panels `PackagesPanel` and `SettingsPanel` keep their optional fold props.

From 1200 pixels, the left column is `flex min-h-0 flex-col` with no own scroll (the tab panel scrolls). Below 1200 pixels, `fill` is false: the panel takes its own height and the main area scrolls, as now. With no part `constructs`, the main area holds only the left column, with the same tabs. `Larger stage` hides the left column as now (D7).

### D6: Fill and `More` in `Tabs`

- `fill`: the root is `flex h-full min-h-0 flex-col`; the tab list row is `shrink-0`; each panel is `min-h-0 flex-1 overflow-auto` (the hidden ones keep `hidden`). Only with `panels`.
- `more`: the root measures the width of the tab list row (`ResizeObserver`) and the width of each tab in a measure row (`aria-hidden`, `invisible absolute`, the same buttons with no ID and no `role`). The pure function `fitTabs({ widths, moreWidth, available, keep })` gives the IDs that show: the kept and selected tabs first, then the others in their order while they fit, and none of the others when the button `More` does not fit with them. When all tabs fit, no button. With no width (jsdom), each tab shows.
- The button `More` follows the last tab in the row. It uses `Menu.Root`, `Menu.Trigger`, `Menu.Portal`, `Menu.Positioner`, `Menu.Popup`, and `Menu.Item` of `@base-ui/react/menu` with the classes of `popup.ts` and the container of `useThemeScopeElement`, as `Menu` does. A choice calls `onSelect(id)` and moves the focus to the tab after the next render.
- The arrow keys of the tab list move among the tabs that show.

### D7: Larger stage and the narrow page

`Larger stage` does not change: it hides the left column (the tab list and each panel) and the handle `Panel width`, and the panels stay mounted. Below 1200 pixels the page is one column (the run area, then the tab list), as now.

## Data Model

New or modified: `PageLayout` (modified: `tab` added, two folds removed), the session list `wishem.workbench.tools` (new), and the in-memory `WorkbenchTabs` (new).

```mermaid
erDiagram
  PAGE_LAYOUT {
    int version "1"
    number dockHeight "optional"
    bool dockFolded
    number panelWidth "optional"
    bool largerStage
    string tab "optional: game, packages, settings, or an entity ID"
  }
  SEEN_TOOLS {
    string[] ids "entity IDs, session storage"
  }
  WORKBENCH_ENTITY ||--o| TOOL_TAB : "has, when it draws a view"
  SEEN_TOOLS }o--o{ WORKBENCH_ENTITY : "names"
```

## Interfaces

Owner `@thrashplay/wishem-ui` (private), `src/components/Tabs.tsx`:

```ts
export interface TabItem {
  id: string
  label: string
  disabled?: boolean
  after?: ReactNode
  /**
   * Stays in the tab list when tabs do not fit. Only with `more`.
   */
  keep?: boolean
}

export interface TabsProps {
  label: string
  items: readonly TabItem[]
  selected: string
  onSelect: (id: string) => void
  children?: ReactNode
  panels?: Readonly<Record<string, ReactNode>>
  /**
   * Takes the height of the container. Each panel scrolls by itself. Only with `panels`.
   */
  fill?: boolean
  /**
   * The label of the menu button of the tabs that do not fit. With no value, each tab is in the tab list.
   */
  more?: string
}

// src/components/tabs-fit.ts (not in the entry)
export const fitTabs: (input: {
  ids: readonly string[]
  widths: ReadonlyMap<string, number>
  moreWidth: number
  available: number
  keep: ReadonlySet<string>
}) => readonly string[]
```

Owner `@thrashplay/wishem-renderer-react` (private), exported from the entry:

```ts
export interface RendererProps {
  port: PortReader
  views: ViewTable
  input?: InputPort
  frames?: FrameSource
  /**
   * Draws only these top-level entities. With no value, each top-level entity.
   */
  entities?: readonly Id[]
}

/**
 * The top-level entities that `Renderer` draws with no `entities`, in the order of the entities.
 */
export const drawnEntities: (views: ViewTable, model: Model) => readonly Id[]
```

Owner `@thrashplay/wishem-workbench-app` (private, no export):

```ts
// src/workbench-tabs.ts
export const GAME_TAB = 'game'
export const PACKAGES_TAB = 'packages'
export const SETTINGS_TAB = 'settings'
export interface ToolTab {
  id: Id
  label: string
}
export interface WorkbenchTabs {
  bar: readonly Id[]
  tools: readonly ToolTab[]
}
export const workbenchTabs: (views: ViewTable, model: Model, builtInTypes: ReadonlySet<Id>) => WorkbenchTabs

// src/seen-tools.ts
export const SEEN_TOOLS_KEY = 'wishem.workbench.tools'
export const readSeenTools: (storage: Pick<Storage, 'getItem'> | undefined) => readonly Id[] | undefined
export const writeSeenTools: (storage: Pick<Storage, 'setItem'> | undefined, ids: readonly Id[]) => void
export const nextSeenTools: (
  tools: readonly ToolTab[],
  seen: readonly Id[] | undefined,
  entityIds: readonly Id[],
) => { seen: readonly Id[]; select: Id | undefined }

// src/layout-store.ts: PageLayout loses packagesFolded and settingsFolded, and gets
//   tab?: string
// src/Page.tsx: PageProps gets
//   builtInTypes: ReadonlySet<Id>
```

`readSeenTools` and `writeSeenTools` never throw: a storage that throws or a value that is not an array of strings gives `undefined`.

## Sequence

```mermaid
sequenceDiagram
  participant A as Agent (wish)
  participant W as Workbench process
  participant P as Page
  A->>W: add the entity Mirror (Name Mirror)
  W-->>P: part store: a new entity, no view yet (no tab)
  A->>W: writeView Mirror
  W-->>P: reload of the page
  P->>P: readSeenTools (the list from before the reload)
  P->>P: project views load, workbenchTabs gives the tab Mirror
  P->>P: nextSeenTools selects Mirror, writes the list and the layout
  Note over P: An undo removes Mirror: the selected tab goes away, so the page selects Game
```

## UI

Option chosen: the design that the owner approved in #2314 on 2026-12-13. It reuses `Tabs`, `Menu` look, `Splitter`, and `Renderer`. No new design token.

Wireframe at 1440 by 900, dock folded, the tool `Mirror` selected:

```
+------------------------------------------------------------------------------+
| wishem.                                                     (app bar line)   |
+------------------------------------------------+--+--------------------------+
| Game | Mirror | Recolor | Packages | Settings  |  | [Larger stage]           |
|------------------------------------------------|  | Run  Pause  Step  Reset  |
| +--------------------------------------------+ |  |                          |
| | Mirror                                     | |PW|   +------------------+   |
| | Axis [Horizontal v]   Size [12      ]      | |  |   |      stage       |   |
| | +----------------------------------------+ | |  |   +------------------+   |
| | | Preview (held entity)                  | | |  |                          |
| |  ... the panel scrolls by itself ...       | |  |                          |
+------------------------------------------------+--+--------------------------+
| [Wishes] [Problems 0 0]                                          [Open dock] |
+------------------------------------------------------------------------------+
```

With more tools than fit (left column 520 pixels): `Game | Mirror | Recolor | Packages | Settings | More v`; the menu lists the other tools.

- New specimens of `Tabs` in `TabsSpecimens.tsx`: "Tabs, fill", "Tabs, more", "Tabs, more open", "Tabs, more with the selected tab from the menu". The button `More` has the look of a tab that is not selected (`text-fg-muted`, hover `text-fg`, the focus ring of a button) and a down arrow. States: rest, hover, focus, open, light and dark. No disabled or loading state: the button shows only when a tab is in the menu. Empty state: a tool panel with no picture cannot exist (no tab), and `Game` keeps its zero state `Nothing to show yet.`
- Error state: the `ViewError` of the guarded view in the tool panel.
- Narrow (below 1200 pixels): one column; the tab list is as wide as the column, with `More` when the tabs do not fit; the tab panel takes its own height.
- Keyboard and focus: Tab reaches the selected tab, then `More` (when it shows), then the content of the panel. Left, Right, Home, and End move and select among the tabs that show. `More`: Enter, Space, or ArrowDown opens; Escape closes and gives the focus back; a choice moves the focus to the chosen tab. After the auto selection of D4, the focus does not move.
- Screenshots: the page screenshots of `tests/layout.guide.spec.ts` and `tests/style-guide.spec.ts` change. CI gives the new baselines.

## Package Impact

| Package                                       | Published | Bump  | Why                                                                                                                                |
| --------------------------------------------- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-ui`                       | private   | minor | `Tabs` gets `fill` and the menu `More`.                                                                                            |
| `@thrashplay/wishem-renderer-react`           | private   | minor | `Renderer` gets `entities`; new export `drawnEntities`.                                                                            |
| `@thrashplay/wishem-workbench-app`            | private   | minor | The tabs of the left column, the app bar line, the stored tab; the strip is removed.                                               |
| `@thrashplay/wishem-agent`                    | private   | patch | The guide topic `view-api` gives the tab of a workbench tool.                                                                      |
| `@thrashplay/wishem`                          | private   | patch | The installed workbench has the tabs (it holds `workbench-app`).                                                                   |
| other dependents of `ui` and `renderer-react` | private   | patch | No behavior change; named for the gate: `bench`, `product-build`, `three-renderers`, `sample-product`, `trial-game`, `docs-check`. |

No published package changes.

## Rules of the tests

- Unit tests (vitest, jsdom): `fitTabs` with widths, a kept tab, a selected tab at the end, and a `More` that does not fit; `Tabs` with `more` and no width (each tab shows); `drawnEntities` and `Renderer` with `entities`; `workbenchTabs`, `nextSeenTools`, `readLayout` with `tab` and old folds; `Page` with stub views.
- The browser tests (`tests/tabs.guide.spec.ts`, the style guide spec) keep the margin rule: each wait has its own limit, at least 3 times its expected time, and less than the test timeout. Each new or changed browser test runs 5 times before review (3 plain, 2 with `under-load.mjs`).
- The reload of D4 is a restored state: the test of the auto selection selects `Game` before the wish, so the restored tab differs from the selected tab at the reload.
- No test has a signal or an event during a start, so no hold point is needed.

## The test guide

The expected results are the results after the change. Each step runs from the root of the worktree in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. `pnpm --filter @thrashplay/wishem-ui exec vitest run src/components/Tabs.test.tsx src/components/tabs-fit.test.ts`. Result: pass. `fitTabs` with `available` 360 keeps `Game` and `Settings` and gives `More`.
2. `pnpm --filter @thrashplay/wishem-renderer-react exec vitest run src/Renderer.test.tsx src/drawn-entities.test.ts`. Result: pass. The list `b` draws only `b`; a held entity alone draws nothing.
3. `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/workbench-tabs.test.ts src/seen-tools.test.ts src/layout-store.test.ts src/Page.test.tsx`. Result: pass. The page has no group `Workbench views`, the tab list `Workbench` has `Game`, `Packages`, `Settings`, and one tab for each stub tool.
4. `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/tabs.guide.spec.ts`. Result: pass. With the real workbench process of the mode `tool-tabs`: the first page shows `Game` selected; the wish of the scripted agent adds `Lens`, the page reloads, and `Lens` is selected; `Undo last wish` removes `Lens` and `Game` is selected; a typed `12` in `Mirror` stays after `Game` and back; the end of `Tall` scrolls into view while the stage box does not move and `Run` takes a click; `Broken` shows the view error and `Mirror` still draws; with `Panel width` at 520, `More` lists the other tools and Enter, ArrowDown, Enter selects the second; at 800 by 700 each tab panel is usable.
5. `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/project-views.guide.spec.ts`. Result: pass. The project view `Note` draws in the tab `Note`.
6. `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/layout.guide.spec.ts`. Result: pass, except the screenshot comparisons, which CI checks. After a reload, `Packages` is selected.

## Risks / Trade-offs

- [A view in a hidden panel that measures itself gets 0 pixels] → It measures again when its tab shows, through its own `ResizeObserver`. The guide (Task 4) says that a tool panel is hidden while its tab is not selected.
- [One `Renderer` for each tool subscribes to the port] → The number of tools is small (one for each tool of the designer). Each `ViewHost` is memoized.
- [About 20 UI specs reach a workbench view, `Packages`, or `Settings`] → Task 3 adds one helper `selectTab(page, name)` and calls it in each spec; the gate runs all UI specs (`--ui-all`).
- [Open changes that edit `Page.tsx`: #1664 (the app bar build, `PagePartsContext` around `Renderer`), #2147 (reload problems in `BottomDock`), #1662 (the close guard of the type panel), #1640] → The later change merges `main` and puts `PagePartsContext` around the app bar line and each tool `Renderer`. This change does not touch `BottomDock` or the type panel.
- Open `Bug` issues on the same files: #2284 (the pixel view of an asset, plan merged) changes the inspector in `Game`; this change keeps the inspector as it is. #1660 (the CSS of a product view) is about the stage, not the left column; no change.

## Migration Plan

None for a project: the model, the views, and the sidecars do not change. A stored layout record with folds gives no folds and `Game`. Rollback: revert the change; an older page ignores `tab`.
