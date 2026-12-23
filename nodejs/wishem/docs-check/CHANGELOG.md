# @thrashplay/wishem-docs-check

## 0.1.7

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- b8275d8: Show the problems of the run in the problems panel of the workbench page: the fault of a script with its line, a script that waits, a task that fails, and the run state `Failed`.
- b8275d8: Add the specimen "Problems, rows of the run" to the style guide, and document the rows of the run in the README, the designer guide, and the architecture document.
- b8275d8: Add the e2e mode `--run-problems`, the fixture `run-problems`, and the project `run-problems` with the test guide of the rows of the run in the problems panel.
- 34b4dab: Bump for the dependency changes of #1640.
- b0682e1: Bump the dependents of `@thrashplay/wishem-workbench-app` for the filters and the sort of the problems panel.
- 1edeff5: Bump for the dependency changes of #1642.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 4795873: Ship the tool server with the new tool `duplicateEntity`.
- 975c5b6: Use the new part `changes` of `@thrashplay/wishem-agent`.
- 681537d: Update for the scope of the styles of a view in `@thrashplay/wishem-workbench-app`.
- 690370a: Bump for the dependency changes of #1661.
- bae6a32: Update for the code editor of the workbench and the save of code through the tool server (#1662).
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 71ade0d: Depend on the new `agent` and `workbench-app` with the buttons `New script` and `New view`. No code of these packages changes.
- c59a862: The installed workbench selects an entity on the stage.
- 31256af: Add `sharedParts` and the check that the guide of a project has the same text as the guide topics in each shared part and names no path of a computer.
- b679c4d: Bump for the dependency changes of #1673.
- 073b09a: Bump for the dependency changes of #1900.
- bbbbea3: Dependents of `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app` take the asset row actions (#1907).
- bbbbea3: Dependents of `@thrashplay/wishem-ui` take the Menu fix (#1907).
- 335b210: Bump for the dependency changes of #1918.
- 80efb42: Bump the version of each package that depends on a changed Wishem package.
- 5d99560: Bump the version of each package that depends on a changed Wishem package.
- a26da2c: Bump the version of each package that depends on a changed Wishem package.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 15c8c80: Update to the new task option `partial` and the new stage type `Generate`.
- 3759c46: Update the documents of the image history and the dependents of the changed packages.
- dae612e: Bump for the dependency change of #2391.
- 1472bb8: Bump the version of each package that depends on a changed Wishem package.
- d57a6f5: Bump the version of each package that depends on a changed Wishem package.
- 1e56005: Update the workbench app dependency after the fix of its UI test run.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 1095875: Update the dependencies on the packages of the judge stages.
- 683d7f7: Add the package `@thrashplay/wishem-image-trial` with the commands `init` and `start` of the run folder of an image asset trial (#2506).
- 683d7f7: Add the command `gateway` of `@thrashplay/wishem-image-trial`: the local gateway of the image service with the limits and the record of the image calls (#2506).
- 683d7f7: Show the image trial harness in the container diagram, add the entity diagram of the image trial run folder, and test both in the architecture document (#2506).
- 86358c2: These packages depend on the fixture game and the art judge. They use the new fixture slot sizes.
- 669ef2f: Update the dependency on `@thrashplay/wishem-change-check`.
- f6c2cf7: Update for the command log of the designer driver and the measure commands of the image trial.
- 3a9e6e0: Update the dependency on `@thrashplay/wishem-image-trial`.
- fb054dd: The baseline arm of the image trial sends only the art direction of the brief (the sections `The world` and `Requirements`) and the name, size, and role of the slot. It records `baselinePromptLength` in `run.json`.
- 7669796: The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
  
  A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.
  
  The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.
  
  The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.
  
  `init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.
  
  With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).
- c09ac7b: Bump the version of each package that depends on a changed Wishem package.
- 815faad: Bump the version of each package that depends on a changed Wishem package.
- f7d3733: Bump the version of each package that depends on a changed Wishem package.
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 6ebb1bc: Bump the version of each package that depends on a changed Wishem package.
- 3a2deb3: Raise the length limit of a judge note from 200 to 500 characters, so the leak check does not refuse each bundle of notes that only describe the pictures.
- 700f5e5: Give the slot name and the size of a picture to the picture judge, in the in-app Judge stage and in the final check at submit.
- 2c371ed: Show the lift of each slot in the evaluation of an image trial run: the final score, the raw score of the best raw generator picture, and final minus raw. Both pictures get the same judge settings.
- 482a2b8: Add the command `baseline` to `wishem-image-trial`: the baseline arm of an image trial run (8 options for each slot from a plain prompt, straight from the image service, judged like a submit, with its own cost). Add `compare <run> --baseline`.
- 69d50e6: Remove the trial gates (size, alpha, palette, margin, body, set palette, pair, series) from the stage types of Wishem, so the in-app agent cannot offer or add them. The final check at submit runs the gates, and a failed gate gives its name, its slot, and its measured values. Remove the margin and fill gate and its setting `margin` from the final check. Add the measure of stock steps against written steps, and the four models of the run to the report.
  
  The in-app agent runs with the model of the run config (`agentModel`, default `claude-opus-5-5`). The Claude adapter gives it to `claude` with `--model`, and `run.json` records it with the other three models.
- a62afa0: Bump the version of each package that depends on a changed Wishem package.
- fc78c02: Dependent of `@thrashplay/wishem-workbench-app`. No change of behavior.
- 27d3024: Bump for the dependency changes of #2651.
- afe83c1: Bump for the dependency changes of #2664.
- 37af4e2: Bump for the dependency changes of #2665.
- ef0308e: Dependency bump: the image pipeline, the trial game, and the image trial change.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 23caeb9: Dependency bump: `@thrashplay/wishem-image-trial` has an open vision and a new baseline arm.
- bd67a2d: Update the dependencies on the image trial and the designer driver.
- cd7b265: Update the dependency on the image-trial package for the limits of image trial 2.
- 0b055ca: Bump for the dependency changes of #2670.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- 3a45bbb: `Replace image` of an image asset sets `file` of the first stage of its pipeline when that stage is a `File` stage. The new picture is no longer lost when the pipeline has more stages.

## 0.1.6

### Patch Changes

- aacfb41: Take the new version of the workbench page, which has the image tab.

## 0.1.5

### Patch Changes

- 21665a1: Depend on `construct-manager`, whose task process shows each string of `util.inspect` in full.
- 21665a1: Depend on `host-nodejs` and `construct-manager`, which share one rule of a secret value.
- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the gamepad sources, the field `pad`, and `PAD_FIELD` to the fixture `input-map`.
- 3f55d84: Describe the gamepad sources of an input map in the guide topic `sidecars`.
- 3f55d84: Test that the stage reads the gamepad of the input maps, and add the wish `add the gamepad to the runner` to the e2e mode `--input-map`.
- 3f55d84: Test that the page of a build reads the gamepad of the input maps after Start, and add the steps of the gamepad to the test guide of the milestone Player input.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- fd56b86: Depend on `agent` and `workbench-app`, which give the subsystem `changes` and the button `Undo last change`.
- a0593da: Depend on the agent package, which gives `runPlayTests` a total time limit and the result field `notRun`.
- 85b12a8: Take the change of `@thrashplay/wishem-update`: a task that these packages run clears a field with `undefined`.
- bf7c221: Report the problems of the product view files from the workbench process: a refused file and a file that the page server cannot transform give rows in the key `views` of the part `problems`, the page server answers a failed file with `500` and no error overlay, and the list of the product views marks a failed pair.
- bf7c221: Report the problems that only the page knows about the product views: a sidecar that is not correct, a component type that does not exist, a view file that cannot be loaded, and a view that throws give rows in the panel of the problems. The page loads each pair of the list alone, so one view file that fails does not stop the other views.
- fabdfb4: Update the dependency on the workbench app, which gives the keys to the game with a click on the stage.
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 269a6d7: Update the version of the dependency `@thrashplay/wishem-workbench-app`.
- 269a6d7: Add tests of JPEG and WebP bytes: the bytes URL of a build and the image loader of PixiJS.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 1683e07: Update the dependency on the workbench app, which shows the live values of a field in the inspector (#1657).
- de04ca2: Add the browser test and the guide of the layout of the page: the fold of the dock, the handles, and `Larger stage`.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- c07c6b8: Depend on `product-build`, `ui`, and `workbench-app`, which give the part `build`, the component `MenuButton`, and the build control of the app bar.
- 5eaa13a: Update the dependency on the workbench app, which adds the run keys.
- 53ae6cb: Depend on `workbench-app`, whose closed asset select shows the short ID.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- 26a3737: The test of the example of the topic `generators` covers a list setting that is not valid.
- a6e3b89: Update the version of the dependency `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager`.
- 5e9c780: Update the dependency on the construct manager, which now finds the end of a construct process also after a disconnect of its IPC channel.
- 16be692: Depend on `update`, which exports `TASK_STOPPED`.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- e76bc22: Update the packages that depend on `@thrashplay/wishem-ui` and `@thrashplay/wishem-workbench-app`.
- c0014e4: Update the dependencies for the `Menu` component of the ui package.
- ca1e8d0: Depend on `workbench-app`, which has filter boxes in the lists of the product panel.
- c66e2a6: Depend on the UI test packages, which compare no screenshot with no `CI` variable and take baselines from the images of the pull request checks.
- ce13d81: Depend on the workbench packages, which reuse the style-guide build and write the test archive once for each run.
- 2910ae0: Update the dependency on the construct manager, which now finds the end of a task process and of a workbench script process also after a disconnect of its IPC channel.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 6074a76: Update the dependency on the UI package, whose menu keeps its keys from the ancestors of the menu.
- 7fb54bb: Depend on the workbench app, which has new tests of the run keys.
- 68565ac: Rebuild with the workbench app, whose tasks guide specs take their own free ports.
- 4e85341: The dependency check of Wishem allows the package `trial-game` as a package that `@thrashplay/wishem` does not depend on.
- b77cdd4: The package `art-judge` is a development dependency of `docs-check` and is not a dependency of the launcher.
- 3cf4751: Update the dependencies for the session log of the workbench.
- b997368: The agent tool `removeAsset` takes the argument `clear`, so each dependent of the agent package gets a new version. The workbench app also gets the guide test that sends `removeAsset` with `clear` through the tool server and rewinds it.
- 6f5c3d3: Depend on the trial game and the art judge with the 3 times larger slot sizes.
- 58547a9: Count the designer driver package among the tools that the launcher does not hold.
- 58547a9: Update the dependency on the browser server, which has the option `container`.
- 7c61090: Update the dependency `@thrashplay/wishem-trial-game`, which adds the script `trial-pin`.
- cbd14b7: Depend on `art-judge` and `trial-game`, which record the pin of a trial run.
- 5441ce1: The tool server serves `editScript` and `editView`.
- 446ab31: Add the art slots `enemy-a-2`, `shield-block-2`, and `shield-block-3` to the trial game. A shield block takes three hits. The enemies of the top row change their picture at each step of the formation. `fresh-copy` takes `--art <folder>`. The fixtures of the art judge hold the 13 slots (#2228).
- 7465c76: The package `change-check` is a development dependency of `docs-check` and is not a dependency of the launcher.
- 0b37922: Add the command `wishem-change-trial`. It gives the change requests of a trial one at a time, waits for a quiet workbench, runs the play tests and the checks, keeps the count of tries, and puts the reference pieces in place after the third failed try. The command `wishem-driver state` also prints the line `agent: busy` or `agent: idle`.
- be5dc21: Take the tool server of the agent that keeps a `putImage` image of the workbench in the byte storage of the product too, and gives the held `fault` in its results (#2234).
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- a5fabea: Keep the `fixed` and `absolute` elements of a workbench view in the area of the workbench views, so that a floating element cannot cover a control of the page (#2282).
- 72d8156: Depend on `workbench-app`, which has a pixel view in the inspector of an asset.
- 78a5249: The tool server serves `removeScript` and `removeView`.
- 0074f2c: Depend on `windows-export` for development, as on each Wishem package.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 5b2f321: Take the new version of `@thrashplay/wishem-agent`.
- 53538e1: Use the new versions of the packages of Wishem.
- a698a5b: Update the packages that depend on `@thrashplay/wishem-workbench-app` or `@thrashplay/wishem-ui`.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- 78e8c20: Update the dependency on the construct manager, which now reports an earlier process that ends after `thaw` in a failed restart.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
- c3a47d2: Bump for the views folder `workbench/views/react/` of a project in `@thrashplay/wishem`.
- 469887f: Update the version of the dependencies `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- e52213f: Take the change of `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`: the agent reads the text files of the project folder (#2235).
- 303b53c: Take in two or more asset files that changed while no construct ran, in one input, at the first open.
- ca2cadd: Let the page server read each enclosing node_modules folder of the workbench package, so the font files of a pinned install are served with status 200.

## 0.1.4

### Patch Changes

- fc7daed: Update the Wishem dependencies for the read paths of the sides.
- 22aa4fd: Take the guide topic `generators` of `@thrashplay/wishem-agent` and the changes of `@thrashplay/wishem-workbench-app`.
- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 7df1742: A script whose prop map names a missing field waits in place of a fault.
- e0d829a: A test makes sure that the component diagram of the workbench process shows that the tool server reads the state of `play`.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- a03146d: The agent tools `readInputMap`, `checkInputMap`, and `writeInputMap` read, check, and write an input map of the product. The check of a script gives the names of its handlers.
- 5875dff: Use the script check of `@thrashplay/wishem-agent` that reports package copies and links in the scripts folder.
- c28a206: The check of a script reports a value import or a `require` in a helper file when Node.js cannot load the path, and a `require` that loads a different file from the file whose types the check reads.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 4a116c3: Use the updated guide topics of `@thrashplay/wishem-agent`.
- 4a116c3: Take the changes of `@thrashplay/wishem-workbench-app`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- 2dbc939: The check of a script gives no "Cannot find module" problem for a `require` in a JavaScript helper file that Node.js loads.
- cce8dd0: The stage draws a repaired product view, also after a repair of a component module that the view imports, and the workbench page does not load again.
- 6ffb39c: Add a browser test: a workbench project view that throws on the first load draws again after its repair.
- 37bc1b1: The stage is a closed area: a positioned element of a product view stays inside the stage frame.
- f269512: Update the dependency on workbench-app for the problems panel.
- f1d770c: The select `Model` has the options `Game` and `Workbench (tools)`. The product panel shows a warning while it shows the entities of the workbench.
- 16e8038: A text field of the product panel that does not have the focus shows the value of the model, and names the text that is not saved.
- 857b47f: Updated for the restart fixes of the workbench script process.
- a4196b9: The guide topic `image-filters` agrees with the topic `generators`. The select step writes `bytes`, and the generator writes its own list.
- 410af75: After a rejection, a check box and a select of the product panel show the value of the model. The alert of a refused text escapes each quote and backslash.
- 7cc89a5: In the product panel, a check box and a select of a field keep the focus after a change.
- 3601685: fix(wishem): remove the package callout after an install with a restart and a rewind
- 0280cab: Take the guide topics of `@thrashplay/wishem-agent` and the changes of `@thrashplay/wishem-workbench-app`.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- 5c1c974: Update the dependencies for the batch and the list of the example generator.
- 80ea38b: A task can call `eachImage` to run a step on each image of a list.
- 6e830b6: The start of a product construct no longer counts the start of its process in the limit of 10 seconds. The process has 20 seconds to start. `call-tools.ts` waits 40 seconds for an input of a construct.
- 958804a: fix(wishem): the list step of a UI test run ends with an error after 30 seconds
- 753dbe5: A UI test run of a file or a title starts only the e2e servers of the selected tests.
- 8fddd46: A restart of `play` clears a `reloadError` when the scripts equal the version of the part `update`.
- 612ca27: The run bar and the stage show `Stopped` before the first run and after Stop.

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
