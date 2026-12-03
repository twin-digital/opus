# Spec Delta

## MODIFIED Requirements

### Requirement: The diagrams show the tool server

The component diagram of the workbench process SHALL show the tool server as a component inside the process boundary, its relationships to the workbench construct, to the folders of the views and the scripts, and to the guide and the system prompt, and an MCP client outside the boundary. The container diagram SHALL say that the workbench process serves the tool server on `127.0.0.1`, and that it reads the product scripts folder. The package dependency view SHALL show the package `agent`.

#### Scenario: The component diagram

- **WHEN** the start script starts the tool server, and a client of a wish session reads and changes the model through it
- **THEN** the component diagram shows the tool server inside the process boundary, a relationship from the MCP client (the agent process) to the tool server with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", a relationship from the tool server to the workbench construct for the reads and the inputs, and a relationship from the tool server to the views, the scripts, and the guide that it reads

#### Scenario: The container diagram

- **WHEN** a person reads the element of the workbench process in the container diagram and its text
- **THEN** the text says that the process serves the tool server of the agent on `127.0.0.1`, the table of the containers names the package `agent`, and the diagram shows a relationship from the workbench process to the product scripts folder with the label "Reads, watches, and writes [file system]"

#### Scenario: The package dependency view

- **WHEN** a person runs `render.mjs` after the package `agent` is added
- **THEN** the view shows `agent` in the layer "Hosts, renderers, and products", with arrows to `core`, `hub`, `renderer-react`, and `scripts`, and an arrow from `workbench-app` to `agent`

## ADDED Requirements

### Requirement: The diagrams show the Claude command and the agent subsystem

The context diagram SHALL show the Claude command as an external system. The container diagram SHALL show the agent process (the Claude command) outside Wishem with its reaper. The component diagram of the workbench process SHALL show the agent subsystem.

#### Scenario: The context diagram

- **WHEN** the workbench runs a wish
- **THEN** the context diagram shows "Claude command" as an external system, a relationship from Wishem to it with the label "Runs the agent of a wish [claude -p, child process]", and a relationship from it to Anthropic with the label "Sends the prompts [HTTPS]", and the description of the context names the Claude command among the external systems that Wishem connects to

#### Scenario: The container diagram

- **WHEN** the agent subsystem starts the Claude command
- **THEN** the container diagram shows the agent process, a relationship from the workbench process to it with the label "Starts, stops, and sends the wish [child process, stdin and stdout]", a relationship from it to the workbench process with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", and a reaper of the agent process

#### Scenario: The component diagram

- **WHEN** a wish runs
- **THEN** the component diagram shows the agent subsystem inside the process boundary, with relationships to the workbench construct ("Reads the wishes, sends reports and rewinds"), to the tool server ("Opens and closes wish sessions"), and to the agent process ("Starts and stops [child process]")
