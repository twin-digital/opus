---
issue: https://github.com/twin-digital/opus/issues/1906
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The workbench has no menu that a right click or a key opens. Two lists of the workbench need one: the asset list (the rename, replace, and remove actions of the split of #1666) and the entity list (#1654). The catalog of `ui` has no such component, so each list would make its own. One `Menu` component in `ui` gives both lists the same look, the same keys, and the same focus behavior.

## What Changes

- `ui` gets a `Menu` component. A right click on its target opens the menu at the pointer. Shift+F10 and the menu key open the menu below the target. The arrow keys, Home, End, and typed letters move the highlight. Enter or a click chooses an item. Escape closes the menu and returns the focus.
- Each item has an ID, a label, an optional disabled mark, and an optional shortcut text (for example `F2`).
- The menu has the look of the menu of the select, and it is drawn in the theme scope of its target.
- The style guide of `workbench-app` gets the group `menu` with the menu in each state, with screenshot tests and axe tests in light and dark.
- Browser tests in the style guide check the right click, the keys, the return of the focus, and the place of the menu.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/design-system/component-catalog`: new requirements for the menu, its keys, its place, and its specimens in the style guide.

## Impact

- `@thrashplay/wishem-ui` (private): a new component and its types in the barrel `src/index.ts`, a section in `README.md`.
- `@thrashplay/wishem-workbench-app` (private): the style guide group `menu`, its tests, and its screenshot baselines.
- No new package and no new dependency. `ui` already depends on `@base-ui/react`.
- No list of the workbench uses the menu in this change. #1654 and the actions part of the split of #1666 use it.
