## Purpose

The picture history records the earlier hashes of each `bytes` value of an asset in a model folder, so that a person and the agent can find and restore an earlier version of a picture.

## ADDED Requirements

### Requirement: Each storage subsystem with a byte index keeps a picture history

A storage subsystem with a byte index SHALL keep the picture history of its model folder in the file `.wishem/picture-history.json`. A storage subsystem with no byte index SHALL keep no picture history. The file SHALL be local: the hidden store holds the bytes of its hashes.

#### Scenario: The product model folder

- **WHEN** the workbench starts with a product whose model has one asset with a `bytes` value
- **THEN** the product model folder has the file `.wishem/picture-history.json`

#### Scenario: A storage subsystem with no byte index

- **WHEN** a storage subsystem with no byte index starts
- **THEN** it writes no file `.wishem/picture-history.json`

### Requirement: The content of the picture history

The file SHALL have the form `{ "version": 1, "values": { "<asset>/<component>/<field>": [ { "hash": "<hash>", "at": "<ISO 8601 time>" } ] } }`. Each list SHALL hold one entry for each hash, with the last time that the value got that hash. The list SHALL be in the order of `at`, newest first. A list SHALL hold at most 50 entries, and the write SHALL remove the oldest entries above that number.

#### Scenario: One hash two times

- **WHEN** a value has the hash `H1`, then `H2`, then `H1` again
- **THEN** the list of the value holds two entries, `H1` first with the time of the last change, and `H2` second

#### Scenario: More than 50 hashes

- **WHEN** a value gets its 51st different hash
- **THEN** the list holds 50 entries, and the oldest hash is not in it

### Requirement: Each change of a value records the new hash

When an applied input changes a `bytes` value of an asset in the store of the storage subsystem, the storage subsystem SHALL record the new hash of the value with the time of the change. This SHALL apply to each source of the input: the page, a wish, a hand edit of an asset file, an undo, and a rewind. A clear of a value and a removal of an asset SHALL record no entry and SHALL keep the list.

#### Scenario: A change from the page

- **WHEN** the asset `hero` has the hash `H1`, and the page sends `product/set-field` with the hash `H2` on its `bytes` field
- **THEN** the list of that value holds `H2` first and `H1` second

#### Scenario: A hand edit of an asset file

- **WHEN** a person saves new bytes with the hash `H3` in `assets/hero.png`
- **THEN** the list of the value of `hero` holds `H3` first

#### Scenario: An undo

- **WHEN** the value of `hero` changed from `H1` to `H2`, and the bar `Changes` undoes that change
- **THEN** the list of the value holds `H1` first and `H2` second

#### Scenario: A removed asset

- **WHEN** the designer removes the asset `hero`
- **THEN** the file keeps the list of each value of `hero`

### Requirement: The start records each value that the history does not have

At the start, the storage subsystem SHALL record the hash of each `bytes` value of an asset whose list does not hold that hash, with the time of the start. A value whose list holds its hash SHALL keep its list.

#### Scenario: A first start

- **WHEN** the workbench starts with a model folder that has no file `.wishem/picture-history.json`, and the asset `hero` has the hash `H1`
- **THEN** the file holds the list of the value of `hero` with one entry `H1`

#### Scenario: A file that changed while no construct ran

- **WHEN** the list of the value of `hero` holds `H1`, and a person saved `assets/hero.png` with the hash `H2` while no construct ran
- **THEN** after the start the list holds `H2` first and `H1` second

### Requirement: A picture history file that is not correct

When the file `.wishem/picture-history.json` is not valid JSON or does not have the form, the storage subsystem SHALL log one warning, SHALL start with an empty history, and SHALL replace the file at its next write. An entry with a hash that is not a valid hash SHALL be left out, with no error.

#### Scenario: Text that is not JSON

- **WHEN** the file holds `{ not json`, and the workbench starts
- **THEN** the log holds one warning that names `.wishem/picture-history.json`, and the start ends with no error

### Requirement: A write of the picture history

The storage subsystem SHALL write the file in one step, so that a reader never gets part of it. A failed write SHALL log one warning and SHALL NOT stop the storage subsystem or refuse an input.

#### Scenario: A folder that cannot be written

- **WHEN** a write of `.wishem/picture-history.json` fails
- **THEN** the log holds one warning, and the hub applies the next input

### Requirement: Construct.bytes gives the versions of a value

`Construct.bytes` SHALL give `versions` for each store with a byte index. `versions(asset, component, field)` SHALL give the entries of the list of the value, newest first, each with its hash, its time, `current` (whether the value has the hash now), and either the byte index entry of the hash or `missing: true` when the hidden store does not hold its bytes. A value with no list SHALL give an empty list.

#### Scenario: Two versions

- **WHEN** the list of the value of `hero` holds `H2` (the value now) and `H1`, and a program calls `versions` with the asset, the component, and the field of `hero`
- **THEN** it gives `H2` with `current` `true` and `H1` with `current` `false`, each with its media type, width, and height

#### Scenario: A value with no list

- **WHEN** a program calls `versions` for a value that the history does not have
- **THEN** it gives an empty list

### Requirement: A read of the versions adds the entries of the byte index

For a hash of the list with bytes in the hidden store and with no entry in the byte index, `versions` SHALL first add the entry, as `put` does, so that the bytes handler serves the hash and the store accepts it. It SHALL add no entry for a hash whose bytes are missing.

#### Scenario: A version after a restart

- **WHEN** the byte index has no entry for `H1` after a restart, and a program calls `versions`
- **THEN** the record holds one `product-bytes/add` for `H1`, and the bytes handler serves `/bytes/H1`

#### Scenario: Bytes that the hidden store does not hold

- **WHEN** a person removed `.wishem/blobs/H1`, and a program calls `versions`
- **THEN** the entry of `H1` has `missing` `true`, and the record holds no `add` for `H1`
