# Design

## Context

See `proposal.md` for the reason. #1354 (archived as `2026-12-07-1354-image-list-limit`) added the limit to the field rows. The issue says: "Use the constant `LIST_LIMIT` and the helper of #1354."

State of `main` (b3266374):

- `workbench-app/src/components/list-limit.ts` exports `LIST_LIMIT = 8` and `shownItems(items, showAll)`, which gives `{ shown, first, long }`.
- `workbench-app/src/components/LongListLine.tsx` exports `LongListLine` (props `id`, `count`, `shown`, `open`, `label`, `onToggle`, `onFocusLost`). It draws `<span id={`${id}-shown`}>` with `<shown> of <count> shown` and a quiet `Button` with the text `Show all <count>` or `Show the last 8`, the accessible name `<text> <label>`, `aria-expanded`, and `aria-controls={`${id}-items`}`. Its layout effect cleanup calls `onFocusLost` when the button unmounts while it has the focus.
- `workbench-app/src/components/AssetList.tsx` draws the header (`data-assets-header`: the label `Assets` and `items.length`), then `controls`, then a `<ul>` with one `<li>` for each item, keyed by `item.id`. With no item it draws `controls` and the zero state. It has no state.
- `ProductPanel.tsx` draws `<section aria-label='Assets' data-assets>` with `<AssetList items={assetItems(model)} bytesUrl={bytesUrl} controls={<ImportControls {...imports} />} />`. `assetItems` keeps the order of `model.assets`. The select `Model` changes `source` (`workbench` or `product`). The list is not keyed, so a state in it stays across a change of `source`.
- `core/src/store.ts`: `store/add-asset` appends the asset unless the payload has an `index`. Each candidate of a generator is added with no `index`, so the newest assets are last.
- `ImportControls` draws `Import PNG` (disabled with no `onFiles`), the results in a `status` element, and `Clear results` when there are results.
- The Playwright tests `tests/import.guide.spec.ts` and `tests/import-files.guide.spec.ts` count the assets with `[data-assets] [data-asset-uses]` and expect `before + N`. Step 6a of `import-files.guide.spec.ts` imports 20 files, so it expects at least 20 items.

## Goals / Non-Goals

**Goals:** the limit in the assets section, the toggle, the state rules, the focus rule, the style guide specimens, the unit tests, the test guide in the browser, and the import tests that count by the header.

**Non-Goals:**

