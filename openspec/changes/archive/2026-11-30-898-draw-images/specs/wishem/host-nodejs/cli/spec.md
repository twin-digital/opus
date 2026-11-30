# Spec Delta

## MODIFIED Requirements

### Requirement: The command mounts a product

The option `--product <folder>` of `wishem start` SHALL mount the model of that folder as the store `product`. The command SHALL print the absolute path of the product folder after the line of the model folder, and the counts of the product model after the counts of the model. The usage line SHALL name the option.

#### Scenario: A workbench with the sample product

- **WHEN** the designer runs `wishem start /tmp/a4-model --product /tmp/a4-product`, and the two folders are correct
- **THEN** the command prints `wishem: model /tmp/a4-model`, `wishem: product /tmp/a4-product`, `wishem: 1 component type, 1 entity`, `wishem: product: 4 component types, 1 entity`, and the address of the link, in this order

#### Scenario: The usage line

- **WHEN** the designer runs `wishem start` with no folder
- **THEN** the command prints `usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]` and stops with exit code 2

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
- **THEN** the command prints `wishem: product: 4 component types, 1 entity`
