# wishem/image-pipeline/run-rules Specification

## Purpose

This specification gives the rules of the reconciler: when a stage gets its input, when a stage runs, and when a pipeline is settled.

## Requirements

### Requirement: The input of a stage is the output of the stage before it

After each applied input, the reconciler SHALL make `input` of each enabled stage of each pipeline equal to `output` of the enabled stage before it in the list `stages`, and to `[]` for the first enabled stage. It SHALL make `input` of the pipeline component equal to `output` of the last enabled stage, and to `[]` with no enabled stage. It SHALL send one `store/write-fields` input for each pipeline that has a wrong `input`, and no input for a pipeline that agrees.

#### Scenario: A new output

- **WHEN** the result of a run writes two pictures into `output` of the first stage of a pipeline of three stages
- **THEN** the hub applies one `store/write-fields` input that sets `input` of the second stage to the two pictures

#### Scenario: The last stage feeds the pipeline component

- **WHEN** the result of a run writes one picture into `output` of the last stage of a pipeline
- **THEN** the hub applies one `store/write-fields` input that sets `input` of the pipeline component to that picture

#### Scenario: A disabled stage

- **WHEN** a person disables the second stage of three
- **THEN** the `input` of the third stage becomes the `output` of the first stage

#### Scenario: A moved stage

- **WHEN** an input writes `stages` with the second stage before the first
- **THEN** each `input` follows the new order after one `store/write-fields` input

#### Scenario: A pipeline with no stage

- **WHEN** the last stage of a pipeline is removed
- **THEN** the `input` of the pipeline component becomes `[]`, and the active picture is the blank picture after the run

#### Scenario: Nothing to do

- **WHEN** an input changes a field of an entity that has no pipeline component and no stage
- **THEN** the reconciler sends no input

### Requirement: A stage that is out of date and does not cost money runs

The reconciler SHALL send `update/send` with the event `run` to each enabled stage, and to each pipeline component, that is out of date, that has no working task, and whose stage type has no secret. The system SHALL have no automatic kind and no manual kind of a stage. The reconciler SHALL NOT send the event to a stage whose stage type has a secret.

#### Scenario: A setting of a stage

- **WHEN** a person changes the setting `file` of a `File` stage
- **THEN** the `File` stage runs, then the pipeline component gets its new input and runs, and no person sends a run

#### Scenario: A stage that costs money

- **WHEN** the input of a stage whose script has the secret `pixellab` changes
- **THEN** the stage is out of date, the reconciler sends no input for it, and no task starts

#### Scenario: A stage after a stage that costs money

- **WHEN** a person runs a stage that costs money, and its result writes a new `output`
- **THEN** each stage after it that does not cost money runs, and the pipeline component runs

#### Scenario: A changed code of a stage type

- **WHEN** a write changes the script of the stage type `Flip`, which has no secret
- **THEN** each enabled stage of the type `Flip` runs again

### Requirement: A stage that failed or was stopped waits

The reconciler SHALL keep, in its memory only, the last try of each component: the source hash and the digest of the loaded script set (`digest` of the part `update`). It SHALL NOT send the event `run` to a component while both are the same. At its start, the memory SHALL be empty. It SHALL get the hash and the digest of each run that the reconciler sends, and of each working, failed, or interrupted entry of the part `tasks` that changes after the start.

#### Scenario: A run that went to the old code

- **WHEN** a write changes the script of a stage, the reconciler sends a run before `update/reload`, and `update/reload` is then applied
- **THEN** the reconciler sends one more run, and the new code runs

#### Scenario: A load that fails

- **WHEN** a write changes the script of a stage, the reconciler sends a run, and `update/reload-failed` is then applied
- **THEN** the reconciler sends no more run

#### Scenario: A failed run

- **WHEN** the run of a stage fails, and a different input changes an entity that has no pipeline
- **THEN** the reconciler sends no new run to the failed stage

#### Scenario: A failed run and a new setting

- **WHEN** the run of a stage failed, and a person changes one of its settings
- **THEN** the stage runs again

#### Scenario: A stopped run

- **WHEN** a person stops the task of a stage that does not cost money
- **THEN** the stage is out of date, and the reconciler sends no new run until a source of the stage changes or a person runs it

#### Scenario: A script with no handler run

- **WHEN** `stages` names a component whose script has no handler `run`, and the hub refuses the run of the reconciler
- **THEN** the reconciler logs one line and sends no second run for that source hash

#### Scenario: A restart

- **WHEN** the run of a stage that does not cost money failed, and a person stops and starts the workbench
- **THEN** the reconciler sends one run to the stage, and no second run when that run fails

### Requirement: A rewind fills the memory of the last tries

After a rewind, the reconciler SHALL fill the memory of the last tries from the part `tasks` of the state after the rewind.

#### Scenario: A rewind to before a failed run

- **WHEN** a run of a stage failed, and a rewind goes to an input before that run
- **THEN** the reconciler sends the run again

#### Scenario: A rewind to an input after a failed run

- **WHEN** a run of a stage failed, a later input changed an entity that has no pipeline, a rewind goes to an input after the failed run, and a different input is then applied
- **THEN** the part `tasks` of the state after the rewind holds the failed entry at the source hash of the stage, and the reconciler sends no run to the stage

### Requirement: Each image asset gets a pipeline entity

