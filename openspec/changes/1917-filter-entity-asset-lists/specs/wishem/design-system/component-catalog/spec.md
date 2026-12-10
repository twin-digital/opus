# Spec Delta

## ADDED Requirements

### Requirement: The filter box of a list

The catalog SHALL have one filter box for a list: a text input of type `search` with an accessible name and the same placeholder, the button `Clear filter` (variant `quiet`) while it has text, and a status region that only a screen reader reads. It SHALL use the tokens and the text control of the catalog, with no new token.

#### Scenario: The parts of the box

- **WHEN** the filter box has the name `Filter entities` and the text `coin`
- **THEN** it has a `searchbox` with the name `Filter entities`, a button `Clear filter`, and one element with the role `status` that does not show

#### Scenario: An empty box

- **WHEN** the filter box has no text
- **THEN** it shows no button `Clear filter`

### Requirement: The style guide shows the lists with a filter

The style guide SHALL show the entity list with a filter that has matches, the entity list with a filter with no match, the asset list with a filter that has matches, and the asset list with a filter with no match, each in light and dark, with the screenshot tests and the axe tests of the style guide.

#### Scenario: The specimens of the entity list

- **WHEN** the screenshot test opens the group `product` of the style guide
- **THEN** it shows the specimens "Entity list, filter" and "Entity list, filter, no match", and axe finds no violation

#### Scenario: The specimens of the asset list

- **WHEN** the screenshot test opens the group `assets` of the style guide
- **THEN** it shows the specimens "Asset list, filter" and "Asset list, filter, no match", and axe finds no violation
