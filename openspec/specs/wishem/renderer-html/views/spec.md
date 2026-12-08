# wishem/renderer-html/views Specification

## Purpose

Defines how the HTML renderer changes a component of an entity into a picture: how a view is declared, how it is linked to its component type, which values it gets, and what happens when a view and the definitions of the model are different.

## Requirements

### Requirement: A view file has one default export

Each view file in the `views` folder of a product SHALL have one default export, which is a function from the props of the view to a picture. The view file SHALL state no ID of a component type and no ID of a field. The renderer SHALL collect each sidecar of the folder and the view file of each sidecar. A view SHALL need no other registration. The name of the file SHALL have no meaning to the renderer, apart from the link between a view file and its sidecar.

#### Scenario: A new view file

- **WHEN** a person adds a view file and its sidecar to the `views` folder for a component type that has a definition
- **THEN** the page draws each component of that type, and no other file of the renderer changes

#### Scenario: A file that exports no view

- **WHEN** a view file that has a sidecar has no default export that is a function
- **THEN** the page reports an error that names the sidecar file, and it draws no view

### Requirement: A view is linked to its component type by ID

The renderer SHALL find the view of a component by the ID of the component type in the sidecar of the view. The renderer SHALL NOT use the label of a component type or the name of a file. A component whose component type has no view SHALL NOT be drawn, and this SHALL NOT be an error.

#### Scenario: The label of a component type changes

- **WHEN** the label of the component type `AppBar` changes to `Header` in its definition file
- **THEN** the page draws the app bar as before

#### Scenario: A component type with no view

- **WHEN** an entity has a component whose component type has no view
- **THEN** the page draws nothing for that component and reports no error

### Requirement: Two views for one component type are an error

When two sidecars of the kind `react` name the same component type ID, the page SHALL report one error that names the two sidecar files and the ID. The page SHALL draw no view. For two sidecars of the folder of the workbench views of a project, the page SHALL instead show the error in the place of each component of that type only, and SHALL draw each other view.

#### Scenario: Two files with the same ID

- **WHEN** `views/AppBar.view.json` and `views/Header.view.json` name the same component type ID
- **THEN** the error names `AppBar.view.json`, `Header.view.json`, and the ID

#### Scenario: Two files of a project with the same ID

- **WHEN** the folder of `--views` holds `Note.view.json` and `Memo.view.json`, which name the same component type ID
- **THEN** the place of each component of that type shows an error state that names `Memo.view.json`, `Note.view.json`, and the ID, and the app bar still shows

### Requirement: A view is a pure function of its props

A view SHALL give the same picture for the same props. A view SHALL hold no state of its own, except the state of the load of a picture that its props name, for example that a URL failed. A view SHALL NOT change the model while it draws. A view SHALL change the model only through the functions of the prop `wishem` that send, in a handler of an event of the person.

#### Scenario: A view with no core

- **WHEN** the render function of a view is called with props and no core runs
- **THEN** it gives the same elements as it gives in the page for a component with those values

#### Scenario: A view draws

- **WHEN** the renderer draws a view two times with the same props
- **THEN** the view calls no function of `wishem` that sends

#### Scenario: A view draws an image

- **WHEN** the renderer draws the sprite view two times with the same props, and no load failed
- **THEN** the two pictures are equal, and the view called only `assetComponent` and `bytesUrl`

### Requirement: A warning is given one time for each set of differences

The renderer SHALL write the warnings to the browser console when the set of warnings changes. The renderer SHALL NOT repeat the warnings for a snapshot that has the same set of warnings.

#### Scenario: Two changes to the authored state with the same difference

- **WHEN** a sidecar names a component type that is not defined, and the authored state changes two times with no change to the definitions
- **THEN** the browser console has the warning one time

#### Scenario: The difference is corrected

- **WHEN** a sidecar gave a warning and a person adds the definition file of its component type
- **THEN** the next snapshot gives no warning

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

### Requirement: A sidecar that is not correct is an error

When a sidecar of the kind `react` has no view file, or its view file has no default export that is a function, the page SHALL report one error that names the sidecar file. When a sidecar is not a JSON object with a `kind` and a `componentType` that are text, the page SHALL report one error that names the sidecar file. After such an error, the page SHALL draw no view. For a sidecar of the folder of the workbench views of a project, the error SHALL stop only the view of that sidecar.

