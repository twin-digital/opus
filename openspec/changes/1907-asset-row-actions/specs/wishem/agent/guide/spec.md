# Spec Delta

## ADDED Requirements

### Requirement: The topic assets gives the name and the replace of an asset

The topic `assets` SHALL say that the name of an asset is the value of its `Name` field, that `query` gives it as `name`, and that `setAssetName` sets it (an empty name clears it). The topic SHALL give the replace of a picture: `putImage`, then `setField` with the new hash on the `bytes` field of the asset, so each use shows the new picture.

#### Scenario: The name of an asset

- **WHEN** an agent reads the topic `assets`
- **THEN** the section `The name of an asset` names `setAssetName` and the key `name` of `query`, and does not say that an asset has no name in the model

#### Scenario: The replace of a picture

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic has the section `Replace the picture of an asset`, which names `putImage` and `setField` and says that the asset keeps its ID and its uses

## MODIFIED Requirements

### Requirement: The system prompt and the topic model-contract name the asset tools

The system prompt SHALL name the tools `putImage`, `addAsset`, `setAssetName`, and `removeAsset`, and SHALL tell the agent to read the topic `assets` before it makes an asset. The topic `model-contract` SHALL say that `addComponent` adds a component to an entity or to an asset.

#### Scenario: The tool list of the system prompt

- **WHEN** a test compares the tool names in `prompt/system.md` with the tools of the tool server
- **THEN** the system prompt names `putImage`, `addAsset`, `setAssetName`, and `removeAsset`, and each other tool of the server

#### Scenario: The text of model-contract

- **WHEN** an agent reads `model-contract`
- **THEN** the topic does not say that `addComponent` adds a component only to an entity
