# @thrashplay/wishem-art-judge

## 0.1.2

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
- a63cedd: Make the sprite requests and the OKLab conversion of the art judge faster, with the same results. Shorten the limits of the product-build tests that wait for a real limit.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- 86358c2: The fixture game has new slot sizes. The player and the enemies are 64 x 64 pixels. The stage is 608 x 688 pixels. The numbers of the game, the placeholder pictures, and the kept play-tests fit the new sizes. The fixture manifest and the tests of the art judge use the new sizes.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 27d3024: Bump for the dependency changes of #2651.
- afe83c1: The test fixtures of art-judge use the manifest of the trial game with the animation and floor slots.
- ef0308e: Dependency bump: the image pipeline, the trial game, and the image trial change.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 0b055ca: Bump for the dependency changes of #2670.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- 3ee8699: Make slow unit tests faster: the fake model converts each colour one time, and two tests wait for shorter time limits.
- c37b362: The CLI tests answer the fake model calls in the CLI process, so they run faster.
- a4ecc04: Make the colour conversions of the art judge faster, and shorten one slow test of the construct manager. The results are the same.
- 7c30c5b: The unit tests are faster: the art judge finds the second colour of an image sooner, and a view reload test waits less for a lost save.
- Updated dependencies [b660b44]
- Updated dependencies [b8275d8]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [80efb42]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [3759c46]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [683d7f7]
- Updated dependencies [86358c2]
- Updated dependencies [53e6843]
- Updated dependencies [27d3024]
- Updated dependencies [afe83c1]
- Updated dependencies [afe83c1]
- Updated dependencies [ef0308e]
- Updated dependencies [23caeb9]
- Updated dependencies [0b055ca]
- Updated dependencies [68f01fd]
  - @thrashplay/wishem-trial-game@1.0.0

## 0.1.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-trial-game@0.1.1

## 0.1.0

### Minor Changes

- b77cdd4: New package: the art judge, which reads a set of PNG files, a slot manifest, and a brief.
- b77cdd4: The command `wishem-art-judge measure` writes `result.json` and a contact sheet `sheet.png` for a set of PNG files, and prints the floors, the Part H total, and the judge version.
- b77cdd4: The command `wishem-art-judge judge` scores each sprite and the set against the rubric with the Claude command, and a fake Claude command serves the tests.
- b77cdd4: The command `wishem-art-judge anchors` generates the anchor ladder, and `judge` rates the set against it.
- b77cdd4: The commands `wishem-art-judge health` and `wishem-art-judge compare` measure the repeat spread of the judge and report a change of a total only above the noise.
- cbd14b7: Record the pin of a trial run in the result of the art judge.

### Patch Changes

- 21665a1: Depend on `host-nodejs` and `construct-manager`, which share one rule of a secret value.
- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the gamepad sources, the field `pad`, and `PAD_FIELD` to the fixture `input-map`.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- 6f5c3d3: The example manifest has the 3 times larger slot sizes of the trial game.
- 6f5c3d3: The contact sheet uses one factor for all sprites of a set.
- fd58b3e: Correct the shared tests that fail in CI: poll for the asset map in the import image types spec, enlarge the resource timing buffer in the bytes spec, and set the limit of the two heavy health tests (#2173).
- 446ab31: Add the art slots `enemy-a-2`, `shield-block-2`, and `shield-block-3` to the trial game. A shield block takes three hits. The enemies of the top row change their picture at each step of the formation. `fresh-copy` takes `--art <folder>`. The fixtures of the art judge hold the 13 slots (#2228).
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- Updated dependencies [21665a1]
- Updated dependencies [21665a1]
- Updated dependencies [3ffd5d5]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [85b12a8]
- Updated dependencies [10db05b]
- Updated dependencies [269a6d7]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [42e177d]
- Updated dependencies [4e85341]
- Updated dependencies [3cf4751]
- Updated dependencies [6f5c3d3]
- Updated dependencies [6f5c3d3]
- Updated dependencies [7c61090]
- Updated dependencies [cbd14b7]
- Updated dependencies [446ab31]
- Updated dependencies [cb8cf61]
- Updated dependencies [92ee6c7]
- Updated dependencies [53538e1]
- Updated dependencies [c8cc722]
- Updated dependencies [07aaafb]
- Updated dependencies [303b53c]
  - @thrashplay/wishem-trial-game@0.1.0
