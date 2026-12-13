# Spec Delta

## ADDED Requirements

### Requirement: The start leaves out a map entry with a refused path

At the start, the storage subsystem SHALL leave out each entry of `asset-files.json` whose path is not `assets/<name>`, with no folder in `<name>`, no `\` in `<name>`, and no `.` at the start of `<name>`. It SHALL keep each other entry of the map. The terminal SHALL show one warning for each entry that it leaves out. A value of an entry that it leaves out SHALL be found by its hash.

#### Scenario: An entry with a path that is not valid

- **WHEN** `asset-files.json` ties a value with the hash `H1` to `assets/a\b.png` and a value with the hash `H2` to `assets/ring-two.png`, `assets/ring.png` holds the bytes of `H1`, `assets/ring-two.png` does not exist, `.wishem/blobs/H2` holds the bytes of `H2`, and the construct starts
- **THEN** the terminal shows the warning `the path "assets/a\b.png" is not a path "assets/<name>", so its entry is ignored` one time and no warning `the map of the asset files is not valid, so it is ignored`, the terminal shows the line `wishem: <path>/assets/ring-two.png does not exist, so it is written again from the hidden store`, and after the first write job `assets/ring-two.png` holds the bytes of `H2` and `asset-files.json` ties the value of `H1` to `assets/ring.png`

#### Scenario: An entry with a field that is not a string

- **WHEN** an entry of `asset-files.json` has a path that is not a string, and the construct starts
- **THEN** the terminal shows the warning `the map of the asset files is not valid, so it is ignored`, and the start finds the files by their hash

## MODIFIED Requirements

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

#### Scenario: Two asset files with the same bytes

- **WHEN** `asset-files.json` ties a value of `H1` to `assets/ring.png` in its first entry and a second value of `H1` to `assets/ring-copy.png`, both files hold the bytes of `H1`, and the construct starts
- **THEN** after the first write job `assets/` holds `ring.png` and no `ring-copy.png`, both entries of `asset-files.json` name `assets/ring.png`, and `.wishem/blobs/H1` holds the bytes of `H1`
