# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the list of the component types

The style guide SHALL show the list of the component types in these states: no type, types with the badges `Script` and `View` and types with no badge, and the group `No component type`, each in light and dark, with the screenshot tests and the axe tests of the style guide. The list SHALL use the tokens and the components of the catalog, with no new token.

#### Scenario: The specimens of the list

- **WHEN** the screenshot test opens the group `product` of the style guide
- **THEN** it shows the specimens "Component type list, no type", "Component type list", and "Component type list, no component type", and axe finds no violation

#### Scenario: The marks in the specimen

- **WHEN** the specimen "Component type list" shows
- **THEN** one row shows the badges `Script` and `View`, one row shows only `View`, and one row shows no badge
