# Design

## Context

See proposal.md, section Why. These facts of the code shape the design:

- A task result with `newAssets` adds each new asset as an `add-asset` write (`update/src/task-result.ts`). In the construct `play` the write goes to the own store, which is the live model. `productChanges` sends changes from the saved model to the live model only. So the saved model never gets the asset, and Stop drops it.
- `assetItems(model, files)` (`components/assets.ts`) gives the items of the assets section from one model. `AssetList` shows them as a `listbox`, with the badge `Disabled` for a disabled asset.
- #1657 adds the run mode: `ProductTool` reads the part `store` of `stagePortOf(stage)` while `play` runs or is paused and the select `Model` is `Game`. It gives `ProductPanel` the props `live` and `run`, and `ProductPanel` shows the run mark (a `Callout` of the variant `info`). This change uses that run mode. It does not change its gate.

## Goals / Non-Goals

**Goals:**

- Show each run-only asset in the assets section during a run, with a mark.
- Tell the designer, in the run mark, that Stop removes a run-only asset.

**Non-Goals:**

- Keep a run-only asset in the saved model. No button does this.
- Select a run-only asset, or show it in the inspector.
- A mark for a run-only asset in the text of an `asset`, `asset-list`, or `image-list` row. The row shows the short ID, as for a value that no option has.
- A mark for a saved asset that a script removes. A script cannot remove an asset.
- Open Bug #1689 and #1693 touch the asset select and the asset list. This change does not fix them.

## Decisions

### D1: The run mode marks a run-only asset

The issue asks for this decision. The run mode marks the asset. The mark is the badge `Added in run` on the item of the asset in the assets section, and one text in the run mark.

Reason: the live values of #1657 show what the game uses. A new asset is part of the game, so the panel shows it. The badge tells that the saved model does not have it. The badge is a UI text, so a later change can change it at a low cost. This is not a product choice that is hard to change, so the planner decides it and does not open a Question issue.

The look options were: the badge `Added in run`; a dimmed item with a dashed border; an icon. The badge is chosen: the words carry the mark. autonomous-flow.md ("How a change is made") replaces the owner pick of config.yaml, and the look is easy to change later, so no Question issue.

Alternative: show no run-only asset. Rejected: a live `asset` field can name an asset that the designer cannot find.

Alternative: put a run-only asset in its own section. Rejected: one list keeps the count and the long-list rules in one place.

### D2: The run-only items

The pure function `runOnlyItems(saved, live, files)` in `components/assets.ts` gives an `AssetItem` with `runOnly: true` for each asset of `live` whose ID is not in `saved.assets`, in the order of `live.assets`. Its `uses` counts the uses in `live` (`assetUses(live)`). Its label, short ID, and hash come from the live asset, as `assetItems` does. `files` is the part of the asset files of the store `product`. A run-only asset has no path in it, so the label comes from the name or the component types.

`AssetItem` gets the optional field `runOnly?: true`. `assetItems` does not set it.

### D3: The item of a run-only asset

`AssetList` shows `<Badge variant='info'>Added in run</Badge>` for an item with `runOnly`, at the place of the badge `Disabled` (a disabled run-only asset shows both). The option gets `aria-disabled="true"`. A click focuses the option and does not call `onSelect`. Enter and Space do not call `onSelect`. The arrow keys, Home, End, and the Tab stop do not change.

### D4: The panel and the tool

`ProductPanel` gets the prop `liveAssets?: readonly AssetItem[]`. With the source `product`, it gives `AssetList` the items `[...assetItems(model, files), ...liveAssets]`. With the source `workbench`, it ignores `liveAssets`. When `run` has a value and `liveAssets` is not empty, the run mark gets the text of D5 as a second paragraph.

`ProductTool` gives `liveAssets` only in the run mode of #1657, with `useMemo` on the part `store` of the stage and the saved model: `runOnlyItems(saved, live, files.product)`. With no run mode it gives no `liveAssets`.

### D5: The text of the run mark

`An asset with the badge Added in run is in the running game only. Stop removes it.`

The text is in the run mark only, not in each item, because the run mark already holds the rules of the run (D3 of #1657).

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private).

```ts
// components/assets.ts
export interface AssetItem {
  // existing fields: id, label, shortId, enabled, uses, hash?
  /** True for an asset of the live model that the saved model does not have. */
  runOnly?: true
}
export const runOnlyItems: (saved: Model, live: Model, files?: AssetFilesPart) => AssetItem[]

// components/ProductPanel.tsx: new prop of ProductPanelProps
/** The run-only assets. They show after the assets of the model, with the source `product` only. */
liveAssets?: readonly AssetItem[]
```

## UI

The option: the run-only assets go at the end of the one list, with a badge of the variant `info`, the color of the run mark. The words carry the mark, so it is not only a color.

