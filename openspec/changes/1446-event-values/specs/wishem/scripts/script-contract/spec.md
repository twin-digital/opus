## ADDED Requirements

### Requirement: A custom event carries values

The payload of `update/send` (`SendPayload`) SHALL have the optional key `values`. `values` SHALL be an object whose keys are names and whose values are numbers, texts, or booleans. The event of a handler of a custom name (`CustomEvent`) SHALL have the key `values` with these values. When the payload has no `values`, the event SHALL hold an empty object. The object SHALL be frozen.

#### Scenario: A handler reads a value

- **WHEN** the handler `move` of a script is `(props, context) => ({ moveX: context.event.values.x })`, and the event is `{ type: 'move', values: { x: 1, y: 0 } }`
- **THEN** the handler returns `{ moveX: 1 }`

#### Scenario: An event with no values

- **WHEN** a handler of a custom name runs for an input with the payload `{ component, name }`
- **THEN** `context.event.values` is an empty object

#### Scenario: The type of a value

- **WHEN** a script reads `context.event.values.x` in a handler of a custom name, and the type check runs
- **THEN** the type of the value is `string | number | boolean | undefined`, and the script narrows it before it uses it as a number

### Requirement: The values of a custom event have a fixed form

`values` SHALL be an object that is not an array and not `null`. It SHALL have at most 16 keys. A key SHALL have the form `^[A-Za-z][A-Za-z0-9]*$` and at most 32 characters. A value SHALL be a finite number, a boolean, or a text of at most 256 characters. `eventValuesProblem(values)` of `@thrashplay/wishem-scripts` SHALL give no value for correct values, and a problem with a message and a path for each other value. `EVENT_VALUE_LIMITS` SHALL hold the three numbers.

#### Scenario: Correct values

- **WHEN** `eventValuesProblem` gets `{ x: 1, y: -0.5 }`, `{ name: 'left', held: true }`, and `{}`
- **THEN** it gives no value for each one

#### Scenario: A value that is an object

- **WHEN** `eventValuesProblem` gets `{ position: { x: 1 } }`
- **THEN** it gives a problem with the path `['values', 'position']` and the message `The value "position" of the event is not a number, a text, or a boolean.`

#### Scenario: Values that are not an object

- **WHEN** `eventValuesProblem` gets `null`, a list, a text, and a number
- **THEN** it gives for each one a problem with the path `['values']` and the message `The values of the event are not an object.`

#### Scenario: A number that is not finite

- **WHEN** `eventValuesProblem` gets `{ x: NaN }` or `{ x: Infinity }`
- **THEN** it gives a problem with the path `['values', 'x']`

#### Scenario: The limits

- **WHEN** `eventValuesProblem` gets an object with 17 keys, an object with a key of 33 characters, an object with the key `move-x`, and an object with a text of 257 characters
- **THEN** it gives a problem for each one, and the message names the limit or the key

#### Scenario: At the limits

- **WHEN** `eventValuesProblem` gets an object with 16 keys of 32 characters, each with a text of 256 characters
- **THEN** it gives no value

#### Scenario: A value that is null

- **WHEN** `eventValuesProblem` gets `{ x: null }`
- **THEN** it gives a problem with the path `['values', 'x']`
