# Spec Delta

## ADDED Requirements

### Requirement: The warnings of the workbench model use the product model

When a construct has a product, the validation of the model folder of the store `store` SHALL get the product model in `targets`: at the start, the first correct product model, and at each later read of the folder, the part `product` of that time. A reference of the workbench to a component of the product SHALL then give no warning when it is valid. The validation of the product folder SHALL get no `targets`.

#### Scenario: A valid reference at the start

- **WHEN** `wishem start` gets a workbench model with a `component` field that names the `Sprite` component of an asset of the product, and the target meets the requirement
- **THEN** the terminal shows no warning line for the field

#### Scenario: A reference that is not valid at the start

- **WHEN** the same field names `c_00000000-0000-4000-8000-000000000000`
- **THEN** the terminal shows one line that starts with `wishem: warning in state.json:` and names the entity, the field, and the ID, and the construct starts

#### Scenario: A hand edit of the workbench folder

- **WHEN** the construct runs, and a person writes a new `state.json` of the workbench in which the field names a component of the product that does not meet the requirement
- **THEN** the store accepts the new model, and the terminal shows one warning line that names `state.json`, the field, and the item of the requirement

#### Scenario: A product reference to the workbench

- **WHEN** a `component` field of the product model names a component of the workbench model
- **THEN** the terminal shows one warning line that names the product file and the ID, because the product refers to nothing of the workbench
