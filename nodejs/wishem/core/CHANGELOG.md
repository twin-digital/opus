# @thrashplay/wishem-core

## 0.6.0

### Minor Changes

- 4795873: The new function `duplicateEntity` gives the copy of an entity (#1654).
- 34ce665: Add the load part (`createModelLoad`, `isModelLoaded`) and the held store (`holdStore`): a store that refuses each input until its loader replaces the model.
- 4868ca5: Add `typeLabels` and `entityNames`. `entityNames` gives the text of each entity: the name, or the labels of its component types with a number for each repeat, or `No components`.
- 4868ca5: The label of the thing of a model problem for an entity with a name is `<name> (<short ID>)`. An entity with no name keeps `Entity <short ID>`.
- 4868ca5: Add the input `set-entity-name` and `storeInputs(id).setEntityName`. The input names an entity with each rule of `set-asset-name`.

### Patch Changes

- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- Updated dependencies [975c5b6]
  - @thrashplay/wishem-hub@0.5.0

## 0.5.0

### Minor Changes

- 3ffd5d5: A requirement item matches the first field whose label is its name, and else the first field whose prop name is its name.
- 10db05b: The store applies the inputs `set-component-type-label` and `set-field-label`.
- 9f7ff4d: Add `positionOf`, `POSITION_TYPE_ID`, `POSITION_X_FIELD_ID`, `POSITION_Y_FIELD_ID`, and the type `EntityPosition`: the position of an entity from its `Position` component.
- 37a3a57: Add the export `isAssetFilePath`: the rule of the path `assets/<name>` of an asset file (#1690).
- e3cccd2: `core` exports the name rule of an entity and of an asset: `isNameField`, `nameFields`, `nameFieldOf`, `nameOf`, and the type `NameFieldPlace`.
- e3cccd2: The store has the input `set-asset-name` (`storeInputs(id).setAssetName`) and the type `SetAssetNamePayload`. The input sets, adds, or clears the name of an asset.
- e3cccd2: The input `remove-asset` accepts `clear: true` (`storeInputs(id).removeAsset(asset, { clear: true })`) and the type `RemoveAssetOptions`. With `clear: true`, the input removes the asset and clears each use of it in the same input.
- 53538e1: Add the field type `component-list`: an ordered list of distinct component IDs.

### Patch Changes

- f51b7eb: Name the second entity or the second asset as a whole in the problem of a duplicate ID.
- f51b7eb: Print the line and the column in the terminal line of a problem, as `<file>:<line>:<column>`.
- f51b7eb: The message of text that is not valid JSON has no `(line N)` when the parser gives the position.
- 42e177d: The rename and the clear of `set-asset-name` do not check the whole model.
- 42e177d: `set-asset-name` refuses a type ID that exists with one problem.
- @thrashplay/wishem-hub@0.4.0

## 0.4.0

### Minor Changes

- 87f514b: Add the part of the asset files: the subsystem `createAssetFilesPart`, its input, its check, and the IDs `asset-files` and `product-asset-files`.
- d792cd6: A `number` field can have the key `smooth`, which lets a renderer draw its value between two ticks.
- 3311ae3: The code part has the role `tests` (`tests/<name>.playtest.json`).
- f269512: The part `problems` and the problem list (`attachProblemList`) hold the present problems of the product.
- f269512: `Problem` has the optional `line` and `column`.
- 27d84d1: The store has the input `write-fields`, which applies a list of field writes as one input and refuses the whole list when one write is refused.

### Patch Changes

- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- 27d84d1: A write of a `string`, `number`, or `boolean` field with a value that agrees with the field type is faster, because the store does not check the whole model.
- 27d84d1: The check of a model is faster for a model with many IDs.
- Updated dependencies [0691377]
  - @thrashplay/wishem-hub@0.4.0

## 0.3.0

### Minor Changes

- 6576e6c: Add the code part (`createCode`): a model subsystem that holds the text of the code files, with the input `set-files`.
- b01fd46: Give one validation warning for each cycle of component references.
- b01fd46: Add `describeComponentCycle`, which names the components of a cycle of references.
- edabd3e: The input `add-component` takes `asset` in place of `entity` and adds a component to an asset.
- edabd3e: The input `remove-component` removes a component of an asset. An unknown ID gives the problem `No component has the ID "<ID>"`.
- edabd3e: The input `remove-field` also removes the values of the field from the components of the assets.
- edabd3e: The input `remove-component-type` also refuses the removal of a component type that a component of an asset has.
- 98c27b6: The store applies the new input `replace-definitions`. It replaces the definitions and keeps the values of each field that stays the same.
- 31f36d5: Add the rule of a secret name (`secretNameProblem`) and the key `secrets` of a script sidecar (`parseSecretNames`, `LoadedScript.secrets`). The generator writes the type `Secrets` for a sidecar that declares secrets.
- d8c2186: Add `taskView`, `TaskView`, `IDLE_TASK`, and the names of the inputs of the tasks.
- 7045790: Add the field type `asset-list`, a list of asset IDs. The inputs `add-reference` and `remove-reference` work on it.
- 048598d: Add the part `packages` (`createPackages`) with the inputs `packagesInputs` and the rules of a package name, a range, and a side.
- 067484d: Add the field type `image-list` (a list of image items), the type `ImageItem`, and `modelHashes`. The store checks the image of each item with the byte index.

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 95a7702: Update the dependents of the task runner.
- 7045790: Find the field definition of each value and the asset of each use with a map. The time of `validateModel` grows with the size of the model.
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

## 0.2.0

### Minor Changes

- 77e0aa0: Add the field type `component`. Its value is the ID of a component.
- 77e0aa0: Breaking: `requires` of a `component` field is a list of the fields that the target must have. `FieldDefinition.requires` is `Id | FieldRequirement[]`.
- 77e0aa0: A reference that is not valid is a warning of the validation, not an error.
- 77e0aa0: Add the option `targets` of `validateModel`. It checks a reference against other models.
- 77e0aa0: Add `coversMediaType`.
- 77e0aa0: Add `meetsRequirement`.
- 77e0aa0: Add `findComponent`.
- 77e0aa0: Add `checkComponentReference`.
- 77e0aa0: Add `componentTargets`.
- 77e0aa0: Add `describeRequirementItem`.
- 1a942a6: Add the byte index: a model subsystem with one entry for each content hash, and its input `add`.
- 1a942a6: Add `normalizeMediaType`. It gives the media type of a text in lowercase with no parameters.
- 1a942a6: Add `bytesProblems`. It gives the problems of each `bytes` value whose hash has no entry, or whose media type its field does not accept.
- 1a942a6: Add the option `byteIndex` of `createStore`. The store refuses a hash that the byte index does not have.

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 44d040b: `assetComponent` takes an object that holds the list of assets.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [277a081]
- Updated dependencies [dc1fdb5]
  - @thrashplay/wishem-hub@0.2.0

## 0.1.0

### Minor Changes

- 5ea9a44: Add the field types `number`, `boolean`, and `reference`. The store refuses `remove-entity` for an entity that a different entity refers to.
- 214862c: Make `isEqual` compare two JSON values of any kind, and make `set-field` keep the part for an equal list.
- 214862c: Add the store inputs `add-reference` and `remove-reference` for a `reference-list` field.
- 214862c: Add the field type `reference-list`, a list of entity IDs in order.
- f70b6b9: The store has the input `store/clear-field`, with `storeInputs().clearField` and the type `ClearFieldPayload`. The input removes the value of a field and keeps the component.
- df7c5ea: The input `add-entity` takes an optional `index` that sets the position of the new entity.
- f9d40ec: The components of an entity are an ordered list, each with an ID and the flag `enabled`, and an entity has `enabled`.
- f9d40ec: `enabledComponents`.
- f9d40ec: The inputs `set-entity-enabled` and `set-component-enabled`.
- f9d40ec: The field inputs address a component by its ID, and `set-field` does not add a component.
- 95ac750: The label rule of the prop names: `fieldName`, `propNames`, `newPropMap`, and `mappedProps`.
- 3717332: The store has the inputs `add-component-type` and `remove-component-type`. A removal is refused while a component has the type.
- 3717332: The store has the inputs `add-component` and `remove-component`, which add a component to an entity and remove it.
- 3717332: The store has the inputs `add-field` and `remove-field`. `remove-field` also removes the values of the field from each component of the type.
- 3023a65: Add `acceptsMediaType`, which tells whether a list `accept` accepts a media type.
- 3023a65: The component inputs apply to a component of an asset.
- 3023a65: Add `assetComponent`, which gives the first enabled component of one type of an enabled asset.
- 3023a65: Add the field type `asset`, with the optional required component type `requires`.
- 3023a65: Add the store inputs `add-asset`, `remove-asset`, and `set-asset-enabled`.
- 3023a65: The model has the collection `assets`, whose items have the form of an entity. **Breaking:** code that makes a `Model` must add `assets`.
- 3023a65: Add the field type `bytes`, with the list `accept` of media types.
- 3023a65: Add `isBytesHash`, which tells whether a value is a content hash.
- 3023a65: Add `isMediaTypePattern`, which tells whether a value is a media type of a list `accept`.
- 37070eb: Add `createStore`, a model subsystem for a hub that holds the definitions and the entities of a model and applies the inputs that change them.
- ecc7fc3: Export `isEqual`, the comparison of two models that the store uses.
- 274f162: New package: the Wishem core. It validates a model and serves its snapshot.
- 21aa38f: Export `CoreReader`, the read operations of a core (`getSnapshot` and `subscribe`).
- ecc7fc3: Remove `createCore`, `Core`, and `CoreReader`. The store holds the model.

### Patch Changes

- 46d64c9: A warning of a duplicate label has a path that ends at the label of the later definition.
- 51689f8: The problem text for a number that is not finite names the real value (NaN, Infinity) and not null.
- bb32932: The tests of `validateModel` check the text of the value in the message of a type mismatch.
- 19f055c: Test the order and the text of the warning of a duplicate label.
- dacd357: Add tests for the list validation and the list inputs.
- 0cba44c: The store does not freeze the array of the caller for a list of references.
- f92552b: Add a test for an empty list of references in `validateModel`.
- 046306c: Test the position of add-entity: a reference to an entity after the position, and an index that JSON cannot hold.
- 5888d4b: The tests of the field types and their messages are stronger. The package has no change of behavior.
- b655a01: Strengthen the tests of the store after a break-test with two passes. The package has no change of behavior.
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
