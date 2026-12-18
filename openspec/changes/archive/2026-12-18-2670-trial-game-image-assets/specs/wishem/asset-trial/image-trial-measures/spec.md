# Spec Delta

## ADDED Requirements

### Requirement: The product type changes of a run

`wishem-image-trial measures <run>` SHALL have the measure `product type changes`: a table of the counts `added`, `changed`, and `removed` of the component types of the product model of the copy, against the fixture game, by type ID. The measure SHALL hold no label of a type and no text of a wish.

#### Scenario: A run that changes no product type

- **WHEN** the designer makes art only through the pipelines of the slot assets
- **THEN** the measure `product type changes` is `added 0, changed 0, removed 0`

#### Scenario: A run in which the agent changes the type Image

- **WHEN** the in-app agent adds the field `scale` to the type `Image` of the copy, and adds one new component type
- **THEN** the measure `product type changes` is `added 1, changed 1, removed 0`

#### Scenario: A copy with no product model

- **WHEN** the product model of the copy cannot be read
- **THEN** the measure `product type changes` is `not recorded (product/model/definitions)`, and the other measures have values
