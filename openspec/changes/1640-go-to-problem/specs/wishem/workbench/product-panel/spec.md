# Spec Delta

## ADDED Requirements

### Requirement: The list marks an entity with problems

The item of an entity SHALL show the badge `Error` of the variant `danger` or `Warning` of the variant `warning` for the highest severity of the problems of the problems panel whose thing has its entity (see `wishem/workbench/problem-navigation`). The badge SHALL come after the name and before `Script error`. The name of the item SHALL hold the text of the badge.

#### Scenario: A warning only

- **WHEN** the problems panel holds one warning of a field of the entity `Counter, Color`
- **THEN** its item shows the badge `WARNING`, and its accessible name holds `Warning`

### Requirement: The inspector has the places of a go-to

Each component of the inspector SHALL have the attribute `data-component` with its ID, and each field row SHALL have the attribute `data-field` with `<component ID>:<field ID>`, so that a go-to finds them.

#### Scenario: A go-to to a field

- **WHEN** a go-to names the field `Count` of the component `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`
- **THEN** the element with `data-field` `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73:fld_ef085a2e-22ef-4409-bac4-9cd5648d0705` is in view and marked
