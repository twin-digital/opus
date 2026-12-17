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
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `editScript`, `editView`, `removeScript`, `removeView`, `readInputMap`, `checkInputMap`, `writeInputMap`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, `removeAsset`, `addPackage`, `removePackage`, `playTest`, `keepPlayTest`, `listPlayTests`, `readPlayTest`, `removePlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, `readProjectFile`, and `reply` in that order, and no other tool, and `playTest`, `listPlayTests`, `readPlayTest`, `runPlayTests`, `readGame`, `listProjectFiles`, and `readProjectFile` have the annotation `readOnlyHint` `true`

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

### Requirement: The tool server makes the IDs of new things

The tools `addComponentType`, `addField`, `addEntity`, `addAsset`, and `addComponent` SHALL make each new ID with the prefix of its kind and a new UUID in lowercase, and SHALL give the IDs in the result. A change tool SHALL NOT take a new ID from the client.

#### Scenario: A new component type with fields

- **WHEN** a client calls `addComponentType` with the label `Flicker` and the fields `rate` of type `number` and `on` of type `boolean`
- **THEN** the result gives an ID with the prefix `ct_` and two field IDs with the prefix `fld_`, and the part of the target holds the new component type with the fields in that order

#### Scenario: A bytes field and an asset field

- **WHEN** a client calls `addField` with the label `picture`, the type `bytes`, and `accept: ["image/*"]`, and then `addField` with the label `sheet`, the type `asset`, and `requires` with the ID of a component type
- **THEN** each result gives a field ID with the prefix `fld_`, and the definition holds `picture` with its `accept` and `sheet` with its `requires`

#### Scenario: A new component

- **WHEN** a client calls `addComponent` with an entity and a component type
- **THEN** the result gives an ID with the prefix `c_`, and the entity holds the new component at the end of its components

#### Scenario: A new asset

- **WHEN** a client calls `addAsset` for the target `product` with one component of the type `Image` whose field `bytes` holds a hash of the byte index
- **THEN** the result gives an ID with the prefix `a_` and one component ID with the prefix `c_`, and the part `product` holds the new asset at the end of its assets

### Requirement: The change tools

Each change tool SHALL send the store input of the same name: `addComponentType` sends `add-component-type`, and so on for `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addAsset`, `removeAsset`, `addComponent`, `removeComponent`, `setField`, and `clearField`. `setEnabled` SHALL send `set-entity-enabled` for an entity ID, `set-asset-enabled` for an asset ID, and `set-component-enabled` for a component ID.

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

### Requirement: A removal names the scripts and views that it affects

When `removeComponentType` or `removeField` is accepted, and a script sidecar or a view sidecar of the target names the removed component type, or maps a prop to the removed field, the result SHALL hold `warnings` with one line for each such sidecar.

#### Scenario: A field that a view uses

- **WHEN** a client removes the field `count` of `Counter`, and the sidecar `Count.view.json` of the product maps the prop `count` to that field
- **THEN** the result holds `ok: true` and the warning `The view Count maps the prop count to the removed field.`

### Requirement: The tool query gives the model of the target

The tool `query` SHALL give one JSON object with `componentTypes` (each with its ID, label, fields, scripts, views, and number of components), `entities`, and `assets` (each in the model order, with its components and their field values). The optional argument `componentType` SHALL limit the result to that component type, to the entities and the assets that have a component of it, and to their components of it. design.md, "The result of query", gives the form.

#### Scenario: The product

- **WHEN** the workbench runs with the model, the views, and the scripts of the sample product, and a client calls `query` for the target `product`
- **THEN** the result holds the component types `Counter`, `Color`, `Image`, and `Sprite`, the view `Count` and the script `Count` under `Counter`, the view `ClearColor` and the script `Color` under `Color`, the view `Sprite` under `Sprite`, no view and no script under `Image`, the one entity of the sample product with its two components in their order, and an empty list `assets`

#### Scenario: One component type

- **WHEN** a client calls `query` for the target `product` with `componentType` set to the ID of `Color`
- **THEN** the result holds only the component type `Color`, and the entity of the sample product with only its `Color` component, and no asset

#### Scenario: A component type that does not exist

- **WHEN** a client calls `query` with a `componentType` that no component type of the target has
- **THEN** the result is an error result that names the ID

#### Scenario: One component type of an asset

- **WHEN** the target holds one asset with an `Image` component, and a client calls `query` with `componentType` set to the ID of `Image`
- **THEN** the result holds the component type `Image` with `components: 1`, no entity, and the asset with its `Image` component

### Requirement: The tools readScript and readView give the code and the sidecar

The tool `readScript` SHALL give the text of `scripts/<name>.ts` and of `scripts/<name>.script.json` of the code part of its target. The tool `readView` SHALL give the text of `views/<name>.tsx` and of `views/<name>.view.json`. A name SHALL match `^[A-Za-z][A-Za-z0-9]*$`. The tools SHALL read no file of the disk. A target with no such folder SHALL give an error result.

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

#### Scenario: The state and not the disk

- **WHEN** a write of a wish changed `Count.ts` in the part `product-code`, and the file on the disk still has the text before it
- **THEN** `readScript` for `Count` gives the text of the part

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

### Requirement: The tool query gives the keys of each field

Each field in the result of `query` SHALL have its ID, its label, its type, and its key `accept` or `requires` when the field has one. The number of components of a component type SHALL count the components of the entities and of the assets.

#### Scenario: A bytes field

- **WHEN** the component type `Image` of the target has the field `bytes` of type `bytes` with `accept: ["image/*"]`, and a client calls `query`
- **THEN** the field `bytes` of `Image` in the result holds `accept: ["image/*"]`

#### Scenario: A model with an asset

- **WHEN** the target holds one entity with no `Image` component and one asset with an `Image` component, and a client calls `query`
- **THEN** the result holds the entity and the asset, and the number of components of `Image` is 1

### Requirement: The tool query gives the uses of each asset

Each asset in the result of `query` SHALL have `uses`: the number of `asset` field values, of `asset-list` items, and of `image-list` items of the entities and of the other assets of the target that name it, an `image-list` item by its `candidate`. A value of an `image-list` field SHALL NOT have the key `bytes`.

#### Scenario: An asset that a sprite uses

- **WHEN** the target holds an asset `ring` and one entity whose `Sprite` component names `ring` in its field `image`, and a client calls `query`
- **THEN** the asset `ring` in the result has `uses: 1`

#### Scenario: An asset with no use

- **WHEN** the target holds an asset that no `asset` field names, and a client calls `query`
- **THEN** that asset in the result has `uses: 0`

#### Scenario: An asset in a list and in an asset field

- **WHEN** the target `workbench` holds the asset `first`, the `asset-list` field `outputs` of an entity names `first`, and the `asset` field `picked` of the same component names `first`, and a client calls `query`
- **THEN** the asset `first` in the result has `uses: 2`

#### Scenario: Two items of one candidate

- **WHEN** the target `workbench` holds the asset `first`, two items of the `image-list` field `images` of an entity name `first` as `candidate`, and a client calls `query`
- **THEN** the asset `first` in the result has `uses: 2`, and the field `images` has its value and no key `bytes`

### Requirement: The tool query gives the byte index entry of each bytes value

Each value of a `bytes` field in the result of `query`, of an entity or of an asset, SHALL have the key `bytes`: the entry of that hash in the byte index of the target (`mediaType`, `size`, and for an image with a size `width` and `height`), or `null` when the byte index has no entry. A value of a different field type SHALL NOT have the key `bytes`.

#### Scenario: A hash with an entry

- **WHEN** the byte index of the product holds the hash `H` of a PNG of 64 by 64 pixels, an asset holds `H` in its field `bytes`, and a client calls `query` for the target `product`
- **THEN** the field `bytes` of that asset has the value `H` and `bytes` with `mediaType: "image/png"`, the size of the file, `width: 64`, and `height: 64`

#### Scenario: A field of a different type

- **WHEN** a client calls `query` for the target `product` of the sample product
- **THEN** the field `color` of the `Color` component has its value and no key `bytes`

### Requirement: The tool query gives the asset file of each bytes value of an asset

Each value of a `bytes` field of an asset in the result of `query` SHALL have the key `file`: the path of the asset file of that value in the model folder of the target. The key SHALL be absent when the value has no asset file, and for a value of an entity.

#### Scenario: An imported file

- **WHEN** the designer imports `Hero.png`, and a client calls `query` for the target `product` after the asset file is written
- **THEN** the field `bytes` of the new asset has `file` `assets/hero.png`

#### Scenario: A value of an entity

- **WHEN** an entity holds a hash in a `bytes` field, and a client calls `query`
- **THEN** that field has no key `file`

### Requirement: The tool putImage keeps an image from a grid of pixels

The tool `putImage` with `pixels` SHALL make a PNG with 8-bit RGBA from a `palette` (one character for each color) and `rows` (one string for each row of pixels), each pixel repeated `scale` times on each side, and SHALL keep it in the byte storage of the target. The result SHALL give the hash and the byte index entry. The same arguments SHALL give the same hash.

#### Scenario: A ring of 16 by 16 pixels

- **WHEN** a client calls `putImage` for the target `product` with a palette of three colors, 16 rows of 16 characters, `scale: 4`, and `name: "iron-ring"`
- **THEN** the result is `ok` with a hash of the form `sha256-<64 hex digits>`, `mediaType: "image/png"`, `width: 64`, and `height: 64`, and the byte index of the product holds the hash

#### Scenario: The same grid again

- **WHEN** a client calls `putImage` two times with the same `pixels`
- **THEN** both results give the same hash

#### Scenario: A transparent pixel

- **WHEN** the palette maps `.` to `transparent`, and a row holds `.`
- **THEN** that pixel of the PNG has the alpha value 0

### Requirement: The tool putImage keeps an SVG image

The tool `putImage` with `svg` SHALL keep the UTF-8 bytes of the text in the byte storage of the target with the media type `image/svg+xml`. The text SHALL start with an `<svg` start tag, after white space and an optional XML declaration. The whole start tag, up to its `>`, SHALL end in the first 1000 bytes, so that the byte index finds `image/svg+xml` for the same bytes. The tag SHALL have the SVG namespace, and `viewBox` or both `width` and `height`.

#### Scenario: An SVG ring

- **WHEN** a client calls `putImage` for the target `product` with `svg` set to `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="24" fill="none" stroke="#8a8f98" stroke-width="8"/></svg>`
- **THEN** the result is `ok` with `mediaType: "image/svg+xml"`, and the byte index of the product holds the hash

### Requirement: The tool putImage refuses an image that is not correct

The tool `putImage` SHALL give an error result and SHALL keep no bytes for arguments that break a rule of design.md "The limits of putImage", and for a call that does not have exactly one of `pixels` and `svg`. The error SHALL name the argument, and for a pixel its row and its column.

#### Scenario: A character that the palette does not have

- **WHEN** a client calls `putImage` with a palette of `.` and `a`, and the third row holds `b` at the fifth character
- **THEN** the result is an error result that names `pixels.rows`, row 3, column 5, and the character `b`, and the byte index has no new entry

#### Scenario: A script in SVG

- **WHEN** a client calls `putImage` with SVG text that holds a `<script>` element
- **THEN** the result is an error result that names `svg` and the script, and the byte index has no new entry

#### Scenario: A script that a browser runs

- **WHEN** a client calls `putImage` with SVG text that holds one of: a prefixed element `<x:script xmlns:x="http://www.w3.org/2000/svg">`; an attribute `onload ="…"` with white space before `=`; `href="&#106;avascript:…"`; a `foreignObject` that holds an `iframe` with `srcdoc`; an `animate` that sets `href`
- **THEN** each call gives an error result that names `svg` and the item, and the byte index has no new entry

#### Scenario: An external load

- **WHEN** a client calls `putImage` with SVG text that holds an `image` element, a `use` whose `href` does not start with `#`, a `style` element, or a `url(` whose argument does not start with `#`
- **THEN** the result is an error result that names `svg` and the item

