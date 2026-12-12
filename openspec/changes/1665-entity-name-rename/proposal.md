---
issue: https://github.com/twin-digital/opus/issues/1665
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The entity list shows an entity as the labels of its component types. Two coins both show as `Coin`. A person cannot give a name to an entity in the page, and F2 and a double click do nothing (review #1613, findings F12 and F15). #1434 shows the value of a `Name` field, but only an entity that already has a `Name` field can have a name. The agent cannot give a name to an entity in one call.

## What Changes

- `core`: the store gets the input `set-entity-name` with `{ entity, name, ids? }`. It has the same rules as `set-asset-name`: it writes the name field of the entity, or adds the type `Name` and a `Name` component when the entity has no `Name` field. An empty name clears each `Name` value of the entity. One input, so one undo removes it.
- `core`: `entityNames(model)` gives the text of each entity: its name, else its default name. The default name is the type labels (else `No components`), with a number from the second entity that has the same text: `Coin`, `Coin 2`. `typeLabels` moves from `workbench-app` to `core`.
- `core`: the problem thing of an entity with a name has the label `<name> (<short ID>)`, for example `Gold coin (e_1a2b3c4d) · Health · Max`. An entity with no name keeps `Entity <short ID>`.
- `agent`: the tool `query` gives `name` for each entity with a name. The new tool `setEntityName` sends `set-entity-name` with new IDs. This is the path for wishes.
- `command`: a guide test of steps 1 and 2 of the test guide with the store input. The agent tool is covered by the tests of `agent`.
- `workbench-app`: each place that shows an entity uses `entityNames`: the entity list, the inspector heading, the options of a reference field, the items of a reference list, the owner of a component option, and the remove check.
- `workbench-app`: F2 or a double click on an entity row changes the row to a text box. Enter or a blur saves; Escape drops the change. This is the path for work by hand.
- `workbench-app`: the style guide shows the row in the rename states, with screenshot tests and axe tests.
- `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`: the section "Give an entity a name".

The name is kept as a `Name` component (way 2 of the issue). The issue proposed an optional `name` of the entity (way 1). Way 1 is rejected for the reason that #1904 gave for `Asset.name` (rule R6). See design.md D1.

## Order of the work

- Tasks 1 to 4 (`core`, `agent`, `command`) start at once.
- Tasks 5 to 7 (`workbench-app`) start only after #1654 and the pull request #2001 (#1917) merge. Both change `EntityList.tsx`, and #1654 adds the keys of the entity list.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the input `set-entity-name`, and the default names of the entities.
- `wishem/workbench/problem-list`: the label of an entity with a name.
- `wishem/agent/tool-server`: `name` of each entity in `query`, and the tool `setEntityName`.
- `wishem/workbench/product-panel`: the default names with a number, and the rename of an entity row.
- `wishem/design-system/component-catalog`: the entity row in the rename state, and its specimens.

## Impact

- Packages: `core`, `agent`, `command` (a guide test), `update` (the test list of the store inputs), `workbench-app`. The dependents of `core` get patch changesets.
- No new package, process, store, or dependency between packages. No change of a file format: the type `Name` is a normal definition file, and the `Name` component is a normal component in `state.json`. An older model loads with no change.
- UI: the entity row gets a rename state. The look is a recorded decision (design.md D6), not a brainstorm with the owner.
