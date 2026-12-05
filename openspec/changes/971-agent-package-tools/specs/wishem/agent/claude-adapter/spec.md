## ADDED Requirements

### Requirement: The Claude command waits 15 minutes for a tool

The adapter SHALL give the child process the environment variable `MCP_TOOL_TIMEOUT` with the value `900000`, so that the Claude command waits for a call of a package tool, which ends about 4 minutes after its start. The other variables of the environment SHALL not change.

#### Scenario: The environment

- **WHEN** a wish starts with the fake Claude command
- **THEN** the fake records `MCP_TOOL_TIMEOUT` with the value `900000`, and the names of the other variables are the names of the workbench process