#### Scenario: A start tag that ends after byte 1000

- **WHEN** a client calls `putImage` with SVG text whose `<svg` start tag ends at byte 1001
- **THEN** the result is an error result that names `svg` and the limit, and the byte index has no new entry

#### Scenario: A start tag that ends at byte 1000

- **WHEN** a client calls `putImage` with SVG text whose `<svg` start tag ends at byte 1000
- **THEN** the result is `ok` with `mediaType: "image/svg+xml"`

#### Scenario: Both forms

- **WHEN** a client calls `putImage` with `pixels` and `svg`
- **THEN** the result is an error result that says that the call needs exactly one of `pixels` and `svg`

### Requirement: putImage writes through the byte storage of the target and sends no input of the wish

The tool server SHALL take the byte storage of each target as an option. `putImage` SHALL send no input of the store of the target. When the target has no byte storage, or the wish session is closed, `putImage` SHALL give an error result and SHALL keep no bytes. The name SHALL be the name of a new asset file of a value that had no asset file. A new version of a value SHALL keep the name of its file.

#### Scenario: A target with no byte storage

- **WHEN** the tool server has no byte storage for the target `workbench`, and a client calls `putImage` for `workbench`
- **THEN** the result is an error result with the text `The workbench has no byte storage.`

#### Scenario: The name of the asset file

