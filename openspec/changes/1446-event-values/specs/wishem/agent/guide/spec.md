## ADDED Requirements

### Requirement: The topic view-api gives the values of a custom event

The topic `view-api` SHALL give `wishem.send(name, values)`, the form and the limits of the values, and a code example of a view that sends a direction as one custom event with the values `x` and `y`. It SHALL say that a view sends one event with values, and not one event name for each value, and that a view sends an event only when a value changes.

#### Scenario: The view example

- **WHEN** the type check of the guide examples runs
- **THEN** the example of `view-api` that calls `wishem.send('move', { x, y })` passes

#### Scenario: The limits in the topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the text holds the numbers of `EVENT_VALUE_LIMITS` (16, 32, 256, and 2048)

### Requirement: The topic script-api gives the values of a custom event

The topic `script-api` SHALL give `context.event.values` of a handler of a custom name, with a code example that checks the type of a value and writes it to a prop.

#### Scenario: The script example

- **WHEN** the type check of the guide examples runs
- **THEN** the example of `script-api` whose handler `move` reads `context.event.values.x`, checks that it is a number, and returns `{ moveX }` passes

### Requirement: The system prompt gives the values of a custom event

The system prompt SHALL say that a player input with a value uses `wishem.send(name, values)`.

#### Scenario: The system prompt

- **WHEN** a test reads the system prompt
- **THEN** the text holds `wishem.send(name, values)`
