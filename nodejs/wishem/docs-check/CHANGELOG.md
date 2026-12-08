# @thrashplay/wishem-docs-check

## 0.1.3

### Patch Changes

- dd3084c: Update the dependents of the packages that give the task guide and the wish of a picture maker.
- 7493d98: The packages take the new versions of the Wishem packages that they depend on.
- 31359a1: The code check reports a use of the global `fetch` or `process` in a JavaScript helper file of a script.
- 527a524: Use the code check of `@thrashplay/wishem-agent` that applies the import rules to JavaScript files.
- 1e88702: Update the dependents of the agent package for the `assets` topic of the agent guide.
- 5fb522f: Use the code check of `@thrashplay/wishem-agent` that refuses code that can hide missing types.

## 0.1.2

### Patch Changes

- 36cfe33: Show a disabled option for the selected component that no group lists, so the select does not show a component that nobody selected.
- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 4daa3f2: End each process of a browser test run when the run ends, also after a time limit or a signal, so that no server stays on its port.
- 6043d9f: Resume the time when a rewind removes the fault before the pause of the scripts port applies, so one turn gives the same result as separate turns.
- 34c1bc3: Start the page server again when another process takes the free port that Vite probed for `--port 0`, so that the start does not stop with exit code 1.
- d5efed1: Write the asset files and `asset-files.json` with the commit step, so a save of a person is not lost. Keep a copy of a hand edit that a rewind replaces. Repair the asset files after a crash.
- 32765b2: End a wish as stopped when a stop comes during the store of the wish, before the adapter starts. Show no hover colour on a disabled tab.
- 25ec09c: While the workbench runs, it refuses each install when `.npmrc` of the root of the project differs from the file at the start.
- b01fd46: Update the dependents of the task chains.
- 3bf028f: Update the dependents of the packages that show a cycle of tasks.
- a472710: Update the dependents of the packages that add the byte files.
- 0dbc5f9: A task of a workbench script or of a product script gets its declared secrets in the workbench and in `wishem start`.
  
  - `userSecretReader` of `host-nodejs/secret-store` reads the secret store of the user.
  - `startScriptHost` and `childProcessLauncher` have the option `readSecrets`.
  - The workbench uses its own secret store. `wishem start` uses the store of the user.
  - The architecture document shows the readers of the secret store.
- 0dbc5f9: A task of a product build gets its declared secrets from the secret store of the user who runs the build (`WISHEM_SECRETS_FILE`, or the default file of the user).
- 0fcfceb: Check the architecture document and the token path of `@thrashplay/wishem-ui`.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 5a225b8: A removal of an asset file keeps a save of a person in `.wishem/replaced/`.
- 988281f: Wait in the pnpm tests until a killed process is gone, so the tests do not check it too early.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- a0d975d: Update the dependents of `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem-agent` for the long lists of the product panel.
- d55114d: Update the dependents of `@thrashplay/wishem-workbench-app` for the long list of the assets section.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- cab0af3: Update the dependencies to the packages that give a task `fetch` in its context.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4c46330: Update the dependency on the browser tests tools.
- 754ce53: When the product has no component type for PNG images, the result of an import tells the designer which wish to make.
- 9aaeea3: Update the dependencies for the play-test.
- 7b79a6b: Update the dependency `@thrashplay/wishem-bench`.
- 86b2797: Update the Wishem dependencies for the values of a custom event.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- b6f51f9: `@thrashplay/wishem` depends on each Wishem package except `docs-check`, `lint-rules`, and `bench`.
- 24f6e52: Tests that each card of the package dependency view is inside its band and the page.
- 835b27d: Update the Wishem dependencies for the values of the step `send` of `playTest`.
- c400c48: The workbench runs wishes with the agent subsystem. The start script keeps the wish list, attaches the agent subsystem after the tool server, and has the test options `agent` and `claudeCommand`.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 95a7702: Update the architecture document with the task processes and the network service.
- 31f36d5: Add the secret store (`@thrashplay/wishem-host-nodejs/secret-store`) and the routes `/@wishem/secrets` of the workbench. The start prints the line `wishem: secret store at <file>`, and the option `secretsFile` and the variable `WISHEM_SECRETS_FILE` set the file. The architecture document shows the secret store.
- d8c2186: The architecture document shows the dependency of `ui` on `core` and the status of a task in a view.
- a85c061: The code check of a script accepts a task script: the value `task` of `@thrashplay/wishem-scripts`, and the web globals `fetch`, `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 78f705b: Depend on the new package `@thrashplay/wishem-fake-image-service`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- ff7b179: The same change across packages: uses the update proxy of `@thrashplay/wishem-construct-manager`.
- 7583a00: Show Stop for a running wish of the component type panel after the panel opens again, and give the type button of each inspector a unique description id.
- a9ea87e: A test fails when the `test` script of a Wishem package selects a file in `tests/`.
- d008f4f: Limit the Wishem root of the page check of `wishem build` to the folder of the Wishem package.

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
