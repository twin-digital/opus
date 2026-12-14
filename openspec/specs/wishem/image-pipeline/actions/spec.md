# wishem/image-pipeline/actions Specification

## Purpose

This specification gives the action functions of the image pipeline. The page and the agent use the same functions.

## Requirements

### Requirement: An action gives a plan and sends nothing

Each action of `@thrashplay/wishem-image-pipeline` SHALL be a function of the state and its arguments that gives a plan: the hashes that the workbench byte storage needs from the product, and the inputs in order, or a problem. An action SHALL send no input. `runPlan` SHALL copy the bytes with the host, then SHALL send the inputs in order, and SHALL stop at the first input that the hub refuses. The page and the agent SHALL use the same actions.

#### Scenario: A refusal

- **WHEN** an action gets the ID of an asset that is not an image asset
- **THEN** the plan is `{ ok: false, problem: "The asset has no picture." }`

#### Scenario: A copy that fails

- **WHEN** the host cannot copy the bytes of a plan
- **THEN** `runPlan` sends no input and gives the problem

### Requirement: newImageAsset makes an asset and its pipeline

`newImageAsset` SHALL give the inputs that add an asset with one component of the first image type to the product, and an entity to the workbench. With the source `empty`, the entity SHALL have only a pipeline component with an empty list `stages`. With the source `file`, it SHALL also have a `File` stage with the hash as `file`, which `stages` names. The `target` of the pipeline component SHALL name the component of the new asset. With a name, the plan SHALL end with `product/set-asset-name`.

#### Scenario: An empty image asset

- **WHEN** a caller runs the plan of `newImageAsset` with the source `empty`
- **THEN** the product has a new asset, the workbench has a new pipeline with no stage, and after the pipeline is settled the picture of the asset is the magenta picture of 32 by 32 pixels

#### Scenario: A name on a new project

- **WHEN** `newImageAsset` gets the name `hero`, and the product has only the types Image and Position
- **THEN** the plan applies, and the asset has the name `hero`

#### Scenario: No image type

- **WHEN** no definition of the product is an image type
- **THEN** the plan is the problem `The product has no image type: a component type with the fields bytes, width, and height.`

#### Scenario: An image asset from a file

- **WHEN** a caller runs the plan with the source `file` and the hash `H1`, a picture of 16 by 16 pixels
- **THEN** after the pipeline is settled the picture of the new asset is 16 by 16 pixels and equal to `H1`

### Requirement: setResult writes the settings of the pipeline component

`setResult` SHALL write `width`, `height`, `blank`, and `pick` of the pipeline component of the asset in one `store/write-fields` input: each argument that the caller gives, and a clear for a value `null`. It SHALL send no input of the product.

#### Scenario: A size

- **WHEN** a caller runs the plan of `setResult` with `width` 8 and `height` 8 for `hero`
- **THEN** the record holds one `store/write-fields` input and no `product/` input of the plan, the pipeline component of `hero` has `width` 8 and `height` 8, it runs one time, and the picture and the image component of `hero` are 8 by 8

#### Scenario: A cleared size

- **WHEN** a caller gives `width` `null` and `height` `null`
- **THEN** the pipeline component has no size, and after the run the picture has the size of its input

#### Scenario: A pick

- **WHEN** the pipeline component has three inputs, and a caller gives `pick` with the hash of the third
- **THEN** after the pipeline is settled the picture of the asset is the third input

### Requirement: The refusals of setResult

`setResult` SHALL refuse a size with one value of two, and a size value that is not an integer from 1 to 1024, with `The size is not from 1 to 1024 pixels.` It SHALL refuse a `blank` that is not of the form `#rrggbb` with `The color of the blank picture is not of the form #rrggbb.` It SHALL refuse a `pick` that is not the hash of a picture of the input of the pipeline component with `The picture <pick> is not an input of the result.`

#### Scenario: One value

- **WHEN** a caller gives `width` 8 and no `height`, and the pipeline has no size
- **THEN** the plan is the problem of the size

#### Scenario: A color that is not valid

- **WHEN** a caller gives `blank` `green`
- **THEN** the plan is the problem of the color

### Requirement: addStage adds a stage to the list

`addStage` SHALL add one component of the stage type to the entity of the pipeline component, and SHALL write `stages` with the ID of the new component at `position`, or at the end. The new stage SHALL get a name that is unique in the pipeline: the label of the type, then the label and ` 2`, ` 3`, and so on.

#### Scenario: A step at the end

- **WHEN** a caller runs `addStage` with the type `Flip` on a pipeline with a `File` stage
- **THEN** the stages are `File` and `Flip`, the stage `Flip` is out of date, and the reconciler runs it

#### Scenario: A step at a position

- **WHEN** a caller runs `addStage` with the type `Flip` and `position` 0 on a pipeline with a `File` stage
- **THEN** the stages are `Flip` and `File`

### Requirement: The actions remove, move, and set a stage

