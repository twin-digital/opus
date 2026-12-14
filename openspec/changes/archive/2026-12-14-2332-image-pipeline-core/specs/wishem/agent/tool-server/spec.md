## ADDED Requirements

### Requirement: The tool readPipeline gives the pipeline of an image asset

The tool `readPipeline` SHALL take the optional arguments `asset`, `wait`, and `timeout`. With `asset`, it SHALL give the `PipelineView` of that asset of the product, with the settings of each stage by name, and with the label, the hash, the size, and the notes of each picture of `output` and of `runs`. With no `asset`, it SHALL give one line for each image asset: the asset, its file, its size, the number of stages, and `settled`. It SHALL send no input. It is read only.

#### Scenario: An imported image

- **WHEN** a client calls `readPipeline` for an imported image asset
- **THEN** the result has the one stage `File`, `result` with one picture in `output`, and the record holds no new input of the wish

#### Scenario: The list

- **WHEN** the product has two image assets and one sound asset, and a client calls `readPipeline` with no argument
- **THEN** the result has two lines

#### Scenario: An asset that is not an image

- **WHEN** a client calls `readPipeline` for an asset with no picture
- **THEN** the result is an error result that names the argument `asset`

### Requirement: readPipeline can wait for a settled pipeline

With `asset` and `wait` `true`, `readPipeline` SHALL give its result when `settled` of the pipeline is `true`, and at the latest after `timeout` seconds, with the pipeline of that time. `timeout` SHALL be a number from 1 to 900, with the default 60. With `wait`, the tool SHALL also wait for the pipeline entity of an image asset that has none yet. It SHALL send no input.

#### Scenario: A read after a change

- **WHEN** a client calls `setResult` with a new size, and then `readPipeline` with `wait` `true`
- **THEN** the result has `settled` `true`, and the active picture has the new size

#### Scenario: A pipeline that does not settle

- **WHEN** the task of a stage works for longer than `timeout`
- **THEN** the result comes after `timeout` seconds and has `settled` `false`

#### Scenario: A new asset of addAsset

- **WHEN** a client calls `addAsset` with a component of an image type, and then `readPipeline` for the new asset with `wait` `true`
- **THEN** the result holds the pipeline that the reconciler made

### Requirement: The tool addImageAsset makes an image asset with its pipeline

The tool `addImageAsset` SHALL take `source` (`empty` or `file`), `file` (a hash, only with `file`), and the optional `name`. It SHALL run the plan of the action `newImageAsset` with the source of the wish, and SHALL give the IDs of the asset and of the pipeline entity. The undo of the wish SHALL remove the asset and the pipeline.

#### Scenario: From a picture of putImage

- **WHEN** a client calls `putImage` and then `addImageAsset` with `source` `file` and the hash
- **THEN** the product has a new image asset with that picture, and the workbench has its pipeline with the one stage `File`

#### Scenario: A file with no bytes

- **WHEN** `file` is a hash that no byte storage holds
- **THEN** the result is an error result that names the argument `file`, and the record holds no new input

### Requirement: The tools of the stages

The tools `addStage`, `removeStage`, `moveStage`, `setStage`, `stopStage`, and `selectOutput` SHALL each take `asset` and the arguments of the action of the same name. Each tool SHALL run the plan of its action with the source of the wish, and SHALL give the result of the last input, or the problem of the plan as an error result that names the argument.

#### Scenario: A problem of the plan

- **WHEN** a client calls `moveStage` with `position` 9 for a pipeline of two stages
- **THEN** the result is an error result that names the argument `position`, and the record holds no new input

### Requirement: The tool keepOutput keeps the output of a stage

The tool `keepOutput` SHALL take `asset` and `stage`, and SHALL run the plan of the action `keepOutput` with the source of the wish. It SHALL send no event `run`, and SHALL ask the designer no question. A problem of the plan SHALL be an error result that names the argument `stage`.

#### Scenario: A stage that costs money

- **WHEN** a stage whose script has a secret is out of date and has an output, and a client calls `keepOutput` for it
- **THEN** the record holds one `store/write-fields` input of the wish and no `update/send` input, the tool asks no question, and `readPipeline` gives `outOfDate` `false` for the stage

#### Scenario: A stage that is not out of date

- **WHEN** a client calls `keepOutput` for a current `File` stage
- **THEN** the result is an error result that names the argument `stage`, and the record holds no new input

### Requirement: The arguments of the tools of the stages

`stage` SHALL be the name or the component ID of a stage. `stage` of `runStage` and of `stopStage` SHALL be optional: with no `stage`, the tool SHALL act on the pipeline component. `type` of `addStage` SHALL be the label or the ID of a stage type. `settings` of `setStage` SHALL map the name of a setting to its value, and `null` SHALL clear the setting.

#### Scenario: A stage by its name

- **WHEN** a client calls `setStage` with `stage` `Flip 2`
- **THEN** the tool changes the stage with that name

### Requirement: The tool setResult sets the result of the pipeline

The tool `setResult` SHALL take `asset` and the optional `width`, `height`, `blank`, and `pick`, each a value or `null`, and SHALL run the plan of the action `setResult` with the source of the wish. `pick` SHALL be a label or a hash of a picture of the input of the pipeline component.

#### Scenario: The size

