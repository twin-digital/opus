## MODIFIED Requirements

### Requirement: The renderer draws each component that has a view

The renderer SHALL draw at the top level one picture for each enabled component, of each entity in the part `store` that is not held, whose component type has a view in the table of views. The order SHALL be the order of the entities, and for one entity the order of its components. The renderer SHALL draw nothing for a component type that has no view, and this SHALL NOT be an error.

#### Scenario: Two entities

- **WHEN** the part `store` has two entities that each have an `AppBar` component
- **THEN** the renderer draws two app bars, in the order of the entities

#### Scenario: A joined state with no part store

- **WHEN** the joined state of the port has no part `store`
- **THEN** the renderer draws nothing and reports no error

#### Scenario: A held entity

- **WHEN** the entity `list` has a component with a view whose reference field names the entity `task`
- **THEN** the renderer draws `task` in the picture of `list` only, and not at the top level

#### Scenario: The order of the components

- **WHEN** an entity has a `Count` component first and a `Color` component second, and each type has a view
- **THEN** the picture of the `Count` component is before the picture of the `Color` component

### Requirement: Each drawn element gives its entity

The renderer SHALL mark the picture of each component with the ID of its entity, the ID of the component, and the ID of its component type. The renderer SHALL add the mark. A view SHALL NOT need to add it. For each element in the picture of a component, a program SHALL be able to find the entity ID from the element.

#### Scenario: Find the entity of the app bar

- **WHEN** the page shows the app bar of the entity `e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2`
- **THEN** the heading of the app bar is in an element that is marked with that entity ID and with the ID of the `AppBar` component

#### Scenario: The mark does not change the layout

- **WHEN** the page draws the app bar with its mark
- **THEN** the app bar has the same size and position as the app bar of the style guide at the same width

### Requirement: The renderer sends an input only for a view

The renderer SHALL get an optional input port, which has the operation `submit`. It SHALL send an input through that port only when a view calls `wishem.setField` or `wishem.submit`. It SHALL send no input when it draws. It SHALL send each input one time, and SHALL NOT send an input again after its outcome.

#### Scenario: The record after the renderer draws

- **WHEN** the renderer draws from a direct port of a hub, and no view sends an input
- **THEN** the record of the hub holds no input

#### Scenario: A view sets a field

- **WHEN** the view of the app bar calls `wishem.setField('title', 'Hello')`, and the renderer has an input port of the subsystem `page-input`
- **THEN** the record holds one `store/set-field` input with the source `page-input`, the ID of the component of the app bar, and the field of the title, and the renderer draws `Hello`

#### Scenario: No input port

- **WHEN** the renderer has no input port, and a view calls `wishem.setField('title', 'Hello')`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record holds no input

## ADDED Requirements

### Requirement: The renderer draws only enabled components

The renderer SHALL draw one picture for each component, also for two components of one type in one entity. It SHALL draw nothing for a component that has `enabled: false`, and nothing for each component of an entity that has `enabled: false`. A held entity with `enabled: false` SHALL be drawn nowhere.

#### Scenario: Two components of one type

- **WHEN** an entity has two `Color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the renderer draws two pictures of the `Color` view, the one of `#1d4ed8` first, each marked with the ID of its own component

#### Scenario: A disabled component

- **WHEN** an input sets `enabled` of the second `Color` component to `false`
- **THEN** the renderer draws only the picture of the first `Color` component, and when an input sets `enabled` to `true` again, the renderer draws the two pictures in their order

#### Scenario: A disabled entity

- **WHEN** an entity has `enabled: false`
- **THEN** the renderer draws no picture of its components, and reports no error

#### Scenario: A disabled entity that a different entity holds

- **WHEN** a reference field of the entity `list` names the entity `task`, and `task` has `enabled: false`
- **THEN** the renderer draws `task` nowhere: not in the picture of `list`, and not at the top level
