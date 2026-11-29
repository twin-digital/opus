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

### Requirement: The storage subsystem can tell a test that it is idle

The storage subsystem SHALL take the test option `onIdle`, and SHALL call it each time its queue of reads and writes becomes empty. The queue SHALL hold the write jobs, the reads of the model folder, the asset steps of a write job, and the scans of the asset files.

#### Scenario: A write and the read after it

- **WHEN** a change of the store makes the storage subsystem write `state.json`
- **THEN** `onIdle` is called after the write and after the read that follows it, and not while a job runs

#### Scenario: A scan of an asset file

- **WHEN** a person saves an asset file, and the storage subsystem scans it
- **THEN** `onIdle` is called after the scan and the jobs that it starts end, and not while the scan runs

## ADDED Requirements

### Requirement: The asset files and the hidden store are not model data

A model folder MAY hold the folder `assets`, with the asset files, the file `asset-files.json`, the map of the asset files, and the folder `.wishem`, the cache of the workbench with the hidden store, as `wishem/host-nodejs/byte-storage` gives. The model data SHALL come only from `definitions` and `state.json`.

#### Scenario: A folder with asset files

- **WHEN** a model folder holds `assets/iron-ring.png`, `asset-files.json`, and `.wishem/blobs/<hash>`
- **THEN** the model data is the model data of `definitions` and `state.json`, and `readModelFolder` gives no problem for the two folders and the map
