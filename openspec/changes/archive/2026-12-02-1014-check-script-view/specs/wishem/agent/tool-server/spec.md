# Spec Delta

## MODIFIED Requirements

### Requirement: The tool server is an MCP endpoint on the loopback address

The workbench process SHALL serve the tool server with the MCP transport Streamable HTTP at the path `/mcp`. The tool server SHALL listen only on `127.0.0.1`, on a port that the system selects. It SHALL accept a client of the MCP revision 2026-07-28 and a client of a 2025 revision.

#### Scenario: The address

- **WHEN** the workbench starts
- **THEN** the tool server listens on `127.0.0.1` and on no other address, and its address has the form `http://127.0.0.1:<port>/mcp`

#### Scenario: A connection from a different computer

- **WHEN** the tool server runs, and a program connects to its port on a network address of the computer that is not the loopback address
- **THEN** the connection is refused

#### Scenario: The list of the tools

- **WHEN** a client with the token of an open wish session sends `tools/list`
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, and `setEnabled`, and no other tool

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

### Requirement: The tools readScript and readView give the code and the sidecar

The tool `readScript` SHALL give the text of `<name>.ts` and of `<name>.script.json` of the scripts folder of its target. The tool `readView` SHALL give the text of `<name>.tsx` and of `<name>.view.json` of the views folder of its target. A name SHALL match `^[A-Za-z][A-Za-z0-9]*$`. The tools SHALL read no file outside these folders.

#### Scenario: A script of the product

- **WHEN** the workbench runs with the scripts of the sample product, and a client calls `readScript` for the target `product` with the name `Color`
- **THEN** the result holds the name, the text of `Color.ts`, and the text of `Color.script.json`

#### Scenario: A view of the workbench

- **WHEN** a client calls `readView` for the target `workbench` with the name `AppBar`
- **THEN** the result holds the text of `AppBar.tsx` and of `AppBar.view.json` of the views folder of the workbench

#### Scenario: A name with a path

- **WHEN** a client calls `readScript` with the name `../secret`
- **THEN** the result is an error result that names the form of a name, and the tool reads no file

#### Scenario: A name that does not exist

- **WHEN** a client calls `readView` with a name that has no view file in the folder
- **THEN** the result is an error result that names the view

#### Scenario: A script of the workbench

- **WHEN** the workbench runs with the scripts of the base workbench, and a client calls `readScript` for the target `workbench` with the name `AppBar`
- **THEN** the result holds the text of `AppBar.ts` and of `AppBar.script.json` of the scripts folder of the workbench

#### Scenario: A target with no scripts folder

- **WHEN** the workbench runs with no scripts folder, and a client calls `readScript` for the target `workbench`
- **THEN** the result is an error result with the text `The workbench has no scripts folder.`
