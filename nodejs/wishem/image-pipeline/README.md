# @thrashplay/wishem-image-pipeline

The image pipeline of Wishem. The root entry uses no Node.js API. The package is private.

A pipeline is an entity of the workbench model that has exactly one enabled component of the stage type `Result`. Each component of the entity with a stage type is a stage, in the order of the components. The pipeline belongs to the product asset that has the component that the field `target` of the result stage names.

## Exports

| Name                          | What it gives                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `FILE_TYPE`, `RESULT_TYPE`    | The fixed IDs of the stage types `File` and `Result`.                                       |
| `builtInDefinitions`          | The component type definitions of `File` and `Result`.                                      |
| `stagesFolder` (`./node`)     | The folder of the scripts of `File` and `Result`: the value of `builtInScripts`.            |
| `readStageFiles()` (`./node`) | The text of each code file of that folder, for `stageTypesOf`.                              |
| `imageType(product)`          | The first image type of the product: `bytes` that accepts `image/*`, `width`, and `height`. |
| `componentMark(c, type)`      | The source hash of a stage component of the stage type.                                     |
| `stageTypesOf(files, d, b)`   | The stage types of the file texts of a scripts folder, with the definitions `d`.            |
| `readPipeline(state, asset)`  | The `PipelineView` of an image asset, or no value.                                          |
| `readPipelines(state)`        | The pipeline of each image asset that has one, in the order of the assets.                  |
| `actions`                     | The actions of the pipeline. Each action gives a `Plan` and sends no input.                 |
| `runPlan(plan, host)`         | Copies the bytes of a plan, then sends its inputs in order with a `PipelineHost`.           |

The types are `StageType`, `PipelineState`, `PipelineView`, `StageView`, `Actions`, `NewId`, `Plan`, `Input`, `InputOutcome`, and `PipelineHost`.

```ts
const view = readPipeline({ product, workbench, tasks, stageTypes }, asset)
view?.stages.map((stage) => `${stage.name}: ${stage.outOfDate ? 'out of date' : 'current'}`)
```

## The stage types `File` and `Result`

The scripts and the sidecars are in `stages/`. A script host loads them with `builtInScripts: stagesFolder`.

- `File` gives the picture of its setting `file`, or no picture. It does not use its input.
- `Result` gives one picture: the input whose hash is `pick`, else the first input, else an opaque magenta picture (32 by 32 pixels with no size). With a `width` and a `height` of the asset, it crops or pads the picture about its centre and does not scale it. It writes the hash into the field `bytes` of the asset.

| Problem or error of `Result`                          | When                                                 |
| ----------------------------------------------------- | ---------------------------------------------------- |
| `The asset of this pipeline is gone.`                 | `target` is not valid. The run writes no asset.      |
| `The size of the asset is not from 1 to 1024 pixels.` | A value of the size is not permitted. The run fails. |
| `The picture is not a PNG file.`                      | The size is set and the input is not a PNG file.     |

## The view of a pipeline

- A stage is out of date when its field `made` is not its source hash. `codeChanged` is `true` when only the code part differs.
- `cost` is `true` when the script of the type has a secret. `price` is the key `cost` of the sidecar. A result stage is also out of date when its field `sized` is not the size of the asset. The size is `<width>x<height>`, or the empty text when one of the two values is missing.
- `settled` is `true` when no stage has a working task, the `input` of each enabled stage is the `output` of the enabled stage before it (`[]` for the first), and each enabled stage that is out of date and does not cost money has a failed task for its current source hash. For a result stage, the value `size` of the event of that task must also be the size of the asset.
- A picture of `output` and of `runs` has the label `<name of the stage> <run>.<number>`. A picture of `input` has the name of the enabled stage before.
- `problems` names each standard field that a stage type of the pipeline does not have.

## The actions

A `Plan` holds the hashes that the workbench byte storage needs from the product (`copy`), the inputs in order (`inputs`), and the new IDs by their kind (`made`). A plan that is not possible holds a `problem`. The caller gives the new IDs through `newId`.

```ts
const plan = actions.addStage({ product, workbench, tasks, stageTypes }, { asset, type }, newId)
const sent = await runPlan(plan, { submit, copyBytes })
```

`runPlan` sends no input when a copy fails. It stops at the first input that the hub refuses, and its problem then gives the number of applied inputs.

| Problem                                                                                     | When                                                                  |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `The asset has no picture.`                                                                 | The asset is not an image asset, or a stage action finds no pipeline. |
| `The product has no image type: a component type with the fields bytes, width, and height.` | `newImageAsset` finds no image type.                                  |
| `The source file needs a file.`                                                             | `newImageAsset` gets the source `file` and no hash.                   |
| `The component type Name has no field Name.`                                                | `newImageAsset` gets a name, and the type `Name` has no field `Name`. |
| `The size of the asset is not from 1 to 1024 pixels.`                                       | `setAssetSize` gets one value, or a value that is not permitted.      |
| `The pipeline has no stage "<stage>".`                                                      | No stage has the component ID or the name.                            |
| `"<type>" is not a stage type.`                                                             | The type is not a stage type.                                         |
| `The pipeline has one result stage.`                                                        | `addStage` gets the type `Result`.                                    |
| `The stage type <label> has no field "<name>" of the type <type>.`                          | The action needs a standard field that the type does not have.        |
| `The stage type <label> has no setting "<name>".`                                           | `setStage` gets a name that is not a setting.                         |
| `The pipeline has a stage with the name "<name>".`                                          | `setStage` gets the name of a different stage.                        |
| `The result stage cannot be removed.`, `The result stage cannot be turned off.`             | A removal or a disable of the result stage.                           |
| `The result stage is always the last stage.`                                                | A move of the result stage, or a position that is not before it.      |
| `The stage <name> works.`                                                                   | `runStage` gets a stage whose task works.                             |
| `The stage <name> has no picture "<picture>".`                                              | `selectOutput` gets a picture that `runs` does not hold.              |
