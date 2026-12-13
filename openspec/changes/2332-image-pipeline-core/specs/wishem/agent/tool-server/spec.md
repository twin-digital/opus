## ADDED Requirements

### Requirement: The tool readPipeline gives the pipeline of an image asset

The tool `readPipeline` SHALL take the optional argument `asset`. With `asset`, it SHALL give the `PipelineView` of that asset of the product, with the settings of each stage by name, and with the label, the hash, the size, and the notes of each picture of `output` and of `runs`. With no `asset`, it SHALL give one line for each image asset: the asset, its file, `virtual`, the number of stages, and `settled`. It SHALL send no input. It is read only.

#### Scenario: A virtual pipeline

- **WHEN** a client calls `readPipeline` for an image asset with no pipeline entity
- **THEN** the result has `virtual` `true` and the stages `File` and `Result`, and the record holds no new input

#### Scenario: The list

- **WHEN** the product has two image assets and one sound asset, and a client calls `readPipeline` with no argument
- **THEN** the result has two lines

#### Scenario: An asset that is not an image

- **WHEN** a client calls `readPipeline` for an asset with no picture
- **THEN** the result is an error result that names the argument `asset`

### Requirement: The tool addImageAsset makes an image asset with its pipeline

The tool `addImageAsset` SHALL take `source` (`empty` or `file`), `file` (a hash, only with `file`), and the optional `name`. It SHALL run the plan of the action `newImageAsset` with the source of the wish, and SHALL give the IDs of the asset and of the pipeline entity. The undo of the wish SHALL remove the asset and the pipeline.

#### Scenario: From a picture of putImage

- **WHEN** a client calls `putImage` and then `addImageAsset` with `source` `file` and the hash
- **THEN** the product has a new image asset with that picture, and the workbench has its pipeline with a `File` stage and the result stage

#### Scenario: A file with no bytes

- **WHEN** `file` is a hash that no byte storage holds
- **THEN** the result is an error result that names the argument `file`, and the record holds no new input

### Requirement: The tools of the stages

The tools `addStage`, `removeStage`, `moveStage`, `setStage`, `stopStage`, and `selectOutput` SHALL each take `asset` and the arguments of the action of the same name. Each tool SHALL run the plan of its action with the source of the wish, and SHALL give the result of the last input, or the problem of the plan as an error result that names the argument.

#### Scenario: A problem of the plan

- **WHEN** a client calls `moveStage` with `position` 9 for a pipeline of two stages
- **THEN** the result is an error result that names the argument `position`, and the record holds no new input

### Requirement: The arguments of the tools of the stages

`stage` SHALL be the name or the component ID of a stage. `type` of `addStage` SHALL be the label or the ID of a stage type. `settings` of `setStage` SHALL map the name of a setting to its value, and `null` SHALL clear the setting. `setStage` on the result stage with `width` and `height` SHALL set the size of the asset.

#### Scenario: The size of the asset

- **WHEN** a client calls `setStage` with `stage` `Result` and `settings` `{ "width": 16, "height": 16 }`
- **THEN** the size of the asset is 16 by 16, and the active picture has that size after the pipeline is settled

### Requirement: The tools of the stages change the pipeline

The tools of the stages SHALL change only the pipeline of `asset`, and one undo of the wish SHALL remove each change of them.

#### Scenario: A step and a setting

- **WHEN** a client calls `addStage` with the type `Flip`, and then `setStage` with `stage` `Flip` and `settings` `{ "axis": "vertical" }`
- **THEN** the pipeline has the stage `Flip` before the result stage, and its setting `axis` is `vertical`

#### Scenario: The result stage

- **WHEN** a client calls `removeStage` with `stage` `Result`
- **THEN** the result is an error result with `stage: The result stage cannot be removed.`, and the record holds no new input

#### Scenario: The undo of the wish

- **WHEN** a wish added a stage to a virtual pipeline, and the designer undoes the wish
- **THEN** the pipeline entity is gone, the asset has the picture from before the wish, and `readPipeline` gives a virtual pipeline

### Requirement: The tool runStage runs a stage and waits

The tool `runStage` SHALL take `asset`, `stage`, the optional `values`, and the optional `wait` (default `true`). It SHALL send the event `run` with the values. With `wait`, it SHALL give its result when the pipeline is settled or a task of the pipeline failed, with the pipeline as `readPipeline` gives it, and at the latest after the time limit of the task of the stage and 30 seconds. It SHALL refuse a stage whose task works.

#### Scenario: A run of a manual stage

- **WHEN** a client calls `runStage` for a manual stage that is out of date
- **THEN** the result holds the pipeline with `settled` `true`, the stage is not out of date, and each automatic stage after it ran

#### Scenario: A failed run

- **WHEN** the run fails with `The file is not a PNG.`
- **THEN** the result holds the pipeline, and the stage has the status `failed` with that error

### Requirement: No tool changes a stage type of Wishem

`writeScript`, `editScript`, `writeView`, `editView`, `removeComponentType`, `addField`, and `removeField` SHALL refuse a component type of a stage type of Wishem, and a script or a view with its name, with `The stage type <label> comes with Wishem and cannot be changed. Make a derived stage type.` `readScript` and `readView` SHALL give the code of a stage type of Wishem.

#### Scenario: A write of the script File

- **WHEN** a client calls `writeScript` with the target `workbench` and the name `File`
- **THEN** the result is an error result with the text of the refusal, and no file changes

#### Scenario: A read of the script Result

- **WHEN** a client calls `readScript` with the target `workbench` and the name `Result`
- **THEN** the result holds the code of the package
