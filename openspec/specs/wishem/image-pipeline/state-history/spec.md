# wishem/image-pipeline/state-history Specification

## Purpose

TBD - created by archiving change 2336-image-history. Update Purpose after archive.

## Requirements

### Requirement: The workbench keeps the earlier states of each image asset

The pipeline history SHALL keep its record in the file `.wishem/pipeline-history.json` of the workbench model folder, written in one step. For each image asset of the product, the record SHALL hold a list of states, newest first, with one state for each key and the last time that the asset had that state. A list SHALL hold at most 50 states, and a write SHALL remove the oldest.

#### Scenario: Three states

- **WHEN** the asset `hero` had the states `K1`, `K2`, and `K3`, in this order
- **THEN** the list of `hero` is `K3`, `K2`, `K1`

#### Scenario: A state that comes back

- **WHEN** the asset then has the state `K1` again
- **THEN** the list is `K1`, `K3`, `K2`, and `K1` has the new time

#### Scenario: The limit

- **WHEN** an asset with 50 states gets a new state
- **THEN** the list has 50 states, and the oldest is gone

### Requirement: What a state holds

A state SHALL hold the ID of the pipeline entity, the active picture, the pipeline component with each field but `input`, `runs`, `run`, `spent`, and `hold`, and for each stage of its list the component ID, the type, the flag, and each field but `input`, `runs`, `run`, and `spent`. The key of a state SHALL be a hash of this content.

#### Scenario: A new picture in runs

- **WHEN** a run adds a picture to `runs` and changes no output
- **THEN** the key of the state does not change

#### Scenario: A new size

- **WHEN** a person changes the size of the pipeline, and the pipeline component ran
- **THEN** the history gets a new state with the new size

### Requirement: The writer records a state when the pipeline is settled

After each applied input, the history SHALL record the state of each image asset whose pipeline is settled and whose key is not the key of its newest state. At its start, it SHALL record the state of each image asset in the same way. A read SHALL record nothing. A pipeline whose asset picture is not `pushed` of its pipeline component is not settled for the history.

#### Scenario: A run of three stages

- **WHEN** a change of a setting of the first stage makes three stages run one after the other
- **THEN** the history gets one new state, after the last run

#### Scenario: A change while no workbench ran

- **WHEN** a person saves a new picture in an asset file while no workbench runs, and starts the workbench
- **THEN** the new picture is the newest state, and the state of the last run is the second

#### Scenario: A hand edit

- **WHEN** a person saves a new picture in the asset file of a pipeline with one File stage
- **THEN** the history gets one new state, after the run of the File stage

### Requirement: A history file that is not correct

When the file is not JSON or does not have the form, the history SHALL log one warning, SHALL start with an empty record, and SHALL record the current states. A write that fails SHALL log one warning and SHALL NOT stop the workbench.

#### Scenario: A broken file

- **WHEN** the file holds `{`, and the workbench starts
- **THEN** the log has one warning, and the file then holds one state for each image asset

### Requirement: A list of the states gives back the byte index entries

`listStates` SHALL give the states of an asset, newest first, each with `current`, the changes from the state before it, and the byte entry of its active picture. For a hash with no entry in the byte index, it SHALL call `ensure` of the byte storage. A hash with no bytes SHALL give `missing` `true`.

#### Scenario: After a restart

- **WHEN** the workbench starts again, and the page reads the states of `hero`
- **THEN** each active picture whose bytes the hidden store holds has an entry, and the bytes handler serves it

#### Scenario: Missing bytes

- **WHEN** a person removed the file of an active picture from the hidden store
- **THEN** its state has `missing` `true`

### Requirement: The route of the states

The workbench process SHALL answer `GET /@wishem/pipeline-states?asset=<id>` with `200` and the result of `listStates`. It SHALL answer `400` for a missing argument, `404` for an ID that is not an image asset, `403` for a foreign origin, and `405` for a different method, each with `Cache-Control: no-store`.

#### Scenario: The states of an asset

- **WHEN** the page sends the request for `hero`, which has two states
- **THEN** the answer is `200` with two states, and the first has `current` `true`

#### Scenario: No argument

- **WHEN** a request has no `asset`
- **THEN** the answer is `400` with `{"error":"The argument asset is missing."}`

### Requirement: A restore gives back the pipeline and the picture of a state

