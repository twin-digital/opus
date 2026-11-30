# Spec Delta

## ADDED Requirements

### Requirement: The tool server gets the scripts folder of the workbench

The tool server of the `start` script SHALL get the scripts folder of the workbench when the workbench has one: the folder of `--scripts`, or the scripts of the base workbench when no `--model` and no `--no-scripts` is given. For the default views folder, it SHALL also get the source folder of the page, which the views of the workbench import.

#### Scenario: The scripts of the workbench

- **WHEN** a person runs the `start` script with `--scripts` and a folder that holds the script `AppBar`, and a client calls `query` for the target `workbench`
- **THEN** the component type of the sidecar `AppBar.script.json` names the script `AppBar`

#### Scenario: No scripts of the workbench

- **WHEN** a person runs the `start` script with `--no-scripts`, and a client calls `checkScript` for the target `workbench`
- **THEN** the result is an error result with the text `The workbench has no scripts folder.`
