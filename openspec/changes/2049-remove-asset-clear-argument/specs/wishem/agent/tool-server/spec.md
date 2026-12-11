# Spec Delta

## ADDED Requirements

### Requirement: removeAsset can clear the uses of an asset

The tool `removeAsset` SHALL accept the optional boolean argument `clear`. With `clear: true`, it SHALL send one `remove-asset` input with `clear: true`, so the store clears each use of the asset and removes the asset. With no `clear`, it SHALL send `remove-asset` with no key `clear`. The tool SHALL refuse a `clear` that is not a boolean and send no input. The description of the tool SHALL name `clear`.

#### Scenario: A removal with clear of a used asset

- **WHEN** an `asset` field of the entity `hero` names the asset `ring`, an item of an `asset-list` field names `ring`, and a client calls `removeAsset` for `ring` with `clear: true`
- **THEN** the result is `ok`, the hub applies one `remove-asset` input with `clear: true` and the wish ID as its source, the target holds no asset `ring`, and no field names `ring`

#### Scenario: A removal with no clear

- **WHEN** a client calls `removeAsset` for an asset that nothing uses, with no `clear`
- **THEN** the hub applies one `remove-asset` input whose payload is `{ "asset": <ID> }`, with no key `clear`

#### Scenario: A removal with clear false of a used asset

- **WHEN** a client calls `removeAsset` with `clear: false` for an asset that an `asset` field of an entity names
- **THEN** the result is an error result with the problem of the store that names the entity, and the record holds no new input

#### Scenario: A rewind restores the cleared uses

- **WHEN** a client calls `removeAsset` with `clear: true` for a used asset `ring`, and the hub then rewinds to the sequence number before the input
- **THEN** the asset `ring` and the field of `hero` that names `ring` are back, and their values differ from the values after the removal

#### Scenario: A clear that is not a boolean

- **WHEN** a client calls `removeAsset` with `clear: "yes"`
- **THEN** the result is an error result that names the argument `clear`, and no input is sent

#### Scenario: The description names clear

- **WHEN** a client lists the tools
- **THEN** the description of `removeAsset` names `clear`, and the input schema of `removeAsset` has the optional boolean property `clear`
