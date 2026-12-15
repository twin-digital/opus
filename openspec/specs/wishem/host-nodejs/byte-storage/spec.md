# wishem/host-nodejs/byte-storage Specification

## Purpose

Defines how a Node.js process keeps the bytes of the assets of a model folder: the hidden store of bytes by hash, the readable asset files, the byte index of each store, the file watch of the asset files, and the bytes API of a construct.

## Requirements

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

### Requirement: A start with a hash that has no bytes fails

For a hash of the first model that no asset file holds (by the map or by its search), the start SHALL read only its byte file and `.wishem/blobs/<hash>`. When none holds bytes with the hash, `startConstruct` SHALL reject with a `ModelError` whose problem names the asset or the entity, the component, the field, and the hash, with the source `state.json`. A value whose asset file changed while no construct ran SHALL give no such problem. An item image gives a warning, not a rejection.

#### Scenario: No bytes for a hash

- **WHEN** `state.json` of the product folder names `H1` in the component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` of an asset, the product folder has no `asset-files.json`, and neither `.wishem/blobs/` nor `assets/` holds bytes with the hash `H1`
- **THEN** the command does not start, and the terminal shows a problem line that names the absolute path of `state.json`, the asset, the component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`, the field `bytes` of `Image`, and `H1`

#### Scenario: Bytes that do not agree with their hash

- **WHEN** `.wishem/blobs/H1` holds bytes whose hash is not `H1`, a value names `H1`, and no asset file holds the bytes of `H1`
- **THEN** the command does not start, the terminal shows the warning of that file, and the problem names `H1`

#### Scenario: No bytes for an item

- **WHEN** an item of `state.json` names `H4`, and neither `.wishem/blobs/`, `bytes/`, nor `assets/` holds bytes with the hash `H4`
- **THEN** the construct starts, the terminal shows one warning line that names the absolute path of `state.json`, the entity, the component, the field, the index of the item, and `H4`, and the part `bytes` holds no entry for `H4`

### Requirement: The map of the asset files ties each file to its values

The storage subsystem SHALL keep the file `asset-files.json` at the root of its model folder, next to `state.json`. The map SHALL hold, for each `bytes` value of an asset, one entry with the path of its asset file, the asset, the component, and the field. The map SHALL hold no hash. The storage subsystem SHALL write the map in the same write job as the asset files and `state.json`, and only when its content changes. The map SHALL NOT be in `.wishem/`, and it SHALL NOT be model data.

#### Scenario: A new asset

- **WHEN** an input adds an asset whose `Image` component has the hash `H1`, and the storage subsystem writes `assets/iron-ring.png`
- **THEN** `asset-files.json` holds one entry with the path `assets/iron-ring.png`, the ID of the asset, the ID of the component, and the ID of the field

#### Scenario: Two values with the same hash

- **WHEN** two assets hold `H1`
- **THEN** `asset-files.json` holds two entries, each with a different path

#### Scenario: A map that is not valid

- **WHEN** `asset-files.json` holds text that is not JSON of the form of the map, and the construct starts
- **THEN** the terminal shows the warning `the map of the asset files is not valid, so it is ignored`, the start finds the files by their hash, and the first write job writes a new map

### Requirement: At the start, state.json is the truth

At the start, the storage subsystem SHALL read the file of each entry of the map. When the hash of the file equals the value in `state.json`, the file SHALL be the file of the value. The start SHALL write to the hidden store the bytes of each such file that it does not have.

#### Scenario: A clone with the map and no hidden store

- **WHEN** a person copies a project folder with `asset-files.json` and with no `.wishem/` folder, its `state.json` names `H1`, and `assets/ring.png` holds bytes with the hash `H1`, and the construct starts for the copy
- **THEN** the construct starts with no problem and no line about a changed file, the part `product` equals the model of `state.json`, `assets/ring.png` is the file of the value, and `.wishem/blobs/H1` holds those bytes

#### Scenario: Two values with the same hash

- **WHEN** `state.json` names `H1` in two assets, `assets/` holds only `ring.png` with the bytes of `H1`, and no `asset-files.json` exists
- **THEN** the construct starts, the first asset in model order has `assets/ring.png`, and after the first write job the second asset has a second file with the bytes of `H1`

### Requirement: A missing asset file is written again from the hidden store

When the file of a map entry does not exist at the start, and no moved file is found, and `.wishem/blobs/` or a different asset file holds the bytes of the hash, the start SHALL print one line that names the file, and the first write job SHALL write the file again at the path of the entry. When no file holds the bytes, the start SHALL give a problem that names the path, the asset, the component, the field, and the hash.

#### Scenario: A missing asset file with bytes in the hidden store

- **WHEN** the map ties `assets/ring.png` to a value with the hash `H1`, the file does not exist, and `.wishem/blobs/H1` holds the bytes of `H1`
- **THEN** the construct starts, the terminal shows the line `wishem: <path>/assets/ring.png does not exist, so it is written again from the hidden store`, and `assets/ring.png` holds the bytes of `H1` after the first write job

#### Scenario: A missing asset file whose hash a different value has