- A change of `LIST_LIMIT`, `shownItems`, or `LongListLine`. They are reused as they are.
- The entity list. It lists entities, and a generator does not add an entity.
- The results of the import. They are limited to 20 files by the import (#894).
- A guide line in `view-api`. The assets section is not a view, and the agent does not draw it.
- A sort of the assets. The section keeps the order of the model.

## Decisions

### D1: The last 8 assets in the order of the model

`AssetList` calls `shownItems(items, showAll)` and draws `shown`. The store appends each new asset, so the hidden assets are the oldest. An asset that a client adds with an `index` keeps its place in the model. The section shows it only when it is in the last 8. Alternative: sort by the time of the add. Rejected: the model has no time of an add, and the order of the model is what the section showed before.

### D2: The line, the text, and the header

- The line is `LongListLine` with `id` from `useId()`, `count={items.length}`, `shown={shown.length}`, `open={showAll}`, and `label='assets'`. Names: `Show all 23 assets`, `Show the last 8 assets`.
- Place: The line is in a `<div className='px-4 py-1'>` after `controls` and directly above the `<ul>`. The line is where the hidden assets would be. The button does not move when it is activated.
- The `<ul>` gets `id={`${id}-items`}`, and `aria-describedby={`${id}-shown`}` when the line shows.
- The header keeps `items.length`, the number of all assets. Alternative: the number of shown items. Rejected: the header is the size of the model, and the count text gives the shown number.

### D3: The state of the toggle

`const [showAll, setShowAll] = useState(initialShowAll ?? false)`. When `items.length <= LIST_LIMIT` and `showAll` is true, the list sets `showAll` to false in render (a compare of the count, not an effect), as D5 of #1354 does. `ProductPanel` gives the list `key={source}`, so a change of the select `Model` mounts a new list in the state "last 8". A value change with more than 8 assets keeps `showAll`.

### D4: The focus when the button goes away

The section has no button `Clear`. When `onFocusLost` of the line runs, the list sets a ref. A layout effect of the list then focuses the first `button:not(:disabled)` in its root element (`Import PNG` in the panel), or, when there is none, the root element itself. The root `div` gets `tabIndex={-1}` and `outline-none`: it is a target of the program only, not a Tab stop. Alternatives: the header label (absent in the zero state), and a prop with a focus target from `ProductPanel` (more props for one rule). Rejected for these reasons.

### D5: The test of the import counts by the header

`tests/import-support.ts` gets `assetCount(page)`: the number in the second `span` of `[data-assets-header]`, or 0 when the header is absent. `import.guide.spec.ts` and `import-files.guide.spec.ts` use it in place of the count of `[data-asset-uses]`. `tests/import-support.ts` also gets `showAllAssets(page)`: it clicks `Show all <n> assets` when the button is present, with its own `WAIT` limit. `import.guide.spec.ts` calls it after each `openPage` and before each `itemOf` of the start asset. `itemOf` of a new asset needs nothing; `itemOf` of the start asset calls `showAllAssets` first, because `import-files.guide.spec.ts` leaves more than 8 assets. `asset-list.limit.guide.spec.ts` scopes `countText` to the row `outputs`, because the assets section also shows a count text while that test runs (`8 of 23 shown`).

### D6: The specimens

`LongListSpecimens.tsx` gets three specimens after the ten of #1354: "Asset list, long" (20 items), "Asset list, long, all shown" (10 items, `initialShowAll`), and "Asset list, long, narrow" (20 items in a box `w-[320px] max-w-full`, `data-testid='asset-section-long-narrow'`). The items reuse `specimenItems` and `longItems` of `AssetSpecimens.tsx` for the first four, and generated items with `RING_HASH` and `WIDE_HASH` for the rest (short IDs `a_5f0e1d10` and up). No specimen has `controls`. The specimens of `AssetSpecimens.tsx` and `Narrow.tsx` hold 4 items or fewer, so their screenshots do not change.

## Interfaces

All in `workbench-app` (private). No contract between packages changes.

```ts
// src/components/AssetList.tsx
export interface AssetListProps {
  items: readonly AssetItem[]
  bytesUrl: (hash: string) => string
  /** Drawn below the header, or above the zero state. */
  controls?: ReactNode
  /** The first state of a long list: all items shown. For the style guide and the tests. */
  initialShowAll?: boolean
}
export const AssetList: (props: AssetListProps) => ReactElement
```

```ts
// tests/import-support.ts
/** The number of assets in the header of the assets section, or 0 with no header. */
export const assetCount: (page: Page) => Promise<number>
```

## UI

The look reuses the catalog and the line of #1354: `Button` (quiet), the count text in `text-ui` and `fg-muted`. No new token and no new component.

Assets section of the panel, 23 assets, closed (column of 288 pixels):

```
ASSETS                               23
[Import PNG]
8 of 23 shown   [Show all 23]
┌────┐ Image  a_00000210
│ ▓▓ │ 0 USES
└────┘
... (8 items: the assets 16 to 23)
```

Open: `23 of 23 shown   [Show the last 8]` and 23 items.

- States: no line (8 assets or fewer, also the zero state); closed; open. With results of an import, the results stay between `Import PNG` and the line. Light mode and dark mode.
- Narrow viewport: the line wraps (`flex-wrap` of `LongListLine`). Below 768 pixels the section has the full width. The specimen at 320 pixels checks it.
- Keyboard and focus: Tab order `Import PNG`, `Clear results` (with results), the button of the long list, then the inspector. An item is no Tab stop. Enter and Space activate the button (native), and the focus stays on it. D4 gives the focus when the button goes away.
- Style guide: D6. The screenshots `tests/__screenshots__/components-long-lists-{light,dark}.png` change. No other screenshot changes.

## Package Impact

| Package                              | Published | Bump  | Changeset                                                 |
| ------------------------------------ | --------- | ----- | --------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | no        | minor | `1355-01-recent-assets`: the last 8 assets of the section |
| `@thrashplay/wishem`                 | no        | patch | `1355-02-dependents`: the dependents of `workbench-app`   |
| `@thrashplay/wishem-docs-check`      | no        | patch | `1355-02-dependents`                                      |
| `@thrashplay/wishem-three-renderers` | no        | patch | `1355-02-dependents`                                      |

No change is breaking. No package, process, relationship, or import between packages changes, so the architecture document does not change. `render.mjs --check` still runs.

## Tests and fixtures

- Unit tests (`AssetList.test.tsx`, new `describe('a long list')`): 0, 8, 9, and 20 items; the header number; the order of the shown items (the last 8); `aria-expanded`, `aria-controls`, `aria-describedby`, and the names `Show all 20 assets` and `Show the last 8 assets`; `initialShowAll`; the state kept at 20 to 21 items; the reset at 3 then 20 items; the focus after Enter; the focus to the first enabled button of `controls` when the button goes away (rerender with 3 items); the focus to the root with no `controls` and with a disabled button only. `ProductPanel.test.tsx`: a change of `source` and back shows the last 8 again.
- Playwright: the new file `tests/assets-section.limit.guide.spec.ts` (project `asset-list`, server `--asset-list`, port 4202). Add it to the `testMatch` list of the project. No new port and no new e2e mode. The test rewinds, in a `finally`, to the sequence number before its first input, and closes its link client in the same `finally`. The asset IDs of the test differ from the IDs of `asset-list.limit.guide.spec.ts`.
- Import tests: `tests/import-support.ts` gets `showAllAssets(page)` (D5). It clicks `Show all <n> assets` when the button is present, with its own `WAIT` limit. `import.guide.spec.ts` calls it after each `openPage` and before each `itemOf` of the start asset.
- Limits: the file uses `WAIT = 4_000` as `asset-list.limit.guide.spec.ts` (at least 3 times the expected 1 s), each wait has its own limit, and `test.setTimeout` is the sum of the limits plus 20 %, written in a comment. The rewind targets a state with 3 assets against 24 at the time of the rewind. No test sends an event during a start, so no hold point is necessary.
- Five runs: the implementer runs the new file and each changed import file 5 times, 3 plain and 2 with `under-load.mjs`, and reports each result line. Run with Node.js 24 (`/usr/bin/env node`). Break the code once (for example `LIST_LIMIT = 9`), show the failing run of the new file, and restore it.

## The test guide

The results are the results after the change: `main` shows each asset. Automated: steps 1 to 5 are `tests/assets-section.limit.guide.spec.ts`. Run from `nodejs/wishem/workbench-app`.

1. Start `node scripts/e2e-server.ts --asset-list` and open `http://127.0.0.1:4202/`. With a link client (`openLink` on `ws://127.0.0.1:4202/link`), read the number of assets of the part `store` (3). Send 20 `store/add-asset` inputs, each with an `Image` component and `RING_HASH`. Select `Workbench` in `Model`. Result: the header of the section shows `23`, the section shows 8 items (the added assets 13 to 20), the text `8 of 23 shown`, and the button `Show all 23 assets` with `aria-expanded="false"`.
2. Focus `Import PNG`, press Tab, and press Enter. Result: the focus is on the button, the section shows 23 items and `23 of 23 shown`, and the button is `Show the last 8 assets` with `aria-expanded="true"`. The link client sees no new applied input.
3. Send one more `store/add-asset`. Result: 24 items, `24 of 24 shown`, and the new asset last, with no reload.
4. Select `Product` in `Model`, then `Workbench`. Result: 8 items, `8 of 24 shown`, and `Show all 24 assets`. Focus the button and press Enter. Result: `24 of 24 shown`, and the focus stays on the button.
5. Send `hub/rewind` to the sequence number before the first `add-asset` of step 1. Result: the section shows the 3 items that it showed before step 1, no count text, no button of a long list, and the focus is on `Import PNG`.

The style guide steps (screenshots, axe, and the narrow specimen at 390 pixels) run in `tests/style-guide.spec.ts`. The import steps run in `tests/import.guide.spec.ts` and `tests/import-files.guide.spec.ts` with the header count.

## Open work in the same files

- PR #1393 (`1378-review-finding-lint-rules`) changes `ProductPanel.tsx`, `playwright.config.ts`, `tests/style-guide.spec.ts`, and other Playwright files of `workbench-app`, and adds lint rules for comments and test waits. Text merge: the second change to merge rebases and keeps both texts. When #1393 merges first, the new test file obeys its rules.
- No other open OpenSpec change and no other open pull request touches these files.

Open `Bug` issues of the same files or behavior:

- #1301 (the browser tests of one server fail together): the new test runs on the server `--asset-list` with two other files. It rewinds to its start in a `finally`, so the other files find the state that they expect. This change does not fix #1301.
- #1374 (Vite cache folders): the new test starts no new server. No change.
- #1297 (a removal of an asset file): this change removes no asset and writes no file. No change.

## Risks / Trade-offs

- [A test of a different server counts the items of the section and the server holds more than 8 assets] → The implementer runs each project whose tests read `[data-assets]` (`bytes`, `import`, `asset-list`, `image-list`, `product`, `style-guide`) and reports each failure.
- [An asset added with an `index` before the last 8 does not show] → The header number and the count text change, and `Show all` shows it. D1 gives the reason.

## Migration Plan

None. No model, input, or file changes.
