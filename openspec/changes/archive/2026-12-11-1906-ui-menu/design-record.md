# Design record

Text that no implementer needs. The implementers read design.md.

## The outline

- Parts: one. A `Menu` component in `ui` and its specimens in the style guide of `workbench-app`.
- Seams: `ui` exports `Menu`, `MenuItem`, `MenuProps`, and `MenuTarget`. The consumers (#1654 entity list, the actions part of the split of #1666) spread `MenuTarget` on their row.
- Tasks: Task 1 is the component, its jsdom tests, and the specimens with screenshot and axe tests. Task 2 is the browser tests of the interactions and the README of `ui`.
- Dependencies: none open. This change blocks #1654 and the actions part of the split of #1666.
- Decomposition: none. Two tasks, and no part merges alone.

## Source of the change

Ruling R1 of the split of #1666 makes the `Menu` component change C, with its own issue #1906. Ruling R4 lets C be planned at once. The name rule R3 of the same ruling is about the asset name of part A; this change has no asset name.

## Options that the design did not take

- `ContextMenu` of Base UI. `ContextMenu.Trigger` opens only on a right click or a long press, and puts the menu at the point of the pointer. It has no key that opens it, and with the `open` prop and no right click it puts the menu at (0, 0). `Menu.Positioner` takes an `anchor` (an element or a virtual element). A key open needs a synthetic `contextmenu` event. `Menu.Root` with an own anchor gives the three ways to open with one code path.
- A wrapper element around the target. It adds an element inside a `ul` or a listbox, which breaks the list roles. The render function puts the props on the element of the caller.
- `aria-haspopup='menu'` on the target. ARIA 1.2 does not permit it on the roles `option` and `listitem`, which are the roles of the rows that use the menu.
- A menu with icons, or with groups and separators. No consumer needs them now.
- A highlight of the first item for the `open` prop. Two open specimens (light and dark) cannot both have the focus, so the prop open highlights nothing, and the specimen "Menu, highlighted item" shows the highlight with the forced hover.

## The other UI options

Other options were a menu with icons and a menu with groups and separators. The two lists that use the menu have three actions each, with no icons in the catalog, so the look of the select menu is the smallest one that fits, and the catalog keeps one popup look.

```
 hero.png                        <- target (row)
 ┌──────────────────────┐
 │ Rename            F2 │        <- highlighted (keyboard open)
 │ Replace              │
 │ Duplicate            │        <- disabled, dimmed
 │ Remove        Delete │
 └──────────────────────┘
```

## Open issues of the type Bug

#1738 (a check box and a select of a field lose the focus after a change), #1731 (a check box and a select keep a refused choice), and #1689 (the closed asset select cuts the short ID) touch the select of the field row in `workbench-app`. This change does not change that code and does not correct them.
