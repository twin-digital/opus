# Spec Delta

## ADDED Requirements

### Requirement: The guide gives the requirement name of a label with a space

The topic `model-contract` SHALL say that a requirement item matches the first field whose label is equal to its `name`, and else the first field whose prop name is equal to its `name`, with the example of the label `Tile size` and the name `tileSize`. The topic `script-api` SHALL say that `ref` reads such a field by the prop name, and that the target of a reference needs no script and no sidecar. The descriptions of the tools `addField` and `addComponentType` SHALL give the same rule.

#### Scenario: The topic model-contract

- **WHEN** an agent reads `model-contract`
- **THEN** the topic names the label `Tile size` and the name `tileSize`, and says that an equal label comes first

#### Scenario: The topic script-api

- **WHEN** an agent reads `script-api`
- **THEN** the section "A write through a reference" names `ref('room')?.tileSize` for a target field with the label `Tile size`, and says that the target needs no script and no sidecar

#### Scenario: The descriptions of the tools

- **WHEN** a client lists the tools of the tool server
- **THEN** the descriptions of `addField` and `addComponentType` say that a `name` of `requires` matches a label or the prop name of a label, for example `tileSize` for `Tile size`
