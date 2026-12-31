# @thrashplay/wishem-windows-export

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
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 27d3024: Bump for the dependency changes of #2651.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- Updated dependencies [975c5b6]
  - @thrashplay/wishem-hub@0.5.0

## 0.1.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.1.0

### Minor Changes

- 0074f2c: Add the package: the export of a product build as a Windows zip, with the pinned Electron release, its check and cache, and the name checks.
- 0074f2c: Add the game window of a Windows export: one window with the page of the game, one instance, a failed start with the lines of `run.mjs`, and the log `game.log`.
- 0074f2c: Add the model part `export` of the Windows export.

### Patch Changes

- 53538e1: Use the new versions of the packages of Wishem.
- @thrashplay/wishem-hub@0.4.0
