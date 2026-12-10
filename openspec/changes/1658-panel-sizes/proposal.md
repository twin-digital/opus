---
issue: https://github.com/twin-digital/opus/issues/1658
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The bottom dock of the workbench page cannot close, and no panel changes size (finding F11 of the review #1613). At 1024 by 700 pixels the entity list and the inspector together show about 80 pixels. At 1920 by 1080 pixels a large area is empty and the stage stays small, because the run area has a fixed width of 672 pixels. The editor parts must get the room that the dock takes today, and the stage must be able to grow.

## What Changes

- `ui` gets the component `Splitter`: a focusable separator with a name and a value. A drag, the arrow keys, Home, and End move it. A double click and Enter give the default size.
- The component `Panel` of `ui` gets a fold: the props `folded` and `onFold` give a button in the header. A folded panel shows only its header.
- The dock of the workbench page gets the button `Fold dock`. A folded dock is one line with the tabs and the counts of the tab `Problems`. A click on a tab opens the dock and selects that tab.
- A handle above the dock (`Dock height`) sets the height of the dock between 120 pixels and 70 percent of the window height. With no set height, the dock keeps the maximum height `--dock-max-height`.
- From 1200 pixels of width, a handle between the left column and the run area (`Panel width`) sets the width of the left column. The run area takes the rest. The stage takes the free room of the run area and scales the picture up to its natural size, not above it.
- From 1200 pixels of width, the button `Larger stage` in the run area hides the left column. The run area then takes the full width. A second press of the same button shows the column again.
- The panels `Packages` and `Settings` fold to their headers.
- One record in the storage of the browser holds the sizes and the folds. The page reads it at the load. The record is for each workbench address (origin): no project identity reaches the page.
- Below 1200 pixels the page keeps its one column. Only the dock handle, the dock fold, and the panel folds work there.
- The style guide, the specifications, the READMEs, and the test guide of the milestone give the layout.
- A changed Proposed item: the measure of the 400 pixels at 1024 by 700 pixels (AC 5) is after a scroll of `main` to the entity list, because the run area is above the left column at that width.

## Capabilities

### New Capabilities

- `wishem/workbench/page-layout`: the dock fold, the dock handle, the panel width handle, `Larger stage`, the folds of `Packages` and `Settings`, the stored layout, the narrow page, and the page at the sizes of the review.

### Modified Capabilities

- `wishem/design-system/component-catalog`: the splitter, the panel with a fold, the dock fold and handle in the style guide. The toolkit package exports `Splitter`.
- `wishem/workbench/stage`: the stage grows with the run area up to the natural size of the picture.
- `wishem/workbench/wish-box`: the dock has a maximum height only while it has no set height, and it folds.

## Impact

- Packages: `ui` (a new component, a new prop of `Panel`) and `workbench-app` (the page). `@thrashplay/wishem` (`workbench-archive`), `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` depend on `workbench-app` and get a patch.
- No new process, package, or dependency. No hub part and no input change. The architecture document gets the layout record in text (the row Page and the dock paragraph). The SVG diagrams do not change, because the record is a store inside the page.
- The screenshot baselines of the page (`workbench-*`, `product-*`, `run-*`) change, because the dock and the run area get handles.
