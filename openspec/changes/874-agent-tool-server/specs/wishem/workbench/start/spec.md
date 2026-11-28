# Spec Delta

## ADDED Requirements

### Requirement: The start script serves the tool server

The `start` script SHALL start the tool server of `wishem/agent/tool-server` after the construct of the workbench starts and before it prints the address of the page. It SHALL print the line `wishem: tool server at http://127.0.0.1:<port>/mcp`. The tool server SHALL get the views folder of the workbench, and, with `--product`, the product views folder and the product scripts folder of the options. The stop of the command SHALL stop the tool server.

#### Scenario: The address of the tool server

- **WHEN** a person runs the `start` script
- **THEN** the command prints the line `wishem: tool server at http://127.0.0.1:<port>/mcp` before the line of the address of the page

#### Scenario: The tool server stops with the command

- **WHEN** the person sends an interrupt signal to the running command
- **THEN** the port of the tool server accepts no connection, and the command stops with exit code 0

#### Scenario: The tool server cannot start

- **WHEN** the tool server cannot listen
- **THEN** the command prints a line that names the tool server and the reason, stops each part that it started, and stops with a non-zero exit code

### Requirement: The script call-tools sends tool calls through the tool server

The package of the workbench page SHALL have the dev script `scripts/call-tools.ts`. It SHALL take the options of the `start` script and `--calls <file>`, a JSON list of tool calls. It SHALL start the workbench, open one wish session, send each call through the tool server with an MCP client, print one line for each result, print `wishem: the calls are done`, and keep the workbench until an interrupt signal.

#### Scenario: A list of calls

- **WHEN** a person runs `call-tools.ts` with the sample product and a file with a call of `query` and a call of `setField`
- **THEN** the command prints the line of each result in the order of the calls, and then `wishem: the calls are done`, and the page shows the new value

#### Scenario: A call that the store refuses

- **WHEN** the file holds a call of `setField` with a value that the store refuses
- **THEN** the line of that result starts with `wishem: call 2 setField: error:` and holds the problem of the store, and the next calls are sent

#### Scenario: A file that is not a list of calls

- **WHEN** the file is not valid JSON, or is not a list of objects with `tool` and `arguments`
- **THEN** the command prints a line that names the file, starts no workbench, and stops with exit code 1
