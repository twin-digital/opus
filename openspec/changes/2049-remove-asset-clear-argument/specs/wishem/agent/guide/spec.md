# Spec Delta

## ADDED Requirements

### Requirement: The guide and the system prompt give the removal of a used asset

The topic `assets` SHALL say that `removeAsset` refuses an asset while a use names it, and that `removeAsset` with `clear: true` clears each use and removes the asset in one input. It SHALL name the uses that `clear: true` clears: an `asset` value, an `asset-list` item, and the `candidate` of an `image-list` item. The system prompt SHALL name the argument `clear` of `removeAsset`.

#### Scenario: The topic assets names clear

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic says that `removeAsset` with `clear: true` clears each `asset` value, each `asset-list` item, and each `candidate` that names the asset, and removes the asset

#### Scenario: The system prompt names clear

- **WHEN** a test reads `prompt/system.md`
- **THEN** the line of `removeAsset` names `clear: true`