- **WHEN** the map ties `assets/ring.png` to a value of `H1` and `assets/ring-2.png` to a second value of `H1`, `assets/ring.png` does not exist, and the construct starts
- **THEN** the terminal shows the line `wishem: <path>/assets/ring.png does not exist, so it is written again from the hidden store`, `assets/ring.png` holds the bytes of `H1` after the first write job, and `asset-files.json` keeps both paths

#### Scenario: A missing asset file with no bytes

- **WHEN** the map ties `assets/ring.png` to a value with the hash `H1`, the file does not exist, and neither `.wishem/blobs/` nor a file of `assets/` holds the bytes of `H1`
- **THEN** the command does not start, and the terminal shows a problem line that names `assets/ring.png`, the asset, the component, the field, and `H1`

### Requirement: A file that changed while no construct ran is a new version

When the hash of the file of a map entry differs from the value in `state.json`, the file changed while no construct ran. The start SHALL print one line that names the file, and the first scan of the watch SHALL send the new bytes as a save of the file.

#### Scenario: An edit while no construct runs

- **WHEN** `state.json` names `H2`, the map ties `assets/ring.png` to the value, a person saves `assets/ring.png` with the bytes of `H1` while no construct runs, and then the construct starts
- **THEN** the terminal shows the line `wishem: <path>/assets/ring.png changed while no construct ran, so its new bytes are sent`, the record holds `product-bytes/add` for `H1` and then `product/set-field` with `H1`, and `state.json` holds `H1`

#### Scenario: An edit with no earlier bytes

- **WHEN** an asset file changed while no construct ran, and neither `assets/` nor `.wishem/blobs/` holds bytes with the hash of `state.json`
- **THEN** the construct starts with no problem, and the value has the hash of the new bytes after the first scan

### Requirement: A value with no map entry is found by its hash

For a `bytes` value of an asset with no entry in the map, the start SHALL hash each file of `assets/`, and the first value in model order SHALL take a file with its hash. Each other value with that hash SHALL take another file with the hash that no value has, else a new file with the rules of a new name.

#### Scenario: A project with no map

- **WHEN** a project folder has `state.json` that names `H1`, `assets/ring.png` with the bytes of `H1`, and no `asset-files.json`
- **THEN** the construct starts with no problem, `assets/ring.png` is the file of the value, and the first write job writes `asset-files.json` with the entry of the value

### Requirement: The hidden store keeps the bytes of each hash

The storage subsystem SHALL keep the bytes of each hash in the file `.wishem/blobs/<hash>` of its model folder. The hidden store SHALL be a local cache: a start SHALL need no file of it for a hash that an asset file or a byte file holds. The storage subsystem SHALL write each file in one step, so that a reader never gets part of it. It SHALL write the bytes before the input that names the hash. It SHALL NOT change or remove a file of the hidden store.

#### Scenario: The bytes come before the input

- **WHEN** a person saves an asset file with new bytes
- **THEN** `.wishem/blobs/<hash>` exists when the hub applies the input that names the new hash

#### Scenario: An earlier version stays

- **WHEN** an asset had the hash `H1`, and an input changes it to `H2`
- **THEN** `.wishem/blobs/H1` and `.wishem/blobs/H2` exist

### Requirement: A construct writes and reads bytes by hash

`Construct.bytes` SHALL give, for each store, `put`, `read`, and `fileOf`. `put` SHALL write the bytes to the hidden store, SHALL send the `add` input of the byte index when the byte index has no entry for the hash, and SHALL give the hash and the entry. When the hub refuses the input, `put` SHALL give the rejection of the hub, with its reason and its problems. `read` SHALL give the bytes of a hash, or no value when the hidden store does not have them. `fileOf` SHALL give the path of the asset file of a `bytes` value of an asset (the asset, the component, and the field), or no value when the value has none.

#### Scenario: Bytes that are new

- **WHEN** a program calls `put` of the store `product` with the bytes of a PNG of 2 by 2 pixels
- **THEN** the result holds the hash and the entry with `image/png`, `width` `2`, and `height` `2`, the record holds one `product-bytes/add`, and `read` of that hash gives equal bytes

#### Scenario: The same bytes two times

- **WHEN** a program calls `put` two times with equal bytes
- **THEN** the two results hold the same hash, and the record holds one `product-bytes/add`

#### Scenario: A hub that is stopped

- **WHEN** a program calls `put` with new bytes after the hub stopped
- **THEN** the result has `ok` set to `false` and the reason of the hub

#### Scenario: A hash with no bytes

- **WHEN** a program calls `read` with a hash that the hidden store does not have
- **THEN** it gives no value

### Requirement: The entry of an image comes from its bytes

The storage subsystem SHALL find the media type and the picture size of a PNG, JPEG, GIF, WebP, or SVG image from its bytes. A media type of one of these five images SHALL come only from the bytes. The entry SHALL have `width` and `height` only when the two values are positive integers.

#### Scenario: A PNG with a wrong media type from the writer

- **WHEN** a program calls `put` with the bytes of a PNG and the media type `image/jpeg`
- **THEN** the entry has the media type `image/png`

#### Scenario: An SVG with no size

- **WHEN** a program calls `put` with an SVG that has no `width`, no `height`, and no `viewBox`
- **THEN** the entry has the media type `image/svg+xml`, and no `width` and no `height`

### Requirement: The entry of other bytes

