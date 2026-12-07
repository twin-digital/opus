## MODIFIED Requirements

### Requirement: A view gets the tools to send inputs

The renderer SHALL give each view the prop `wishem`. The names `wishem` and `key` SHALL be reserved, and no name of a prop map SHALL give a prop with them. The prop SHALL have `setField(name, value)`, `send(name, values)`, and `submit(input)`, which send, and `assetComponent(asset, componentType)` and `bytesUrl(hash)`, which read. The prop SHALL be the same object while the component, the definition, the prop map, the input port, the read port, and the list of assets do not change.

#### Scenario: The prop of the app bar

- **WHEN** the renderer draws the app bar
- **THEN** the view gets the prop `title` and the prop `wishem`, and `wishem` has `setField`, `send`, `submit`, `assetComponent`, and `bytesUrl`

#### Scenario: A new title with the same definition

- **WHEN** the title changes, and the definition, the component, the input port, the read port, and the list of assets do not change
- **THEN** the view gets the same `wishem` object as before

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type, and the renderer draws the view of each
- **THEN** the two views get two different `wishem` objects

#### Scenario: A new list of assets

- **WHEN** the list of assets is a different list, and nothing else changes
- **THEN** the view gets a different `wishem` object, and its `bytesUrl` is the same function as before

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

## ADDED Requirements

### Requirement: send checks the values

`wishem.send(name, values)` SHALL send the values in the payload of `update/send`. `values` is optional, and with no `values` the payload SHALL have no key `values`. When the values are not correct (`eventValuesProblem` of `@thrashplay/wishem-scripts`), `send` SHALL send no input and SHALL give a rejection with the reason `invalid` and the problem of the check.

#### Scenario: A direction

- **WHEN** the view of the hero calls `wishem.send('move', { x: 1, y: 0 })`
- **THEN** the hub gets `update/send` with the payload `{ component: <ID of the component of the hero>, name: 'move', values: { x: 1, y: 0 } }`

#### Scenario: A value that is an object

- **WHEN** a view calls `wishem.send('move', { position: { x: 1 } })` through a cast of the type
- **THEN** the outcome is a rejection with the reason `invalid` and a problem that names `position`, and the record holds no input
