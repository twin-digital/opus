## ADDED Requirements

### Requirement: The input of a stage is the output of the stage before it

After each applied input, the reconciler SHALL make the field `input` of each enabled stage of each pipeline equal to the field `output` of the enabled stage before it, and to `[]` for the first enabled stage. It SHALL send one `store/write-fields` input for each pipeline that has a wrong `input`, and no input for a pipeline that agrees.

#### Scenario: A new output

- **WHEN** the result of a run writes two pictures into `output` of the first stage of a pipeline of three stages
- **THEN** the hub applies one `store/write-fields` input that sets `input` of the second stage to the two pictures

#### Scenario: A disabled stage

- **WHEN** a person disables the second stage of three
- **THEN** the `input` of the third stage becomes the `output` of the first stage

#### Scenario: A moved stage

- **WHEN** an input moves the second stage before the first
- **THEN** each `input` follows the new order after one `store/write-fields` input

#### Scenario: Nothing to do

- **WHEN** an input changes a field of an entity that is not a pipeline
- **THEN** the reconciler sends no input

### Requirement: An automatic stage that is out of date runs

The reconciler SHALL send `update/send` with the event `run` to each enabled stage whose stage type has `run` `automatic`, that is out of date, and that has no working task. It SHALL NOT send the event for a mark for which the last run of that stage failed. It SHALL NOT send the event to a stage whose type has `run` `manual` or `cost` `true`. For a result stage, the event SHALL have the value `size`, and the reconciler SHALL NOT send it when the last run failed at its current mark and with the value `size` of the current size.

#### Scenario: A setting of an automatic stage

- **WHEN** a person changes the setting `file` of a `File` stage
- **THEN** the `File` stage runs, then the stage after it gets its new input and runs, and no person sends a run

#### Scenario: A manual stage

- **WHEN** the input of a manual stage changes
- **THEN** the stage is out of date, and no task starts

#### Scenario: A failed run

- **WHEN** the run of an automatic stage fails, and a different input changes an entity that is not a pipeline
- **THEN** the reconciler sends no new run to the failed stage

#### Scenario: A failed run and a new setting

- **WHEN** the run of an automatic stage failed, and a person changes one of its settings
- **THEN** the stage runs again

### Requirement: Each image asset gets a pipeline entity

After each applied input, and at its start, the reconciler SHALL give a pipeline entity to each image asset of the product that no pipeline belongs to. For an asset with a picture, it SHALL copy the picture into the workbench byte storage and SHALL send one `store/add-entity` input with a `File` stage and a result stage that hold the picture and their marks, so that no stage is out of date and the picture does not change. For an asset with no picture, the entity SHALL have only the result stage.

#### Scenario: An imported file

- **WHEN** the designer imports `hero.png`
- **THEN** the workbench gets one pipeline entity for `hero` with the stages `File` and `Result`, no stage runs, and the picture of `hero` is the picture of the file

#### Scenario: An asset of addAsset

- **WHEN** a wish calls `putImage` and `addAsset` with a component of an image type
- **THEN** the new asset has a pipeline entity after the reconciler is idle

#### Scenario: A second check

- **WHEN** a different input is applied after the entity exists
- **THEN** the reconciler sends no second entity for the asset

### Requirement: The result stage runs when the size of the asset changes

The reconciler SHALL send the event `run` to an enabled result stage with no working task whose `sized` is not the size of its asset. `readPipeline` SHALL give such a result stage as out of date. The event SHALL have the value `size`. The reconciler SHALL NOT send it when the last run of the stage failed at its current mark and with the value `size` of the current size.

#### Scenario: A new size

- **WHEN** an input sets `width` and `height` of the image component of `hero` to 8 and 8
- **THEN** the result stage of `hero` runs, and the picture of `hero` is 8 by 8 pixels

#### Scenario: A failed run of the result stage

- **WHEN** the run of the result stage of `hero` fails after a new size, or a person stops it
- **THEN** the reconciler sends no other `run` until the mark or the size changes, and `readPipeline` gives the pipeline as settled

### Requirement: A picture that changed outside its pipeline

For a settled pipeline whose asset has a picture that is not `pushed` of its result stage, the reconciler SHALL act. When the pipeline is exactly a `File` stage and the result stage, it SHALL copy the picture into the workbench byte storage and SHALL set `file` of the `File` stage to it. Else it SHALL write `pushed` into the asset again and SHALL log one line that names the file of the asset. When `file` already holds the picture of the asset, the reconciler sends nothing for R7.

#### Scenario: A hand edit of a plain image

- **WHEN** a person saves a new picture in the asset file of `hero`, whose pipeline is a `File` stage and the result stage
- **THEN** `file` of the `File` stage is the new picture, and the picture of `hero` is the new picture

#### Scenario: A hand edit of an image with a step

- **WHEN** a person saves a new picture in the asset file of `ship`, whose pipeline has a `Flip` stage
- **THEN** the asset file of `ship` holds the result of the pipeline again, and the log names `ship`

### Requirement: A hand edit acts while the workbench runs

The reconciler SHALL check the rule of a picture that changed outside its pipeline after each applied input, at its start, and after each read of the product model folder that a watch started.

#### Scenario: A hand edit while the workbench runs

- **WHEN** the workbench runs, and a person saves a new picture in the asset file of `hero`, whose pipeline is a `File` stage and the result stage
- **THEN** with no restart, `file` of the `File` stage is the new picture, and the picture of `hero` is the new picture

### Requirement: The rules hold after a rewind and an undo

The reconciler SHALL check the rules after a rewind, after the undo of a wish, and at its start. It SHALL be attached one time, by the start of the workbench.

#### Scenario: A rewind to before a feed

- **WHEN** a rewind goes to the input of a result, before the feed of the stage after it
- **THEN** the reconciler sends the feed again

#### Scenario: A start with a hand edit

- **WHEN** a person changes `output` of a stage in `state.json` while no workbench runs, and starts the workbench
- **THEN** the `input` of the stage after it gets the new value

### Requirement: A pipeline is settled when no rule is open

`readPipeline` SHALL give `settled` `true` when no stage has a working task, each `input` agrees with the feed rule, and no enabled automatic stage is out of date, unless its last run failed at its mark (for a result stage: at its mark and at the current size).

#### Scenario: During a run

- **WHEN** the task of a stage works
- **THEN** `settled` is `false`
