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
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `editScript`, `editView`, `removeScript`, `removeView`, `readInputMap`, `checkInputMap`, `writeInputMap`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `setEntityName`, `putImage`, `addAsset`, `removeAsset`, `addPackage`, `removePackage`, `playTest`, `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, `readProjectFile`, and `reply` in that order, and no other tool, and `playTest`, `listPlayTests`, `readPlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, and `readProjectFile` have the annotation `readOnlyHint` `true`

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

### Requirement: The change tools

Each change tool SHALL send the store input of the same name: `addComponentType` sends `add-component-type`, and so on for `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addAsset`, `removeAsset`, `addComponent`, `removeComponent`, `setField`, and `clearField`. `setEntityName` SHALL send `set-entity-name`. `setEnabled` SHALL send `set-entity-enabled` for an entity ID, `set-asset-enabled` for an asset ID, and `set-component-enabled` for a component ID.

#### Scenario: setEnabled of an entity

- **WHEN** a client calls `setEnabled` with an ID that starts with `e_` and `false`
- **THEN** the hub applies one `set-entity-enabled` input

#### Scenario: setEnabled of a component

- **WHEN** a client calls `setEnabled` with an ID that starts with `c_` and `true`
- **THEN** the hub applies one `set-component-enabled` input

#### Scenario: setEnabled of an asset

- **WHEN** a client calls `setEnabled` with an ID that starts with `a_` and `false`
- **THEN** the hub applies one `set-asset-enabled` input

#### Scenario: setEnabled of a different ID

- **WHEN** a client calls `setEnabled` with an ID that starts with `ct_` or `fld_`
- **THEN** the result is an error result that names the argument `id`, and no input is sent

#### Scenario: A removal of a component type that a component has

- **WHEN** a client calls `removeComponentType` for a component type of a component of the target
- **THEN** the result is an error result with the problem of the store that names the component

#### Scenario: A removal of an asset that an entity uses

- **WHEN** a client calls `removeAsset` for an asset that an `asset` field of an entity names
- **THEN** the result is an error result with the problem of the store that names the entity, and the record holds no new input

## ADDED Requirements

### Requirement: The tool query gives the name of each entity

Each entity in the result of `query` SHALL have `name`, the name of the entity by the rule of the requirement "The name field of an asset" of `wishem/core/store`, when the entity has a name. The key SHALL come after `id`. An entity with no name SHALL NOT have the key `name`. The argument `componentType` SHALL NOT change the name.

#### Scenario: An entity with a name

- **WHEN** the target holds the entity `coin` whose `Name` component holds `Gold coin`, and a client calls `query`
- **THEN** the entity `coin` in the result has `name: "Gold coin"`

#### Scenario: An entity with no name

- **WHEN** the target holds an entity with only a `Coin` component, and a client calls `query`
- **THEN** that entity in the result has no key `name`

#### Scenario: A filter that hides the Name component

- **WHEN** the entity `coin` has a `Coin` component and a `Name` component that holds `Gold coin`, and a client calls `query` with `componentType` set to the ID of `Coin`
- **THEN** the entity `coin` in the result has only its `Coin` component and `name: "Gold coin"`

### Requirement: The tool setEntityName names an entity

The tool `setEntityName` SHALL take `entity` and `name`, and SHALL send one `set-entity-name` input to its target with new IDs for a component type, a field, and a component. An accepted input SHALL give `{ ok: true, seq }`. A refused input SHALL give the error result with the problem of the store.

#### Scenario: A name for an entity with no Name field

- **WHEN** the target has no type `Name`, and a client calls `setEntityName` for the entity `coin` with the name `Gold coin`
- **THEN** the hub applies one `set-entity-name` input, the target has a type `Name`, and `query` gives `name: "Gold coin"` for `coin`

#### Scenario: An empty name

- **WHEN** the entity `coin` has the name `Gold coin`, and a client calls `setEntityName` for `coin` with the name ``
- **THEN** the hub applies one `set-entity-name` input, and `query` gives no key `name` for `coin`

#### Scenario: An entity that does not exist

- **WHEN** a client calls `setEntityName` with an ID that no entity of the target has
- **THEN** the result is an error result with the problem `No entity has the ID "<ID>"`, and the record holds no new input

### Requirement: The guide names setEntityName

The topic `model-contract` of the guide SHALL say that the name of an entity or of an asset is its `Name` field, and that `setEntityName` gives a name to an entity in one call. The topic `script-api` SHALL name `setEntityName` with the events that it causes.

#### Scenario: The topics

- **WHEN** a client reads the topics `model-contract` and `script-api`
- **THEN** each text holds `setEntityName`
