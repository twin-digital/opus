---
issue: https://github.com/twin-digital/opus/issues/1661
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The page has no list of the component types of the product. The component type panel opens only from a component of an entity, so a person cannot find or open a type that no entity uses, such as the type `Image` of a new project. The page also does not show which types have a script or a view (finding F13, change 2 of the usability review #1613).

## What Changes

- The section `Component types` of the product panel gets a list of the component types of the model of the panel, in the order of the labels. The title row shows the number of the types.
- A row shows the label of the type, the number of the entities and assets that use it, the mark `Script` when a script sidecar names the type, and the mark `View` when a view sidecar names the type.
- A click on a row, or Enter, opens the component type panel of the type. After `Back to the product panel`, the focus goes back to the row.
- Tab reaches the list with one stop. The arrow keys, Home, and End move between the rows.
- A script or a view whose sidecar names no component type of the model shows in the group `No component type`, with the name of its code file.
- The list follows the model and the code files with no reload, also for a file that a person adds by hand.
- With the model `Workbench (tools)`, the list shows the types of the workbench model and the scripts and views of the workbench.
- The style guide shows the list with no type, with and without marks, and with the group `No component type`, in light and dark, with screenshot tests and axe tests.
- The test guide of the milestone gets the steps of the list, and a browser test runs them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the list of the component types in the section `Component types`, its rows, marks, order, keys, the group `No component type`, the open of a type from a row, the focus after the close, and the code parts that the panel reads for the list.
- `wishem/design-system/component-catalog`: the style guide specimens of the list.

## Impact

- `@thrashplay/wishem-workbench-app` (private): `src/components/type-list.ts` (new), `ComponentTypeList.tsx` (new), `ProductPanel.tsx`, `src/tools/ProductTool.tsx`, `src/Page.tsx`, their tests, the style guide section `ProductPanelSpecimens.tsx`, the screenshot baselines of the group `product`, `README.md`, one browser test with its fixture, and one Playwright project.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: the steps of the list.
- `nodejs/wishem/docs/architecture/README.md` and `render.mjs` (with its SVG files): the product panel reads the parts `product-code` and `code`.
- No change of `core`, `ui`, `scripts`, the hub, or a renderer. No new dependency. No new store input.
- #1918 (the filter box of this list) builds on the list component, its title row count, and its keys. See design.md "Other work".
