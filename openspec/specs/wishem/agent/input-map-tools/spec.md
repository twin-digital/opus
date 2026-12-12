# wishem/agent/input-map-tools Specification

## Purpose

Defines the tools with which the agent reads, checks, and writes an input map of the product, and the problems that the check of an input map finds.

## Requirements

### Requirement: readInputMap gives the text of an input map

The tool `readInputMap` SHALL take `target` and `name`, and give the text of `views/<name>.input.json` of the code part of the target, or the error result `The input map <name> does not exist.` It SHALL read no file of the disk. The target `workbench` SHALL give the error result `The workbench takes no player input. An input map is only for the product.`

#### Scenario: A read

- **WHEN** the product code part holds `views/Runner.input.json`, and a client calls `readInputMap` with the target `product` and the name `Runner`
- **THEN** the result holds the text of the file and the parsed input map

#### Scenario: The workbench

- **WHEN** a client calls `readInputMap` with the target `workbench`
- **THEN** the result is the error result for the workbench

### Requirement: checkInputMap checks an input map and writes nothing

The tool `checkInputMap` SHALL take `target`, `name`, and `inputMap` (an object), check the map with the rules of an input map and with the state of the target, and give `passes`, the list of the problems (each with a message and a path, at most 50), and `more`, the count of the problems that are not in the list. It SHALL write nothing.

#### Scenario: A correct map

- **WHEN** a client checks the input map of the fixture `input-map` for the product
- **THEN** `passes` is `true`, the problem list is empty, and the record of the hub has no new input

### Requirement: A wrong name of an input map gives an error result

A `name` that does not match `^[A-Za-z][A-Za-z0-9]*$` SHALL give the error result `The name "<name>" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.` from each of the three tools.

#### Scenario: A wrong name

- **WHEN** a client writes the input map of the fixture with the name `player-input`
- **THEN** the result is the error result `The name "player-input" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`, and the record has no new input

### Requirement: The check names each problem of an input map

The check SHALL give a problem for a component type that the model of the target does not have, for a key name that is not valid, for an action name that is not a valid name of a value, for more than 16 values, for an event name that is not a custom name, for an event name with no handler in the script of the component type, for a component type with no script, and for a second input map of a component type.

#### Scenario: A component type that does not exist

- **WHEN** the map names `ct_00000000-0000-4000-8000-000000000000`, which the model does not have
- **THEN** the problem is `The component type ct_00000000-0000-4000-8000-000000000000 does not exist.` with the path `['componentType']`

#### Scenario: An action name that is not a value name

- **WHEN** the map has the action `move-left`
- **THEN** the problem is `The action name "move-left" is not a valid name of a value.` with the path `['actions', 'move-left']`

#### Scenario: No handler

- **WHEN** the map has the event `player-input`, and the script of the component type has no handler `player-input`
- **THEN** the problem is `The script Runner has no handler "player-input".` with the path `['event']`

### Requirement: writeInputMap writes a checked input map as one input of the wish

The tool `writeInputMap` SHALL check the map first, and write nothing when the check finds a problem. A map that passes SHALL be written as `views/<name>.input.json` (JSON with two spaces and a last line break) in one input `product-code/set-files` of the wish session. A write of the same text SHALL send no input.

#### Scenario: A write

- **WHEN** a client writes the input map of the fixture with the name `Runner`
- **THEN** the product code part holds `views/Runner.input.json`, and the record holds one `product-code/set-files` from the wish session

#### Scenario: A refused write

- **WHEN** a client writes a map with the key `Tab`
- **THEN** the result is not `ok`, it names the problem, and the record has no new input

### Requirement: A hand edit during the check stops the write of an input map

After the check, and before it sends the input, `writeInputMap` SHALL read the code part again. When the text of `views/<name>.input.json` differs from the new text and from the text that the tool read before the check, the tool SHALL send no input and SHALL give the error result `The input map <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.`

#### Scenario: A hand edit that makes the new text

- **WHEN** a hand edit during the check makes the text of `views/<name>.input.json` equal to the new text
- **THEN** the tool sends no input and gives `ok` with `unchanged: true`

#### Scenario: A hand edit while the check runs

- **WHEN** a call of `writeInputMap` for `Runner` is held after its check and before its input, the storage takes a hand edit of `views/Runner.input.json` as an input, and the call continues
- **THEN** the result is an error result with the text `The input map Runner changed while the check ran, so it was not written. Read it again, and keep each hand edit.`, the record holds no input of the wish, and the part holds the hand edit

### Requirement: A write of an input map that the storage cannot do is refused before the check

`writeInputMap` SHALL send no input, and SHALL give an error result, when the views folder is only read, when the name differs only in case from an input map of the state, or when the disk has an entry (a file, a link, also a broken link, or a folder) at `views/<name>.input.json` that the state does not have.

#### Scenario: A name that differs only in case

- **WHEN** the state has `views/Runner.input.json`, and a client calls `writeInputMap` with the name `runner`
- **THEN** the result is an error result with the text `The name runner differs only in case from the input map Runner. Use the name Runner, or a different name.`, and the record has no new input

#### Scenario: A file whose suffix differs only in case

- **WHEN** the state has `views/Runner.INPUT.json` and no `views/Runner.input.json`, and a client calls `writeInputMap` with the name `Runner`
- **THEN** the result is an error result with the text `The file views/Runner.INPUT.json differs only in case from views/Runner.input.json. Rename the file views/Runner.INPUT.json to Runner.input.json, or use a different name.`, and the record has no new input. Each next call with that name gives the same result.

#### Scenario: A file on the disk that is not state

- **WHEN** `Runner.input.json` of the views folder of the product is a link that the code storage did not take, and a client calls `writeInputMap` with the name `Runner`
- **THEN** the result is an error result with the text `The file views/Runner.input.json of the product is not in the state (for example a link, or a file that is not text or is too large), so the input map Runner was not written. Remove or rename the file, and write the input map again.`, the record has no new input, and the link does not change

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