#### Scenario: A sidecar with no view file

- **WHEN** the `views` folder has `Header.view.json` and no `Header.tsx`
- **THEN** the page reports an error that names `Header.view.json`, and it draws no view

#### Scenario: A sidecar with no component type

- **WHEN** `AppBar.view.json` has a `kind` and no `componentType`
- **THEN** the page reports an error that names `AppBar.view.json`, and it draws no view

#### Scenario: A sidecar of a project with no component type

- **WHEN** the folder of `--views` holds `Odd.view.json` with a `kind` and no `componentType`, and `Note.view.json` with `Note.tsx`
- **THEN** the browser console has an error that names `Odd.view.json`, and the page draws the view `Note`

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

### Requirement: The product gives its views to the table of views

The table of views SHALL be a part of the React renderer package. The product SHALL give the table its sidecars and its view files as loaded modules, each with the path of its file. The package SHALL read no folder and SHALL know no folder of a product. The views and the sidecars SHALL be files of the product.

#### Scenario: The views of the workbench

- **WHEN** the page of the workbench gives the sidecars and the view files of its `src/views` folder to the table of views
- **THEN** the table has the view of `AppBar.tsx` for the component type `ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`

#### Scenario: A product with no views

- **WHEN** a product gives no sidecar and no view file
- **THEN** the table of views is empty, and the renderer draws nothing and reports no error

### Requirement: A view gets the tools to send inputs

The renderer SHALL give each view the prop `wishem`. The names `wishem` and `key` SHALL be reserved, and no name of a prop map SHALL give a prop with them. The prop SHALL have the functions that send (`setField`, `send`, `submit`, `stopTask`) and the reads (`assetComponent`, `bytesUrl`, `task`, `taskOf`). It SHALL be the same object while the component, the definition, the prop map, the ports, the list of assets, and the part `tasks` do not change.

#### Scenario: The prop of the app bar

- **WHEN** the renderer draws the app bar
- **THEN** the view gets the prop `title` and the prop `wishem`, and `wishem` has `setField`, `send`, `submit`, `stopTask`, `assetComponent`, `bytesUrl`, `task`, and `taskOf`

#### Scenario: A new title with the same definition

- **WHEN** the title changes, and the definition, the component, the input port, the read port, the list of assets, and the part `tasks` do not change
- **THEN** the view gets the same `wishem` object as before

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type, and the renderer draws the view of each
- **THEN** the two views get two different `wishem` objects

#### Scenario: A new list of assets

- **WHEN** the list of assets is a different list, and nothing else changes
- **THEN** the view gets a different `wishem` object, and its `bytesUrl` is the same function as before

#### Scenario: A new part tasks

- **WHEN** the part `tasks` is a different object, and nothing else changes
- **THEN** the view gets a different `wishem` object, and its `bytesUrl` is the same function as before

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

### Requirement: submit sends one input

`wishem.submit(input)` SHALL send the input as it is through the input port of the renderer.

#### Scenario: An input of a different subsystem

- **WHEN** a view calls `wishem.submit({ type: 'time/set-running', payload: { running: false } })`
- **THEN** the hub gets that input with the source of the input port

### Requirement: Each input of a view has one outcome

Each call of `setField` and of `submit` SHALL give a promise that resolves to one outcome and never rejects. The outcome SHALL be the result of the hub, `unknown` when the link ends before the result, or `failed` when the hub fails to apply the input. Each rejection SHALL hold a reason and a list of problems. The package SHALL export the same rule as a function that sends one input through an input port, for a part of a page that is not a view.

#### Scenario: The hub accepts the input

- **WHEN** the hub accepts the input with the sequence number 4
- **THEN** the outcome is `{ ok: true, seq: 4 }`

#### Scenario: The hub refuses the input

- **WHEN** the store refuses the input with a problem
- **THEN** the outcome has the reason `invalid` and that problem

#### Scenario: The link ends before the result

- **WHEN** a view sends an input, and the link ends before its `result` message
- **THEN** the outcome has the reason `unknown`, and the renderer does not send the input again