- **WHEN** a client calls `putImage` with `name: "iron-ring"` and `pixels`, and then `addAsset` with an `Image` component that holds the hash
- **THEN** the product model folder holds `assets/iron-ring.png` with the bytes of the hash

#### Scenario: A new version keeps the name

- **WHEN** a client calls `putImage` with `name: "iron-ring"` and `pixels`, then `addAsset` with the hash, then `putImage` with `name: "other"` and `svg`, then `setField` with the SVG hash
- **THEN** the product model folder holds `assets/iron-ring.svg` with the SVG text, and holds no `assets/iron-ring.png` and no `assets/other.svg`

#### Scenario: No input of the wish

- **WHEN** a client calls `putImage`
- **THEN** the record of the hub holds no input with the wish ID as its source for that call

### Requirement: addComponent adds a component to an entity or to an asset

The tool `addComponent` SHALL take exactly one of `entity` and `asset`, and SHALL send one `add-component` input with that key. A call with both keys or with neither key SHALL give an error result and SHALL send no input.

#### Scenario: A component of an asset

- **WHEN** a client calls `addComponent` with an asset and the component type `Image`
- **THEN** the hub applies one `add-component` input, and the asset holds the new component at the end of its components

#### Scenario: Both keys

- **WHEN** a client calls `addComponent` with an entity and an asset
- **THEN** the result is an error result that names the arguments `entity` and `asset`, and no input is sent

### Requirement: One undo removes each asset change of a wish

Each call of `addAsset`, `removeAsset`, `addComponent`, `removeComponent`, `setField`, `clearField`, and `setEnabled` for an asset or a component of an asset SHALL send one input with the wish ID as its source. A rewind to the sequence number before that input SHALL remove the change and SHALL keep the earlier changes.

#### Scenario: An undo of a new version of an image

- **WHEN** a client makes the asset `ring` with the PNG hash `H1`, then calls `putImage` with SVG text that gives `H2`, then `setField` of the field `bytes` of `ring` with `H2`, and then a rewind to the sequence number before that `setField`
- **THEN** the field `bytes` of `ring` holds `H1` again, and the asset `ring` stays

### Requirement: readScript and readView say when the last change was a hand edit

The result of `readScript` and `readView` SHALL hold `changedBy`: `wish` when the last input that changed a checked file (for a script, only the code file) at the position of the hub came from a wish session, `person` when it came from an other source, and `start` when no input in the record changed them (also when the record lost its first inputs). With `person`, `warnings` SHALL hold `The <script|view> <name> has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

#### Scenario: A hand edit after a write

- **WHEN** a wish writes `Count.ts`, a person then edits `Count.ts` in a text editor, the storage takes the edit as the input 14, and a client calls `readScript` for `Count`
- **THEN** the result holds the hand edit, `changedBy: "person"`, and the warning `The script Count has a hand edit (input 14). Keep each hand edit that the wish does not change.`

#### Scenario: A rewind past the hand edit

- **WHEN** a client then rewinds to the position after the write and before the hand edit, and calls `readScript` for `Count`
- **THEN** the result holds the code of the write, `changedBy: "wish"`, and no warning

#### Scenario: Code from the start

- **WHEN** the workbench starts, and no input changes `Color.ts`
- **THEN** `readScript` for `Color` holds `changedBy: "start"` and no warning

#### Scenario: A hand edit and then a wish of a component type

- **WHEN** a person edits `Color.ts`, the designer changes the stored wish of `Color` in the panel and sends it, the start of the wish writes `Color.script.json` with the new text, and the agent calls `readScript` for `Color`
- **THEN** the result holds `changedBy: "person"` and the warning `The script Color has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

#### Scenario: A new stored wish with no hand edit

- **WHEN** no person edited `Color.ts`, the designer sends a new stored wish of `Color`, and the agent calls `readScript` for `Color`
- **THEN** the result holds no warning

### Requirement: query and the removal warnings use the scripts and the views of the state

The tool `query` SHALL find the scripts and the views of each component type in the sidecars of the code part of its target, not in the files. The warnings of `removeComponentType` and `removeField` SHALL use the same sidecars. A sidecar of the part that does not parse SHALL give the warning `The sidecar <file> is skipped: <reason>`.

#### Scenario: A new script of a wish

- **WHEN** a wish writes the script `Hold` for the component type `Sprite`, and a client calls `query` for the target `product` before the storage writes the files
- **THEN** the component type `Sprite` in the result holds the script `Hold` with its props

#### Scenario: A sidecar that does not parse

- **WHEN** a person saves `Count.script.json` with the text `{`, the state takes it, and a client calls `query`
- **THEN** `warnings` holds a line that starts with `The sidecar Count.script.json is skipped:`, and `Counter` has no script

#### Scenario: A removal warning for a view of a wish

- **WHEN** a wish writes the view `Pulse` for `Image` with a sidecar that maps the prop `bytes` to the field `bytes`, and before the storage writes the files a client removes the field `bytes` of `Image`
- **THEN** the result holds the warning `The view Pulse maps the prop bytes to the removed field.`

### Requirement: The tool reply keeps the answer of the agent

The tool `reply` SHALL take `text` (1 to 4000 characters), `changes` (at most 50 items, each with `target` `product` or `workbench` and `text` of 1 to 500 characters), and `assumptions` (at most 20 texts of 1 to 500 characters). It SHALL send no input. When the wish session is closed, it SHALL give the error result `The wish session is closed.` and keep no answer. When its check passes, the wish session SHALL keep the answer in place of an earlier answer, and the result SHALL give the answer.

#### Scenario: An answer of a wish that changed the product

- **WHEN** a wish set a field of the product, and the agent calls `reply` with the text `The color fill flickers.`, one change with the target `product`, and the assumption `Two times a second.`
- **THEN** the result is not an error, the session keeps that answer, and the record holds no new input

#### Scenario: A reply after the session closed

- **WHEN** a wish session is closed, and the agent calls `reply` with a correct answer
- **THEN** the result is the error `The wish session is closed.`, and the session keeps no answer

#### Scenario: Arguments that are not correct

- **WHEN** the agent calls `reply` with an empty text, or with 21 assumptions
- **THEN** the result is an error with the problem of the argument, and the session keeps no answer