An error of the library that reads the bytes SHALL NOT stop the storage subsystem. An image of a type other than the five SHALL NOT get a media type of an image. For other bytes, the media type SHALL be the normalized media type that the writer gave, or else the media type of the extension of the saved file, or else `application/octet-stream`, and the entry SHALL have no `width` and no `height`.

#### Scenario: Text in a file with the extension png

- **WHEN** a person saves an asset file `assets/iron-ring.png` with text
- **THEN** the entry of its bytes has the media type `application/octet-stream`

#### Scenario: Audio

- **WHEN** a program calls `put` with bytes that are not an image and the media type `Audio/WAV`
- **THEN** the entry has the media type `audio/wav`, and no `width` and no `height`

#### Scenario: Short bytes

- **WHEN** a program calls `put` with the three bytes `abc` and no media type
- **THEN** `put` gives `ok`, and the entry has the media type `application/octet-stream`

#### Scenario: Bytes that the library finds as a different type

- **WHEN** a program calls `put` with random bytes that the library finds as `tga`, or with a BMP whose width is 0
- **THEN** the entry has the media type `application/octet-stream`, and no `width` and no `height`

### Requirement: Each bytes value of an asset has an asset file

For each `bytes` value of a component of an asset in the store, the storage subsystem SHALL keep a file in `assets/` of its model folder that holds the bytes of that value. Two values with the same hash SHALL have two files with equal bytes. A `bytes` value of a component of an entity SHALL have no asset file. The extension of the file SHALL follow the media type of the bytes: `.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, or `.bin` for each other media type.

#### Scenario: An added asset

- **WHEN** a program calls `put` with a PNG and the name `iron-ring`, and then an input adds an asset whose `Image` component has that hash
- **THEN** `assets/iron-ring.png` holds the bytes of the PNG

#### Scenario: A second asset with the same bytes

- **WHEN** `assets/iron-ring.png` holds the bytes of `H1` for an asset, `put` gave the name `iron-ring` for `H1`, and an input adds a second asset with `H1`
- **THEN** `assets/iron-ring-2.png` holds the bytes of `H1`, `assets/iron-ring.png` does not change, and `asset-files.json` ties each asset to its own file

#### Scenario: A copy of a picture to a different asset

- **WHEN** `assets/shield-block-3.png` is the file of asset B with `H2`, `assets/shield-block.png` is the file of asset A with `H1`, and an input sets the hash of B to `H1`
- **THEN** `assets/shield-block-3.png` holds the bytes of `H1`, `assets/shield-block.png` does not change, `assets/` holds no new file, and `asset-files.json` ties B to `assets/shield-block-3.png`

#### Scenario: A bytes value of an entity

- **WHEN** an input sets a `bytes` field of a component of an entity
- **THEN** no file in `assets/` changes

#### Scenario: Two asset files with the same bytes

- **WHEN** `asset-files.json` ties a value of `H1` to `assets/ring.png` in its first entry and a second value of `H1` to `assets/ring-copy.png`, both files hold the bytes of `H1`, and the construct starts
- **THEN** after the first write job `assets/` holds `ring.png` and `ring-copy.png`, neither file changes, `asset-files.json` keeps both entries, and `.wishem/blobs/H1` holds the bytes of `H1`

### Requirement: An asset file has a name that a person can read

The name of a new asset file SHALL come from the name that the writer gave to `put` for its hash, and else from the label of the component type and the first eight digits of the UUID of the asset, for example `image-5f0e1d2c`. The name SHALL hold only lowercase letters, digits, and hyphens, with at most 64 characters, and SHALL NOT be a reserved device name of Windows.

#### Scenario: No name from the writer

- **WHEN** an input adds the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f` with an `Image` component, and `put` got no name for its hash
- **THEN** the file is `assets/image-5f0e1d2c.png`

#### Scenario: A reserved name of Windows

- **WHEN** `put` gets the name `CON` for a PNG, and an input adds an asset with its hash
- **THEN** the file is `assets/con-asset.png`

### Requirement: The name of an asset file is unique and stays

When a different value or an existing file holds the path of a new file, the storage subsystem SHALL add `-2`, `-3`, and so on. The name of the file of a value SHALL NOT change when the value gets a new hash, also when a different value holds the new hash or the old hash. Only the extension SHALL follow the media type.

#### Scenario: Two assets with the same name

- **WHEN** two assets get different bytes that `put` received with the name `Iron Ring`
- **THEN** the files are `assets/iron-ring.png` and `assets/iron-ring-2.png`

#### Scenario: A new version keeps the name

- **WHEN** the asset of `assets/iron-ring.png` gets a new hash of a PNG
- **THEN** the file keeps the name `assets/iron-ring.png`

#### Scenario: A new version of a different media type

- **WHEN** the asset of `assets/iron-ring.png` gets a new hash of a GIF
- **THEN** the file `assets/iron-ring.gif` holds the GIF, and `assets/iron-ring.png` does not exist

### Requirement: A change of a value writes its asset file

When the hub applies an input after which a `bytes` value of an asset differs from the bytes that were last read from or written to its asset file, the storage subsystem SHALL write the asset file from the hidden store, with the commit step of the model folder (`wishem/host-nodejs/model-folder`), in the write job of that input. A rewind SHALL be such an input. In one session, a rewind that restores a removed value SHALL give its file the same name again.

