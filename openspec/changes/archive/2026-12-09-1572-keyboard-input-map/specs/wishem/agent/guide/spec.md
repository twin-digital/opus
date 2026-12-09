## ADDED Requirements

### Requirement: The topic sidecars gives the input map

The topic `sidecars` SHALL give the input map: the file name, the keys of the object, the three kinds of action with the values that each gives, the list of valid key names, the limits, one input map per component type, and the tools `readInputMap`, `checkInputMap`, and `writeInputMap`.

#### Scenario: The example of the topic

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds an input map example with a direction and a button, and the example passes the rules of an input map

#### Scenario: The limits in the topic

- **WHEN** a test reads the topic `sidecars`
- **THEN** the text holds `Tab`, `Escape`, and the limit 16 of the values

### Requirement: The guide gives the values of an input map for a play-test

The topic `sidecars` SHALL say that the keyboard sends each value of the map in each event, and give the `send` step of `playTest` that has the same values as a key.

#### Scenario: The send step

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds `{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 1, "moveY": 0, "sword": false } } }`

### Requirement: The topic view-api puts keys into an input map

The topic `view-api` SHALL say that the keys of the player go into an input map, and that a view does not read keys for a player input. Its section "A player input" SHALL point to the topic `sidecars`. No code example of the topic SHALL read a key for a player input.

#### Scenario: The topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the section "A player input" holds `input map` and `sidecars`, and no example holds `onKeyDown`

### Requirement: The system prompt puts keys into an input map

The system prompt SHALL say that the keys of the player go into an input map that `writeInputMap` writes, and not into a view.

#### Scenario: The system prompt

- **WHEN** a test reads the system prompt
- **THEN** the text holds `Put the keys of the player into an input map with \`writeInputMap\`, not into a view.`

## MODIFIED Requirements

### Requirement: The system prompt gives the values of a custom event

The system prompt SHALL say that a player input with a value from a click or a pointer input of a view uses `wishem.send(name, values)`, and that a key input uses the input map.

#### Scenario: The system prompt

- **WHEN** a test reads the system prompt
- **THEN** the text holds `wishem.send(name, values)`
