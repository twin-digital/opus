## ADDED Requirements

### Requirement: A view of the product page sends a custom event to the construct

The page of a product build SHALL give its renderer the input port of its link. `wishem.send(name)` of a view SHALL send `update/send` with the component of the view and the name through that port, and the construct process SHALL run the handler of that name. The outcome SHALL be the result of the hub of the construct process.

#### Scenario: A button of a product view

- **WHEN** a view of a product build calls `wishem.send('generate')`, and the script of its component type has the handler `generate` that writes a field
- **THEN** the construct process applies `update/send` with the source of the input subsystem of the page, and the page draws the new value of the field

#### Scenario: A fault holds the construct

- **WHEN** the construct process holds a fault of a script, and a view calls `wishem.send('generate')`
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `A fault of the script <name> holds the construct.`
