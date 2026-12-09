# Spec Delta

## MODIFIED Requirements

### Requirement: The command has the subcommand build

The `wishem` command SHALL have three subcommands: `start`, `build`, and `test`. The usage lines SHALL name all three. The specification `wishem/distribution/product-build` gives the behavior of `build`. A different subcommand, or no subcommand, SHALL print the usage lines and end with exit code 2.

#### Scenario: The usage line

- **WHEN** the designer runs `wishem` with no argument
- **THEN** the command prints usage lines that name `wishem start`, `wishem build`, and `wishem test`, and ends with exit code 2

#### Scenario: A subcommand that is not known

- **WHEN** the designer runs `wishem run ./model`
- **THEN** the command prints the usage lines and ends with exit code 2

## ADDED Requirements

### Requirement: wishem test runs each kept play-test

`wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]` SHALL run each file `*.playtest.json` of the tests folder (default: the folder `tests` next to the product model folder), in the order of the names, one after the other. Each run SHALL use a new product construct with no clock and the product scripts. The command SHALL print one `pass` line for each play-test that passes, one `FAIL` line for each failure of a play-test that fails, and one count line.

#### Scenario: A kept play-test that passes

- **WHEN** the project of the sample product has the kept play-test `count-adds-three` (3 ticks add 3 to `count`), and the designer runs `wishem test`
- **THEN** the terminal shows `pass count-adds-three` and `wishem: 1 passed, 0 failed`, and the exit code is 0

#### Scenario: A script that changed

- **WHEN** the script `Count` adds 2 at each tick, and the designer runs `wishem test`
- **THEN** the terminal shows a line that starts with `FAIL count-adds-three:` and names the step, the component, the field, the expected value `3`, and the value `6`, and the exit code is 1

#### Scenario: One play-test passes and one fails

- **WHEN** the tests folder has a play-test that passes and one that fails
- **THEN** the terminal shows a `pass` line and a `FAIL` line, and the exit code is 1

#### Scenario: A file that is not correct

- **WHEN** the tests folder has a file that is not JSON and a play-test that passes
- **THEN** the terminal shows a `FAIL` line that names the file and the problem, and a `pass` line for the other play-test, and the exit code is 1

### Requirement: wishem test with no kept play-test

When the tests folder holds no file `*.playtest.json`, or does not exist, `wishem test` SHALL print `wishem: no kept play-test in <folder>` and end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem test` in a new project
- **THEN** the terminal shows `wishem: no kept play-test in <absolute path>/product/tests`, and the exit code is 0

### Requirement: wishem test changes nothing

`wishem test` SHALL change no file of the project, start no browser, run no task, and serve no port. It SHALL run when no workbench runs. When a workbench runs for the same project, the command SHALL NOT change the construct `play`.

#### Scenario: The files of the project

- **WHEN** the designer runs `wishem test` with two kept play-tests
- **THEN** the sha256 of each file of the project, also each file of `.wishem/`, is the same before and after the run

#### Scenario: A workbench that runs

- **WHEN** a workbench runs the construct `play` of the project, paused, and the designer runs `wishem test`
- **THEN** the record and the values of `play` are the same before and after the run

#### Scenario: Ctrl+C during a run

- **WHEN** the designer presses Ctrl+C while a kept play-test runs
- **THEN** each construct process of the command ends, no `pass` line, no `FAIL` line, and no count line shows for the run that stopped, no file of the project changes, and the exit code is 130

### Requirement: wishem test refuses a usage that is not correct

`wishem test` with no `--product`, with an option of a different subcommand, or with a product model folder that does not exist SHALL print the problem and the usage lines and end with exit code 2. A product model that is not correct SHALL print its problems and end with exit code 1.

#### Scenario: No product

- **WHEN** the designer runs `wishem test` of the command of a checkout with no option
- **THEN** the terminal shows the usage lines, and the exit code is 2
