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
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `editScript`, `editView`, `removeScript`, `removeView`, `readInputMap`, `checkInputMap`, `writeInputMap`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `duplicateEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, `removeAsset`, `addPackage`, `removePackage`, `playTest`, `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, `readProjectFile`, and `reply` in that order, and no other tool, and `playTest`, `listPlayTests`, `readPlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, and `readProjectFile` have the annotation `readOnlyHint` `true`

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

## ADDED Requirements

### Requirement: duplicateEntity adds a copy of an entity

The tool `duplicateEntity` SHALL take the target and the ID of an entity of the target. It SHALL send one `add-entity` input with the copy of the entity that the core gives, with the `index` directly after the original. The tool server SHALL make each new ID as for `addEntity`. The result SHALL give the ID of the copy and the ID of each new component, in the order of the components.

#### Scenario: A copy with a link inside the entity

- **WHEN** an entity of the product has the components `Counter` and `Link`, the field `to` of `Link` names that `Counter`, and a client calls `duplicateEntity` for the target `product` with the entity
- **THEN** the record holds one `product/add-entity` input, the result gives an entity ID with the prefix `e_` and two component IDs with the prefix `c_`, the part `product` holds the copy directly after the original, and the field `to` of the copy of `Link` holds the first component ID of the result

#### Scenario: One undo of the wish

- **WHEN** a wish calls `duplicateEntity` and the designer undoes the wish
- **THEN** the part `product` no longer holds the copy, and the original is the same as before the wish

### Requirement: duplicateEntity refuses an ID that is not an entity

When the part of the target does not hold an entity with the given ID, `duplicateEntity` SHALL give an error result with the text `The <target> has no entity <ID>.`, and SHALL send no input.

#### Scenario: An ID that is not an entity

- **WHEN** a client calls `duplicateEntity` for the target `product` with the ID of an asset
- **THEN** the result is an error result with the text `The product has no entity <ID>.`, and the record of the hub holds no new input
