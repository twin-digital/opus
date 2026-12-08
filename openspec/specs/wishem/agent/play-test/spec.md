# wishem/agent/play-test Specification

## Purpose

Defines the tool `playTest` of the agent: a run of the product in a new product construct with no clock, with steps that the agent sends as inputs, and a result with the live values and the faults of the scripts.

## Requirements

### Requirement: playTest runs the steps in a new product construct

`playTest` SHALL start a new product construct with the ID `play-test-<n>` (`n` counts from 1 for each tool server), from the authored product model and the byte index of the product of the workbench. The construct SHALL have its own hub, no clock, and the product scripts. The input port of the steps SHALL have the wish ID of the session. The record of the construct SHALL hold `update/start` and then one input for each `set`, each `send`, and each tick.

#### Scenario: The record of a play-test

- **WHEN** a session of the wish `wish-1` calls `playTest` with the sample product and the steps `set`, `send`, and `advance` with `ticks` `2`
- **THEN** the record of the construct holds `update/start`, then `store/set-field`, `update/send`, and two `time/advance`, each from the source `wish-1`

#### Scenario: No tick comes from a clock

- **WHEN** `playTest` runs the steps of one `advance` with `ticks` `3`, and the run takes more than 1 second
- **THEN** the part `time` of the construct has `ticks` `3`

#### Scenario: The authored state

- **WHEN** the authored `count` of the sample product is `5`, the construct `play` runs with the count `40`, and the agent calls `playTest` with one `advance` with `ticks` `1`
- **THEN** the value of `count` at the start is `5`, and after the `advance` it is `6`

### Requirement: A step is set, send, or advance

A step SHALL be one of `{ set: { component, field, value } }`, which sends `store/set-field` to the store of the construct, `{ send: { component, name, values? } }`, which sends `update/send` with the custom event `name` and, only when the step has the key `values`, those values, and `{ advance: { ticks } }`, which sends `ticks` inputs `time/advance`, each with the step length of the part `time` (`stepMs`, default 50). `playTest` SHALL NOT check `values` itself: the update subsystem checks them as for each other `update/send`, and values that are not correct give a refused step.

#### Scenario: A send with values

- **WHEN** the handler `move` of `Count` adds `context.event.values.by` to `count`, `count` is `0`, and the steps send `move` with the values `{ by: 5 }` and advance 1 tick
- **THEN** `count` is `5` after the `advance`

#### Scenario: A send with no values

- **WHEN** a step sends `move` with no `values`
- **THEN** the payload of the recorded `update/send` has no key `values`, and `context.event.values` is an empty object

#### Scenario: Values that are not correct

- **WHEN** a step sends `move` with the values `{ position: { x: 1 } }`
- **THEN** `stopped` has the reason `refused` and the problem `The value "position" of the event is not a number, a text, or a boolean.` with the path `['payload', 'values', 'position']`, and the record has no `update/send`

#### Scenario: An advance of 3 ticks

- **WHEN** the agent calls `playTest` with the sample product, the steps `[{ advance: { ticks: 3 } }]`, and the component of `Count` to read
- **THEN** the value of `count` after the `advance` is the value at the start plus 3, and the part `time` has `ticks` `3` and `now` `150`

#### Scenario: A swing of a sword

- **WHEN** the fixture has a hero with a sword at `x` `0` and a creature at `x` `5`, and the steps set the `x` of the hero to `4`, send `swing` to the sword, and advance 1 tick
- **THEN** the creature has `defeated` equal to `true` after the `advance`

#### Scenario: A swing from too far

- **WHEN** the same steps leave the `x` of the hero at `0`
- **THEN** the creature has `defeated` equal to `false` after the `advance`

### Requirement: The result gives the values of the listed components

The argument `read` SHALL list component IDs of entities of the product. The result SHALL give `start`, the values after `update/start`, and for each step its number, its kind, and `ok`. An `advance` SHALL also give `time` (`ticks`, `now`) and `values`. A value item SHALL have the form of a component of `query`: `id`, `entity`, `type`, `typeLabel`, `enabled`, and `fields` with `id`, `label`, and `value`.

#### Scenario: The values of two components

- **WHEN** the agent reads the components of `Count` and of `Color` of the sample product, with one `advance` with `ticks` `1`
- **THEN** `start` and the `values` of the step each hold two items in the order of `read`, with the field labels `count` and `color`

#### Scenario: The values after a set

- **WHEN** the steps are a `set` of `count` to `5` and an `advance` with `ticks` `1`
- **THEN** the step of the `set` has no `values`, and `count` after the `advance` is `6`

### Requirement: The result gives each fault, and the play-test continues

When the part `update` of the construct gets a fault, the result SHALL add it to `faults` with the step number (`0` for the start), the script, the event, the entity, the component, and the message. The play-test SHALL then send `update/resume` from the wish ID and continue with the next tick or step. When the resume sends a held event again and its handler throws again, each throw is a new fault of the same step. After 20 faults, the play-test SHALL stop with the reason `faults`.

