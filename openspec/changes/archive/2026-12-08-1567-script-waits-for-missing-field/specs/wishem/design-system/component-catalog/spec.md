## ADDED Requirements

### Requirement: The inspector shows a waiting script with the callout

The inspector SHALL show a waiting script in each component group of its type with the catalog callout of the variant `warning` and the title `Script waits`, between the checkbox `Enabled` (or the callout `Script error`) and the first field row. The text SHALL wrap in the width of the inspector. The inspector SHALL add no new token and no new component for it.

#### Scenario: The callout in the group

- **WHEN** the inspector gets a wait for its second component group
- **THEN** that group shows the bar in `warning`, the title `Script waits` in bold in `warning-text`, and the text in `fg`, and the other groups show no callout

#### Scenario: A narrow viewport

- **WHEN** the inspector with a wait shows at a width of 390 pixels
- **THEN** the text of the callout wraps, and the page needs no horizontal scroll

### Requirement: The entity list marks the entity of a waiting script

An item of the entity list SHALL show the catalog badge of the variant `warning` with the text `Script waits` after the name of the entity, and after the badge `Script error`, when the item gets a wait. The badges SHALL stay on one line each, and the name SHALL take the rest of the width.

#### Scenario: The badge in the item

- **WHEN** the entity list gets a wait for its first item
- **THEN** the first item shows `SCRIPT WAITS` in `warning-text`, and the other items show no badge

### Requirement: The style guide shows a waiting script

The style guide SHALL show the specimens "Inspector, script waits" and "Entity list, script waits", in light and dark mode, at the full width and at a width of 390 pixels. The screenshot tests and the accessibility tests of the components section SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** it shows the inspector with the callout `Script waits` in the group of one component, and the entity list with the badge `Script waits` on one item, and the axe check of the section finds no violation in light or dark
