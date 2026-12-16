---
issue: https://github.com/twin-digital/opus/issues/1918
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The list of the component types of the product panel (#1661) has no filter. In a larger game, a person reads each row to find one component type (finding F13, change 10 of the usability review #1613). The entity list and the asset list have a filter box (#1917). The list of the component types gets the same box.

## What Changes

- The section `Component types` gets the filter box `Filter component types`, below `New component type` and its form, above the rows of the types. It uses `ListFilter` and `matchesFilter` of #1917.
- A row of a type matches when the text is in the label of the type. Upper case and lower case are equal.
- With text in the box, the count of the title row shows `<shown> of <total>`. A status region tells a screen reader the same count.
- The button `Clear filter` and the key Escape in the box clear the text. A text with no match shows the message `No component type matches the filter.`
- The group `No component type` of #1661 (a script or a view with no type of the product) is not part of the filter. It stays below the rows.
- The arrow keys of the list move only between the shown rows. The filter text stays after `Back to the product panel`.
- The style guide shows the list with a filter, with a match and with no match, with screenshot tests and axe tests.
- The test guide of the milestone gets the steps of the filter.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the filter of the list of the component types, its count, its clear controls, its message for no match, and its keyboard behavior.
- `wishem/design-system/component-catalog`: the style guide specimens of the list of the component types with a filter.

## Impact

- `@thrashplay/wishem-workbench-app` (private): the list component of #1661, `ProductPanel.tsx`, their tests, the style guide section `ProductPanelSpecimens.tsx`, the screenshot baselines of the group `product`, `README.md`, the browser test `tests/list-filter.guide.spec.ts`.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: the steps of the filter.
- No change of `core`, `ui`, the hub, or a renderer. No new dependency.
- Order: after #1661 (the list of the component types). The list is not on `main`, and #1661 has no plan. The apply starts only after #1661 merges. design.md "Other work" gives the facts that this plan expects from #1661.
