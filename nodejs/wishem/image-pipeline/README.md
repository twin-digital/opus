# @thrashplay/wishem-image-pipeline

The image pipeline of Wishem. The root entry uses no Node.js API. The package is private.

A pipeline is an entity of the workbench model that has exactly one enabled component of the type `Pipeline`, the pipeline component. Each other component of the entity with a stage type is a stage, in the order of the components. The pipeline component is not a stage: it gives the result, and it holds the size. The pipeline belongs to the product asset that has the component that the field `target` of the pipeline component names.

## Exports

| Name                          | What it gives                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `FILE_TYPE`, `PIPELINE_TYPE`  | The fixed IDs of the stage type `File` and of the type `Pipeline`.                          |
| `builtInDefinitions`          | The component type definitions of `File` and `Pipeline`.                                    |
| `stagesFolder` (`./node`)     | The folder of the scripts of `File` and `Pipeline`: the value of `builtInScripts`.          |
| `readStageFiles()` (`./node`) | The text of each code file of that folder, for `stageTypesOf`.                              |
| `imageType(product)`          | The first image type of the product: `bytes` that accepts `image/*`, `width`, and `height`. |
| `componentMark(c, type)`      | The source hash of a stage component of the stage type.                                     |
| `stageTypesOf(files, d, b)`   | The stage types of the file texts of a scripts folder, with the definitions `d`.            |
| `readPipeline(state, asset)`  | The `PipelineView` of an image asset, or no value.                                          |
| `readPipelines(state)`        | The pipeline of each image asset that has one, in the order of the assets.                  |
| `attachPipelines(options)`    | The reconciler of the pipelines of a hub.                                                   |
| `actions`                     | The actions of the pipeline. Each action gives a `Plan` and sends no input.                 |
| `runPlan(plan, host)`         | Copies the bytes of a plan, then sends its inputs in order with a `PipelineHost`.           |

The types are `StageType`, `PipelineState`, `PipelineView`, `RunView`, `StageView`, `AttachPipelinesOptions`, `HubReader`, `InputPort`, `Actions`, `NewId`, `Plan`, `Input`, `InputOutcome`, and `PipelineHost`.

```ts
const view = readPipeline({ product, workbench, tasks, digest, stageTypes }, asset)
view?.stages.map((stage) => `${stage.name}: ${stage.outOfDate ? 'out of date' : 'current'}`)
```

## The stage type `File` and the type `Pipeline`

The scripts and the sidecars are in `stages/`. A script host loads them with `builtInScripts: stagesFolder`.

- `File` gives the picture of its setting `file`, or no picture. It does not use its input.
- `Pipeline` gives one picture: the input whose hash is `pick`, else the first input. With no input, the picture is opaque, of the color `blank` (`#ff00ff` with no value), and 32 by 32 pixels with no size. With a `width` and a `height` of its own, it crops or pads the picture about its centre and does not scale it. It writes the hash into the field `bytes` of the asset, and writes its `width` and `height` into the asset, or clears them with no size. It does not read the size of the asset.

| Problem or error of `Pipeline`                               | When                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------- |
| `The asset of this pipeline is gone.`                        | `target` is not valid. The run writes no asset.      |
| `The size is not from 1 to 1024 pixels.`                     | A value of the size is not permitted. The run fails. |
| `The color of the blank picture is not of the form #rrggbb.` | `blank` has a different form. The run fails.         |
| `The picture is not a PNG file.`                             | The size is set and the input is not a PNG file.     |

## The view of a pipeline

- A stage, or the pipeline component, is out of date when its field `made` is not its source hash. `codeChanged` is `true` when only the code part differs.
- `stages` holds the stages. `result` holds the values of a run of the pipeline component.
- `size`, `blank`, and `pick` are values of the pipeline component.
- `cost` is `true` when the script of the type has a secret. `price` is the key `cost` of the sidecar.
- `settled` is `true` when no stage and no pipeline component has a working task, each `input` follows the feed rule, and each enabled stage and pipeline component that is out of date and does not cost money has a failed or interrupted task whose props give its source hash and whose `digest` is `digest` of the part `update`.
- A picture of `output` and of `runs` has the label `<name of the stage> <run>.<number>`. The name of a pipeline component is `Result`. A picture of `input` has the name of the enabled stage before.
- `problems` names each standard field that a stage type, or the type `Pipeline`, of the pipeline does not have.
- There is no view when the stage type `Pipeline` is not loaded.

