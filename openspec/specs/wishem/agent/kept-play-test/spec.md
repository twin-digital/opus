# wishem/agent/kept-play-test Specification

## Purpose

Defines the kept play-test: a file of the product that holds the steps of a play-test and its expected values, the check of the expected values, and the agent tools that keep, list, read, remove, and run kept play-tests.

## Requirements

### Requirement: A kept play-test is one file of the product

A kept play-test SHALL be the file `product/tests/<name>.playtest.json` of a project, and the entry `tests/<name>.playtest.json` of the code part of the product. `<name>` SHALL be 1 to 64 characters of lower-case letters, digits, and single hyphens, with no hyphen at the start or at the end. The name of the play-test is `<name>`.

#### Scenario: The path of a kept play-test

- **WHEN** the agent keeps a play-test with the name `count-adds-one`
- **THEN** the code part of the product holds `tests/count-adds-one.playtest.json`, and the code storage writes `product/tests/count-adds-one.playtest.json`

#### Scenario: A name that is not correct

- **WHEN** the agent calls `keepPlayTest` with the name `Count Adds`
- **THEN** the tool gives an error that names the rule of the name, and the code part does not change

### Requirement: The form of a kept play-test

A kept play-test SHALL be a JSON object with exactly the keys `rule`, `steps`, and `expect`. `rule` SHALL be a text of 1 to 500 characters that says which rule the play-test checks. `steps` SHALL be 1 to 200 steps in the form of the steps of `playTest`, with at most 10000 ticks. `expect` SHALL be 1 to 50 items `{ step, component, field, value }`: `step` is the number of an `advance` step (from 1), `component` and `field` are IDs, and `value` is a field value.

#### Scenario: A correct file

- **WHEN** a file holds `{"rule":"3 ticks add 3 to count","steps":[{"advance":{"ticks":3}}],"expect":[{"step":1,"component":"c_…","field":"fld_…","value":3}]}`
- **THEN** the file is a correct kept play-test

#### Scenario: An expected value of a step that is not advance

- **WHEN** an item of `expect` has the `step` of a `set` step
- **THEN** the file is not correct, and the problem names `expect`, the item, and the rule that the step must be an `advance` step

### Requirement: A kept play-test names only components and fields of the product

Before a run, each `component` of `steps` and of `expect` SHALL be a component of an entity of the product model, and each `field` SHALL be a field of the component type of its component. A file that is not JSON, that has a different form, or that names a component or a field that the product does not have SHALL fail with a problem that names the file and the problem. Its steps SHALL NOT run.

#### Scenario: A component that the product does not have

- **WHEN** a kept play-test names the component `c_00000000-0000-4000-8000-000000000000`, and the product has no component with that ID
- **THEN** the play-test fails with a problem that names the file and the ID, and no product construct starts for it

### Requirement: A kept play-test passes when each expected value is the value of the run

A run of a kept play-test SHALL pass only when the run has no fault of a script, no stop, and, for each item of `expect`, the field of the component after the step has a value equal to `value`. Each failure SHALL name the step, the component (its ID and the label of its component type), the field (its ID and its label), the expected value, and the value of the run. A fault of a script SHALL be a failure with the message of the fault. A refused step SHALL be a failure with the problem of the hub.

#### Scenario: A value that is not the expected value

- **WHEN** the script `Count` adds 2 at each tick, and a kept play-test expects `count` `3` after 3 ticks
- **THEN** the run fails, and the failure names the step `1`, the component, the field `count`, the expected value `3`, and the value `6`

#### Scenario: A fault of a script

- **WHEN** a script throws `boom` at each tick in a kept play-test
- **THEN** the run fails, and the failure gives the step, the script, and the message `boom`

#### Scenario: A refused step

- **WHEN** a kept play-test sends the event `fly` to a component whose script has no handler `fly`
- **THEN** the run fails with the problem `The script Count has no handler "fly".`

### Requirement: The run of a kept play-test is the run of playTest

A run of a kept play-test SHALL start a new product construct with no clock, run the steps as `playTest` does, run no task, and change no file and no other construct. Two runs of the same kept play-test SHALL give the same result, also when a script uses `random()`.

