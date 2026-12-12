# Spec Delta

## MODIFIED Requirements

### Requirement: A component meets a requirement by the names and the types of its fields

A component SHALL meet a requirement when, for each item, the matching field of its component type has the `type` of the item. The matching field SHALL be the first field whose label is equal to the `name`, character for character, and else the first field whose prop name (the sidecar name of the label, `tileSize` for `Tile size`) is equal to the `name`. The flag `enabled` of the target and of its owner SHALL NOT change this rule.

#### Scenario: A target with an image field

- **WHEN** a requirement is `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the component type of the target has the field `image` of the type `bytes` with `accept: ["image/*"]`
- **THEN** the target meets the requirement

#### Scenario: A field with a different name

- **WHEN** the field `image` of the target has the label `picture`
- **THEN** the target does not meet the requirement

#### Scenario: A field of a different type

- **WHEN** the field `image` of the target has the type `string`
- **THEN** the target does not meet the requirement

#### Scenario: A label with a space

- **WHEN** the requirement is `[{ "name": "tileSize", "type": "number" }]`, and the component type of the target has the field `Tile size` of the type `number`
- **THEN** the target meets the requirement, and the name `tileSize` maps to the ID of the field `Tile size`

#### Scenario: A label in a different case

- **WHEN** the requirement has the name `image`, and the field of the target has the label `Image` and the type `bytes`
- **THEN** the target meets the requirement, because the prop name of `Image` is `image`

#### Scenario: A name that is not the prop name of the label

- **WHEN** the requirement has the name `Image`, and the only field of the target has the label `image` and the type `bytes`
- **THEN** the target does not meet the requirement, because the label is not equal to the name and the prop name of the label is `image`

#### Scenario: An equal label comes before a prop name

- **WHEN** the requirement is `[{ "name": "tileSize", "type": "number" }]`, and the component type of the target has the field `Tile size` of the type `string` and then the field `tileSize` of the type `number`
- **THEN** the matching field is `tileSize`, and the target meets the requirement

#### Scenario: Two fields with one prop name

- **WHEN** the requirement is `[{ "name": "tileSize", "type": "number" }]`, and the component type of the target has the field `Tile size` of the type `string` and then the field `tile-size` of the type `number`
- **THEN** the matching field is `Tile size`, and the target does not meet the requirement

#### Scenario: A disabled target

- **WHEN** the target meets the requirement and has `enabled: false`
- **THEN** the target meets the requirement
