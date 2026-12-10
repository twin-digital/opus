---
issue: https://github.com/twin-digital/opus/issues/1917
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The entity list and the asset list of the product panel have no filter. In a larger game, a person reads each row to find one entity or one asset (finding F13, change 10 of the usability review #1613).

## What Changes

- Each of the two lists gets a filter box in its header, below the title row. In the entity list, the title row holds `Create entity` of #713.
- A row matches when the text is in its name, in the label of one of its component types, or in its ID. An asset row also matches on the file name of each of its paths. Upper case and lower case are equal.
- With text in the box, the header count shows `<shown> of <total>`, and a status region tells a screen reader the same count.
- The button `Clear filter` and the key Escape clear the text. A text with no match shows the message `No entity matches the filter.` or `No asset matches the filter.`
- The selected entity stays selected when the filter hides its row. The inspector keeps it.
- Ctrl+F (or Cmd+F) with the focus in the product panel puts the focus in the filter box of the entity list.
- With text in the box, the asset list shows each matched asset, with no limit of 8 and no line of a long list.
- The style guide shows the filter box and the two lists with a filter, with a match and with no match, with screenshot tests and axe tests.
- The test guide of the milestone gets the steps of the two filters.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the filter box of a list, the filter of the entity list and of the asset list, the count, the clear controls, the selection behind a filter, and Ctrl+F. The requirements of the entity list and of the assets section apply while the filter box is empty.
- `wishem/design-system/component-catalog`: the style guide specimens of the two lists with a filter.

## Impact

- `@thrashplay/wishem-workbench-app` (private): `src/components/list-filter.ts` (new), `ListFilter.tsx` (new), `EntityList.tsx`, `AssetList.tsx`, `ProductPanel.tsx`, their tests, the style guide sections `ProductPanelSpecimens.tsx` and `AssetSpecimens.tsx`, the screenshot baselines of the groups `product` and `assets`, `README.md`, and one browser test.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: the steps of the filters.
- No change of `core`, `ui`, the hub, or a renderer. No new dependency.
- Order: after #713 (it changes the header of the entity list). The code of Task 3 follows the plan of #713 that merges (`713-add-remove-entities-components` or `713-add-remove-entities-and-components`). #1905 and #1907 also change `AssetList` (see design.md "Other work").
