---
issue: https://github.com/twin-digital/opus/issues/1638
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A person who builds a game by hand does not see the problems of the product views on the workbench page (finding F6 of the review #1613). A view with a syntax error puts the raw error overlay of the development server on the page, with a stack and the absolute path of the file. A sidecar that is not correct gives only `The views of the product are not correct.` on the stage, and the cause is in the console of the browser. The start script prints a refused view file only in the terminal. A view that throws shows an error box only on the stage. The owner asked on 2026-12-08 for one table of the problems of the product (marker issue #1634). This change adds the views to the problems panel of #1636.

This change is applied after #1636 merges. It uses the part `problems`, the problem list (D9 of #1636), and the limits (D10 of #1636) as its contract.

## What Changes

- The workbench process reports the problems of the files of the product views under the key `views`: a refused view file (`warning`), and a view file or a sidecar that the page server cannot transform (`error`, with the line and the column). The rows follow the files: a save, an add, and a remove of a file give new rows.
- The page server does not send the error overlay for a file of the product views. The files of the workbench itself keep the overlay.
- The list of the product views marks a pair whose view file or sidecar cannot be transformed. The page does not import such a view file. The stage shows the error box of the view guard in the place of that view, and draws each other view.
- The page loads each view file alone. A view file that the page cannot load gives the error box in the place of that view, and a row.
- The page adds the rows that only the page knows: a sidecar that is not correct (the stage message stays), a sidecar that names a component type that does not exist, a view file that cannot be loaded, and a view that throws. The row of a view that throws stays while a boundary of that view shows the error box.
- No row holds an absolute path.
- The style guide, the specifications, the READMEs, the designer guide, and the test guide of the milestone give the rows of the views.

## Capabilities

### New Capabilities

- `wishem/workbench/view-problems`: the problems of the product views in the problems panel: the sources, the rows, the present state, the overlay, and the paths.

### Modified Capabilities

- `wishem/workbench/stage`: a view file that cannot be loaded or transformed shows the error box in the place of its view, and the other views draw.
- `wishem/design-system/component-catalog`: the specimen of the rows of the views in the group `problems`.

## Impact

- Packages: `workbench-app`, and its dependents `@thrashplay/wishem` (`wishem workbench`), `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` (patch).
- No new process, package, store, or dependency. The architecture document names the source of the views of the problem list.
- The interface `useProblems` of #1636 gets the page lists as a parameter.
