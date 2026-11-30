# Spec Delta

## MODIFIED Requirements

### Requirement: A mounted product is a second store

When a product is mounted, the workbench construct SHALL have two stores. The store with the ID `store` SHALL hold the authored model of the workbench. The store with the ID `product` SHALL hold the authored model of the product. The joined state SHALL have the parts `store` and `product`. The input types of the product store SHALL start with `product/`.

#### Scenario: A construct with a mounted product

- **WHEN** a construct starts with the model folder of the base workbench and the model folder of the sample product
- **THEN** the part `store` holds the component type `AppBar`, and the part `product` holds the component types `Color`, `Counter`, `Image`, and `Sprite` and one entity

#### Scenario: An input to the product

- **WHEN** an input subsystem sends `product/set-field` that sets the count of the sample entity to `7`
- **THEN** the part `product` holds the count `7`, and the part `store` is the same object as before

#### Scenario: No product

- **WHEN** a construct starts with no product folder
- **THEN** the joined state has no part `product`, and the hub refuses an input of the type `product/set-field` with the reason `unknown-type`
