## ADDED Requirements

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
