# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the lists with a filter

The style guide SHALL show the entity list with a filter that has matches, the entity list with a filter with no match, the asset list with a filter that has matches, and the asset list with a filter with no match, each in light and dark, with the screenshot tests and the axe tests of the style guide.

#### Scenario: The specimens of the entity list

- **WHEN** the screenshot test opens the group `product` of the style guide
- **THEN** it shows the specimens "Entity list, filter" and "Entity list, filter, no match", and axe finds no violation

#### Scenario: The specimens of the asset list

- **WHEN** the screenshot test opens the group `assets` of the style guide
- **THEN** it shows the specimens "Asset list, filter" and "Asset list, filter, no match", and axe finds no violation
