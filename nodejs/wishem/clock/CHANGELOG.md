# @thrashplay/wishem-clock

## 0.1.5

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- Updated dependencies [975c5b6]
  - @thrashplay/wishem-hub@0.5.0

## 0.1.4

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 53538e1: Use the new versions of the packages of Wishem.
- @thrashplay/wishem-hub@0.4.0

## 0.1.3

### Patch Changes

- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- Updated dependencies [0691377]
  - @thrashplay/wishem-hub@0.4.0

## 0.1.2

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- b01fd46: Update the dependents of the task chains.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- d8c2186: Update the dependents of the packages that add the status of a task.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- b77d1d2: Give the type-check tests a limit of 30 s so that a slow CI runner does not time them out.
- Updated dependencies [6576e6c]
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [f701cbb]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [95a7702]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-hub@0.3.0

## 0.1.1

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [277a081]
- Updated dependencies [dc1fdb5]
  - @thrashplay/wishem-hub@0.2.0

## 0.1.0

### Minor Changes

- 421d784: The part `time` can hold the step length of the clock. `createTime` takes the option `stepMs`.
- 73432e7: New package: the time of a construct. `createTime` makes the time subsystem, and `startClock` sends ticks at normal speed while the construct runs.

### Patch Changes

- 139b3cd: A package that has no Node.js types can import the source of the clock.
- 139b3cd: The clock measures the real time from the start of the hub, so a clock that starts before the hub sends no late ticks.
- 21834a2: The example of the README and its test agree.
- 7a9e129: The replay test of the clock waits for the `time/advance` input with a time limit.
- 58e0189: A test proves that a package with no Node.js types can import the clock.
- 2562f8e: Test the lower limit of the step length of the part `time`.
- fcf369e: The tests of the default source of real time of the clock are stronger. The package has no change of behavior.
- bdbc697: The clock uses `performance.now()`, not `Date.now`, as its default source of real time.
- 86b2e37: The clock sends no late ticks after a rewind: it measures the real time again from the time of the rewind.
- Updated dependencies [5ea9a44]
- Updated dependencies [d823333]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [b36bb42]
- Updated dependencies [68b689d]
- Updated dependencies [3adc5a1]
- Updated dependencies [64efce8]
- Updated dependencies [a6b3ba2]
- Updated dependencies [96c1755]
- Updated dependencies [b19239f]
- Updated dependencies [52d739c]
- Updated dependencies [b7d80d7]
- Updated dependencies [24b02f3]
- Updated dependencies [cbbd4e9]
- Updated dependencies [24fbcff]
- Updated dependencies [3197928]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [b655a01]
  - @thrashplay/wishem-hub@0.1.0
