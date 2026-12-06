# @thrashplay/wishem-docs-check

## 0.1.2

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- c400c48: The workbench runs wishes with the agent subsystem. The start script keeps the wish list, attaches the agent subsystem after the tool server, and has the test options `agent` and `claudeCommand`.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 78f705b: Depend on the new package `@thrashplay/wishem-fake-image-service`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.

## 0.1.1

### Patch Changes

- fa5d657: Test that the architecture document shows the code check process.
- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 44d040b: The packages use the new versions of `renderer-react`, `renderer-pixi`, and `sample-product`, which draw the images of assets.
- f69e50f: Update the dependency on `workbench-app`, which imports PNG files.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).

## 0.1.0

### Minor Changes

- 14a2029: New package: tests that the architecture document of Wishem agrees with the packages.

### Patch Changes

- cafc9ae: Add `@thrashplay/wishem-product-build` as a development dependency, for the check of the architecture document.
- 563e5f4: The check of the architecture document covers `workbench-archive`.
- 404303a: A test checks that `@thrashplay/wishem` depends on each Wishem package.
- 404303a: The check of the architecture document knows the package `@thrashplay/wishem`, and the package view leaves it out.
- 404303a: A test checks that the container diagram shows that the archive writer starts the Wishem command process.
- 964d4aa: The test of the architecture document matches the product construct process.
- 909ae54: Name the new package `@thrashplay/wishem-command` in the architecture test.
- 178ea42: Checks the new package browser-server.
- 3717332: The check of the architecture document covers the package `agent`.
