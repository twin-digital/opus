## ADDED Requirements

### Requirement: A view of a product build sends the values of a custom event

`wishem.send(name, values)` of a view on the page of a product build SHALL send `update/send` with the values through the input port of the link of the page.

#### Scenario: A direction in a build

- **WHEN** a view on the page of a product build calls `wishem.send('move', { x: 1, y: 0 })`
- **THEN** the page sends one `update/send` with the component of the view, the name `move`, and the values `{ x: 1, y: 0 }` through its link
