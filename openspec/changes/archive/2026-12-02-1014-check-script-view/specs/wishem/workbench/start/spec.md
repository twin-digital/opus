# Spec Delta

## MODIFIED Requirements

### Requirement: The start script serves the tool server

The `start` script SHALL start the tool server of `wishem/agent/tool-server` after the construct of the workbench starts and before it prints the address of the page. It SHALL print the line `wishem: tool server at http://127.0.0.1:<port>/mcp`. The tool server SHALL get the views folder and the scripts folder of the workbench, and, with `--product`, the product views folder and the product scripts folder of the options. The stop of the command SHALL stop the tool server.

#### Scenario: The address of the tool server

- **WHEN** a person runs the `start` script
- **THEN** the command prints the line `wishem: tool server at http://127.0.0.1:<port>/mcp` before the line of the address of the page

#### Scenario: The tool server stops with the command

- **WHEN** the person sends an interrupt signal to the running command
- **THEN** the port of the tool server accepts no connection, and the command stops with exit code 0

#### Scenario: The tool server cannot start

- **WHEN** the tool server cannot listen
- **THEN** the command prints a line that names the tool server and the reason, stops each part that it started, and stops with a non-zero exit code

## ADDED Requirements

### Requirement: The folders of the workbench that the tool server gets

The scripts folder of the workbench that the tool server gets SHALL be the folder of `--scripts`, or the scripts of the base workbench when no `--model` and no `--no-scripts` is given. With no scripts of the workbench, the tool server SHALL get no such folder. For the default views folder, the tool server SHALL also get the source folder of the page, which the views of the workbench import.

#### Scenario: The scripts of the workbench

- **WHEN** a person runs the `start` script with `--scripts` and a folder that holds the script `AppBar`, and a client calls `query` for the target `workbench`
- **THEN** the component type of the sidecar `AppBar.script.json` names the script `AppBar`

#### Scenario: No scripts of the workbench

- **WHEN** a person runs the `start` script with `--no-scripts`, and a client calls `checkScript` for the target `workbench`
- **THEN** the result is an error result with the text `The workbench has no scripts folder.`