### Requirement: The tool reply checks the targets against the changes of the wish

The check SHALL use the live inputs whose source is the wish, except try inputs. A change with a target on which the wish made no change SHALL give the error `The reply tags a change "<tag>", but the wish made no change of the target <target>.` A target on which the wish made a change and that no change of the answer names SHALL give the error `The wish changed the target <target>, but the reply tags no change "<tag>".` The tag of `product` is `game`, and the tag of `workbench` is `workbench`.

#### Scenario: A tag with no change

- **WHEN** a wish changed only the product, and the agent calls `reply` with a change of the target `workbench`
- **THEN** the result is the error `The reply tags a change "workbench", but the wish made no change of the target workbench.`, and the session keeps no answer

#### Scenario: A change with no tag

- **WHEN** a wish wrote a script of the workbench and set a field of the product, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

#### Scenario: A wish with no change

- **WHEN** a wish made no change, and the agent calls `reply` with no change
- **THEN** the result is not an error

### Requirement: A change after the reply removes the answer

When the hub accepts an input of the wish whose type does not start with `agent/` after the session kept an answer, the session SHALL remove the answer. An `agent/ask` or `agent/approve` of the wish SHALL not remove it. The session SHALL also give no answer when the live inputs of the wish no longer pass the check of the targets for that answer (for example after a rewind). The agent SHALL then call `reply` again to give an answer.

#### Scenario: A write after the reply

- **WHEN** the agent calls `reply`, and then calls `writeScript`, which the hub accepts
- **THEN** the session keeps no answer

#### Scenario: A rewind after the reply

- **WHEN** the agent calls `reply` with a change of the target `product`, and a rewind then removes the input of the wish that changed the product
- **THEN** the session keeps no answer

#### Scenario: A request after the reply

- **WHEN** the agent calls `reply`, and the wish then sends `agent/ask` that the hub accepts
- **THEN** the session keeps its answer

### Requirement: readScript finds a hand edit that a restart kept

A script with `changedBy` equal to `start`, whose sidecar has `wishCode`, whose last input of the sidecar (if any) is not from a wish, and whose `wishCode` is not the code mark of its stored wish and its code, SHALL get the warning `The script <name> has a hand edit. Keep each hand edit that the wish does not change.`

#### Scenario: A hand edit before a restart

- **WHEN** a person edits `Color.ts`, the workbench stops and starts again, and a client calls `readScript` for `Color`, whose sidecar holds a `wishCode` that is not the code mark of its stored wish and the new code
- **THEN** the result holds `changedBy: "start"` and the warning `The script Color has a hand edit. Keep each hand edit that the wish does not change.`

### Requirement: The change tools take an asset-list field

The tools `addField` and `addComponentType` SHALL take a field of the type `asset-list`, with an optional `requires` that is the ID of a component type. `setField` SHALL take a list of asset IDs as the value of an `asset-list` field, and `addEntity`, `addAsset`, and `addComponent` SHALL take it in the values of a new component. The store checks each value.

#### Scenario: A field of candidates in the workbench

- **WHEN** a client calls `addField` for the target `workbench` with the type `asset-list` and `requires` the ID of the type `Image` of the workbench
- **THEN** the result is `ok`, and the field of the part `store` has the type `asset-list` and the same `requires`

#### Scenario: A list of two workbench assets

- **WHEN** a client calls `setField` for the target `workbench` with that field and the IDs of two assets of the workbench with an `Image` component
- **THEN** the hub applies one `store/set-field` input, and the field holds the two IDs in that order

#### Scenario: An asset of the other model

- **WHEN** a client calls `setField` for the target `workbench` with that field and the ID of an asset of the product
- **THEN** the result is an error result with the problem of the store that names the ID, and the record holds no new input

#### Scenario: A removal of an asset in a list

- **WHEN** a client calls `removeAsset` for an asset that an item of an `asset-list` field names
- **THEN** the result is an error result with the problem of the store that names the entity and the field, and the record holds no new input

### Requirement: A package input counts as a change of its target

For the check of the targets of the tool reply, a `packages/add` or `packages/remove` of the wish SHALL count as a change of the target of its `side`.

#### Scenario: A package of the product

- **WHEN** a wish added `noise` to the product and changed nothing else, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is not an error

#### Scenario: A package with no tag

- **WHEN** a wish added `png` to the workbench, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

### Requirement: The change tools take an image-list field

The tools `addField` and `addComponentType` SHALL take a field of the type `image-list`. `setField` SHALL take a list of image items as the value of an `image-list` field, and `addEntity`, `addAsset`, and `addComponent` SHALL take it in the values of a new component. The schema of a value SHALL describe the item form. The store checks each value.

#### Scenario: A field of images in the workbench

- **WHEN** a client calls `addField` for the target `workbench` with the type `image-list`
- **THEN** the result is `ok`, and the field of the part `store` has the type `image-list`

#### Scenario: A list of two items

- **WHEN** a client calls `setField` for the target `workbench` with that field and two items whose images have entries in the byte index `bytes`, the first with a `candidate` of the workbench
- **THEN** the hub applies one `store/set-field` input, and the field holds the two items in that order

#### Scenario: An item with no entry

- **WHEN** a client calls `setField` with an item whose image has no entry in the byte index of the target
- **THEN** the result is an error result with the problem of the store that names the index and the hash, and the record holds no new input

#### Scenario: A removal of a candidate

- **WHEN** a client calls `removeAsset` for an asset that the `candidate` of an item names
- **THEN** the result is an error result with the problem of the store that names the entity, the field, and the index, and the record holds no new input

### Requirement: The agent can make a smooth field

The tools `addField` and `addComponentType` SHALL take the optional key `smooth` (`true` or `false`) for each new field, and SHALL put it in the definition of the field. The description of the key SHALL say that only a `number` field has it, and that a renderer draws a smooth value between two ticks. When the store refuses the key, the result SHALL be an error result with the problem of the store.

#### Scenario: A smooth field

- **WHEN** a client calls `addField` with the label `x`, the type `number`, and `smooth: true`
- **THEN** the result gives a field ID with the prefix `fld_`, and the definition of the target holds `x` with `smooth: true`

#### Scenario: A component type with a smooth field

- **WHEN** a client calls `addComponentType` with the label `Ball` and the fields `x` of type `number` with `smooth: true` and `name` of type `string`
- **THEN** the part of the target holds `x` with `smooth: true` and `name` with no key `smooth`

#### Scenario: A smooth string field

