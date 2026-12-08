# wishem/agent/read-game Specification

## Purpose

Defines the tool `readGame` of the agent: a read of the live state of the product construct `play`, the game that the designer plays, with its time, the values of listed components, its held fault, and its waiting scripts.

## Requirements

### Requirement: readGame reads the construct play

`readGame` SHALL read the current state of the product construct `play` of the workbench. It SHALL take the argument `read`, a list of at most 20 component IDs, and no argument `target`. It SHALL give `construct` `"play"`, `time`, `values`, `fault`, and `waiting`. The tool SHALL have the annotation `readOnlyHint` `true`.

#### Scenario: The live count and the authored count

- **WHEN** the authored `count` of the sample product is `5`, `play` started paused and got 35 ticks, and the agent calls `readGame` with the component of `Count` and then `query` with the target `product`
- **THEN** `readGame` gives `time` with `ticks` `35`, `now` `1750`, and `running` `false`, and one value item with the `count` `40`, and `query` gives the `count` `5`

#### Scenario: More than 20 components

- **WHEN** the agent calls `readGame` with 21 component IDs
- **THEN** the call gives an error for the argument `read`, and reads nothing

### Requirement: The values have the form of playTest

`values` SHALL hold one item for each ID of `read`, in the order of `read`, with `id`, `entity`, `type`, `typeLabel`, `enabled`, and `fields` (each with `id`, `label`, and `value`), as a value item of `playTest`. The items SHALL come from the store of `play`, not from the authored product.

#### Scenario: An empty list

- **WHEN** the agent calls `readGame` with `read` `[]` while `play` runs
- **THEN** the result has `values` `[]`, and `time`, `fault`, and `waiting`

### Requirement: One result is one state of play

`time`, `values`, `fault`, and `waiting` of one result SHALL come from one state of `play`, also while `play` runs.

#### Scenario: A read while play runs

- **WHEN** `play` runs with the clock and the sample `Count` script from the authored `count` `5`, and the agent calls `readGame` 10 times with the component of `Count`
- **THEN** in each result `running` is `true` and the `count` equals `5` plus `ticks`

### Requirement: The result gives the held fault

`fault` SHALL be the held fault of the part `update` of `play`, with `script`, `event`, `entity`, `component`, and `message`, or `null` when no fault is held.

#### Scenario: A script that throws

- **WHEN** the `time/advance` handler of `Count` throws `count is 6` when the count is `6`, `play` started paused from the authored `count` `5`, and got 2 ticks
- **THEN** `readGame` gives `fault` with the script `Count`, the event `time/advance`, the entity and the component of the sample counter, and the message `count is 6`

#### Scenario: No fault

- **WHEN** `play` runs the sample `Count` script with no fault
- **THEN** `readGame` gives `fault` `null`

### Requirement: The result gives the waiting scripts

`waiting` SHALL be the list `waiting` of the part `update` of `play`: one item for each script that waits, with `script`, `componentType`, and `missing` (`prop` and `field`), or `[]` when no script waits.

#### Scenario: A script that waits for a field

- **WHEN** the prop map of `Count` also maps the prop `step` to a field that the model copy does not have, `play` started paused from the authored `count` `5`, got 3 ticks, and the agent calls `readGame` with the component of `Count`
- **THEN** `readGame` gives `waiting` with one item that has the script `Count`, the component type of the sample counter, and `step` with that field in `missing`, `fault` `null`, `ticks` `3`, and the `count` `5`

### Requirement: readGame sends no input

A call of `readGame` SHALL send no input to `play` and no input to the workbench construct, and SHALL not change `running` of `play`.

#### Scenario: Two reads of a paused game

- **WHEN** `play` is paused and the agent calls `readGame` two times
- **THEN** the record of the workbench construct and the record of `play` have no new input, the two results are equal, and `running` stays `false`

### Requirement: readGame gives an error when play does not run

When the workbench has no product, or the tool server has no reader of `play`, `readGame` SHALL give the error `This workbench cannot read the game.` When `play` does not run, or failed with no message, the error SHALL be `The game does not run. <ask>`. When `play` failed with a message, the error SHALL be `The game stopped with the error: <message>. <ask>`, with no end period in `<message>`. `<ask>` is `Ask the designer to press Run, and then call readGame again.` It SHALL start no construct.

#### Scenario: Play is stopped

- **WHEN** the workbench has the sample product and `play` has the status `stopped`, and the agent calls `readGame`
- **THEN** the call gives the error `The game does not run. Ask the designer to press Run, and then call readGame again.`, and the construct list has no new entry and no new process starts

#### Scenario: Play failed

- **WHEN** `play` has the status `failed` with the message `The process of the construct ended with the exit code 3.`
- **THEN** the error is `The game stopped with the error: The process of the construct ended with the exit code 3. Ask the designer to press Run, and then call readGame again.`

#### Scenario: Play failed with no message

- **WHEN** `play` has the status `failed` and no message
- **THEN** the error is `The game does not run. Ask the designer to press Run, and then call readGame again.`

#### Scenario: No product

- **WHEN** the workbench has no product, and the agent calls `readGame`
- **THEN** the call gives the error `This workbench cannot read the game.`

### Requirement: readGame checks the IDs in the game

Each ID of `read` SHALL be the ID of a component of an entity in the store of `play`. Else `readGame` SHALL give the error `The game has no component of an entity with the ID <id>.` with the first such ID.

#### Scenario: An ID that the game does not have

- **WHEN** the agent calls `readGame` with the ID `c_00000000-0000-4000-8000-000000000000`
- **THEN** the call gives the error `The game has no component of an entity with the ID c_00000000-0000-4000-8000-000000000000.`

### Requirement: A play-test does not change the result of readGame

`readGame` SHALL read only `play`. A play-test construct that runs at the same time SHALL not change the result.

#### Scenario: A read during a play-test

- **WHEN** `play` is paused with the `count` `40`, a call of `playTest` runs 2000 ticks, and the agent calls `readGame` while the play-test construct runs
- **THEN** `readGame` gives the `count` `40` and the `ticks` of `play`, and `construct` `"play"`

### Requirement: The system prompt gives the three reads

The system prompt SHALL name `readGame`, and SHALL say that `query` reads the authored state, that `playTest` reads a separate copy of the game that ends with the call, and that `readGame` reads the game that the designer plays. The rule of the argument `target` SHALL name `guide`, `playTest`, and `readGame` as the tools with no `target`.

#### Scenario: The text of the system prompt

- **WHEN** a test reads `prompt/system.md`
- **THEN** it names `readGame`, the line of each of `query`, `playTest`, and `readGame` says which state the tool reads, and the rule of `target` names the three tools
