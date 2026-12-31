# @thrashplay/wishem-trial-game

## 1.0.0

### Major Changes

- afe83c1: The enemies and the explosion of the trial game play four frames, and the manifest `asset-slots.json` has a new `animations` key.
- afe83c1: The trial game has a tiled floor of 12 tile slots in place of the `background` slot, and the manifest has a new `floor` key.

### Minor Changes

- 86358c2: The fixture game has new slot sizes. The player and the enemies are 64 x 64 pixels. The stage is 608 x 688 pixels. The numbers of the game, the placeholder pictures, and the kept play-tests fit the new sizes. The fixture manifest and the tests of the art judge use the new sizes.
- ef0308e: Add the scene of the screenshot (`sceneOf`).

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 80efb42: A browser test plays the trial game in the workbench, and checks that a new PNG file of `enemy-b` changes only the middle row.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 15c8c80: Update to the new task option `partial` and the new stage type `Generate`.
- 3759c46: Update the documents of the image history and the dependents of the changed packages.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 27d3024: Use short limits in the tests of the idle watcher and of the trial pin runner.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 0b055ca: The fixture is an image project with named slot assets.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.

## 0.1.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.1.0

### Minor Changes

- 4e85341: Add the fixture game of the asset designer trial: a Wishem project of a fixed shooter with placeholder art, the manifest `asset-slots.json` of its art slots, kept play-tests, and the script `fresh-copy` that copies the project for a trial run.
- 6f5c3d3: The art slots of the trial game have 3 times the size. The manifest, the placeholder art, and the hashes of the product model use the new sizes.
- 7c61090: Add the script `trial-pin`, which pins an asset designer trial to one commit.
- 446ab31: Add the art slots `enemy-a-2`, `shield-block-2`, and `shield-block-3` to the trial game. A shield block takes three hits. The enemies of the top row change their picture at each step of the formation. `fresh-copy` takes `--art <folder>`. The fixtures of the art judge hold the 13 slots (#2228).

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
- 269a6d7: Update the version of the dependency `@thrashplay/wishem-workbench-app`.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 3cf4751: Update the dependencies for the session log of the workbench.
- 6f5c3d3: The game runs at the new scale: the stage is 448 x 512, SCALE is 1, and the speeds, the formation, and the play-test numbers have new values.
- cbd14b7: Add the run report template with the pin fields to the guide of the trial game.
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- 303b53c: Take in two or more asset files that changed while no construct ran, in one input, at the first open.
