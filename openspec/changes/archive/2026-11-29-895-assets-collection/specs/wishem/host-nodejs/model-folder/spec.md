# Spec Delta

## ADDED Requirements

### Requirement: state.json holds the assets

`state.json` MAY hold the key `assets`, the list of the assets of the model. A `state.json` with no `assets` SHALL give a model with no asset. The storage subsystem SHALL compare the assets with the assets that were last read from or written to `state.json`, in the same way as the entities. A hand edit of the assets SHALL go to the store as one `replace-model` input.

#### Scenario: A model folder with an asset

- **WHEN** `state.json` holds one entity and one asset, and the definition files declare the component types of the two
- **THEN** the part `store` holds the entity and the asset

#### Scenario: A hand edit of a hash

- **WHEN** the construct runs, and a person changes the hash of an asset in `state.json` and saves the file
- **THEN** the record of the hub holds one `store/replace-model` input with the source `files`, and the part `store` holds the new hash

#### Scenario: A hand edit that removes an asset that an entity uses

- **WHEN** the construct runs, and a person removes from `state.json` an asset that an `asset` field of an entity names
- **THEN** the terminal shows a problem that names `state.json` and the ID of the asset, the part `store` does not change, and the record of the hub holds no new input

### Requirement: A change of the assets is written to state.json

The rules for a write of the entities SHALL also apply to the assets: when the assets of the store differ from the assets that were last read from or written to `state.json`, and the store has the definitions of the disk, the storage subsystem SHALL write `state.json`. The file SHALL hold the key `entities`, and then the key `assets` when the store has one asset or more.

#### Scenario: An input adds an asset

- **WHEN** the store holds no asset, and an input subsystem sends `store/add-asset`
- **THEN** `state.json` holds the key `entities` and then the key `assets` with the new asset, and a new read of the model folder gives the same model as the part `store`

#### Scenario: An input removes the last asset

- **WHEN** the store holds one asset that no field names, and an input subsystem sends `store/remove-asset` for it
- **THEN** `state.json` holds only the key `entities`

#### Scenario: A rewind restores a hash

- **WHEN** an input sets the hash of an asset from `H1` to `H2`, and then an input subsystem sends `hub/rewind` with the sequence number before that input
- **THEN** `state.json` holds `H1` after the write ends

#### Scenario: A model folder with no asset

- **WHEN** the construct runs for the base workbench, and an input sets a title
- **THEN** `state.json` holds no key `assets`

#### Scenario: A change of a definition and an asset

- **WHEN** the `definitions` folder is read-only, an input changes a label of a component type, and then an input adds an asset
- **THEN** the storage subsystem does not write `state.json`

## MODIFIED Requirements

### Requirement: Model folder layout

A model folder SHALL hold a `definitions` folder and a `state.json` file. Each `.json` file in `definitions` SHALL hold one component type. `state.json` SHALL hold an object with the key `entities`, the list of the entities, and MAY hold the key `assets`, the list of the assets. A file in `definitions` that does not end in `.json` SHALL be ignored.

#### Scenario: A model with one component type and one entity

- **WHEN** a model folder holds `definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json` and `state.json`
- **THEN** the model data has the component type of that file in `definitions`, and the entities of `state.json` in `entities`

#### Scenario: No state file

- **WHEN** a model folder has no `state.json`
- **THEN** the folder gives no model, and the problem names the missing file

#### Scenario: No definitions

- **WHEN** a model folder has no `definitions` folder, or the folder is empty
- **THEN** the model data has no component types, and this is not a problem

#### Scenario: A file that is not a definition

- **WHEN** `definitions` holds a file with the name `notes.txt`
- **THEN** the file is ignored

#### Scenario: The folder does not exist

- **WHEN** the path of the model folder does not exist
- **THEN** the folder gives no model, and the problem names the path

#### Scenario: A state file with assets

- **WHEN** `state.json` holds the keys `entities` and `assets`
- **THEN** the model data has the entities of `state.json` in `entities` and the assets of `state.json` in `assets`

### Requirement: A problem names its file

When the model data from a folder is not correct, each problem that comes from one file SHALL name that file. When the model data from a folder is correct, each warning that comes from one file SHALL name that file.

#### Scenario: A field type that is not known

- **WHEN** a definition file declares a field with the type `number`
- **THEN** the problem names that definition file

#### Scenario: A component type that is not defined

- **WHEN** an entity in `state.json` uses a component type that no definition file declares
- **THEN** the problem names `state.json`

#### Scenario: Two definition files with the same label

- **WHEN** the definition files `definitions/a.json` and `definitions/b.json` of the model folder have the label `AppBar` and different IDs
- **THEN** the terminal shows the line `wishem: warning in definitions/b.json: ` and the text of the warning, and the model is correct

#### Scenario: A problem of an asset

- **WHEN** an asset in `state.json` has a `bytes` field with a value that is not a content hash
- **THEN** the problem names `state.json`
