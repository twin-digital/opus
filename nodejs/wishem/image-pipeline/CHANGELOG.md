# @thrashplay/wishem-image-pipeline

## 1.0.0

### Major Changes

- 37af4e2: The check `pair` is removed from `Checks`, from `loadChecks()`, and from the stage file `image-checks.ts`. The check `frames` covers the frames of an animation.

### Minor Changes

- 425a07a: A stage whose script is gone has its own problem text.
- 425a07a: Add `readBuiltInStage`, which reads the files of a stage type of Wishem.
- 15c8c80: Add the stage type `Generate`: it asks the image service for pictures with no reference, with references, or as a refine of its results, gives the price of each run, and keeps the pictures that it has when a request fails or a person stops the run.
- 15c8c80: Add reference pictures that follow an image asset or a stage, with the action and the agent tool `setReferences`.
- 15c8c80: Add the stage type `Asset`.
- 15c8c80: Give the cost of each pipeline and of the project, and the price in the question of a paid run.
- 15c8c80: Add the view of the stage type `Generate` with its settings, the price of a run, the refine of pictures, and `Generate more`.
- 15c8c80: A stage type gives the names of the secrets of its script.
- 3759c46: Add the pipeline history: `snapshotOf` and `attachPipelineHistory`. It keeps the earlier states of each image asset in `.wishem/pipeline-history.json`.
- 3759c46: Add the note `picked`, `removePictures`, `garbagePlan`, `collectGarbage`, `promotePicture`, and `restoreState` with the state field `hold` of the pipeline component. `Plan` and `PipelineHost` get `ensure` and `copyToProduct`.
- 445a64a: Eight new stage types run the picture and set checks as stages of a pipeline (#2504).
- 445a64a: `readPipeline` gives the state fields of each stage that have a value as `state`, for example `result` of a check stage (#2504).
- 445a64a: The new check functions and `loadChecks()` check a picture or a set of pictures (#2504).
- 1095875: Add the types of the model service of a task, `ModelCommandError`, and the score and sample logic of the judge.
- 1095875: Add the leak check of the notes of the judge and the retry of a refused bundle.
- 1095875: Add the field `model` of a stage, the model service of a task over the task process, and the gate for a stage that asks a model.
- 1095875: Add the stage type Judge, which scores pictures with the model service of a task.
- 7669796: The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
  
  A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.
  
  The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.
  
  The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.
  
  `init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.
  
  With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).
- 69d50e6: Remove the trial gates (size, alpha, palette, margin, body, set palette, pair, series) from the stage types of Wishem, so the in-app agent cannot offer or add them. The final check at submit runs the gates, and a failed gate gives its name, its slot, and its measured values. Remove the margin and fill gate and its setting `margin` from the final check. Add the measure of stock steps against written steps, and the four models of the run to the report.
  
  The in-app agent runs with the model of the run config (`agentModel`, default `claude-opus-5-5`). The Claude adapter gives it to `claude` with `--model`, and `run.json` records it with the other three models.
- 37af4e2: The checks `frames`, `growth`, `seams`, and `contrast` check the frames, the growth, the seams, and the contrast of a set of pictures. The checks compare the two-decimal measure with the limit.
- ef0308e: Add the animation judge, the screenshot judge, four fixed texts, and the judge version `j3`.
- 43d6d03: The final check of an image trial has the gate `artifacts.lines`. It fails a sprite picture and an animation frame that hold thin line artifacts.

### Patch Changes

- b660b44: Bump for the dependency changes of #1637.
- 34b4dab: Bump for the dependency changes of #1640.
- b0682e1: Bump for the dependency changes of #1641.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- b679c4d: Bump for the dependency changes of #1673.
- bbbbea3: Dependents of `@thrashplay/wishem-ui` take the Menu fix (#1907).
- a26da2c: Bump the version of each package that depends on a changed Wishem package.
- 15c8c80: A completed background job holds its pictures in `last_response.images`. The stage and the fake image service follow this form.
- 15c8c80: A refine of `Generate` sends no reference.
- 15c8c80: A run keeps at most `count` pictures, and the estimate counts requests.
- cdd308b: A refine of a picture works for a stage name that holds a comma.
- 683d7f7: Add the type `Services` with the field `image`, and let `Generate` read it and send the header `x-wishem-target` (#2506).
- fb054dd: The baseline arm of the image trial sends only the art direction of the brief (the sections `The world` and `Requirements`) and the name, size, and role of the slot. It records `baselinePromptLength` in `run.json`.
- 53e6843: A stage with a model service records the criteria mark of the service in the note `criteria`. A stage with `each` judges each input picture again when the criteria mark changes.
- 24283a6: The picture judge accepts an answer that is one JSON object in one fenced block. It still refuses text outside the object or the fence.
- 3a2deb3: Raise the length limit of a judge note from 200 to 500 characters, so the leak check does not refuse each bundle of notes that only describe the pictures.
- 700f5e5: Give the slot name and the size of a picture to the picture judge, in the in-app Judge stage and in the final check at submit.
- 27d3024: Bump for the dependency changes of #2651.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 268b760: The frame-difference gate of the image trial takes 15 to 55 percent of the pixels for `enemy-a`, `enemy-b`, and `enemy-c`. The explosion takes 15 to 60 percent for the first two steps and 15 to 100 percent for the last step (`explosionDifferMaxLast`). The new gate `sizeSteady` runs on each animation but the explosion: the opaque pixel count varies by at most 1.30 times, and the height of the opaque box varies by at most 10 percent. The gate set of a run must have the check `sizeSteady`.
- fa7b89d: The judge of the image trial runs its calls at the same time (`judge.concurrency`, default 4, with a fall-back on a rate limit error), and `submit` keeps each picture result in the folder of the run, so a next submit judges only the pictures that changed.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- d2a4c78: The `growth` check needs growth from frame 1 to frame 3 and a smaller last frame. The `frames` check has the setting `silhouette`, and the final check gives the explosion its own range with `explosionDifferMin` and `explosionDifferMax` (15 to 40). The defaults are 8 to 25 for `frames` and 13.5 for `contrast.lightness`.
- 0199be9: The pipeline history gets `ready()`. `listStates`, `removePictures`, and `collectGarbage` wait for the history file before they read the states.
- b4f9a9d: The route of the earlier states waits for the open check of the history. The page reads the states again when the history can record the state, so a state that the history records now is in the list.
- 3a45bbb: `Replace image` of an image asset sets `file` of the first stage of its pipeline when that stage is a `File` stage. The new picture is no longer lost when the pipeline has more stages.
- Updated dependencies [34b4dab]
- Updated dependencies [b0682e1]
- Updated dependencies [4795873]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [b679c4d]
- Updated dependencies [bbbbea3]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [fb054dd]
- Updated dependencies [7669796]
- Updated dependencies [53e6843]
- Updated dependencies [53e6843]
- Updated dependencies [68f01fd]
- Updated dependencies [a26da2c]
  - @thrashplay/wishem-ui@0.5.0
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-renderer-react@0.5.2
  - @thrashplay/wishem-scripts@0.7.0
  - @thrashplay/wishem-hub@0.5.0

## 0.2.0

### Minor Changes

- aacfb41: The image pipeline has the view of the stage type File.
- aacfb41: The action `newImageAsset` takes `width` and `height`.

### Patch Changes

- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-ui@0.4.0
  - @thrashplay/wishem-renderer-react@0.5.1
  - @thrashplay/wishem-scripts@0.6.1

## 0.1.0

### Minor Changes

- 53538e1: New package: the image pipeline of Wishem. An image asset has a pipeline, which is an ordered list of stages with one result.
- 53538e1: Add the stage type `File` and the type `Pipeline`, which holds the size, the blank color, and the pick of the result.
- 53538e1: Add `stageTypesOf`, which gives the stage type of each script.
- 53538e1: Add `componentMark`, the source hash of a stage. The source hash holds the code hash of the script of the stage type.
- 53538e1: Add `readPipeline` and `readPipelines`, which give the view of a pipeline with its problems.
- 53538e1: Add the actions of a pipeline and `runPlan`.
- 53538e1: Add `attachPipelines`, which feeds the stages of each pipeline and runs each out-of-date stage that costs no money.

### Patch Changes

- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [a6e3b89]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [d044b71]
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-scripts@0.6.0
  - @thrashplay/wishem-hub@0.4.0