#### Scenario: An undo of a new version

- **WHEN** a person saved `assets/iron-ring.png` with new bytes `H2`, and then an input subsystem sends `hub/rewind` with the sequence number before the `set-field` of that save
- **THEN** `assets/iron-ring.png` holds the bytes of `H1`, and `state.json` holds `H1`

#### Scenario: A rewind of a removal

- **WHEN** an input removes the asset of `assets/iron-ring.png`, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `assets/iron-ring.png` holds the bytes of the asset again

### Requirement: A failed write of a definition file holds the asset files

When a write of a definition file of a job fails, so that the job does not write `state.json` (`wishem/host-nodejs/model-folder`), the job SHALL write and remove no asset file.

#### Scenario: A failed write of a definition file

- **WHEN** the `definitions` folder is read-only, an input changes a label of a component type in the store, and then an input sets a new hash on an asset
- **THEN** no asset file changes, and `state.json` does not change

### Requirement: The write order of the asset files

In a write job, the storage subsystem SHALL write the asset files after the added definitions and the changed definitions that remove no field, then `asset-files.json`, and then `state.json`. It SHALL remove each asset file that no entry of the map names last, after the changed definitions that remove a field and the removals of definition files. Between two writes of a job, a read or a scan SHALL send no input. This order extends the order of `wishem/host-nodejs/model-folder`.

#### Scenario: A removed asset

- **WHEN** an input removes an asset that no field names
- **THEN** its asset file does not exist after the write, and `.wishem/blobs/` still holds its bytes

#### Scenario: A removed asset with the hash of a different asset

- **WHEN** two assets hold `H1` in `assets/ring.png` and `assets/ring-2.png`, and an input removes the asset of `assets/ring-2.png`
- **THEN** `assets/ring-2.png` does not exist after the write, and `assets/ring.png` does not change

#### Scenario: A change of a definition and an asset file

- **WHEN** the storage subsystem has a byte index, an input subsystem sends `bytes/add` for `H2`, and then `store/replace-model` that adds the component type `Flicker` with an entity and changes the hash of an asset from `H1` to `H2`
- **THEN** the file of `Flicker` is written first, then the asset file, then `asset-files.json` when it changes, and then `state.json`, and each folder between two writes gives a correct model

### Requirement: A write of an asset file does not come back as a change

After the storage subsystem writes an asset file, the read that the watch starts SHALL send no input. An event of the model folder for `assets`, `.wishem`, or `asset-files.json` SHALL NOT start a read of `state.json`.

#### Scenario: The watch sees the write

- **WHEN** an input sets a new hash on an asset, and the storage subsystem writes its asset file
- **THEN** the record of the hub holds no input after the input that set the hash

#### Scenario: The first asset file of a folder

- **WHEN** the model folder has a warning of the model at the start, and the storage subsystem makes `assets/` for the first asset file
- **THEN** the terminal does not show the warning of the model again

### Requirement: A save that the store refuses keeps the file

When the store refuses the `set-field` of a saved asset file, the storage subsystem SHALL print each problem with the path of the asset file, and the line that the last correct model stays. It SHALL NOT change the file, and SHALL NOT send the input again until the file changes again.

#### Scenario: A text file saved as a PNG

- **WHEN** the field of `assets/iron-ring.png` accepts `image/*`, and a person saves the file with text
- **THEN** the terminal shows a line `wishem: problem in <absolute path>/assets/iron-ring.png: ` with the problem that names `application/octet-stream` and `image/*`, and the line `wishem: product: the last correct model stays`, the part `product` does not change, and the file holds the text

### Requirement: A removed asset file is written again

When the watch finds that the file of a map entry of a value of the store does not exist, the storage subsystem SHALL write it again from the hidden store, and SHALL send no input.

#### Scenario: A person removes an asset file

- **WHEN** the construct runs, and a person removes `assets/iron-ring.png`
- **THEN** `assets/iron-ring.png` holds the bytes of the value of the store again, and the record holds no new input

### Requirement: A file in assets that no asset has is ignored

A file in `assets/` whose hash no value of the store holds, and that is not the asset file of a value, SHALL send no input. The storage subsystem SHALL print one warning for each such file name. A file whose name starts with `.` SHALL give no line.

#### Scenario: A new file in assets

- **WHEN** a person copies `notes.png` into `assets/`
- **THEN** the terminal shows one line `wishem: warning in assets/notes.png: no asset has this file, so it is ignored`, and the record holds no new input

### Requirement: A read of state.json adds the entries of its hashes

When a read of `state.json` gives a hash that the byte index does not have, and the hidden store, a file of `assets/`, or a byte file holds its bytes, the storage subsystem SHALL send the `add` input of that hash before the `replace-model` input.

#### Scenario: A hand edit to an earlier hash

- **WHEN** the construct started with the hash `H2`, `.wishem/blobs/` also holds `H1`, and a person changes the hash in `state.json` to `H1`
- **THEN** the record holds `bytes/add` for `H1` and then `store/replace-model`, and the asset file holds the bytes of `H1`

#### Scenario: A hand edit of an item

- **WHEN** a construct runs, `.wishem/blobs/` holds `H3`, the byte index has no entry for `H3`, and a person changes the image of an item in `state.json` to `H3`
- **THEN** the record holds `bytes/add` for `H3` and then `store/replace-model`