- **WHEN** a client calls `addField` with the type `string` and `smooth: true`
- **THEN** the result is an error result that names `smooth` and the type `number`, and the part of the target does not change

### Requirement: The tool query gives the name of each asset

Each asset in the result of `query` SHALL have `name`, the name of the asset by the rule of the requirement "The name field of an asset" of `wishem/core/store`, when the asset has a name. An asset with no name SHALL NOT have the key `name`. The argument `componentType` SHALL NOT change the name: the name comes from all the components of the asset.

#### Scenario: An asset with a name

- **WHEN** the target holds the asset `ring` whose `Name` component holds `Gold ring`, and a client calls `query`
- **THEN** the asset `ring` in the result has `name: "Gold ring"`

#### Scenario: An asset with no name

- **WHEN** the target holds an asset with only an `Image` component, and a client calls `query`
- **THEN** that asset in the result has no key `name`

#### Scenario: A filter that hides the Name component

- **WHEN** the asset `ring` has an `Image` component and a `Name` component that holds `Gold ring`, and a client calls `query` with `componentType` set to the ID of `Image`
- **THEN** the asset `ring` in the result has only its `Image` component and `name: "Gold ring"`

### Requirement: The tool server times each tool call

The tool server SHALL record one row for each tool call of an open wish session: the tool name, the start time, the duration in ms, the time of the code checks of the call in ms, and whether the result is an error. The session SHALL keep at most 2000 rows and count the rows that it drops. A call that throws SHALL also get a row, as an error. A call that the MCP layer refuses before the handler runs, because its arguments do not fit the schema, gets no row.

#### Scenario: A read and a write

- **WHEN** the agent calls `readScript` and then `writeScript` in one wish session
- **THEN** the session gives two rows in that order: `readScript` with a check time of 0, and `writeScript` with a check time of more than 0 and not more than its duration

#### Scenario: A refused write

- **WHEN** a call of `writeScript` gives problems and writes nothing
- **THEN** its row is an error and has the time of its check

#### Scenario: Arguments that fail the schema

- **WHEN** a call of `readScript` has an argument that does not fit the schema of the tool
- **THEN** the MCP layer refuses it, and the session gets no row for it

#### Scenario: More than 2000 calls

- **WHEN** a session gets 2003 tool calls
- **THEN** it gives the first 2000 rows and the count 3 of dropped rows

### Requirement: The check time of a call counts each code check of the call

The check time of a tool call SHALL be the sum of the durations of each code check that the call starts, from its request to the checker to its result or its error, also the time in the queue of the checker. A call that starts no code check SHALL have a check time of 0.

#### Scenario: A check that waits in the queue

- **WHEN** a call of `checkView` waits 200 ms in the queue of the checker, and its check then takes 300 ms
- **THEN** the check time of its row is at least 500 ms

#### Scenario: A check that fails

- **WHEN** a code check of a call of `writeScript` ends with a `CodeCheckError` after 100 ms
- **THEN** the check time of its row is at least 100 ms

### Requirement: A script or a view that the wish added and removed is no change of its target

For the check of the targets of the tool `reply`, an input of a code part of the wish SHALL count as no change of its target when each path that it sets is a try path. Such an input is a try input. A try path is a path that the code part did not have before the first accepted input of the wish session that set it, and that the last live input of the wish that sets it sets to `null`.

#### Scenario: A try view of the workbench

- **WHEN** a wish writes the view `TryCompare` of the workbench, removes it with `removeView`, and writes the script `Count` of the product, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is not an error, and a `reply` with a change of the target `workbench` gives the error `The reply tags a change "workbench", but the wish made no change of the target workbench.`

#### Scenario: The removal of a view that was there before the wish

- **WHEN** the workbench has the view `Old` before the wish, a wish removes it with `removeView` and changes nothing else, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

#### Scenario: A view that was there before the wish is removed two times

- **WHEN** the workbench has the view `Old` before the wish, the wish removes `Old`, writes `Old` again, and removes it again, and the agent calls `reply` with no change
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

### Requirement: A tool result gives the held fault

When the hub accepts the input of a tool call, and the part `update` holds a fault after the input, the result SHALL hold `fault`: the `script`, the `event`, the `entity`, the `component`, the `message`, and the `seq` of that fault. The `seq` of the fault SHALL be the input that caused it. The rule SHALL apply to each change tool, to `writeScript`, to `writeView`, and to each other tool that sends one input.

#### Scenario: The input stops a script

- **WHEN** the hub accepts the input of a change tool, and a handler of a script faults at that input
- **THEN** the result holds `fault` with the keys `script`, `event`, `entity`, `component`, `message`, and `seq`, and `seq` of `fault` is the `seq` of the result

#### Scenario: A reload keeps an earlier fault

- **WHEN** the part `update` holds a fault of the input 88, and the agent calls `writeScript`, which the hub accepts as the input 95
- **THEN** the result holds `seq` 95 and `fault` with `seq` 88

#### Scenario: No fault

- **WHEN** the part `update` holds no fault after the input
- **THEN** the result has no key `fault`

### Requirement: putImage for the workbench also keeps the bytes in the product

With the target `workbench`, when the tool server also has the byte storage of the product, `putImage` SHALL keep the bytes in the byte storage of the workbench and then in the byte storage of the product, with the same media type and name. When the second put refuses or throws, the result SHALL be the error result of that put. When the two puts give different hashes, the result SHALL be the error result `The byte storages gave different hashes for the same image.`

#### Scenario: A workbench image is in the byte index of the product

- **WHEN** a workbench with a product runs, and a client calls `putImage` for `workbench` with `pixels`
- **THEN** the part `bytes` and the part `product-bytes` each hold an entry for the hash of the result

#### Scenario: A pure handler writes a workbench image into the product

- **WHEN** a client calls `putImage` for `workbench`, and a pure handler of a workbench script then writes the hash through a reference into a `bytes` field of a product asset
- **THEN** the store `product` applies the write, the part `update` holds no fault, and the product asset holds the hash

#### Scenario: The product put fails

- **WHEN** a client calls `putImage` for `workbench`, the workbench put keeps the bytes, and the product put refuses them
- **THEN** the result is the error result of the product put

#### Scenario: A workbench with no product

- **WHEN** the tool server has no byte storage for the product, and a client calls `putImage` for `workbench`
- **THEN** the bytes go only into the byte storage of the workbench, and the result is not an error

### Requirement: The result of reply gives the held fault

When the part `update` holds a fault, the result of a `reply` that keeps the answer SHALL hold `fault` with the keys of a tool result. The result SHALL NOT be an error result, and the session SHALL keep the answer. The tool description of `reply` SHALL tell the agent to name the fault and the button Resume in the text of its reply.

