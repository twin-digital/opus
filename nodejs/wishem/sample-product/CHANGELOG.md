# @thrashplay/wishem-sample-product

## 0.4.2

### Patch Changes

- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 15c8c80: Update to the new task option `partial` and the new stage type `Generate`.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
  - @thrashplay/wishem-core@0.6.0

## 0.4.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.4.0

### Minor Changes

- 3f55d84: Add the gamepad sources, the field `pad`, and `PAD_FIELD` to the fixture `input-map`.

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- 85b12a8: Take the change of `@thrashplay/wishem-update`: a task that these packages run clears a field with `undefined`.
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 269a6d7: Add tests of JPEG and WebP bytes: the bytes URL of a build and the image loader of PixiJS.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- a6e3b89: Update the version of the dependency `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager`.
- 16be692: Depend on `update`, which exports `TASK_STOPPED`.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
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

## 0.3.0

### Minor Changes

- a03146d: The fixture product `fixtures/input-map/` with the component type `Runner`, its script, its view, and its input map. The root entry exports the IDs of the fixture.

### Patch Changes

- fc7daed: Update the Wishem dependencies for the read paths of the sides.
- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 7df1742: A script whose prop map names a missing field waits in place of a fault.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 857b47f: Updated for the restart fixes of the workbench script process.
- 3601685: fix(wishem): remove the package callout after an install with a restart and a rewind
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- 80ea38b: A task can call `eachImage` to run a step on each image of a list.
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

## 0.2.2

### Patch Changes

- 7493d98: The packages take the new versions of the Wishem packages that they depend on.

## 0.2.1

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 6043d9f: Resume the time when a rewind removes the fault before the pause of the scripts port applies, so one turn gives the same result as separate turns.
- b01fd46: Update the dependents of the task chains.
- 0dbc5f9: Update the dependents of the packages that give tasks their declared secrets.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- cab0af3: Update the dependencies to the packages that give a task `fetch` in its context.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 86b2797: Update the Wishem dependencies for the values of a custom event.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- db493a8: Draw the color `#ff00ff` in the `ClearColor` view of the sample product when the color is missing or is not `#rrggbb`.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- d8c2186: Update the dependents of the packages that add the status of a task.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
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

## 0.2.0

### Minor Changes

- 44d040b: The model of the sample product has the types `Image` and `Sprite`. The root entry exports `IMAGE_TYPE`, `IMAGE_BYTES_FIELD`, `SPRITE_TYPE`, and `SPRITE_IMAGE_FIELD`.
- 44d040b: The sample product has the React view `Sprite`, which draws the image of an asset.
- 44d040b: The sample product has the PixiJS view `Sprite`, which draws the image of an asset.

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 8542ec9: The generated script types of the sample product hold `Refs`.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- 08fa274: The generated script types hold the type of the custom handlers.
- Updated dependencies [277a081]
- Updated dependencies [44d040b]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [dc1fdb5]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 139b3cd: New private package: the sample product, with a model of a color and a count, and a rule that adds 1 to the count at each tick.
- d823333: Export `wrapStore`, the rules of the product for a product construct.
- 421d784: React views for the color and the count: `ClearColor` and `Count`.
- f90da5b: New exports `colorBehavior` and `COLORS`. A product construct with the sample product changes its color at each tick.
- 9708c13: The count of the sample product is a number. The count rule adds 1 to each count that is a number.
- cb53122: Add the subpath export `color-cases` with `COLOR_CASES` and `FALLBACK_COLOR`. `COLOR_CASES` is the table of values that are colors and values that are not. `FALLBACK_COLOR` is `#ff00ff`.
- f9d40ec: The exports `COUNTER_COMPONENT` and `COLOR_COMPONENT`.
- 95ac750: Breaking: the count and the color are the scripts `Count` and `Color`, and the export `behaviors` is removed.
- d04cdf9: The sample product exports `countBehavior` and the list `behaviors` in place of `withCountRule` and `wrapStore`.

### Patch Changes

- 7328c0a: Add tests for the count behavior and the root entry of the sample product.
- 532c324: Test that the color behavior keeps each field that is not the color.
- cf2c8d6: Test of the table `COLOR_CASES` checks each case of the design, with the type of its value.
- f9d40ec: The model folders and the constructs use the new form of the model.
- 69d5669: The sidecars hold their prop maps.
- Updated dependencies [5ea9a44]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [51689f8]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [95ac750]
- Updated dependencies [3717332]
- Updated dependencies [3717332]
- Updated dependencies [3717332]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [37070eb]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
  - @thrashplay/wishem-core@0.1.0
