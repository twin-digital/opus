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
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `editScript`, `editView`, `removeScript`, `removeView`, `readInputMap`, `checkInputMap`, `writeInputMap`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, `removeAsset`, `addPackage`, `removePackage`, `playTest`, `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, `readGame`, and `reply` in that order, and no other tool, and `playTest`, `listPlayTests`, `readPlayTest`, `runPlayTests`, and `readGame` have the annotation `readOnlyHint` `true`

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

## ADDED Requirements

### Requirement: A script or a view that the wish added and removed is no change of its target

For the check of the targets of the tool `reply`, an input of a code part of the wish SHALL count as no change of its target when each path that it sets is a try path. A try path is a path that the code part did not have before an accepted input of the same wish session set it, and that the last live input of the wish that sets it sets to `null`.

#### Scenario: A try view of the workbench

- **WHEN** a wish writes the view `TryCompare` of the workbench, removes it with `removeView`, and writes the script `Count` of the product, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is not an error, and a `reply` with a change of the target `workbench` gives the error `The reply tags a change "workbench", but the wish made no change of the target workbench.`

#### Scenario: The removal of a view that was there before the wish

- **WHEN** the workbench has the view `Old` before the wish, a wish removes it with `removeView` and changes nothing else, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`
