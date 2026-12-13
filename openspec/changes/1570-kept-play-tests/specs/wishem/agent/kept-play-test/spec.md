# Spec Delta

## Purpose

Defines the kept play-test: a file of the product with the steps of a play-test and the expected values, the rule that a kept play-test passes, and the tools with which the agent keeps, lists, reads, removes, and runs kept play-tests.

## ADDED Requirements

### Requirement: A kept play-test is one JSON file in the folder tests of the product

A kept play-test SHALL be the file `<name>.playtest.json` in the folder `tests` of the product (`product/tests/` in a project). `<name>` SHALL be 1 to 60 characters of lowercase letters, digits, and single hyphens between them. The file SHALL hold an object with only the keys `rule` (a text of 1 to 200 characters), `steps` (the steps of `playTest`, with its limits), and `expect` (1 to 50 items).

#### Scenario: The file of a kept play-test

- **WHEN** the agent keeps the play-test `three-ticks` with the rule `3 ticks add 3 to count`
- **THEN** the folder `tests` of the product holds `three-ticks.playtest.json`, and its object has the keys `rule`, `steps`, and `expect`

#### Scenario: A name that is not valid

- **WHEN** the agent keeps a play-test with the name `Three Ticks`
- **THEN** the result is the error `The name "Three Ticks" is not valid. Use 1 to 60 lowercase letters, digits, and hyphens.`, and no file is written

### Requirement: An expected value names an advance step, a component, a field, and the value

An item of `expect` SHALL hold `step` (the number of a step of the kind `advance`, from 1), `component` (the ID of a component of an entity), `field` (the ID of a field of its component type), and `value`. The item SHALL pass when the value of the field after that step is equal to `value` (equal JSON values). A field with no value SHALL be equal only to `null`.

#### Scenario: A step that is not an advance

- **WHEN** an item of `expect` names the step `1`, and step `1` is a `set`
- **THEN** the file is not valid, with the problem `expect 1: step 1 is not an advance.`

#### Scenario: A component that the product does not have

- **WHEN** an item of `expect` names a component ID that no entity of the product has
- **THEN** the file is not valid, with the problem `expect 1: the product has no component c_00000000-0000-4000-8000-000000000000.`

### Requirement: A kept play-test passes only with no fault, no stop, and each expected value

A run of a kept play-test SHALL run its steps as `playTest` does, in a new product construct with no clock, from the authored product. It SHALL pass when the run has no fault, ends with no `stopped`, and each item of `expect` passes. A task that a step starts SHALL NOT run and SHALL NOT make the play-test fail. The result of a failure SHALL give the step, and for a value, the component, the field label, the expected value, and the value.

#### Scenario: A value that differs

- **WHEN** the script `Count` adds 2 at each tick, and a kept play-test expects `count` `3` after 3 ticks from `0`
- **THEN** the play-test fails, and the failure names step `1`, the component, the field `count`, the expected value `3`, and the value `6`

#### Scenario: A fault of a script

- **WHEN** a handler throws `count is 6` during a step
- **THEN** the play-test fails, and the failure gives the step and the message `count is 6`

#### Scenario: A refused step

- **WHEN** a step sends the event `fly`, and the script has no handler `fly`
- **THEN** the play-test fails with the problem `The script Count has no handler "fly".`

#### Scenario: Random values

- **WHEN** a script sets a field with `random()` at each tick, and a kept play-test expects the values of one run
- **THEN** two more runs of the play-test pass

### Requirement: keepPlayTest writes the file only after a run that passes

`keepPlayTest` SHALL take `name`, `rule`, `steps`, `expect`, and `replace` (default `false`). It SHALL check the arguments against the authored product, run the play-test, and write the file only when the run passes. A failed run SHALL give the failures and write no file. A name that exists SHALL give an error unless `replace` is `true`. The write SHALL NOT be an input to a hub, and an undo of the wish SHALL NOT remove the file.

#### Scenario: A play-test that passes

- **WHEN** the agent calls `keepPlayTest` with the name `three-ticks`, one `advance` of 3 ticks, and the expected `count` `3` of the sample product
- **THEN** the result holds `"name":"three-ticks"`, `"file":"tests/three-ticks.playtest.json"`, and `"passed":true`, and the file exists

#### Scenario: A play-test that fails is not kept

- **WHEN** the agent calls `keepPlayTest` with the expected `count` `4` after 3 ticks from `0`
- **THEN** the result is an error that gives the failure, and the folder `tests` has no new file

#### Scenario: A name that exists

- **WHEN** `three-ticks.playtest.json` exists, and the agent calls `keepPlayTest` with the name `three-ticks` and no `replace`
- **THEN** the result is the error `The kept play-test "three-ticks" exists. Use replace to change it.`, and the file does not change

#### Scenario: An undo of the wish

- **WHEN** a wish keeps a play-test and also sets a field, and the designer undoes the wish
- **THEN** the field has its earlier value, and the file of the kept play-test exists

### Requirement: The agent lists, reads, and removes kept play-tests

`listPlayTests` SHALL give the name and the rule of each valid file in name order, and the file and the problem of each file that is not valid. `readPlayTest` SHALL give the object of one file. `removePlayTest` SHALL remove one file. A name with no file SHALL give `There is no kept play-test "<name>".` With no folder `tests` in the options, each tool SHALL give `This workbench has no folder for kept play-tests.`

#### Scenario: A list with a file that is not valid

- **WHEN** the folder holds `three-ticks.playtest.json` and `broken.playtest.json` with text that is not JSON
- **THEN** `listPlayTests` gives `three-ticks` with its rule in `tests`, and `tests/broken.playtest.json` with the problem `The text is not valid JSON.` in `problems`

#### Scenario: A remove

- **WHEN** the agent calls `removePlayTest` with the name `three-ticks`
- **THEN** the file does not exist, and `listPlayTests` does not give `three-ticks`

### Requirement: runPlayTests runs each kept play-test

`runPlayTests` SHALL run each file of the folder in name order, one at a time, and give one result for each file: `name`, `passed`, and the failures or the problem of the file. A file that is not valid SHALL fail, and the other files SHALL run. While a play-test of a tool runs, `playTest`, `keepPlayTest`, and `runPlayTests` SHALL give `A play-test runs. Call playTest again after it ends.`

#### Scenario: Two kept play-tests

- **WHEN** the folder holds one play-test that passes and one that fails
- **THEN** `runPlayTests` gives two results, `passed` is `1`, and `failed` is `1`

### Requirement: The system prompt names the kept play-tests

The system prompt SHALL name the five tools in "Your tools", and SHALL say that a kept play-test is kept only when it passes, that the designer runs each one with `wishem test`, and that an undo does not remove one.

#### Scenario: The text of the system prompt

- **WHEN** a person reads the system prompt
- **THEN** it names `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, and `wishem test`
