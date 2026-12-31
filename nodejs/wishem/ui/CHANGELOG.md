# @thrashplay/wishem-ui

## 0.5.0

### Minor Changes

- 34b4dab: Add the prop `selection` of `Table`: selectable rows with a roving focus, and the type `TableSelection`.
- b0682e1: Add the component `ToggleButton`, and the props `sort` and `sortable` of `Table` with the types `TableSort` and `SortDirection`.
- b679c4d: The zero state shows an optional action below its text.

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- bbbbea3: An open `Menu` adds no element beside its target, so a listbox that has a row menu holds only its options.
- a26da2c: The tab row scrolls sideways in its column, the menu `More` scrolls when it is higher than the window, and a filled tool panel and the app bar line take the keyboard focus.
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
  - @thrashplay/wishem-core@0.6.0

## 0.4.0

### Minor Changes

- aacfb41: `Tabs` items can have a close button.

## 0.3.1

### Patch Changes

- 403d88b: `wishem-driver state` prints `tasks: working` or `tasks: idle`, and `wishem-change-trial done` counts no try while a task works.

## 0.3.0

### Minor Changes

- de04ca2: Add the `Splitter` component, and the `folded` and `onFold` props of `Panel`. The style guide shows the splitter and the folded panel.
- c07c6b8: Add the component `MenuButton`: a button that opens a menu of actions. Add the style guide group `menu-button`.
- e76bc22: `Thumbnail` has the prop `size`. The value `large` draws a square of 128 pixels.
- c0014e4: The `Menu` component: a menu of actions that a right click, Shift+F10, or the menu key opens on a target.
- 92ee6c7: `Tabs` can fill its container and put the tabs that do not fit in a menu `More`.

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 6074a76: A key in the open menu does not reach the key handlers of the ancestors of the menu.
- 6074a76: Type-ahead in the menu skips a disabled item.
- 3cf4751: `Callout` with the variant `danger`, `TaskStatus` with the status `failed`, and the error text of `Field` have the attribute `data-shown-error`.
- 53538e1: Use the new versions of the packages of Wishem.
- a698a5b: The dark `danger-text` role is `#f47377`, so a refusal line on a warning callout has a contrast ratio of 4.5 or more.
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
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
