## ADDED Requirements

### Requirement: An action gives a plan and sends nothing

Each action of `@thrashplay/wishem-image-pipeline` SHALL be a function of the state and its arguments that gives a plan: the hashes that the workbench byte storage needs from the product, and the inputs in order, or a problem. An action SHALL send no input. `runPlan` SHALL copy the bytes with the host, then SHALL send the inputs in order, and SHALL stop at the first input that the hub refuses. The page and the agent SHALL use the same actions.

#### Scenario: A refusal

- **WHEN** an action gets the ID of an asset that has no picture
- **THEN** the plan is `{ ok: false, problem: "The asset has no picture." }`

#### Scenario: A copy that fails

- **WHEN** the host cannot copy the bytes of a plan
- **THEN** `runPlan` sends no input and gives the problem

### Requirement: newImageAsset makes an asset and its pipeline

`newImageAsset` SHALL give the inputs that add an asset to the product, with one component of the import type for `image/png`, and an entity to the workbench. With the source `empty`, the entity SHALL have only the result stage. With the source `file`, it SHALL have a `File` stage with the hash as `file`, and the result stage. The `target` of the result stage SHALL name the component of the new asset.

#### Scenario: An empty image asset

- **WHEN** a caller runs the plan of `newImageAsset` with the source `empty`
- **THEN** the product has a new asset, the workbench has a new pipeline with one stage, and after the pipeline is settled the picture of the asset is the magenta picture of 32 by 32 pixels

#### Scenario: No image type

- **WHEN** no definition of the product has a `bytes` field that accepts `image/png` (the rule of `wishem/workbench/import`, "The type of an imported asset")
- **THEN** the plan is the problem `The product has no component type for images.`

#### Scenario: An image asset from a file

- **WHEN** a caller runs the plan with the source `file` and the hash `H1`, a picture of 16 by 16 pixels
- **THEN** after the pipeline is settled the picture of the new asset is 16 by 16 pixels and equal to `H1`

### Requirement: An action on a virtual pipeline makes the entity first

Each action that changes a pipeline SHALL, for a virtual pipeline, put the inputs of `materialize` first: one entity with a `File` stage and a result stage that hold the current picture and their marks, and the copy of the picture into the workbench byte storage. After these inputs, no stage SHALL be out of date, and the picture of the asset SHALL be the same.

#### Scenario: The first change

- **WHEN** a caller runs `setStage` with `width` 8 and `height` 8 on the virtual pipeline of `hero`
- **THEN** the workbench has one new entity for `hero`, the `File` stage did not run, and the result stage ran one time

### Requirement: The actions of the stages

`addStage` SHALL add one component of the stage type before the result stage, or at `position`, with a name that is unique in the pipeline: the label of the type, then the label and ` 2`, ` 3`, and so on. `removeStage` SHALL remove the component, and `moveStage` SHALL move it. `setStage` SHALL set the flag, the name, and the settings in one `store/write-fields` input and at most one flag input.

#### Scenario: A step before the result stage

- **WHEN** a caller runs `addStage` with the type `Flip` on a pipeline with a `File` stage and the result stage
- **THEN** the stages are `File`, `Flip`, and `Result`, the stage `Flip` is out of date, and the reconciler runs it

#### Scenario: A removed step

- **WHEN** a caller runs `removeStage` for `Flip`
- **THEN** the result stage gets the output of `File` again

### Requirement: The actions that run a stage and select its output

`runStage` SHALL send the event `run` with the values. `stopStage` SHALL send `tasks/stop`. `selectOutput` SHALL write the named pictures of `runs` into `output`, in the order of `runs`. `runStage` SHALL refuse a working stage, and `selectOutput` SHALL refuse a picture that `runs` does not hold.

#### Scenario: A run of a working stage

- **WHEN** the task of a stage works, and a caller runs `runStage` for it
- **THEN** the plan is the problem `The stage <name> works.`

#### Scenario: A selected output

- **WHEN** the `runs` of a stage hold four pictures, and a caller runs `selectOutput` with `Generate 1.2` and `Generate 1.4`
- **THEN** `output` holds these two pictures, `made` does not change, and the stage after it gets the two pictures

### Requirement: The refusals of the actions of the stages

The actions SHALL refuse a removal, a move, and a disable of the result stage, with `The result stage cannot be removed.`, `The result stage is always the last stage.`, and `The result stage cannot be turned off.` They SHALL refuse a position after the result stage, a type that is not a stage type, a name that a different stage has, and a setting that is not a setting of the type.

#### Scenario: The result stage stays

- **WHEN** a caller runs `removeStage` for the result stage
- **THEN** the plan is the problem `The result stage cannot be removed.`

#### Scenario: A setting that the type does not have

- **WHEN** a caller runs `setStage` with the setting `colour` on a `File` stage
- **THEN** the plan is the problem `The stage type File has no setting "colour".`

### Requirement: Two stages of one type have different names

A second stage of a type SHALL get a name that no stage of the pipeline has.

#### Scenario: Two stages of one type

- **WHEN** a caller adds the stage type `Flip` two times
- **THEN** the stages have the names `Flip` and `Flip 2`

### Requirement: The actions for a picture that changed outside the pipeline

`useResult` SHALL send the event `run` to the result stage. `useAssetPicture` SHALL set `file` of the first stage to the picture of the asset when the first stage is a `File` stage, and SHALL else add a `File` stage with that picture as the first stage.

#### Scenario: Use the result

- **WHEN** the pipeline of `ship` has `mismatch` `true`, and a caller runs `useResult`
- **THEN** the picture of `ship` is the output of the result stage again, and `mismatch` is `false`