`removeStage` SHALL write `stages` with no item of the stage, and SHALL then remove the component. `moveStage` SHALL be one write of `stages`, and SHALL move no component of the entity. `setStage` SHALL set the flag, the name, and the settings in one `store/write-fields` input and at most one flag input. No action SHALL have a rule for a last stage: each stage SHALL be able to be removed, moved, and turned off.

#### Scenario: A removed step

- **WHEN** a caller runs `removeStage` for `Flip`
- **THEN** `stages` does not name the component of `Flip`, the component is gone, and the pipeline component gets the output of `File` again

#### Scenario: The only stage is removed

- **WHEN** a caller runs `removeStage` for the one stage of a pipeline
- **THEN** the plan applies, and after the pipeline is settled the active picture is the blank picture

#### Scenario: A moved step

- **WHEN** a caller runs `moveStage` for `Flip` with `position` 0 on a pipeline with `File` and `Flip`
- **THEN** the plan has one `store/write-fields` input, and the stages are `Flip` and `File`

### Requirement: The actions that run a stage and select its output

`runStage` SHALL send the event `run` with the values, and `stopStage` SHALL send `tasks/stop`. With no `stage`, the two actions SHALL act on the pipeline component. `selectOutput` SHALL write the named pictures of `runs` into `output`, in the order of `runs`. `runStage` SHALL refuse a component whose task works, and `selectOutput` SHALL refuse a picture that `runs` does not hold.

#### Scenario: A run of a working stage

- **WHEN** the task of a stage works, and a caller runs `runStage` for it
- **THEN** the plan is the problem `The stage <name> works.`

#### Scenario: A run of the result

- **WHEN** the last run of the pipeline component failed, and a caller runs `runStage` with no `stage`
- **THEN** the plan has one `update/send` input with the event `run` for the pipeline component

#### Scenario: A selected output

- **WHEN** the `runs` of a stage hold four pictures, and a caller runs `selectOutput` with `Generate 1.2` and `Generate 1.4`
- **THEN** `output` holds these two pictures, `made` does not change, and the stage after it gets the two pictures

### Requirement: keepOutput writes the source hash with no run

`keepOutput` SHALL give one `store/write-fields` input that writes the source hash of the stage into its field `made`. It SHALL send no event, and SHALL change no other field. It SHALL refuse a stage that is not out of date with `The stage <name> is not out of date.`, a stage with an empty `output` with `The stage <name> has no output.`, and a stage whose task works with `The stage <name> works.`

#### Scenario: A changed code of a stage type that costs money

- **WHEN** a stage that costs money has two pictures in `output`, the code of its stage type changes, and a caller runs the plan of `keepOutput` for it
- **THEN** the record holds one `store/write-fields` input and no `update/send` input of the plan, `readPipeline` gives `outOfDate` `false` for the stage, `output` and `runs` hold the same pictures, and no task of the stage starts

#### Scenario: A changed setting

- **WHEN** a setting of a stage that costs money changed after its last run, and a caller runs the plan of `keepOutput`
- **THEN** the stage is not out of date, and the stage after it keeps its input

#### Scenario: A stage that is not out of date

- **WHEN** a caller runs `keepOutput` for a stage whose `made` is its source hash
- **THEN** the plan is the problem `The stage <name> is not out of date.`

#### Scenario: A stage with no output

- **WHEN** a caller runs `keepOutput` for a new stage that has no picture in `output`
- **THEN** the plan is the problem `The stage <name> has no output.`

### Requirement: The refusals of the actions of the stages

The actions SHALL refuse a position that is not from 0 to the number of the stages, a type that is not a stage type, the type `Pipeline`, a name that a different stage has, the name `Result`, an empty name (a name that holds only white space is empty), and a setting that is not a setting of the type. A standard field and a field of state SHALL NOT be a setting.

#### Scenario: A position that is not valid

- **WHEN** a caller runs `moveStage` with `position` 9 for a pipeline of two stages
- **THEN** the plan is the problem `The position is not from 0 to 1.`

#### Scenario: A pipeline as a stage

- **WHEN** a caller runs `addStage` with the type `Pipeline`
- **THEN** the plan is the problem `Pipeline is not a stage type.`

#### Scenario: A type with no key stage

- **WHEN** a caller runs `addStage` with a type whose script sidecar has no key `stage`
- **THEN** the plan is the problem `"<type ID>" is not a stage type.`

#### Scenario: The name Result

- **WHEN** a caller runs `setStage` with the name `Result`
- **THEN** the plan is the problem `The name Result is the name of the result of the pipeline.`

#### Scenario: An empty name

- **WHEN** a caller runs `setStage` with the name `''` or `'   '`
- **THEN** the plan is the problem `The name of a stage is empty.`

#### Scenario: A setting that the type does not have

- **WHEN** a caller runs `setStage` with the setting `colour` on a `File` stage
- **THEN** the plan is the problem `The stage type File has no setting "colour".`

### Requirement: Two stages of one type have different names

A second stage of a type SHALL get a name that no stage of the pipeline has.

#### Scenario: Two stages of one type

- **WHEN** a caller adds the stage type `Flip` two times
- **THEN** the stages have the names `Flip` and `Flip 2`
