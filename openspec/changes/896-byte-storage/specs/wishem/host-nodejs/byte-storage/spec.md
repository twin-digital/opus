# Spec Delta

## Purpose

Defines how a Node.js process keeps the bytes of the assets of a model folder: the hidden store of bytes by hash, the readable asset files, the byte index of each store, the file watch of the asset files, and the bytes API of a construct.

## ADDED Requirements

### Requirement: Each store of a construct has a byte index

`startConstruct` SHALL give the store `store` the byte index `bytes`, and the store `product` the byte index `product-bytes`. Each byte index SHALL be directly before its store in the order of the hub, and each store SHALL check its hashes against it. The first part of each byte index SHALL hold one entry for each file of the hidden store whose bytes agree with its hash.

#### Scenario: A product with an asset

- **WHEN** the product folder holds an asset with the hash `H1`, and its hidden store holds the bytes of `H1`
- **THEN** a client of the link gets a `welcome` with the parts `bytes`, `store`, `product-bytes`, and `product`, and the part `product-bytes` holds the entry of `H1`

#### Scenario: A model with no asset

- **WHEN** the construct starts for the base workbench with no product
- **THEN** the part `bytes` is an empty object

#### Scenario: An earlier version in the hidden store

- **WHEN** the hidden store of the product folder holds `H1` and `H2`, and `state.json` names only `H2`
- **THEN** the part `product-bytes` holds the entries of `H1` and `H2`, and a client of the link can send `product/set-field` with `H1`

#### Scenario: A file of the hidden store that does not agree with its name

- **WHEN** `.wishem/blobs/H3` of the product folder holds bytes whose hash is not `H3`, and no value names `H3`
- **THEN** the construct starts, the part `product-bytes` holds no entry for `H3`, and the terminal shows one warning line that names the absolute path of that file

### Requirement: A start with a hash that has no bytes fails

When a `bytes` value of the first model names a hash whose bytes are not in the hidden store, and the asset file of that value does not hold those bytes, `startConstruct` SHALL reject with a `ModelError`. The problem SHALL name `state.json` and the hash. When the asset file holds bytes with that hash, the storage subsystem SHALL copy them to the hidden store, and the start SHALL continue.

#### Scenario: No bytes for a hash

- **WHEN** `state.json` of the product folder names `H1`, and neither `.wishem/blobs/` nor `assets/` holds bytes with the hash `H1`
- **THEN** the command does not start, and the terminal shows a problem that names the absolute path of `state.json` and `H1`

#### Scenario: The asset file holds the bytes

- **WHEN** `state.json` names `H1`, `.wishem/blobs/` does not exist, and `.wishem/asset-files.json` names `assets/ring.png`, which holds bytes with the hash `H1`
- **THEN** the construct starts, and `.wishem/blobs/H1` holds those bytes

#### Scenario: Bytes that do not agree with their hash

- **WHEN** `.wishem/blobs/H1` holds bytes whose hash is not `H1`, and no asset file holds the bytes of `H1`
- **THEN** the command does not start, and the problem names `H1`

### Requirement: The hidden store keeps the bytes of each hash

The storage subsystem SHALL keep the bytes of each hash in the file `.wishem/blobs/<hash>` of its model folder. It SHALL write each file in one step, so that a reader never gets part of it. It SHALL write the bytes before the input that names the hash. It SHALL NOT change or remove a file of the hidden store.

#### Scenario: The bytes come before the input

- **WHEN** a person saves an asset file with new bytes
- **THEN** `.wishem/blobs/<hash>` exists when the hub applies the input that names the new hash

#### Scenario: An earlier version stays

- **WHEN** an asset had the hash `H1`, and an input changes it to `H2`
- **THEN** `.wishem/blobs/H1` and `.wishem/blobs/H2` exist

### Requirement: A construct writes and reads bytes by hash

`Construct.bytes` SHALL give, for each store, `put` and `read`. `put` SHALL write the bytes to the hidden store, SHALL send the `add` input of the byte index when the byte index has no entry for the hash, and SHALL give the hash and the entry. `read` SHALL give the bytes of a hash, or no value when the hidden store does not have them.

#### Scenario: Bytes that are new

- **WHEN** a program calls `put` of the store `product` with the bytes of a PNG of 2 by 2 pixels
- **THEN** the result holds the hash and the entry with `image/png`, `width` `2`, and `height` `2`, the record holds one `product-bytes/add`, and `read` of that hash gives equal bytes

#### Scenario: The same bytes two times

- **WHEN** a program calls `put` two times with equal bytes
- **THEN** the two results hold the same hash, and the record holds one `product-bytes/add`

#### Scenario: A hash with no bytes

- **WHEN** a program calls `read` with a hash that the hidden store does not have
- **THEN** it gives no value

