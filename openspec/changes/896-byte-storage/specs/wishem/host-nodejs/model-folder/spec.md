## MODIFIED Requirements

### Requirement: The store follows the model files

The storage subsystem SHALL watch `state.json` and the `definitions` folder. After `state.json` or a file of `definitions` changes, is added, or is removed, the storage subsystem SHALL read the model folder again and SHALL send the model to the store as one `replace-model` input. A restart of the process SHALL NOT be necessary. A change of an asset file SHALL follow `wishem/host-nodejs/byte-storage`.

#### Scenario: A hand edit to the authored state

- **WHEN** the construct runs, and a person changes the title in `state.json` from `Wishem` to `Wishem workbench` and saves the file
- **THEN** the part `store` of the joined state holds `Wishem workbench`, in less than 2 seconds

#### Scenario: A hand edit to a definition

- **WHEN** the construct runs, and a person changes the label of a component type in its definition file
- **THEN** the part `store` holds the new label

#### Scenario: A new definition file

- **WHEN** the construct runs, and a person adds a correct definition file to `definitions`
- **THEN** the part `store` holds the new component type

#### Scenario: A save through a temporary file

- **WHEN** an editor saves `state.json` as a temporary file and then renames it to `state.json`
- **THEN** the part `store` holds the new content

#### Scenario: The source of the input

- **WHEN** a person saves a change to `state.json`
- **THEN** the record of the hub holds one `store/replace-model` input with the source `files`

#### Scenario: A write in the hidden store

- **WHEN** the storage subsystem writes a file in `.wishem/`
- **THEN** the storage subsystem sends no input for it, and does not read `state.json` again

## ADDED Requirements

### Requirement: The asset files and the hidden store are not model data

A model folder MAY hold the folder `assets`, with the asset files, the file `asset-files.json`, the map of the asset files, and the folder `.wishem`, the cache of the workbench with the hidden store, as `wishem/host-nodejs/byte-storage` gives. The model data SHALL come only from `definitions` and `state.json`.

#### Scenario: A folder with asset files

- **WHEN** a model folder holds `assets/iron-ring.png`, `asset-files.json`, and `.wishem/blobs/<hash>`
- **THEN** the model data is the model data of `definitions` and `state.json`, and `readModelFolder` gives no problem for the two folders and the map
