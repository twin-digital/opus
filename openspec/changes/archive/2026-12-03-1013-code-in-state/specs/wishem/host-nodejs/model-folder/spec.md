# Spec Delta

## MODIFIED Requirements

### Requirement: The asset files and the hidden store are not model data

A model folder MAY hold the folder `assets`, with the asset files, the file `asset-files.json`, the map of the asset files, and the folder `.wishem`, with the hidden store (a cache, `wishem/host-nodejs/byte-storage`) and the replaced files of the code storages (no cache, `wishem/host-nodejs/code-storage`). The model data SHALL come only from `definitions` and `state.json`.

#### Scenario: A folder with asset files

- **WHEN** a model folder holds `assets/iron-ring.png`, `asset-files.json`, `.wishem/blobs/<hash>`, and `.wishem/replaced/<time>/scripts/Color.ts`
- **THEN** the model data is the model data of `definitions` and `state.json`, and `readModelFolder` gives no problem for the two folders and the map
