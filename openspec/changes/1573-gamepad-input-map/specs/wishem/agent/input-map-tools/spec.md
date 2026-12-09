# Spec Delta

## ADDED Requirements

### Requirement: The check names each problem of the gamepad sources

The check of `checkInputMap` and of `writeInputMap` SHALL give a problem, with its message and its path, for a button name that is not known, a stick that is not valid, a dead zone that is not from 0 to less than 1, a dead zone with no stick, empty gamepad sources, an unknown member of `gamepad`, a button or a stick in two places, and the action name `gamepad` in a map with a gamepad source. A write with such a problem SHALL write nothing.

#### Scenario: A button name that is not known

- **WHEN** a client checks a map whose action `sword` has `"gamepad": { "buttons": ["A"] }`
- **THEN** `passes` is `false`, and the problem is `The button "A" is not a valid button name.` with the path `['actions', 'sword', 'gamepad', 'buttons', 0]`

#### Scenario: A stick that is not valid

- **WHEN** a client checks a map whose axis `turn` has `"gamepad": { "stick": "Left" }`
- **THEN** the problem is `The stick "Left" is not valid. Use one of: LeftX, LeftY, RightX, RightY.` with the path `['actions', 'turn', 'gamepad', 'stick']`

#### Scenario: A dead zone that is not valid

- **WHEN** a client writes a map whose direction `move` has `"gamepad": { "stick": "Left", "deadZone": 1.5 }`
- **THEN** the result is not `ok`, it names `The dead zone 1.5 is not from 0 to less than 1.`, and the record has no new input

#### Scenario: The fixture with gamepad sources

- **WHEN** a client checks the input map of the fixture `input-map` for the product
- **THEN** `passes` is `true`, and the problem list is empty
