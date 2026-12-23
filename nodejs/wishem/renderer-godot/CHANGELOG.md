# @thrashplay/wishem-renderer-godot

## 0.3.5

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 15c8c80: Update to the new task option `partial` and the new stage type `Generate`.
- 3759c46: Update the documents of the image history and the dependents of the changed packages.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 27d3024: Bump for the dependency changes of #2651.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.

## 0.3.4

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.3.3

### Patch Changes

- 21665a1: Depend on `construct-manager`, whose task process shows each string of `util.inspect` in full.
- 21665a1: Depend on `host-nodejs` and `construct-manager`, which share one rule of a secret value.
- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the gamepad sources, the field `pad`, and `PAD_FIELD` to the fixture `input-map`.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- 85b12a8: Take the change of `@thrashplay/wishem-update`: a task that these packages run clears a field with `undefined`.
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 269a6d7: Add tests of JPEG and WebP bytes: the bytes URL of a build and the image loader of PixiJS.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- a6e3b89: Update the version of the dependency `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager`.
- 5e9c780: Update the dependency on the construct manager, which now finds the end of a construct process also after a disconnect of its IPC channel.
- 16be692: Depend on `update`, which exports `TASK_STOPPED`.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 2910ae0: Update the dependency on the construct manager, which now finds the end of a task process and of a workbench script process also after a disconnect of its IPC channel.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 3cf4751: Update the dependencies for the session log of the workbench.
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- 78e8c20: Update the dependency on the construct manager, which now reports an earlier process that ends after `thaw` in a failed restart.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- 303b53c: Take in two or more asset files that changed while no construct ran, in one input, at the first open.

## 0.3.2

### Patch Changes

- fc7daed: Update the Wishem dependencies for the read paths of the sides.
- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 7df1742: A script whose prop map names a missing field waits in place of a fault.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- a03146d: Update the Wishem dependencies for the input map.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 857b47f: Updated for the restart fixes of the workbench script process.
- 3601685: fix(wishem): remove the package callout after an install with a restart and a rewind
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- 80ea38b: A task can call `eachImage` to run a step on each image of a list.
- 6e830b6: The start of a product construct no longer counts the start of its process in the limit of 10 seconds. The process has 20 seconds to start. `call-tools.ts` waits 40 seconds for an input of a construct.
- 8fddd46: A restart of `play` clears a `reloadError` when the scripts equal the version of the part `update`.

## 0.3.1

### Patch Changes

- 7493d98: The packages take the new versions of the Wishem packages that they depend on.

## 0.3.0

### Minor Changes

- b6f51f9: The Godot remote port uses version 2 of the link protocol and applies the patches of the parts.
  It closes the connection for a patch that it cannot apply.

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- d5efed1: Write the asset files and `asset-files.json` with the commit step, so a save of a person is not lost. Keep a copy of a hand edit that a rewind replaces. Repair the asset files after a crash.
- 25ec09c: While the workbench runs, it refuses each install when `.npmrc` of the root of the project differs from the file at the start.
- b01fd46: Update the dependents of the task chains.
- a472710: Update the dependents of the packages that add the byte files.
- 0dbc5f9: Update the dependents of the packages that give tasks their declared secrets.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 5a225b8: A removal of an asset file keeps a save of a person in `.wishem/replaced/`.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- cab0af3: Update the dependencies to the packages that give a task `fetch` in its context.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- 9aaeea3: Update the dependencies for the play-test.
- 86b2797: Update the Wishem dependencies for the values of a custom event.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- d8c2186: Update the dependents of the packages that add the status of a task.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- ff7b179: The same change across packages: uses the update proxy of `@thrashplay/wishem-construct-manager`.
- a9ea87e: The `test` script runs only the tests in `src/` and starts no Godot container.

## 0.2.0

### Minor Changes

- 277a081: The GDScript remote port has `bytes_url(hash)`, which gives the URL of the bytes of a content hash.

### Patch Changes

- 44d040b: The packages use the new versions of `renderer-react`, `renderer-pixi`, and `sample-product`, which draw the images of assets.
- 77e0aa0: Read a model or the props of a model with a `component` field.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- dc1fdb5: Build the Docker image on a Node.js 26 base image. The images that use pnpm install corepack with npm.

## 0.1.0

### Minor Changes

- d107430: Add the Godot renderer: a Godot application that reaches a hub through the link with a GDScript client, draws the `ClearColor` view, runs in a Docker container, and has the commands `start`, `godot`, and `test:godot`.
- f90da5b: The package does not start a construct. The script `start` and the export `startGodotConstruct` are removed. The default hub port is 4750.
- cafc9ae: Add `exportGodotPack`, and write screenshots only with the argument `--shots`.
- f9d40ec: One node for each enabled component, in the order of the components, and the component in `entity_at`.
- 69d5669: A Godot view gets its props from the prop map of its sidecar, and a change of a label does not change them.

### Patch Changes

- f90da5b: `runGodot` removes only the old containers that have the same shot folder. Two runs with different shot folders no longer remove the container of each other.
- 214862c: Accept the field type `reference-list` and give its value to a view as a list of IDs.
- 68b689d: The reference client and the GDScript client close the link for malformed messages. `LINK.md` states the rules.
- 9410938: The Godot renderer writes a warning for a label that gives an empty name.
- 9410938: The Godot renderer writes a warning for two labels that give the same name.
- 9410938: The Godot renderer writes a warning for a sidecar whose component type has no definition.
- 7a52830: Close the link when the hub sends a `result` that the contract of the link calls malformed.
- cb53122: The `ClearColor` view fills the viewport with `#ff00ff` when the color is missing or is not `#rrggbb`. The React page, the PixiJS page, and the Godot application draw the same picture.
- e3c70bf: The check for a left Godot container counts only the containers of its own test.
- 95ac750: The sample constructs run the scripts of the sample product.
- 913ad96: Limit `docker build` of the Godot image to 15 minutes.
- 913ad96: Log a line when Docker does not remove the container of a Godot pack export.
- 913ad96: Remove the stage folder and the container of a Godot pack export that SIGINT or SIGTERM stops.
- 913ad96: Say in the error of a failed image build that the build stops at the limit of 15 minutes.
- 913ad96: Keep the caller listeners of SIGINT and SIGTERM in charge of the stop: `exportGodotPack` raises the signal again only when no other listener remains.
- 913ad96: Log a container that `exportGodotPack` does not remove after a stop signal.
