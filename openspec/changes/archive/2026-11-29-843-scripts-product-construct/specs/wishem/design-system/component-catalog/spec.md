## ADDED Requirements

### Requirement: The inspector shows a script fault with the callout

The inspector SHALL show the fault of a script in its component group with the catalog callout of the variant `danger` and the title `Script error`, between the checkbox `Enabled` and the first field row. The text SHALL wrap in the width of the inspector. The inspector SHALL add no new token and no new component for it.

#### Scenario: The callout in the group

- **WHEN** the inspector gets a fault for its second component group
- **THEN** that group shows the bar in `danger`, the title `Script error` in bold in `danger-text`, and the text in `fg`, and the other groups show no callout

#### Scenario: A narrow viewport

- **WHEN** the inspector with a fault shows at a width of 390 pixels
- **THEN** the text of the callout wraps, and the page needs no horizontal scroll

### Requirement: The entity list marks the entity of a script fault

An item of the entity list SHALL show the catalog badge of the variant `danger` with the text `Script error` after the name of the entity when the item gets a fault. The badge SHALL stay on one line, and the name SHALL take the rest of the width.

#### Scenario: The badge in the item

- **WHEN** the entity list gets a fault for its first item
- **THEN** the first item shows `SCRIPT ERROR` in `danger-text`, and the other items show no badge

### Requirement: The style guide shows the script fault

The style guide SHALL show the specimens "Inspector, script fault" and "Entity list, script fault", in light and dark mode, at the full width and at a width of 390 pixels. The screenshot tests and the accessibility tests of the components section SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** it shows the inspector with the callout `Script error` in the group of one component, and the entity list with the badge `Script error` on one item
