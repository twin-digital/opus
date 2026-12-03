# Spec Delta

## ADDED Requirements

### Requirement: The start script runs the wish list and the agent subsystem

The workbench construct SHALL have the model subsystem `agent`, also with no product. After the tool server starts, the `start` script SHALL start the agent subsystem with the tool server and the Claude adapter, or with the adapter of the option `agent`, which only a test sets. The stop of the command SHALL stop the agent subsystem before the tool server. A failure of the start after the agent subsystem attached SHALL close it.

#### Scenario: A wish through the link

- **WHEN** a person runs the `start` script with `--product`, and a link client sends `agent/wish`
- **THEN** the input is accepted, the entry of the wish is in the part `agent`, and the terminal shows the line `wishem: agent: wish <id> started`

#### Scenario: A stop of the command during a wish

- **WHEN** a wish runs, and the person sends an interrupt signal to the command
- **THEN** the command stops with exit code 0, and no process of the agent is left

#### Scenario: A failed start after the agent attached

- **WHEN** the start fails after the agent subsystem attached
- **THEN** the agent subsystem closes, and no process of the agent is left

#### Scenario: The Claude command is not installed

- **WHEN** no command `claude` is in the path, and a link client sends `agent/wish`
- **THEN** the workbench keeps running, and the entry has the status `failed` and the text of the problem `not-installed`
