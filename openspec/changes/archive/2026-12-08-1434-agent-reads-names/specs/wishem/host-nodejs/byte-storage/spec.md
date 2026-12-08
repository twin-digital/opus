## ADDED Requirements

### Requirement: Each storage subsystem publishes the paths of its asset files

`startConstruct` SHALL give the store `store` the part `asset-files`, and the store `product` the part `product-asset-files`. Each part SHALL be directly after its store in the order of the hub. The first part SHALL hold the paths that the start found for the first model. A construct with no storage subsystem, for example a product construct or a product build, SHALL have no such part.

#### Scenario: A product with an asset

- **WHEN** the product folder holds the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f` with the hash `H1`, `asset-files.json` ties `assets/iron-ring.png` to its value, and the construct starts
- **THEN** a client of the link gets a `welcome` whose part `product-asset-files` is `{ "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f": ["assets/iron-ring.png"] }`, and the record of the hub holds no input after the first write job

#### Scenario: A play construct

- **WHEN** the construct manager starts the product construct `play`
- **THEN** a client of the link of `play` gets a `welcome` with no part `asset-files` and no part `product-asset-files`

### Requirement: The content of a part of the asset files

A part of the asset files SHALL map the ID of each asset that has an asset file to the list of the paths of its asset files, relative to the model folder (for example `assets/iron-ring.png`), in the order of the components and the fields of the asset. A path SHALL be in a list one time. An asset with no asset file SHALL have no key. The part SHALL hold no hash. The part SHALL leave out a path that it refuses (a file name with `\`), and SHALL keep each other path.

#### Scenario: An asset with no bytes value

- **WHEN** the model of the workbench holds an asset whose components have no `bytes` value
- **THEN** the part `asset-files` has no key for that asset

#### Scenario: Two values of one asset with the same hash

- **WHEN** one asset holds `H1` in two `bytes` fields
- **THEN** its list in the part holds the path of the file of `H1` one time

### Requirement: The part of the asset files follows the map

After each write job that writes all its asset files and `asset-files.json`, or that finds them current, the storage subsystem SHALL compare the paths of the map with its part. When they differ, it SHALL send one input `<part>/set` with the whole map, after `state.json` is written, through its input subsystem (the source `files` or `product-files`). A write job that holds its writes SHALL send no such input. After the input, the part SHALL equal the paths of the map.

#### Scenario: A new asset

- **WHEN** an input adds an asset whose `Image` component has a hash that `put` got with the name `Gold Ring`
- **THEN** after the write job, the record holds `product-asset-files/set` with the source `product-files` after the input, and the part `product-asset-files` maps the asset to `["assets/gold-ring.png"]`

#### Scenario: A new version that cannot keep the shared file

- **WHEN** two assets share `assets/ring.png`, and an input sets on the second asset the hash of a PNG that `put` got with no name
- **THEN** the part maps the first asset to `["assets/ring.png"]` and the second asset to `["assets/ring-2.png"]`

#### Scenario: A new version that keeps the name

- **WHEN** the asset of `assets/iron-ring.png` gets a new hash of a PNG
- **THEN** the record holds no input `product-asset-files/set` after the input that set the hash

#### Scenario: A removed asset

- **WHEN** an input removes an asset with an asset file
- **THEN** the part has no key for the asset after the write job

#### Scenario: A rename while no construct runs

- **WHEN** the construct stops, a person renames `assets/gold-ring.png` to `assets/bridge.png` and changes its path in `asset-files.json` to `assets/bridge.png`, and the construct starts again
- **THEN** the first part `product-asset-files` maps the asset to `["assets/bridge.png"]`, and the terminal shows no line about a missing or a changed asset file

### Requirement: A rewind restores the part of the asset files

A rewind SHALL restore the part with the other parts, and the write job of the rewind SHALL send `<part>/set` only when the restored part differs from the map.

#### Scenario: A rewind before an asset

- **WHEN** an input adds an asset, the storage subsystem sends `product-asset-files/set`, and then a client sends `hub/rewind` to the sequence number before the input that added the asset
- **THEN** the part has no key for the asset, and the record holds no input `product-asset-files/set` after the rewind

### Requirement: Only the storage subsystem writes the part of the asset files

The part SHALL accept only an input `<part>/set` whose payload has the key `paths`: an object that maps an asset ID to a list of one path or more, each path one time, and each path `assets/<name>` with no folder in `<name>` and no `.` at its start. It SHALL refuse each other payload, and the part SHALL not change. An input with the paths of the part SHALL keep the same part. The link of the construct SHALL refuse the input `<part>/set` of each part of the asset files for each client.

#### Scenario: A client of the link

- **WHEN** a WebSocket client of the construct sends `product-asset-files/set` with a path for an asset
- **THEN** the result has the reason `not-permitted`, and the record does not change

#### Scenario: A path outside assets

- **WHEN** a hub applies `asset-files/set` with the path `../state.json` for an asset
- **THEN** the input is refused, and the part does not change

## MODIFIED Requirements

### Requirement: Each store of a construct has a byte index

`startConstruct` SHALL give the store `store` the byte index `bytes`, and the store `product` the byte index `product-bytes`. Each byte index SHALL be directly before its store in the order of the hub, and each store SHALL check its hashes against it. The first part of each byte index SHALL hold one entry for each hash of a `bytes` value and of an item image of the first model, and no other entry. The start SHALL NOT read a file of the hidden store for another hash.

#### Scenario: A product with an asset

- **WHEN** the product folder holds an asset with the hash `H1`, and `assets/` holds a file with the bytes of `H1`
- **THEN** a client of the link gets a `welcome` with the parts `bytes`, `store`, `asset-files`, `product-bytes`, `product`, and `product-asset-files`, in the order of the hub, and the part `product-bytes` holds the entry of `H1`

#### Scenario: A model with no asset

- **WHEN** the construct starts for the base workbench with no product
- **THEN** the part `bytes` is an empty object

#### Scenario: An earlier version in the hidden store

- **WHEN** the hidden store of the product folder holds `H1` and `H2`, and `state.json` names only `H2`
- **THEN** the part `product-bytes` holds only the entry of `H2`, and a client of the link that sends `product/set-field` with `H1` gets the refusal of the store

#### Scenario: A rewind to an earlier hash of the session

- **WHEN** the construct started with `H1`, a person saved the asset file with the bytes of `H2`, and then an input subsystem sends `hub/rewind` with the sequence number before the `set-field` of that save
- **THEN** the rewind is accepted, and the part `product-bytes` holds the entry of `H1`

#### Scenario: A file of the hidden store that no value names

- **WHEN** `.wishem/blobs/H3` of the product folder holds bytes whose hash is not `H3`, and no value names `H3`
- **THEN** the construct starts, the part `product-bytes` holds no entry for `H3`, and the terminal shows no line for that file

#### Scenario: A restart with a list of images

- **WHEN** the model of the workbench holds an entity whose `images` names `H2`, only `.wishem/blobs/H2` holds its bytes, and the workbench starts
- **THEN** the part `bytes` holds the entry of `H2`, and `GET /bytes/H2` at the address of the page gives its bytes
