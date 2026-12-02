# wishem/agent/tool-server Specification

## Purpose

Defines the tool server of the workbench: the MCP endpoint through which the agent reads and changes the project, who can connect to it, the wish sessions, and each read tool and change tool with its results and problems.

## Requirements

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

### Requirement: Only a client with the token of an open wish session can connect

The tool server SHALL answer `401` with the header `WWW-Authenticate: Bearer` to a request with no valid token. The scheme `Bearer` SHALL be case-insensitive. It SHALL answer `403` to a request with an `Origin` header, and to a request whose `Host` header is not `127.0.0.1:<port>` or `localhost:<port>`, with the port of the tool server. A refused request SHALL send no input.

#### Scenario: No token

- **WHEN** a client outside the workbench process sends `tools/call` for `addEntity` with no `Authorization` header
- **THEN** the tool server answers `401`, and the record of the hub holds no new input

#### Scenario: A token that is not correct

- **WHEN** a client sends a request with a bearer token that no open wish session has
- **THEN** the tool server answers `401`

#### Scenario: The token of a closed session

- **WHEN** a wish session closes, and a client then sends a request with its token
- **THEN** the tool server answers `401`

#### Scenario: A request from a web page

- **WHEN** a request has the token of an open wish session and the header `Origin: http://example.com`
- **THEN** the tool server answers `403`, and the record of the hub holds no new input

#### Scenario: A Host with a different port or user info

- **WHEN** a request has the token of an open wish session and the header `Host: 127.0.0.1:<other port>`, or `Host: evil.com@127.0.0.1:<port>`
- **THEN** the tool server answers `403`

#### Scenario: DNS rebinding

- **WHEN** a request has the token of an open wish session and the header `Host: example.com:<port>`
- **THEN** the tool server answers `403`

### Requirement: A wish session gives the token and the source of the changes

The workbench SHALL open a wish session for a wish ID of the form `wish-<UUID in lowercase>`. Each session SHALL have its own token of 256 random bits. The workbench SHALL NOT print or log a token. Each change of a session SHALL be an input whose source is the wish ID. Two open sessions SHALL NOT have the same wish ID.

#### Scenario: The source of a change

- **WHEN** a client of the session `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` calls `setField`, and the store accepts the change
- **THEN** the record of the hub holds one input with the source `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`

#### Scenario: Two sessions

- **WHEN** two wish sessions are open, and a client of each one calls `addEntity`
- **THEN** the record holds two inputs, each with the wish ID of its own session

#### Scenario: A wish ID that is not correct

- **WHEN** the workbench opens a wish session with the wish ID `wish-1`
- **THEN** the open fails with an error that names the form of a wish ID

#### Scenario: A wish ID that is in use

- **WHEN** a wish session with an ID is open, and the workbench opens a second session with the same ID
- **THEN** the second open fails, and the first session stays open

#### Scenario: The token is not in the terminal

- **WHEN** the workbench opens a wish session and a client calls each tool
- **THEN** no line of the terminal holds the token

### Requirement: A change tool sends one input and gives the result of the store

Each call of a change tool SHALL send at most one input to the hub. When the hub accepts the input, the result SHALL hold `ok: true`, the sequence number of the input, and the ID of each new thing. When the hub refuses it, the result SHALL be an error result that gives each problem of the store with its path. A tool SHALL NOT send an input when its arguments are not correct.

#### Scenario: The store accepts a change

- **WHEN** a client calls `setField` for the target `product` with the `Color` component of the sample product, the field `color`, and `#b91c1c`
- **THEN** the result is `{ "ok": true, "seq": <n> }`, and the part `product` holds `#b91c1c` for that field

#### Scenario: The store refuses a change

- **WHEN** a client calls `setField` for the target `product` with the field `count` of the component type `Counter`, whose type is `number`, and the value `"ten"`
- **THEN** the result is an error result whose text holds the problem of the store `… has the value "ten" for the field "count" of "Counter", but the type of the field is "number"` and its path, and the record of the hub holds no new input

#### Scenario: Arguments that are not correct

- **WHEN** a client calls `addField` with the field type `color`
- **THEN** the result is an error result that names the argument `type`, and the record of the hub holds no new input

