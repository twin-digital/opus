# @thrashplay/wishem-designer-driver

## 0.2.0

### Minor Changes

- f6c2cf7: Write each command of the driver to the command log `.wishem/driver/commands.jsonl`.
- bd67a2d: Add the option `--work` to `open`, and make `shot` save the screenshot in the work folder of the session.

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 34b4dab: Bump for the dependency changes of #1640.
- b0682e1: Bump for the dependency changes of #1641.
- 1edeff5: Bump for the dependency changes of #1642.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Use the new part `changes` of `@thrashplay/wishem-agent`.
- 681537d: Update for the scope of the styles of a view in `@thrashplay/wishem-workbench-app`.
- 690370a: Bump for the dependency changes of #1661.
- bae6a32: Update for the code editor of the workbench and the save of code through the tool server (#1662).
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 71ade0d: Depend on the new `agent` and `workbench-app` with the buttons `New script` and `New view`. No code of these packages changes.
- c59a862: The installed workbench selects an entity on the stage.
- 31256af: Update the packages that depend on the changed Wishem packages.
- b679c4d: Bump for the dependency changes of #1673.
- 073b09a: Bump for the dependency changes of #1900.
- bbbbea3: Dependents of `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app` take the asset row actions (#1907).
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
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- 86358c2: These packages depend on the fixture game and the art judge. They use the new fixture slot sizes.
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
- a62afa0: Bump the version of each package that depends on a changed Wishem package.
- fc78c02: Dependent of `@thrashplay/wishem-workbench-app`. No change of behavior.
- 27d3024: Bump for the dependency changes of #2651.
- afe83c1: Bump for the dependency changes of #2664.
- 37af4e2: Bump for the dependency changes of #2665.
- ef0308e: Dependency bump: the image pipeline, the trial game, and the image trial change.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 0b055ca: Bump for the dependency changes of #2670.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- 1fa54c9: `wishem-driver --help` and `wishem-driver help` print the usage and exit with code 0.
- Updated dependencies [27d3024]
  - @thrashplay/wishem-browser-server@0.3.1

## 0.1.2

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.

## 0.1.1

### Patch Changes

- 403d88b: `wishem-driver state` prints `tasks: working` or `tasks: idle`, and `wishem-change-trial done` counts no try while a task works.

## 0.1.0

### Minor Changes

- 58547a9: Add the package with the command `wishem-driver`: the command line, the session file, and the choice of free ports.
- 58547a9: Add the page commands `wish`, `wait-reply`, `click`, `key`, `shot`, and `state` to the designer driver. Each reply that `wait-reply` prints goes to the wish log `wishes.jsonl`.

### Patch Changes

- c07c6b8: Depend on `product-build`, `ui`, and `workbench-app`, which give the part `build`, the component `MenuButton`, and the build control of the app bar.
- 68565ac: Rebuild with the workbench app, whose tasks guide specs take their own free ports.
- 58547a9: The browser container of a driver session stops and removes itself after 600 seconds with no browser connection.
- 58547a9: `wishem-driver open` removes the driver containers of this host whose session process has ended.
- 446ab31: Add the art slots `enemy-a-2`, `shield-block-2`, and `shield-block-3` to the trial game. A shield block takes three hits. The enemies of the top row change their picture at each step of the formation. `fresh-copy` takes `--art <folder>`. The fixtures of the art judge hold the 13 slots (#2228).
- 0b37922: Add the command `wishem-change-trial`. It gives the change requests of a trial one at a time, waits for a quiet workbench, runs the play tests and the checks, keeps the count of tries, and puts the reference pieces in place after the third failed try. The command `wishem-driver state` also prints the line `agent: busy` or `agent: idle`.
- ddc5f95: Show that Wishem waits while a package question is open: the prompt box, the tab `Wishes`, and the title of the browser tab. The wish log of the driver keeps the wait apart from the seconds of work.
- be5dc21: Take the tool server of the agent that keeps a `putImage` image of the workbench in the byte storage of the product too, and gives the held `fault` in its results (#2234).
- d32e49c: `wait-reply` of the designer driver returns at once with exit code 3 when a question waits for an answer, and prints the question and its buttons. A wish has one line in the wish log (#2271).
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 72d8156: Depend on `workbench-app`, which has a pixel view in the inspector of an asset.
- 78a5249: The tool server serves `removeScript` and `removeView`.
- 0074f2c: Take the changes of the command, the product build, and the workbench that the Windows export adds.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 5b2f321: Take the new version of `@thrashplay/wishem-agent`.
- 53538e1: Use the new versions of the packages of Wishem.
- b7f52d9: Add the commands `fill` and `controls` to the page driver. `fill` sets a text field, a text area, a number field, a select, a combobox, a slider, or a color field. `controls` lists the visible controls.
- 9c023a1: The command `fill` of `wishem-driver` waits for a value that the page applies late, so it exits with 0 when the choice is applied.
- 469887f: Update the version of the dependencies `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- e52213f: Take the change of `@thrashplay/wishem-agent` and `@thrashplay/wishem-workbench-app`: the agent reads the text files of the project folder (#2235).
- 15de105: Count each wish one time in the wishes left of the change trial, and start a trial in a run folder that holds only `run.json` and `dispatch.md`.
- ca2cadd: Let the page server read each enclosing node_modules folder of the workbench package, so the font files of a pinned install are served with status 200.
- Updated dependencies [c66e2a6]
- Updated dependencies [58547a9]
- Updated dependencies [58547a9]
- Updated dependencies [58547a9]
  - @thrashplay/wishem-browser-server@0.3.0