#### Scenario: A hand edit to a hash of a byte file

- **WHEN** a construct runs, only `bytes/H5.png` holds the bytes of `H5`, and a person changes the image of an item in `state.json` to `H5`
- **THEN** the record holds `bytes/add` for `H5` and then `store/replace-model`, and `.wishem/blobs/H5` holds the bytes

### Requirement: A storage subsystem with no byte index keeps no bytes

A storage subsystem that its options give no byte index SHALL write no asset file, no map, no byte file, and no file of the hidden store, and SHALL NOT watch `assets/`. A storage subsystem with a byte index and a model with no `bytes` value and no `image-list` item SHALL write no `assets/`, no `asset-files.json`, no `bytes/`, and no `.wishem/`.

#### Scenario: A storage subsystem of a test

- **WHEN** a test attaches a storage subsystem with no byte index, and an input adds an asset
- **THEN** `state.json` holds the asset, and the folder has no `assets/`, no `asset-files.json`, no `bytes/`, and no `.wishem/`

#### Scenario: A model folder with no bytes value

- **WHEN** the construct starts for the base workbench, and an input changes the title
- **THEN** the model folder has no `assets/`, no `asset-files.json`, no `bytes/`, and no `.wishem/`

### Requirement: The jobs of the asset files give a known event to a test

The storage subsystem SHALL call the test option `onAssetScan` at the end of each scan of the asset files, with the paths that it read and the inputs that it sent, and the test option `onAssetWrite` at the end of each run of the write job, with the paths that it wrote and removed, or `held`. `startConstruct` SHALL give the two options with the ID of the store. When the environment variable `WISHEM_TEST_ASSET_EVENTS` is `1`, `wishem start` SHALL print one line for each call.

#### Scenario: A save with no change

- **WHEN** a test runs `wishem start` with `WISHEM_TEST_ASSET_EVENTS=1`, and a person saves an asset file with the bytes that it holds
- **THEN** the output holds the line `wishem: test: asset scan of product: read 1, sent 0`

#### Scenario: A rewind

- **WHEN** a test runs `wishem start` with `WISHEM_TEST_ASSET_EVENTS=1`, and a rewind changes the hash of an asset
- **THEN** the output holds the line `wishem: test: asset write of product: wrote 1, removed 0` after the file holds the restored bytes

### Requirement: The byte storage works in each layout where a construct runs

The hidden store, the asset files, and the file watch SHALL work in each layout where a storage subsystem runs: the workbench and the `wishem` command in the checkout of the repository, and the installed workbench. A product build has no storage subsystem: it holds the asset files and the entries of its hashes, and its store SHALL accept its model.

#### Scenario: The checkout

- **WHEN** `wishem start` of `command/dist/cli.js` runs with a product folder, and a person saves an asset file
- **THEN** the part `product` holds the new hash

#### Scenario: The installed workbench

- **WHEN** the workbench archive is installed, `wishem new` makes a project, and `wishem workbench` runs while a person saves an asset file of the product
- **THEN** the part `product` holds the new hash, and `.wishem/blobs/` of `product/model` holds the bytes

#### Scenario: A product build of a product with an asset

- **WHEN** the designer runs `wishem build` for a product folder with an asset with the hash `H1`, its asset file, and a hidden store, and an end user runs `node run.mjs --port 0` in the build
- **THEN** the build holds `model/assets/` with the asset file, `model/asset-files.json`, `bytes.json` with the entry of `H1`, and no `model/.wishem/`, and a client of the link gets a `welcome` whose part `bytes` holds the entry of `H1` and whose part `store` holds `H1`

### Requirement: The model of the workbench keeps its assets and their bytes

The storage subsystem of the store `store` SHALL keep the assets of the model of the workbench by the same rules as the storage subsystem of the store `product`: `state.json` holds the assets, each `bytes` value of an asset has an asset file in `assets/` of the model folder of the workbench, `asset-files.json` ties the files to the values, and `.wishem/blobs/` of that folder holds the bytes of each hash. The workbench SHALL keep them with and with no product.

#### Scenario: A candidate of the workbench

- **WHEN** the workbench runs with a product, a client puts an image with the target `workbench`, and adds an asset of the workbench whose `Image` component holds the hash
- **THEN** `state.json` of the model folder of the workbench holds the asset, `assets/` of that folder holds one file with the bytes, `asset-files.json` names the file, `.wishem/blobs/<hash>` holds the bytes, and the product folder does not change

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product folder, a client puts an image with the target `workbench`, and adds an asset of the workbench whose `Image` component holds the hash
- **THEN** `state.json` of the model folder of the workbench holds the asset, `assets/` of that folder holds one file with the bytes, `asset-files.json` names the file, `.wishem/blobs/<hash>` holds the bytes, and the workbench makes no product folder

#### Scenario: A restart

- **WHEN** the workbench stops and starts again with the same folders
- **THEN** the part `store` holds the asset, the part `bytes` holds the entry of its hash, and `GET /bytes/<hash>` at the address of the page gives the bytes

#### Scenario: A rewind before the asset

