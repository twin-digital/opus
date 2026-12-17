# @thrashplay/wishem-image-pipeline

The image pipeline of Wishem. The root entry uses no Node.js API. The views of the stage types need the peer dependency `react`. The package is private.

A pipeline is an entity of the workbench model that has exactly one enabled component of the type `Pipeline`, the pipeline component. The field `stages` of the pipeline component holds the IDs of the stage components, and the order of that list is the order of the stages. A stage component can be on a different entity of the workbench model. The pipeline component is not a stage: it gives the result, and it holds the size. The pipeline belongs to the product asset that has the component that the field `target` of the pipeline component names.

An item of the list is a stage when its component is a component of the workbench with a script and with the standard fields. The key `stage` of the sidecar does not decide this.

## Exports

| Name                                                                                                                         | What it gives                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ASSET_TYPE`, `FILE_TYPE`, `GENERATE_TYPE`, `PIPELINE_TYPE`, `SERVICES_TYPE`, `SERVICES_FIELDS`                              | The fixed IDs of the stage types `Asset`, `File`, and `Generate`, of the types `Pipeline` and `Services`, and the field IDs of `Services`.                                                                                                                                                                            |
| `SIZE_CHECK_TYPE`, `ALPHA_CHECK_TYPE`, `PALETTE_CHECK_TYPE`, `MARGIN_CHECK_TYPE`, `BODY_CHECK_TYPE`                          | The fixed IDs of the picture check stage types `Size check`, `Alpha check`, `Palette check`, `Margin check`, and `Body check`. Each has a `<NAME>_FIELDS` constant.                                                                                                                                                   |
| `JUDGE_TYPE`, `JUDGE_FIELDS`, `SET_JUDGE_TYPE`, `SET_JUDGE_FIELDS`                                                           | The fixed IDs of the stage types `Judge` and `Set judge` and their field IDs.                                                                                                                                                                                                                                         |
| `SET_PALETTE_CHECK_TYPE`, `PAIR_CHECK_TYPE`, `SERIES_CHECK_TYPE`                                                             | The fixed IDs of the set check stage types `Set palette check`, `Pair check`, and `Series check`. Each has a `<NAME>_FIELDS` constant.                                                                                                                                                                                |
| `builtInDefinitions`                                                                                                         | The component type definitions of `File`, `Asset`, `Generate`, `Pipeline`, `Services`, the five picture check stage types, `Judge`, and the three set check stage types.                                                                                                                                              |
| `stagesFolder` (`./node`)                                                                                                    | The folder of the scripts of the stage types, of `Pipeline`, and of `Services`: the value of `builtInScripts`.                                                                                                                                                                                                        |
| `readStageFiles()` (`./node`)                                                                                                | The text of each code file of that folder, for `stageTypesOf`.                                                                                                                                                                                                                                                        |
| `loadGeneratePrice()` (`./node`)                                                                                             | `generatePrice` of the stages folder, for a Node.js process.                                                                                                                                                                                                                                                          |
| `loadChecks()` (`./node`)                                                                                                    | The eight check functions of the stages folder, for a Node.js process.                                                                                                                                                                                                                                                |
| `loadJudge()`, `judgeFixedTexts()`, `CRITERIA_MARKER`, `judgeSystemText`, `setJudgeSystemText`, `checkSystemText` (`./node`) | `judge-core` of the stages folder: `judgePictures`, `judgeSet`, `checkBundle`, and `notesOfResult`. The caller gives a model call, the criteria mark, the settings, and a PNG encoder. `judgeFixedTexts()` gives the three system texts in the marker form for `createModelHost`. The three text functions are async. |
| `readBuiltInStage(label)` (`./node`)                                                                                         | The definition, script, and view of a stage type of Wishem, for a copy.                                                                                                                                                                                                                                               |
| `imageType(product)`                                                                                                         | The first image type of the product: `bytes` that accepts `image/*`, `width`, and `height`.                                                                                                                                                                                                                           |
| `componentMark(c, type)`                                                                                                     | The source hash of a stage component of the stage type.                                                                                                                                                                                                                                                               |
| `stageTypesOf(files, d, b)`                                                                                                  | The type of each script of the file texts of a scripts folder, with the definitions `d`.                                                                                                                                                                                                                              |
| `readPipeline(state, asset)`                                                                                                 | The `PipelineView` of an image asset, or no value.                                                                                                                                                                                                                                                                    |
| `readPipelines(state)`                                                                                                       | The pipeline of each image asset that has one, in the order of the assets.                                                                                                                                                                                                                                            |
| `attachPipelines(options)`                                                                                                   | The reconciler of the pipelines of a hub.                                                                                                                                                                                                                                                                             |
| `snapshotOf(state, asset)`                                                                                                   | The state of the pipeline of an asset (with a key), or no value.                                                                                                                                                                                                                                                      |
| `attachPipelineHistory(options)` (`./node`)                                                                                  | The earlier states of each image asset, in `.wishem/pipeline-history.json`.                                                                                                                                                                                                                                           |
| `referenceLoop(state, from, to)`                                                                                             | The loop of references that a new reference would close, or no value.                                                                                                                                                                                                                                                 |
| `pipelineCost(view)`, `projectCost(state)`                                                                                   | What the stages of a pipeline, and of all pipelines, spent in US dollars.                                                                                                                                                                                                                                             |
| `actions`                                                                                                                    | The actions of the pipeline. Each action gives a `Plan` and sends no input.                                                                                                                                                                                                                                           |
| `runPlan(plan, host)`                                                                                                        | Copies the bytes of a plan, then sends its inputs in order with a `PipelineHost`.                                                                                                                                                                                                                                     |

`offered` of a `StageType` is `true` when the sidecar has the key `stage`. `addStage` and each list of stage types offer only these types.

The types are `StageType`, `PipelineState`, `PipelineView`, `RunView`, `StageView`, `AttachPipelinesOptions`, `HubReader`, `InputPort`, `Actions`, `NewId`, `ReferenceArg`, `Plan`, `Input`, `InputOutcome`, and `PipelineHost`.

```ts
const view = readPipeline({ product, workbench, tasks, digest, files, stageTypes }, asset)
view?.stages.map((stage) => `${stage.name}: ${stage.outOfDate ? 'out of date' : 'current'}`)
```

## The stage types and the type `Pipeline`

The scripts and the sidecars are in `stages/`. A script host loads them with `builtInScripts: stagesFolder`.

- `File` gives the picture of its setting `file`, or no picture. It does not use its input.
- `Asset` gives the picture of the one item of its reference setting `asset`, or no picture. It does not use its input. `stages/views/Asset.tsx` shows the picture and the name of the reference.
- `stages/views/File.tsx`, with its sidecar `File.view.json`, is the view of `File` in the page: the picture of `file` and the button `Choose a file...`. The button sends the file to `POST /import?store=workbench&name=<file name>` of the workbench process and sets `file`. A view of `stages/views/` imports only React, `@thrashplay/wishem-ui`, and types of `@thrashplay/wishem-renderer-react`.
- `Generate` asks the image service for `count` pictures, with the key of the secret `pixellab`, so it costs money. The service is its setting `service`, else `image` of the first enabled `Services` component of the workbench model, else the PixelLab API. Each request that starts a job has the header `x-wishem-target` with the `target` of the pipeline whose `stages` hold the stage. A stage in no pipeline sends no header. A run that cannot get all pictures keeps the pictures that it has, and gives the problem.
- `Services` is a type with the field `image` (a string) and a script with no handler. It is not a stage type. A stage type that calls a service reads its fields.
- `Pipeline` gives one picture: the input whose hash is `pick`, else the first input. With no input, the picture is opaque, of the color `blank` (`#ff00ff` with no value), and 32 by 32 pixels with no size. With a `width` and a `height` of its own, it crops or pads the picture about its centre and does not scale it. It writes the hash into the field `bytes` of the asset, and writes its `width` and `height` into the asset, or clears them with no size. It does not read the size of the asset.
- `Size check`, `Alpha check`, `Palette check`, `Margin check`, and `Body check` are the picture check stage types. Each one works on each input picture alone (`each`), declares no secret, and has the action label `Check`. A picture that passes is an output picture with the note `check` `pass`. Each other picture is dropped with the reason of its check, and a picture that is not a PNG file is dropped with `The picture is not a PNG file.` The state field `result` holds `<passed> of <count> pictures pass.`; a run with `add` counts the pictures of the whole output. The scripts are `stages/<label>.ts`, and they share `stages/check-stage.ts` and `stages/image-checks.ts`.

  | Type            | Settings               | Defaults of the check           |
  | --------------- | ---------------------- | ------------------------------- |
  | `Size check`    | `width`, `height`      | none: a run with no value fails |
  | `Alpha check`   | `opaque` (`boolean`)   | the alpha 0 or 255              |
  | `Palette check` | `colours`              | 24                              |
  | `Margin check`  | `margin`, `min`, `max` | 1, 25, and 90                   |
  | `Body check`    | `share`                | 80                              |

- `Set palette check`, `Pair check`, and `Series check` are the set check stage types. Each one has the reference setting `set`, declares no secret, and has the action label `Check`. A run reads the pictures of `set` in order, with the `name` note of each item, and runs its check. It gives its input as its output, with no change. The state field `result` holds `pass` or `fail: <reason>`, and a fail also writes the reason in `problem`. A `set` with the wrong number of items fails the run with `The <type> needs <n> pictures in set.` (`Pair check`: 2, `Series check`: 3; `Set palette check` takes any number). A picture of `set` that is not a PNG file fails the run with `The picture <name> is not a PNG file.` A stage that follows a pipeline in `set` is out of date when that pipeline gets a new result, so the reconciler runs it again. The scripts are `stages/<label>.ts`, and they share `stages/check-stage.ts` and `stages/image-checks.ts`.

- `Judge` scores each input picture with the model service of its task (`context.model`), so it costs money: it has `model: true` in its sidecar, no secret, the action label `Judge`, and `each`. Only an action of a person starts its task. The settings are `samples` (a whole number from 1 to 5, default 3), `model` (default `claude-opus-5-5`), and `checkModel` (default `claude-haiku-5-5`). The stage sends the fixed system texts of `stages/judge-core.ts` with the marker `{{criteria}}`; the host of the model service puts the criteria in its place, so the stage never gets them. The text of each ask gives the slot name of the picture (the note `name`, else `Picture <n>`) and its size in pixels (`Slot: <name>. Size: <width> x <height> pixels.`). Each ask holds one picture, scaled up with nearest-neighbour by the largest whole factor from 1 to 16 at which its longest side is at most 512 pixels. A picture is an output picture with the notes `score`, `spread`, `notes` (at most 3 notes joined with `|`, or `The notes were held back.`), `tokens`, `refused`, and `judge`. A picture with too few valid samples has the note `problem` and no `score`. A picture that is not a PNG file is dropped with `The picture is not a PNG file.` The progress is `Sample <i> of <n>, picture <j> of <m>`. The task has the time limit 3600 seconds and the option `partial`: a stop or the end of the limit keeps the pictures that are judged so far and gives the problem `<n> of <m> pictures were judged: <stop text>`. A run that judged no picture fails with the stop text.
- `Set judge` scores a set of pictures with the model service of its task, as `Judge` does: `model: true`, no secret, the action label `Judge`, the settings `samples`, `model`, and `checkModel`, and the same time limit. It has the reference setting `set`, so a stage that follows a pipeline in `set` is out of date when that pipeline gets a new result, and it waits for a press of `Judge`. The set is the items of `set` in order with the `name` note of each item, or, when `set` is empty, the input pictures with the names `1` to `n`. Each ask holds each picture of the set, and its text gives the file names (`a.png: <name>`). A bundle has at most 5 notes, and a note can name a picture. The output is one new picture: the contact sheet of the set (`contactSheet` of `stages/judge-core.ts`: each picture at the top left of a cell of the size of the largest picture, 5 cells in a row, a gap of 2 transparent pixels), with the notes of `Judge`. A press of an unchanged set gives the same sheet, and its notes replace the old notes. A picture that is not a PNG file fails the run with `The picture <name> is not a PNG file.` A stop or the end of the time limit fails the run with the stop text. The progress is `Sample <i> of <n>, set of <m> pictures`.

  | Type                | Settings of the check                          | Defaults of the check |
  | ------------------- | ---------------------------------------------- | --------------------- |
  | `Set palette check` | `colours`                                      | 24                    |
  | `Pair check`        | `differ`                                       | 8                     |
  | `Series check`      | `keep2Min`, `keep2Max`, `keep3Min`, `keep3Max` | 65, 85, 30, and 50    |

| Problem or error of `Pipeline`                               | When                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------- |
| `The asset of this pipeline is gone.`                        | `target` is not valid. The run writes no asset.      |
| `The size is not from 1 to 1024 pixels.`                     | A value of the size is not permitted. The run fails. |
| `The color of the blank picture is not of the form #rrggbb.` | `blank` has a different form. The run fails.         |
| `The picture is not a PNG file.`                             | The size is set and the input is not a PNG file.     |

## The view of a pipeline

- A stage, or the pipeline component, is out of date when its field `made` is not its source hash. `codeChanged` is `true` when only the code part differs.
- `stages` holds the stages in the order of the list. `result` holds the values of a run of the pipeline component.
- `size`, `blank`, and `pick` are values of the pipeline component.
- `references` of a stage holds the items of each reference setting. `cost` of the view is the sum of `spent` of the stages.
- `cost` of a stage is `true` when the script of the type has a secret. `price` is the key `cost` of the sidecar.
- `settled` is `true` when no stage and no pipeline component has a working task, each `input` follows the feed rule, and each enabled stage and pipeline component that is out of date and does not cost money has a failed or interrupted task whose props give its source hash and whose `digest` is `digest` of the part `update`.
- A picture of `output` and of `runs` has the label `<name of the stage> <run>.<number>`. The name of a pipeline component is `Result`. A picture of `input` has the name of the enabled stage before.
- `problems` names each standard field that the type `Pipeline` does not have, and each item of the list that is not a stage. An item whose component is gone has no problem.
- `problems` also names each reference that follows a component that is gone (`The reference <name> names an asset that is gone.`) and each loop of references (`The reference to <file> makes a loop: <files>.`).
- There is no view when the stage type `Pipeline` is not loaded.

| Problem of an item of the list                                     | When                                                              |
| ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `The stage list names a component of the product.`                 | The ID is of a component of the product.                          |
| `The stage list names a pipeline.`                                 | The component is of the type `Pipeline`.                          |
| `The stage <name> is a stage of the pipeline of <file> too.`       | A pipeline before this one, in the order of the entities, has it. |
| `The stage type <label> has no field "<name>" of the type <type>.` | The type does not have a standard field.                          |
| `The stage <name> has no stage type. Its script is gone.`          | The type has each standard field and no script.                   |

`<file>` is the first path of the asset of the earlier pipeline, or the asset ID when the asset has no path. A pipeline whose asset is gone has no stage of its own for this rule.

## The reconciler

`attachPipelines` keeps the rules after the attach, at the start of the hub, and after each applied input:

- The `input` of each enabled stage is the `output` of the enabled stage before it (`[]` for the first). The `input` of the pipeline component is the `output` of the last enabled stage.
- It sends the event `run` to each enabled stage, and to each pipeline component, that is out of date, does not cost money, and has no working task.
- It sends one run for each source hash of a component and each script set (`digest` of the part `update`). So a failed or stopped run, and a script with no handler `run`, wait for a change of the sources, for a new load of the scripts, or for a run of a person. The memory of these runs is in the process only: a restart tries each component one more time, and a rewind fills the memory from the part `tasks`.
- The `image` of each reference item with the note `follows` is the first picture of the `output` of that component. An item does not change when that output has no picture, when the component is gone, or when the reference is part of a loop. One input writes the items of a pipeline.
- It gives a pipeline to each image asset that has none.
- For a settled pipeline whose asset has a picture that is not `pushed` of its pipeline component: a pipeline with only a `File` stage takes the picture into `file`. Each other pipeline writes `pushed` into the asset again.

## The actions

A `Plan` holds the hashes that the workbench byte storage needs from the product (`copy`), the inputs in order (`inputs`), and the new IDs by their kind (`made`). A plan that is not possible holds a `problem`. The caller gives the new IDs through `newId`.

```ts
const plan = actions.addStage({ product, workbench, tasks, digest, files, stageTypes }, { asset, type }, newId)
const sent = await runPlan(plan, { submit, copyBytes })
```

`runPlan` sends no input when a copy fails. It stops at the first input that the hub refuses, and its problem then gives the number of applied inputs.

`newImageAsset` writes its `width` and `height`, when given, into the pipeline component. The source `generate` makes a pipeline with one `Generate` stage.

`setReferences` writes the whole list of a reference setting. A reference has a `name` and one of three forms. With `asset`, it follows the pipeline component of that image asset, or with `stage` that stage. With `picture`, a label or a hash of a picture of this pipeline, it stays fixed. With `keep`, the name of a reference of the setting, the action copies that item with the name `name` and does not resolve it again. With no `setting`, the action writes the first reference setting of the stage type.

`addStage`, `removeStage`, and `moveStage` write the field `stages`. An item that is not a stage stays in the list.

`setResult` writes `width`, `height`, `blank`, and `pick` of the pipeline component. A value `null` clears a field. `runStage` and `stopStage` with no `stage` act on the pipeline component. `keepOutput` writes the source hash of a stage into `made`, with no run.

| Problem                                                                                     | When                                                                                  |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `The asset has no picture.`                                                                 | The asset is not an image asset, or an action finds no pipeline.                      |
| `The product has no image type: a component type with the fields bytes, width, and height.` | `newImageAsset` finds no image type.                                                  |
| `The source file needs a file.`                                                             | `newImageAsset` gets the source `file` and no hash.                                   |
| `The component type Name has no field Name.`                                                | `newImageAsset` gets a name, and the type `Name` has no field `Name`.                 |
| `The size is not from 1 to 1024 pixels.`                                                    | `newImageAsset` or `setResult` gives one value, or a value not permitted.             |
| `The color of the blank picture is not of the form #rrggbb.`                                | `setResult` gets a color of a different form.                                         |
| `The picture <pick> is not an input of the result.`                                         | `setResult` gets a `pick` that the input does not hold.                               |
| `The pipeline has no stage "<stage>".`                                                      | No stage has the component ID or the name.                                            |
| `"<type>" is not a stage type.`                                                             | The type is not a stage type.                                                         |
| `Pipeline is not a stage type.`                                                             | `addStage` gets the type `Pipeline`.                                                  |
| `The position is not from 0 to <number>.`                                                   | `addStage` or `moveStage` gets a position that is not permitted.                      |
| `The stage type <label> has no field "<name>" of the type <type>.`                          | `addStage` gets a type that does not have a standard field.                           |
| `The stage type <label> has no setting "<name>".`                                           | `setStage` gets a name that is not a setting.                                         |
| `The name of a stage is empty.`                                                             | `setStage` gets a name that is empty or has only white space.                         |
| `The pipeline has a stage with the name "<name>".`                                          | `setStage` gets the name of a different stage.                                        |
| `The name Result is the name of the result of the pipeline.`                                | `setStage` gets the name `Result`.                                                    |
| `The stage <name> works.`                                                                   | `runStage` or `keepOutput` gets a component whose task works.                         |
| `The stage <name> is not out of date.`                                                      | `keepOutput` gets a current stage.                                                    |
| `The stage <name> has no output.`                                                           | `keepOutput` gets a stage with an empty `output`.                                     |
| `The stage <name> has no picture "<picture>".`                                              | `selectOutput` gets a picture that `runs` does not hold.                              |
| `The stage type <label> has no reference setting.`                                          | `setReferences` gets a stage with no reference setting, or a setting that is not one. |
| `The name of a reference has 1 to 32 characters.`                                           | A name is empty or longer.                                                            |
| `The name "<name>" is used two times.`                                                      | Two references have one name.                                                         |
| `The reference "<name>" needs one of an asset, a picture, or keep.`                         | A reference has none of the three, or two of them.                                    |
| `The setting has no reference "<keep>".`                                                    | `keep` names no item of the setting.                                                  |
| `The reference "<keep>" is kept two times.`                                                 | Two references have one `keep`.                                                       |
| `The reference "<name>" has a stage and no asset.`                                          | A reference has `stage` with no `asset`.                                              |
| `"<asset>" is not an image asset.`                                                          | A reference names a different asset.                                                  |
| `The asset <file> has no pipeline.`                                                         | The image asset of a reference has no pipeline.                                       |
| `The pipeline of <file> has no stage "<stage>".`                                            | The pipeline of the reference does not have the stage.                                |
| `An asset cannot refer to its own result. Use a picture of this asset.`                     | A reference names the own asset with no stage.                                        |
| `The reference to <file> makes a loop: <files>.`                                            | The followed component depends on the stage of the reference.                         |
| `The reference to <file> has no picture yet.`                                               | The followed output has no picture, and no item followed it before.                   |
| `No stage of the pipeline has the picture "<picture>".`                                     | No stage of the pipeline holds the picture in `runs`.                                 |
| `The stage type Asset takes one reference.`                                                 | `setReferences` gives `Asset` two references.                                         |
| `The stage type Asset takes no picture of this asset.`                                      | `setReferences` gives `Asset` a picture.                                              |

## The pipeline history

`attachPipelineHistory` keeps at most 50 states for each image asset in `.wishem/pipeline-history.json` of the workbench model folder. After an applied input, and at the attach, it records the state of each asset whose pipeline is settled and whose key is not the key of the newest state. The key is a hash of what `snapshotOf` gives: the active picture, the pipeline component, and each stage, with no `input`, `runs`, `run`, `spent`, or `hold`. `listStates` gives the states newest first, with the byte index entry of each active picture (from `ensure`), `missing` for a picture with no bytes, and the changes from the state before.