The action `restoreState` SHALL give a plan that calls `ensure` for each hash of the state, sets `hold` of the pipeline component, writes the picture and the size of the state into the asset, makes the stage components the components of the state, and writes each field of the pipeline component and of each stage, with `hold` cleared, in one last `store/write-fields` input. After the plan, no stage SHALL be out of date, and the picture of the asset SHALL be the active picture of the state.

#### Scenario: A restore of a state with one stage less

- **WHEN** the pipeline of `hero` has the stages `File` (file `H2`) and `Flip`, and the size 8 by 8, and a caller restores a state with the one stage `File` (file `H1`), no size, and the active picture `H1`
- **THEN** the pipeline has the one stage, `file` is `H1`, the pipeline and the asset have no size, the picture of `hero` is `H1`, and the record holds no `update/send` after the first input of the restore

#### Scenario: A restored order

- **WHEN** the pipeline has the stages `Flip` and then `Snap`, and a caller restores a state with `Snap` and then `Flip`
- **THEN** `stages` of the pipeline component names `Snap` and then `Flip`, and the plan moved no component of the entity

#### Scenario: A restore of a state with one stage more

- **WHEN** a caller then restores the state with the stage `Flip`
- **THEN** the pipeline has the three stages in the order of the state, the component of `Flip` has its ID of the state, and the picture of `hero` is the flipped picture of 8 by 8 pixels

#### Scenario: The values that a restore keeps

- **WHEN** a stage had run 5 and `spent` `0.40` before the restore of a state from the time of its run 2
- **THEN** the stage has `run` 5, `spent` `0.40`, and each picture of `runs` after the restore, and no task started

#### Scenario: A restore after a restart

- **WHEN** the workbench starts again, and a caller restores the second state of `hero`
- **THEN** the store accepts each hash of the state, and the asset file of `hero` holds the picture of the state

### Requirement: The reconciler applies no rule to a pipeline with a hold

The type `Pipeline` SHALL have the state field `hold` (`boolean`). The reconciler SHALL apply no rule to a pipeline whose pipeline component has `hold` `true`. Each action but `restoreState` SHALL clear a hold of its pipeline in its first input. `readPipeline` SHALL give the problem `A restore did not end.` for a pipeline with a hold.

#### Scenario: During a restore

- **WHEN** the restore wrote the picture of the state into the asset, and did not yet send its last input
- **THEN** the reconciler sends no input for the pipeline

#### Scenario: A hold that stays

- **WHEN** a pipeline has a hold of a restore that did not end, and a caller runs `runStage` for one of its stages
- **THEN** the first input of the plan clears the hold

### Requirement: The refusals of a restore

`restoreState` SHALL refuse the current state with `This state is the state now.`, a state with missing bytes with `The bytes of this state are missing.`, and a pipeline that is not settled with `A stage works. Try again after the run.` When the hub refuses an input of the plan, `runPlan` SHALL clear the hold with one input and SHALL give the problem.

#### Scenario: A refused input

- **WHEN** the hub refuses the input that adds a component of the state
- **THEN** the hold is cleared, and the result gives the problem

### Requirement: The item Earlier states of the image tab

The list at the left of an image tab SHALL have the item `Earlier states` below the stages, with the number of the earlier states. When the item is selected, the right side SHALL show the panel `Earlier states`: one row for each state but the current one, with the active picture, the time, the changes, and the button `Restore the state of <time>`. The page SHALL read the route when the asset or its current state changes. `Restore` SHALL run the plan of `restoreState`.

#### Scenario: No earlier state

- **WHEN** the asset has only its current state
- **THEN** the panel shows `No earlier states. Each change of this image adds one.`

#### Scenario: A restore

- **WHEN** the designer presses `Restore` on a row
- **THEN** the picture of the head of the tab is the picture of the row, and the row of the state from before the restore shows in the panel

### Requirement: The states of the panel Earlier states

The panel SHALL show a spinner with `Reading states` while it reads, an error callout with `Try again` for a failed read, `Bytes missing` and a disabled `Restore` for a state with missing bytes, the loading state of `Restore` during a restore with each other `Restore` disabled, and `Not restored` with the problem for a refused restore. With no input port, each `Restore` SHALL be disabled.

#### Scenario: A failed read

- **WHEN** the route answers `500`
- **THEN** the panel shows `The earlier states could not be read.` and `Try again`
