## ADDED Requirements

### Requirement: The style guide shows the field row of a list of components

The style guide SHALL show the field row of a `component-list` field in each state: empty, three items, an item with no target, and twelve items, each in light and in dark, and at a viewport 390 pixels wide. The row SHALL use design tokens only.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** the four states of the row show, and the axe test of the specimen file passes for each
