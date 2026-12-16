---
issue: https://github.com/twin-digital/opus/issues/1640
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The problems panel of #1636 shows each problem with its file, its line, and its thing, but a row does nothing. The review #1613 (finding F6) expects each problem on the page, on the thing that has it. In the Problems panel of an IDE, a click on a row opens the file at the line. The owner asked for a table like that panel (marker issue #1634).

## What Changes

- A click on a row, or Enter on a focused row, selects the row and goes to its place on the page. The arrow keys move the focus between the rows. Tab leaves the table.
- An entity, a component, or a field: the product panel shows the product model, selects the entity, scrolls to the component or the field, and marks it.
- An asset: the asset list shows the asset and marks it.
- A script, a view, or a sidecar: the component type panel opens on the tab `Code` with that file, scrolls to the line, and marks it. The tab `Code` shows the script, its sidecar, and each view and view sidecar of the type, read only.
- A component type that no entity uses: the row opens its panel (finding F13).
- A line below the table names where the page went, or says that the thing is not on the page now, or that the problem has no place. `Copy location` puts `<file>:<line>` on the clipboard.
- An entity of the entity list shows the highest severity of its problems. The tab `Code` shows the highest severity of the problems of its files. The badge `Script error` stays.
- `ui` `Table` gets selectable rows. `Workbench` of the start script exposes its problem list.
- The style guide, the READMEs, the designer guide, and the guide of the milestone give the selection.

## Capabilities

### New Capabilities

- `wishem/workbench/problem-navigation`: the selection of a row, the keyboard of the rows, the place of each kind of row, the selection line, the copy action, and the marks of a thing with a problem.

### Modified Capabilities

- `wishem/workbench/component-type-panel`: the tab `Code` shows each code file of the type, with line numbers and a marked line; its keyboard.
- `wishem/workbench/product-panel`: the entity list marks an entity with problems.
- `wishem/design-system/component-catalog`: the table with selectable rows, the line mark of the code, the mark of an entity, and their specimens.

## Impact

- Packages: `ui` (`Table`), `workbench-app` (the panel, the page, the product panel, the component type panel, `Workbench.problems`). `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` depend on `workbench-app` and get a patch.
- No new process, part, input, or package. The page opens no program of the computer and shows no absolute path.
- Builds on the planned changes #1636 (required), #1637, #1638, and #1639 (their rows; not blockers). See design-record.md.
