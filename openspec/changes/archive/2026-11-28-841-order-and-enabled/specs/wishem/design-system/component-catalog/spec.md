## MODIFIED Requirements

### Requirement: Each component is in the style guide

Each component of the workbench SHALL be in the components section of the style guide. The style guide SHALL show each component in each of its states, and it SHALL show the real component, not a copy.

#### Scenario: The first components

- **WHEN** a person opens the components section
- **THEN** it shows the app bar with a title, and the zero state

#### Scenario: The states of the button

- **WHEN** a person opens the components section and does not touch the page
- **THEN** it shows each of the four button variants in the default, hover, active, focus, disabled, and loading states

#### Scenario: Each component of the catalog

- **WHEN** a person opens the components section
- **THEN** it shows the panel, the field, the button, the text input, the text area, the select, the checkbox, the prompt box, the quote, the spirit aside, the maker line, the spirit line, the callout, the badge, and the divider

#### Scenario: The states of the app bar

- **WHEN** a person opens the components section
- **THEN** it shows the app bar in the states "App bar", "App bar, long title", "App bar, edit", "App bar, saving", and "App bar, not saved", in light mode and in dark mode

#### Scenario: The states of the components of the product panel

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Entity list", "Entity list, selected", "Entity list, empty", "Field row, string", "Field row, number", "Field row, boolean", "Field row, reference", "Field row, reference list", "Field row, reference list, empty", "Field row, reference list, saving", "Field row, reference list, not saved", "Field row, reference list, disabled", "Field row, no value", "Field row, saving", "Field row, not saved", "Field row, disabled", "Inspector, nothing selected", "Inspector, an entity", "Entity list, disabled entity", "Inspector, two components of one type", "Inspector, disabled component", "Inspector, flag saving", "Inspector, flag not saved", and "Product panel"

### Requirement: The entity list

The entity list SHALL show one button for each entity that it gets, with the name in UI text in `fg` and the short ID as a mono label in `fg-muted`. The selected item SHALL have `aria-current="true"`, a bar in `accent` at its start edge, and its name in `accent-text`. An item of a disabled entity SHALL show the neutral badge `Disabled` after its name. A list with no entity SHALL show the zero state with the label `Entities` and the text `No entities yet.`.

#### Scenario: The selected item

- **WHEN** the entity list shows two entities and the second one is selected
- **THEN** only the second button has `aria-current="true"`, and its name has the color of `accent-text`

#### Scenario: Selection with the keyboard

- **WHEN** the focus is on an item, and the person presses Enter or Space
- **THEN** the list calls its select function one time with the ID of that entity, and the focus stays on the item

#### Scenario: A disabled entity

- **WHEN** the entity list gets an item of a disabled entity
- **THEN** the button shows the name, the badge `Disabled` in the neutral variant, and the short ID, and the accessible name of the button holds the name and `Disabled`

### Requirement: The inspector

The inspector SHALL show the name of the entity as a heading, the full ID as a mono label in `fg-muted`, and one group for each component, with the label of the component type and the short ID of the component as the legend of the group and one field row for each field. With no entity, it SHALL show the zero state with the label `Inspector` and the text `Select an entity to change it.`.

#### Scenario: The groups of the sample entity

- **WHEN** the inspector gets the sample entity
- **THEN** it shows the heading `Counter, Color`, the checkbox `Enabled` of the entity, the groups `Counter` and `Color` in this order, each with the short ID of its component and its checkbox `Enabled`, and one field row in each group

## ADDED Requirements

### Requirement: The checkboxes Enabled of the inspector

The inspector SHALL show the catalog checkbox `Enabled` of the entity below its ID, and the catalog checkbox `Enabled` of each component below the legend of its group. The short ID in a legend SHALL be a mono label in `fg-muted`. A disabled component SHALL NOT dim its field rows.

#### Scenario: A disabled component

- **WHEN** the inspector gets an entity whose `Color` component has `enabled: false`
- **THEN** the checkbox `Enabled` of the `Color` group is off, the field rows of the group stay active, and the checkbox of the entity is on

#### Scenario: A flag that is not saved

- **WHEN** the change function of a checkbox `Enabled` gives a rejection with the reason text `The workbench does not run. Start it, and try again.`
- **THEN** the line below the checkbox shows `The change is not saved. The workbench does not run. Start it, and try again.` in `danger-text`, in an element with the role `alert`