#### Scenario: A script that uses random

- **WHEN** a kept play-test of a script that uses `random()` passes once
- **THEN** a second run of the same file also passes

### Requirement: keepPlayTest keeps a play-test only when it passes

The tool `keepPlayTest` SHALL take `name`, `rule`, `steps`, and `expect`. It SHALL run the steps as a kept play-test. When the run passes, it SHALL send one checked input of the wish that sets the file of the play-test, and give the name, the path, and `replaced` (`true` when a play-test with that name existed). When the run fails, it SHALL keep nothing and give each failure.

#### Scenario: Keep a play-test that passes

- **WHEN** the agent calls `keepPlayTest` with the name `count-adds-three`, 3 ticks, and `count` `3` after step 1, for the sample product
- **THEN** the result gives `tests/count-adds-three.playtest.json` and `replaced` `false`, and the file is in `product/tests/`

#### Scenario: Keep a play-test that fails

- **WHEN** the agent calls `keepPlayTest` with `count` `4` after 3 ticks, for the sample product
- **THEN** the tool gives an error that names the step, the field, the expected value `4`, and the value `3`, and the code part does not change

### Requirement: One undo of the wish removes the kept play-tests of the wish

The input of `keepPlayTest` and of `removePlayTest` SHALL be an input of the wish. One undo of the wish SHALL restore the files of `product/tests/` that the wish changed.

#### Scenario: Undo a wish that kept a play-test

- **WHEN** a wish keeps the play-test `count-adds-three`, and the designer undoes the wish
- **THEN** `product/tests/count-adds-three.playtest.json` does not exist

### Requirement: The agent lists, reads, and removes kept play-tests

`listPlayTests` SHALL give the name and the rule of each kept play-test of the code part, in the order of the names. `readPlayTest` SHALL take a `name` and give the rule, the steps, and the expected values. `removePlayTest` SHALL take a `name` and send one checked input of the wish that removes the file. A name that has no kept play-test SHALL give an error that names it.

#### Scenario: List and remove

- **WHEN** the product has the kept play-tests `a-rule` and `b-rule`, and the agent calls `listPlayTests`, then `removePlayTest` with `a-rule`, then `listPlayTests`
- **THEN** the first list gives `a-rule` and `b-rule`, and the second list gives only `b-rule`

### Requirement: runPlayTests runs each kept play-test

The tool `runPlayTests` SHALL take an optional list `names`. It SHALL handle each kept play-test of the code part, or each named one, one after the other in the order of the names, until the time limit of the call, and give one item for each play-test that it handled: the name, `pass` (`true` or `false`), and the failures. A file that is not correct SHALL give an item with `pass` `false` and its problem, and the call SHALL go on to the next play-test.

#### Scenario: One play-test passes and one fails

- **WHEN** the product has a kept play-test that passes and one that fails, and the agent calls `runPlayTests`
- **THEN** the result has two items, the first with `pass` `true`, and the second with `pass` `false` and its failure, and `notRun` is empty

### Requirement: runPlayTests has a total time limit

One call of `runPlayTests` SHALL have a time limit of 240 seconds from its start. The call SHALL always handle the first play-test. Before each next play-test, when the limit is reached, the call SHALL start no more runs. The result SHALL hold `results` and `notRun`: the names of the play-tests that the call did not handle, in the order of the names. When the call handled each play-test, `notRun` SHALL be empty.

#### Scenario: The time limit stops the call

- **WHEN** the product has the kept play-tests `a-passes`, `b-passes`, and `c-passes`, the limit of the call is already reached before the second play-test, and the agent calls `runPlayTests`
- **THEN** the result has one item, `a-passes` with `pass` `true`, and `notRun` is `b-passes` and `c-passes`

#### Scenario: A second call runs the remaining play-tests

- **WHEN** a call of `runPlayTests` gave a `notRun` list, and the agent calls `runPlayTests` with `names` set to that list
- **THEN** the tool handles only the play-tests of that list, and a loop of such calls ends with `notRun` empty