#### Scenario: A composite change is one input

- **WHEN** a client calls `addEntity` with two components
- **THEN** the record holds one `add-entity` input, and the result gives the ID of the entity and the ID of each component in their order

### Requirement: Each tool names the workbench or the product as its target

Each tool other than `guide` SHALL have the required argument `target`, with the value `workbench` or `product`. The target `workbench` SHALL be the store `store` of the workbench construct. The target `product` SHALL be the store `product`. When no product is mounted, a call with the target `product` SHALL give an error result and SHALL send no input.

#### Scenario: The workbench

- **WHEN** a client calls `setField` for the target `workbench` with the title field of the app bar and `Hello`
- **THEN** the hub applies one `store/set-field` input

#### Scenario: The product

- **WHEN** a client calls `addEntity` for the target `product`
- **THEN** the hub applies one `product/add-entity` input, and each running product construct gets the change

#### Scenario: No product

- **WHEN** the workbench runs with no product, and a client calls `query` for the target `product`
- **THEN** the result is an error result with the text `The workbench has no product.`

### Requirement: The tool server makes the IDs of new things

The tools `addComponentType`, `addField`, `addEntity`, and `addComponent` SHALL make each new ID with the prefix of its kind and a new UUID in lowercase, and SHALL give the IDs in the result. A change tool SHALL NOT take a new ID from the client.

#### Scenario: A new component type with fields

- **WHEN** a client calls `addComponentType` with the label `Flicker` and the fields `rate` of type `number` and `on` of type `boolean`
- **THEN** the result gives an ID with the prefix `ct_` and two field IDs with the prefix `fld_`, and the part of the target holds the new component type with the fields in that order

#### Scenario: A bytes field and an asset field

- **WHEN** a client calls `addField` with the label `picture`, the type `bytes`, and `accept: ["image/*"]`, and then `addField` with the label `sheet`, the type `asset`, and `requires` with the ID of a component type
- **THEN** each result gives a field ID with the prefix `fld_`, and the definition holds `picture` with its `accept` and `sheet` with its `requires`

#### Scenario: A new component

- **WHEN** a client calls `addComponent` with an entity and a component type
- **THEN** the result gives an ID with the prefix `c_`, and the entity holds the new component at the end of its components

### Requirement: The change tools

