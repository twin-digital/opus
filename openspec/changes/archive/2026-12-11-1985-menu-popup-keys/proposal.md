---
issue: https://github.com/twin-digital/opus/issues/1985
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The `Menu` of `@thrashplay/wishem-ui` has two faults in its keyboard behavior. First, a key in the open menu goes through the React portal to the key handlers of the ancestors of `<Menu>`. Thus Enter on a menu item in a list can also run the Enter action of the list. Second, type-ahead can move the highlight to a disabled item. The entity list (#1654) and the asset list (#1666) have key handlers, and they are blocked by this issue.

## What Changes

- A key event in the open menu stays in the menu. It does not go to a key handler of an ancestor of `<Menu>`. Escape still closes the menu and moves the focus back to the target.
- Type-ahead skips a disabled item, as the arrow keys, Home, and End do. When no enabled item matches the typed text, the highlight does not move.
- The `## Menu` section of `nodejs/wishem/ui/README.md` tells the caller both rules.
- No change to the look, the props, or the style guide specimens.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/design-system/component-catalog`: the requirement "The menu with a keyboard and a screen reader" adds that type-ahead skips a disabled item. The new requirement "The menu keeps its keys" says that a key in the menu does not reach an ancestor of the menu.

## Impact

- Code: `nodejs/wishem/ui/src/components/Menu.tsx` and its tests; `nodejs/wishem/ui/README.md`; one browser test in `nodejs/wishem/workbench-app/tests/style-guide.spec.ts`.
- API: no change to `MenuProps`, `MenuItem`, or `MenuTarget`.
- Packages: `@thrashplay/wishem-ui` (patch) and its dependents (patch). See design.md "Package Impact".
