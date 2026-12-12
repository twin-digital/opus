## MODIFIED Requirements

### Requirement: The map of the asset files ties each file to its values

The storage subsystem SHALL keep `asset-files.json` next to `state.json`. The map SHALL hold, for each `bytes` value of an asset, one entry with the path of its asset file, the asset, the component, and the field. Two entries SHALL NOT have the same path. The map SHALL hold no hash. The storage subsystem SHALL write the map with the asset files and `state.json`, only when it changes. The map SHALL NOT be in `.wishem/`, and SHALL NOT be model data.

#### Scenario: A new asset

- **WHEN** an input adds an asset whose `Image` component has the hash `H1`, and the storage subsystem writes `assets/iron-ring.png`
- **THEN** `asset-files.json` holds one entry with the path `assets/iron-ring.png`, the ID of the asset, the ID of the component, and the ID of the field

#### Scenario: Two values with the same hash

- **WHEN** two assets hold `H1`
- **THEN** `asset-files.json` holds two entries, each with a different path

#### Scenario: A map with one path in two entries

- **WHEN** `asset-files.json` ties `assets/ring.png` to two values of `H1`, `assets/` holds only `ring.png` with the bytes of `H1`, and the construct starts
- **THEN** after the first write job the first value in model order keeps `assets/ring.png`, the second value has a new file with the bytes of `H1` by the rules of a new name, and each entry of `asset-files.json` has a different path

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

### Requirement: A value with no map entry is found by its hash

For a `bytes` value of an asset with no entry in the map, the start SHALL hash each file of `assets/`, and the first value in model order SHALL take a file with its hash. Each other value with that hash SHALL take another file with the hash that no value has, else a new file with the rules of a new name.

#### Scenario: A project with no map

- **WHEN** a project folder has `state.json` that names `H1`, `assets/ring.png` with the bytes of `H1`, and no `asset-files.json`
- **THEN** the construct starts with no problem, `assets/ring.png` is the file of the value, and the first write job writes `asset-files.json` with the entry of the value

### Requirement: Each bytes value of an asset has an asset file

The storage subsystem SHALL keep one file in `assets/` of its model folder for each `bytes` value of a component of an asset in the store, with the bytes of that value. Two values with the same hash SHALL have two files. An entity SHALL have no asset file. The extension of the file SHALL follow the media type of the bytes: `.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, or `.bin` for each other media type.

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

## REMOVED Requirements

### Requirement: The storage subsystem watches the asset files

**Reason**: A save sent `set-field` for each value of the old hash, so a save of one file changed each asset with the same picture.

**Migration**: The requirement "A save of an asset file changes only the values of that file" replaces it. It sends `set-field` only for the values whose map entry names the saved file.

## ADDED Requirements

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

### Requirement: A moved asset file is found by its hash

When the file of a map entry does not exist at the start, a file of `assets/` with the hash of the value that no entry names and no other value has SHALL be the file of the value. The file of a different value SHALL NOT become the file of the value.

#### Scenario: A moved asset file

- **WHEN** the map ties `assets/ring.png` to a value of `H1`, `assets/ring.png` does not exist, `assets/gold-ring.png` holds the bytes of `H1`, and no entry names it
- **THEN** the construct starts, `assets/gold-ring.png` is the file of the value, and the first write job writes `asset-files.json` with the path `assets/gold-ring.png`