- **WHEN** a client of the link sends `hub/rewind` to the sequence number before `store/add-asset`
- **THEN** the part `store` has no asset, `state.json` of the model folder of the workbench holds no asset, the asset file of the asset is removed, and `.wishem/blobs/<hash>` still holds the bytes

#### Scenario: A hand edit of an asset file of the workbench

- **WHEN** a person saves the asset file of the workbench with the bytes of a second image
- **THEN** the hub records one `store/set-field` with the new hash, and the part `bytes` holds the entry of the new hash

### Requirement: An item image has no asset file

The storage subsystem SHALL keep no asset file and no entry of `asset-files.json` for the image of an item of an `image-list` value, of an entity or of an asset. Its bytes SHALL be in its byte file and in the hidden store.

#### Scenario: A list of images of an asset

- **WHEN** an input sets an `image-list` field of a component of an asset to a list with the image `H2`, and no `bytes` value names `H2`
- **THEN** no file in `assets/` holds the bytes of `H2`, `asset-files.json` names no value for `H2`, and `.wishem/blobs/H2` and `bytes/H2.png` hold them

### Requirement: Each value with no asset file has a byte file

For each hash of an item image of an `image-list` value (of an entity or of an asset) and of a `bytes` value of an entity in the store, the storage subsystem SHALL keep a byte file in `bytes/` of its model folder that holds the bytes of the hash. Values with the same hash SHALL share one file. The name of a new byte file SHALL be the hash and the extension of an asset file of its media type, for example `bytes/sha256-<64 digits>.png`.

#### Scenario: An item image

- **WHEN** an input sets an `image-list` field of a component of an entity to a list with the image `H3`
- **THEN** `bytes/H3.png` holds the bytes of `H3`, and `assets/` and `asset-files.json` do not change

#### Scenario: A bytes value of an entity

- **WHEN** an input sets a `bytes` field of a component of an entity to `H4`, the bytes of a PNG
- **THEN** `bytes/H4.png` holds the bytes of `H4`, and no file in `assets/` changes

#### Scenario: An item image with an asset file of the same hash

- **WHEN** an asset holds `H1` in `assets/first.png`, and an item of an entity names `H1`
- **THEN** `bytes/H1.png` also holds the bytes of `H1`

#### Scenario: A bytes value of an asset

- **WHEN** an input adds an asset whose `Image` component has the hash `H1`, and no item and no entity names `H1`
- **THEN** `bytes/` holds no file of `H1`

### Requirement: The write job keeps the byte files

The write job SHALL write each missing byte file from the hidden store, in one step, before `state.json`. It SHALL remove each file of `bytes/` whose name before its first `.` is a hash that no value of the store needs, after `state.json`. It SHALL NOT remove a file whose hash a value needs. A rewind SHALL be such an input. A file whose name is not a hash SHALL stay, with the file `.gitattributes`. A job SHALL compare its plan with the files that `bytes/` holds at that time.

#### Scenario: A value changes its hash

- **WHEN** the only item that names `H1` changes to `H3`
- **THEN** `bytes/H3.png` exists before `state.json` names `H3`, `bytes/H1.png` does not exist after the job, and `.wishem/blobs/H1` still holds the bytes

#### Scenario: A rewind restores an earlier list

- **WHEN** a list was `[H1, H2]`, an input sets it to `[H3]`, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `bytes/` holds the files of `H1` and `H2` again, and no file of `H3`

#### Scenario: A person removes a byte file

- **WHEN** a person removes `bytes/H3.png` while a construct runs, and then an input changes a different field
- **THEN** the write job of that input writes `bytes/H3.png` again

#### Scenario: A file that no value names

- **WHEN** `bytes/` holds `H9.png`, which no value names, `notes.txt`, and `.gitattributes`
- **THEN** the first write job removes `H9.png`, and `notes.txt` and `.gitattributes` stay

### Requirement: The first write job removes the temporary files

The first write job of a session SHALL remove each temporary file of a stopped write in `bytes/`: a name that starts with `.` and ends with `.tmp`.

#### Scenario: A temporary file of a stopped write

- **WHEN** `bytes/` holds `.H3.png.1a2b3c4d.tmp` when the construct starts
- **THEN** the first write job removes it

### Requirement: A byte file with no bytes in the hidden store is not written

When the hidden store has no bytes for the hash of a missing byte file, the write job SHALL print one line for each such hash and session, `wishem: the hidden store has no bytes for <hash>, so its byte file is not written`, and SHALL continue with the other files.

#### Scenario: An item image with no bytes

- **WHEN** the construct started with the warning for an item image `H4` with no bytes, and an input changes a different field
- **THEN** the terminal shows the line for `H4` one time, `state.json` is written, and `bytes/` holds no file of `H4`

### Requirement: The first write job writes the missing byte files

After the start, the first write job SHALL run also when no input came, and SHALL write each missing byte file. A project whose byte files do not exist, and whose hidden store holds the bytes, SHALL get them with no input. The job SHALL check the bytes of each listed byte file that the start did not read, and SHALL write the file again when its bytes do not agree with its name.

#### Scenario: A project with the bytes only in the hidden store

- **WHEN** the model folder holds an item image `H3` and a `bytes` value of an entity `H4`, `.wishem/blobs/` holds both, `bytes/` does not exist, and the construct starts
- **THEN** after the first write job, `bytes/H3.png` and `bytes/H4.png` hold the bytes, and `state.json` does not change