Wireframe of the assets section while the product runs:

```
+--------------------------------------------------------------+
| (i) Running                                                  |
|     Running: the inspector shows live values.                |
|     An edit changes the saved model and the running game.    |
|     An asset with the badge Added in run is in the running   |
|     game only. Stop removes it.                              |
+--------------------------------------------------------------+
| ASSETS                                                     3 |
| [img] hero                                                   |
|       A_5F0E1D2C                                             |
|       2 USES                                                 |
| [img] ring                                                   |
|       A_1A2B3C4D                                             |
|       1 USE                                                  |
| [img] Image  (Added in run)                                  |
|       A_9C8B7A6D                                             |
|       1 USE                                                  |
+--------------------------------------------------------------+
```

States in the style guide (`AssetSpecimens.tsx`, light and dark, each with the axe test):

- An asset list with one run-only item.
- A run-only item that is also disabled (both badges).
- The product panel with the mark `Running` and a run-only item (in the specimens of the product panel of #1657).

Narrow viewport: the badge wraps below the label, as the badge `Disabled` does.

Keyboard and focus: a run-only option is in the arrow-key order. With `aria-disabled="true"`, a screen reader reads it as unavailable. Enter, Space, and a click do not select it.

## Risks / Trade-offs

- [The part `store` changes on each tick, so `runOnlyItems` runs 20 times each second] → It runs only in the run mode, with `useMemo`. It reads the IDs of the assets once for each tick. If the page is slow, report it; do not add a throttle in this change.
- [The bytes of a new image can be missing in the byte index of the page] → The `Thumbnail` shows its fallback, as for each asset with no bytes.
- [A row with a live value that names a run-only asset shows `Keep live value`] → A keep writes an ID that the saved model does not have. This is outside the scope. A follow-up issue for it goes to [WSH] R1 Tech Debt (#11) or to the fix wave of #1657.

## Architecture and README

No change to the architecture document: the product panel already reads the part `store` of the stage link (#1657).

`nodejs/wishem/workbench-app/README.md`, section `## The product panel`: add a bullet: "In the run mode, `ProductTool` gives `ProductPanel` the run-only assets (`liveAssets`): each asset of the live model that the saved model does not have. The assets section shows them after the saved assets, with the badge `Added in run`. They cannot be selected. The run mark then has the text `An asset with the badge Added in run is in the running game only. Stop removes it.`."

## Package Impact

| Package                              | Published or private | Bump  | Why                                                        |
| ------------------------------------ | -------------------- | ----- | ---------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private              | minor | The assets section marks the run-only assets during a run. |
| `@thrashplay/wishem`                 | private              | patch | Ships the workbench app with the run-only asset mark.      |
| `@thrashplay/wishem-docs-check`      | private              | patch | Dependent of the workbench app (devDependency).            |
| `@thrashplay/wishem-three-renderers` | private              | patch | Dependent of the workbench app (devDependency).            |

## The test guide

Add the section `## The run-only assets` to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, after the section of #1657 (`## The live values of the inspector`), before `## What the milestone did not build`. All results are the result after this change.

Product: a copy of `nodejs/wishem/workbench-app/tests/fixtures/run-asset/`. It has the definitions `Ring`, `Glow` (no fields), and `Maker`. It has one asset `ring` (a `Ring` component) and one entity with a `Maker` component. The script `Maker` has the task `make`, which returns `newAssets` with one asset that has one `Glow` component (no `product`). The view `Maker.tsx` has the button `Make`, which calls `wishem.send('make')` (as `tests/fixtures/task-assets/workbench/views/Generator.tsx`).

1. Start the workbench with the copy (command as in "What you need"). Select the model `Game`. Result: the assets section shows `ring`, and the header shows `1`. No badge `Added in run`. (spec: product-panel "No run-only asset with no run mode")
2. Press `Run`, then `Make` on the stage. Result: the item `Glow` with the badge `Added in run` shows after `ring`. The header shows `2`. The run mark has the second paragraph `An asset with the badge Added in run is in the running game only. Stop removes it.` (spec: "The assets section shows the run-only assets during a run", "The run mark tells that Stop removes a run-only asset")
3. Click the item `Glow`, then press Enter and Space on it. Result: the item gets the focus; the selection and the inspector do not change. (spec: "A run-only asset cannot be selected")
4. Press `Pause`. Result: the mark says `Paused`; the item `Glow` and its badge stay.
5. Press `Stop`. Result: the item `Glow` and the second paragraph go away. The header shows `1`. `state.json` of the copy holds the one asset `ring` only. (spec: "No run-only asset with no run mode"; the restored value differs from the live value)
6. Press `Run` again, with no `Make`. Result: no item `Glow`, no second paragraph. Press `Make`. Result: one new item `Glow` with the badge, header `2`.
