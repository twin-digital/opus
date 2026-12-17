---
issue: https://github.com/twin-digital/opus/issues/1670
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F15) clicked a thing of the stage, and the page did not select its entity. A person who uses an editor such as Unity expects that a click on a thing of the scene selects it. The marker issue of the milestone is #1634.

## What Changes

- Alt+click on a view of the stage selects the entity of that view in the product panel. The entity list marks the entity, and the inspector shows it. The press sends no event to the view and does not move the focus. Alt+click on a free place of the stage changes nothing.
- A click with no key on the stage keeps its behavior: a button of a view sends its event, and the click changes no selection. This is also true while `play` is paused.
- The stage shows an outline around each view of the selected entity, also when the selection comes from the entity list. Two views of one entity get two outlines. The outline does not change the layout of the picture.
- The run area gets the toggle `Selection outline`. While it is off, the stage shows no outline, and Alt+click still selects. The page keeps the setting in its layout record.
- The run area shows the hint `Alt+click selects an entity.`
- The style guide gets the stage with an outline and the row of the stage controls, in light and dark.
- A browser test runs a product with a player (two views, a button `Jump`) and a coin. The test guide of the milestone gives the steps.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/stage`: Alt+click selects the entity of a view; the outline of the selected entity; the toggle `Selection outline`; the rule of #1643 for a click with no key does not apply to Alt+click.
- `wishem/workbench/page-layout`: the layout record keeps the state of `Selection outline`.
- `wishem/workbench/product-panel`: a selection from the stage selects the entity in the product panel.
- `wishem/design-system/component-catalog`: the outline of the stage frame, the row of the stage controls, and their specimens.

## Impact

- `workbench-app`: `StageFrame`, `RunTool`, `ProductTool`, `Page`, `layout-store`, the style guide, a new e2e mode `--stage-select` with a fixture, the Playwright spec `tests/stage-select.guide.spec.ts`, the README.
- `renderer-react`: no change. The renderer already marks each picture of a component with the ID of its entity (`wishem/renderer-html/renderer`, "Each drawn element gives its entity").
- No new package, no new dependency, and no change of a public interface of a package.
- Out of scope (see the issue): a drag of an entity on the stage and handles for its size (#484), and a selection of more than one entity.
