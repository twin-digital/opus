# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the code check process

The container diagram and the component diagram of the workbench process SHALL show the code check process outside the boundary of the workbench process, and its relationship to the part that starts it. The container diagram SHALL show that the workbench process reads the workbench scripts folder.

#### Scenario: The code check process in the container diagram

- **WHEN** the tool server starts the code check process for a check of code
- **THEN** the container diagram shows the code check process as a Node.js container, a relationship from the workbench process to it with the label "Starts, stops, and sends code [child process, IPC]", and a relationship from the workbench process to the workbench scripts folder with the label "Reads [file system]", and the table row of the code check process says that its worker thread checks the code, and that it runs no code of the designer, writes no file, and has no network

#### Scenario: The code check process in the component diagram

- **WHEN** a tool of the tool server checks code
- **THEN** the component diagram of the workbench process shows a relationship from the tool server to the code check process with the label "Starts, stops, and sends code [child process, IPC]"

## MODIFIED Requirements

### Requirement: The diagrams show the tool server

The component diagram of the workbench process SHALL show the tool server as a component inside the process boundary, its relationships to the workbench construct, to the folders of the views and the scripts, and to the guide and the system prompt, and an MCP client outside the boundary. The container diagram SHALL say that the workbench process serves the tool server on `127.0.0.1`, and that it reads the product scripts folder. The package dependency view SHALL show the package `agent`.

#### Scenario: The component diagram

- **WHEN** the start script starts the tool server, and a client of a wish session reads and changes the model through it
- **THEN** the component diagram shows the tool server inside the process boundary, a relationship from the MCP client to the tool server with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", a relationship from the tool server to the workbench construct for the reads and the inputs, and a relationship from the tool server to the views, the scripts, and the guide that it reads

#### Scenario: The container diagram

- **WHEN** a person reads the element of the workbench process in the container diagram and its text
- **THEN** the text says that the process serves the tool server of the agent on `127.0.0.1`, the table of the containers names the package `agent`, and the diagram shows a relationship from the workbench process to the product scripts folder with the label "Reads [file system]"

#### Scenario: The package dependency view

- **WHEN** a person runs `render.mjs` after the package `agent` is added
- **THEN** the view shows `agent` in the layer "Hosts, renderers, and products", with arrows to `core`, `hub`, `renderer-react`, and `scripts`, and an arrow from `workbench-app` to `agent`
