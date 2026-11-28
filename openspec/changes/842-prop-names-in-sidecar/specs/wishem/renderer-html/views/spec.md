## MODIFIED Requirements

### Requirement: A sidecar attaches a view to its component type

A view SHALL be attached to a component type by a sidecar file in the same folder. The sidecar of the view file `<name>.tsx` SHALL be `<name>.view.json`. The sidecar SHALL be a JSON object with three entries: `kind`, the kind of the view, `componentType`, the ID of one component type, and `props`, the prop map. The kind of a view that the HTML renderer runs SHALL be `react`. The model folder SHALL NOT name a view.

#### Scenario: The sidecar of the app bar

- **WHEN** the `views` folder has `AppBar.tsx` and `AppBar.view.json` with the kind `react`, the component type `ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`, and the prop map `{ "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`
- **THEN** the page draws each component of that type with the view of `AppBar.tsx`

#### Scenario: A view file with no sidecar

- **WHEN** the `views` folder has `Helper.tsx` and no `Helper.view.json`
- **THEN** the page draws no component with that file and reports no error

#### Scenario: A sidecar of a different kind

- **WHEN** a sidecar in the `views` folder has a kind that is not `react`
- **THEN** the HTML renderer does not use that sidecar and reports no error

#### Scenario: An empty prop map

- **WHEN** a sidecar of the kind `react` has the prop map `{}`
- **THEN** the page draws the view of each component of its type, and the view gets only the prop `wishem`

### Requirement: A view gets the fields of its component type by name

The renderer SHALL give a view one prop for each name of the prop map of its sidecar, except a reserved name. The value SHALL be the value in the component of the field that the map gives for that name. A prop SHALL have no value when the component omits the field, or when the definition has no such field. The renderer SHALL NOT use the label of a field to name a prop, and a field that the map does not name SHALL give no prop. The view SHALL decide what it draws for a prop that has no value.

#### Scenario: A component with a title

- **WHEN** an entity has an `AppBar` component whose field `fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62` holds `Wishem`, and the prop map of the sidecar maps `title` to that field
- **THEN** the view gets the prop `title` with the value `Wishem`

#### Scenario: A component that omits the field

- **WHEN** an entity has an `AppBar` component with no value for the `title` field
- **THEN** the view gets the prop `title` with no value, and the page draws the app bar with an empty title

#### Scenario: The label of a field changes while the page is open

- **WHEN** a person changes the label of the field `title` to `heading` in the definition file, and the prop map of the sidecar maps `title` to that field
- **THEN** the view gets the value in the prop `title` as before, and it gets no prop `heading`

#### Scenario: A number and a boolean

- **WHEN** a component has the value `3` in a number field and `true` in a boolean field, and the prop map maps `points` to the number field and `done` to the boolean field
- **THEN** the view gets the prop `points` with the number `3` and the prop `done` with the boolean `true`

#### Scenario: A label that gives an empty name

- **WHEN** the label of the field of the prop `title` is `???`, and the component holds a value in that field
- **THEN** the view gets the prop `title` with that value

#### Scenario: A field that the map does not name

- **WHEN** a component type has the fields `title` and `subtitle`, the component holds a value in each field, and the prop map names only the field `title`
- **THEN** the view gets the prop `title` and the prop `wishem`, and it gets no other prop

#### Scenario: Two names for one field

- **WHEN** the prop map maps `title` and `heading` to the same field, which holds `Wishem`
- **THEN** the view gets the prop `title` and the prop `heading`, each with the value `Wishem`

### Requirement: The page warns about a sidecar or a field that it cannot use

The page SHALL give a warning in the browser console, and SHALL continue to draw, when a sidecar names a component type that no definition has. The warning SHALL name the sidecar file and the ID. The page SHALL draw nothing for that sidecar. Two labels that give the same name SHALL give no warning, because the prop map gives the names.

#### Scenario: A sidecar for a component type that is not defined

- **WHEN** `Header.view.json` names a component type ID that no definition has
- **THEN** the page draws the other views, and the browser console has a warning that names `Header.view.json` and the ID

#### Scenario: Two labels that give the same name

- **WHEN** a component type has the fields `Max health` and `max-health`, and the prop map of the sidecar maps `maxHealth` to the first field
- **THEN** the browser console has no warning about the labels, and the view gets the prop `maxHealth` with the value of the first field

### Requirement: A view gets the tools to send inputs

The renderer SHALL give each view the prop `wishem`. The names `wishem` and `key` SHALL be reserved, and no name of a prop map SHALL give a prop with them. The prop SHALL have two functions: `setField(name, value)` and `submit(input)`. The prop SHALL be the same object while the entity, the component type, the definition, the prop map, and the input port do not change.

#### Scenario: The prop of the app bar

- **WHEN** the renderer draws the app bar
- **THEN** the view gets the prop `title` and the prop `wishem`, and `wishem` has `setField` and `submit`

#### Scenario: A new title with the same definition

- **WHEN** the title changes, and the definition, the entity, and the input port do not change
- **THEN** the view gets the same `wishem` object as before

### Requirement: setField sends a set-field input for the component of the view

