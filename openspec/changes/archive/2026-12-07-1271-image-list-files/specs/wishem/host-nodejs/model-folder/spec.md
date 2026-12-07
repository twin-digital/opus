## MODIFIED Requirements

### Requirement: A write loses no save of a person

The storage subsystem SHALL write or remove `state.json` and each definition file, and SHALL write `asset-files.json` and each asset file, only when the file holds the text or the bytes that the storage subsystem last read from or wrote to it. Otherwise it SHALL leave the file, print one line, and read the model folder again, so that the saved version becomes an input. The storage subsystem SHALL write and remove a byte file with no such check (`wishem/host-nodejs/byte-storage`).

#### Scenario: A save between the plan and the write of state.json

- **WHEN** a person saves `state.json` after the storage subsystem plans its write and before the write replaces the file
- **THEN** `state.json` holds the version of the person, the storage subsystem does not overwrite it, and the version becomes an input

#### Scenario: A save between the plan and the write of a definition file

- **WHEN** a person saves a definition file after the storage subsystem plans its write and before the write replaces the file
- **THEN** the file holds the version of the person, and the storage subsystem does not overwrite it

#### Scenario: The commit step

- **WHEN** the storage subsystem writes a model file, an asset file, or `asset-files.json`, or removes a model file
- **THEN** it uses the commit step of the code storage (`wishem/host-nodejs/code-storage`): it keeps a second name of the file with a hard link, compares that file with the last text or hash, and renames the new file over the path; the path always has a whole file; when the path has a newer file than the kept file, the kept file goes to `.wishem/replaced/` with one line that names it

#### Scenario: A save of an asset file between the plan and the write

- **WHEN** a person saves an asset file after the storage subsystem plans its write and before the write replaces the file
- **THEN** the file holds the version of the person, the storage subsystem reads the file again, and the store holds the bytes of the person; later write jobs go on

#### Scenario: A byte file

- **WHEN** the storage subsystem writes or removes a byte file (`wishem/host-nodejs/byte-storage`)
- **THEN** it does not compare the file with the bytes that it last read from or wrote to it, and it keeps no copy in `.wishem/replaced/`

### Requirement: The asset files and the hidden store are not model data

A model folder MAY hold the folder `assets`, with the asset files, the file `asset-files.json`, the map of the asset files, the folder `bytes`, with the byte files and the file `.gitattributes` (`wishem/host-nodejs/byte-storage`), and the folder `.wishem`, with the hidden store (a cache, `wishem/host-nodejs/byte-storage`) and the replaced files of the code storages (no cache, `wishem/host-nodejs/code-storage`). The model data SHALL come only from `definitions` and `state.json`.

#### Scenario: A folder with asset files

- **WHEN** a model folder holds `assets/iron-ring.png`, `asset-files.json`, `bytes/<hash>.png`, `.wishem/blobs/<hash>`, and `.wishem/replaced/<time>/scripts/Color.ts`
- **THEN** the model data is the model data of `definitions` and `state.json`, and `readModelFolder` gives no problem for the three folders and the map
