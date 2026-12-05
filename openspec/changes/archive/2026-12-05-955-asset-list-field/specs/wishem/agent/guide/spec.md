## MODIFIED Requirements

### Requirement: The topic assets gives the assets and the tools that make them

The guide SHALL hold the topic `assets`. It SHALL give the collection `assets` in the model of the product and in the model of the workbench, the field types `bytes`, `asset`, and `asset-list`, the three layers (the bytes, the asset, a use) with what belongs in each layer, the two forms of `putImage` with their limits, the rule that a sprite uses the form `pixels`, and an example of the calls that make an image asset and a use of it.

#### Scenario: The layers and the field types

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic says that the bytes hold only the data, that the asset holds the settings of each use, that a component of an entity holds the settings of one use, that a `bytes` value is a hash, that an `asset` value is the ID of an asset, and that an `asset-list` value is a list of the IDs of assets in order, with no ID two times

#### Scenario: The forms of an image

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic gives the form `pixels` with `palette`, `rows`, and `scale`, the form `svg`, the limits of each form, and the rule that PixiJS and Godot draw no SVG image, so a sprite uses `pixels`

#### Scenario: The example of the calls

- **WHEN** a test reads the `json` block of the example in the topic `assets`
- **THEN** the block is valid JSON, and it names the tools `putImage`, `addAsset`, and `addEntity` in that order, with each argument that the schema of each tool requires

#### Scenario: The assets of each model

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic says that each model has the collection `assets`, that an asset of the workbench keeps its bytes in the workbench, and that a value names only an asset of its own model
