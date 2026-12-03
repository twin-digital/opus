# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the Claude command and the agent subsystem

The context diagram SHALL show the Claude command as an external system. The container diagram SHALL show the agent process (the Claude command) outside Wishem with its reaper. The component diagram of the workbench process SHALL show the agent subsystem, and SHALL show the MCP client as the agent process.

#### Scenario: The context diagram

- **WHEN** the workbench runs a wish
- **THEN** the context diagram shows "Claude command" as an external system, a relationship from Wishem to it with the label "Runs the agent of a wish [claude -p, child process]", and a relationship from it to Anthropic with the label "Sends the prompts [HTTPS]"

#### Scenario: The container diagram

- **WHEN** the agent subsystem starts the Claude command
- **THEN** the container diagram shows the agent process, a relationship from the workbench process to it with the label "Starts, stops, and sends the wish [child process, stdin and stdout]", a relationship from it to the workbench process with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", and a reaper of the agent process

#### Scenario: The component diagram

- **WHEN** a wish runs
- **THEN** the component diagram shows the agent subsystem inside the process boundary, with relationships to the workbench construct ("Reads the wishes, sends reports and rewinds"), to the tool server ("Opens and closes wish sessions"), and to the agent process ("Starts and stops [child process]")
