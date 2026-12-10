# Design

## Context

See proposal.md for the motivation. The current state on `main` (e94a66e6b):

- `AssetList` (`workbench-app/src/components/AssetList.tsx`) draws a plain `ul` of read-only items. Each item has the `Thumbnail` of the toolkit (48 pixels), the label, the badge `Disabled`, the short ID, and the uses. A long list shows the last 8 items with `LongListLine`. The component moves the focus to the first enabled button of the section, or to its root `div` (`tabIndex={-1}`), when the button of the long list goes away.
- `EntityList` is a `nav` of buttons with `aria-current`, a bar in `accent`, and the name in `accent-text`.
- `EntityInspector` draws the zero state, or the heading, the full ID, `EnabledBox` (`Entity enabled`), and one `fieldset` for each component with `FieldRow`s, the type button, and the callouts of a fault and of a wait.
- `ProductPanel` builds the inspected entity from the model, and maps each change of the inspector to a `ProductChange`. `ProductTool` holds `selected: Id | undefined` and `source`, sends `${store}/${operation}`, reports `[]` or `["<source>:<entity ID>"]` with `onSelection` for the wish box, and moves the focus to the `nav` when the selected entity goes away while the focus is in the inspector.
- `core` needs no change. `findComponent` of the store looks in `entities` and in `assets`, so `set-field`, `clear-field`, `add-reference`, `remove-reference`, and `set-component-enabled` already change a component of an asset. `set-asset-enabled` (`SetAssetEnabledPayload { asset, enabled }`, exported) changes the flag of an asset.
- The byte index (`ByteEntry { mediaType, size, width?, height? }`) is the part `product-bytes` for the store `product` and the part `bytes` for the store `store` of the workbench construct. The page can read both parts through its port. The page code (`src/`) does not import `host-nodejs` (a Node.js package), so it uses the literal IDs `product-bytes` and `bytes`.
- `--asset-list` of `scripts/e2e-server.ts` gives a workbench model with the assets `a_1fffffff` (`first`, 2 by 2 pixels, 1 use), `a_2fffffff` (`second`, 1 use), `a_3fffffff` (`third`, 0 uses), and a copy of the sample product, whose type `Image` has the field `bytes` that accepts `image/*`.

## Goals / Non-Goals

**Goals:**

- An asset can be selected with the mouse and with the keyboard. The inspector shows it and changes its fields and its flag.
- One selection owner for the panel, so #1907 can add the actions to the selected asset.

**Non-Goals:**

