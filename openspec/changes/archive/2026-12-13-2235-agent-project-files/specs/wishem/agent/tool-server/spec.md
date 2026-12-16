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
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `editScript`, `editView`, `readInputMap`, `checkInputMap`, `writeInputMap`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, `removeAsset`, `addPackage`, `removePackage`, `playTest`, `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, `readProjectFile`, and `reply` in that order, and no other tool, and `playTest`, `listPlayTests`, `readPlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, and `readProjectFile` have the annotation `readOnlyHint` `true`

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

### Requirement: Each tool names the workbench or the product as its target

Each tool other than `guide`, `listProjectFiles`, and `readProjectFile` SHALL have the required argument `target`, with the value `workbench` or `product`. The target `workbench` SHALL be the store `store` of the workbench construct. The target `product` SHALL be the store `product`. When no product is mounted, a call with the target `product` SHALL give an error result and SHALL send no input.

#### Scenario: The workbench

- **WHEN** a client calls `setField` for the target `workbench` with the title field of the app bar and `Hello`
- **THEN** the hub applies one `store/set-field` input

#### Scenario: The product

- **WHEN** a client calls `addEntity` for the target `product`
- **THEN** the hub applies one `product/add-entity` input, and each running product construct gets the change

#### Scenario: No product

- **WHEN** the workbench runs with no product, and a client calls `query` for the target `product`
- **THEN** the result is an error result with the text `The workbench has no product.`