## The reconciler

`attachPipelines` keeps the rules after the attach, at the start of the hub, and after each applied input:

- The `input` of each enabled stage is the `output` of the enabled stage before it (`[]` for the first). The `input` of the pipeline component is the `output` of the last enabled stage.
- It sends the event `run` to each enabled stage, and to each pipeline component, that is out of date, does not cost money, and has no working task.
- It sends one run for each source hash of a component and each script set (`digest` of the part `update`). So a failed or stopped run, and a script with no handler `run`, wait for a change of the sources, for a new load of the scripts, or for a run of a person. The memory of these runs is in the process only: a restart tries each component one more time, and a rewind fills the memory from the part `tasks`.
- It gives a pipeline to each image asset that has none.
- For a settled pipeline whose asset has a picture that is not `pushed` of its pipeline component: a pipeline with only a `File` stage takes the picture into `file`. Each other pipeline writes `pushed` into the asset again.

## The actions

A `Plan` holds the hashes that the workbench byte storage needs from the product (`copy`), the inputs in order (`inputs`), and the new IDs by their kind (`made`). A plan that is not possible holds a `problem`. The caller gives the new IDs through `newId`.

```ts
const plan = actions.addStage({ product, workbench, tasks, digest, stageTypes }, { asset, type }, newId)
const sent = await runPlan(plan, { submit, copyBytes })
```

`runPlan` sends no input when a copy fails. It stops at the first input that the hub refuses, and its problem then gives the number of applied inputs.

`setResult` writes `width`, `height`, `blank`, and `pick` of the pipeline component. A value `null` clears a field. `runStage` and `stopStage` with no `stage` act on the pipeline component. `keepOutput` writes the source hash of a stage into `made`, with no run.

| Problem                                                                                     | When                                                                       |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `The asset has no picture.`                                                                 | The asset is not an image asset, or an action finds no pipeline.           |
| `The product has no image type: a component type with the fields bytes, width, and height.` | `newImageAsset` finds no image type.                                       |
| `The source file needs a file.`                                                             | `newImageAsset` gets the source `file` and no hash.                        |
| `The component type Name has no field Name.`                                                | `newImageAsset` gets a name, and the type `Name` has no field `Name`.      |
| `The size is not from 1 to 1024 pixels.`                                                    | `setResult` gives a size with one value, or a value that is not permitted. |
| `The color of the blank picture is not of the form #rrggbb.`                                | `setResult` gets a color of a different form.                              |
| `The picture <pick> is not an input of the result.`                                         | `setResult` gets a `pick` that the input does not hold.                    |
| `The pipeline has no stage "<stage>".`                                                      | No stage has the component ID or the name.                                 |
| `"<type>" is not a stage type.`                                                             | The type is not a stage type.                                              |
| `Pipeline is not a stage type.`                                                             | `addStage` gets the type `Pipeline`.                                       |
| `The position is not from 0 to <number>.`                                                   | `addStage` or `moveStage` gets a position that is not permitted.           |
| `The stage type <label> has no field "<name>" of the type <type>.`                          | The action needs a standard field that the type does not have.             |
| `The stage type <label> has no setting "<name>".`                                           | `setStage` gets a name that is not a setting.                              |
| `The pipeline has a stage with the name "<name>".`                                          | `setStage` gets the name of a different stage.                             |
| `The name Result is the name of the result of the pipeline.`                                | `setStage` gets the name `Result`.                                         |
| `The stage <name> works.`                                                                   | `runStage` or `keepOutput` gets a component whose task works.              |
| `The stage <name> is not out of date.`                                                      | `keepOutput` gets a current stage.                                         |
| `The stage <name> has no output.`                                                           | `keepOutput` gets a stage with an empty `output`.                          |
| `The stage <name> has no picture "<picture>".`                                              | `selectOutput` gets a picture that `runs` does not hold.                   |