### Requirement: The entry comes from the bytes

The storage subsystem SHALL find the media type and the picture size of a PNG, JPEG, GIF, WebP, or SVG image from its bytes. For other bytes, the media type SHALL be the normalized media type that the writer gave, or else the media type of the extension of the saved file, or else `application/octet-stream`, and the entry SHALL have no `width` and no `height`. A media type of one of these five images SHALL come only from the bytes.

#### Scenario: A PNG with a wrong media type from the writer

- **WHEN** a program calls `put` with the bytes of a PNG and the media type `image/jpeg`
- **THEN** the entry has the media type `image/png`

#### Scenario: Text in a file with the extension png

- **WHEN** a person saves an asset file `assets/iron-ring.png` with text
- **THEN** the entry of its bytes has the media type `application/octet-stream`

#### Scenario: Audio

- **WHEN** a program calls `put` with bytes that are not an image and the media type `Audio/WAV`
- **THEN** the entry has the media type `audio/wav`, and no `width` and no `height`

### Requirement: Each bytes value of an asset has an asset file

For each `bytes` value of a component of an asset in the store, the storage subsystem SHALL keep a file in `assets/` of its model folder that holds the bytes of that value. A `bytes` value of a component of an entity SHALL have no asset file. The extension of the file SHALL follow the media type of the bytes: `.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, or `.bin` for each other media type.

#### Scenario: An added asset

- **WHEN** a program calls `put` with a PNG and the name `iron-ring`, and then an input adds an asset whose `Image` component has that hash
- **THEN** `assets/iron-ring.png` holds the bytes of the PNG

#### Scenario: A bytes value of an entity

- **WHEN** an input sets a `bytes` field of a component of an entity
- **THEN** no file in `assets/` changes

### Requirement: An asset file has a name that a person can read

The name of a new asset file SHALL come from the name that the writer gave to `put` for its hash, and else from the label of the component type and the first eight digits of the UUID of the asset, for example `image-5f0e1d2c`. The name SHALL hold only lowercase letters, digits, and hyphens, with at most 64 characters. When a different value has the name, the storage subsystem SHALL add `-2`, `-3`, and so on. The name SHALL NOT change after the first write.

#### Scenario: Two assets with the same name

- **WHEN** two assets get bytes that `put` received with the name `Iron Ring`
- **THEN** the files are `assets/iron-ring.png` and `assets/iron-ring-2.png`

#### Scenario: No name from the writer

- **WHEN** an input adds the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f` with an `Image` component, and `put` got no name for its hash
- **THEN** the file is `assets/image-5f0e1d2c.png`

#### Scenario: A new version keeps the name

- **WHEN** the asset of `assets/iron-ring.png` gets a new hash of a PNG
- **THEN** the file keeps the name `assets/iron-ring.png`

#### Scenario: A new version of a different media type

- **WHEN** the asset of `assets/iron-ring.png` gets a new hash of a GIF
- **THEN** the file `assets/iron-ring.gif` holds the GIF, and `assets/iron-ring.png` does not exist

### Requirement: The map of the asset files

The storage subsystem SHALL keep the map `.wishem/asset-files.json`, which ties each path of an asset file to its asset, its component, and its field. It SHALL write the map in one step, before the asset files of the same write. The map SHALL keep the entry of a value that is removed, so that a rewind gives the file the same name again.

#### Scenario: The map after a new asset

- **WHEN** an input adds an asset, and the storage subsystem writes its file `assets/iron-ring.png`
- **THEN** the map holds the path `assets/iron-ring.png` with the IDs of the asset, the component, and the field

#### Scenario: A rewind of a removal

- **WHEN** an input removes the asset of `assets/iron-ring.png`, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `assets/iron-ring.png` holds the bytes of the asset again

### Requirement: A change of a value writes its asset file

When the hub applies an input after which a `bytes` value of an asset differs from the bytes that were last read from or written to its asset file, and the store has the definitions of the disk, the storage subsystem SHALL write the asset file from the hidden store, in one step. A rewind SHALL be such an input. The storage subsystem SHALL write the map, then the asset files, then `state.json`, and SHALL remove each asset file of a removed value last.

#### Scenario: An undo of a new version

- **WHEN** a person saved `assets/iron-ring.png` with new bytes `H2`, and then an input subsystem sends `hub/rewind` with the sequence number before the `set-field` of that save
- **THEN** `assets/iron-ring.png` holds the bytes of `H1`, and `state.json` holds `H1`

#### Scenario: A removed asset

- **WHEN** an input removes an asset that no field names
- **THEN** its asset file does not exist after the write, and `.wishem/blobs/` still holds its bytes

#### Scenario: Definitions that differ

