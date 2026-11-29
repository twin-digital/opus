## MODIFIED Requirements

### Requirement: The renderer sends an input only for a view

The renderer SHALL get an optional input port, which has the operation `submit`. It SHALL send an input through that port only when a view calls `wishem.setField`, `wishem.send`, or `wishem.submit`. It SHALL send no input when it draws. It SHALL send each input one time, and SHALL NOT send an input again after its outcome.

#### Scenario: The record after the renderer draws

- **WHEN** the renderer draws from a direct port of a hub, and no view sends an input
- **THEN** the record of the hub holds no input

#### Scenario: A view sets a field

- **WHEN** the view of the app bar calls `wishem.setField('title', 'Hello')`, and the renderer has an input port of the subsystem `page-input`
- **THEN** the record holds one `store/set-field` input with the source `page-input`, the ID of the component of the app bar, and the field of the title, and the renderer draws `Hello`

#### Scenario: A view sends a custom event

- **WHEN** the view of the app bar calls `wishem.send('reset-title')`, and the renderer has an input port of the subsystem `page-input`
- **THEN** the record holds one `update/send` input with the source `page-input`, the ID of the component of the app bar, and the name `reset-title`

#### Scenario: No input port

- **WHEN** the renderer has no input port, and a view calls `wishem.setField('title', 'Hello')`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record holds no input
