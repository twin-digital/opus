# Design

## Context

- The select of an `asset` field is a native `<select>` in the `component`/`asset` branch of `FieldRow` (`nodejs/wishem/workbench-app/src/components/FieldRow.tsx`, `isAsset`). Its class is `controlClass w-full`, plus `truncate` for an asset (#1746). The native arrow of the select draws in the `color` of the select.
- The text of an asset option is `<label> · <short ID>` (`assetText` of `assets.ts`). `splitText` of `FieldRow.tsx` gives `{ name, short }` from such a text. The list items of `reference-list` and `asset-list` use it: the name in UI text, and the short ID as the mono label `font-mono text-label font-medium text-fg-muted uppercase`.
- The text of the selected option is one of these: the `text` of the listed option; `reference.text` for a value that is not listed (when `known === value`); or `shortId(selected)`.
- The specimen "Field row, asset, long name" (`ProductPanelSpecimens.tsx`) shows a long label in a box of 192 pixels (`w-48`). `tests/style-guide.spec.ts` checks that its closed text is cut.

## Goals / Non-Goals

**Goals:**

- The short ID of the selected asset stays visible in the closed select of an `asset` field.

**Non-Goals:**

- No change of the select of a `component`, `reference`, or `reference-list` field. Their texts are often long too: report this as a finding, do not change them.
- No change of the open list. A native option has one text.
- No change of the agent tools. A wish and a hand edit change the value through the model, and the select follows the value (spec "A value that a wish sets").

## Decisions

### D1: A layer over the closed select

The row wraps the asset select in `<div className='relative min-w-0 w-full'>`. When the layer condition (D2) is true:

- The select gets the class `[-webkit-text-fill-color:transparent]`. Its own closed text is not visible. The `color` of the select does not change, so the native arrow keeps its color.
- Each `<option>` and `<optgroup>` of the select gets `[-webkit-text-fill-color:currentcolor]`, so the open list keeps its text in each browser that draws the options with page styles.
- A layer follows the select in the wrapper: `<span aria-hidden='true' data-closed-text className='pointer-events-none absolute inset-y-px left-px right-6 flex min-w-0 items-center gap-2 pl-2 text-control'>`.
  - The name: `<span className='min-w-0 truncate'>` in `text-fg`, or in `text-fg-muted` when the select is disabled.
  - The short ID: `<span className='shrink-0 font-mono text-label font-medium text-fg-muted uppercase'>`, the class of the short ID of the list items. Put this class in one constant `shortIdClass` of `FieldRow.tsx` and use it in each place that has that class string now.
- `right-6` keeps the layer off the native arrow (24 pixels).
- Forced colors: the select gets `forced-colors:[-webkit-text-fill-color:initial]` and the layer gets `forced-colors:hidden`, so the native text shows.
- The select keeps `truncate`. With no layer, the native text ends with an ellipsis (#1746).

The layer has no events (`pointer-events-none`). A click on the layer opens the select. The focus outline, `aria-invalid`, and the disabled state stay on the select. A screen reader reads the select only.

Rejected: a middle cut. The closed text of a native select is the text of the option, so a middle cut also changes the open list, and it needs a measure of the width at each resize. Rejected: the catalog `Select` of `@thrashplay/wishem-ui`. It changes the control and each test that uses `selectOption` on the field rows.

### D2: The layer condition

`closed = splitText(text of the selected option)`. The row shows the layer when each of these is true:

- `isAsset` is true and `selected !== ''`.
- `invalid` is false. An invalid option has the suffix ` (not valid)`, and the native text shows it.
- `closed.short !== ''`.

So a value with only a short ID (no `·`) has no layer, and `No value` has no layer.

### D3: The specimen and the screenshots

The specimens "Field row, asset" and "Field row, asset, long name" show the layer. The baselines `tests/__screenshots__/components-product-light.png` and `components-product-dark.png` change. Only CI compares screenshots: take the baselines from the failed CI run of the pull request with `ci-baselines.mjs <run-id>` and look at each image.

## Interfaces

No exported API changes. `FieldRow` keeps its props. Internal to `FieldRow.tsx`:

```ts
const shortIdClass = 'font-mono text-label font-medium text-fg-muted uppercase'
```

## UI

The look is the separate short ID of D1. The lead agent chose it, because the issue named two designs and the list items show the short ID the same way.

```
closed, long label (192 px box)
+---------------------------------+
| Portrait of the…  A_5F0E1D2C  v |
+---------------------------------+
closed, short label
+---------------------------------+
| Image  A_5F0E1D2C             v |
+---------------------------------+
open list (native, no change)
  Portrait of the old king of the northern ring · a_5f0e1d2c
  Image · a_77aa12bc
```

- States: saving (`aria-busy`), not saved (the alert below), disabled (the name in `fg-muted`), no value and not an option (native text, no layer), light and dark.
- Narrow width: in a select of 240 pixels or more, the short ID (about 90 pixels) stays whole and the name gets the rest.
- Keyboard and focus: no change. The select keeps the focus, the keys, and the outline.

## Package Impact

| Package                                | Published or private | Bump  | Why                                         |
| -------------------------------------- | -------------------- | ----- | ------------------------------------------- |
| `@thrashplay/wishem-workbench-app`     | private              | patch | The closed asset select shows the short ID. |
| `@thrashplay/wishem-workbench-archive` | private              | patch | It ships the built workbench app.           |
| `@thrashplay/wishem-three-renderers`   | private              | patch | It depends on the workbench app.            |
| `@thrashplay/wishem-docs-check`        | private              | patch | It depends on the workbench app.            |

Two changesets: `1689-01-asset-select-short-id.md` (workbench-app: "The closed select of an `asset` field shows the short ID of the asset after its label, and cuts only the label.") and `1689-02-dependents.md` (the three dependents: "Depend on `workbench-app`, whose closed asset select shows the short ID.").

## Tests and fixtures

`FieldRow.test.tsx`, in `describe('an asset field')` (use `A1`, `A2`, `A1_TEXT`, `A2_TEXT`, `groups`, `image`):

- A listed value: the row has one `[data-closed-text]` element with `aria-hidden="true"`; its name part is `Image, Sound` and its short ID part is `a_77aa12bc` with `shortIdClass`; the select has the class `[-webkit-text-fill-color:transparent]`; each option has `[-webkit-text-fill-color:currentcolor]`; the select value and the text of its selected option do not change.
- A disabled row: the name part has `text-fg-muted`.
- No layer and no transparent class: no value; a value that no option has and no reference text (short ID only); an invalid value (`reference.problem`).
- A not-listed value with `reference.text` `Image · a_5f0e1d2c`: the layer shows `Image` and `a_5f0e1d2c`.
- A change of `value` to the other asset: the layer follows.

`tests/style-guide.spec.ts`, specimen "Field row, asset, long name": the layer is visible; the bounding box of the short ID part is inside the box of the select and ends at least 16 pixels before its right edge; the name part has `text-overflow: ellipsis` and its `scrollWidth` is greater than its `clientWidth`; the select has `-webkit-text-fill-color` `rgba(0, 0, 0, 0)` and its `color` is not transparent; the selected option has a `-webkit-text-fill-color` that is not transparent. Keep the checks of #1746 that still hold (the full text of the selected option, the select inside the wrapper). Replace the canvas check of the cut by the name part check.

`tests/import.guide.spec.ts`, after "The selection in the `Sprite` row" of step 3: the `[data-closed-text]` of the `image` row shows the label and the short ID of the imported asset, and the short ID part is visible.

## The test guide

The results are the results after the change: on `main` the closed select shows one text that ends with `…` and no short ID. Run from `nodejs/wishem/workbench-app`, with `PORT` set to a free port, for example `PORT=4806`. Automated: steps 2 and 3 are in `tests/import.guide.spec.ts`, and step 6 is in `tests/style-guide.spec.ts`. Steps 4 and 5 are by hand (the native list and a hand edit).

1. Start `node scripts/e2e-server.ts --import --port "$PORT"`, and open `http://127.0.0.1:$PORT/`. Copy `tests/fixtures/import/drop/Gold Ring.png` to `$TMP/Portrait of the old king of the northern ring.png`. Result: the workbench shows the product panel.
2. Drop the copy on the workbench. Result: the assets section shows a new item `portrait-of-the-old-king-of-the-northern-ring` with its short ID, with no reload.
3. Select the entity `Counter, Color`, and select the new asset in the select `image` of the group `Sprite`. Drag the splitter so that the select is about 240 pixels wide. Result: the closed select shows `portrait-of-the…`, then the short ID of the asset in mono capitals, then the arrow. (spec: product-panel "A long label in a narrow panel")
4. Open the select. Result: each option shows its full text `<label> · <short ID>`. Close it with Escape. Result: the focus stays on the select. (spec: "The open list keeps the full text")
5. In `.e2e-import-product/state.json`, set the `image` value of `Counter, Color` to the ID of the first asset of the assets section, and save. Result: with no reload, the closed select shows the label of that asset and its short ID, with no ellipsis when the label fits. (spec: "A value that a wish sets", "A short label")
6. Start the style guide as in "Start the style guide" of the `README.md` of the package, with a free port that is not in `docs/flow/ports.md`, and open `/style-guide.html?only=components-product`. Result: the specimen "Field row, asset, long name" shows `Portrait of the…` and `A_5F0E1D2C` inside the select, in light mode and in dark mode. (spec: component-catalog "A long label in the style guide")

## Risks / Trade-offs

- [A browser draws the open list with the page fill color, and the options are not visible] → each option and group sets its fill to `currentcolor`; the UI test checks the computed fill of the selected option.
- [The width of the native arrow differs between browsers, and the layer covers it] → `right-6` keeps 24 pixels free; the UI test checks the gap of 16 pixels.
- [The layer and the native text differ after a value change] → both come from the same selected option text in one render; the unit test changes `value`.
