# Spec Delta

## Purpose

Defines the subcommand `wishem test` of the installed command: a run of each kept play-test of a project with no window, no workbench, and no agent, its output lines, and its exit codes.

## ADDED Requirements

### Requirement: wishem test runs each kept play-test of a project

`wishem test [<folder>]` SHALL run each file of `product/tests/` of the project (default: the current folder) in name order, one at a time, each in a new product construct process with no clock, from the files of `product/model/` and with the scripts of `product/scripts/`. It SHALL need no browser, no workbench, and no agent. It SHALL print one line for each play-test and then one total line.

#### Scenario: One play-test that passes

- **WHEN** the project holds the sample product and `three-ticks.playtest.json`, which expects `count` `3` after 3 ticks
- **THEN** the command prints `wishem: pass three-ticks: 3 ticks add 3 to count` and `wishem: 1 passed, 0 failed`, and ends with exit code 0

#### Scenario: A send with values

- **WHEN** the project holds the fixture of a hero with a sword and one creature, and a kept play-test sets `x` of the hero, sends `swing` with `values`, advances 1 tick, and expects `defeated` `true`
- **THEN** the play-test passes

#### Scenario: Random values in two runs

- **WHEN** a kept play-test checks a script that uses `random()`, and the designer runs `wishem test` two times
- **THEN** the play-test passes in each run

### Requirement: wishem test reports each failure and ends with exit code 1

A play-test that fails SHALL give one line `wishem: fail <name>: <failure>` for each failure. A value line SHALL name the step, the component type label, the component ID, the field label, the expected value, and the value. A fault line SHALL give the message of the fault. A refused step SHALL give each problem. When one play-test fails, the command SHALL run the others and end with exit code 1.

#### Scenario: A value that differs

- **WHEN** the script `Count` adds 2 at each tick, and the designer runs `wishem test`
- **THEN** the command prints `wishem: fail three-ticks: step 1: Counter c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73 count: expected 3, got 6`, and ends with exit code 1

#### Scenario: One play-test that passes and one that fails

- **WHEN** the project holds two kept play-tests, and the second one fails
- **THEN** the command prints a `pass` line for the first and a `fail` line for the second, then `wishem: 1 passed, 1 failed`, and ends with exit code 1

#### Scenario: A fault and a refused step

- **WHEN** a handler throws `count is 6`, and a different play-test sends the event `fly` with no handler
- **THEN** the line of the first holds `count is 6`, the line of the second holds `The script Count has no handler "fly".`, and the exit code is 1

### Requirement: A file that is not valid fails, and the other play-tests run

A file that is not valid JSON, does not have the form of a kept play-test, or has an item of `expect` that names a component or a field that the product does not have SHALL give `wishem: fail tests/<file>: <problem>` and count as failed. The command SHALL run the other files.

#### Scenario: A component that the product does not have

- **WHEN** `gone.playtest.json` names a component that the product does not have, and `three-ticks.playtest.json` is valid
- **THEN** the command prints a `fail` line that names `tests/gone.playtest.json` and the component, and a `pass` line for `three-ticks`, and ends with exit code 1

### Requirement: wishem test with no kept play-test ends with exit code 0

With no folder `product/tests/` or no file `*.playtest.json` in it, the command SHALL print `wishem: the project has no kept play-test` and end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem test` in a new project
- **THEN** the command prints `wishem: the project has no kept play-test` and ends with exit code 0

### Requirement: wishem test refuses a usage error and a folder that is not a project

More than one folder, or an option, SHALL print the usage lines and end with exit code 2. A folder with no `workbench/model/` or no `product/model/` SHALL give the line of `wishem workbench` for a folder that is not a project, and exit code 1. A product model that is not correct, or product scripts that the check refuses, SHALL give the problem and exit code 1, with no play-test run.

#### Scenario: An option

- **WHEN** the designer runs `wishem test --watch`
- **THEN** the command prints the usage lines and ends with exit code 2

### Requirement: wishem test changes nothing

The command SHALL write no file in the project, start no browser, run no task, and open no link to a workbench. It SHALL run when no workbench runs. When a workbench of the project runs, the command SHALL NOT change its construct `play`. A signal SHALL close the construct of the run, leave no process, and end the command with exit code 1.

#### Scenario: The files of the project

- **WHEN** the designer runs `wishem test` with one play-test that passes and one that fails
- **THEN** each file of the project has the same bytes after the run, and the project has no new file

#### Scenario: A workbench that runs

- **WHEN** the workbench of the project runs with `play` paused, and the designer runs `wishem test`
- **THEN** the record of `play` has no new input, and its values do not change