Each change tool SHALL send the store input of the same name: `addComponentType` sends `add-component-type`, and so on for `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, and `clearField`. `setEnabled` SHALL send `set-entity-enabled` for an entity ID and `set-component-enabled` for a component ID.

#### Scenario: setEnabled of an entity

- **WHEN** a client calls `setEnabled` with an ID that starts with `e_` and `false`
- **THEN** the hub applies one `set-entity-enabled` input

#### Scenario: setEnabled of a component

- **WHEN** a client calls `setEnabled` with an ID that starts with `c_` and `true`
- **THEN** the hub applies one `set-component-enabled` input

#### Scenario: setEnabled of a different ID

- **WHEN** a client calls `setEnabled` with an ID that starts with `ct_` or `a_`
- **THEN** the result is an error result that names the argument `id`, and no input is sent

#### Scenario: A removal of a component type that a component has

- **WHEN** a client calls `removeComponentType` for a component type of a component of the target
- **THEN** the result is an error result with the problem of the store that names the component

### Requirement: A removal names the scripts and views that it affects

When `removeComponentType` or `removeField` is accepted, and a script sidecar or a view sidecar of the target names the removed component type, or maps a prop to the removed field, the result SHALL hold `warnings` with one line for each such sidecar.

#### Scenario: A field that a view uses

- **WHEN** a client removes the field `count` of `Counter`, and the sidecar `Count.view.json` of the product maps the prop `count` to that field
- **THEN** the result holds `ok: true` and the warning `The view Count maps the prop count to the removed field.`

### Requirement: The tool query gives the model of the target

The tool `query` SHALL give one JSON object with `componentTypes` (each with its ID, label, fields, scripts, views, and number of components) and `entities` (in the model order, each with its components and their field values). The optional argument `componentType` SHALL limit the result to that component type, to the entities that have a component of it, and to their components of it. design.md, "The result of query", gives the form.

#### Scenario: The product

- **WHEN** the workbench runs with the model, the views, and the scripts of the sample product, and a client calls `query` for the target `product`
- **THEN** the result holds the component types `Counter`, `Color`, `Image`, and `Sprite`, the view `Count` and the script `Count` under `Counter`, the view `ClearColor` and the script `Color` under `Color`, the view `Sprite` under `Sprite`, no view and no script under `Image`, and the one entity of the sample product with its two components in their order

#### Scenario: One component type

- **WHEN** a client calls `query` for the target `product` with `componentType` set to the ID of `Color`
- **THEN** the result holds only the component type `Color`, and the entity of the sample product with only its `Color` component

#### Scenario: A component type that does not exist

- **WHEN** a client calls `query` with a `componentType` that no component type of the target has
- **THEN** the result is an error result that names the ID

### Requirement: The tool query gives the keys of each field and no asset

Each field in the result of `query` SHALL have its ID, its label, its type, and its key `accept` or `requires` when the field has one. The result SHALL hold no asset, and the number of components of a component type SHALL count the components of the entities.

#### Scenario: A bytes field

- **WHEN** the component type `Image` of the target has the field `bytes` of type `bytes` with `accept: ["image/*"]`, and a client calls `query`
- **THEN** the field `bytes` of `Image` in the result holds `accept: ["image/*"]`

#### Scenario: A model with an asset

- **WHEN** the target holds one entity with no `Image` component and one asset with an `Image` component, and a client calls `query`
- **THEN** the result holds the entity and no asset, and the number of components of `Image` is 0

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

### Requirement: A closed session sends no more inputs

When a wish session closes, the tool server SHALL close its input port. A call of that session that did not send its input before the close SHALL give an error result with the text `The wish session is closed.` and SHALL send no input. An input that the hub accepted before the close SHALL stay.

#### Scenario: A close during a call

- **WHEN** a call of `addEntity` is held before it sends its input, and the session closes, and then the call continues
- **THEN** the result is an error result with the text `The wish session is closed.`, and the record holds no `add-entity` input

#### Scenario: A change before the close

- **WHEN** a client of a session calls `setField`, the hub accepts the input, and then the session closes
- **THEN** the part of the target keeps the new value, and the record keeps the input with the wish ID as its source

### Requirement: The tool server stops with the workbench

When the workbench stops, the tool server SHALL close each wish session, SHALL stop to listen, and SHALL release its port.

#### Scenario: A stop

- **WHEN** the workbench stops
- **THEN** a connection to the port of the tool server is refused

### Requirement: The change tools take a component field with a requirement

The tools `addField` and `addComponentType` SHALL take a field of the type `component`, with an optional `requires` that is a list of items with a `name`, a `type`, and an optional `accept`. The key `requires` of an `asset` field SHALL stay the ID of a component type. The store checks the field.

#### Scenario: A component field with a requirement

- **WHEN** a client calls `addField` for the target `workbench` with the type `component` and `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`
- **THEN** the result is `ok`, and the field of the part `store` holds the same `requires`

#### Scenario: A requirement that the store refuses

- **WHEN** a client calls `addField` with the type `component` and an item of `requires` with the name `the image`
- **THEN** the result is an error result with the problem of the store, and the model does not change

### Requirement: The tool query gives the warnings of the component references

The result of `query` SHALL hold in `warnings` one line for each reference of the target that is not valid, with the text of the warning of the validation. For the target `workbench`, the check SHALL use the part `product` as a target model. For the target `product`, it SHALL use no other model. Each field in the result SHALL hold its key `requires` when the field has one.

#### Scenario: A reference that is not valid in the workbench

- **WHEN** a field of the workbench names a component of the product whose field `image` has the label `picture`, and a client calls `query` for the target `workbench`
- **THEN** `warnings` holds the line of that reference, and the field in `componentTypes` holds its `requires`

#### Scenario: A valid reference into the product

- **WHEN** the same field names a component of the product that meets the requirement
- **THEN** `warnings` holds no line for that reference
