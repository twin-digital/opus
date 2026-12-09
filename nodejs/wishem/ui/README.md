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

`Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `Table`, `Tabs`, `TaskStatus`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`.

## Table

`Table` shows a `table` in a region that has the name `label` and the focus order 0. The region scrolls across when the table is wider than its container, so that the arrow keys scroll it. `columns` give the header and an optional CSS `width` for each column. A column with no width takes the rest. `rows` give a `key` and the `cells` by column ID, in the order to show. With no row, `Table` shows `empty` and no table.

## Tabs

`TabItem.after` shows content after the label, inside the tab. Its text is a part of the name of the tab.

With `panels` (one node for each item ID), `Tabs` keeps each panel mounted. It hides each panel of a tab that is not selected, and each tab has `aria-controls` of its own panel. With no `panels`, `Tabs` shows `children` as the panel of the selected tab.

## TaskStatus

`TaskStatus` shows one `TaskView` of `@thrashplay/wishem-core`: the status, the marks `Out of date` and `Cycle`, the event, the progress, and the error. With `onStop`, it shows `Stop` while the task works.

When `cycle` has one or more IDs, `TaskStatus` shows the badge `Cycle`. When `error` is also `null`, it shows the line `A chain of tasks makes a cycle: <cycle>`. When `error` has a value, it shows the error and no cycle line.

```tsx
<TaskStatus task={wishem.task} onStop={wishem.stopTask} />
```

## Tokens and CSS

- `src/styles/tokens.css` holds the token values.
- `src/styles/theme.css` is the Tailwind entry. It scans the source of this package.
- The style guide in `workbench-app` shows each component and token.
