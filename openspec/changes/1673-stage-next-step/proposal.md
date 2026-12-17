---
issue: https://github.com/twin-digital/opus/issues/1673
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

After `Run`, the stage of a product with no React view shows only text. The text names a wish and the folders of the files. The person does not get a control for the next step (finding F17 of the review #1613). The workbench now has the controls `New view` (#1667) and `New component type` (#1649). PR #1751 did items 3 to 6 of the issue. Items 1 and 2 waited for these two controls.

## What Changes

- The zero state of the stage for a product with no React view gets a button `Go to New view of <label>`. A press opens the component type panel of a type on the tab `Code`, and moves the focus to `New view`. The type is the first product type of the selected entity, or else the first type of the list `Component types`.
- The zero state for a product with no component type gets a button `Go to New component type`. A press shows the product panel, opens the form of `New component type`, and moves the focus to the field `Label`.
- The two texts change. They name the controls `New view` and `New component type`, and the wish as a second way. They name no folder.
- The zero state of `@thrashplay/wishem-ui` takes an optional action below its text. The stage frame passes an action to it.
- The style guide shows the zero state with an action and the two stage states with their buttons.
- The test guide of the milestone gets the steps. A browser test does them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/stage`: the texts of the zero state for no view and no component type, and the buttons that open `New view` and `New component type`.
- `wishem/design-system/component-catalog`: the zero state with an action, the stage frame with an action, and the specimens of the run controls.

## Impact

- `nodejs/wishem/ui`: `ZeroState` gets the prop `action`.
- `nodejs/wishem/workbench-app`: `StageFrame`, `RunTool`, `Page`, `ComponentTypeTool`, `ProductTool`, `ProductPanel`, `ComponentTypeList`, `NewTypeForm`, the style guide, and a new browser test.
- `nodejs/wishem/docs/designer-guide.md` and `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`.
- No new package, process, store, or dependency. The architecture document does not change.