After each applied input, and at its start, the reconciler SHALL give a pipeline entity to each image asset of the product that no pipeline belongs to. For an asset with a picture, it SHALL copy the picture into the workbench byte storage and SHALL send one `store/add-entity` input: a `File` stage, and a pipeline component whose `stages` names it, each with the picture and its source hash. For an asset with no picture, the entity SHALL have only the pipeline component, with an empty list.

#### Scenario: An imported file

- **WHEN** the designer imports `hero.png`
- **THEN** the workbench gets one pipeline entity for `hero` with the stage `File`, nothing is out of date, no task starts, and the picture of `hero` is the picture of the file

#### Scenario: An asset of addAsset

- **WHEN** a wish calls `putImage` and `addAsset` with a component of an image type
- **THEN** the new asset has a pipeline entity after the reconciler is idle

#### Scenario: A second check

- **WHEN** a different input is applied after the entity exists
- **THEN** the reconciler sends no second entity for the asset

### Requirement: A change of the size runs only the pipeline component

A change of `width`, `height`, `blank`, or `pick` of a pipeline component SHALL change its source hash, and the rule of a stage that is out of date SHALL run it. The reconciler SHALL have no other rule for the size, and SHALL NOT read the size of the component of the product.

#### Scenario: A new size

- **WHEN** an input sets `width` and `height` of the pipeline component of `hero` to 8 and 8
- **THEN** the pipeline component of `hero` runs, no stage runs, and the picture of `hero` is 8 by 8 pixels

#### Scenario: A failed run at a size

- **WHEN** the run of the pipeline component fails because the input is not a PNG file, and a different input is applied
- **THEN** the reconciler sends no new run, and `readPipeline` gives `settled` `true`

### Requirement: A picture that changed outside its pipeline

For a settled pipeline whose asset has a picture that is not `pushed` of its pipeline component, the reconciler SHALL act. When the list of the pipeline is exactly one `File` stage, it SHALL copy the picture into the workbench byte storage and SHALL set `file` of the `File` stage to it. When `file` already holds that picture, it SHALL send nothing. Else it SHALL write `pushed` into the asset again and SHALL log one line that names the file of the asset.

#### Scenario: A hand edit of a plain image

- **WHEN** a person saves a new picture in the asset file of `hero`, whose pipeline has only a `File` stage
- **THEN** `file` of the `File` stage is the new picture, and the picture of `hero` is the new picture

#### Scenario: A hand edit of an image with a step

- **WHEN** a person saves a new picture in the asset file of `ship`, whose pipeline has a `Flip` stage
- **THEN** the asset file of `ship` holds the result of the pipeline again, and the log names `ship`

### Requirement: A hand edit acts while the workbench runs

The reconciler SHALL check the rule of a picture that changed outside its pipeline after each applied input, at its start, and after each read of the product model folder that a watch started.

#### Scenario: A hand edit while the workbench runs

- **WHEN** the workbench runs, and a person saves a new picture in the asset file of `hero`, whose pipeline has only a `File` stage
- **THEN** with no restart, `file` of the `File` stage is the new picture, and the picture of `hero` is the new picture

### Requirement: The rules hold after a rewind and an undo

The reconciler SHALL check the rules after a rewind, after the undo of a wish, and at its start. It SHALL be attached one time, by the start of the workbench, with the source `reconciler`.

#### Scenario: A rewind to before a feed

- **WHEN** a rewind goes to the input of a result, before the feed of the stage after it
- **THEN** the reconciler sends the feed again

#### Scenario: A start with a hand edit

- **WHEN** a person changes `output` of a stage in `state.json` while no workbench runs, and starts the workbench
- **THEN** the `input` of the stage after it gets the new value

### Requirement: A pipeline is settled when no stage waits for a run

`readPipeline` SHALL give `settled` `true` when no stage and no pipeline component has a working task, each `input` agrees with the feed rule, and each enabled stage that is out of date costs money or has a failed or interrupted task entry for its source hash and for the `digest` of the part `update`. The same rule SHALL apply to the pipeline component. `settled` SHALL NOT tell if the rule of an asset with no pipeline, or the rule of a picture that changed outside its pipeline, has work to do.

#### Scenario: During a run

- **WHEN** the task of a stage works
- **THEN** `settled` is `false`

#### Scenario: A stage that costs money is out of date

- **WHEN** each stage that does not cost money is current, and a stage that costs money is out of date
- **THEN** `settled` is `true`

#### Scenario: A failed run

- **WHEN** the last run of a stage failed at its current source hash, with the loaded script set
- **THEN** `settled` is `true`

### Requirement: No run that costs money starts without an action of a person

No rule of the reconciler, no start of the workbench, no replay, no rewind, and no undo SHALL start a task of a stage whose script has a secret (`wishem/update/tasks`, "A script with a secret gets a task only from an action of a person").

#### Scenario: A restart with an interrupted run that costs money

- **WHEN** the task of a stage that costs money worked, and a person stops and starts the workbench
- **THEN** the entry of the task is `interrupted`, the stage is out of date, and no task starts

#### Scenario: A fault of the reconciler

- **WHEN** a port with the source `reconciler` sends `update/send` with the event `run` to a stage whose script has a secret
- **THEN** the hub refuses the input with `The script <name> uses a secret. Only an action of a person starts its task.`
