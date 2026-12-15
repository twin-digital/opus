## ADDED Requirements

### Requirement: The tools of the earlier states

The tool `listPipelineStates` SHALL take `asset` and SHALL give the result of `listStates`, with no input. The tool `restorePipelineState` SHALL take `asset` and `state` (a key of the list) and SHALL run the plan of `restoreState` with the source of the wish. A refusal of the plan, and a key that the list does not hold, SHALL be an error result that names the argument `state`, with no input.

#### Scenario: A restore by the agent

- **WHEN** a client calls `listPipelineStates` for `hero` and then `restorePipelineState` with the key of the second state
- **THEN** the picture of `hero` is the active picture of that state, and each input has the source of the wish

#### Scenario: The undo of the wish

- **WHEN** the designer undoes the wish
- **THEN** the pipeline and the picture of `hero` are those from before the wish

#### Scenario: A key that is not in the list

- **WHEN** a client calls `restorePipelineState` with a key that the list does not hold
- **THEN** the result is an error result with `state: This key is not a state of the asset. Call listPipelineStates.`

### Requirement: The tools of the results

The tools `removePictures` and `promotePicture` SHALL take the arguments of the actions of the same names and SHALL run their plans with the source of the wish. The tool `collectGarbage` SHALL take the optional `asset` and `confirm`. With no `confirm`, it SHALL give the count and the labels of the plan and SHALL send no input. With `confirm` `true`, it SHALL run the plan of `collectGarbage`.

#### Scenario: A dry run

- **WHEN** a client calls `collectGarbage` for an asset with 23 pictures that nothing needs
- **THEN** the result holds `count` 23 and `removed` `false`, and the record holds no new input

#### Scenario: A confirmed collect

- **WHEN** the client calls the tool again with `confirm` `true`
- **THEN** the result holds `removed` `true`, and the pictures are gone

#### Scenario: A picked picture

- **WHEN** a client calls `removePictures` for a picked picture with no `force`
- **THEN** the result is an error result that names `pictures.0`