#### Scenario: A handler that throws at each tick

- **WHEN** the handler of `time/advance` of `Count` throws `Error('boom')`, and the steps are one `advance` with `ticks` `2`
- **THEN** `faults` holds two items with the step `1`, the script `Count`, the event `time/advance`, and the message `boom`, and `count` after the step is the value at the start

### Requirement: A refused step stops the play-test

When the hub refuses the input of a step, the play-test SHALL send no other input. The result SHALL have `stopped` with the step number, the reason `refused`, and the problems of the hub. The values after the last accepted `advance` SHALL stay in the result.

#### Scenario: A custom event that the script does not have

- **WHEN** the steps are an `advance` with `ticks` `1`, a `send` of the name `fly` to the component of `Count`, and an `advance` with `ticks` `1`
- **THEN** the result has the values of step 1, `stopped` names step 2, the reason `refused`, and the problem `The script Count has no handler "fly".`, and the record has no input after the refused one

### Requirement: Two runs of the same steps give the same result

Two calls of `playTest` with the same authored state, the same code, the same steps, and the same `read` SHALL give the same `start`, `values`, `time`, and `faults`, also when a script uses `random()`.

#### Scenario: A creature with random values

- **WHEN** the agent calls `playTest` two times with the fixture, whose creature sets `mood` from `random()` at each tick, and the same steps of 5 ticks
- **THEN** the two results are equal except `construct`, and `mood` has more than one value over the ticks

### Requirement: A play-test changes no file and no other construct

A play-test SHALL write no file of the product model folder, of the product scripts folder, or of the hidden byte store, and SHALL send no input to the workbench construct or to the construct `play`.

#### Scenario: The files and play

- **WHEN** `play` runs paused with the count `7`, and the agent calls `playTest` with 10 ticks
- **THEN** each file of the product folders has the same bytes as before, the record of `play` has no new input, its count is `7`, and the record of the workbench has no new input

### Requirement: A play-test runs no task

A play-test SHALL run no task: its construct SHALL have no task runner and SHALL start no task process. A task handler that a step or `update/start` triggers SHALL get its mark in the part `tasks` with the status `working`, and nothing SHALL run it. The result SHALL give each mark that the run made in `tasks` (`step`, `component`, `script`, `event`; step `0` for `update/start`). `tasks` SHALL be empty when no step triggers a task.

#### Scenario: A task that fetches

- **WHEN** the fixture has a component whose `ping` handler is a task that fetches from the fake image service, and the steps send `ping` and advance 2 ticks
- **THEN** the result has one item in `tasks` with the step 1, the fake image service logs no request, no file is added under `.wishem/blobs/`, and the record holds no `tasks/result`

### Requirement: playTest checks its arguments before a launch

`playTest` SHALL give an error and start no construct when: the workbench has no product, or the tool server has no launcher (`This workbench cannot run a play-test.`); a component of `read` is not a component of an entity of the authored product; there are more than 200 steps, more than 20 components in `read`, an `advance` with `ticks` not an integer from 1 to 1000, or more than 10000 ticks in all; or a play-test of the tool server runs (`A play-test runs. Call playTest again after it ends.`).

#### Scenario: An unknown component to read

- **WHEN** `read` holds `c_00000000-0000-4000-8000-000000000000`
- **THEN** the result is an error that names that ID, and no process starts

#### Scenario: Two calls at the same time

- **WHEN** a play-test runs and a second call of `playTest` comes
- **THEN** the second call gives the error `A play-test runs. Call playTest again after it ends.`

### Requirement: A play-test runs the code of the state

Before the launch, `playTest` SHALL wait until each script file of the code part of the product has the same text in the product scripts folder, and the folder has no other script file. When they do not agree within 5 seconds, it SHALL give the error `The script files of the product are not written yet. Call playTest again.` and start no construct.

#### Scenario: A play-test right after a write

- **WHEN** `writeScript` changes `Count` to add 10 at each tick, the file is written 1 second later, and the agent calls `playTest` with one `advance` at once
- **THEN** the call waits for the file, and `count` grows by 10

### Requirement: The play-test construct ends with the call

`playTest` SHALL close its construct before it gives its result, also after an error. A close of the session or of the tool server SHALL close a construct that runs. When the run takes more than 60 seconds, the play-test SHALL stop with the reason `limit`. When the process of the construct ends, the play-test SHALL stop with the reason `ended` and the message of the end.

#### Scenario: The process is gone after the call

- **WHEN** a call of `playTest` gives its result
- **THEN** the process of the construct `play-test-<n>` has ended

#### Scenario: The time limit

- **WHEN** the limit of a test is 200 milliseconds and a step does not end in that time
- **THEN** the result has `stopped` with the reason `limit`, and the construct is closed
