# Spec Delta

## Purpose

Defines the tools with which the agent reads, checks, and writes an input map of the product, and the problems that the check of an input map finds.

## ADDED Requirements

### Requirement: readInputMap gives the text of an input map

The tool `readInputMap` SHALL take `target` and `name`, and give the text of `views/<name>.input.json` of the code part of the target, or the error result `The input map <name> does not exist.` It SHALL read no file of the disk. The target `workbench` SHALL give the error result `The workbench takes no player input. An input map is only for the product.`

#### Scenario: A read

- **WHEN** the product code part holds `views/Runner.input.json`, and a client calls `readInputMap` with the target `product` and the name `Runner`
- **THEN** the result holds the text of the file and the parsed input map

#### Scenario: The workbench

- **WHEN** a client calls `readInputMap` with the target `workbench`
- **THEN** the result is the error result for the workbench

### Requirement: checkInputMap checks an input map and writes nothing

The tool `checkInputMap` SHALL take `target`, `name`, and `inputMap` (an object), check the map with the rules of an input map and with the state of the target, and give `passes` and the list of the problems, each with a message and a path. It SHALL write nothing. A `name` that does not match `^[A-Za-z][A-Za-z0-9]*$` SHALL give the error result `The name "<name>" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.` from each of the three tools.

#### Scenario: A correct map

- **WHEN** a client checks the input map of the fixture `input-map` for the product
- **THEN** `passes` is `true`, the problem list is empty, and the record of the hub has no new input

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
