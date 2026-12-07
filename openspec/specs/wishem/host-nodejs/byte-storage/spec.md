# wishem/host-nodejs/byte-storage Specification

## Purpose

Defines how a Node.js process keeps the bytes of the assets of a model folder: the hidden store of bytes by hash, the readable asset files, the byte index of each store, the file watch of the asset files, and the bytes API of a construct.

## Requirements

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

### Requirement: The map of the asset files ties each file to its values

The storage subsystem SHALL keep the file `asset-files.json` at the root of its model folder, next to `state.json`. The map SHALL hold, for each `bytes` value of an asset, one entry with the path of its asset file, the asset, the component, and the field. The map SHALL hold no hash. The storage subsystem SHALL write the map in the same write job as the asset files and `state.json`, and only when its content changes. The map SHALL NOT be in `.wishem/`, and it SHALL NOT be model data.

#### Scenario: A new asset

- **WHEN** an input adds an asset whose `Image` component has the hash `H1`, and the storage subsystem writes `assets/iron-ring.png`
- **THEN** `asset-files.json` holds one entry with the path `assets/iron-ring.png`, the ID of the asset, the ID of the component, and the ID of the field

#### Scenario: Two values with the same hash

- **WHEN** two assets hold `H1`
- **THEN** `asset-files.json` holds two entries with the same path

#### Scenario: A map that is not valid

- **WHEN** `asset-files.json` holds text that is not JSON of the form of the map, and the construct starts
- **THEN** the terminal shows the warning `the map of the asset files is not valid, so it is ignored`, the start finds the files by their hash, and the first write job writes a new map

### Requirement: At the start, state.json is the truth

At the start, the storage subsystem SHALL read the file of each entry of the map. When the hash of the file equals the value in `state.json`, the file SHALL be the file of the value. The start SHALL write to the hidden store the bytes of each such file that it does not have.

#### Scenario: A clone with the map and no hidden store

- **WHEN** a person copies a project folder with `asset-files.json` and with no `.wishem/` folder, its `state.json` names `H1`, and `assets/ring.png` holds bytes with the hash `H1`, and the construct starts for the copy
- **THEN** the construct starts with no problem and no line about a changed file, the part `product` equals the model of `state.json`, `assets/ring.png` is the file of the value, and `.wishem/blobs/H1` holds those bytes

#### Scenario: Two values with the same hash

- **WHEN** `state.json` names `H1` in two assets, and `assets/` holds one file with the bytes of `H1`
- **THEN** the construct starts, and no second file is written for `H1`

### Requirement: A missing asset file is written again from the hidden store

When the file of a map entry does not exist at the start, and `.wishem/blobs/` holds correct bytes of the hash of the value, the start SHALL print one line that names the file, and the storage subsystem SHALL write the file again at the path of the entry. When no file holds the bytes of the hash, the start SHALL give a problem that names the path, the asset, the component, the field, and the hash.

#### Scenario: A missing asset file with bytes in the hidden store

- **WHEN** the map ties `assets/ring.png` to a value with the hash `H1`, the file does not exist, and `.wishem/blobs/H1` holds the bytes of `H1`
- **THEN** the construct starts, the terminal shows the line `wishem: <path>/assets/ring.png does not exist, so it is written again from the hidden store`, and `assets/ring.png` holds the bytes of `H1` after the first write job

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

For a `bytes` value of an asset with no entry in the map, the start SHALL hash each file of `assets/`, and the file whose hash the value holds SHALL be its file. Two values with the same hash SHALL share one file.

#### Scenario: A project with no map

- **WHEN** a project folder has `state.json` that names `H1`, `assets/ring.png` with the bytes of `H1`, and no `asset-files.json`
- **THEN** the construct starts with no problem, `assets/ring.png` is the file of the value, and the first write job writes `asset-files.json` with the entry of the value

### Requirement: The hidden store keeps the bytes of each hash

The storage subsystem SHALL keep the bytes of each hash in the file `.wishem/blobs/<hash>` of its model folder. The hidden store SHALL be a local cache: a start SHALL need no file of it for a hash that an asset file holds. The storage subsystem SHALL write each file in one step, so that a reader never gets part of it. It SHALL write the bytes before the input that names the hash. It SHALL NOT change or remove a file of the hidden store.

#### Scenario: The bytes come before the input

- **WHEN** a person saves an asset file with new bytes
- **THEN** `.wishem/blobs/<hash>` exists when the hub applies the input that names the new hash

#### Scenario: An earlier version stays

- **WHEN** an asset had the hash `H1`, and an input changes it to `H2`
- **THEN** `.wishem/blobs/H1` and `.wishem/blobs/H2` exist

### Requirement: A construct writes and reads bytes by hash

`Construct.bytes` SHALL give, for each store, `put` and `read`. `put` SHALL write the bytes to the hidden store, SHALL send the `add` input of the byte index when the byte index has no entry for the hash, and SHALL give the hash and the entry. When the hub refuses the input, `put` SHALL give the rejection of the hub, with its reason and its problems. `read` SHALL give the bytes of a hash, or no value when the hidden store does not have them.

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

