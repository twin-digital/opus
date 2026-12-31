# @thrashplay/wishem-change-check

## 0.2.0

### Minor Changes

- 669ef2f: Export `waitQuiet` and `Quiet`.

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
- 86358c2: These packages depend on the fixture game and the art judge. They use the new fixture slot sizes.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 27d3024: Bump for the dependency changes of #2651.
- afe83c1: Bump for the dependency changes of #2664.
- ef0308e: Dependency bump: the image pipeline, the trial game, and the image trial change.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 0b055ca: Bump for the dependency changes of #2670.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- Updated dependencies [b660b44]
- Updated dependencies [b8275d8]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [3759c46]
- Updated dependencies [a63cedd]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [683d7f7]
- Updated dependencies [86358c2]
- Updated dependencies [53e6843]
- Updated dependencies [27d3024]
- Updated dependencies [afe83c1]
- Updated dependencies [ef0308e]
- Updated dependencies [23caeb9]
- Updated dependencies [0b055ca]
- Updated dependencies [68f01fd]
- Updated dependencies [3ee8699]
- Updated dependencies [c37b362]
- Updated dependencies [a4ecc04]
- Updated dependencies [7c30c5b]
  - @thrashplay/wishem-art-judge@0.1.2

## 0.1.2

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-art-judge@0.1.1

## 0.1.1

### Patch Changes

- 403d88b: `wishem-driver state` prints `tasks: working` or `tasks: idle`, and `wishem-change-trial done` counts no try while a task works.

## 0.1.0

### Minor Changes

- 7465c76: New package: the checker of change requests. It checks that a change of art landed and that no other pixel changed.
- 0b37922: Add the command `wishem-change-trial`. It gives the change requests of a trial one at a time, waits for a quiet workbench, runs the play tests and the checks, keeps the count of tries, and puts the reference pieces in place after the third failed try. The command `wishem-driver state` also prints the line `agent: busy` or `agent: idle`.
- bfe0ba3: `wishem-change-trial start` takes `requests.json` of the nearest folder above the run folder when `--requests` is not given, and accepts `designer-guard.log` in the run folder.

### Patch Changes

- 29a8a62: The rule clear-area gives the sentence key clear-area-gone or clear-area-outline, or both, for the failure that applies (#2259).
- eabcf67: The field `ink` of the rule `clear-area` accepts one color or a list of colors.
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Use the new versions of the packages of Wishem.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- 15de105: Count each wish one time in the wishes left of the change trial, and start a trial in a run folder that holds only `run.json` and `dispatch.md`.
- Updated dependencies [21665a1]
- Updated dependencies [3ffd5d5]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [10db05b]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [b77cdd4]
- Updated dependencies [6f5c3d3]
- Updated dependencies [6f5c3d3]
- Updated dependencies [cbd14b7]
- Updated dependencies [fd58b3e]
- Updated dependencies [446ab31]
- Updated dependencies [cb8cf61]
- Updated dependencies [92ee6c7]
- Updated dependencies [53538e1]
- Updated dependencies [07aaafb]
  - @thrashplay/wishem-art-judge@0.1.0