#### Scenario: The link ended before the call

- **WHEN** the link of the input port ended, and a view calls `wishem.setField`
- **THEN** the outcome has the reason `not-running`

#### Scenario: Two calls

- **WHEN** a view calls `wishem.setField` two times before the first outcome
- **THEN** the hub gets two inputs in the order of the calls, and each call gets its own outcome

#### Scenario: A part of a page that is not a view

- **WHEN** the product panel sends an input with the exported function, and the link ends before its `result` message
- **THEN** the function gives the outcome with the reason `unknown`, and it does not reject

#### Scenario: No input port

- **WHEN** a part of a page calls the exported function with no input port
- **THEN** the outcome has the reason `not-permitted`, and no input is sent

### Requirement: A view can be tested with no hub

The package SHALL give a stub of the prop `wishem`. The stub SHALL record each call of a function that sends, and SHALL give the outcome that the test selects. The stub SHALL give the results of `assetComponent` and `bytesUrl` that the test selects, with no value as the default, and SHALL NOT record their calls. A test of a view with the stub SHALL need no hub, no port, and no renderer.

#### Scenario: A test of the app bar view

- **WHEN** a test draws the view of the app bar with a stub that gives a rejection with the reason `not-running`, and the person changes the title
- **THEN** the stub records one call `setField('title', <new title>)`, and the view shows the state "not saved"

#### Scenario: A test of the sprite view

- **WHEN** a test draws the view of the sprite with a stub that gives an `Image` component and a URL
- **THEN** the view draws an `img` element with that URL, and the stub records no call

### Requirement: The prop of a reference field is the picture of the entity

The prop of a `reference` field SHALL be the picture of the entity that the field names: one picture for each of its enabled components that has a view, in the order of its components, each in an element marked with that entity, that component, and its component type. The picture of an entity with `enabled: false` SHALL draw nothing. The prop SHALL have no value when the component omits the field. The view SHALL decide where it puts the picture.

#### Scenario: A list that holds a task

- **WHEN** the reference field `first` of the entity `list` names the entity `task`, and the component types of the two entities have views
- **THEN** the view of `list` gets in the prop `first` the picture of `task`, and the element of the title of `task` is in an element marked with the ID of `task`, inside the element marked with the ID of `list`

#### Scenario: A held entity with no view

- **WHEN** the reference field `first` names an entity that has no component with a view
- **THEN** the view of `list` gets in the prop `first` a picture that draws nothing

### Requirement: The prop of a reference-list field is a list of pictures

The prop of a `reference-list` field SHALL be a list with one item for each ID of the value, in the order of the value. Each item SHALL be the picture of that entity, by the rule of the prop of a `reference` field. An item whose entity is already on the path from the top level SHALL draw nothing, and SHALL give the warning of a cycle of references. The prop SHALL be an empty list for an empty value, and SHALL have no value when the component omits the field.

#### Scenario: A deck of two cards

- **WHEN** the `reference-list` field `cards` of the entity `deck` holds the IDs of `goat` and `owl`, and the component types of the three entities have views
- **THEN** the view of `deck` gets in the prop `cards` a list of two pictures, the picture of `goat` first, and each picture is in an element marked with the ID of its entity, inside the element marked with the ID of `deck`

#### Scenario: A new order

- **WHEN** an input sets the field `cards` to the IDs of `owl` and `goat`
- **THEN** the view of `deck` gets the picture of `owl` first

#### Scenario: An empty list

- **WHEN** the field `cards` holds `[]`
- **THEN** the view of `deck` gets in the prop `cards` an empty list

#### Scenario: A list that names its holder

- **WHEN** the field `cards` of `deck` holds the IDs of `goat` and `deck`
- **THEN** the view of `deck` gets a list of two items, the second item draws nothing, and the browser console has one warning that names `deck`, the field, and `deck`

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

### Requirement: send sends an update/send input for the component of the view

`wishem.send(name)` SHALL send one `update/send` input with the ID of the component of the view and the name, through the input port of the renderer. The view SHALL state no ID. When the name is not a custom name (`isCustomEventName` of `@thrashplay/wishem-scripts`), `send` SHALL send no input and SHALL give a rejection with the reason `invalid` and a problem that names the name. The outcome SHALL follow "Each input of a view has one outcome".

