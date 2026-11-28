## MODIFIED Requirements

### Requirement: setField sends a set-field input for the component of the view

`wishem.setField(name, value)` SHALL send one `store/set-field` input with the ID of the component of the view and the ID of the field whose prop has that name. When no field has that name, it SHALL send no input and give a rejection with the reason `invalid` and a problem that names the name. The view SHALL state no ID.

#### Scenario: A checkbox

- **WHEN** the view of a task calls `wishem.setField('done', true)`
- **THEN** the store gets `set-field` with the ID of the component of the view, the field `done`, and the value `true`

#### Scenario: A name that no field has

- **WHEN** a view calls `wishem.setField('colour', 'red')`, and no field gives the name `colour`
- **THEN** the outcome is a rejection with the reason `invalid` and a problem that names `colour`, and the record holds no input

#### Scenario: A reference

- **WHEN** a view calls `wishem.setField('first', 'e_c3d4e5f6-a7b8-4c9d-8e0f-2a3b4c5d6e7f')` for a reference field
- **THEN** the store gets `set-field` with that entity ID as the value

#### Scenario: Two components of one type

- **WHEN** an entity has two `Task` components, and the view of the second one calls `wishem.setField('done', true)`
- **THEN** the store gets `set-field` with the ID of the second component, and the first component does not change

### Requirement: The prop of a reference field is the picture of the entity

The prop of a `reference` field SHALL be the picture of the entity that the field names: one picture for each of its enabled components that has a view, in the order of its components, each in an element marked with that entity, that component, and its component type. The picture of an entity with `enabled: false` SHALL draw nothing. The prop SHALL have no value when the component omits the field. The view SHALL decide where it puts the picture.

#### Scenario: A list that holds a task

- **WHEN** the reference field `first` of the entity `list` names the entity `task`, and the component types of the two entities have views
- **THEN** the view of `list` gets in the prop `first` the picture of `task`, and the element of the title of `task` is in an element marked with the ID of `task`, inside the element marked with the ID of `list`

#### Scenario: A held entity with no view

- **WHEN** the reference field `first` names an entity that has no component with a view
- **THEN** the view of `list` gets in the prop `first` a picture that draws nothing