- Rename, replace, remove, the row menu, F2, and Delete (#1907, which needs #1904 and #1906).
- An asset in the selection of a wish. The agent guide names only `<target>:<entity ID>`. A follow-up issue can add assets (reported).
- The callouts of a script fault and of a wait, and the live values of #1657, for an asset. Scripts run on entities.
- A change of `EntityList` to a listbox.

## Decisions

### D1: The asset list is a listbox with a roving focus

- `ul role='listbox' aria-label='Assets'`, with `aria-describedby` of the count text for a long list, as now. Each shown item is `li role='option' aria-selected={true|false} data-asset-option={id}`. The thumbnail stays decorative.
- One option has `tabIndex={0}` (the tab stop); each other option has `-1`. The tab stop is the selected option when it is shown, else the option of the state `active` (the last option that had the focus) when it is shown, else the first shown option.
- `onKeyDown` of the listbox: `ArrowDown` and `ArrowUp` focus the next and the previous shown option, with no wrap. `Home` and `End` focus the first and the last shown option. `Enter` and ` ` call `onSelect(id)` of the option with the focus, and prevent the default (no scroll for Space). Each handled key prevents the default. A focus sets `active`.
- A click calls `onSelect(id)` and focuses the option.
- With no `onSelect` (a specimen), the keys still move the focus, and Enter, Space, and a click do nothing.
- The option with the focus can go away (the long list closes, a rewind, a removal). An option sets the ref `optionFocusLost` when it gets `blur` with `relatedTarget === null` while it is not connected, as `LongListLine` does. A `useLayoutEffect` then focuses the tab stop option, or the root `div` when no option is shown.
- The existing focus rule of the long list button does not change.
- Why a listbox and not buttons as in `EntityList`: the issue asks for the arrow keys, Home, and End, and the ARIA listbox gives one tab stop for a list that can hold many assets. A move does not select, because a selection changes the inspector and #1907 adds actions to it.

### D2: The look of the selected option

The same classes as the selected item of `EntityList`: `border-s-2 border-accent` (else `border-transparent`), the label in `text-accent-text` (else `text-fg`), `hover:bg-ground`, `cursor-pointer`, and the focus ring `focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`. No new token.

### D3: The large thumbnail

`Thumbnail` of `ui` gets `size?: 'small' | 'large'` (default `small`). `small` keeps `size-12` (48 pixels). `large` uses `size-32` (128 pixels). The texts `no image` and `not shown` keep their classes. Each state of the thumbnail works in each size.

### D4: The asset header in the inspector

- A new component `AssetHeader` (`workbench-app/src/components/AssetHeader.tsx`) draws the large thumbnail and a `dl` with the terms `Media type`, `Size`, `Uses` (mono labels in `fg-muted`) and their values (UI text in `fg`). It is `flex flex-wrap gap-4 px-4 py-2`, so the `dl` goes below the picture when the column is narrow.
- `headerFacts(hash, entry, uses)` in `src/components/assets.ts` gives the three texts: no hash gives `none` and `none`; a hash with no entry gives `unknown` and `unknown`; an entry with no `width` or no `height` gives its media type and `unknown`; else `<mediaType>` and `<width> × <height> px` (the sign `×` is U+00D7). Uses: `1 use` or `<n> uses`, as `AssetList`.
- `EntityInspectorProps` gets `asset?: AssetHeaderProps`. With `asset`, the inspector is the inspector of an asset: the heading is `entity.name` (the label of the asset), then the full ID, then `AssetHeader`, then `EnabledBox` with the name `Asset enabled`, then the groups. The groups are the same code as for an entity. `fault` and `waits` are not given for an asset.
- The zero state text is `Select an entity or an asset to change it.`

### D5: One selection owner in ProductTool

- `ProductTool` holds `selected: PanelSelection | undefined` with `PanelSelection = { kind: 'entity' | 'asset'; id: Id }`. A selection of one kind replaces the other. `onSource` clears it.
- When the selected thing does not exist in the model of the panel, the tool clears the selection (as now for an entity). The ref `lastKind` keeps the kind of the cleared selection. The focus effect moves the focus, when it was in the inspector, to the `nav` for an entity, and for an asset to the tab stop option of `[data-assets] [role=listbox]`, else to the root of the asset list (`[data-assets] > div`).
- `onSelection` reports `["<source>:<id>"]` only for an entity, and `[]` for an asset.
- `ProductPanel` gets `selectedAsset?: Id`, `onSelectAsset?: (id: Id) => void`, and `assetEntry?: ByteEntry`. It keeps `selected` and `onSelect` for the entity, so each existing caller and specimen works with no change. It gives `selected={selectedAsset}` and `onSelect={onSelectAsset}` to `AssetList`. With `selectedAsset` of an asset that exists, the panel builds the inspected asset with the same code as an entity (`inspectedOwner`, extracted from the current code), its label (`assetLabel` with the paths), and `asset={{ hash, bytesUrl, entry: assetEntry, uses }}`. The `key` of the inspector is `entity:<id>` or `asset:<id>`.
- `ProductChange` gets `{ operation: 'set-asset-enabled'; payload: SetAssetEnabledPayload }`. `ProductTool` sends it as `${store}/set-asset-enabled` with the subject `the flag`, as each `-enabled` operation now.

### D6: The read of one byte entry

- `useByteEntry(port, partId, hash)` in `src/tools/use-byte-entry.ts` uses `useSyncExternalStore` with the snapshot `byteEntryOf(read()[partId], hash)`. `byteEntryOf(part, hash)` in `src/components/assets.ts` gives the entry when the part is an object, the entry is an object, `mediaType` is a string, and `width` and `height` are positive integers or absent (an entry that is not valid gives `undefined`; a bad `width` gives an entry with no size). It returns the same object while the entry is the same object, so a change of a different hash draws nothing again.
- `ProductTool` calls it with `partId` `product-bytes` for `Game` and `bytes` for `Workbench (tools)`, and with the hash of `assetImageHash` of the selected asset (or `undefined`, which gives `undefined` and reads no entry).

### D7: The browser test has its own server

The test guide changes the product (an import, a hand edit, a removal), so it does not share the server `asset-list` with `tests/asset-list.guide.spec.ts`. `tests/asset-select.guide.spec.ts` starts `scripts/e2e-server.ts --asset-list --port <port>` itself, as `tests/names.guide.spec.ts` does, and stops it with SIGTERM and a kill of its process group in a `finally`. `tests/e2e-urls.ts` gets the name `asset-select` (a port only, no entry in `servers` of `playwright.config.ts`). `playwright.config.ts` gets the project `asset-select` with `testMatch: 'asset-select.guide.spec.ts'`. The fixture `tests/fixtures/import/drop/hero.png` is a copy of `tests/fixtures/import/product/assets/ring.png` (2 by 2 pixels).

## Interfaces

```ts
// ui: src/components/Thumbnail.tsx
export interface ThumbnailProps {
  hash?: string
  bytesUrl: (hash: string) => string
  initial?: 'loading' | 'not-shown' | 'held'
  /** Default: `small` (48 pixels). `large` is 128 pixels. */
  size?: 'small' | 'large'
}

// workbench-app: src/components/AssetList.tsx
export interface AssetListProps {
  items: readonly AssetItem[]
  bytesUrl: (hash: string) => string
  controls?: ReactNode
  initialShowAll?: boolean
  selected?: Id
  onSelect?: (id: Id) => void
}

// workbench-app: src/components/assets.ts
export const byteEntryOf: (part: unknown, hash: string | undefined) => ByteEntry | undefined
export interface HeaderFacts {
  mediaType: string
  size: string
  uses: string
}
export const headerFacts: (hash: string | undefined, entry: ByteEntry | undefined, uses: number) => HeaderFacts

// workbench-app: src/components/AssetHeader.tsx
export interface AssetHeaderProps {
  hash?: string
  bytesUrl: (hash: string) => string
  entry?: ByteEntry
  uses: number
}
export const AssetHeader: (props: AssetHeaderProps) => ReactNode

// workbench-app: src/components/EntityInspector.tsx (new prop)
export interface EntityInspectorProps {
  // ...each current prop
  /** With a value, the inspector shows an asset: the header, and `Asset enabled`. */
  asset?: AssetHeaderProps
}

// workbench-app: src/components/ProductPanel.tsx
export type ProductChange =
  | { operation: 'set-field'; payload: SetFieldPayload }
  | { operation: 'add-reference' | 'remove-reference'; payload: ReferencePayload }
  | { operation: 'set-entity-enabled'; payload: SetEntityEnabledPayload }
  | { operation: 'set-component-enabled'; payload: SetComponentEnabledPayload }
  | { operation: 'set-asset-enabled'; payload: SetAssetEnabledPayload }
export interface ProductPanelProps {
  // ...each current prop
  selectedAsset?: Id
  onSelectAsset?: (id: Id) => void
  /** The byte entry of the picture of the selected asset. */
  assetEntry?: ByteEntry
}

// workbench-app: src/tools/ProductTool.tsx
export interface PanelSelection {
  kind: 'entity' | 'asset'
  id: Id
}

// workbench-app: src/tools/use-byte-entry.ts
export const useByteEntry: (port: PortReader, partId: string, hash: string | undefined) => ByteEntry | undefined
```

## Data Model

No persisted schema changes. The new page type:

```mermaid
classDiagram
  class PanelSelection {
    kind: entity | asset
    id: Id
  }
  class ProductTool
  class Entity
  class Asset
  class ByteEntry {
    mediaType: string
    width?: number
    height?: number
  }
  ProductTool --> "0..1" PanelSelection : holds
  PanelSelection ..> Entity : names (kind entity)
  PanelSelection ..> Asset : names (kind asset)
  Asset ..> ByteEntry : picture hash
```

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant L as AssetList
  participant T as ProductTool
  participant H as Workbench hub (link)
  D->>L: click, Enter, or Space on an option
  L->>T: onSelectAsset(id)
  T->>T: selected = {asset, id}; onSelection([])
  T->>H: read product-bytes[hash] (useByteEntry)
  T-->>D: inspector with the header
  D->>T: clear Asset enabled
  T->>H: product/set-asset-enabled {asset, enabled: false}
  alt accepted
    H-->>T: part product changes
    T-->>D: badge Disabled in the row
  else refused
    H-->>T: outcome with a reason
    T-->>D: alert "The change is not saved. <reason>"
  end
```

## Failure Modes

| Failure                                         | Behavior                                                             | Recovery                                |
| ----------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| The store refuses an input of the asset         | The row or the check box shows its current alert                     | The designer changes the value again    |
| No input port (the link is down)                | Each control of the inspector is disabled; a selection works         | A new link enables them                 |
| The selected asset is removed by another client | The selection clears; the focus goes to the asset list (D5)          | None needed                             |
| The byte index has no entry or a bad entry      | `unknown`, or no size (D4, D6)                                       | A later `bytes/add` fills it, no reload |
| The bytes of the picture do not load            | The large thumbnail shows `not shown`; the facts come from the index | A new link loads it again               |

Each input is the existing store input. A selection sends no input, so a repeated selection has no effect.

## UI

The issue settles the parts of the header. The chosen place: the header is above the groups, with the picture at the start and the facts at its side (the options are in `design-record.md`).

```text
wide (inspector column)                               narrow (390 px)
hero                                                  hero
A_7F3C...-FULL-ID                                     A_7F3C...-FULL-ID
+------------+  MEDIA TYPE  image/png                 +------------+
|            |  SIZE        2 × 2 px                  |  picture   |
|  picture   |  USES        0 uses                    |  128 px    |
|  128 px    |                                        +------------+
+------------+                                        MEDIA TYPE  image/png
[x] Enabled                                           SIZE        2 × 2 px
Image  C_1234ABCD                                     USES        0 uses
  [x] Enabled                                         [x] Enabled
  bytes  BYTES  [sha256-...........]  Clear           ...

assets section
ASSETS                         3
[Import PNG]
| [img] first     A_1FFFFFFF  1 USE      <- selected: accent bar, label in accent-text
  [img] second    A_2FFFFFFF  1 USE
  [img] third     A_3FFFFFFF  0 USES
```

- Components: `Thumbnail` gets the size `large` (D3). `AssetHeader` is new and is built only from catalog parts (`Thumbnail`, mono labels, UI text). `AssetList` gets the selected and focus states (D2). No new token.
- States: the selected option, the focus ring, hover; the header with an image, with no image (`no image`, `none`), loading (the empty square), and `not shown`; the check box `Asset enabled` in its saving and not-saved states (the states of `EnabledBox`); disabled controls with no input port; light and dark.
- Style guide specimens (spec "The style guide shows the asset selection and the asset inspector"): "Thumbnail, large" in each state (group `assets`), "Asset list, selected" and "Asset list, selected, focus" (the focus with `Forced state='focus'` on the third option) in the group `assets`, "Inspector, an asset" and "Inspector, an asset, no image" in the group `assets`, and "Product panel, asset selected" in the group `product`. The screenshots of the groups `assets` and `product` change. The baseline of the group `long-lists` changes only if the look of an item changes (the transparent bar adds 2 pixels at the start of each option); the implementer reports it.
- Narrow viewport: the `dl` wraps below the picture; no horizontal scroll at 390 pixels.
- Keyboard and focus: D1 and D5. Tab order of the assets section: `Import PNG`, the button of a long list, the tab stop option.

## Package Impact

| Package                                                    | Published or private | Bump  | Why                                                                 |
| ---------------------------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------- |
| `@thrashplay/wishem-ui`                                    | private              | minor | `Thumbnail` gets the prop `size`.                                   |
| `@thrashplay/wishem-workbench-app`                         | private              | minor | The selection of an asset and the asset inspector.                  |
| Each dependent of `ui` or `workbench-app` (the list below) | private              | patch | Dependents. The gate runner checks the list with `review-gate.mjs`. |

The dependents: `@thrashplay/wishem-agent` (ui), `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem` (workbench-archive). No published package changes. Changesets: one for `ui`, one for `workbench-app`, and one for the dependents.

The architecture document (`nodejs/wishem/docs/architecture/README.md` and `render.mjs`) gets the new read of the product panel (one entry of `product-bytes` or `bytes`) and the new input `<store>/set-asset-enabled`. Task 4 renders the SVGs again. No process, container, or package dependency changes.

## Tests and fixtures

- `ui`: `Thumbnail.test.tsx`: `large` gives the class of 128 pixels in the states loading, shown, `no image`, and `not shown`; the default stays 48 pixels.
- `workbench-app` unit tests:
  - `AssetList.test.tsx`: the roles and `aria-selected`; one tab stop and its rule (selected, active, first); Down, Up, Home, End, and the ends; Enter and Space call `onSelect` one time; a click; a move does not select; with no `onSelect` nothing is called; the focus after the focused option goes out of the shown items (long list closes) and after all items go.
  - `assets.test.ts`: `byteEntryOf` (no part, not an object, no entry, bad `mediaType`, bad `width`, the same object for the same entry) and `headerFacts` (each case of D4).
  - `AssetHeader.test.tsx` and `EntityInspector.test.tsx`: the header, `Asset enabled`, the groups of an asset, no callouts, and the new zero state text.
  - `ProductPanel.test.tsx`: the inspected asset, the key, the label with paths, `set-asset-enabled`, a set-field of an asset component.
  - `ProductTool.test.tsx` and `ProductTool.assets.test.tsx`: one selection owner (entity to asset and back), `onSelection` gives `[]` for an asset, a change of the select clears it, a removal clears it and moves the focus to the asset list, a late `product-bytes/add` fills the header, an add of a different hash keeps the header, `store/set-asset-enabled` for the workbench model.
- Each test with the old zero state text changes: `README.md`, `tests/product.spec.ts`, `tests/refs.guide.spec.ts`, `tests/style-guide.spec.ts`, `src/components/ProductPanel.test.tsx`, `src/components/EntityInspector.test.tsx`, `src/tools/ProductTool.test.tsx`. The milestone documents `docs/milestones/a4-workbench.md` and `a6-distribution.md` describe released milestones; they keep their text.
- `tests/style-guide.spec.ts`: the new specimen names, the axe checks, and the narrow check of "Inspector, an asset" (no horizontal scroll at 390 pixels).
- Playwright `tests/asset-select.guide.spec.ts` (project `asset-select`) does the steps 1 to 8 of the test guide. Each wait has its own limit of at least 3 times the expected time, below the test timeout; `test.setTimeout` is the sum of the limits plus 20 %, written in a comment. The server is stopped and its process group killed in a `finally`, on a pass and on a failure. The removal in step 8 restores no value. No step sends an event during a start, so no hold point is needed.
- Five runs: each new or changed test with real processes or a browser runs 5 times, 3 plain and 2 with `under-load.mjs`, and the report gives each result line. A browser test written after its code is broken once on purpose (for example `onSelect` not called on Enter), and the report shows the failing run.

## The test guide

The results are the results after the change: on `main` the asset rows cannot be selected. The unit tests of `ProductTool` show that the selection of a wish is empty while an asset is selected (no step sends a wish, because a wish starts the agent). Automated: steps 1 to 8 are `tests/asset-select.guide.spec.ts`. Run from `nodejs/wishem/workbench-app`, with `PORT=4821` (a free port; not 4771 to 4773 and not in `docs/flow/ports.md`).

1. Start `node scripts/e2e-server.ts --asset-list --port "$PORT"` and open `http://127.0.0.1:$PORT/`. In a second terminal, copy the path from the line `e2e-server: new folder <path>` that ends in `.e2e-asset-list-product-<id>`, and set P to it. Result: the assets section of `Game` shows `No assets yet.`, and the inspector shows `Select an entity or an asset to change it.`
2. Press `Import PNG` and select `tests/fixtures/import/drop/hero.png`. Result: the result line shows `hero.png` imported, and the assets section shows the item `hero` with its short ID and `0 uses`, with no reload.
3. Click the item `hero`. Result: the option has `aria-selected="true"` and the accent bar. The inspector shows the heading `hero`, the full ID, the picture at 128 pixels, `Media type` `image/png`, `Size` `2 × 2 px`, `Uses` `0 uses`, the check box `Asset enabled` (checked), and the group `Image` with the row `bytes` and the hash of `hero.png`.
4. Click the entity `Counter, Color` in the entity list, and then click `hero` again. Result: first the inspector shows `Counter, Color` and no asset option is selected; then the inspector shows `hero`, and no entity item has `aria-current`.
5. Clear the check box `Asset enabled`. Result: the hub records one `product/set-asset-enabled` with the ID of `hero` and `enabled` `false`, and the item `hero` shows the badge `Disabled`. Check the box again. Result: the badge goes.
6. Save the bytes of `tests/fixtures/import/drop/Gold Ring.png` over the asset file in one step: `cp "tests/fixtures/import/drop/Gold Ring.png" "$P/assets/hero.png.tmp" && mv "$P/assets/hero.png.tmp" "$P/assets/hero.png"`. Result: with no reload, the picture changes, `Size` shows `3 × 1 px`, and the row `bytes` shows the new hash.
7. Select `Workbench (tools)` in `Model`. Result: no asset is selected, and the inspector shows the zero state. Press Tab until the focus is on the first option of the asset list (`first`), press Down, then Up, then Enter. Result: the focus moves to `second` and back to `first`; Enter selects `first`, and the header shows `image/png`, `2 × 2 px`, and `1 use`.
8. Select `Game` again and select `hero`. Move the focus into the inspector (the row `bytes`). In `$P/state.json`, remove the asset of `hero` from `assets`, and save. Result: the inspector shows the zero state, the assets section shows `No assets yet.`, and the focus is in the assets section.

Stop the server with Ctrl+C. The server removes its folders.

## Open work in the same files

- #713 (change `713-add-remove-entities-components`, plan PR #1800): changes `ProductPanel`, `ProductTool`, `EntityInspector`, and the focus after a removal. When it merges first, the selection of a new entity uses `PanelSelection` of D5 (`{ kind: 'entity', id }`). The second change to merge rebases and keeps both.
- #1649 (change `1649-edit-component-types`): adds a section to the panel. Text merge only.
- #1650 (change `1650-import-jpeg-webp`): modifies "The long asset list with a keyboard and a screen reader" (`Import PNG` becomes `Import images`). The second change to archive merges both texts: the new button name and the tab stop option. Step 2 and step 7 of the test guide use the button name of `main` at the run.
- #1657 (change `1657-inspector-live-values`): modifies "The parts that the product panel reads" (adds `constructs` and the stage part, keeps `bytes` and `product-bytes` out) and adds props to `EntityInspector`. The second change to archive merges the requirement: the reads of #1657 plus the byte indexes for the asset header only (spec "The header reads one entry of the byte index"). The live values apply only to an entity.
- #1904 (plan PR #1912) changes `core` and `assets.ts` (`assetLabel` stays as is by ruling R3). No conflict in behavior.
- #1907 builds on this change: it needs `PanelSelection` and the asset inspector.
- Open `Bug` issues on the same files: #1738 and #1731 (a check box and a select of a field: focus and a refused choice) apply also to the field rows of an asset, because the rows are the same; this change does not fix them. #1693 (the 320 px scroll check of `tests/asset-list.guide.spec.ts`) is in a file that this change does not change. #1689 (the closed asset select) is in a different control.

## Risks / Trade-offs

- [The option gets a transparent bar of 2 pixels, so the items move 2 pixels] → The baselines of the groups `assets`, `product`, and `long-lists` change. The implementer updates them in the task that changes the look and reports each changed baseline.
- [A test that finds the asset items by `role='listitem'`] → It changes to `option`. The implementer lists each such test.
- [The wish has no selection for an asset] → A designer who selects an asset and then wishes gets no selection. Reported as a follow-up.

## Migration Plan

None. No file of a model folder changes. A reload of the page gets the new panel.
