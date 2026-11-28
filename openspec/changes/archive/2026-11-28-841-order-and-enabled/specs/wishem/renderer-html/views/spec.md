## MODIFIED Requirements

### Requirement: A view gets the tools to send inputs

The renderer SHALL give each view the prop `wishem`. The names `wishem` and `key` SHALL be reserved, and no name of a prop map SHALL give a prop with them. The prop SHALL have two functions: `setField(name, value)` and `submit(input)`. The prop SHALL be the same object while the component, the definition, the prop map, and the input port do not change.

#### Scenario: The prop of the app bar

- **WHEN** the renderer draws the app bar
- **THEN** the view gets the prop `title` and the prop `wishem`, and `wishem` has `setField` and `submit`

#### Scenario: A new title with the same definition

- **WHEN** the title changes, and the definition, the component, and the input port do not change
- **THEN** the view gets the same `wishem` object as before

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type, and the renderer draws the view of each
- **THEN** the two views get two different `wishem` objects

### Requirement: setField sends a set-field input for the component of the view

`wishem.setField(name, value)` SHALL send one `store/set-field` input with the ID of the component of the view and the ID of the field that the prop map of its view gives for that name. When the prop map has no such name, when the name is reserved, or when the definition has no field with the ID that the map gives, it SHALL send no input and give a rejection with the reason `invalid` and a problem that names the name. The view SHALL state no ID.

#### Scenario: A checkbox

- **WHEN** the view of a task calls `wishem.setField('done', true)`, and the prop map maps `done` to a boolean field
- **THEN** the store gets `set-field` with the ID of the component of the view, the field that the map gives for `done`, and the value `true`

#### Scenario: A name that no field has

- **WHEN** a view calls `wishem.setField('colour', 'red')`, and the prop map has no name `colour`
- **THEN** the outcome is a rejection with the reason `invalid` and a problem that names `colour`, and the record holds no input

#### Scenario: A reference

- **WHEN** a view calls `wishem.setField('first', 'e_c3d4e5f6-a7b8-4c9d-8e0f-2a3b4c5d6e7f')` for a reference field
- **THEN** the store gets `set-field` with that entity ID as the value

#### Scenario: A name whose field does not exist

- **WHEN** the prop map maps `subtitle` to a field that the definition does not have, and a view calls `wishem.setField('subtitle', 'x')`
- **THEN** the outcome is a rejection with the reason `invalid` and a problem that names `subtitle`, and the record holds no input

#### Scenario: A label changes, and the view sets the field

- **WHEN** the label of the field of the prop `title` changes to `heading`, and the view calls `wishem.setField('title', 'Wishem 2')`
- **THEN** the store gets `set-field` with the field of the prop `title` and the value `Wishem 2`

#### Scenario: Two components of one type

- **WHEN** an entity has two `Task` components, the prop map of the `Task` view maps `done` to a boolean field, and the view of the second component calls `wishem.setField('done', true)`
- **THEN** the store gets `set-field` with the ID of the second component and the field that the map gives for `done`, and the first component does not change

### Requirement: The prop of a reference field is the picture of the entity

The prop of a `reference` field SHALL be the picture of the entity that the field names: one picture for each of its enabled components that has a view, in the order of its components, each in an element marked with that entity, that component, and its component type. The picture of an entity with `enabled: false` SHALL draw nothing. The prop SHALL have no value when the component omits the field. The view SHALL decide where it puts the picture.

#### Scenario: A list that holds a task

- **WHEN** the reference field `first` of the entity `list` names the entity `task`, and the component types of the two entities have views
- **THEN** the view of `list` gets in the prop `first` the picture of `task`, and the element of the title of `task` is in an element marked with the ID of `task`, inside the element marked with the ID of `list`

#### Scenario: A held entity with no view

- **WHEN** the reference field `first` names an entity that has no component with a view
- **THEN** the view of `list` gets in the prop `first` a picture that draws nothing