#### Scenario: A byte file next to an asset file

- **WHEN** `bytes/H1.png` holds the bytes of `H1`, an asset file also holds `H1`, and the construct starts
- **THEN** the first write job writes no byte file, and `onAssetWrite` gives `bytesWritten` `[]`

#### Scenario: A changed byte file next to an asset file

- **WHEN** `bytes/H1.png` holds other bytes, an asset file holds `H1`, `.wishem/blobs/H1` holds its bytes, and the construct starts
- **THEN** the first write job writes `bytes/H1.png` again with the bytes of `H1`

### Requirement: The byte files keep their bytes in git

When the write job makes `bytes/` or finds it, and `bytes/.gitattributes` does not exist, the job SHALL write `bytes/.gitattributes` with the line `* -text` before it writes a byte file. It SHALL NOT change an existing `.gitattributes`. It SHALL NOT make `bytes/` for a model with no needed hash.

#### Scenario: A new byte file

- **WHEN** an input sets an item image to `H3`, and `bytes/` does not exist
- **THEN** `bytes/.gitattributes` holds the line `* -text`, and `bytes/H3.png` exists

#### Scenario: An existing project

- **WHEN** `bytes/` holds the byte files and no `.gitattributes`, and the construct starts
- **THEN** the first write job writes `bytes/.gitattributes`

#### Scenario: A file of a person

- **WHEN** `bytes/.gitattributes` holds other text, and a job runs
- **THEN** the file does not change

#### Scenario: A clone keeps the bytes of an SVG

- **WHEN** an item image is an SVG whose bytes have `\r\n` line ends, a person commits the project with `core.autocrlf=true`, and a second person clones it with `core.autocrlf=false`
- **THEN** the byte file of the clone has the same bytes as the byte file of the project

#### Scenario: A model with no needed hash

- **WHEN** a job runs for a model with no item image and no `bytes` value of an entity
- **THEN** the model folder has no `bytes/`

### Requirement: The start reads the byte files

For a hash of the first model that no asset file holds, the start SHALL read its byte file before `.wishem/blobs/<hash>`. A file of `bytes/` whose name before its first `.` is the hash is its byte file. The start SHALL write to the hidden store the bytes of each byte file that it reads. A byte file whose bytes do not agree with its name SHALL give the warning `the bytes do not agree with the hash, so they are ignored` with its path, and SHALL be ignored.

#### Scenario: A clone with byte files

- **WHEN** a person clones a project with git, its `.gitignore` has the line `.wishem/`, the model folder holds an item image `H3` and a `bytes` value of an entity `H4`, `bytes/` holds their files, and the construct starts for the clone
- **THEN** the construct starts with no problem and no warning, the part `bytes` holds the entries of `H3` and `H4`, `GET /bytes/H3` gives its bytes, and `.wishem/blobs/H3` and `.wishem/blobs/H4` hold the bytes

#### Scenario: A byte file with wrong bytes

- **WHEN** `bytes/H4.png` holds bytes whose hash is not `H4`, `.wishem/blobs/H4` holds the bytes of `H4`, and the construct starts
- **THEN** the terminal shows the warning with the path `bytes/H4.png`, the construct starts, and after the first write job `bytes/H4.png` holds the bytes of `H4`

#### Scenario: A clone with no byte files

- **WHEN** a clone has a `bytes` value of an entity `H4`, and neither `bytes/` nor `.wishem/blobs/` holds its bytes
- **THEN** the command does not start, and the problem names the entity, the component, the field, and `H4`

### Requirement: The storage subsystem does not watch the byte files

The storage subsystem SHALL NOT watch `bytes/`. An event for `bytes` in the model folder SHALL start no read of `state.json` and no scan.

#### Scenario: A write of a byte file

- **WHEN** the write job writes `bytes/H3.png` and no file of the model changes
- **THEN** the storage subsystem sends no input

### Requirement: The write job gives the byte files to a test

The test option `onAssetWrite` SHALL also give the paths of the byte files that the job wrote (`bytesWritten`) and removed (`bytesRemoved`). The keys `written` and `removed` SHALL hold only asset files.

#### Scenario: A new item image

- **WHEN** an input sets an item image to `H3`, a hash with no asset file
- **THEN** the call of `onAssetWrite` of that job has `bytesWritten` `["bytes/H3.png"]` and `written` `[]`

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
- **THEN** its list in the part holds two paths, one for each value, for example `assets/ring.png` and `assets/ring-2.png`

### Requirement: The part of the asset files follows the map

After each write job that writes all its asset files and `asset-files.json`, or that finds them current, the storage subsystem SHALL compare the paths of the map with its part. When they differ, it SHALL send one input `<part>/set` with the whole map, after `state.json` is written, through its input subsystem (the source `files` or `product-files`). A write job that holds its writes SHALL send no such input. After the input, the part SHALL equal the paths of the map.

#### Scenario: A new asset

- **WHEN** an input adds an asset whose `Image` component has a hash that `put` got with the name `Gold Ring`
- **THEN** after the write job, the record holds `product-asset-files/set` with the source `product-files` after the input, and the part `product-asset-files` maps the asset to `["assets/gold-ring.png"]`

