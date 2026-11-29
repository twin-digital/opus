# Spec Delta

## ADDED Requirements

### Requirement: The count line names the assets

The line of the counts of a model SHALL give the number of component types and the number of entities. When the model has one asset or more, the line SHALL also give the number of assets, after the number of entities. A model with no asset SHALL give the line with no assets in it.

#### Scenario: A product with one asset

- **WHEN** the designer runs `wishem start ./model --product ./product`, and the product model has 4 component types, 1 entity, and 1 asset
- **THEN** the command prints `wishem: product: 4 component types, 1 entity, 1 asset`

#### Scenario: Two assets

- **WHEN** the model has 1 component type, 1 entity, and 2 assets
- **THEN** the count line is `wishem: 1 component type, 1 entity, 2 assets`

#### Scenario: No asset

- **WHEN** the product model is the model of the sample product
- **THEN** the command prints `wishem: product: 2 component types, 1 entity`
