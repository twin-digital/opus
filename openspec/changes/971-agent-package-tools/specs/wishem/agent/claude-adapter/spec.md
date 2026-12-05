## ADDED Requirements

### Requirement: The Claude command waits 15 minutes for a tool

The adapter SHALL give the child process the environment variable `MCP_TOOL_TIMEOUT` with the value `900000`, so that the Claude command waits for the longest call of a package tool (the metadata, 4 minutes for the answer, and 6 minutes for the install). The other variables of the environment SHALL not change.

#### Scenario: The environment

- **WHEN** a wish starts with the fake Claude command
- **THEN** the fake records `MCP_TOOL_TIMEOUT` with the value `900000`, and the names of the other variables are the names of the workbench process
