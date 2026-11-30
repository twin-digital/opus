# Spec Delta

## ADDED Requirements

### Requirement: A product build holds the bytes of each of its hashes

For each hash of `bytes.json`, the product build SHALL hold the bytes: in the asset file of `model/assets/` that the map of the asset files ties to the hash, or else in `bytes/<hash>`. `bytes/` SHALL hold no other file, and a build whose hashes all have an asset file SHALL hold no `bytes/` folder. The archive SHALL hold the same files. The bundles SHALL hold no module of `image-size`.

#### Scenario: A hash with an asset file

- **WHEN** the designer builds a product whose one asset has `H1` in `assets/iron-ring.png`
- **THEN** the build holds `model/assets/iron-ring.png`, and it holds no `bytes/` folder

#### Scenario: A hash of an entity

- **WHEN** an entity of the product has a `bytes` value with `H2`, and only the hidden store has its bytes
- **THEN** the build holds `bytes/<H2>` with the bytes of `H2`, and no `.wishem/` folder

#### Scenario: A lost map

- **WHEN** the product has no `asset-files.json`, and the file `assets/iron-ring.png` holds the bytes of `H1`
- **THEN** the build holds `bytes/<H1>`
