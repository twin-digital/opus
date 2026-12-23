# @thrashplay/wishem-renderer-react

## 0.5.2

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 15c8c80: Update to the new task option `partial` and the new stage type `Generate`.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- Updated dependencies [4795873]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [fb054dd]
- Updated dependencies [7669796]
- Updated dependencies [53e6843]
- Updated dependencies [68f01fd]
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-scripts@0.7.0
  - @thrashplay/wishem-hub@0.5.0

## 0.5.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-scripts@0.6.1

## 0.5.0

### Minor Changes

- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- 9f7ff4d: The renderer draws the views of a top-level entity that has an enabled `Position` component in one box at `x`, `y` px.
- 92ee6c7: `Renderer` can draw only a list of top-level entities, and `drawnEntities` gives the entities that it draws.
- 53538e1: The types of a script and of a view give a `component-list` prop as a list of strings.
- c8cc722: Add the option `types` to the view types generator. With `types: false`, the generator writes only the prop maps of the sidecars and no `.view.gen.ts` file.

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- a6e3b89: Update the version of the dependency `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager`.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
- e3dfc6c: Fix the minor gaps of the keyboard input map: an AltGr key acts, the case refusal names the file, and the build skips dot files, links, and folders.
- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [a6e3b89]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [d044b71]
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-scripts@0.6.0
  - @thrashplay/wishem-hub@0.4.0

## 0.4.0

### Minor Changes

- d792cd6: `Renderer` draws a smooth number value between two ticks, with the new prop `frames`.
- d792cd6: `Renderer` does not call again a view whose props and tools are the same.
- a03146d: The input map: the file `<Name>.input.json`, its rules, the values of each action, and `collectInputMaps`, in the root entry and in the entry `input-map`.
- a03146d: The player input subsystem: `attachPlayerInput` and the hook `usePlayerInput` send the values of the input maps with `update/send`.
- 9cf517c: A view that throws shows an error box in its place on the product page and on the React page.

### Patch Changes

- fc7daed: Update the Wishem dependencies for the read paths of the sides.
- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: A smooth value that gets a tick during a blend queues the new blend after the running one. Two ticks that arrive together draw at the speed of one tick.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- a99ad21: A screen reader reads the view error of the React page. Each guard of a view shows its own error box.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- 80ea38b: A task can call `eachImage` to run a step on each image of a list.
- Updated dependencies [fc7daed]
- Updated dependencies [fc7daed]
- Updated dependencies [87f514b]
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [4a116c3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [a988acb]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [80ea38b]
- Updated dependencies [fa1baf8]
  - @thrashplay/wishem-scripts@0.5.0
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-hub@0.4.0

## 0.3.1

### Patch Changes

- 7493d98: The packages take the new versions of the Wishem packages that they depend on.
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
  - @thrashplay/wishem-scripts@0.4.0

## 0.3.0

### Minor Changes

- 86b2797: `wishem.send(name, values)` of a view sends the optional values in the payload of `update/send`.
- 86b2797: `wishem.send` gives the outcome `invalid` for values that are not correct, and sends no input.
- 86b2797: `stubViewTools` records the values of each `send` as they are at the time of the call.
- d8c2186: Add `task`, `stopTask`, and `taskOf` to the tools of a view, and to the stubs.
- 7045790: Give an `asset-list` field the type `readonly string[]` in the generated types of scripts and views.
- 067484d: Give an `image-list` field the type of a list of items in the generated view types.

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- b01fd46: Update the dependents of the task chains.
- 0dbc5f9: Update the dependents of the packages that give tasks their declared secrets.
- d3ef9ae: A test type checks the generated view types of an `image-list` field.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- cab0af3: Update the dependencies to the packages that give a task `fetch` in its context.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- d0c11ce: The check and the write of a script or a view give no warning for a field that the prop map does not name. The generator gives that warning.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [0dbc5f9]
- Updated dependencies [0dbc5f9]
- Updated dependencies [620997c]
- Updated dependencies [494b2a7]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [cab0af3]
- Updated dependencies [f701cbb]
- Updated dependencies [4adbd86]
- Updated dependencies [d0c11ce]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [4af2210]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [b804b20]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [0dba777]
- Updated dependencies [0dba777]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-scripts@0.3.0
  - @thrashplay/wishem-hub@0.3.0

## 0.2.0

### Minor Changes

- fa5d657: The entry `view-types` exports `viewSidecarTypes`, which makes the generated types of one sidecar in memory. `generateViewTypes` calls it.
- 44d040b: The prop `wishem` of a React view has `bytesUrl(hash)`. `PortReader` has the optional `bytesUrl`.
- 44d040b: `stubViewTools` takes the second argument `images`.
- 44d040b: The prop `wishem` of a React view has `assetComponent(asset, componentType)`.
- 77e0aa0: The generated view types give a `component` field as a string.
- 08fa274: A view gets the tool `send`, which sends a custom event for its component.

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [fa5d657]
- Updated dependencies [5a47b17]
- Updated dependencies [87d7979]
- Updated dependencies [2bd1f3f]
- Updated dependencies [26b8939]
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
- Updated dependencies [77e0aa0]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [dc1fdb5]
- Updated dependencies [1203318]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [08fa274]
  - @thrashplay/wishem-scripts@0.2.0
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 5ea9a44: Each view gets the reserved prop `wishem` with `setField` and `submit`. The renderer gets the optional port `input`, draws nested views for reference fields, and writes types that follow the type of each field.
- 23535f3: Export `sendInput`, which sends one input message through the input port of a renderer.
- 214862c: Hold the entities of a `reference-list` field and give the view a list of pictures.
- 214862c: Write the types of a `reference-list` field in the generated view types.
- f9d40ec: One picture for each enabled component, in the order of the components, with the mark of the component.
- f9d40ec: The view tools send the ID of the component.
- 69d5669: The generator writes the prop map of a sidecar that has none, and writes the types of the props from the map.
- 69d5669: A React view gets its props from the prop map of its sidecar, and a change of a label does not change them.
- 3023a65: The generated view types give a `bytes` field and an `asset` field as a string.
- 838a454: New package: the React renderer of Wishem. It draws the React views of a model.
- 838a454: The `Renderer` component draws from a port of the hub and draws again when the part `store` changes.
- 838a454: The entry `./view-types` generates the types of the props of each React view. The option `command` gives the command that the header of a generated file names.

### Patch Changes

- de06ddc: A field whose label gives an empty name gives no prop. `viewWarnings` reports it with the kind `empty-name`.
- dacd357: Add a test for the keys of the pictures in a reference list.
- 95ac750: The label rule of the prop names comes from `core`.
- 3023a65: The models that the packages make hold `assets`.
- 0f1c57d: Make the tests of `renderer-react` and `workbench-app` check the parts of a message that matter, fix two documents, and list the resolve conditions of the tests of `renderer-react` in full.
- 45ec052: The tests of the renderer, the table of views, the names of the props, the warnings, and the generated types are stronger. The package has no change of behavior.
- 9dacfe6: The tests of the view inputs and of the nested views are stronger. The package has no change of behavior.
- 5e4ecc0: The tests of the field names and of the view warnings are stronger. The package has no change of behavior.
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
