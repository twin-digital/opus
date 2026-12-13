## ADDED Requirements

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

A state of an asset with a pipeline entity SHALL hold the ID of the entity, the active picture, and for each stage the component ID, the type, the flag, and each field but `input`, `runs`, `run`, and `spent`. A state of an asset with no pipeline entity SHALL hold only the active picture. The key of a state SHALL be the mark of this content.

#### Scenario: A new picture in runs

- **WHEN** a run adds a picture to `runs` and changes no output
- **THEN** the key of the state does not change

#### Scenario: An image that is only a file

- **WHEN** a person saves a new picture in the asset file of an asset with no pipeline entity
- **THEN** the history gets a state with only the new active picture

### Requirement: The writer records a state when the pipeline is settled

After each applied input, the history SHALL record the state of each image asset whose pipeline is settled and whose key is not the key of its newest state. At its start, it SHALL record the state of each image asset in the same way. A read SHALL record nothing.

#### Scenario: A run of three stages

- **WHEN** a change of a setting of the first stage makes three stages run one after the other
- **THEN** the history gets one new state, after the last run

#### Scenario: A change while no workbench ran

- **WHEN** a person saves a new picture in an asset file while no workbench runs, and starts the workbench
- **THEN** the new picture is the newest state, and the state of the last run is the second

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

The action `restoreState` SHALL give a plan that calls `ensure` for each hash of the state, removes the pipeline entity of the asset, adds the entity of the state, and sets the picture of the asset to the active picture of the state. Each component SHALL keep `runs`, `run`, and `spent` of the current component with its ID. After the plan, no stage SHALL be out of date, no stage SHALL run, and the pipeline SHALL have no mismatch.

#### Scenario: A restore of a state with one stage less

- **WHEN** the pipeline of `hero` has the stages `File` (file `H2`), `Flip`, and `Result` (size 8 by 8), and a caller restores a state with `File` (file `H1`) and `Result` (no size) and the active picture `H1`
- **THEN** the pipeline has the two stages, `file` is `H1`, the result stage has no size, the picture of `hero` is `H1`, and the record holds no `update/send` after the restore

#### Scenario: A restore to an image that is only a file

- **WHEN** a caller restores a state with no entity
- **THEN** the workbench has no pipeline entity for the asset, and `readPipeline` gives a virtual pipeline with the picture of the state

#### Scenario: A restore after a restart

- **WHEN** the workbench starts again, and a caller restores the second state of `hero`
- **THEN** the store accepts each hash of the state, and the asset file of `hero` holds the picture of the state

### Requirement: The refusals of a restore

`restoreState` SHALL refuse the current state with `This state is the state now.`, a state with missing bytes with `The bytes of this state are missing.`, and a pipeline that is not settled with `A stage works. Try again after the run.` When the hub refuses the entity of the state, the plan SHALL add the entity from before the restore.

#### Scenario: A refused entity

- **WHEN** the hub refuses the `store/add-entity` input of the state
- **THEN** the pipeline has its stages from before the restore, and the result gives the problem

### Requirement: The section Earlier states of the asset view

The asset view SHALL show the section `Earlier states` below the panel of the stage: one row for each state but the current one, with the active picture, the time, the changes, and the button `Restore the state of <time>`. It SHALL read the route when the asset or its current state changes. `Restore` SHALL run the plan of `restoreState`.

#### Scenario: No earlier state

- **WHEN** the asset has only its current state
- **THEN** the section shows `No earlier states. Each change of this image adds one.`

#### Scenario: A restore

- **WHEN** the designer presses `Restore` on a row
- **THEN** the picture of the header is the picture of the row, and the row of the state from before the restore shows in the section

### Requirement: The states of the section Earlier states

The section SHALL show a spinner with `Reading states` while it reads, an error callout with `Try again` for a failed read, `Bytes missing` and a disabled `Restore` for a state with missing bytes, the loading state of `Restore` during a restore with each other `Restore` disabled, and `Not restored` with the problem for a refused restore. With no input port, each `Restore` SHALL be disabled.

#### Scenario: A failed read

- **WHEN** the route answers `500`
- **THEN** the section shows `The earlier states could not be read.` and `Try again`
