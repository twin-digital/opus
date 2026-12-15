---
issue: https://github.com/twin-digital/opus/issues/1654
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (findings F1 and F15) found that the entity list does not act as the list of an editor. A right click gives no menu, Delete does nothing, the arrow keys do not move the selection, and no control duplicates an entity. #713 added the controls that add and remove an entity or a component. This change adds the habits of an editor on top of those controls. The designer and the agent both can duplicate an entity: by hand in the entity list, and in a wish through a tool.

## What Changes

- `core` gets the copy rule of an entity: a new entity ID, a new ID for each component, the same types, flags, and values. A `component` value that names a component of the same entity names the copy of that component. Each other value stays.
- The agent gets the tool `duplicateEntity`. It sends one `add-entity` input with the copy, directly after the original, and gives the new IDs. One undo of the wish removes the copy.
- The entity list gets a menu on each row: `Duplicate`, `Remove`, and `Add component`. A right click, Shift+F10, and the menu key open it. The menu is the `Menu` of the toolkit.
- The entity list gets keys: ArrowUp, ArrowDown, Home, and End move the selection; Delete removes the entity with the check of #713; Ctrl+D duplicates it. A key acts only while the focus is on a row of the list.
- `Duplicate` in the workbench sends one `<store>/add-entity` input with the copy, directly after the original, and selects the copy. One rewind removes it.
- The style guide shows the entity list with the open menu, in light and dark, with screenshot and axe tests.
- The test guide of the milestone gets a section for the menu, the keys, and the duplicate.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/model`: the copy rule of an entity.
- `wishem/agent/tool-server`: the tool `duplicateEntity` in the tool list, in the change tools, and in the tools that make new IDs.
- `wishem/agent/guide`: the system prompt names `duplicateEntity`.
- `wishem/workbench/product-panel`: the menu of a row of the entity list, the keys of the list, and `Duplicate`.

## Impact

- `core`: a new exported function and its tests.
- `agent`: a new tool, its schema, the tool list, the system prompt, and the README table of tools.
- `workbench-app`: `EntityList`, `ProductPanel`, `ProductTool`, the style guide, the component tests, and Playwright tests. The tool server of `start` serves the new tool.
- The dependents of `core` and `agent` get a patch changeset (see design.md "Package Impact").
- No new package, no new dependency between packages, and no change of a persisted format.
- PR #2001 (#1917, the filter of the entity list) and #1665 (the name and F2) change `EntityList.tsx` and `ProductPanel.tsx`. design.md "Merge order" gives the order.
