# Design

## Context

The catalog of `@thrashplay/wishem-ui` has a select (`Select.tsx`, on `@base-ui/react/select`) and tabs, but no menu of actions. The asset list (the actions part of the split of #1666) and the entity list (#1654) need a menu that a right click, Shift+F10, and the menu key open. This change adds the component and its specimens. No list uses it in this change.

Base UI 1.9 has `ContextMenu` and `Menu`. `ContextMenu.Trigger` opens only on a right click or a long press, and it puts the menu at the point of the pointer. It has no key that opens it, and with the `open` prop and no right click it puts the menu at the point (0, 0). `Menu.Positioner` takes an `anchor` (an element or a virtual element). So the component uses `Menu.Root` with its own open state and its own anchor (D1).

## Goals / Non-Goals

**Goals:** a `Menu` component with the keys and the focus behavior of the issue; the menu in each state in the style guide, with screenshot tests and axe tests; browser tests of the interactions.

**Non-goals:** a use of the menu in a list of the workbench (#1654, and the actions part of #1666); sub-menus, check items, groups, and separators; a long press on a touch screen; a menu bar.

## Decisions

### D1: `Menu.Root` with its own anchor

`Menu` renders `Menu.Root` from `@base-ui/react/menu` with `open` and `onOpenChange` held in the component, and `modal={false}` (as the select: an open menu does not lock the page, and the two open specimens of the style guide stay open). It renders no `Menu.Trigger`. `Menu.Positioner` gets `anchor`:

- After a right click: a virtual element with a rectangle of size 0 at `clientX`, `clientY` of the event. `side='bottom'`, `align='start'`, `sideOffset={0}`.
- After Shift+F10 or the menu key, and with the `open` prop: the target element. `side='bottom'`, `align='start'`, `sideOffset={4}`.

The positioner keeps its collision avoidance (flip to the top, shift into the window), so the whole menu is in view. The `Menu.Portal` container is `useThemeScopeElement() ?? undefined`, as in `Select`.

### D2: The target gets props, not a wrapper

`Menu` takes a render function as `children`. It calls it with a `MenuTarget`: a `ref`, `onContextMenu`, and `onKeyDown`. The caller spreads them on its own element (for example a `li` with `role='option'`), so `Menu` adds no element to a list. A caller with its own `onKeyDown` calls `target.onKeyDown(event)` first, and does its own work only when `event.defaultPrevented` is false.

`onContextMenu`:

1. Return when the event target is a text control: `event.target` is an `input`, a `textarea`, or `isContentEditable`.
2. Return when `disabled` is true or `items` is empty.
3. Call `event.preventDefault()`.
4. Return when the menu is open.
5. Keep the return element (D4), set the pointer anchor of D1, and open with the reason `pointer`.

`onKeyDown`: the key is the menu key when `event.key === 'ContextMenu'`, or `event.key === 'F10'` with `shiftKey` and no `ctrlKey`, `altKey`, or `metaKey`. For another key, return. Then the same steps 1 to 4, then the target anchor of D1, and open with the reason `keyboard`. Step 3 also stops the browser from a second `contextmenu` event after the key. Step 4 is the guard when a browser still sends one.

### D3: The highlight at the open

When the menu opens with the reason `keyboard`, the first item that is not disabled gets the focus after the popup mounts, so it is highlighted (Base UI follows the focused item). When the menu opens with the reason `pointer`, no item is highlighted until a person moves the pointer or presses a key. With the `open` prop, no item gets the focus and none is highlighted, so the two open specimens of the style guide take no focus. Base UI gives the arrow keys, Home, End, the type-ahead, Enter, and Escape. `loopFocus` stays at its default.

### D4: The focus and the report of a choice

At the open, `Menu` keeps `document.activeElement` as the return element. `Menu.Popup` gets `finalFocus` as a function: for a close by Escape or by a chosen item, it returns the return element when it is still in the document, else `true` (Base UI default). For a close by a click outside, it returns `false`.

An item click stores its ID as the pending choice, and Base UI closes the menu. `onOpenChangeComplete(false)` (after the close and the return of the focus) calls `onSelect(id)` one time with the pending choice and clears it. A close with no choice calls nothing. Thus an action that moves the focus (a rename input) keeps the focus. The implementer checks in the jsdom test that `onSelect` runs when the focus is already on the return element. When Base UI calls `onOpenChangeComplete` before the return of the focus, call `onSelect` in a `requestAnimationFrame` after it, and state it in the report.

### D5: The look

The popup and the items use the classes of the select menu (`Select.tsx`): popup `rounded-md border border-line bg-surface p-1 text-control text-fg shadow-md outline-0`, width `max-w-[min(320px,calc(100vw-16px))]` and `min-w-[160px]`; item `rounded-sm py-[5px] px-2 cursor-default select-none outline-0 break-words`, the highlight `data-highlighted:bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]` and the same rule under `not-data-disabled:st-hover:`, disabled `data-disabled:cursor-not-allowed data-disabled:text-fg-muted data-disabled:opacity-60`. An item is a flex row: the label (`min-w-0 flex-1`), then the shortcut text (`ml-6 shrink-0 text-fg-muted`). Put the shared class strings of the select menu and the menu in one place (`src/components/popup.ts`: `popupClass`, `itemHighlightClass`, `itemDisabledClass`), and use it in both components. The look of the select does not change: its screenshots stay the same.

### D6: The specimens

`src/style-guide/sections/components/MenuSpecimens.tsx`, in a new `SpecimenGroup group='menu'` after `tabs` in `Components.tsx`, and `'menu'` in the list `groups` of `tests/style-guide.spec.ts` (screenshot and axe for each theme). The items of the specimens: `Rename` (shortcut `F2`), `Replace`, `Duplicate` (disabled), `Remove` (shortcut `Delete`).

- "Menu, open": a target box "Asset hero" (D7) with `open`, in a box of 240 by 200 pixels (`data-testid='menu-open'`).
- "Menu, highlighted item": a `Forced state='hover'` that holds a nested `ThemeScope` with the theme of the group (`useThemeScopeTheme()`), and in it a menu with the one item `Rename` (`F2`) and `open`. The popup is in the nested scope, so the forced hover reaches the item (`data-testid='menu-highlighted'`).
- "Menu, narrow": a box of 200 pixels wide, a menu with `open` and the items `Rename` and `Replace the picture with a file from the computer` (`data-testid='menu-narrow'`).
- "Menu, try it": a target box "Asset hero" with `tabIndex={0}` and no `open`, and below it a `p` with `aria-live='polite'` and the text `Last choice: none`, then `Last choice: <label>` (`data-testid='menu-try'`).

### D7: The target box of the specimens

A `div` with `role='group'`, `aria-label='Asset hero'`, the text `hero.png`, and the classes `rounded-sm border border-line bg-ground px-2 py-1 text-control` with the focus ring of a button (`st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text`). It is a specimen helper of the style guide, not a component of the catalog.

## Interfaces

Package `@thrashplay/wishem-ui`, file `src/components/Menu.tsx`, exported from `src/index.ts`:

```ts
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'

export interface MenuItem {
  id: string
  label: string
  /** Dims the item. A person cannot choose it, and the arrow keys skip it. */
  disabled?: boolean
  /** The key of the same action outside the menu, for example `F2`. Shown at the end; also `aria-keyshortcuts`. */
  shortcut?: string
}

/** The props that the caller spreads on the target element. */
export interface MenuTarget {
  ref: (element: HTMLElement | null) => void
  onContextMenu: (event: MouseEvent<HTMLElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

export interface MenuProps {
  /** The accessible name of the menu. */
  label: string
  items: readonly MenuItem[]
  /** Told the ID of the chosen item, after the menu closes and the focus is back. */
  onSelect: (id: string) => void
  /** The menu does not open, and the menu of the web browser stays. */
  disabled?: boolean
  /** Holds the menu open below the target with no interaction, for the style guide. */
  open?: boolean
  children: (target: MenuTarget) => ReactNode
}

export const Menu: (props: MenuProps) => ReactNode
```

## Examples

```tsx
<Menu label='Actions of hero.png' items={items} onSelect={(id) => run(asset, id)}>
  {(target) => (
    <li
      {...target}
      role='option'
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onKeyDown={(event) => {
        target.onKeyDown(event)
        if (!event.defaultPrevented) moveSelection(event)
      }}
    >
      hero.png
    </li>
  )}
</Menu>
```

A person focuses the row and presses Shift+F10. The menu "Actions of hero.png" opens below the row with `Rename` highlighted. Down Arrow highlights `Replace`. Enter closes the menu, the row has the focus, and `onSelect('replace')` runs.

## UI

The option chosen: the menu has the look of the menu of the select (D5). Other options were a menu with icons and a menu with groups and separators. The two lists that use the menu have three actions each, with no icons in the catalog, so the look of the select menu is the smallest one that fits, and the catalog keeps one popup look.

```
 hero.png                        <- target (row)
 ┌──────────────────────┐
 │ Rename            F2 │        <- highlighted (keyboard open)
 │ Replace              │
 │ Duplicate            │        <- disabled, dimmed
 │ Remove        Delete │
 └──────────────────────┘
```

- States: closed, open, item highlighted, item disabled, item with a shortcut text, light and dark. Loading, empty, and error do not apply: with no items, the menu does not open.
- Narrow viewport: the width rule of D5; a long label wraps; the shortcut text does not wrap.
- Keyboard and focus: D2, D3, and D4.

## Package Impact

| Package                                | Published | Bump  | Why                                                     |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------- |
| `@thrashplay/wishem-ui`                | private   | minor | The new component `Menu`, and the shared popup classes. |
| `@thrashplay/wishem-workbench-app`     | private   | patch | The style guide group `menu` and its tests.             |
| `@thrashplay/wishem-agent`             | private   | patch | Depends on `ui`; no change of behavior.                 |
| `@thrashplay/wishem-docs-check`        | private   | patch | Depends on `ui`; no change of behavior.                 |
| `@thrashplay/wishem-workbench-archive` | private   | patch | Depends on `ui`; no change of behavior.                 |

Two changesets: one for `Menu` (`ui` minor), and one for the style guide group (`workbench-app` patch). The gate runner adds the dependents of `ui` at patch as `~/.claude/rules/changesets.md` says.

No architecture change: no package, process, or dependency is added. `render.mjs --check` stays green.

## Rules of the tests

- jsdom tests use `useRender` of `src/test/render.ts` and events as in `Select.test.tsx`. A key event is a `KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })` on the target.
- Each wait in a Playwright test has its own limit, less than the test timeout, and at least 3 times the expected time. No test starts a server: the style guide project of `playwright.config.ts` gives the ports.
- Each new or changed Playwright test runs 5 times before the review: 3 plain runs and 2 runs with `under-load.mjs`. The report gives the result line of each run.
- Only the agent that has the one UI test run runs `test:ui` and updates the baselines.

## The test guide

### Step 1: the component

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/ui exec vitest run src/components/Menu.test.tsx src/components/Select.test.tsx` passes.

### Step 2: the menu in the style guide, by hand

Start the style guide: `pnpm --dir nodejs/wishem/workbench-app exec vite --port 5199 --strictPort`. Open `http://localhost:5199/style-guide.html?only=components-menu` in Chromium. The results are the results after the change:

1. The group `menu` shows "Menu, open", "Menu, highlighted item", "Menu, narrow", and "Menu, try it", in light and in dark. The menus of "Menu, open" are open in both themes. The page scrolls.
2. Right-click the target `hero.png` of "Menu, try it" (light). The menu opens at the pointer. The menu of the browser does not show.
3. Press Escape. The menu closes. The target has the focus ring.
4. Press Shift+F10. The menu opens below the target, and `Rename` is highlighted. Press the Down Arrow key two times. `Remove` is highlighted (`Duplicate` is skipped). Press Enter. The menu closes, the target has the focus, and the line shows `Last choice: Remove`.
5. Press the menu key (or `xdotool key Menu` when the keyboard has no menu key). The menu opens below the target. Click `Duplicate`. The menu stays open. Click outside the menu. The menu closes.
6. Make the window 390 pixels wide. Open "Menu, try it" with Shift+F10. The whole menu is in the window.

Stop the server with Ctrl+C.

### Step 3: the same steps as a program

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=style-guide --grep "menu|select"` passes: the screenshots of the groups `menu` and `forms` match in light and dark, axe finds no violation, and the tests of the menu interactions pass.

## Risks / Trade-offs

- [Headless Chromium does not send `keydown` with the key `ContextMenu` for `page.keyboard.press('ContextMenu')`] → Task 2 checks it first. When the key does not arrive, the test dispatches the `keydown` event with the key `ContextMenu` on the target, and the report says so.
- [Base UI moves the focus to the popup and not to the first item at a keyboard open] → D3 focuses the item after the mount; the jsdom test and the browser test check `data-highlighted` on the first item.
- [The shared popup classes change the select] → D5 moves the same strings; the screenshots of `forms` must match with no update.

## Open issues of the type Bug

#1738 (a check box and a select of a field lose the focus after a change), #1731 (a check box and a select keep a refused choice), and #1689 (the closed asset select cuts the short ID) touch the select of the field row in `workbench-app`. This change does not change that code and does not correct them.
