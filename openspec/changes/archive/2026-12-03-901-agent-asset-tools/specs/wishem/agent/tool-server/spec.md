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
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, and `removeAsset` in that order, and no other tool

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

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

## REMOVED Requirements

### Requirement: The tool query gives the keys of each field and no asset

**Reason**: `query` gives the assets. The keys of each field stay in the new requirement "The tool query gives the keys of each field".
**Migration**: Read the assets in the key `assets` of the result of `query`. The number of components of a component type counts the components of the entities and of the assets.

## ADDED Requirements

### Requirement: The tool query gives the keys of each field

Each field in the result of `query` SHALL have its ID, its label, its type, and its key `accept` or `requires` when the field has one. The number of components of a component type SHALL count the components of the entities and of the assets.

#### Scenario: A bytes field

- **WHEN** the component type `Image` of the target has the field `bytes` of type `bytes` with `accept: ["image/*"]`, and a client calls `query`
- **THEN** the field `bytes` of `Image` in the result holds `accept: ["image/*"]`

#### Scenario: A model with an asset

- **WHEN** the target holds one entity with no `Image` component and one asset with an `Image` component, and a client calls `query`
- **THEN** the result holds the entity and the asset, and the number of components of `Image` is 1

### Requirement: The tool query gives the uses of each asset

Each asset in the result of `query` SHALL have `uses`: the number of `asset` field values of the entities and of the other assets of the target that name it.

#### Scenario: An asset that a sprite uses

- **WHEN** the target holds an asset `ring` and one entity whose `Sprite` component names `ring` in its field `image`, and a client calls `query`
- **THEN** the asset `ring` in the result has `uses: 1`

#### Scenario: An asset with no use

- **WHEN** the target holds an asset that no `asset` field names, and a client calls `query`
- **THEN** that asset in the result has `uses: 0`

### Requirement: The tool query gives the byte index entry of each bytes value

Each value of a `bytes` field in the result of `query`, of an entity or of an asset, SHALL have the key `bytes`: the entry of that hash in the byte index of the target (`mediaType`, `size`, and for an image with a size `width` and `height`), or `null` when the byte index has no entry. A value of a different field type SHALL NOT have the key `bytes`.

#### Scenario: A hash with an entry

- **WHEN** the byte index of the product holds the hash `H` of a PNG of 64 by 64 pixels, an asset holds `H` in its field `bytes`, and a client calls `query` for the target `product`
- **THEN** the field `bytes` of that asset has the value `H` and `bytes` with `mediaType: "image/png"`, the size of the file, `width: 64`, and `height: 64`

#### Scenario: A field of a different type

- **WHEN** a client calls `query` for the target `product` of the sample product
- **THEN** the field `color` of the `Color` component has its value and no key `bytes`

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