#### Scenario: A reply while a script is stopped

- **WHEN** the part `update` holds a fault of the script `ArtGenerator`, and the agent calls `reply` with a correct answer
- **THEN** the result is not an error, it holds the answer and `fault` with the script `ArtGenerator`, and the session keeps the answer

#### Scenario: A reply with no fault

- **WHEN** the part `update` holds no fault, and the agent calls `reply` with a correct answer
- **THEN** the result holds the answer and no key `fault`

### Requirement: The tool readPipeline gives the pipeline of an image asset

The tool `readPipeline` SHALL take the optional arguments `asset`, `wait`, and `timeout`. With `asset`, it SHALL give the `PipelineView` of that asset of the product, with the settings of each stage by name, and with the label, the hash, the size, and the notes of each picture of `output` and of `runs`. With no `asset`, it SHALL give one line for each image asset: the asset, its file, its size, the number of stages, and `settled`. It SHALL send no input. It is read only.

#### Scenario: An imported image

- **WHEN** a client calls `readPipeline` for an imported image asset
- **THEN** the result has the one stage `File`, `result` with one picture in `output`, and the record holds no new input of the wish

#### Scenario: The list

- **WHEN** the product has two image assets and one sound asset, and a client calls `readPipeline` with no argument
- **THEN** the result has two lines

#### Scenario: An asset that is not an image

- **WHEN** a client calls `readPipeline` for an asset with no picture
- **THEN** the result is an error result that names the argument `asset`

### Requirement: readPipeline can wait for a settled pipeline

With `asset` and `wait` `true`, `readPipeline` SHALL give its result when `settled` of the pipeline is `true`, and at the latest after `timeout` seconds, with the pipeline of that time. `timeout` SHALL be a number from 1 to 900, with the default 60. With `wait`, the tool SHALL also wait for the pipeline entity of an image asset that has none yet. It SHALL send no input.

#### Scenario: A read after a change

- **WHEN** a client calls `setResult` with a new size, and then `readPipeline` with `wait` `true`
- **THEN** the result has `settled` `true`, and the active picture has the new size

#### Scenario: A pipeline that does not settle

- **WHEN** the task of a stage works for longer than `timeout`
- **THEN** the result comes after `timeout` seconds and has `settled` `false`

#### Scenario: A new asset of addAsset

- **WHEN** a client calls `addAsset` with a component of an image type, and then `readPipeline` for the new asset with `wait` `true`
- **THEN** the result holds the pipeline that the reconciler made

### Requirement: The tool addImageAsset makes an image asset with its pipeline

The tool `addImageAsset` SHALL take `source` (`empty` or `file`), `file` (a hash, only with `file`), and the optional `name`. It SHALL run the plan of the action `newImageAsset` with the source of the wish, and SHALL give the IDs of the asset and of the pipeline entity. The undo of the wish SHALL remove the asset and the pipeline.

#### Scenario: From a picture of putImage

- **WHEN** a client calls `putImage` and then `addImageAsset` with `source` `file` and the hash
- **THEN** the product has a new image asset with that picture, and the workbench has its pipeline with the one stage `File`

#### Scenario: A file with no bytes

- **WHEN** `file` is a hash that no byte storage holds
- **THEN** the result is an error result that names the argument `file`, and the record holds no new input

### Requirement: The tools of the stages

The tools `addStage`, `removeStage`, `moveStage`, `setStage`, `stopStage`, and `selectOutput` SHALL each take `asset` and the arguments of the action of the same name. Each tool SHALL run the plan of its action with the source of the wish, and SHALL give the result of the last input, or the problem of the plan as an error result that names the argument.

#### Scenario: A problem of the plan

- **WHEN** a client calls `moveStage` with `position` 9 for a pipeline of two stages
- **THEN** the result is an error result that names the argument `position`, and the record holds no new input

### Requirement: The tool keepOutput keeps the output of a stage

The tool `keepOutput` SHALL take `asset` and `stage`, and SHALL run the plan of the action `keepOutput` with the source of the wish. It SHALL send no event `run`, and SHALL ask the designer no question. A problem of the plan SHALL be an error result that names the argument `stage`.

#### Scenario: A stage that costs money

- **WHEN** a stage whose script has a secret is out of date and has an output, and a client calls `keepOutput` for it
- **THEN** the record holds one `store/write-fields` input of the wish and no `update/send` input, the tool asks no question, and `readPipeline` gives `outOfDate` `false` for the stage

#### Scenario: A stage that is not out of date

- **WHEN** a client calls `keepOutput` for a current `File` stage
- **THEN** the result is an error result that names the argument `stage`, and the record holds no new input

### Requirement: The arguments of the tools of the stages

`stage` SHALL be the name or the component ID of a stage. `stage` of `runStage` and of `stopStage` SHALL be optional: with no `stage`, the tool SHALL act on the pipeline component. `type` of `addStage` SHALL be the label or the ID of a stage type. `settings` of `setStage` SHALL map the name of a setting to its value, and `null` SHALL clear the setting.

#### Scenario: A stage by its name

- **WHEN** a client calls `setStage` with `stage` `Flip 2`
- **THEN** the tool changes the stage with that name

### Requirement: The tool setResult sets the result of the pipeline

The tool `setResult` SHALL take `asset` and the optional `width`, `height`, `blank`, and `pick`, each a value or `null`, and SHALL run the plan of the action `setResult` with the source of the wish. `pick` SHALL be a label or a hash of a picture of the input of the pipeline component.

#### Scenario: The size

- **WHEN** a client calls `setResult` with `width` 16 and `height` 16
- **THEN** the size of the pipeline is 16 by 16, and the active picture has that size after the pipeline is settled

#### Scenario: A pick by a label

- **WHEN** the last stage `Generate` has three pictures in its output, and a client calls `setResult` with `pick` `Generate 1.3`
- **THEN** `pick` of the pipeline component is the hash of that picture

### Requirement: The tools of the stages change the pipeline

The tools of the stages SHALL change only the pipeline of `asset`, and one undo of the wish SHALL remove each change of them.

#### Scenario: A step and a setting

- **WHEN** a client calls `addStage` with the type `Flip`, and then `setStage` with `stage` `Flip` and `settings` `{ "axis": "vertical" }`
- **THEN** the pipeline has the stage `Flip` as its last stage, and its setting `axis` is `vertical`

#### Scenario: The last stage is removed

