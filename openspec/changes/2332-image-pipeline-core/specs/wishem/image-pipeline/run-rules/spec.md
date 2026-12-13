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

The reconciler SHALL send `update/send` with the event `run` to each enabled stage whose stage type has `run` `automatic`, that is out of date, and that has no working task. It SHALL NOT send the event for a mark for which the last run of that stage failed. It SHALL NOT send the event to a stage whose type has `run` `manual` or `cost` `true`.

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

### Requirement: The rules hold after a rewind and an undo

The reconciler SHALL check the rules after a rewind, after the undo of a wish, and at its start. It SHALL be attached one time, by the start of the workbench.

#### Scenario: A rewind to before a feed

- **WHEN** a rewind goes to the input of a result, before the feed of the stage after it
- **THEN** the reconciler sends the feed again

#### Scenario: A start with a hand edit

- **WHEN** a person changes `output` of a stage in `state.json` while no workbench runs, and starts the workbench
- **THEN** the `input` of the stage after it gets the new value

### Requirement: A pipeline is settled when no rule is open

`readPipeline` SHALL give `settled` `true` when no stage has a working task, each `input` agrees with the feed rule, and no enabled automatic stage is out of date with a mark that did not fail.

#### Scenario: During a run

- **WHEN** the task of a stage works
- **THEN** `settled` is `false`