#### Scenario: A button

- **WHEN** the view of the app bar calls `wishem.send('reset-title')`
- **THEN** the hub gets `update/send` with the payload `{ component: <ID of the component of the app bar>, name: 'reset-title' }`

#### Scenario: A name that is an event

- **WHEN** a view calls `wishem.send('start')`
- **THEN** the outcome is a rejection with the reason `invalid` and a problem that names `start`, and the record holds no input

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type, and the view of the second one calls `wishem.send('generate')`
- **THEN** the hub gets `update/send` with the ID of the second component

#### Scenario: No input port

- **WHEN** the renderer has no input port, and a view calls `wishem.send('reset-title')`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record holds no input

#### Scenario: The handler refuses

- **WHEN** the update subsystem refuses the input with a problem
- **THEN** the outcome has the reason `invalid` and that problem

### Requirement: The stub of the prop wishem records send

The stub of the prop `wishem` SHALL record each call of `send` as `{ kind: 'send', name }`, and as `{ kind: 'send', name, values }` for a call with values, in the order of all calls, and SHALL give the outcome that the test selects.

#### Scenario: A test of a view with a button

- **WHEN** a test draws a view with the stub, and the person presses its button
- **THEN** the stub records one call `{ kind: 'send', name: 'reset-title' }`

#### Scenario: A test of a view that sends a direction

- **WHEN** a test draws a view with the stub, and the view calls `wishem.send('move', { x: 1, y: 0 })`
- **THEN** the stub records one call `{ kind: 'send', name: 'move', values: { x: 1, y: 0 } }`

### Requirement: A view reads a component of an asset

The function `assetComponent(asset, componentType)` of the prop `wishem` SHALL give the first enabled component of that type in the enabled asset with that ID, from the list of assets of the part that the renderer draws. It SHALL give no value when the argument is not a string, when no asset has the ID, when the asset is disabled, or when it has no enabled component of the type. It SHALL send no input, and SHALL throw no error.

#### Scenario: An image asset

- **WHEN** a view calls `wishem.assetComponent(image, IMAGE_TYPE)` and the asset has an enabled `Image` component
- **THEN** it gets that component with its fields

#### Scenario: An asset that gives no value

- **WHEN** the ID is the ID of an entity, or no asset has it, or the asset or the component is disabled, or the argument has no value
- **THEN** the view gets no value, and no error occurs

#### Scenario: A new value of the asset

- **WHEN** an input sets the hash of the `Image` component of the asset, and no component of an entity changes
- **THEN** the renderer draws the view again, and `assetComponent` gives the component with the new hash

#### Scenario: A rewind

- **WHEN** the hub of the port goes back to an event before a change of the hash from `H1` to `H2`
- **THEN** the renderer draws the view again, and `assetComponent` gives the component with `H1`

### Requirement: A view gets the URL of bytes

The function `bytesUrl(hash)` of the prop `wishem` SHALL give the URL that the port of the renderer gives for the content hash. It SHALL give no value when the argument is not `sha256-` and 64 hexadecimal digits in lowercase, when the port has no `bytesUrl`, or when the port throws. It SHALL send no request. The function SHALL be the same function while the port of the renderer is the same. The renderer SHALL make no URL from an address itself.

#### Scenario: A remote port

- **WHEN** a view calls `wishem.bytesUrl(H1)`, and the port is a remote port of `ws://127.0.0.1:4747/link`
- **THEN** it gets `http://127.0.0.1:4747/bytes/<H1>`

#### Scenario: A value that is not a hash

- **WHEN** a view calls `bytesUrl` with no value, a number, `javascript:alert(1)`, `../state.json`, `//example.com/x`, or a hash with uppercase letters
- **THEN** it gets no value, and the port gets no call

#### Scenario: A port that gives no URL

- **WHEN** the port is a direct port of a hub in the same process, or its link has no address
- **THEN** the view gets no value, and no error occurs

#### Scenario: A new link

- **WHEN** the page gives the renderer the port of a new link
- **THEN** the view gets a different `bytesUrl` function, and the URL is the URL of the new port

