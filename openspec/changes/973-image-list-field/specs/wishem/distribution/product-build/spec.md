# Spec Delta

## MODIFIED Requirements

### Requirement: A product build holds the entries of its hashes

When the model has a `bytes` value or an `image-list` item, the product build SHALL hold `bytes.json`, with the entry of each hash of the model that has bytes, the image of each item included, and no other entry. The bundles of `run.mjs` and `construct.mjs` SHALL hold no module of `image-size`. An asset file that differs from `state.json` or that does not exist SHALL stop the build with a problem that names the file.

#### Scenario: A product with an asset

- **WHEN** the designer builds a product folder that holds an asset with the hash `H1`, `assets/ring.png` with the bytes of `H1`, and `.wishem/blobs/` with two earlier versions
- **THEN** the build holds `model/assets/ring.png`, `model/asset-files.json`, `bytes.json` with the entry of `H1` only, and no `model/.wishem/`, and no module of `image-size` is in the bundle of `run.mjs` or of `construct.mjs`

#### Scenario: A hash with no bytes

- **WHEN** the designer builds a product folder whose `state.json` names a hash that no file of `assets/` and no file of `.wishem/blobs/` holds
- **THEN** the command prints the problem that names the asset, the component, the field, and the hash, writes no build, and ends with exit code 1

#### Scenario: An asset file that changed while no construct ran

- **WHEN** the designer builds a product folder whose asset file `assets/ring.png` holds bytes whose hash differs from the value in `state.json`
- **THEN** the command prints a problem that names `assets/ring.png`, writes no build, and ends with exit code 1

#### Scenario: A list of images in the product

- **WHEN** an entity of the product has an `image-list` value whose item has the image `H2`, and only the hidden store has its bytes
- **THEN** `bytes.json` holds the entry of `H2`, the build holds `bytes/<H2>` with the bytes of `H2`, and no `.wishem/` folder

#### Scenario: An item image with no bytes

- **WHEN** the designer builds a product folder whose `state.json` has an item image that no file of `assets/` and no file of `.wishem/blobs/` holds
- **THEN** the command prints the warning line that names the entity, the component, the field, the index, and the hash, writes the build, and `bytes.json` holds no entry for that hash
