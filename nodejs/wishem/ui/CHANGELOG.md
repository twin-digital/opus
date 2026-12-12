# @thrashplay/wishem-ui

## 0.3.0

### Minor Changes

- de04ca2: Add the `Splitter` component, and the `folded` and `onFold` props of `Panel`. The style guide shows the splitter and the folded panel.
- e76bc22: `Thumbnail` has the prop `size`. The value `large` draws a square of 128 pixels.
- c0014e4: The `Menu` component: a menu of actions that a right click, Shift+F10, or the menu key opens on a target.

### Patch Changes

- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 6074a76: A key in the open menu does not reach the key handlers of the ancestors of the menu.
- 6074a76: Type-ahead in the menu skips a disabled item.
- 3cf4751: `Callout` with the variant `danger`, `TaskStatus` with the status `failed`, and the error text of `Field` have the attribute `data-shown-error`.
- a698a5b: The dark `danger-text` role is `#f47377`, so a refusal line on a warning callout has a contrast ratio of 4.5 or more.
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
  - @thrashplay/wishem-core@0.5.0

## 0.2.0

### Minor Changes

- f269512: The component `Table`.
- f269512: The option `after` of a tab.
- f269512: The option `panels` of `Tabs`.

### Patch Changes

- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
  - @thrashplay/wishem-core@0.4.0

## 0.1.0

### Minor Changes

- 3bf028f: `TaskStatus` shows the badge `Cycle` for a cycle of tasks, and the line of the cycle when the task has no error.
- 0fcfceb: Add the package `@thrashplay/wishem-ui`: the general components, the design tokens, and the CSS.
- d8c2186: Add the component `TaskStatus`.

### Patch Changes

- 32765b2: End a wish as stopped when a stop comes during the store of the wish, before the adapter starts. Show no hover colour on a disabled tab.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- b6f51f9: Update the dependency `@thrashplay/wishem-core`.
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [f701cbb]
- Updated dependencies [b6f51f9]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
  - @thrashplay/wishem-core@0.3.0