### Requirement: A view reads the status of its own task

The member `task` of the prop `wishem` SHALL be the `TaskView` of the component of the view: `status`, `event` (the type of the event, or `null`), `error`, `progress`, `outOfDate`, and `cycle`. A component with no entry in the part `tasks`, and a construct with no part `tasks`, SHALL give `IDLE_TASK`: `idle`, `null` for each text and for `cycle`, and `outOfDate` `false`. The value SHALL be frozen.

#### Scenario: A working task

- **WHEN** the entry of the component of the view is `working` for the event `generate` with the progress `Asking the service`
- **THEN** `wishem.task` is `{ status: 'working', event: 'generate', error: null, progress: 'Asking the service', outOfDate: false, cycle: null }`

#### Scenario: A component with no task

- **WHEN** the part `tasks` has no entry for the component
- **THEN** `wishem.task` is `IDLE_TASK`

#### Scenario: An entry that is out of date

- **WHEN** the entry has `outOfDate` `true` and the status `failed` with `The service answered 404.`
- **THEN** `wishem.task.status` is `failed`, `error` is `The service answered 404.`, and `outOfDate` is `true`

### Requirement: stopTask sends tasks/stop for the component of the view

`wishem.stopTask()` SHALL send the input `tasks/stop` with `{ component }`, the component of the view, through the input port of the renderer, and SHALL give the outcome of the input. The promise SHALL never reject. With no input port, the outcome SHALL be `not-permitted`.

#### Scenario: A stop of a working task

- **WHEN** the task of the component works, and the view calls `wishem.stopTask()`
- **THEN** the record holds `tasks/stop` with the component of the view, the outcome is `{ ok: true, seq }`, and `wishem.task.status` becomes `failed` with `The task was stopped.`

#### Scenario: A stop of a task that does not work

- **WHEN** the entry of the component is `idle`, and the view calls `wishem.stopTask()`
- **THEN** the outcome is a rejection (the refusal of the task runner), and the record holds no input

### Requirement: A view reads the status of a different component

`wishem.taskOf(component)` SHALL give the `TaskView` of the component with that ID, from the part `tasks` of the state that the renderer draws, with `IDLE_TASK` for a component with no entry. It SHALL give no value when the argument is not a string. It SHALL send no input and SHALL throw no error.

#### Scenario: A view that shows a source

- **WHEN** a view has a `component` prop `source` that names `C`, and the task of `C` is `failed` with `The service answered 500.`
- **THEN** `wishem.taskOf(source)` gives the status `failed` with that error

#### Scenario: A value that is not a string

- **WHEN** a view calls `wishem.taskOf` with no value or a number
- **THEN** it gets no value

### Requirement: The stub of the prop wishem gives a task

The stub of the prop `wishem` SHALL give the `task` and the results of `taskOf` that the test selects, with `IDLE_TASK` and no value as the defaults. It SHALL record each call of `stopTask` as `{ kind: 'stopTask' }`, in the order of all calls, and SHALL give the outcome that the test selects.

#### Scenario: A test of a view of a task

- **WHEN** a test draws a view with a stub whose `task` is `working`, and the person presses `Stop`
- **THEN** the view shows the working status, and the stub records one call `{ kind: 'stopTask' }`

### Requirement: send checks the values

`wishem.send(name, values)` SHALL send the values in the payload of `update/send`. `values` is optional, and with no `values` the payload SHALL have no key `values`. When the values are not correct (`eventValuesProblem` of `@thrashplay/wishem-scripts`), `send` SHALL send no input and SHALL give a rejection with the reason `invalid` and the problem of the check.

#### Scenario: A direction

- **WHEN** the view of the hero calls `wishem.send('move', { x: 1, y: 0 })`
- **THEN** the hub gets `update/send` with the payload `{ component: <ID of the component of the hero>, name: 'move', values: { x: 1, y: 0 } }`

#### Scenario: A value that is an object

- **WHEN** a view calls `wishem.send('move', { position: { x: 1 } })` through a cast of the type
- **THEN** the outcome is a rejection with the reason `invalid` and a problem that names `position`, and the record holds no input
