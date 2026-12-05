# Spec Delta

## MODIFIED Requirements

### Requirement: The inspector

The inspector SHALL show the name of the entity as a heading, the full ID as a mono label in `fg-muted`, and one group for each component, with the label of the component type and the short ID of the component as the legend of the group and one field row for each field. With no entity, it SHALL show the zero state with the label `Inspector` and the text `Select an entity to change it.`. The legend label can be a quiet button that opens the component type.

#### Scenario: The groups of the sample entity

- **WHEN** the inspector gets the sample entity
- **THEN** it shows the heading `Counter, Color`, the checkbox `Enabled` of the entity, the groups `Counter` and `Color` in this order, each with the short ID of its component and its checkbox `Enabled`, and one field row in each group

## ADDED Requirements

### Requirement: The type button of the inspector

When the caller gives a function to open a component type, the label in the legend SHALL be a quiet button with the label as its name and the description `Opens the component type panel`, and the name of the group SHALL stay the label and the short ID.

#### Scenario: The type button

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Inspector, type button", "Inspector, type button, hover", and "Inspector, type button, focus", each with the button in the legend of the group `Color`, and the group has the name `Color <short ID>`

### Requirement: The tabs

The tabs component SHALL show a tab list with a name that the caller gives, one tab for each item, and the panel of the selected tab. A tab SHALL be `text-ui` in `fg-muted`; the selected tab SHALL be in `fg` with a bottom line of 2 pixels in `accent-text`; a tab under the pointer SHALL be in `fg`; a disabled tab SHALL be dimmed and SHALL NOT take focus. The focus ring SHALL be the ring of a button. Only the selected tab SHALL be in the focus order.

#### Scenario: The states of the tabs

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Tabs", "Tabs, second selected", "Tabs, hover", "Tabs, focus", "Tabs, disabled tab", and "Tabs, narrow"

#### Scenario: The roles of the tabs

- **WHEN** a screen reader reads the specimen "Tabs"
- **THEN** it finds a `tablist` with its name, each `tab` with `aria-selected`, the selected `tab` with `aria-controls` that names the `tabpanel` that shows, and a `tabpanel` named by its tab

### Requirement: The tabs with a keyboard

Left and Right SHALL move the focus to the previous and the next enabled tab and select it, and SHALL wrap at the ends. Home and End SHALL move to the first and the last enabled tab and select it.

#### Scenario: Skip a disabled tab

- **WHEN** the specimen "Tabs, disabled tab" has the focus on the first tab, and the second tab is disabled, and a person presses Right
- **THEN** the third tab has the focus and is selected

### Requirement: The style guide shows the component type panel

The components section SHALL show the script status badge and the component type panel in each state, in light mode and in dark mode. The components SHALL use the tokens and the components of the catalog (`Badge`, `Button`, `Callout`, `PromptBox`, `ZeroState`, `Tabs`) and no raw colour, and SHALL add no token. The status `From wish` SHALL use the spirit role, `Hand-written` the maker role, `No script` the neutral role, and `Error` the danger role.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Script status", "Component type panel, wish", "Component type panel, wish of the agent", "Component type panel, code", "Component type panel, no script", "Component type panel, error", "Component type panel, working", "Component type panel, another wish runs", "Component type panel, not sent", "Component type panel, disabled", "Component type panel, gone", and "Component type panel, narrow"

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots of the components section in both themes match the baselines, and the axe check of the section finds no violation