- **WHEN** a client calls `setResult` with `width` 16 and `height` 16
- **THEN** the size of the pipeline is 16 by 16, and the active picture has that size after the pipeline is settled

#### Scenario: A pick by a label

- **WHEN** the last stage `Generate` has three pictures in its output, and a client calls `setResult` with `pick` `Generate 1.3`
- **THEN** `pick` of the pipeline component is the hash of that picture

### Requirement: The tools of the stages change the pipeline

The tools of the stages SHALL change only the pipeline of `asset`, and one undo of the wish SHALL remove each change of them.

#### Scenario: A step and a setting

- **WHEN** a client calls `addStage` with the type `Flip`, and then `setStage` with `stage` `Flip` and `settings` `{ "axis": "vertical" }`
- **THEN** the pipeline has the stage `Flip` as its last stage, and its setting `axis` is `vertical`

#### Scenario: The last stage is removed

- **WHEN** a client calls `removeStage` for the one stage of a pipeline
- **THEN** the pipeline has no stage, and after the pipeline is settled the active picture is the blank picture

#### Scenario: The undo of the wish

- **WHEN** a wish added a stage to the pipeline of `hero`, and the designer undoes the wish
- **THEN** the pipeline of `hero` has its stages from before the wish, and the asset has the picture from before the wish

### Requirement: The tool runStage runs a stage and waits

The tool `runStage` SHALL take `asset`, the optional `stage`, the optional `values`, and the optional `wait` (default `true`). It SHALL send the event `run` with the values. With `wait`, it SHALL give its result when the pipeline is settled or a task of the pipeline failed, with the pipeline as `readPipeline` gives it, and at the latest after the time limit of the task of the stage and 30 seconds. It SHALL refuse a component whose task works.

#### Scenario: A run of a stage that failed

- **WHEN** the last run of a stage failed, and a client calls `runStage` for it
- **THEN** the result holds the pipeline with `settled` `true`, the stage is not out of date, and each stage after it that does not cost money ran

#### Scenario: A failed run

- **WHEN** the run fails with `The file is not a PNG.`
- **THEN** the result holds the pipeline, and the stage has the status `failed` with that error

### Requirement: runStage asks the designer before a run that costs money

For a stage whose stage type has a secret, `runStage` SHALL ask the designer before it sends the event: `Run <stage> of <file of the asset>? This stage costs money.`, and with the sentence `The price is about $<price>.` when the stage type has `cost`. With no approval, the result SHALL be an error result with `The designer did not approve the run.`, and the tool SHALL send no input. Each run SHALL ask. The question SHALL be a run request of `agent/ask` (spec `wishem/agent/wish-list`). When the call ends while the request waits, the result SHALL be pending, not an error, and a call with the same `asset` and `stage` SHALL join the wait with no second request. An approval SHALL apply only to the run of its question: the component, the stage, the file, the price, the source hash of the component, and the `values` of the call. When one of them is different directly before the tool sends the run, the tool SHALL send no input, SHALL NOT use the approval again, and SHALL give the error result `The run changed after the question to the designer. Call runStage again to ask again.` No other tool SHALL send the event `run`.

#### Scenario: An approval

- **WHEN** a client calls `runStage` for a stage whose script has the secret `pixellab`, and the designer approves
- **THEN** the record holds one `update/send` input of the wish, and the task of the stage starts

#### Scenario: A refusal

- **WHEN** the designer does not approve
- **THEN** the result is the error result, and the record holds no new input

#### Scenario: A run that changed after the question

- **WHEN** a call of `runStage` asks for `Generate` and ends pending, the agent changes a setting of the stage, the designer approves, and the agent calls `runStage` again with the same `asset` and `stage`
- **THEN** the result is the error result `The run changed after the question to the designer. Call runStage again to ask again.`, the record holds no `update/send` of the wish, and the next call sends a second `agent/ask`

#### Scenario: A stage that does not cost money

- **WHEN** a client calls `runStage` for a `File` stage
- **THEN** the tool asks no question

### Requirement: No tool changes a type of Wishem

`writeScript`, `editScript`, `writeView`, `editView`, `removeComponentType`, `addField`, and `removeField` SHALL refuse a component type of a stage type of Wishem, and a script or a view with its name, with `The stage type <label> comes with Wishem and cannot be changed. Make a derived stage type.` They SHALL refuse the type `Pipeline` with `The type Pipeline comes with Wishem and cannot be changed.` `readScript` and `readView` SHALL give the code of a type of Wishem.

#### Scenario: A write of the script File

- **WHEN** a client calls `writeScript` with the target `workbench` and the name `File`
- **THEN** the result is an error result with the text of the refusal, and no file changes

#### Scenario: A read of the script Pipeline

- **WHEN** a client calls `readScript` with the target `workbench` and the name `Pipeline`
- **THEN** the result holds the code of the package

### Requirement: The field tools take a list of components

The tools that add a field and that set a field SHALL take the field type `component-list`. `requires` of such a field SHALL be a list of requirement items, as for a `component` field. A value SHALL be a list of component IDs.

#### Scenario: A field of the type component-list

- **WHEN** a client calls `addField` with the type `component-list` and `requires` `[{ "name": "output", "type": "image-list" }]`
- **THEN** the component type has the field with that requirement
