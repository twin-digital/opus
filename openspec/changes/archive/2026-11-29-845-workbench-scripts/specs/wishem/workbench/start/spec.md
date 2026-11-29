## ADDED Requirements

### Requirement: The option --scripts names the scripts of the workbench

The option `--scripts <folder>` of the `start` script SHALL name the folder of the scripts of the workbench construct, relative to the folder of the person. The script SHALL print `wishem: scripts <absolute path>` after the line of the model folder. With no option and no `--model`, the folder SHALL be `scripts/` of `@thrashplay/wishem-workbench`. With `--model` and no `--scripts`, or with `--no-scripts`, the workbench SHALL have no scripts. The script SHALL refuse both options together.

#### Scenario: The base workbench

- **WHEN** a person runs the `start` script with no option
- **THEN** the terminal shows `wishem: scripts <absolute path of nodejs/wishem/workbench/scripts>`, and a client of the link gets a `welcome` message with the part `update`

#### Scenario: A model with no scripts

- **WHEN** a person runs the `start` script with `--model <folder>` and no `--scripts`
- **THEN** the terminal shows no line `wishem: scripts`, and the `welcome` message has no part `update`

#### Scenario: A copy of the scripts

- **WHEN** a person runs the `start` script with `--model <copy of the model>` and `--scripts <copy of the scripts>`
- **THEN** the terminal shows the absolute path of the copy of the scripts, and the scripts of the copy run

#### Scenario: No scripts for the base workbench

- **WHEN** a person runs the `start` script with `--no-scripts`
- **THEN** no script process starts, and the `welcome` message has no part `update`

#### Scenario: Both options

- **WHEN** a person runs the `start` script with `--scripts ./s --no-scripts`
- **THEN** the terminal shows `wishem: --scripts and --no-scripts cannot be used together`, and the command ends with a non-zero exit code

#### Scenario: A folder that does not exist

- **WHEN** a person runs the `start` script with `--scripts ./missing`
- **THEN** the terminal shows `wishem: the scripts folder <absolute path> does not exist`, the command serves no page, and ends with a non-zero exit code

### Requirement: The start script loads the workbench scripts before it starts the construct

The `start` script SHALL start the workbench script process and wait until it has loaded and checked the scripts, before it starts the construct of the workbench. A load that fails SHALL print `wishem: the workbench scripts are not correct: <message>`, serve no page, free the ports, leave no process, and end with a non-zero exit code. A load that does not end in 20 seconds SHALL give the same line with the message `the script process did not start in 20 seconds`.

#### Scenario: A sidecar with no prop map

- **WHEN** a person runs the `start` script with a scripts folder whose sidecar has no prop map
- **THEN** the terminal shows `wishem: the workbench scripts are not correct: AppBar.script.json: the sidecar has no prop map. Run the generator to write it.`, and no process is left

#### Scenario: A code file that does not end when it loads

- **WHEN** a script has `while (true) {}` at the top level, and the limit of the start is 2 seconds
- **THEN** the terminal shows `wishem: the workbench scripts are not correct: the script process did not start in 2 seconds`, the command ends with a non-zero exit code, and no process is left

#### Scenario: Scripts and no model that has their component type

- **WHEN** the scripts folder has a script whose component type the model does not define
- **THEN** the workbench starts, and that script never gets an event