For each `bytes` value of a component of an asset in the store, the storage subsystem SHALL keep a file in `assets/` of its model folder that holds the bytes of that value. Values with the same hash SHALL share one file. A `bytes` value of a component of an entity SHALL have no asset file. The extension of the file SHALL follow the media type of the bytes: `.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, or `.bin` for each other media type.

#### Scenario: An added asset

- **WHEN** a program calls `put` with a PNG and the name `iron-ring`, and then an input adds an asset whose `Image` component has that hash
- **THEN** `assets/iron-ring.png` holds the bytes of the PNG

#### Scenario: A second asset with the same bytes

- **WHEN** `assets/iron-ring.png` holds the bytes of `H1`, and an input adds a second asset with `H1`
- **THEN** no new file is in `assets/`

#### Scenario: A bytes value of an entity

- **WHEN** an input sets a `bytes` field of a component of an entity
- **THEN** no file in `assets/` changes

### Requirement: An asset file has a name that a person can read

The name of a new asset file SHALL come from the name that the writer gave to `put` for its hash, and else from the label of the component type and the first eight digits of the UUID of the asset, for example `image-5f0e1d2c`. The name SHALL hold only lowercase letters, digits, and hyphens, with at most 64 characters, and SHALL NOT be a reserved device name of Windows.

#### Scenario: No name from the writer

- **WHEN** an input adds the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f` with an `Image` component, and `put` got no name for its hash
- **THEN** the file is `assets/image-5f0e1d2c.png`

#### Scenario: A reserved name of Windows

- **WHEN** `put` gets the name `CON` for a PNG, and an input adds an asset with its hash
- **THEN** the file is `assets/con-asset.png`

### Requirement: The name of an asset file is unique and stays

When a different hash has the name, the storage subsystem SHALL add `-2`, `-3`, and so on. The name of the file of a value SHALL NOT change when the value gets a new hash and no other value holds the old hash.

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

In a write job, the storage subsystem SHALL write the asset files after the added definitions and the changed definitions that remove no field, then `asset-files.json`, and then `state.json`. It SHALL remove each asset file whose hash no value holds last, after the changed definitions that remove a field and the removals of definition files. Between two writes of a job, a read or a scan SHALL send no input. This order extends the order of `wishem/host-nodejs/model-folder`.

#### Scenario: A removed asset

- **WHEN** an input removes an asset that no field names, and no other value holds its hash
- **THEN** its asset file does not exist after the write, and `.wishem/blobs/` still holds its bytes

#### Scenario: A change of a definition and an asset file

- **WHEN** the storage subsystem has a byte index, an input subsystem sends `bytes/add` for `H2`, and then `store/replace-model` that adds the component type `Flicker` with an entity and changes the hash of an asset from `H1` to `H2`
- **THEN** the file of `Flicker` is written first, then the asset file, then `asset-files.json` when it changes, and then `state.json`, and each folder between two writes gives a correct model

### Requirement: The storage subsystem watches the asset files

When a person saves an asset file of a hash that a value of the store holds, with bytes that differ from the bytes that were last read from or written to it, the storage subsystem SHALL write the bytes to the hidden store, SHALL send the `add` input of the byte index when the entry is new, and then SHALL send `set-field` for the `bytes` field of each value that holds the old hash. The source of the inputs SHALL be the input subsystem of the storage subsystem.

#### Scenario: A save in an image editor

- **WHEN** the construct runs, and a person saves `assets/iron-ring.png` with a PNG of 3 by 1 pixels
- **THEN** the record holds `product-bytes/add` and then `product/set-field` with the new hash, each with the source `product-files`, and the part `product-bytes` holds the entry with `width` `3` and `height` `1`

#### Scenario: A save of the same bytes

- **WHEN** a person saves an asset file with the bytes that it holds
- **THEN** the record of the hub holds no new input

#### Scenario: A save of a shared file

- **WHEN** two assets hold `H1`, and a person saves their asset file with the bytes of `H2`
- **THEN** the record holds one `product-bytes/add` and then one `product/set-field` with `H2` for each of the two values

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

When the watch finds that the asset file of a hash that a value of the store holds does not exist, the storage subsystem SHALL write it again from the hidden store, and SHALL send no input.

#### Scenario: A person removes an asset file

- **WHEN** the construct runs, and a person removes `assets/iron-ring.png`
- **THEN** `assets/iron-ring.png` holds the bytes of the value of the store again, and the record holds no new input

### Requirement: A file in assets that no asset has is ignored

A file in `assets/` whose hash no value of the store holds, and that is not the asset file of a value, SHALL send no input. The storage subsystem SHALL print one warning for each such file name. A file whose name starts with `.` SHALL give no line.

#### Scenario: A new file in assets

- **WHEN** a person copies `notes.png` into `assets/`
- **THEN** the terminal shows one line `wishem: warning in assets/notes.png: no asset has this file, so it is ignored`, and the record holds no new input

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

The storage subsystem SHALL keep no asset file and no entry of `asset-files.json` for the image of an item of an `image-list` value, of an entity or of an asset. Its bytes SHALL be in the hidden store.

#### Scenario: A list of images of an asset

- **WHEN** an input sets an `image-list` field of a component of an asset to a list with the image `H2`, and no `bytes` value names `H2`
- **THEN** no file in `assets/` holds the bytes of `H2`, `asset-files.json` names no value for `H2`, and `.wishem/blobs/H2` holds them
