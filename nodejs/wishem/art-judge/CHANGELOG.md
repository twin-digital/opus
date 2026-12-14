# @thrashplay/wishem-art-judge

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