- **WHEN** an input changes a label of a component type in the store, and then an input sets a new hash on an asset
- **THEN** no asset file changes

### Requirement: The storage subsystem watches the asset files

When a person saves an asset file that the map names with bytes that differ from the bytes that were last read from or written to it, the storage subsystem SHALL write the bytes to the hidden store, SHALL send the `add` input of the byte index when the entry is new, and then SHALL send `set-field` for the `bytes` field of the map entry. The source of the inputs SHALL be the input subsystem of the storage subsystem.

#### Scenario: A save in an image editor

- **WHEN** the construct runs, and a person saves `assets/iron-ring.png` with a PNG of 3 by 1 pixels
- **THEN** the record holds `product-bytes/add` and then `product/set-field` with the new hash, each with the source `product-files`, and the part `product-bytes` holds the entry with `width` `3` and `height` `1`

#### Scenario: A save of the same bytes

- **WHEN** a person saves an asset file with the bytes that it holds
- **THEN** the record of the hub holds no new input

#### Scenario: A save while the construct was stopped

- **WHEN** a person saves an asset file with new bytes while no construct runs, and then the construct starts
- **THEN** after the start, the record holds `set-field` with the new hash, and `state.json` holds the new hash

### Requirement: A write of an asset file does not come back as a change

After the storage subsystem writes an asset file or the map, the read that the watch starts SHALL send no input.

#### Scenario: The watch sees the write

- **WHEN** an input sets a new hash on an asset, and the storage subsystem writes its asset file
- **THEN** the record of the hub holds no input after the input that set the hash

### Requirement: A save that the store refuses keeps the file

When the store refuses the `set-field` of a saved asset file, the storage subsystem SHALL print each problem with the path of the asset file, and the line that the last correct model stays. It SHALL NOT change the file, and SHALL NOT send the input again until the file changes again.

#### Scenario: A text file saved as a PNG

- **WHEN** the field of `assets/iron-ring.png` accepts `image/*`, and a person saves the file with text
- **THEN** the terminal shows a line `wishem: problem in <absolute path>/assets/iron-ring.png: ` with the problem that names `application/octet-stream` and `image/*`, and the line `wishem: product: the last correct model stays`, the part `product` does not change, and the file holds the text

### Requirement: A removed asset file is written again

When the watch finds that an asset file of a value of the store does not exist, the storage subsystem SHALL write it again from the hidden store, and SHALL send no input.

#### Scenario: A person removes an asset file

- **WHEN** the construct runs, and a person removes `assets/iron-ring.png`
- **THEN** `assets/iron-ring.png` holds the bytes of the value of the store again, and the record holds no new input

### Requirement: A file in assets that no asset has is ignored

A file in `assets/` that the map does not name SHALL send no input. The storage subsystem SHALL print one warning for each such file name.

#### Scenario: A new file in assets

- **WHEN** a person copies `notes.png` into `assets/`
- **THEN** the terminal shows one line `wishem: warning in assets/notes.png: no asset has this file, so it is ignored`, and the record holds no new input

### Requirement: A read of state.json adds the entries of its hashes

When a read of `state.json` gives a hash that the hidden store has and the byte index does not have, the storage subsystem SHALL send the `add` input of that hash before the `replace-model` input.

#### Scenario: A hand edit to an earlier hash

- **WHEN** the construct started with the hash `H2`, `.wishem/blobs/` also holds `H1`, and a person changes the hash in `state.json` to `H1`
- **THEN** the record holds `bytes/add` for `H1` and then `store/replace-model`, and the asset file holds the bytes of `H1`

### Requirement: A storage subsystem with no byte index keeps no bytes

A storage subsystem that its options give no byte index SHALL write no asset file, no map, and no file of the hidden store, and SHALL NOT watch `assets/`.

#### Scenario: A storage subsystem of a test

- **WHEN** a test attaches a storage subsystem with no byte index, and an input adds an asset
- **THEN** `state.json` holds the asset, and the folder has no `assets/` and no `.wishem/`

### Requirement: The byte storage works in each layout where a construct runs

The hidden store, the asset files, and the file watch SHALL work in each layout where a storage subsystem runs: the workbench and the `wishem` command in the checkout of the repository, and the installed workbench. A product build has no storage subsystem.

#### Scenario: The checkout

- **WHEN** `wishem start` of `command/dist/cli.js` runs with a product folder, and a person saves an asset file
- **THEN** the part `product` holds the new hash

#### Scenario: The installed workbench

- **WHEN** the workbench archive is installed, `wishem new` makes a project, and `wishem workbench` runs while a person saves an asset file of the product
- **THEN** the part `product` holds the new hash, and `.wishem/blobs/` of `product/model` holds the bytes