`wishem.setField(name, value)` SHALL send one `store/set-field` input with the ID of the entity, the ID of the component type, and the ID of the field that the prop map gives for that name. When the prop map has no such name, when the name is reserved, or when the definition has no field with the ID that the map gives, it SHALL send no input and give a rejection with the reason `invalid` and a problem that names the name. The view SHALL state no ID.

#### Scenario: A checkbox

- **WHEN** the view of a task calls `wishem.setField('done', true)`, and the prop map maps `done` to a boolean field
- **THEN** the store gets `set-field` with the entity of the task, the component type of the view, the field that the map gives for `done`, and the value `true`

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

## ADDED Requirements

### Requirement: The prop map maps names to field IDs

The prop map of a sidecar SHALL be a JSON object that maps the name of each prop to the ID of one field of the component type of the sidecar. Each name SHALL have only ASCII letters and digits, and SHALL start with a letter. Two names MAY map to one field. The order of the names SHALL be the order of the props in the generated types.

#### Scenario: The prop map of the app bar

- **WHEN** `AppBar.view.json` holds `"props": { "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`
- **THEN** the view of the app bar gets the prop `title` with the value of that field

#### Scenario: A name with a character that is not a letter or a digit

- **WHEN** the prop map of `AppBar.view.json` has the name `max_health`
- **THEN** the sidecar is not correct

### Requirement: A prop map that is not correct is an error

When a sidecar of the kind `react` has no entry `props`, the page SHALL report one error that names the sidecar file and tells the person to run the generator. When the entry `props` of a sidecar is not a JSON object, a name of it does not have the form of a name, or a value of it is not text, the page SHALL report one error that names the sidecar file. After such an error, the page SHALL draw no view.

#### Scenario: A sidecar with no prop map

- **WHEN** `Count.view.json` has the kind `react` and a `componentType`, and no entry `props`
- **THEN** the page reports one error that names `Count.view.json` and the generator, and it draws no view

#### Scenario: A name that starts with a digit

- **WHEN** the prop map of `AppBar.view.json` is `{ "2ndLine": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`
- **THEN** the page reports an error that names `AppBar.view.json`, and it draws no view

#### Scenario: A value that is not text

- **WHEN** the prop map of `AppBar.view.json` is `{ "title": 7 }`
- **THEN** the page reports an error that names `AppBar.view.json`, and it draws no view

#### Scenario: A sidecar of a different kind with no prop map

- **WHEN** a sidecar of the kind `pixi` has no entry `props`
- **THEN** the HTML renderer does not use that sidecar and reports no error

### Requirement: The page warns about a name whose field does not exist

When a name of the prop map of a sidecar names a field that the definition of its component type does not have, the page SHALL give one warning in the browser console, and SHALL continue to draw. The warning SHALL name the sidecar file, the name, the field ID, and the component type ID. The prop SHALL have no value.

#### Scenario: A name whose field does not exist

- **WHEN** the prop map of `AppBar.view.json` maps `subtitle` to `fld_00000000-0000-4000-8000-000000000000`, and the definition of `AppBar` has no field with that ID
- **THEN** the browser console has one warning that names `AppBar.view.json`, the prop `subtitle`, the field ID, and the component type ID, the view gets the prop `subtitle` with no value, and the page continues to draw

#### Scenario: The field is removed from the definition

- **WHEN** the page draws the app bar, and a person removes the field of the prop `title` from the definition file
- **THEN** the browser console has one warning that names `AppBar.view.json` and the prop `title`, and the view gets the prop `title` with no value

### Requirement: The page warns about a reserved name in the prop map

When the prop map of a sidecar of the kind `react` has a reserved name (`wishem` or `key`), the page SHALL give one warning in the browser console that names the sidecar file and the name, and SHALL continue to draw. The view SHALL get no prop for that name, and the prop `wishem` SHALL stay the tools of the view.

#### Scenario: A reserved name in the map

- **WHEN** the prop map of `AppBar.view.json` maps `key` to the field `title`
- **THEN** the browser console has one warning that names `AppBar.view.json` and the name `key`, the view gets no prop `key`, and the page continues to draw

#### Scenario: The name wishem in the map

- **WHEN** the prop map of `AppBar.view.json` maps `wishem` to the field `title`
- **THEN** the browser console has one warning that names `AppBar.view.json` and the name `wishem`, and the prop `wishem` is the tools of the view

## REMOVED Requirements

### Requirement: The page warns about a label that gives a reserved name

**Reason**: A label no longer gives the name of a prop. The prop map gives the names, and the generator refuses a label that gives a reserved name when it writes a new prop map.
**Migration**: The requirement "The page warns about a reserved name in the prop map" gives the warning for a reserved name in the map. The requirement "A label that gives no usable name is an error of the generator" of `wishem/renderer-html/view-types` covers the label.

### Requirement: The page warns about a label that gives an empty name

**Reason**: A label no longer gives the name of a prop, so a label that gives an empty name does not change the props of a view. A name of the prop map cannot be empty: such a sidecar is not correct.
**Migration**: The requirement "A label that gives no usable name is an error of the generator" of `wishem/renderer-html/view-types` refuses the label when the generator writes a new prop map. `setField('', value)` gives the outcome `invalid`, because the prop map has no name `""`.