- **WHEN** a client calls `removeStage` for the one stage of a pipeline
- **THEN** the pipeline has no stage, and after the pipeline is settled the active picture is the blank picture

#### Scenario: The undo of the wish

- **WHEN** a wish added a stage to the pipeline of `hero`, and the designer undoes the wish
- **THEN** the pipeline of `hero` has its stages from before the wish, and the asset has the picture from before the wish

### Requirement: The tool runStage runs a stage and waits

The tool `runStage` SHALL take `asset`, the optional `stage`, the optional `values`, and the optional `wait` (default `true`). It SHALL send the event `run` with the values. With `wait`, it SHALL give its result when the pipeline is settled or a task of the pipeline failed, with the pipeline as `readPipeline` gives it, and at the latest after the time limit of the task of the stage and 30 seconds. It SHALL refuse a component whose task works.

#### Scenario: A run of a stage that failed

- **WHEN** the last run of a stage failed, and a client calls `runStage` for it
- **THEN** the result holds the pipeline with `settled` `true`, the stage is not out of date, and each stage after it that does not cost money ran

#### Scenario: A failed run

- **WHEN** the run fails with `The file is not a PNG.`
- **THEN** the result holds the pipeline, and the stage has the status `failed` with that error

### Requirement: runStage asks the designer before a run that costs money

For a stage whose stage type has a secret, `runStage` SHALL ask the designer before it sends the event: `Run <stage> of <file of the asset>? This stage costs money.`, and with a price sentence: for a `Generate` stage, `The price is about $<price>.` with the estimate of `generatePrice`, or `The price is not known.` for a size with no row in the price table; for each other stage type, `The price is about $<price>.` with `cost` of the sidecar, and no price sentence when the stage type has no `cost`. With no approval, the result SHALL be an error result with `The designer did not approve the run.`, and the tool SHALL send no input. Each run SHALL ask. No other tool SHALL send the event `run`.

#### Scenario: An approval

- **WHEN** a client calls `runStage` for a stage whose script has the secret `pixellab`, and the designer approves
- **THEN** the record holds one `update/send` input of the wish, and the task of the stage starts

#### Scenario: A refusal

- **WHEN** the designer does not approve
- **THEN** the result is the error result, and the record holds no new input

#### Scenario: A stage that does not cost money

- **WHEN** a client calls `runStage` for a `File` stage
- **THEN** the tool asks no question

### Requirement: The question of runStage is a run request

The question of `runStage` before a run that costs money SHALL be a run request of `agent/ask` (spec `wishem/agent/wish-list`). When the call ends while the request waits, the result SHALL be pending, not an error, and a call with the same `asset` and `stage` SHALL join the wait with no second request.

#### Scenario: A call that ends while the request waits

- **WHEN** a call of `runStage` ends while its run request waits
- **THEN** the result is pending and not an error, and a call with the same `asset` and `stage` sends no second request

### Requirement: An approval applies only to the run of its question

An approval of a question of `runStage` SHALL apply only to the run of its question: the component, the stage, the file, the price, the source hash of the component, and the `values` of the call. A question about an asset with no file path gives the asset ID as the file; a path that appears later SHALL NOT make the file different. When one of them is different directly before `runStage` sends the run, the tool SHALL send no input, SHALL NOT use the approval again, and SHALL give the error result `The run changed after the question to the designer. Call runStage again to ask again.`

#### Scenario: A run that changed after the question

- **WHEN** a call of `runStage` asks for `Generate` and ends pending, the agent changes a setting of the stage, the designer approves, and the agent calls `runStage` again with the same `asset` and `stage`
- **THEN** the result is the error result `The run changed after the question to the designer. Call runStage again to ask again.`, the record holds no `update/send` of the wish, and the next call sends a second `agent/ask`

#### Scenario: The file path appears after the question

- **WHEN** a call of `runStage` asks for `Generate` before the asset has a file path, the path appears, and the designer approves
- **THEN** the tool sends the run, and it sends no second `agent/ask`

### Requirement: No tool changes a type of Wishem

`writeScript`, `editScript`, `writeView`, `editView`, `removeComponentType`, `addField`, and `removeField` SHALL refuse a component type of a stage type of Wishem, and a script or a view with its name, with `The stage type <label> comes with Wishem and cannot be changed. Make a derived stage type.` They SHALL refuse the type `Pipeline` with `The type Pipeline comes with Wishem and cannot be changed.` `readScript` and `readView` SHALL give the code of a type of Wishem.

#### Scenario: A write of the script File

- **WHEN** a client calls `writeScript` with the target `workbench` and the name `File`
- **THEN** the result is an error result with the text of the refusal, and no file changes

#### Scenario: A read of the script Pipeline

- **WHEN** a client calls `readScript` with the target `workbench` and the name `Pipeline`
- **THEN** the result holds the code of the package

### Requirement: The field tools take a list of components

The tools that add a field and that set a field SHALL take the field type `component-list`. `requires` of such a field SHALL be a list of requirement items, as for a `component` field. A value SHALL be a list of component IDs.

#### Scenario: A field of the type component-list

- **WHEN** a client calls `addField` with the type `component-list` and `requires` `[{ "name": "output", "type": "image-list" }]`
- **THEN** the component type has the field with that requirement

### Requirement: The tool addStageType adds a stage type

The tool `addStageType` SHALL take `label`, the optional `each` and `cost` (a number), and `settings`. It SHALL take no argument `run`. It SHALL send one `store/add-component-type` input of the wish with the standard fields of a stage and then the settings. The result SHALL give the ID of the type, the field IDs by label, and the sidecar argument for `writeScript` with the key `stage`.

#### Scenario: A stage type with one setting

- **WHEN** a client calls `addStageType` with the label `Scale`, `each` `true`, and the setting `factor` of the type `number`
- **THEN** the workbench has the component type `Scale` with ten fields, and the result holds `sidecar` with `stage` `{ "each": true }`

#### Scenario: A price

- **WHEN** a client calls `addStageType` with `cost` `0.02`
- **THEN** the result holds `sidecar` with `stage` `{ "cost": 0.02 }`, and the stage type costs money only when its script has a secret

### Requirement: The refusals of addStageType

`addStageType` SHALL refuse, with no input: a setting with the label of a standard field, a label that a component type of the workbench has, and the label `Result`. The error result SHALL name the argument.

#### Scenario: A standard field as a setting

- **WHEN** a client gives a setting with the label `input`
- **THEN** the result is an error result with `settings.0.label: "input" is a standard field of a stage.`

#### Scenario: The label Result

- **WHEN** a client gives the label `Result`
- **THEN** the result is an error result that names the argument `label`

