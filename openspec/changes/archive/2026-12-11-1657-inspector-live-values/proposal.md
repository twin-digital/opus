---
issue: https://github.com/twin-digital/opus/issues/1657
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

During a run, the inspector shows the saved values, and the stage shows the live values. The stage shows `count 7`, and the inspector shows `count 0`. No mark tells the designer which values the inspector shows. The review #1613 found this (finding F9, change 8).

## What Changes

- While the product runs or is paused, each field row of the inspector shows the live value of the construct `play`. The page reads it from the part `store` of the stage link.
- When the live value and the saved value are different, the row shows the live value as the main value and the saved value as a second, smaller text with the name `Saved value`.
- An edit during a run changes the saved model, and the running game gets the new value. This is the behavior of the store today. The run mark states the rule.
- A row with a different live value has the button `Keep live value`. It writes the live value into the saved model.
- A run mark shows on the product panel and on the inspector while the product runs or is paused. The mark has a border and the text `Running: the inspector shows live values.` or `Paused: the inspector shows live values.`.
- After Stop, the inspector shows the saved values, and the mark goes away.
- With no run, and with the model `Workbench (tools)`, the inspector does not change.
- The test guide of the milestone gets a section for the live values.
- A script cannot make or remove an entity today. So the entity list gets no mark for such an entity.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/product-panel`: the inspector shows the live values during a run, the button `Keep live value`, and the run mark.

## Impact

- `@thrashplay/wishem-workbench-app` (private): `FieldRow`, `EntityInspector`, `ProductPanel`, `ProductTool`, the style guide, a guide test, and its unit tests.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: a new section of the test guide.
- `nodejs/wishem/docs/architecture/README.md`, `render.mjs`, and the component diagram of the page: the product panel reads the part `constructs` and the part `store` of the stage link. `nodejs/wishem/workbench-app/README.md`: the section of the product panel.
- No change to a store, an input type, or a part. No change to the C4 context or container level.
