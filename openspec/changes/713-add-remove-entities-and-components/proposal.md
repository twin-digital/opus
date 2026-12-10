---
issue: https://github.com/twin-digital/opus/issues/713
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The product panel changes field values only. A person cannot make or remove an entity or a component in the page: the person edits `state.json` and makes each ID by hand (finding F1 of the usability review #1613). The milestone `[WSH] Manual game creation R1` needs these controls first. #1654 (duplicate, right-click menu, keys) and #894 step 2 (give an entity a sprite component) need them.

## What Changes

- The entity list gets the button `Create entity`, in its header and in the zero state `No entities yet.`. The page makes the ID of the entity.
- The inspector gets the row `Add component`: a select of the component types of the model of the panel and the button `Add`. The page makes the ID of the component.
- The inspector gets the button `Remove` for the entity and for each component.
- A removal that loses a field value or breaks a reference shows a check first. The check names what goes. A removal that loses nothing goes at once.
- The input `remove-entity` of the store gets the optional key `clearReferences`. With `true`, the same input removes each `reference` value and each `reference-list` item that names the entity. One rewind restores all of it.
- Each control works with the keyboard, for the models `Game` and `Workbench (tools)`, and while the product runs.
- `ZeroState` of `ui` gets an optional action.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: `remove-entity` with `clearReferences`.
- `wishem/workbench/product-panel`: the controls that create, add, and remove, the check, the focus, and the refused state.
- `wishem/design-system/component-catalog`: the zero state with an action, the removal check, and the new controls of the entity list and the inspector.

## Impact

- `@thrashplay/wishem-core`: `RemoveEntityPayload`, `StoreInputs.removeEntity`, the store function of `remove-entity`.
- `@thrashplay/wishem-ui`: `ZeroState`.
- `@thrashplay/wishem-workbench-app`: `EntityList`, `EntityInspector`, `ProductPanel`, `ProductTool`, a new `RemoveCheck`, new pure helpers, the style guide, a new Playwright project.
- Docs: `workbench-app/README.md`, `docs/designer-guide.md`, `docs/milestones/manual-game-creation-r1.md`.
- No new package, no new dependency between packages, no change at the C4 container level.

## Out of scope

- Duplicate, the right-click menu, and the keys of the entity list (#1654).
- The order of entities and components (#840).
- Component types and fields (#1649). With no component type, `Add component` is disabled.
- A name for an entity (#1665).
- References from the other model: a `component` field of `Workbench (tools)` that names a removed component of `Game` is not in the check.
