# Design

## Context

`Menu` (`nodejs/wishem/ui/src/components/Menu.tsx`) wraps the `Menu` of Base UI 1.9.0. It draws the popup in a React portal in the nearest theme scope. These facts of the code set the approach:

- React sends an event from a portal to the React ancestors of the portal, not to the DOM ancestors. Thus a `keydown` in the popup reaches the `onKeyDown` of each element that contains `<Menu>` (final review of #1906: Enter reached the `ul` handler).
- The capture handler `moveOverEnabled` on `BaseMenu.Popup` handles ArrowUp, ArrowDown, Home, and End over the enabled items (`[role="menuitem"]:not([data-disabled])`). It focuses the next item, and Base UI moves the highlight to the focused item.
- Base UI type-ahead (`floating-ui-react/hooks/useTypeahead.js`) skips only elements that match `:disabled`. A menu item is a `div` with `data-disabled`, so type-ahead can match a disabled item. Base UI resets the typed text after 500 ms (`TYPEAHEAD_RESET_MS`).
- Base UI closes the menu on Escape in the `onKeyDown` of the popup (`dismiss.floating`, `MenuRoot.js:540`; `useDismiss.js:97-119`). For a root menu it then calls `stopPropagation()`, so a React ancestor does not get Escape, and the listener on `document` (`useDismiss.js:475`) does not see the event. The type-ahead of Base UI also stops each character key while the menu is open (`useTypeahead.js`, `stopEvent`). Enter and the keys that Base UI does not handle, for example Delete and F2, go on to the React ancestors.
- `finalFocus` reads `closeReasonRef`. The reasons `escape-key` and `item-press` move the focus back to the element that had the focus at the open.

## Goals / Non-Goals

**Goals:**

- No key event of the open popup gets to a React ancestor of `<Menu>`, except Tab.
- Type-ahead moves only over the enabled items.

**Non-Goals:**

- No change to how a key on the target opens the menu (the target rule of the README).
- No change to Tab. Tab goes on to the ancestors, and Base UI handles it as now.
- No new test for Home and End (see "Other work").

## Decisions

### D1: The popup keeps its keys

Add an `onKeyDown` handler (bubble phase) on `BaseMenu.Popup`. It calls `event.stopPropagation()` for each key except Tab. Base UI merges this handler with its own popup handlers and calls this handler first (`MenuPopup.js:130-148`, `mergeProps`). `stopPropagation()` does not stop the handlers of the same element, so the type-ahead, the list navigation, and the Escape close of Base UI still run.

The handler does nothing more for Escape. Base UI closes the menu in its popup handler with the reason `escape-key`, and `finalFocus` moves the focus back to the target.

Alternatives:

- A README warning, and each list filters keys from the popup. Rejected: each consumer (#1654, #1666) must repeat the filter, and one omission runs two actions for one key.
- Stop each key except Escape and Tab, and let Base UI stop Escape. Rejected: no gain. Base UI already stops Escape for a root menu, and one rule (each key except Tab) is simpler.
- A check of `event.target` in each ancestor handler. Rejected: the same cost as the README warning.

### D2: Type-ahead over the enabled items

Extend the capture handler (`moveOverEnabled`, keep the name) with type-ahead. A key is a type-ahead key when `event.key.length === 1`, it is not a space at the start of the text, and no Ctrl, Alt, or Meta key is down.

- Keep the typed text in a ref, with a reset 500 ms after the last type-ahead key (the value of Base UI). Clear the timer when the menu closes and at unmount.
- Search the enabled items in order, with a wrap. Match when the label, in lower case, starts with the typed text, in lower case. With one typed character, start at the item after the focused item. With more characters, start at the focused item, so that `rem` stays on `Remove` after `re`. When the typed text is one letter repeated (`rr`), search for one letter from the item after the focused item, so that a repeated letter goes through the items with that letter. When no item has the focus, the search starts at the first enabled item.
- With a match: `preventDefault()`, `stopPropagation()`, and focus the item. With no match: `preventDefault()` and `stopPropagation()`, clear the typed text, and stop the reset timer. The focus does not move.
- The handler stops the event in the capture phase, so the type-ahead of Base UI does not run.

The label is the `label` of `MenuItem`. Read it from `items.filter((item) => item.disabled !== true)`, in the order of the enabled elements. Do not read the text of the element, because it also has the shortcut text.

Alternative: pass `disabledIndices` to the type-ahead of Base UI. Rejected: `Menu.Root` of Base UI 1.9.0 has no prop for it.

## Interfaces

No change to the public API of `@thrashplay/wishem-ui`. `MenuProps`, `MenuItem`, and `MenuTarget` stay as they are.

## UI

No change to the look. The style guide keeps its four menu specimens; no specimen or baseline changes. Keyboard and focus behavior after the change:

```
Menu open, focus on "Rename"          Rename  F2   <- focus
                                       Replace
                                       Duplicate    (disabled)
                                       Remove  Delete
  type "d"   -> focus stays on Rename (Duplicate is disabled)
  type "rem" -> focus on Remove
  Enter      -> onSelect(id); no ancestor onKeyDown runs
  Escape     -> menu closes; focus on the target; no ancestor onKeyDown runs
```

## Package Impact

| Package                              | Published or private | Bump  | Why                                                    |
| ------------------------------------ | -------------------- | ----- | ------------------------------------------------------ |
| `@thrashplay/wishem-ui`              | private              | patch | The keys of the menu (D1, D2)                          |
| `@thrashplay/wishem-workbench-app`   | private              | patch | Uses `Menu`; one new browser test of the style guide   |
| `@thrashplay/wishem-agent`           | private              | patch | Depends on `@thrashplay/wishem-ui`                     |
| `@thrashplay/wishem-docs-check`      | private              | patch | Depends on `@thrashplay/wishem-ui`                     |
| `@thrashplay/wishem`                 | private              | patch | Depends on `@thrashplay/wishem-ui` (workbench-archive) |
| `@thrashplay/wishem-three-renderers` | private              | patch | Depends on `@thrashplay/wishem-workbench-app`          |

Changesets: one for each decision on `@thrashplay/wishem-ui` (`1985-01-menu-keeps-keys.md`, `1985-02-typeahead-skips-disabled.md`), and one patch for the dependents (`1985-03-dependents.md`). Check `private` in each `package.json`.

## Tests and fixtures

Unit tests in `nodejs/wishem/ui/src/components/Menu.test.tsx` use the fixture `items` of the file (`Rename` F2, `Replace`, `Duplicate` disabled, `Remove`). Add an ancestor key handler with a wrapper element, for example `<div onKeyDown={spy}>`.

Task 1 cases:

- Enter on an item: `onSelect` gets the ID; the ancestor spy gets no call.
- Delete with the focus on `Remove`: `onSelect` gets no call, the menu stays open, and the ancestor spy gets no call.
- ArrowDown and a letter in the popup: the ancestor spy gets no call.
- Escape: the menu closes, `onSelect` gets no call, the focus is on the target, the ancestor spy gets no call. The test "closes with Escape" stays green.
- Escape after a right click (pointer open): the same result.
- Shift+F10 on the target still reaches the ancestor with `defaultPrevented === true` (no change to the target rule).

On `main`, the Enter case and the Delete case fail. The other Task 1 cases pass on `main`: Base UI and `moveOverEnabled` already stop these keys. Keep them as regression tests.

Task 2 cases:

- `d` with the focus on `Rename`: the focus stays on `Rename`.
- `d`, then `r` with the reset not elapsed: the focus is on `Replace`.
- `r`, `e`, `m` in one burst: the focus is on `Remove`.
- `r` three times (with the reset not elapsed): `Replace`, `Remove`, `Rename` (wrap).
- `r`, a wait longer than the reset (fake timers), `r`: the second search starts again from the focused item.
- A letter with Ctrl down: no move.

Browser test in `nodejs/wishem/workbench-app/tests/style-guide.spec.ts`, group `menu`, for each theme: on "Menu, try it", Shift+F10, then `d`: the highlight stays on `Rename`; then `r`: the highlight is on `Replace`; Enter: the line shows `Last choice: Replace`. Press one key in each step; do not type a burst. The result does not depend on the 500 ms reset: use no `page.clock`. Use the existing helpers and the `MENU_MS` limit of the group.

## The test guide

1. Run `heavy.mjs pnpm --filter @thrashplay/wishem-ui exec vitest run src/components/Menu.test.tsx`. Expected: each test passes.
2. In the style guide, open "Menu, try it". Press Shift+F10, then `d`. Expected after the change: the highlight stays on `Rename`. Press `r`. Expected after the change: the highlight is on `Replace`. Press Escape. Expected: the menu closes, and the target has the focus.

## Other work

- The final review of #1906 says that Home and End have no test that can fail (Minor 5, T1-M2). This change does not add one. Report it.
- The scenario "The specimens with no interaction" names the menus of "Menu, open" incorrectly (Minor 4, T2-M2). Not in scope.

## Risks / Trade-offs

- [A `document` listener of Base UI needs a key that D1 stops] → D1 lets Tab go on. Base UI closes the menu on Escape in its popup handler, which runs after the handler of D1 on the same element. The existing tests for Escape, arrow keys, Enter, and the forced-open specimens must stay green.
- [The own type-ahead differs from Base UI in a detail (a space, the reset time)] → Keep the reset at 500 ms and ignore a space at the start, as Base UI does. The Task 2 cases fix it.
- [A global shortcut on `window` misses a key while the menu is open] → Correct: the menu owns the keys.