#### Scenario: A new version that cannot keep the shared file

- **WHEN** two assets hold `H1` in `assets/ring.png` and `assets/ring-2.png` (one of two equal files), and an input sets on the second asset the hash of a PNG that `put` got with no name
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

### Requirement: The start leaves out a map entry with a refused path

At the start, the storage subsystem SHALL leave out each entry of `asset-files.json` whose path is not `assets/<name>`, with no folder in `<name>`, no `\` in `<name>`, and no `.` at the start of `<name>`. It SHALL keep each other entry of the map. The terminal SHALL show one warning for each entry that it leaves out. A value of an entry that it leaves out SHALL be found by its hash.

#### Scenario: An entry with a path that is not valid

- **WHEN** `asset-files.json` ties a value with the hash `H1` to `assets/a\b.png` and a value with the hash `H2` to `assets/ring-two.png`, `assets/ring.png` holds the bytes of `H1`, `assets/ring-two.png` does not exist, `.wishem/blobs/H2` holds the bytes of `H2`, and the construct starts
- **THEN** the terminal shows the warning `the path "assets/a\b.png" is not a path "assets/<name>", so its entry is ignored` one time and no warning `the map of the asset files is not valid, so it is ignored`, the terminal shows the line `wishem: <path>/assets/ring-two.png does not exist, so it is written again from the hidden store`, and after the first write job `assets/ring-two.png` holds the bytes of `H2` and `asset-files.json` ties the value of `H1` to `assets/ring.png`

#### Scenario: An entry with a field that is not a string

- **WHEN** an entry of `asset-files.json` has a path that is not a string, and the construct starts
- **THEN** the terminal shows the warning `the map of the asset files is not valid, so it is ignored`, and the start finds the files by their hash

### Requirement: A save of an asset file changes only the values of that file

When a person saves an asset file that an entry of the map names, with bytes that differ from the bytes last read from or written to it, the storage subsystem SHALL write the bytes to the hidden store, SHALL send the `add` input of the byte index when the entry is new, and then SHALL send `set-field` only for each value whose entry names that file. The source of the inputs SHALL be the input subsystem of the storage subsystem.

#### Scenario: A save in an image editor

- **WHEN** the construct runs, and a person saves `assets/iron-ring.png` with a PNG of 3 by 1 pixels
- **THEN** the record holds `product-bytes/add` and then `product/set-field` with the new hash, each with the source `product-files`, and the part `product-bytes` holds the entry with `width` `3` and `height` `1`

#### Scenario: A save of the same bytes

- **WHEN** a person saves an asset file with the bytes that it holds
- **THEN** the record of the hub holds no new input

#### Scenario: A save of one of two equal files

- **WHEN** two assets hold `H1` in `assets/ring.png` and `assets/ring-2.png`, and a person saves `assets/ring-2.png` with the bytes of `H2`
- **THEN** the record holds one `product-bytes/add` and then one `product/set-field` with `H2` for the value of `assets/ring-2.png`, the other value keeps `H1`, and `assets/ring.png` does not change

### Requirement: Two entries of the map have different paths

Two entries of the map SHALL NOT have the same path. When a map from an earlier version has one path in two entries, the first entry in model order SHALL keep the path, and each other value SHALL get a file by the rules of a value with no entry.

#### Scenario: A map with one path in two entries

- **WHEN** `asset-files.json` ties `assets/ring.png` to two values of `H1`, `assets/` holds only `ring.png` with the bytes of `H1`, and the construct starts
- **THEN** after the first write job the first value in model order keeps `assets/ring.png`, the second value has a new file with the bytes of `H1` by the rules of a new name, and each entry of `asset-files.json` has a different path

### Requirement: A moved asset file is found by its hash

When the file of a map entry does not exist at the start, a file of `assets/` with the hash of the value that no entry names and no other value has SHALL be the file of the value. The file of a different value SHALL NOT become the file of the value.

#### Scenario: A moved asset file

- **WHEN** the map ties `assets/ring.png` to a value of `H1`, `assets/ring.png` does not exist, `assets/gold-ring.png` holds the bytes of `H1`, and no entry names it
- **THEN** the construct starts, `assets/gold-ring.png` is the file of the value, and the first write job writes `asset-files.json` with the path `assets/gold-ring.png`

### Requirement: The byte storage gives back the entry of a hash of the hidden store

`Construct.bytes` of each store with a byte index SHALL have `ensure(hash)`. For a hash with an entry in the byte index, it SHALL give the entry and SHALL send no input. For a hash with no entry whose bytes the hidden store holds, it SHALL add the entry through the path of a put, and SHALL give it. For a hash with no bytes, it SHALL give no value.

#### Scenario: A hash from before a restart

- **WHEN** no value of the model names `H1`, the hidden store holds its bytes, the construct starts again, and a caller calls `ensure` with `H1`
- **THEN** the hub applies one `add` input of the byte index for `H1`, `/bytes/H1` answers `200`, and a `set-field` input with `H1` is applied

#### Scenario: A second call

- **WHEN** a caller calls `ensure` with `H1` again
- **THEN** the result is the entry, and the record holds no new input

#### Scenario: No bytes

- **WHEN** the hidden store has no file of `H9`
- **THEN** `ensure` gives no value
