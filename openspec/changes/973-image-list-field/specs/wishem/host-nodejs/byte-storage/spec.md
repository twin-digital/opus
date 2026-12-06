# Spec Delta

## MODIFIED Requirements

### Requirement: Each store of a construct has a byte index

`startConstruct` SHALL give the store `store` the byte index `bytes`, and the store `product` the byte index `product-bytes`. Each byte index SHALL be directly before its store in the order of the hub, and each store SHALL check its hashes against it. The first part of each byte index SHALL hold one entry for each hash of a `bytes` value and of an item image of the first model, and no other entry. The start SHALL NOT read a file of the hidden store for another hash.

#### Scenario: A product with an asset

- **WHEN** the product folder holds an asset with the hash `H1`, and `assets/` holds a file with the bytes of `H1`
- **THEN** a client of the link gets a `welcome` with the parts `bytes`, `store`, `product-bytes`, and `product`, in the order of the hub, and the part `product-bytes` holds the entry of `H1`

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

### Requirement: A start with a hash that has no bytes fails

For a hash of the first model that no asset file holds (by the map or by the search of the start), the start SHALL read only `.wishem/blobs/<hash>`. When neither holds bytes with the hash, `startConstruct` SHALL reject with a `ModelError` whose problem names the asset or the entity, the component, the field, and the hash, with the source `state.json`. A value whose asset file changed while no construct ran SHALL give no such problem. An item image gives a warning, not a rejection.

#### Scenario: No bytes for a hash

- **WHEN** `state.json` of the product folder names `H1` in the component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` of an asset, the product folder has no `asset-files.json`, and neither `.wishem/blobs/` nor `assets/` holds bytes with the hash `H1`
- **THEN** the command does not start, and the terminal shows a problem line that names the absolute path of `state.json`, the asset, the component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`, the field `bytes` of `Image`, and `H1`

#### Scenario: Bytes that do not agree with their hash

- **WHEN** `.wishem/blobs/H1` holds bytes whose hash is not `H1`, a value names `H1`, and no asset file holds the bytes of `H1`
- **THEN** the command does not start, the terminal shows the warning of that file, and the problem names `H1`

#### Scenario: No bytes for an item

- **WHEN** an item of `state.json` names `H4`, and neither `.wishem/blobs/` nor `assets/` holds bytes with the hash `H4`
- **THEN** the construct starts, the terminal shows one warning line that names the absolute path of `state.json`, the entity, the component, the field, the index of the item, and `H4`, and the part `bytes` holds no entry for `H4`

### Requirement: The hidden store keeps the bytes of each hash

The storage subsystem SHALL keep the bytes of each hash in the file `.wishem/blobs/<hash>` of its model folder. The hidden store SHALL be a local cache: a start SHALL need no file of it for a hash that an asset file holds. The storage subsystem SHALL write each file in one step, so that a reader never gets part of it. It SHALL write the bytes before the input that names the hash. It SHALL NOT change or remove a file of the hidden store.

#### Scenario: The bytes come before the input

- **WHEN** a person saves an asset file with new bytes
- **THEN** `.wishem/blobs/<hash>` exists when the hub applies the input that names the new hash

#### Scenario: An earlier version stays

- **WHEN** an asset had the hash `H1`, and an input changes it to `H2`
- **THEN** `.wishem/blobs/H1` and `.wishem/blobs/H2` exist

### Requirement: A read of state.json adds the entries of its hashes

When a read of `state.json` gives a hash that the byte index does not have, and a file of `assets/` or the hidden store holds its bytes, the storage subsystem SHALL send the `add` input of that hash before the `replace-model` input.

#### Scenario: A hand edit to an earlier hash

- **WHEN** the construct started with the hash `H2`, `.wishem/blobs/` also holds `H1`, and a person changes the hash in `state.json` to `H1`
- **THEN** the record holds `bytes/add` for `H1` and then `store/replace-model`, and the asset file holds the bytes of `H1`

#### Scenario: A hand edit of an item

- **WHEN** a construct runs, `.wishem/blobs/` holds `H3`, the byte index has no entry for `H3`, and a person changes the image of an item in `state.json` to `H3`
- **THEN** the record holds `bytes/add` for `H3` and then `store/replace-model`

### Requirement: A storage subsystem with no byte index keeps no bytes

A storage subsystem that its options give no byte index SHALL write no asset file, no map, and no file of the hidden store, and SHALL NOT watch `assets/`. A storage subsystem with a byte index and a model with no `bytes` value and no `image-list` item SHALL write no `assets/`, no `asset-files.json`, and no `.wishem/`.

#### Scenario: A storage subsystem of a test

- **WHEN** a test attaches a storage subsystem with no byte index, and an input adds an asset
- **THEN** `state.json` holds the asset, and the folder has no `assets/`, no `asset-files.json`, and no `.wishem/`

#### Scenario: A model folder with no bytes value

- **WHEN** the construct starts for the base workbench, and an input changes the title
- **THEN** the model folder has no `assets/`, no `asset-files.json`, and no `.wishem/`

## ADDED Requirements

### Requirement: An item image has no asset file

The storage subsystem SHALL keep no asset file and no entry of `asset-files.json` for the image of an item of an `image-list` value, of an entity or of an asset. Its bytes SHALL be in the hidden store.

#### Scenario: A list of images of an asset

- **WHEN** an input sets an `image-list` field of a component of an asset to a list with the image `H2`, and no `bytes` value names `H2`
- **THEN** no file in `assets/` holds the bytes of `H2`, `asset-files.json` names no value for `H2`, and `.wishem/blobs/H2` holds them
