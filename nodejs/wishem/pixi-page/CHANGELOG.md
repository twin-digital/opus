# @thrashplay/wishem-pixi-page

## 0.1.7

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
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-clock@0.1.5
  - @thrashplay/wishem-renderer-pixi@0.3.3
  - @thrashplay/wishem-hub@0.5.0

## 0.1.6

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.1.5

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
- c66e2a6: Remove the script `test:ui:update`. The baselines of the screenshot tests come from the images of a run of the pull request checks (`ci-baselines.mjs`).
- c66e2a6: A UI test run with no `CI` variable compares no screenshot and skips each `: screenshot` test.
- 2910ae0: Update the dependency on the construct manager, which now finds the end of a task process and of a workbench script process also after a disconnect of its IPC channel.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 3cf4751: Update the dependencies for the session log of the workbench.
- 58547a9: Update the dependency on the browser server, which has the option `container`.
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- 78e8c20: Update the dependency on the construct manager, which now reports an earlier process that ends after `thaw` in a failed restart.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- 303b53c: Take in two or more asset files that changed while no construct ran, in one input, at the first open.
- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [269a6d7]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-clock@0.1.4
  - @thrashplay/wishem-renderer-pixi@0.3.2
  - @thrashplay/wishem-hub@0.4.0

## 0.1.4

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
- Updated dependencies [87f514b]
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-clock@0.1.3
  - @thrashplay/wishem-renderer-pixi@0.3.1
  - @thrashplay/wishem-hub@0.4.0

## 0.1.3

### Patch Changes

- 7493d98: The packages take the new versions of the Wishem packages that they depend on.

## 0.1.2

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 4daa3f2: End each process of a browser test run when the run ends, also after a time limit or a signal, so that no server stays on its port.
- d5efed1: Write the asset files and `asset-files.json` with the commit step, so a save of a person is not lost. Keep a copy of a hand edit that a rewind replaces. Repair the asset files after a crash.
- 25ec09c: While the workbench runs, it refuses each install when `.npmrc` of the root of the project differs from the file at the start.
- b01fd46: Update the dependents of the task chains.
- a472710: The sample construct serves the bytes of the byte files.
- 0dbc5f9: Update the dependents of the packages that give tasks their declared secrets.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 5a225b8: A removal of an asset file keeps a save of a person in `.wishem/replaced/`.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- cab0af3: Update the dependencies to the packages that give a task `fetch` in its context.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- 4c46330: Two worktrees can run the browser tests at the same time: each run selects its own ports.
- 9aaeea3: Update the dependencies for the play-test.
- 86b2797: Update the Wishem dependencies for the values of a custom event.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- d8c2186: Update the dependents of the packages that add the status of a task.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- ff7b179: The same change across packages: uses the update proxy of `@thrashplay/wishem-construct-manager`.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [f701cbb]
- Updated dependencies [4adbd86]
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
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-hub@0.3.0
  - @thrashplay/wishem-clock@0.1.2
  - @thrashplay/wishem-renderer-pixi@0.3.0

## 0.1.1

### Patch Changes

- 277a081: The PixiJS page server passes `/bytes/<hash>` to its construct, through `browser-server`.
- 44d040b: The PixiJS page draws the image of a `Sprite` component with the view `Sprite` of the sample product.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [277a081]
- Updated dependencies [277a081]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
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
- Updated dependencies [dc1fdb5]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-clock@0.1.1
  - @thrashplay/wishem-core@0.2.0
  - @thrashplay/wishem-renderer-pixi@0.2.0

## 0.1.0

### Minor Changes

- ced6862: New private package: the PixiJS page and its construct in a Node.js process, started together by one `start` command.
- f90da5b: The package does not start a construct and has no `--paused` option. The option `--hub-port` names the construct to draw. The default port is 4750.

### Patch Changes

- 5ea9a44: The page keeps the same subsystem IDs when its link connects again.
- 1df30bf: The start scripts of the PixiJS page and the workbench stop with exit code 0 on a terminate signal that arrives during the start.
- 178ea42: The browser server and the page server come from one shared package. No behavior of a test server changes.
- 23a7fd2: The PixiJS page server prints one short line when no construct answers the link. It prints no Vite stack trace at each retry. A reset of the link by the browser prints nothing. A plain HTTP request to `/link` gets status 502.
- cb53122: The `ClearColor` view fills the viewport with `#ff00ff` when the color is missing or is not `#rrggbb`. The React page, the PixiJS page, and the Godot application draw the same picture.
- b18ab9a: The PixiJS page now reloads when the browser restores it from the back/forward cache.
- 6518718: The test of the start script waits for the line of the hub port before it reads the output.
- f9d40ec: The model folders and the constructs use the new form of the model.
- 69d5669: The sidecars hold their prop maps.
- 95ac750: The sample constructs run the scripts of the sample product.
- d04cdf9: The PixiJS construct runs its color behavior in the update subsystem.
- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [139b3cd]
- Updated dependencies [139b3cd]
- Updated dependencies [d823333]
- Updated dependencies [421d784]
- Updated dependencies [ced6862]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [21834a2]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
- Updated dependencies [58e0189]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [68b689d]
- Updated dependencies [3adc5a1]
- Updated dependencies [fa9b43c]
- Updated dependencies [fa9b43c]
- Updated dependencies [64efce8]
- Updated dependencies [51689f8]
- Updated dependencies [a6b3ba2]
- Updated dependencies [3b8b801]
- Updated dependencies [3b8b801]
- Updated dependencies [72c64c2]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [96c1755]
- Updated dependencies [60c13b1]
- Updated dependencies [b19239f]
- Updated dependencies [dbd9333]
- Updated dependencies [2562f8e]
- Updated dependencies [76f7321]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [69d5669]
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
- Updated dependencies [73432e7]
- Updated dependencies [52d739c]
- Updated dependencies [37070eb]
- Updated dependencies [fcf369e]
- Updated dependencies [bdbc697]
- Updated dependencies [86b2e37]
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
- Updated dependencies [4cbfd1c]
  - @thrashplay/wishem-hub@0.1.0
  - @thrashplay/wishem-core@0.1.0
  - @thrashplay/wishem-clock@0.1.0
  - @thrashplay/wishem-renderer-pixi@0.1.0
