# @thrashplay/wishem-image-pipeline

The image pipeline of Wishem. The root entry uses no Node.js API. The package is private.

A pipeline is an entity of the workbench model that has exactly one enabled component of the stage type `Result`. Each component of the entity with a stage type is a stage, in the order of the components. The pipeline belongs to the product asset that has the component that the field `target` of the result stage names.

## Exports

| Name                         | What it gives                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `FILE_TYPE`, `RESULT_TYPE`   | The fixed IDs of the stage types `File` and `Result`.                                       |
| `builtInDefinitions`         | The component type definitions of `File` and `Result`.                                      |
| `imageType(product)`         | The first image type of the product: `bytes` that accepts `image/*`, `width`, and `height`. |
| `componentMark(c, stage, p)` | The mark of a stage component. `p` is the prop map of the sidecar.                          |
| `readPipeline(state, asset)` | The `PipelineView` of an image asset, or no value.                                          |
| `readPipelines(state)`       | The pipeline of each image asset that has one, in the order of the assets.                  |

The types are `StageType`, `PipelineState`, `PipelineView`, and `StageView`.

```ts
const view = readPipeline({ product, workbench, tasks, stageTypes }, asset)
view?.stages.map((stage) => `${stage.name}: ${stage.outOfDate ? 'out of date' : 'current'}`)
```

## The view of a pipeline

- A stage is out of date when its field `made` is not its mark. A result stage is also out of date when its field `sized` is not the size of the asset. The size is `<width>x<height>`, or the empty text when one of the two values is missing.
- `settled` is `true` when no stage has a working task, the `input` of each enabled stage is the `output` of the enabled stage before it (`[]` for the first), and each enabled automatic stage that is out of date has a failed task for its current mark. For a result stage, the value `size` of the event of that task must also be the size of the asset.
- A picture of `output` and of `runs` has the label `<name of the stage> <run>.<number>`. A picture of `input` has the name of the enabled stage before.
- `problems` names each standard field that a stage type of the pipeline does not have.
