# @thrashplay/wishem-ui

The general components of the Wishem catalog, with the design tokens and the CSS of the workbench. This package is private.

## Use

```ts
import { Button, Callout } from '@thrashplay/wishem-ui'
```

```css
@import '@thrashplay/wishem-ui/theme.css';
```

The entry exports only the top-level components and the types of their props. It exports no hook and no helper.

## Components

`Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Menu`, `MenuButton`, `Panel`, `Quote`, `Select`, `Spinner`, `Splitter`, `Table`, `Tabs`, `TaskStatus`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, `ToggleButton`, and `ZeroState`.

## Callout

A `danger` `Callout` has the attribute `data-shown-error` on its root. The page observer of `workbench-app` reports the text of each element with this attribute, or with the role `alert`, to the session log. The attribute changes no class and no look.

## Field

The error text of a `Field` (the `<p>` that `aria-describedby` of the control names) has the attribute `data-shown-error`. A `Field` with no error has no such element.

## Menu

`Menu` shows a menu of actions for one target, such as a row of a list. It adds no element to the page: `children` is a render function. `Menu` calls it with a `MenuTarget` (`ref`, `onContextMenu`, and `onKeyDown`), and the caller spreads these props on its own element.

```tsx
<Menu label='Actions of hero.png' items={items} onSelect={choose}>
  {(target) => <li role='option' {...target} />}
</Menu>
```

A right click on the target opens the menu at the pointer. Shift+F10 or the menu key opens it below the target. A text control, a disabled menu, and a menu with no items keep the menu of the web browser.

A caller with its own `onKeyDown` calls `target.onKeyDown(event)` first. It does its own work only when `event.defaultPrevented` is `false`.

`onSelect` runs one time with the ID of the chosen item, after the menu closes and the focus is back on the target. A close with no choice (Escape, or a click outside) does not call it. So `onSelect` can move the focus, for example to a rename input.

A key in the open menu does not reach a key handler of an ancestor of `<Menu>`, except Tab. Escape closes the menu, and the focus goes back to the target.

Type-ahead, the arrow keys, Home, and End skip a disabled item.

## ToggleButton

`ToggleButton` is a `button` with `aria-pressed`. `pressed` gives the state, and a click, Enter, or Space calls `onPressedChange` with the other state. It has the look of the neutral `Button`; not pressed, its text is `fg-muted`. Pressed, it has the surface `ground`, an `accent` border, the text `fg`, and a check mark before the label. The check mark is hidden from a screen reader, and has an empty place of the same width when the button is not pressed. `count` shows after the label in `font-mono` and is a part of the name. `disabled` is the native attribute.

```tsx
<ToggleButton pressed={showErrors} onPressedChange={setShowErrors} count={2}>
  Errors
</ToggleButton>
```

## MenuButton

`MenuButton` is a button with a label that opens a menu of actions below it. It has the look of `Menu`. Each item is data: `id`, `label`, and the optional `disabled`, `shortcut`, and `href`.

```tsx
<MenuButton label='Project' items={items} onSelect={choose} variant='night' />
```

Enter, Space, or Down Arrow on the button opens the menu and highlights the first item that is not disabled. The arrow keys, Home, and End move the highlight and skip a disabled item. Escape closes the menu with no choice. After a close, the button has the focus.

`onSelect` runs with the ID of a chosen item. An item with `href` is a link: the web browser opens it, and `onSelect` is not called. `open` holds the menu open with no interaction, for the style guide. The menu is drawn in the nearest `ThemeScope`.

## Panel

With `onFold`, the header of `Panel` starts with a quiet button with the name `Fold <title>` or `Open <title>`, `aria-expanded`, and `aria-controls` of the body. `folded` hides the body and the footer. They stay mounted, so a text input keeps its value. With no `onFold`, `Panel` ignores `folded` and draws no button.

## Splitter

`Splitter` is a focusable `separator` with the name `label`, `orientation`, and the values `value`, `min`, and `max` (`aria-valuetext` is `<value> pixels`). The caller owns the value. `onChange` gets each new value in the range. `onReset` runs for Enter and for a double click.

The arrow keys of the axis change the value by 16, and by 64 with Shift. Home gives `min`, and End gives `max`. `direction` `-1` reverses the keys and the drag: the value grows to the left or up. A drag uses pointer capture and the distance from the start value.

```tsx
<Splitter
  label='Panel width'
  orientation='vertical'
  value={width}
  min={320}
  max={900}
  onChange={setWidth}
  onReset={reset}
/>
```

## Table

`Table` shows a `table` in a region that has the name `label` and the focus order 0. The region scrolls across when the table is wider than its container, so that the arrow keys scroll it. `columns` give the header and an optional CSS `width` for each column. A column with no width takes the rest. `rows` give a `key` and the `cells` by column ID, in the order to show. With no row, `Table` shows `empty` and no table.

`selection` (`{ selected?, onActivate }`) makes the rows selectable. The `table` then has the role `grid` and `aria-readonly`, and each row has `aria-selected` (`true` for the key `selected`). The rows take the focus in place of the region, which then has no focus order. One row has the focus order 0: the row with the focus, else the selected row, else the first row. Up, Down, Home, and End move the focus and do not select. Enter, Space, and a click call `onActivate` with the key of the row. A click that ends a text selection does not call it. Left and Right scroll the region by 40 pixels. The selected row has the surface `ground` and a start border of 2 pixels in `accent`. A row with the focus shows an outline in `accent`.

`sort` (`{ column, direction, onSort }`) with `sortable` on a column makes the header of that column a button with the header text. A click, Enter, or Space calls `onSort` with the column ID. The header of `sort.column` has `aria-sort` (`ascending` or `descending`) and shows the arrow `▲` or `▼`, hidden from a screen reader. No other header has `aria-sort`. `Table` does not change the order of `rows`. With `selection`, the header buttons come before the focused row in the Tab order.

## Tabs

`TabItem.after` shows content after the label, inside the tab. Its text is a part of the name of the tab.

`TabItem.close` gives the tab a button with the name `label`, after the tab and outside the tab list, and the key `Delete`. Only the button of the selected tab is in the Tab order. After the item leaves, the tab at its place has the focus. That tab is also selected when the closed tab was selected.

With `panels` (one node for each item ID), `Tabs` keeps each panel mounted. It hides each panel of a tab that is not selected, and each tab has `aria-controls` of its own panel. With no `panels`, `Tabs` shows `children` as the panel of the selected tab.

With `fill` and `panels`, `Tabs` takes the height of its container, and each panel scrolls by itself. With `more`, the tabs that do not fit go into a menu button with the label of `more` at the end of the tab list. A tab with `keep`, and the selected tab, stay in the tab list. A choice in the menu selects the tab and moves the focus to it.

## TaskStatus

`TaskStatus` shows one `TaskView` of `@thrashplay/wishem-core`: the status, the marks `Out of date` and `Cycle`, the event, the progress, and the error. With `onStop`, it shows `Stop` while the task works.

When `cycle` has one or more IDs, `TaskStatus` shows the badge `Cycle`. When `error` is also `null`, it shows the line `A chain of tasks makes a cycle: <cycle>`. When `error` has a value, it shows the error and no cycle line.

A `TaskStatus` with the status `failed` has the attribute `data-shown-error` on its root. The other statuses do not have it.

```tsx
<TaskStatus task={wishem.task} onStop={wishem.stopTask} />
```

## Tokens and CSS

- `src/styles/tokens.css` holds the token values.
- `src/styles/theme.css` is the Tailwind entry. It scans the source of this package.
- The style guide in `workbench-app` shows each component and token.