### Requirement: writeScript accepts the key stage of the sidecar

The argument `sidecar` of `writeScript` SHALL accept the key `stage`. A write with no `stage` SHALL keep the key of the sidecar. The check before the write SHALL give the problems of a stage script, and with a problem nothing SHALL be written. A stage script SHALL have a `run` with the stage mark of `stage()`: a `run` made with `task()` is a problem. The prop map of a stage sidecar SHALL map each standard field to the ID of the field with that label in the component type.

#### Scenario: A stage script with a handler changed

- **WHEN** a client calls `writeScript` with a sidecar with the key `stage` and code whose default export has only a handler `changed`
- **THEN** the result is an error result with `the script of a stage type is made with stage()`, and no file changes

#### Scenario: A stage script with a run made with task()

- **WHEN** a client calls `writeScript` with a sidecar with the key `stage` and the code `export default { run: task(async () => undefined) }`
- **THEN** the result is an error result with `the script of a stage type is made with stage()`, and no file changes

#### Scenario: A prop map that leaves out a standard field

- **WHEN** a client calls `writeScript` with a sidecar with the key `stage` and `"props": {}`
- **THEN** the result is an error result that names each standard field that the prop map does not map, and no file changes

#### Scenario: A later write

- **WHEN** a client writes the script `Flip` again with no argument `sidecar`
- **THEN** the sidecar keeps `"stage": { "each": true }`

### Requirement: The tool deriveStageType copies a stage type of Wishem

The tool `deriveStageType` SHALL take `from` and `label`. It SHALL add the component type, the script, and the view of the copy as inputs of the wish, through the checks of `writeScript` and `writeView`. It SHALL refuse a `from` that is not a stage type of Wishem, also `Pipeline`, and a `label` that exists, with no input.

#### Scenario: A copy of File

- **WHEN** a client calls `deriveStageType` with `from` `File` and `label` `My file`
- **THEN** the record holds the type input and the code writes with the source of the wish, and the undo of the wish removes each of them

#### Scenario: The type Pipeline

- **WHEN** a client calls `deriveStageType` with `from` `Pipeline`
- **THEN** the result is an error result with `from: Pipeline is not a stage type that comes with Wishem.`

### Requirement: removeComponentType keeps a stage type that a pipeline uses

`removeComponentType` SHALL refuse a stage type that a stage of a pipeline has. The error result SHALL name the files of the assets of these pipelines.

#### Scenario: A used stage type

- **WHEN** the pipeline of `hero` has a stage of the type `Flip`, and a client calls `removeComponentType` for `Flip`
- **THEN** the result is an error result with `The stage type Flip is used by the pipelines of: assets/hero.png. Remove these stages first.`

### Requirement: The tool setReferences sets the reference pictures of a stage

The tool `setReferences` SHALL take `asset`, `stage`, the optional `setting`, and `references`, a list of `{ name, asset }`, `{ name, asset, stage }`, `{ name, picture }`, or `{ name, keep }`, which replaces the list of the setting. It SHALL run the plan of the action `setReferences` with the source of the wish. A problem of the plan SHALL be an error result that names the argument.

#### Scenario: Two references

- **WHEN** a client calls `setReferences` with the asset `hero` and the picture `Generate 1.2`
- **THEN** the hub applies one `store/write-fields` input with the source of the wish, and `readPipeline` gives the two references of the stage

#### Scenario: A loop

- **WHEN** the reference would make a loop
- **THEN** the result is an error result that names `references.0.asset` and gives the loop, and the record holds no new input

### Requirement: The question of runStage gives the price of a Generate stage

For a `Generate` stage, the question of `runStage` before a run that costs money SHALL give the estimate of `generatePrice` for the settings and the values of the run: `Run <stage> of <file of the asset>? This stage costs money. The price is about $<price>.` For a size with no row in the price table, it SHALL say `The price is not known.` in the place of the price.

#### Scenario: An approved run

- **WHEN** a client calls `runStage` for a `Generate` stage, and the designer approves
- **THEN** the hub applies `update/send` with the event `run`, and the result holds the pipeline after the run

#### Scenario: A refused run

- **WHEN** the designer does not approve
- **THEN** the result is the error result, and the service gets no request

### Requirement: readPipeline gives the costs and the references

The result of `readPipeline` for an asset SHALL hold `cost`, `spent` of each stage, the references of each reference setting with their names and kinds, and the note `price` of each picture. The result with no `asset` SHALL hold `cost` of each line and the total of the project.

#### Scenario: The total

- **WHEN** two pipelines have the costs `0.40` and `1.52`, and a client calls `readPipeline` with no argument
- **THEN** the result holds `total` `1.92`

### Requirement: The tools of the earlier states

The tool `listPipelineStates` SHALL take `asset` and SHALL give the result of `listStates`, with no input. The tool `restorePipelineState` SHALL take `asset` and `state` (a key of the list) and SHALL run the plan of `restoreState` with the source of the wish. A refusal of the plan, and a key that the list does not hold, SHALL be an error result that names the argument `state`, with no input.

#### Scenario: A restore by the agent

- **WHEN** a client calls `listPipelineStates` for `hero` and then `restorePipelineState` with the key of the second state
- **THEN** the picture of `hero` is the active picture of that state, and each input has the source of the wish

#### Scenario: The undo of the wish

- **WHEN** the designer undoes the wish
- **THEN** the pipeline and the picture of `hero` are those from before the wish

#### Scenario: A key that is not in the list

- **WHEN** a client calls `restorePipelineState` with a key that the list does not hold
- **THEN** the result is an error result with `state: This key is not a state of the asset. Call listPipelineStates.`

### Requirement: The tools of the results

The tools `removePictures` and `promotePicture` SHALL take the arguments of the actions of the same names and SHALL run their plans with the source of the wish. The tool `collectGarbage` SHALL take the optional `asset` and `confirm`. With no `confirm`, it SHALL give the count and the labels of the plan and SHALL send no input. With `confirm` `true`, it SHALL run the plan of `collectGarbage`.

#### Scenario: A dry run

- **WHEN** a client calls `collectGarbage` for an asset with 23 pictures that nothing needs
- **THEN** the result holds `count` 23 and `removed` `false`, and the record holds no new input

#### Scenario: A confirmed collect

- **WHEN** the client calls the tool again with `confirm` `true`
- **THEN** the result holds `removed` `true`, and the pictures are gone

#### Scenario: A picked picture

- **WHEN** a client calls `removePictures` for a picked picture with no `force`
- **THEN** the result is an error result that names `pictures.0`
