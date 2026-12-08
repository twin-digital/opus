## MODIFIED Requirements

### Requirement: The picture follows the part store

After each event of the port, the renderer SHALL read the part `store` and the part `tasks`. It SHALL draw again only when the part `store` or the part `tasks` is a different object. A rewind is an `applied` event, so the renderer SHALL need no other signal for it.

#### Scenario: An input that changes the store

- **WHEN** an input subsystem sends `store/set-field` that sets the title to `Hello`
- **THEN** the renderer draws the title `Hello`

#### Scenario: An input of a different model subsystem

- **WHEN** the hub applies an input after which the part `store` and the part `tasks` are the same objects
- **THEN** no view is called again

#### Scenario: The link of a remote port ends

- **WHEN** the renderer draws from a remote port and the link ends
- **THEN** the renderer keeps the last picture

#### Scenario: A change of the status of a task

- **WHEN** the hub applies `tasks/progress` for the component of a view, and the part `store` is the same object
- **THEN** the renderer draws the view again, and `wishem.task.progress` is the new message
