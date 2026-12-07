## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: The hidden store keeps the bytes of each hash

The storage subsystem SHALL keep the bytes of each hash in the file `.wishem/blobs/<hash>` of its model folder. The hidden store SHALL be a local cache: a start SHALL need no file of it for a hash that an asset file or a byte file holds. The storage subsystem SHALL write each file in one step, so that a reader never gets part of it. It SHALL write the bytes before the input that names the hash. It SHALL NOT change or remove a file of the hidden store.

#### Scenario: The bytes come before the input

- **WHEN** a person saves an asset file with new bytes
- **THEN** `.wishem/blobs/<hash>` exists when the hub applies the input that names the new hash

#### Scenario: An earlier version stays

- **WHEN** an asset had the hash `H1`, and an input changes it to `H2`
- **THEN** `.wishem/blobs/H1` and `.wishem/blobs/H2` exist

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

### Requirement: An item image has no asset file

The storage subsystem SHALL keep no asset file and no entry of `asset-files.json` for the image of an item of an `image-list` value, of an entity or of an asset. Its bytes SHALL be in its byte file and in the hidden store.

#### Scenario: A list of images of an asset

- **WHEN** an input sets an `image-list` field of a component of an asset to a list with the image `H2`, and no `bytes` value names `H2`
- **THEN** no file in `assets/` holds the bytes of `H2`, `asset-files.json` names no value for `H2`, and `.wishem/blobs/H2` and `bytes/H2.png` hold them
