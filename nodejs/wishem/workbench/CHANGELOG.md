# @thrashplay/wishem-workbench

## 0.2.1

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6098aa3]
- Updated dependencies [188e9f7]
- Updated dependencies [188e9f7]
- Updated dependencies [6c0dc49]
- Updated dependencies [4af2210]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [98c27b6]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [b804b20]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [0dba777]
- Updated dependencies [0dba777]
- Updated dependencies [0dba777]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-scripts@0.3.0
  - @thrashplay/wishem-command@0.3.0

## 0.2.0

### Minor Changes

- 08fa274: The workbench runs the scripts of its own folder in a workbench script process, with the script `AppBar`, the option `--scripts`, and a callout for a script fault.

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 8542ec9: The generated script types of the workbench hold `Refs`.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [fa5d657]
- Updated dependencies [5a47b17]
- Updated dependencies [87d7979]
- Updated dependencies [2bd1f3f]
- Updated dependencies [26b8939]
- Updated dependencies [277a081]
- Updated dependencies [277a081]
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
- Updated dependencies [77e0aa0]
- Updated dependencies [8542ec9]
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
- Updated dependencies [1a942a6]
- Updated dependencies [08fa274]
  - @thrashplay/wishem-scripts@0.2.0
  - @thrashplay/wishem-command@0.2.0
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 274f162: New package: the base workbench of Wishem. It holds the first model and a `start` script.
- ecc7fc3: The `start` script prints the address of the link.

### Patch Changes

- a9f747a: Ctrl+C on the `start` scripts of the workbench and of the workbench app ends with exit code 0. The scripts use `exec`, and the signal handlers stay in place for a second signal.
- 909ae54: Get the `wishem` command from `@thrashplay/wishem-command` in the `start` script.
- f9d40ec: The model folders and the constructs use the new form of the model.
- Updated dependencies [5ea9a44]
- Updated dependencies [cafc9ae]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [909ae54]
- Updated dependencies [909ae54]
- Updated dependencies [909ae54]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [51689f8]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [32d1b7f]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [035fc7b]
- Updated dependencies [3717332]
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
- Updated dependencies [3023a65]
- Updated dependencies [913ad96]
- Updated dependencies [37070eb]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
  - @thrashplay/wishem-core@0.1.0
  - @thrashplay/wishem-command@0.1.0
