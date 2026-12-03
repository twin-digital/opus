## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `model-contract`, `renderers`, `script-api`, `sidecars`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, model-contract, renderers, script-api, sidecars, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

## ADDED Requirements

### Requirement: The topic assets gives the assets and the tools that make them

The guide SHALL hold the topic `assets`. It SHALL give the collection `assets`, the field types `bytes` and `asset`, the three layers (the bytes, the asset, a use) with what belongs in each layer, the two forms of `putImage` with their limits, the rule that a sprite uses the form `pixels`, and an example of the calls that make an image asset and a use of it.

#### Scenario: The layers and the field types

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic says that the bytes hold only the data, that the asset holds the settings of each use, that a component of an entity holds the settings of one use, that a `bytes` value is a hash, and that an `asset` value is the ID of an asset

#### Scenario: The forms of an image

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic gives the form `pixels` with `palette`, `rows`, and `scale`, the form `svg`, the limits of each form, and the rule that PixiJS and Godot draw no SVG image, so a sprite uses `pixels`

#### Scenario: The example of the calls

- **WHEN** a test reads the `json` block of the example in the topic `assets`
- **THEN** the block is valid JSON, and it names the tools `putImage`, `addAsset`, and `addEntity` in that order, with each argument that the schema of each tool requires

### Requirement: The system prompt and the topic model-contract name the asset tools

The system prompt SHALL name the tools `putImage`, `addAsset`, and `removeAsset`, and SHALL tell the agent to read the topic `assets` before it makes an asset. The topic `model-contract` SHALL say that `addComponent` adds a component to an entity or to an asset.

#### Scenario: The tool list of the system prompt

- **WHEN** a test compares the tool names in `prompt/system.md` with the tools of the tool server
- **THEN** the system prompt names `putImage`, `addAsset`, and `removeAsset`, and each other tool of the server

#### Scenario: The text of model-contract

- **WHEN** an agent reads `model-contract`
- **THEN** the topic does not say that `addComponent` adds a component only to an entity
