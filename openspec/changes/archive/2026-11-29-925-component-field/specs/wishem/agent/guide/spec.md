# Spec Delta

## ADDED Requirements

### Requirement: The topic model-contract gives the component field

The topic `model-contract` SHALL name the field type `component`, the form of its value, the form of `requires` with an example, the rule by which a component meets a requirement, and a reference that is not valid: a warning, not an error, a value that stays, and a removal that the store does not refuse. It SHALL say that a reference of the workbench can name a component of the product, and that a reference of the product names only the product.

#### Scenario: The field types

- **WHEN** a person compares `model-contract` with `FIELD_TYPES` of `@thrashplay/wishem-core`
- **THEN** the topic names each of the eight field types, also `component`

#### Scenario: The example of a requirement

- **WHEN** the check of the code examples of the guide runs
- **THEN** the example of a model with a `component` field and `requires` passes the type check
