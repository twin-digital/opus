# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the list of the component types with a filter

The style guide SHALL show the list of the component types with a filter that has a match, and with a filter that has no match and the group `No component type`, each in light and dark, with the screenshot tests and the axe tests of the style guide.

#### Scenario: The specimens of the list of the component types

- **WHEN** the screenshot test opens the group `product` of the style guide
- **THEN** it shows the specimens "Component type list, filter" and "Component type list, filter, no match", and axe finds no violation
