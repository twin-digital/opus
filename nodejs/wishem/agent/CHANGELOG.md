# @thrashplay/wishem-agent

## 1.0.0

### Major Changes

- 975c5b6: Change the part `changes`: it holds `last` with a label, `limit`, `next`, and `action` in place of `undo`. Add the inputs `changes/redo` and `changes/group`, and the report `state`. The change runner sends a marked `hub/rewind` for `changes/redo`.

### Minor Changes

- 4795873: Add the agent tool `duplicateEntity`, which adds a copy of an entity with new IDs.
- bae6a32: `ToolServer.saveCode` writes the code file of a script or a view for a person after a check, with the source `code-editor`. It writes also when the check finds problems, and gives `saved`, `unchanged`, `changed`, or `refused`.
- 34ce665: Refuse the play tests (`playTest`, `keepPlayTest`, and `runPlayTests`) while the product model on the disk is not correct.
- 4868ca5: Give `name` to each entity in the result of the tool `query`, after `id`. An entity with no name has no key `name`.
- 4868ca5: Add the tool `setEntityName`. It gives a name to an entity in one call, and an empty name clears the name.
- 71ade0d: Add `ToolServer.newCode` and `ToolServer.addProps`: they write a new script or view of a product type with its sidecar and its prop map, and add the props of fields to a sidecar. Add the templates `scriptTemplate` and `viewTemplate` and `addPropNames`.
- 31256af: Add the guide of a project `project-guide/PROJECT-GUIDE.md` with the format of each file and one example game, `PROJECT_GUIDE_FILE` (subpath `project-guide`), and shared parts in the guide topics `model-contract`, `script-api`, `view-api`, and `sidecars`.
- bbbbea3: The tool `setAssetName` sets the name of an asset (#1907).
- 425a07a: The agent gets the tool `addStageType`, which adds a stage type to the project.
- 425a07a: A stage script can import the value `stage` of `@thrashplay/wishem-scripts`, and the code check gives the problems of the stage.
- 425a07a: `writeScript` accepts the key `stage` of the sidecar.
- 425a07a: Add the tool `deriveStageType`, which copies a stage type of Wishem into the project.
- 425a07a: Add the guide topic `stage-types`, and tell the agent in the system prompt that a step of an image asset is a stage type.
- 15c8c80: Add reference pictures that follow an image asset or a stage, with the action and the agent tool `setReferences`.
- 15c8c80: Record the real answers of PixelLab for `generate-image-v2` and `edit-images-v2` in the guide topic `pixellab`.
- 15c8c80: Describe `Generate`, `setReferences`, and the costs in the guide topic `image-pipeline`.
- 15c8c80: The guide no longer has the topics `generators` and `image-filters`. The topic `tasks` gives `eachImage` and its cache. The system prompt has no rule that names the removed topics. `call-tools.ts` has no option `--topic` and no option `--service`: give the calls with `--calls <file>`.
  
  This closes #1931.
- 3759c46: Add the tools `listPipelineStates`, `restorePipelineState`, `removePictures`, `collectGarbage`, and `promotePicture`, the option `history` of `startToolServer`, and the guide text of the earlier states.
- 445a64a: The image pipeline guide topic describes the check stage types, their settings, and the unit of each setting (#2504).
- 445a64a: `readPipeline` gives the state fields of each stage that have a value as `state`, for example `result` of a check stage (#2504).
- 1095875: Add the section of the stage types Judge and Set judge to the guide topic of the image pipeline.

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 34b4dab: Bump for the dependency changes of #1640.
- b0682e1: The toolkit table of the topic `view-api` lists `ToggleButton`.
- 1edeff5: The code check of a view answers an asset that the code part holds (for example a CSS file) as a file, and parses no text of it.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Mark the `hub/rewind` of a wish undo with `step: 'undo'` and the `redo` target before the input `agent/undo`.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 71ade0d: Make each input of the source `code-new` one change step, so `Undo last change` removes only the last new file or the last added props.
- 31256af: The guide of a project gives the steps of a first game in the page.
- b679c4d: Bump for the dependency changes of #1673.
- 335b210: Bump for the dependency changes of #1918.
- a26da2c: Bump the version of each package that depends on a changed Wishem package.
- 425a07a: `removeComponentType` refuses a stage type that a pipeline uses.
- 15c8c80: `deriveStageType` copies the helper files of the script and of the view, skips a file with the same content, and refuses a file with a different content.
- 3759c46: Add the route `GET /@wishem/pipeline-states`, the queries `ensure=1` and `to=product` of the route `POST /@wishem/pipeline-bytes`, and `ensure` and `copyToProduct` of the page host. The start attaches the history of the earlier states, gives it to the tool server, and ensures a hash in the two byte storages.
- dae612e: Check an approved paid run after the hold before the send, so a setting that changes during the hold stops the run (#2391).
- d57a6f5: `runStage` waits for the load of a new script until the call limit, and then runs the stage.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 683d7f7: Update for the image trial gateway and the type `Services` in `@thrashplay/wishem-image-pipeline` and `@thrashplay/wishem-image-trial`.
- fb054dd: The baseline arm of the image trial sends only the art direction of the brief (the sections `The world` and `Requirements`) and the name, size, and role of the slot. It records `baselinePromptLength` in `run.json`.
- 7669796: The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
  
  A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.
  
  The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.
  
  The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.
  
  `init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.
  
  With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 3a2deb3: Raise the length limit of a judge note from 200 to 500 characters, so the leak check does not refuse each bundle of notes that only describe the pictures.
- 700f5e5: Give the slot name and the size of a picture to the picture judge, in the in-app Judge stage and in the final check at submit.
- 69d50e6: Remove the trial gates (size, alpha, palette, margin, body, set palette, pair, series) from the stage types of Wishem, so the in-app agent cannot offer or add them. The final check at submit runs the gates, and a failed gate gives its name, its slot, and its measured values. Remove the margin and fill gate and its setting `margin` from the final check. Add the measure of stock steps against written steps, and the four models of the run to the report.
  
  The in-app agent runs with the model of the run config (`agentModel`, default `claude-opus-5-5`). The Claude adapter gives it to `claude` with `--model`, and `run.json` records it with the other three models.
- 27d3024: Bump for the dependency changes of #2651.
- 37af4e2: Bump for the dependency changes of #2665.
- ef0308e: Dependency bump: the image pipeline, the trial game, and the image trial change.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- 3ee8699: Make slow unit tests faster: the fake model converts each colour one time, and two tests wait for shorter time limits.
- 0199be9: The pipeline history gets `ready()`. `listStates`, `removePictures`, and `collectGarbage` wait for the history file before they read the states.
- 3a45bbb: `Replace image` of an image asset sets `file` of the first stage of its pipeline when that stage is a `File` stage. The new picture is no longer lost when the pipeline has more stages.
- bb94e63: An approval of a run no longer fails only because the file path of an imported image appeared after the question.
- fe98f14: The tests of `link-rewind` and of the check stop use short time limits. The default limits do not change.
- Updated dependencies [b660b44]
- Updated dependencies [b660b44]
- Updated dependencies [b8275d8]
- Updated dependencies [34b4dab]
- Updated dependencies [b0682e1]
- Updated dependencies [4795873]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [b679c4d]
- Updated dependencies [bbbbea3]
- Updated dependencies [a26da2c]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [3759c46]
- Updated dependencies [3759c46]
- Updated dependencies [3759c46]
- Updated dependencies [cdd308b]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [683d7f7]
- Updated dependencies [683d7f7]
- Updated dependencies [fb054dd]
- Updated dependencies [7669796]
- Updated dependencies [53e6843]
- Updated dependencies [53e6843]
- Updated dependencies [24283a6]
- Updated dependencies [3a2deb3]
- Updated dependencies [700f5e5]
- Updated dependencies [69d50e6]
- Updated dependencies [27d3024]
- Updated dependencies [27d3024]
- Updated dependencies [37af4e2]
- Updated dependencies [37af4e2]
- Updated dependencies [ef0308e]
- Updated dependencies [23caeb9]
- Updated dependencies [268b760]
- Updated dependencies [fa7b89d]
- Updated dependencies [68f01fd]
- Updated dependencies [d2a4c78]
- Updated dependencies [43d6d03]
- Updated dependencies [a63dcad]
- Updated dependencies [0199be9]
- Updated dependencies [b4f9a9d]
- Updated dependencies [3a45bbb]
- Updated dependencies [a4ecc04]
- Updated dependencies [52a7eca]
  - @thrashplay/wishem-construct-manager@0.7.0
  - @thrashplay/wishem-image-pipeline@1.0.0
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-renderer-react@0.5.2
  - @thrashplay/wishem-scripts@0.7.0
  - @thrashplay/wishem-hub@0.5.0

## 0.6.1

### Patch Changes

- aacfb41: The tool `addImageAsset` takes `width` and `height`.
- aacfb41: The agent guide describes the image tab, the menu `Add image`, the dialog `New image asset`, and the button `Keep the output`.
- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-image-pipeline@0.2.0
  - @thrashplay/wishem-construct-manager@0.6.1
  - @thrashplay/wishem-renderer-react@0.5.1
  - @thrashplay/wishem-scripts@0.6.1

## 0.6.0

### Minor Changes

- fd56b86: Add the rule of the last change step that no wish made (`lastStep`), the subsystem `changes` (`createChangeList`), and the runner of the undo of the last change (`attachChangeUndo`).
- 85b12a8: The select step `Latest` of the topic `generators` clears stale fields.
  
  The select step writes `undefined` through `target` for each name of `PUSHED` that it does not write a value to, so the target holds no stale value of an earlier image. The topic `tasks` gives the clear of a field with `undefined` in a task result.
- e3cccd2: The tool `query` gives `name` for each asset that has a name.
- b997368: The tool `removeAsset` takes `clear`. With `clear: true`, it clears each use of the asset before the removal, in one change.
- 5441ce1: The tools `editScript` and `editView` change parts of a script or a view with `{ old, new }` edits, with the check and the write of `writeScript` and `writeView`.
- be5dc21: `putImage` for the workbench also keeps the bytes in the byte storage of the product, so a workbench script can write the hash into a product asset (#2234). The topic `assets` and the tool description of `putImage` say this.
- be5dc21: An accepted result of a change tool, `writeScript`, `writeView`, and each other tool that sends one input gives `fault` while the part `update` holds a fault (#2234).
- be5dc21: The result of `reply` gives `fault` while the part `update` holds a fault. The guide and the tool description of `reply` say what a held fault is (#2234).
- 78a5249: The tools `removeScript` and `removeView` remove the code and the sidecar of a script or a view as one input of the wish.
- 53538e1: The agent tools accept the field type `component-list`.
- 53538e1: Add the agent tool `readPipeline`, which gives the pipeline of an image asset and can wait until the pipeline is settled.
- 53538e1: Add the agent tool `addImageAsset`, which adds an image asset with its pipeline.
- 53538e1: Add the agent tools `addStage`, `removeStage`, `moveStage`, and `setStage`.
- 53538e1: Add the agent tools `runStage` and `stopStage`.
- 53538e1: Add the agent tools `setResult`, `selectOutput`, and `keepOutput`, which select the pictures that a pipeline gives.
- 53538e1: Add the guide topic `image-pipeline`, and give the terms of the image pipeline in the system prompt.
- 53538e1: The agent tools refuse a change of a type that comes with Wishem.
- 53538e1: The tool `runStage` asks the designer before each run of a stage that costs money. `agent/ask` takes the kind `run`.
- 53538e1: The undo of a wish and of the last change does not count an input of the reconciler as a change of the designer.
- 469887f: The tool server times each tool call and each code check. `WishSession.calls()` gives the rows and the count of dropped rows.
- 469887f: The agent subsystem makes a time record of each wish (`wishTimes`, `WishTimes`), puts the totals in the end report and the wish entry (`times`), writes a terminal line with the totals, and gives the record to the new option `onTimes`.
- 469887f: The Claude adapter reports a `turn` event for each assistant message and one `usage` event with the totals of the result line.
- 07aaafb: The tool server option `onImageCall` reports the wish, the tool, and the hash of each image that `putImage` keeps.
- e52213f: The agent has the tools `listProjectFiles` and `readProjectFile`. They read the text files of the project folder, read-only, and refuse a path outside the project, a file that can hold a secret, and a file that git ignores. The option `project` of `startToolServer`, the system prompt, and the guide topic `workbench-and-product` have the new tools and the rule to read a file that the wish names (#2235).
- 15e3642: The guide topic `pixellab` has the section "Small sprites": the lower limit of the service, the limit that Wishem chose, a method for a narrow slot, a method for a small square slot, and the rule of the outline. The topic `image-filters` has the step `Fit`.

### Patch Changes

- 21665a1: Depend on `construct-manager`, whose task process shows each string of `util.inspect` in full.
- 21665a1: Depend on `host-nodejs` and `construct-manager`, which share one rule of a secret value.
- 3ffd5d5: The topics `model-contract` and `script-api` and the descriptions of `addField` and `addComponentType` give the requirement name of a label with a space, and say that the target of a reference needs no script.
- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the gamepad sources, the field `pad`, and `PAD_FIELD` to the fixture `input-map`.
- 3f55d84: Describe the gamepad sources of an input map in the guide topic `sidecars`.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- a0593da: `runPlayTests` has a total time limit of 240 seconds and gives `notRun`, the names that it did not run.
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 269a6d7: Add tests of JPEG and WebP bytes: the bytes URL of a build and the image loader of PixiJS.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- de04ca2: Add the browser test and the guide of the layout of the page: the fold of the dock, the handles, and `Larger stage`.
- 9f7ff4d: Add the position of an entity to the guide topics `view-api` and `model-contract`.
- c07c6b8: Depend on `product-build`, `ui`, and `workbench-app`, which give the part `build`, the component `MenuButton`, and the build control of the app bar.
- 5eaa13a: Update the dependency on the workbench app, which adds the run keys.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- a6e3b89: Update the version of the dependency `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager`.
- 5e9c780: Update the dependency on the construct manager, which now finds the end of a construct process also after a disconnect of its IPC channel.
- 16be692: Depend on `update`, which exports `TASK_STOPPED`.
- e76bc22: Update the packages that depend on `@thrashplay/wishem-ui` and `@thrashplay/wishem-workbench-app`.
- c0014e4: Update the dependencies for the `Menu` component of the ui package.
- 2910ae0: Update the dependency on the construct manager, which now finds the end of a task process and of a workbench script process also after a disconnect of its IPC channel.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- 6074a76: Update the dependency on the UI package, whose menu keeps its keys from the ancestors of the menu.
- 3cf4751: Update the dependencies for the session log of the workbench.
- b997368: The topic `assets` and the system prompt tell the agent how to remove a used asset with `clear: true`.
- 5441ce1: The system prompt and the guide tell the agent to use `editScript` or `editView` for a small change of a file of the state, and a write for a new file or a large change.
- 8fe2131: Guide for generators: keep the raw image, show the count, the time, and the price of a batch, select a candidate by its ID, and keep the settings of each slot (#2236).
- cb8cf61: The agent guide and the README of the command say that each image value has its own asset file.
- 78a5249: The tool `reply` counts no change of a target for a script or a view that the wish added and removed.
- 78a5249: The system prompt tells the agent to remove the code that it wrote only for a try.
- 78a5249: The system prompt and the guide name `removeScript` and `removeView`.
- 92ee6c7: The guide topic `view-api` tells the agent how a workbench tool gets its tab.
- 5b2f321: The guide topic `pixellab` gives the two forms of `image.base64` in a PixelLab response: a `data:` URL, and plain base64 with a `format` field.
- a698a5b: Update the packages that depend on `@thrashplay/wishem-workbench-app` or `@thrashplay/wishem-ui`.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- 78e8c20: Update the dependency on the construct manager, which now reports an earlier process that ends after `thaw` in a failed restart.
- 4290faf: The view guide tells the agent to keep a choice that must stay after a reload in a field of the component and to set it with `wishem.setField`.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
- dae0d91: The agent guide gives a rule for the preview of an image in a workbench panel.
- e3dfc6c: Fix the minor gaps of the keyboard input map: an AltGr key acts, the case refusal names the file, and the build skips dot files, links, and folders.
- Updated dependencies [21665a1]
- Updated dependencies [21665a1]
- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [3f55d84]
- Updated dependencies [85b12a8]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [269a6d7]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [a6e3b89]
- Updated dependencies [a6e3b89]
- Updated dependencies [a6e3b89]
- Updated dependencies [5e9c780]
- Updated dependencies [16be692]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [2910ae0]
- Updated dependencies [2910ae0]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [d77ca95]
- Updated dependencies [3cf4751]
- Updated dependencies [cb8cf61]
- Updated dependencies [92ee6c7]
- Updated dependencies [92ee6c7]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [c8cc722]
- Updated dependencies [c8cc722]
- Updated dependencies [78e8c20]
- Updated dependencies [d044b71]
- Updated dependencies [d044b71]
- Updated dependencies [d044b71]
- Updated dependencies [07aaafb]
- Updated dependencies [303b53c]
- Updated dependencies [a4f5322]
- Updated dependencies [e3dfc6c]
  - @thrashplay/wishem-construct-manager@0.6.0
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-renderer-react@0.5.0
  - @thrashplay/wishem-scripts@0.6.0
  - @thrashplay/wishem-image-pipeline@0.1.0
  - @thrashplay/wishem-hub@0.4.0

## 0.5.0

### Minor Changes

- 22aa4fd: Add the guide topic `generators`: the pattern of a generator and a complete image generator.
- d792cd6: The tools `addField` and `addComponentType` take the key `smooth` for a new `number` field.
- e0d829a: The tool `readGame` reads the game that the designer plays: its time, the values of listed components, its held fault, and its waiting scripts. The option `game` of `startToolServer` gives the reader of the game.
- 3311ae3: The run of a play-test moves to `construct-manager` as `runPlayTest`. The tool `playTest` calls it.
- 3311ae3: The agent has the tools `keepPlayTest`, `listPlayTests`, `readPlayTest`, and `removePlayTest`. A kept play-test is a file of the product that one undo of the wish removes.
- 3311ae3: Add the tool `runPlayTests`, which runs the kept play-tests of the product.
- 3311ae3: The system prompt names the five kept play-test tools.
- a03146d: The agent tools `readInputMap`, `checkInputMap`, and `writeInputMap` read, check, and write an input map of the product. The check of a script gives the names of its handlers.
- 4a116c3: The guide topic `script-api` gives the lookup `assetComponent`.
- 4a116c3: The select step of the guide topic `generators` pushes each shared field of the candidate image, such as `prompt`, into the product image.
- 0280cab: The topic `view-api` has the section "The toolkit of a workbench view", and its workbench view examples use the toolkit.
- 0280cab: The system prompt tells the agent to write each view of the target `workbench` with the toolkit `@thrashplay/wishem-ui`.
- 5c1c974: Add the batch size, the list setting, and the select step `Latest` to the guide topic `generators`.
- 80ea38b: The agent has the guide topic `image-filters`, with an example of a snap step, a fill step, and a select step.

### Patch Changes

- fc7daed: A workbench script, and the check of the product scripts, read only the packages of their side.
- 22aa4fd: The system prompt tells the agent to read the topic `generators` before it builds a generator.
- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: The guide gives the key `smooth` of a `number` field and the value that a view gets for it.
- 7df1742: The guide topic of the script API describes the wait of a script whose prop map names a missing field.
- 3311ae3: The code part has the role `tests` (`tests/<name>.playtest.json`).
- a03146d: The guide and the system prompt tell the agent to put the keys of the player into an input map.
- 5875dff: The check of a script reports an import that reaches a `node_modules` folder in the scripts folder, a link in the scripts folder, and a value import of a `.js` file with a `.ts` file beside it.
- c28a206: The check of a script reports a value import or a `require` in a helper file when Node.js cannot load the path, and a `require` that loads a different file from the file whose types the check reads.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- 2dbc939: The check of a script gives no "Cannot find module" problem for a `require` in a JavaScript helper file that Node.js loads.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 857b47f: Updated for the restart fixes of the workbench script process.
- a4196b9: The guide topic `image-filters` agrees with the topic `generators`. The select step writes `bytes`, and the generator writes its own list.
- 3601685: fix(wishem): remove the package callout after an install with a restart and a rewind
- 0280cab: The view example of the topic generators in the guide uses the toolkit of a workbench view.
- eaf68d2: Save the prompt of the generator view on Enter and on blur.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- 8f53cb9: The guide topic `image-filters` records that PixelLab gives a transparent background. The test guide of the milestone Static sprite pipeline shows the sample pipeline.
- 6e830b6: The start of a product construct no longer counts the start of its process in the limit of 10 seconds. The process has 20 seconds to start. `call-tools.ts` waits 40 seconds for an input of a construct.
- 8fddd46: A restart of `play` clears a `reloadError` when the scripts equal the version of the part `update`.
- 0f0c029: The example select step of the guide topic `generators` copies each shared field of each type. The topic limits the pushed fields to those whose values the target accepts. The topic `script-api` tells a script to keep its list in its own field.
- Updated dependencies [fc7daed]
- Updated dependencies [fc7daed]
- Updated dependencies [fc7daed]
- Updated dependencies [87f514b]
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [7df1742]
- Updated dependencies [7df1742]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [a03146d]
- Updated dependencies [a03146d]
- Updated dependencies [a03146d]
- Updated dependencies [c795ff8]
- Updated dependencies [4a116c3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [9cf517c]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [857b47f]
- Updated dependencies [857b47f]
- Updated dependencies [a988acb]
- Updated dependencies [a99ad21]
- Updated dependencies [3601685]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [80ea38b]
- Updated dependencies [80ea38b]
- Updated dependencies [80ea38b]
- Updated dependencies [6e830b6]
- Updated dependencies [2f5a237]
- Updated dependencies [8fddd46]
- Updated dependencies [fa1baf8]
- Updated dependencies [ac8de5a]
- Updated dependencies [ba39647]
  - @thrashplay/wishem-scripts@0.5.0
  - @thrashplay/wishem-construct-manager@0.5.0
  - @thrashplay/wishem-renderer-react@0.4.0
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-hub@0.4.0

## 0.4.0

### Minor Changes

- 7493d98: The code check of a script gives a problem for a handler that is not a task and returns `newAssets`.
- 7493d98: The guide topics `tasks` and `script-api` describe how a task adds new assets with `newAssets`.

### Patch Changes

- dd3084c: The agent guide shows how a task reads a declared secret, with an example that calls PixelLab.
- dd3084c: The guide topic `tasks` gives the rules of a chain of tasks.
- dd3084c: The guide topic `tasks` gives the status of a task in a view, with "out of date".
- 31359a1: The code check reports a use of the global `fetch` or `process` in a JavaScript helper file of a script.
- 527a524: The code check applies the import rules of a script to each JavaScript file of the folder that the code imports or that Node.js loads.
- 0b92169: The agent asks for a known npm package in place of its own code. The guide says that a new script in a running product gets `reload` and not `start`, that no tool writes a `.d.ts` file, and that an added package had the approval of the designer.
- 1e88702: The `assets` topic of the agent guide tells the agent to add a use type and its React view when no type has an `asset` field, and defines the settings that an asset holds.
- 5fb522f: The code check refuses a `@ts-ignore` or `@ts-expect-error` comment.
- 5fb522f: The code check refuses the import of a declaration file of the folder.
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
  - @thrashplay/wishem-scripts@0.4.0
  - @thrashplay/wishem-renderer-react@0.3.1

## 0.3.0

### Minor Changes

- 80aa2d4: Add the tools `writeScript` and `writeView`: each checks the code with the state, then writes the code and the sidecar as one `set-files` input of the wish. The `start` script marks the views of an installed workbench as only read.
- 80aa2d4: Make the tools `readScript`, `readView`, `checkScript`, and `query` read the code part of the state, not the files. `readScript` and `readView` give `changedBy` and `warnings`. Update the guide and the system prompt for the tools `writeScript` and `writeView`.
- 0fcfceb: Let a workbench view import the toolkit in the check and in the `view-api` topic.
- cab0af3: Refuse a global `fetch` in the check of a script, with a problem that names the `fetch` of the task context. The guide tells the agent to use that `fetch`.
- 9aaeea3: Add the tool `playTest` and the option `playTest` of `startToolServer`: the agent runs steps in a new product construct, and gets the values, the faults, and the task marks.
- c400c48: Add the wish list of the agent: the model subsystem `agent` with the inputs `agent/wish`, `agent/stop`, `agent/undo`, and `agent/report`.
- c400c48: Add the agent subsystem (`attachAgent`): it runs each wish through an adapter, reports the tools and the end, and does the stop, the time limit, and the undo. Add the adapter interface, `wishPrompt`, and the scripted adapter.
- c400c48: Add the Claude adapter (`createClaudeAdapter`): it runs a wish with `claude -p`, gives the command only the tool server of the wish, and stops its process group.
- 7a943fb: Add the tool `reply` and `WishSession.answer()`: the agent gives its answer as structured data, and the session checks the tags against the changes of the wish.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- a114674: Add the asset tools of the agent. The tool `putImage` keeps an image from a grid of pixels or from SVG text. The tools `addAsset` and `removeAsset` change the assets. The tools `addComponent` and `setEnabled` work on an asset. The tool `query` gives the assets. The guide has the topic `assets`.
- a85c061: The code check of a script accepts a task script: the value `task` of `@thrashplay/wishem-scripts`, and the web globals `fetch`, `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`.
- a85c061: The tools `checkScript` and `writeScript` take `sidecar.secrets`, a list of secret names. `[]` removes the names, and no `secrets` keeps the names of the sidecar file.
- a85c061: Add the guide topic `tasks`. The topic gives `task()`, the context of a task, the run of a task, the network, and the secrets that a script declares. The system prompt gives the rules of a task and of a secret. `script-api` gives the behavior of `fetch` outside a task. The workbench app has a test guide for the task tools.
- 7045790: Add the field type `asset-list` to the tools and the guide of the agent. `query` counts each item of an `asset-list` value as a use of its asset. The topics `assets`, `model-contract`, `view-api`, `script-api`, and `renderers` give the type.
- 78f705b: Add the guide topic `pixellab`: the API of PixelLab for the endpoint `create-image-pixen`, with the request, the response, the errors, the price, the decisions about size and background, and a table of facts with a source and a date for each fact. The tests of the package use the fake image service.
- b804b20: `checkScript` checks the imports of a script in a project against the packages of its side. The check resolves a package of `dependencies` or `devDependencies` from `<side>/node_modules`, and accepts only types of a package of `devDependencies`. A package of the other side and a name of a Node.js module are problems. A change of `node_modules/.pnpm/lock.yaml` makes the check resolve the packages again. `guide/script-api.md` gives the rule.
- 048598d: Add the package inputs to the later changes of an undo, and the note about the copies of the package files.
- 81351ca: The part agent holds package requests of a wish, with the inputs `agent/ask` and `agent/approve`.
- 81351ca: The launcher reads the metadata of a package with `pnpm view` (`viewPackage`), and the workbench gives it to the tool server.
- 81351ca: Add the tools addPackage and removePackage, the result pending with its join, and CodeChecker.resolvePackage.
- 81351ca: Add the limit of a package request (10 minutes, `approvalLimitMs`), the pause of the time limit of a wish during a request, and `MCP_TOOL_TIMEOUT` for the Claude command.
- 81351ca: Add the guide topic `packages` and the package rules of the system prompt.
- 81351ca: Add the test guide of the package tools as automated tests: a guide test of the launcher and a browser test with the mode `--agent-packages`.
- 067484d: Take the field type `image-list` in the change tools, count each `candidate` of its items as a use in `query`, and add the type to the guide.

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- b8aeb75: Normalize the folder and the import root of `checkCode` with `path.resolve`, so a path that ends with `/` gives the same result as the path with no `/`. Step 11 of the project guide test asserts `TS2322`.
- 32765b2: End a wish as stopped when a stop comes during the store of the wish, before the adapter starts. Show no hover colour on a disabled tab.
- eb831d6: Show a message below the stage when the stage refuses an input, and tell the agent in the guide and the system prompt to use `wishem.send` with a handler for each player input of a product view.
- 4fb20f9: Keep the stored wish of a component type and the status of its script true to the code. A wish from the wish box can replace the stored wish of the agent, and needs to for a new script and when it changes the code of such a script. A write of new code with no new stored wish keeps the earlier code mark, so a script with no stored wish shows `Hand-written`.
- 25ec09c: While the workbench runs, it refuses each install when `.npmrc` of the root of the project differs from the file at the start.
- b01fd46: Describe in the script guide that a write through a reference in a task result sends `changed` to its target.
- 2064f58: A package request that arrives while a wish ends starts no timer. A refused answer to a package request keeps the focus on its button. Add tests of the package tools.
- 3bf028f: Update the dependents of the packages that show a cycle of tasks.
- 0dbc5f9: Update the dependents of the packages that give tasks their declared secrets.
- d3ef9ae: Tests hold the text of the guide section on the `image-list` field.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 5a225b8: A removal of an asset file keeps a save of a person in `.wishem/replaced/`.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- a0d975d: Add the rule of a long list to the guide topic `view-api`: a view of the target `workbench` shows at most the last 8 items of an `image-list` or `asset-list` prop.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- 5a3dc8a: The code check of a script gives a problem for a JavaScript API that Node.js 24 does not have, for example `Temporal` or `Uint8Array.fromBase64`.
- cab0af3: Give a task `fetch` in its context. A stop, the time limit, and a rewind abort its requests, and it sends no request after the task ends.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- 9a8ff56: The time limits of the waits in the tests of the agent fit the test timeouts.
- 754ce53: The guide topic `assets` tells the agent to reuse the type `Image`, or to add one like it.
- b89cb65: The agent reads the name of an imported asset: the tool `query` gives the asset file of each `bytes` value of an asset in the key `file`.
- 017afad: The agent says that only a PNG file can be imported. It does not tell the designer to import an audio file or a different file.
- 40802aa: The stage scales down a game that is larger than the stage, to a factor of 0.5 at the least. The view guide of the agent tells a view to compute a pointer position in game pixels.
- d0c11ce: The check and the write of a script or a view give no warning for a field that the prop map does not name. The generator gives that warning.
- 86b2797: The guide topics `view-api` and `script-api` and the system prompt give the values of a custom event: `wishem.send(name, values)` and `context.event.values`.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 835b27d: The step `send` of the tool `playTest` takes `values`, and the handler gets them.
- aad6f1a: The guide topic `view-api` gives a correct rule for a pointer position in a scaled view.
- edabd3e: The description of `removeComponent` and the topic `model-contract` say that the tools find a component of an asset.
- 98c27b6: Say in the guide and the system prompt that a change tool keeps the live values of a running product.
- 95a7702: Update the dependents of the task runner.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- d8c2186: Describe the status of a task in the topics `view-api` and `renderers` of the guide.
- ff7b179: The same change across packages: uses the update proxy of `@thrashplay/wishem-construct-manager`.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [0dbc5f9]
- Updated dependencies [0dbc5f9]
- Updated dependencies [0dbc5f9]
- Updated dependencies [d3ef9ae]
- Updated dependencies [620997c]
- Updated dependencies [494b2a7]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [cab0af3]
- Updated dependencies [cab0af3]
- Updated dependencies [f701cbb]
- Updated dependencies [4adbd86]
- Updated dependencies [d0c11ce]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [4af2210]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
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
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-scripts@0.3.0
  - @thrashplay/wishem-hub@0.3.0
  - @thrashplay/wishem-renderer-react@0.3.0

## 0.2.0

### Minor Changes

- fa5d657: `createCodeChecker` checks the code of a script or of a React view in a child process with limits of time, memory, size, and files. `readCodeFile` takes an optional limit in bytes.
- fa5d657: The tool server serves the tools `checkScript` and `checkView`, which check code with the code checker and write nothing. `ToolServerOptions.checker` and `WorkbenchOptions.checker` give the checker, and the tool server closes it.
- fa5d657: The guide and the system prompt tell the agent to check code with `checkScript` and `checkView`, and to correct each problem before it says that code is correct.
- 77e0aa0: `addField` and `addComponentType` take a `component` field with `requires`.
- 77e0aa0: `query` gives the warnings of the component references of the target.

### Patch Changes

- 5a47b17: A handler that returns a promise is a fault of the script with the message "The handler gives a promise." A later rejection of a native promise that a handler returns does not end the process. A `Proxy` with a `getPrototypeOf` trap or a `defineProperty` trap is an exception (issue #1037). A native promise whose `constructor` cannot be replaced and is not the built-in `Promise`, or that has a null prototype, is also an exception.
- 87d7979: After a rewind to before `update/start`, the scripts port sends `update/reload` before `update/start`, so `start` runs with the current code. A reload while a fault is held gives the names of `missed.changed` by the prop map of the new code. The keys of a handler result must be own names of the prop map. A handler result is an object of any class. An array, a `Map`, a `Date`, an `Error`, a `RegExp`, and a function are faults.
- 26b8939: A process that runs scripts continues after an asynchronous error of a script: a rejection that nobody handles, an event `error` with no listener, or a callback that throws. The process prints one line for each script and load: `the script <name> has an asynchronous error: <message>`. The error gives no fault, no input, and no change of the state. An error that no script made ends the process with exit code 1 and its text on the standard error (issue #1037).
- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 44d040b: The guide of the agent describes `assetComponent` and `bytesUrl` of a React view.
- 44d040b: The guide topic `renderers` describes the tools for images in a PixiJS view.
- 77e0aa0: The guide topic `model-contract` gives the field type `component`.
- 8542ec9: The guide topic `script-api` gives the reads and the writes through a reference.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- f4f732a: Run the recovery check of the time limit test on a second checker. A slow cold start no longer ends the recovery check at the short limit.
- 1a942a6: The guide of the agent names the lookup `bytes` of a handler and the refusal of a hash that has no bytes.
- Updated dependencies [fa5d657]
- Updated dependencies [fa5d657]
- Updated dependencies [5a47b17]
- Updated dependencies [87d7979]
- Updated dependencies [2bd1f3f]
- Updated dependencies [26b8939]
- Updated dependencies [277a081]
- Updated dependencies [277a081]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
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
- Updated dependencies [dc1fdb5]
- Updated dependencies [1203318]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [08fa274]
- Updated dependencies [08fa274]
  - @thrashplay/wishem-scripts@0.2.0
  - @thrashplay/wishem-renderer-react@0.2.0
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 3717332: The tools `addField` and `addComponentType` accept the field types `bytes` and `asset`, with `accept` and `requires`.
- 3717332: The tool server has the tools that change the model: `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addComponent`, and `removeComponent`. Each change names the workbench or the product as its target.
- 3717332: The package has a guide folder with the first six topics, and the tool `guide` gives the list of topics or one topic. The type check covers each code example of the guide.
- 3717332: The tool server has the read tools `query`, `readScript`, and `readView`.
- 3717332: The package has the system prompt of the agent as a Markdown file.
- 3717332: New package: the tool server of the agent. `startToolServer` serves an MCP endpoint on `127.0.0.1` with a token for each wish session.

### Patch Changes

- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [d823333]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [68b689d]
- Updated dependencies [3adc5a1]
- Updated dependencies [64efce8]
- Updated dependencies [51689f8]
- Updated dependencies [a6b3ba2]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [96c1755]
- Updated dependencies [b19239f]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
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
- Updated dependencies [52d739c]
- Updated dependencies [37070eb]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
- Updated dependencies [b7d80d7]
- Updated dependencies [24b02f3]
- Updated dependencies [cbbd4e9]
- Updated dependencies [24fbcff]
- Updated dependencies [3197928]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [b655a01]
  - @thrashplay/wishem-hub@0.1.0
  - @thrashplay/wishem-core@0.1.0
  - @thrashplay/wishem-scripts@0.1.0
