# @thrashplay/wishem-renderer-pixi

## 0.3.3

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-hub@0.5.0

## 0.3.2

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 269a6d7: Add tests of JPEG and WebP bytes: the bytes URL of a build and the image loader of PixiJS.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 53538e1: Use the new versions of the packages of Wishem.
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
  - @thrashplay/wishem-hub@0.4.0

## 0.3.1

### Patch Changes

- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-hub@0.4.0

## 0.3.0

### Minor Changes

- d8c2186: Add `task`, `stopTask`, and `taskOf` to the tools of a view, and to the stubs.

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- b01fd46: Update the dependents of the task chains.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [f701cbb]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-hub@0.3.0

## 0.2.0

### Minor Changes

- 44d040b: The renderer loads, checks, caches, and releases the textures of content hashes.
- 44d040b: A PixiJS view gets the tools `assetComponent` and `texture` as the fourth argument of `update`.
- 44d040b: The package exports `stubPixiViewTools` for tests of PixiJS views.

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 77e0aa0: Read a model or the props of a model with a `component` field.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [277a081]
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
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- ced6862: New private package: the PixiJS renderer, which draws the PixiJS views of the components of a port of the hub on a PixiJS stage.
- f9d40ec: One display object for each enabled component, in the order of the components, and the component in `entityAt`.
- 69d5669: A PixiJS view gets its props from the prop map of its sidecar, and a change of a label does not change them.

### Patch Changes

- 214862c: Accept the field type `reference-list` and give its value to a view as a list of IDs.
- fa9b43c: A field whose label gives an empty name gives no prop.
- fa9b43c: The renderer writes one warning with `console.warn` for each field whose label gives an empty name.
- 3b8b801: The renderer gives one warning for each field whose label gives the same name as an earlier field.
- 3b8b801: The renderer gives one warning for a view whose sidecar names a component type that has no definition.
- 72c64c2: The tests are stronger. The behavior does not change.
- 60c13b1: Keep the object hidden when its view hides it on the update after a failed update.
- dbd9333: Test the sort of an empty-name warning before a same-name warning.
- 76f7321: Add tests for the visibility of an object after a failure of its view.
- 4cbfd1c: The tests of the renderer and of the prop names are stronger. The package has no change of behavior.
- Updated dependencies [5ea9a44]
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
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [68b689d]
- Updated dependencies [3adc5a1]
- Updated dependencies [64efce8]
- Updated dependencies [51689f8]
- Updated dependencies [a6b3ba2]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [96c1755]
- Updated dependencies [b19239f]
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
- Updated dependencies [52d739c]
- Updated dependencies [37070eb]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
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
  - @thrashplay/wishem-core@0.1.0
